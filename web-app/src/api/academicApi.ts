import axiosClient from './axiosClient';
import type {
  AcademicCourse,
  AcademicSemester,
  ApiResponse,
  CourseGradesData,
  CourseMaterialItem,
  CourseScheduleInput,
  CurriculumData,
  CurriculumImportPreviewPayload,
  CurriculumProgressData,
  CurriculumTemplateSummary,
  GpaTrendsData,
  PrerequisiteViolation,
  ScheduleConflictWarning,
} from '../types';

export type { AcademicCourse, AcademicSchedule, AcademicSemester, GradeComponent } from '../types';

export interface SaveCurriculumResponse {
  curriculum: CurriculumData;
  warnings: string[];
  resetPerformed?: boolean;
}

export interface CurriculumResetConfirmation {
  confirmReset?: boolean;
  password?: string;
}

export interface EnrollCoursesResponse {
  semesterId: string;
  semesterName: string;
  enrolledCourses: AcademicCourse[];
  warnings: PrerequisiteViolation[];
}

export const academicApi = {
  getCurriculum: () => axiosClient.get<unknown, ApiResponse<CurriculumData | null>>('/academic/curriculum'),

  getCurriculumTemplates: () =>
    axiosClient.get<unknown, ApiResponse<CurriculumTemplateSummary[]>>('/academic/curriculum/templates'),

  getCurriculumProgress: () =>
    axiosClient.get<unknown, ApiResponse<CurriculumProgressData>>('/academic/curriculum/progress'),

  previewImportCurriculumFile: (
    file: File,
    metadata: { name?: string; university?: string; major?: string; cohort?: string } = {}
  ) => {
    const form = new FormData();
    form.append('file', file);
    Object.entries(metadata).forEach(([key, value]) => {
      if (value?.trim()) form.append(key, value.trim());
    });
    return axiosClient.post<unknown, ApiResponse<CurriculumImportPreviewPayload>>(
      '/academic/curriculum/import-preview',
      form,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
  },

  previewCurriculumTemplate: (templateCode: string) =>
    axiosClient.post<unknown, ApiResponse<CurriculumImportPreviewPayload>>(
      '/academic/curriculum/import-preview',
      { templateCode }
    ),

  applyCurriculumTemplate: (templateCode: string, resetConfirm?: CurriculumResetConfirmation) =>
    axiosClient.post<unknown, ApiResponse<SaveCurriculumResponse>>('/academic/curriculum', {
      templateCode,
      replaceExisting: true,
      ...(resetConfirm?.confirmReset
        ? { confirmReset: true, password: resetConfirm.password || '' }
        : {}),
    }),

  saveCurriculum: (
    payload: Record<string, unknown>,
    resetConfirm?: CurriculumResetConfirmation
  ) =>
    axiosClient.post<unknown, ApiResponse<SaveCurriculumResponse>>('/academic/curriculum', {
      ...payload,
      replaceExisting: true,
      ...(resetConfirm?.confirmReset
        ? { confirmReset: true, password: resetConfirm.password || '' }
        : {}),
    }),

  importCurriculum: (
    file: File,
    metadata: { name?: string; university?: string; major?: string; cohort?: string } = {},
    options?: CurriculumResetConfirmation & { replaceExisting?: boolean }
  ) => {
    const form = new FormData();
    form.append('file', file);
    Object.entries(metadata).forEach(([key, value]) => {
      if (value?.trim()) form.append(key, value.trim());
    });
    form.append('replaceExisting', options?.replaceExisting ? 'true' : 'false');
    if (options?.confirmReset) {
      form.append('confirmReset', 'true');
      form.append('password', options.password || '');
    }
    return axiosClient.post<unknown, ApiResponse<unknown>>('/academic/curriculum', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  getSemesters: () => axiosClient.get<unknown, ApiResponse<AcademicSemester[]>>('/academic/semesters'),

  createSemester: (data: Partial<AcademicSemester> & { name: string }) =>
    axiosClient.post<unknown, ApiResponse<AcademicSemester>>('/academic/semesters', data),

  updateSemester: (id: string, data: Partial<AcademicSemester>) =>
    axiosClient.put<unknown, ApiResponse<AcademicSemester>>(`/academic/semesters/${id}`, data),

  deleteSemester: (id: string) =>
    axiosClient.delete<unknown, ApiResponse<void>>(`/academic/semesters/${id}`),

  enrollCourse: (semesterId: string, data: Record<string, unknown>) =>
    axiosClient.post<unknown, ApiResponse<AcademicCourse>>(`/academic/semesters/${semesterId}/courses`, data),

  enrollCourses: (
    semesterId: string,
    payload: { courses: Array<Record<string, unknown>>; ignorePrerequisites?: boolean }
  ) =>
    axiosClient.post<unknown, ApiResponse<EnrollCoursesResponse>>(
      `/academic/semesters/${semesterId}/courses`,
      payload
    ),

  getCourses: (params?: Record<string, string>) =>
    axiosClient.get<unknown, ApiResponse<AcademicCourse[]>>('/academic/courses', { params }),

  getCourse: (id: string) =>
    axiosClient.get<unknown, ApiResponse<AcademicCourse>>(`/academic/courses/${id}`),

  updateCourse: (
    id: string,
    data: Omit<Partial<AcademicCourse>, 'schedules'> & {
      semesterId?: string;
      schedules?: CourseScheduleInput[];
    }
  ) =>
    axiosClient.put<
      unknown,
      ApiResponse<{ course: AcademicCourse; scheduleWarnings?: ScheduleConflictWarning[] }>
    >(`/academic/courses/${id}`, data),

  deleteCourse: (id: string) =>
    axiosClient.delete<unknown, ApiResponse<void>>(`/academic/courses/${id}`),

  getGrades: (courseId: string) =>
    axiosClient.get<unknown, ApiResponse<CourseGradesData>>(`/academic/courses/${courseId}/grades`),

  updateGrades: (courseId: string, data: Record<string, unknown>) =>
    axiosClient.put<unknown, ApiResponse<CourseGradesData>>(`/academic/courses/${courseId}/grades`, data),

  getGpaTrends: () =>
    axiosClient.get<unknown, ApiResponse<GpaTrendsData>>('/academic/analytics/gpa-trends'),

  getSemesterGpa: (semesterId: string) =>
    axiosClient.get<unknown, ApiResponse<unknown>>(`/academic/semesters/${semesterId}/gpa`),

  getCourseMaterials: (courseId: string, params?: { materialType?: string; category?: string }) =>
    axiosClient.get<unknown, ApiResponse<CourseMaterialItem[]>>(
      `/academic/courses/${courseId}/materials`,
      { params }
    ),

  createCourseMaterialFile: (courseId: string, formData: FormData) =>
    axiosClient.post<unknown, ApiResponse<CourseMaterialItem>>(
      `/academic/courses/${courseId}/materials`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    ),

  createCourseMaterialNoteOrLink: (
    courseId: string,
    payload: {
      title: string;
      materialType: 'NOTE' | 'LINK';
      category?: string;
      url?: string;
      content?: string;
    }
  ) =>
    axiosClient.post<unknown, ApiResponse<CourseMaterialItem>>(
      `/academic/courses/${courseId}/materials`,
      payload
    ),

  deleteMaterial: (materialId: string) =>
    axiosClient.delete<unknown, ApiResponse<void>>(`/academic/materials/${materialId}`),
};
