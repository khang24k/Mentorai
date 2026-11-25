import { create } from 'zustand';
import { academicApi, AcademicCourse } from '../api/academicApi';
import { getApiErrorMessage } from '../utils/errorHandler';

interface AcademicCourseState {
  courses: AcademicCourse[];
  isLoading: boolean;
  error: string | null;
  fetchCourses: () => Promise<void>;
}

export const useSubjectStore = create<AcademicCourseState>((set) => ({
  courses: [],
  isLoading: false,
  error: null,
  fetchCourses: async () => {
    set({ isLoading: true, error: null });
    try {
      const response = await academicApi.getCourses();
      set({ courses: response.data || [], error: null });
    } catch (error: unknown) {
      set({ error: getApiErrorMessage(error, 'Không tải được môn học.') });
    } finally {
      set({ isLoading: false });
    }
  },
}));
