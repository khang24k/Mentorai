import axiosClient from './axiosClient';
import {
  ApiResponse,
  AuthResponse,
  LoginInput,
  RefreshTokenResponse,
  RegisterInput,
  UpdateProfileInput,
  User,
} from '../types';

export const authApi = {
  register: (input: RegisterInput): Promise<ApiResponse<AuthResponse>> => {
    return axiosClient.post('/auth/register', input);
  },

  login: (input: LoginInput): Promise<ApiResponse<AuthResponse>> => {
    return axiosClient.post('/auth/login', input);
  },

  refreshToken: (refreshToken: string): Promise<ApiResponse<RefreshTokenResponse>> => {
    return axiosClient.post('/auth/refresh-token', { refreshToken });
  },

  logout: (): Promise<ApiResponse<void>> => {
    return axiosClient.post('/auth/logout');
  },

  getAuthProfile: (): Promise<ApiResponse<User>> => {
    return axiosClient.get('/auth/profile');
  },

  getProfile: (): Promise<ApiResponse<User>> => {
    return axiosClient.get('/users/me');
  },

  updateProfile: (input: UpdateProfileInput): Promise<ApiResponse<User>> =>
    axiosClient.put('/users/me', input),

  changePassword: (oldPassword: string, newPassword: string): Promise<ApiResponse<{ message: string }>> =>
    axiosClient.put('/users/me/password', { oldPassword, newPassword }),

  forgotPassword: (email: string): Promise<ApiResponse<{ message: string }>> =>
    axiosClient.post('/auth/forgot-password', { email }),

  verifyResetOtp: (email: string, code: string): Promise<ApiResponse<{ message: string; resetToken: string }>> =>
    axiosClient.post('/auth/verify-reset-otp', { email, code }),

  resetPassword: (resetToken: string, newPassword: string): Promise<ApiResponse<{ message: string }>> =>
    axiosClient.post('/auth/reset-password', { resetToken, newPassword }),
};
