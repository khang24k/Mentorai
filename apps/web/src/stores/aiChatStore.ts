import { create } from 'zustand';
import toast from 'react-hot-toast';
import { aiApi } from '../api/aiApi';
import { ChatConversation, ChatMessage } from '../types';

interface AiChatState {
  conversations: ChatConversation[];
  activeConversationId: string | null;
  activeMessages: ChatMessage[];
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isAiTyping: boolean;
  streamingContent: string;
  
  fetchConversations: () => Promise<void>;
  selectConversation: (id: string | null) => Promise<void>;
  createNewConversation: (title?: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  sendMessage: (message: string) => Promise<void>;
  clearStreamingContent: () => void;
}

export const useAiChatStore = create<AiChatState>((set, get) => ({
  conversations: [],
  activeConversationId: null,
  activeMessages: [],
  isLoadingConversations: false,
  isLoadingMessages: false,
  isAiTyping: false,
  streamingContent: '',

  fetchConversations: async () => {
    set({ isLoadingConversations: true });
    try {
      const response = await aiApi.getConversations();
      if (response.success && response.data) {
        set({ conversations: response.data });
      }
    } catch (error) {
      console.error('Failed to fetch conversations:', error);
    } finally {
      set({ isLoadingConversations: false });
    }
  },

  selectConversation: async (id) => {
    if (!id) {
      set({ activeConversationId: null, activeMessages: [] });
      return;
    }
    
    set({ activeConversationId: id, isLoadingMessages: true, activeMessages: [] });
    try {
      const response = await aiApi.getConversation(id);
      if (response.success && response.data) {
        set({ activeMessages: response.data.messages || [] });
      }
    } catch (error) {
      console.error('Failed to load conversation messages:', error);
    } finally {
      set({ isLoadingMessages: false });
    }
  },

  createNewConversation: async (title) => {
    try {
      const response = await aiApi.createConversation(title);
      if (response.success && response.data) {
        const newConv = response.data;
        set((state) => ({
          conversations: [newConv, ...state.conversations],
          activeConversationId: newConv._id,
          activeMessages: [],
        }));
      }
    } catch (error) {
      console.error('Failed to create conversation:', error);
    }
  },

  deleteConversation: async (id) => {
    try {
      await aiApi.deleteConversation(id);
      set((state) => {
        const newConvs = state.conversations.filter(c => c._id !== id);
        return {
          conversations: newConvs,
          activeConversationId: state.activeConversationId === id ? null : state.activeConversationId,
          activeMessages: state.activeConversationId === id ? [] : state.activeMessages,
        };
      });
    } catch (error) {
      console.error('Failed to delete conversation:', error);
    }
  },

  sendMessage: async (message) => {
    const { activeConversationId } = get();
    let conversationId = activeConversationId;
    
    // If no active conversation, create one first
    if (!conversationId) {
      try {
        const res = await aiApi.createConversation();
        if (res.success && res.data) {
          const newConv = res.data;
          conversationId = newConv._id;
          set((state) => ({
            conversations: [newConv, ...state.conversations],
            activeConversationId: conversationId,
          }));
        } else {
          throw new Error('Failed to create conversation');
        }
      } catch (err) {
        console.error(err);
        return;
      }
    }

    // Optimistically add user message
    const userMsg: ChatMessage = { sender: 'user', content: message, createdAt: new Date().toISOString() };
    set((state) => ({
      activeMessages: [...state.activeMessages, userMsg],
      isAiTyping: true,
      streamingContent: '',
    }));

    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ conversationId, message }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        let errorMsg = 'Không thể kết nối đến Trợ lý AI';
        if (response.status === 429) {
          errorMsg = errorData?.error?.message || 'Bạn đã đạt giới hạn 50 tin nhắn hôm nay. Vui lòng quay lại vào ngày mai!';
        } else if (response.status === 401) {
          errorMsg = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
        } else if (errorData?.error?.message) {
          errorMsg = errorData.error.message;
        }
        toast.error(errorMsg);
        throw new Error(errorMsg);
      }

      if (!response.body) {
        throw new Error('Trình duyệt không hỗ trợ đọc luồng dữ liệu (ReadableStream)');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let aiContent = '';
      let streamBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        streamBuffer += decoder.decode(value, { stream: true });
        const lines = streamBuffer.split('\n');
        // Keep the last incomplete line in buffer
        streamBuffer = lines.pop() || '';
        
        for (const line of lines) {
          const trimmedLine = line.trim();
          if (trimmedLine.startsWith('data: ')) {
            const dataStr = trimmedLine.replace('data: ', '').trim();
            if (dataStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.conversationId && !get().activeConversationId) {
                set({ activeConversationId: parsed.conversationId });
              }
              if (parsed.content) {
                aiContent += parsed.content;
                set({ streamingContent: aiContent });
              }
              if (parsed.error) {
                toast.error(parsed.error);
              }
            } catch (e) {
              // Ignore partial JSON parse errors
            }
          }
        }
      }

      // Add full AI message
      const aiMsg: ChatMessage = { sender: 'ai', content: aiContent, createdAt: new Date().toISOString() };
      set((state) => ({
        activeMessages: [...state.activeMessages, aiMsg],
        isAiTyping: false,
        streamingContent: '',
      }));

      // Refresh conversations list to update title and last message
      get().fetchConversations();

    } catch (error: any) {
      console.error('Error during streaming:', error);
      set({ isAiTyping: false, streamingContent: '' });
      // If error hasn't been toasted yet
      if (!error?.message?.includes('Bạn đã đạt giới hạn') && !error?.message?.includes('Phiên đăng nhập')) {
        toast.error(error?.message || 'Có lỗi xảy ra khi trò chuyện với AI.');
      }
    }
  },

  clearStreamingContent: () => set({ streamingContent: '', isAiTyping: false }),
}));
