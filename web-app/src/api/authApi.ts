import axiosClient from './axiosClient';
import { LoginInput, RegisterInput, AuthResponse, User, ApiResponse, UpdateProfileInput } from '../types';

export const authApi = {
  register: (input: RegisterInput): Promise<ApiResponse<AuthResponse>> => {
    return axiosClient.post('/auth/register', input);
  },
  
  login: (input: LoginInput): Promise<ApiResponse<AuthResponse>> => {
    return axiosClient.post('/auth/login', input);
  },
  
  refreshToken: (token: string): Promise<ApiResponse<{ accessToken: string }>> => {
    return axiosClient.post('/auth/refresh-token', { refreshToken: token });
  },
  
  logout: (): Promise<ApiResponse<void>> => {
    return axiosClient.post('/auth/logout');
  },
  
  getProfile: (): Promise<ApiResponse<User>> => {
    return axiosClient.get('/users/me');
  },

  updateProfile: (input: UpdateProfileInput): Promise<ApiResponse<User>> => axiosClient.put('/users/me', input),
  updateAvatar: (avatarUrl: string): Promise<ApiResponse<User>> => axiosClient.patch('/users/me/avatar', { avatarUrl }),
  changePassword: (oldPassword: string, newPassword: string): Promise<ApiResponse<{ message: string }>> =>
    axiosClient.put('/users/me/password', { oldPassword, newPassword }),
  forgotPassword: (email: string): Promise<ApiResponse<{ message: string }>> =>
    axiosClient.post('/auth/forgot-password', { email }),
  verifyResetOtp: (email: string, code: string): Promise<ApiResponse<{ message: string; resetToken: string }>> =>
    axiosClient.post('/auth/verify-reset-otp', { email, code }),
  resetPassword: (resetToken: string, newPassword: string): Promise<ApiResponse<{ message: string }>> =>
    axiosClient.post('/auth/reset-password', { resetToken, newPassword }),
};
