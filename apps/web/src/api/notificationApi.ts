import axiosClient from './axiosClient';
import { ApiResponse, NotificationsResponse } from '../types';

export const notificationApi = {
  getNotifications: async (): Promise<ApiResponse<NotificationsResponse>> => {
    return axiosClient.get('/academic/notifications');
  },

  markAsRead: async (id: string): Promise<ApiResponse<void>> => {
    return axiosClient.patch(`/academic/notifications/${id}/read`);
  },

  markAllAsRead: async (): Promise<ApiResponse<void>> => {
    return axiosClient.patch('/academic/notifications/read-all');
  },
};

export default notificationApi;
