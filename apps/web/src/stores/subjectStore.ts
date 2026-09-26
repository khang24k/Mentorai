import { create } from 'zustand';
import { Subject, CreateSubjectInput, UpdateSubjectInput } from '../types';
import { subjectApi } from '../api/subjectApi';

interface SubjectState {
  subjects: Subject[];
  isLoading: boolean;
  error: string | null;
  fetchSubjects: () => Promise<void>;
  createSubject: (data: CreateSubjectInput) => Promise<void>;
  updateSubject: (id: string, data: UpdateSubjectInput) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
}

export const useSubjectStore = create<SubjectState>((set) => ({
  subjects: [],
  isLoading: false,
  error: null,
  fetchSubjects: async () => {
    set({ isLoading: true });
    try {
      const res = await subjectApi.getAll();
      set({ subjects: res.data || [], error: null });
    } catch (error: any) {
      set({ error: error.message || 'Lỗi tải môn học' });
    } finally {
      set({ isLoading: false });
    }
  },
  createSubject: async (data) => {
    set({ isLoading: true });
    try {
      const res = await subjectApi.create(data);
      if (res.data) {
        set((state) => ({ subjects: [res.data!, ...state.subjects], error: null }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi thêm môn học' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  updateSubject: async (id, data) => {
    set({ isLoading: true });
    try {
      const res = await subjectApi.update(id, data);
      if (res.data) {
        set((state) => ({
          subjects: state.subjects.map((s) => (s.id === id ? res.data! : s)),
          error: null,
        }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi cập nhật môn học' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  deleteSubject: async (id) => {
    set({ isLoading: true });
    try {
      await subjectApi.delete(id);
      set((state) => ({
        subjects: state.subjects.filter((s) => s.id !== id),
        error: null,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Lỗi xóa môn học' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
}));
