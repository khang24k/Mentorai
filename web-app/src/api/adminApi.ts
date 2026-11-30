import axiosClient from './axiosClient';
import {
  AdminOverviewStats,
  AdminUserListResponse,
  ApiResponse,
  User,
  UserRole,
} from '../types';

export interface AdminListUsersParams {
  search?: string;
  role?: UserRole | 'ALL';
  page?: number;
  limit?: number;
}

export const adminApi = {
  getOverview: (): Promise<ApiResponse<AdminOverviewStats>> => {
    return axiosClient.get('/users/admin/overview');
  },

  listUsers: (params?: AdminListUsersParams): Promise<ApiResponse<AdminUserListResponse>> => {
    return axiosClient.get('/users/admin/users', { params });
  },

  updateUserRole: (userId: string, role: UserRole): Promise<ApiResponse<User>> => {
    return axiosClient.patch(`/users/admin/users/${userId}/role`, { role });
  },
};
