import axiosClient from './axiosClient';
import { Subject, CreateSubjectInput, UpdateSubjectInput, ApiResponse } from '../types';
import { toFrontend, toBackend } from '../utils/transformer';

export const subjectApi = {
  getAll: async (): Promise<ApiResponse<Subject[]>> => {
    const res = await axiosClient.get<any, ApiResponse>('/academic/subjects');
    return { ...res, data: res.data?.map(toFrontend) };
  },
  getById: async (id: string): Promise<ApiResponse<Subject>> => {
    const res = await axiosClient.get<any, ApiResponse>(`/academic/subjects/${id}`);
    return { ...res, data: toFrontend(res.data) };
  },
  create: async (data: CreateSubjectInput): Promise<ApiResponse<Subject>> => {
    const res = await axiosClient.post<any, ApiResponse>('/academic/subjects', toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },
  update: async (id: string, data: UpdateSubjectInput): Promise<ApiResponse<Subject>> => {
    const res = await axiosClient.put<any, ApiResponse>(`/academic/subjects/${id}`, toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },
  delete: (id: string) => axiosClient.delete<any, ApiResponse<void>>(`/academic/subjects/${id}`),
};
