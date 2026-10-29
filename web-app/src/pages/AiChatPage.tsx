import React, { useEffect, useRef, useState } from 'react';
import { useAiChatStore } from '../stores/aiChatStore';
import { ChatSidebar } from '../components/chat/ChatSidebar';
import { ChatMessage } from '../components/chat/ChatMessage';
import { ChatInput } from '../components/chat/ChatInput';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

export const AiChatPage: React.FC = () => {
  const navigate = useNavigate();
  const { 
    conversations, 
    activeConversationId, 
    activeMessages,
    isAiTyping,
    streamingContent,
    fetchConversations,
    selectConversation,
    createNewConversation,
    deleteConversation,
    sendMessage
  } = useAiChatStore();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages, streamingContent]);

  const handleNewConversation = async () => {
    await createNewConversation();
    if (window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa cuộc trò chuyện này?')) {
      await deleteConversation(id);
      toast.success('Đã xóa cuộc trò chuyện');
    }
  };

  const handleSendMessage = async (msg: string) => {
    await sendMessage(msg);
  };

  const suggestions = [
    "Giải thích khái niệm OOP trong Java",
    "Hướng dẫn cách học hiệu quả cho kỳ thi",
    "Tóm tắt kiến thức về cơ sở dữ liệu",
    "Làm sao để quản lý thời gian tốt hơn?"
  ];

  return (
    <div className="flex h-screen bg-white overflow-hidden font-sans">
      <ChatSidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelect={selectConversation}
        onNew={handleNewConversation}
        onDelete={handleDeleteConversation}
        isMobileOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full relative bg-white">
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between p-4 border-b border-slate-200 bg-white shadow-sm z-10">
          <div className="flex items-center">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="mr-3 text-slate-500 hover:text-slate-700 focus:outline-none"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-lg font-semibold text-slate-800">Trợ lý AI</h1>
          </div>
          <button 
            onClick={() => navigate('/dashboard')}
            className="text-sm text-blue-600 font-medium"
          >
            Đóng
          </button>
        </header>

        {/* Desktop Header Overlay for Home Button (optional, but good for navigation) */}
        <div className="hidden md:flex absolute top-4 right-6 z-10">
          <button 
            onClick={() => navigate('/dashboard')}
            className="flex items-center px-3 py-1.5 bg-white border border-slate-200 rounded-lg shadow-sm text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            Về trang chủ
          </button>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="max-w-4xl mx-auto h-full flex flex-col">
            {activeMessages.length === 0 && !activeConversationId ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mb-6">
                  <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">Xin chào! Tôi có thể giúp gì cho bạn?</h2>
                <p className="text-slate-500 mb-8 max-w-md">
                  Tôi là MentorAI, trợ lý học tập cá nhân của bạn. Bạn có thể hỏi tôi bất kỳ điều gì liên quan đến môn học, bài tập hoặc phương pháp học.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full max-w-2xl">
                  {suggestions.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => handleSendMessage(s)}
                      className="p-3 text-left border border-slate-200 rounded-xl hover:bg-slate-50 hover:border-blue-300 transition-colors text-sm text-slate-700"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="pb-10">
                {activeMessages.map((msg, index) => (
                  <ChatMessage 
                    key={index}
                    sender={msg.sender}
                    content={msg.content}
                    createdAt={msg.createdAt}
                  />
                ))}
                
                {isAiTyping && (
                  <ChatMessage 
                    sender="ai"
                    content={streamingContent}
                    isStreaming={true}
                  />
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Input Area */}
        <ChatInput onSend={handleSendMessage} disabled={isAiTyping} />
      </div>
    </div>
  );
};
