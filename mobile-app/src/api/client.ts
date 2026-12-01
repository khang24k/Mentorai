import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { tokenStorage } from '../session/tokenStorage';

const configuredBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
export const API_BASE_URL = (configuredBaseUrl || 'http://10.0.2.2:8000/api/v1').replace(/\/+$/, '');

export type ApiResponse<T = unknown> = {
  success: boolean;
  message?: string;
  data?: T;
  error?: { code?: string; message?: string; details?: unknown };
};
type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };
export type MobileApiClient = {
  get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>>;
  post<T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>>;
  put<T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>>;
  patch<T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<ApiResponse<T>>;
  delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>>;
};

let refreshRequest: Promise<string | null> | null = null;

function createApiClient(timeout: number): MobileApiClient {
  const transport = axios.create({ baseURL: API_BASE_URL, timeout });
  transport.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
    const accessToken = await tokenStorage.getAccessToken();
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
  });
  transport.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const request = error.config as RetryConfig | undefined;
      if (error.response?.status !== 401 || !request || request._retry || request.url?.includes('/auth/')) {
        return Promise.reject(error);
      }
      request._retry = true;
      if (!refreshRequest) {
        refreshRequest = (async () => {
          const refreshToken = await tokenStorage.getRefreshToken();
          if (!refreshToken) return null;
          try {
            const response = await axios.post(`${API_BASE_URL}/auth/refresh-token`, { refreshToken }, { timeout: 20000 });
            const data = response.data?.data;
            if (!response.data?.success || !data?.accessToken) return null;
            const nextRefreshToken = data.refreshToken || refreshToken;
            await tokenStorage.save(data.accessToken, nextRefreshToken);
            return data.accessToken as string;
          } catch {
            return null;
          } finally {
            refreshRequest = null;
          }
        })();
      }
      const nextAccessToken = await refreshRequest;
      if (!nextAccessToken) {
        await tokenStorage.clear();
        return Promise.reject(error);
      }
      request.headers.Authorization = `Bearer ${nextAccessToken}`;
      return transport(request);
    }
  );

  return {
    get: async <T = unknown>(url: string, config?: AxiosRequestConfig) => (await transport.get<ApiResponse<T>>(url, config)).data,
    post: async <T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig) => (await transport.post<ApiResponse<T>>(url, body, config)).data,
    put: async <T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig) => (await transport.put<ApiResponse<T>>(url, body, config)).data,
    patch: async <T = unknown>(url: string, body?: unknown, config?: AxiosRequestConfig) => (await transport.patch<ApiResponse<T>>(url, body, config)).data,
    delete: async <T = unknown>(url: string, config?: AxiosRequestConfig) => (await transport.delete<ApiResponse<T>>(url, config)).data,
  };
}

const client = createApiClient(20000);
export const aiClient = createApiClient(90000);

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiResponse | undefined;
    if (typeof body?.error?.message === 'string') return body.error.message;
    if (error.code === 'ECONNABORTED') return 'Kết nối quá thời gian. Vui lòng thử lại.';
    if (!error.response) return `Không kết nối được API (${API_BASE_URL}). Hãy kiểm tra cấu hình EXPO_PUBLIC_API_BASE_URL và mạng.`;
  }
  return error instanceof Error ? error.message : 'Đã xảy ra lỗi. Vui lòng thử lại.';
}

export default client;
