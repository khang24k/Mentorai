import { create } from 'zustand';
import { Task, CreateTaskInput, UpdateTaskInput } from '../types';
import { taskApi } from '../api/taskApi';

interface TaskState {
  tasks: Task[];
  isLoading: boolean;
  error: string | null;
  fetchTasks: (filters?: Record<string, string>) => Promise<void>;
  createTask: (data: CreateTaskInput) => Promise<void>;
  updateTask: (id: string, data: UpdateTaskInput) => Promise<void>;
  updateTaskStatus: (id: string, status: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  bulkCompleteTasks: (ids: string[]) => Promise<void>;
  bulkDeleteTasks: (ids: string[]) => Promise<void>;
}

export const useTaskStore = create<TaskState>((set) => ({
  tasks: [],
  isLoading: false,
  error: null,
  fetchTasks: async (filters) => {
    set({ isLoading: true });
    try {
      const res = await taskApi.getAll(filters);
      set({ tasks: res.data || [], error: null });
    } catch (error: any) {
      set({ error: error.message || 'Lỗi tải nhiệm vụ' });
    } finally {
      set({ isLoading: false });
    }
  },
  createTask: async (data) => {
    set({ isLoading: true });
    try {
      const res = await taskApi.create(data);
      if (res.data) {
        set((state) => ({ tasks: [res.data!, ...state.tasks], error: null }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi thêm nhiệm vụ' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  updateTask: async (id, data) => {
    set({ isLoading: true });
    try {
      const res = await taskApi.update(id, data);
      if (res.data) {
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? res.data! : t)),
          error: null,
        }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi cập nhật nhiệm vụ' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  updateTaskStatus: async (id, status) => {
    set({ isLoading: true });
    try {
      const res = await taskApi.updateStatus(id, status);
      if (res.data) {
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? res.data! : t)),
          error: null,
        }));
      }
    } catch (error: any) {
      set({ error: error.message || 'Lỗi cập nhật trạng thái' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  deleteTask: async (id) => {
    set({ isLoading: true });
    try {
      await taskApi.delete(id);
      set((state) => ({
        tasks: state.tasks.filter((t) => t.id !== id),
        error: null,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Lỗi xóa nhiệm vụ' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  bulkCompleteTasks: async (ids: string[]) => {
    set({ isLoading: true });
    try {
      await Promise.all(ids.map((id) => taskApi.updateStatus(id, 'Completed')));
      set((state) => ({
        tasks: state.tasks.map((t) => (ids.includes(t.id) ? { ...t, status: 'Completed' } : t)),
        error: null,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Lỗi cập nhật hàng loạt' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
  bulkDeleteTasks: async (ids: string[]) => {
    set({ isLoading: true });
    try {
      await Promise.all(ids.map((id) => taskApi.delete(id)));
      set((state) => ({
        tasks: state.tasks.filter((t) => !ids.includes(t.id)),
        error: null,
      }));
    } catch (error: any) {
      set({ error: error.message || 'Lỗi xóa hàng loạt' });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },
}));
