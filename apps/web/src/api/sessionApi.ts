import axiosClient from './axiosClient';
import { ApiResponse, StudySession, StudySessionHistoryResponse } from '../types';

export const sessionApi = {
  startSession: async (data: {
    subject_id?: string | null;
    task_id?: string | null;
    notes?: string;
  }): Promise<ApiResponse<StudySession>> => {
    return axiosClient.post('/academic/study-sessions/start', data);
  },

  endSession: async (
    sessionId: string,
    data: { duration_minutes: number; notes?: string }
  ): Promise<ApiResponse<StudySession>> => {
    return axiosClient.patch(`/academic/study-sessions/${sessionId}/end`, data);
  },

  getSessionHistory: async (): Promise<ApiResponse<StudySessionHistoryResponse>> => {
    return axiosClient.get('/academic/study-sessions/history');
  },
};

export default sessionApi;
