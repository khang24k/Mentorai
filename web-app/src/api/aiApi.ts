import axiosClient from './axiosClient';
import { ApiResponse, ChatConversation, ChatConversationDetail } from '../types';

export const aiApi = {
  getConversations: async (): Promise<ApiResponse<ChatConversation[]>> => {
    return axiosClient.get('/ai/conversations');
  },
  getConversation: async (id: string): Promise<ApiResponse<ChatConversationDetail>> => {
    return axiosClient.get(`/ai/conversations/${id}`);
  },
  createConversation: async (title?: string): Promise<ApiResponse<ChatConversation>> => {
    return axiosClient.post('/ai/conversations', { title });
  },
  deleteConversation: async (id: string): Promise<ApiResponse<void>> => {
    return axiosClient.delete(`/ai/conversations/${id}`);
  },
  updateTitle: async (id: string, title: string): Promise<ApiResponse<ChatConversation>> => {
    return axiosClient.patch(`/ai/conversations/${id}/title`, { title });
  },
  // Note: sendMessage uses fetch directly for SSE streaming, not axios
};
