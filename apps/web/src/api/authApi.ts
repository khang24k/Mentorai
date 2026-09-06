import axiosClient from './axiosClient';
import { LoginInput, RegisterInput, AuthResponse, User, ApiResponse } from '../types';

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
    return axiosClient.get('/auth/me');
  }
};
