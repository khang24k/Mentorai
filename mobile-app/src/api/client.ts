import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import { tokenStorage } from '../session/tokenStorage';

const DEFAULT_API_BASE_URL = 'https://mentorai.koreacentral.cloudapp.azure.com/api/v1';
const configuredBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
export const API_BASE_URL = (configuredBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');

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

async function refreshAccessToken(): Promise<string | null> {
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
  return refreshRequest;
}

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
      const nextAccessToken = await refreshAccessToken();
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

export async function uploadForm<T = unknown>(url: string, formData: FormData): Promise<ApiResponse<T>> {
  const send = async (token: string | null) => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${API_BASE_URL}${url}`, {
      method: 'POST',
      headers,
      body: formData,
    });
  };

  let accessToken = await tokenStorage.getAccessToken();
  let response = await send(accessToken);

  if (response.status === 401) {
    const nextToken = await refreshAccessToken();
    if (!nextToken) {
      await tokenStorage.clear();
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
    accessToken = nextToken;
    response = await send(accessToken);
  }

  const parsed = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!response.ok || !parsed?.success) {
    throw new Error(parsed?.error?.message || parsed?.message || `Không tải lên được tệp (HTTP ${response.status}).`);
  }
  return parsed;
}

export function errorCode(error: unknown): string | undefined {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiResponse | undefined;
    return typeof body?.error?.code === 'string' ? body.error.code : undefined;
  }
  return undefined;
}

export function errorMessage(
  error: unknown,
  fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.'
): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiResponse | undefined;
    const code = typeof body?.error?.code === 'string' ? body.error.code : undefined;
    const serverMessage = typeof body?.error?.message === 'string' ? body.error.message : '';
    const status = error.response?.status;

    switch (code) {
      case 'ERR_AUTH_FORBIDDEN':
        return serverMessage || 'Bạn không có quyền thực hiện thao tác quản trị này.';
      case 'ERR_AI_TIMEOUT':
        return serverMessage || 'Yêu cầu tới AI quá thời gian chờ. Vui lòng thử lại sau.';
      case 'ERR_AI_ALL_KEYS_EXHAUSTED':
        return (
          serverMessage ||
          'Tất cả API key AI hiện đều đang bận hoặc không khả dụng. Vui lòng thử lại sau hoặc kiểm tra trong trang Quản trị.'
        );
      case 'ERR_AI_RATE_LIMITED':
        return serverMessage || 'API key AI đang vượt giới hạn tần suất (429). Vui lòng thử lại sau ít phút.';
      case 'ERR_AI_KEY_INVALID':
        return serverMessage || 'API key AI không hợp lệ hoặc đã bị thu hồi.';
      case 'ERR_AI_QUOTA_EXCEEDED':
        return serverMessage || 'API key AI đã hết hạn mức sử dụng (quota).';
      case 'ERR_AI_PROVIDER_OVERLOADED':
        return serverMessage || 'Hệ thống AI đang quá tải tạm thời. Vui lòng thử lại sau.';
      case 'ERR_AI_NETWORK_ERROR':
        return serverMessage || 'Không thể kết nối tới máy chủ AI.';
      case 'ERR_AI_MODEL_UNAVAILABLE':
        return serverMessage || 'Model AI hiện không khả dụng.';
      case 'ERR_AI_INVALID_OUTPUT':
        return serverMessage || 'AI trả về định dạng dữ liệu chưa hợp lệ. Vui lòng thử lại.';
      case 'ERR_AI_NOT_CONFIGURED':
        return serverMessage || 'Dịch vụ AI chưa được cấu hình API key.';
      case 'ERR_OPENROUTER_FAILED':
      case 'ERR_OPENROUTER_STREAM_FAILED':
      case 'ERR_AI_STREAM_FAILED':
        return serverMessage || 'Lỗi kết nối hoặc xử lý phản hồi từ AI.';
      case 'ERR_AI_MATERIAL_NO_TEXT':
        return serverMessage || 'Tài liệu này chưa có văn bản trích xuất để AI xử lý.';
      case 'ERR_ACAD_CURRICULUM_RESET_CONFIRMATION_REQUIRED':
        return (
          serverMessage ||
          'Bạn đã thiết lập học kỳ. Vui lòng xác nhận xóa toàn bộ dữ liệu trước đó và nhập mật khẩu để tiếp tục.'
        );
      case 'ERR_AUTH_VERIFICATION_UNAVAILABLE':
        return (
          serverMessage ||
          'Không thể kết nối dịch vụ xác thực để kiểm tra mật khẩu. Vui lòng thử lại sau.'
        );
      case 'ERR_INTERNAL_NOT_CONFIGURED':
        return serverMessage || 'Hệ thống chưa cấu hình xác thực nội bộ.';
      case 'ERR_SYS_503':
        return serverMessage && !/^Service Unavailable$/i.test(serverMessage)
          ? serverMessage
          : 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
      case 'ERR_SYS_500':
        return 'Lỗi máy chủ hệ thống. Vui lòng thử lại sau.';
      default:
        break;
    }

    const isGenericEnglishPlaceholder =
      !serverMessage || /^(Internal Server Error|Service Unavailable)$/i.test(serverMessage.trim());

    switch (status) {
      case 401:
        return 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.';
      case 429:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.';
      case 500:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Lỗi máy chủ hệ thống. Vui lòng thử lại sau.';
      case 502:
      case 503:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
      case 504:
        return !isGenericEnglishPlaceholder
          ? serverMessage
          : 'Yêu cầu tới dịch vụ AI quá thời gian chờ. Vui lòng thử lại sau.';
      default:
        if (serverMessage) return serverMessage;
        break;
    }

    if (error.code === 'ECONNABORTED') return 'Kết nối quá thời gian. Vui lòng thử lại.';
    if (!error.response) return `Không kết nối được API (${API_BASE_URL}). Hãy kiểm tra cấu hình EXPO_PUBLIC_API_BASE_URL và mạng.`;
  }
  return error instanceof Error ? error.message : fallback;
}

export default client;
