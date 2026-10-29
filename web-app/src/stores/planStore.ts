import { create } from 'zustand';
import { StudyPlan, CreateStudyPlanInput, UpdateStudyPlanInput } from '../types';
import { planApi } from '../api/planApi';

interface PlanState {
  plans: StudyPlan[];
  currentPlan: StudyPlan | null;
  isLoading: boolean;
  error: string | null;
  fetchPlans: () => Promise<void>;
  fetchPlanById: (id: string) => Promise<void>;
  createPlan: (data: CreateStudyPlanInput) => Promise<void>;
  updatePlan: (id: string, data: UpdateStudyPlanInput) => Promise<void>;
  deletePlan: (id: string) => Promise<void>;
}

export const usePlanStore = create<PlanState>((set) => ({
  plans: [],
  currentPlan: null,
  isLoading: false,
  error: null,

  fetchPlans: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await planApi.getAll();
      set({ plans: res.data || [], error: null });
    } catch (error: any) {
      set({ error: error.message || 'Lỗi tải kế hoạch học tập' });
    } finally {
      set({ isLoading: false });
    }
  },

  fetchPlanById: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await planApi.getById(id);
      set({ currentPlan: res.data || null, error: null });
    } catch (error: any) {
      set({ error: error.message || 'Lỗi tải chi tiết kế hoạch' });
    } finally {
      set({ isLoading: false });
    }
  },

  createPlan: async (data) => {
    set({ isLoading: true });
    try {
      const res = await planApi.create(data);
      if (res.data) {
        set((state) => ({ plans: [res.data!, ...state.plans], error: null }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi tạo kế hoạch' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },

  updatePlan: async (id, data) => {
    set({ isLoading: true });
    try {
      const res = await planApi.update(id, data);
      if (res.data) {
        set((state) => ({
          plans: state.plans.map((p) => (p.id === id ? res.data! : p)),
          currentPlan: state.currentPlan?.id === id ? res.data! : state.currentPlan,
          error: null,
        }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi cập nhật kế hoạch' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },

  deletePlan: async (id) => {
    set({ isLoading: true });
    try {
      await planApi.delete(id);
      set((state) => ({
        plans: state.plans.filter((p) => p.id !== id),
        currentPlan: state.currentPlan?.id === id ? null : state.currentPlan,
        error: null,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Lỗi xóa kế hoạch' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
}));
