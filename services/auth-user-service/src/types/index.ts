import { Request } from 'express';

export type UserRole = 'USER' | 'ADMIN';

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface AuthRequest extends Request {
  user?: {
    userId: bigint;
    email?: string;
    role?: UserRole;
  };
}

export interface RegisterInput {
  email: string;
  password: string;
  fullName: string;
  username?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface UpdateProfileInput {
  fullName: string;
}

export interface ChangePasswordInput {
  oldPassword: string;
  newPassword: string;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminOverviewStats {
  totalUsers: number;
  totalAdmins: number;
  totalRegularUsers: number;
  newUsersLast7Days: number;
  activeRefreshSessions: number;
}

export interface AdminUserListQuery {
  search?: string;
  role?: UserRole | 'ALL';
  page?: number;
  limit?: number;
}

export interface AdminUserListResult {
  items: UserProfile[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminDeletedUserResult {
  id: string;
  deletedAt: Date;
}
