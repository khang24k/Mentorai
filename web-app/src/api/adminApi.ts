import axiosClient from './axiosClient';
import {
  AdminDeleteUserResponse,
  AdminOverviewStats,
  AdminUserListResponse,
  AiApiKeyItem,
  AiKeyPoolStatus,
  AiKeyTestResult,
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

  deleteUser: (userId: string): Promise<ApiResponse<AdminDeleteUserResponse>> => {
    return axiosClient.delete(`/users/admin/users/${userId}`);
  },

  getAiKeysStatus: (): Promise<ApiResponse<AiKeyPoolStatus>> => {
    return axiosClient.get('/ai/admin/keys/status');
  },

  testAiKeys: (keyId?: string): Promise<ApiResponse<AiKeyTestResult>> => {
    return axiosClient.post('/ai/admin/keys/test', keyId ? { keyId } : {});
  },

  resetAiKey: (
    keyId: string
  ): Promise<ApiResponse<{ key: AiApiKeyItem; status: AiKeyPoolStatus }>> => {
    return axiosClient.post(`/ai/admin/keys/${keyId}/reset`);
  },

  toggleAiKey: (
    keyId: string,
    enabled: boolean
  ): Promise<ApiResponse<{ key: AiApiKeyItem; status: AiKeyPoolStatus }>> => {
    return axiosClient.patch(`/ai/admin/keys/${keyId}/toggle`, { enabled });
  },
};
