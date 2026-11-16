import { create } from 'zustand';
import { academicApi, AcademicCourse } from '../api/academicApi';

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
    } catch (error: any) {
      set({ error: error.response?.data?.error?.message || error.message || 'Không tải được môn học.' });
    } finally {
      set({ isLoading: false });
    }
  },
}));
