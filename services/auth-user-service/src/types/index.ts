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
