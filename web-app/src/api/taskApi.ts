import axiosClient from './axiosClient';
import type {
  ApiResponse,
  CalendarEventsData,
  ProductivityAnalyticsData,
  ReminderChannel,
  TaskItem,
  TaskPriority,
  TaskReminder,
  TaskSource,
  TaskStatus,
  UpcomingDeadlinesData,
} from '../types';

export interface CreateReminderPayload {
  remindAt?: string;
  offsetMinutes?: number;
  channel?: ReminderChannel;
  message?: string | null;
  isEnabled?: boolean;
}

export interface CreateTaskPayload {
  courseId?: string | null;
  courseName?: string | null;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  estimatedMinutes?: number | null;
  source?: TaskSource;
  sortOrder?: number;
  reminders?: CreateReminderPayload[];
}

export interface UpdateTaskPayload {
  courseId?: string | null;
  courseName?: string | null;
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  estimatedMinutes?: number | null;
  sortOrder?: number;
}

export interface ListTasksParams {
  date?: string;
  from?: string;
  to?: string;
  status?: string;
  priority?: string;
  courseId?: string;
  search?: string;
  sortBy?: 'dueDate' | 'priority' | 'createdAt' | 'sortOrder';
}

export const taskApi = {
  getTasks: (params?: ListTasksParams) =>
    axiosClient.get<unknown, ApiResponse<TaskItem[]>>('/tasks', { params }),

  getTask: (taskId: string) =>
    axiosClient.get<unknown, ApiResponse<TaskItem>>(`/tasks/${taskId}`),

  createTask: (data: CreateTaskPayload) =>
    axiosClient.post<unknown, ApiResponse<TaskItem>>('/tasks', data),

  updateTask: (taskId: string, data: UpdateTaskPayload) =>
    axiosClient.put<unknown, ApiResponse<TaskItem>>(`/tasks/${taskId}`, data),

  updateTaskStatus: (taskId: string, status: TaskStatus, sortOrder?: number) =>
    axiosClient.patch<unknown, ApiResponse<TaskItem>>(`/tasks/${taskId}/status`, {
      status,
      ...(sortOrder !== undefined ? { sortOrder } : {}),
    }),

  deleteTask: (taskId: string) =>
    axiosClient.delete<unknown, ApiResponse<void>>(`/tasks/${taskId}`),

  getUpcomingDeadlines: (params?: {
    range?: '24h' | '7d';
    hours?: number;
    days?: number;
    includeOverdue?: boolean;
  }) =>
    axiosClient.get<unknown, ApiResponse<UpcomingDeadlinesData>>('/tasks/upcoming-deadlines', {
      params,
    }),

  createReminder: (taskId: string, data: CreateReminderPayload) =>
    axiosClient.post<unknown, ApiResponse<TaskReminder>>(`/tasks/${taskId}/reminders`, data),

  updateReminder: (
    reminderId: string,
    data: {
      remindAt?: string;
      offsetMinutes?: number | null;
      channel?: ReminderChannel;
      message?: string | null;
      isEnabled?: boolean;
    }
  ) => axiosClient.put<unknown, ApiResponse<TaskReminder>>(`/tasks/reminders/${reminderId}`, data),

  deleteReminder: (reminderId: string) =>
    axiosClient.delete<unknown, ApiResponse<void>>(`/tasks/reminders/${reminderId}`),

  getProductivityAnalytics: (params?: {
    startDate?: string;
    endDate?: string;
    days?: number;
    courseId?: string;
  }) =>
    axiosClient.get<unknown, ApiResponse<ProductivityAnalyticsData>>(
      '/tasks/analytics/productivity',
      { params }
    ),

  getCalendarEvents: (params?: {
    startDate?: string;
    endDate?: string;
    semesterId?: string;
    courseId?: string;
    includeClassSchedules?: boolean;
    includeDeadlines?: boolean;
    includeSelfStudy?: boolean;
  }) => axiosClient.get<unknown, ApiResponse<CalendarEventsData>>('/calendar/events', { params }),
};
