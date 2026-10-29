import { create } from 'zustand';
import { Task } from '../types';
import { taskApi } from '../api/taskApi';
import toast from 'react-hot-toast';

interface DashboardStats {
  totalSubjects: number;
  totalTasks: number;
  completedTasks: number;
  completionPercentage: number;
  upcomingDeadlines: Task[];
}

interface DashboardState {
  stats: DashboardStats;
  isLoading: boolean;
  error: string | null;
  fetchStats: () => Promise<void>;
}

export const useDashboardStore = create<DashboardState>((set) => ({
  stats: {
    totalSubjects: 0,
    totalTasks: 0,
    completedTasks: 0,
    completionPercentage: 0,
    upcomingDeadlines: [],
  },
  isLoading: false,
  error: null,
  fetchStats: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await taskApi.getDashboardStats();
      if (res.success && res.data) {
        set({ stats: res.data, error: null });
      } else {
        set({ error: res.error?.message || 'Lỗi tải thống kê' });
        toast.error('Không thể tải dữ liệu thống kê');
      }
    } catch (error: any) {
      const msg = error.response?.data?.error?.message || error.message || 'Lỗi kết nối máy chủ';
      set({ error: msg });
      toast.error(msg);
    } finally {
      set({ isLoading: false });
    }
  },
}));
