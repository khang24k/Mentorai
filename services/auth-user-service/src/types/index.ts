import { Request } from 'express';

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
    email: string;
  };
}

export interface RegisterInput {
  email: string;
  password?: string;
  fullName: string;
  username: string;
}

export interface LoginInput {
  email: string;
  password?: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface UpdateProfileInput {
  fullName?: string;
  university?: string;
  major?: string;
  targetGpa?: number;
}

export interface UpdateAvatarInput {
  avatarUrl: string;
}

export interface ChangePasswordInput {
  oldPassword: string;
  newPassword: string;
}

export interface UserProfileResponse {
  id: string;
  username: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  university?: string | null;
  major?: string | null;
  targetGpa?: number | null;
  createdAt: Date;
  updatedAt: Date;
}
