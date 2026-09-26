import axiosClient from './axiosClient';
import { Task, CreateTaskInput, UpdateTaskInput, ApiResponse } from '../types';
import { toFrontend, toBackend } from '../utils/transformer';

export const taskApi = {
  getAll: async (params?: Record<string, string>): Promise<ApiResponse<Task[]>> => {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    const res = await axiosClient.get<any, ApiResponse>(`/academic/tasks${query}`);
    return { ...res, data: res.data?.map(toFrontend) };
  },
  getById: async (id: string): Promise<ApiResponse<Task>> => {
    const res = await axiosClient.get<any, ApiResponse>(`/academic/tasks/${id}`);
    return { ...res, data: toFrontend(res.data) };
  },
  create: async (data: CreateTaskInput): Promise<ApiResponse<Task>> => {
    const res = await axiosClient.post<any, ApiResponse>('/academic/tasks', toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },
  update: async (id: string, data: UpdateTaskInput): Promise<ApiResponse<Task>> => {
    const res = await axiosClient.put<any, ApiResponse>(`/academic/tasks/${id}`, toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },
  updateStatus: async (id: string, status: string): Promise<ApiResponse<Task>> => {
    const res = await axiosClient.patch<any, ApiResponse>(`/academic/tasks/${id}/status`, toBackend({ status }));
    return { ...res, data: toFrontend(res.data) };
  },
  bulkUpdateStatus: (ids: string[], status: string) =>
    axiosClient.patch<any, ApiResponse>('/academic/tasks/bulk/status', toBackend({ ids, status })),
  bulkDelete: (ids: string[]) =>
    axiosClient.delete<any, ApiResponse>('/academic/tasks/bulk', { data: { ids } }),
  delete: (id: string) => axiosClient.delete<any, ApiResponse<void>>(`/academic/tasks/${id}`),
  getDashboardStats: async (): Promise<ApiResponse<any>> => {
    const res = await axiosClient.get<any, ApiResponse>('/academic/dashboard/stats');
    return { ...res, data: toFrontend(res.data) };
  },
};
