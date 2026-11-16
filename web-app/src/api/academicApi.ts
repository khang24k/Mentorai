import axiosClient from './axiosClient';
import { ApiResponse } from '../types';

export interface AcademicSemester {
  id: string;
  name: string;
  academicYear?: string | null;
  termOrder: number;
  startDate?: string | null;
  endDate?: string | null;
  status: 'PLANNED' | 'ONGOING' | 'COMPLETED';
  targetGpa4?: number | null;
  notes?: string | null;
  summary?: { totalCourses: number; displayCredits: number; semesterGpa4: number | null };
  courses?: AcademicCourse[];
}

export interface AcademicSchedule {
  id: string;
  dayOfWeek: number;
  dayLabel: string;
  startTime: string;
  endTime: string;
  startDate?: string | null;
  endDate?: string | null;
  weekInterval?: number;
  excludedDates?: string[];
  room?: string | null;
  sessionType?: string;
}

export interface AcademicCourse {
  id: string;
  semesterId: string;
  semester: Pick<AcademicSemester, 'id' | 'name' | 'academicYear' | 'termOrder' | 'status'>;
  subjectCode?: string | null;
  classCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods: number;
  practicePeriods: number;
  instructorName?: string | null;
  roomDefault?: string | null;
  colorCode?: string | null;
  status: string;
  finalScore10?: number | null;
  finalScore4?: number | null;
  letterGrade?: string | null;
  targetLetterGrade?: string | null;
  schedules: AcademicSchedule[];
}

export interface GradeComponent {
  id: string;
  name: string;
  weightPercent: number;
  score: number | null;
  isFinalExam: boolean;
  sortOrder: number;
  notes?: string | null;
}

export const academicApi = {
  getCurriculum: () => axiosClient.get<any, ApiResponse<any>>('/academic/curriculum'),
  getCurriculumProgress: () => axiosClient.get<any, ApiResponse<any>>('/academic/curriculum/progress'),
  importCurriculum: (file: File, metadata: { name?: string; university?: string; major?: string; cohort?: string } = {}) => {
    const form = new FormData();
    form.append('file', file);
    Object.entries(metadata).forEach(([key, value]) => {
      if (value?.trim()) form.append(key, value.trim());
    });
    form.append('replaceExisting', 'false');
    return axiosClient.post<any, ApiResponse<any>>('/academic/curriculum', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getSemesters: () => axiosClient.get<any, ApiResponse<AcademicSemester[]>>('/academic/semesters'),
  createSemester: (data: Partial<AcademicSemester> & { name: string }) =>
    axiosClient.post<any, ApiResponse<AcademicSemester>>('/academic/semesters', data),
  updateSemester: (id: string, data: Partial<AcademicSemester>) =>
    axiosClient.put<any, ApiResponse<AcademicSemester>>(`/academic/semesters/${id}`, data),
  deleteSemester: (id: string) => axiosClient.delete<any, ApiResponse<void>>(`/academic/semesters/${id}`),
  enrollCourse: (semesterId: string, data: Record<string, unknown>) =>
    axiosClient.post<any, ApiResponse<any>>(`/academic/semesters/${semesterId}/courses`, data),
  getCourses: (params?: Record<string, string>) =>
    axiosClient.get<any, ApiResponse<AcademicCourse[]>>('/academic/courses', { params }),
  getCourse: (id: string) => axiosClient.get<any, ApiResponse<AcademicCourse>>(`/academic/courses/${id}`),
  updateCourse: (id: string, data: Partial<AcademicCourse>) =>
    axiosClient.put<any, ApiResponse<AcademicCourse>>(`/academic/courses/${id}`, data),
  deleteCourse: (id: string) => axiosClient.delete<any, ApiResponse<void>>(`/academic/courses/${id}`),
  getGrades: (courseId: string) =>
    axiosClient.get<any, ApiResponse<any>>(`/academic/courses/${courseId}/grades`),
  updateGrades: (courseId: string, data: Record<string, unknown>) =>
    axiosClient.put<any, ApiResponse<any>>(`/academic/courses/${courseId}/grades`, data),
  getGpaTrends: () => axiosClient.get<any, ApiResponse<any>>('/academic/analytics/gpa-trends'),
  getSemesterGpa: (semesterId: string) =>
    axiosClient.get<any, ApiResponse<any>>(`/academic/semesters/${semesterId}/gpa`),
};
