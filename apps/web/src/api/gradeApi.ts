import axiosClient from './axiosClient';
import { ApiResponse, SubjectGradesData, GradeItem, SemesterGpaSummary } from '../types';

export const gradeApi = {
  getSubjectGrades: async (subjectId: string): Promise<ApiResponse<SubjectGradesData>> => {
    return axiosClient.get(`/academic/subjects/${subjectId}/grades`);
  },

  updateSubjectGrades: async (
    subjectId: string,
    grades: GradeItem[]
  ): Promise<ApiResponse<SubjectGradesData>> => {
    return axiosClient.post(`/academic/subjects/${subjectId}/grades`, { grades });
  },

  getSemesterGpaSummary: async (): Promise<ApiResponse<SemesterGpaSummary>> => {
    return axiosClient.get('/academic/subjects/gpa/summary');
  },
};

export default gradeApi;
