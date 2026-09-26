import axiosClient from './axiosClient';
import { StudyPlan, CreateStudyPlanInput, UpdateStudyPlanInput, ApiResponse } from '../types';
import { toFrontend, toBackend } from '../utils/transformer';

export const planApi = {
  getAll: async (): Promise<ApiResponse<StudyPlan[]>> => {
    const res = await axiosClient.get<any, ApiResponse>('/academic/plans');
    return { ...res, data: res.data?.map(toFrontend) };
  },
  getById: async (id: string): Promise<ApiResponse<StudyPlan>> => {
    const res = await axiosClient.get<any, ApiResponse>(`/academic/plans/${id}`);
    return { ...res, data: toFrontend(res.data) };
  },
  create: async (data: CreateStudyPlanInput): Promise<ApiResponse<StudyPlan>> => {
    const res = await axiosClient.post<any, ApiResponse>('/academic/plans', toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },
  update: async (id: string, data: UpdateStudyPlanInput): Promise<ApiResponse<StudyPlan>> => {
    const res = await axiosClient.put<any, ApiResponse>(`/academic/plans/${id}`, toBackend(data));
    return { ...res, data: toFrontend(res.data) };
  },
  delete: (id: string) => axiosClient.delete<any, ApiResponse<void>>(`/academic/plans/${id}`),
};
