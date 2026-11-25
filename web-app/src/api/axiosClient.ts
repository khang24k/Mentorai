import axios, { AxiosError, AxiosHeaders, AxiosRequestConfig } from 'axios';

interface RefreshTokens {
  accessToken: string;
  refreshToken: string;
}

interface RetryableRequestConfig extends AxiosRequestConfig {
  _retry?: boolean;
  _refreshed?: boolean;
}

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

const PUBLIC_OR_SESSION_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/refresh-token',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/verify-reset-otp',
  '/auth/reset-password',
];

let refreshInFlight: Promise<RefreshTokens | null> | null = null;
let isHandlingSessionExpiry = false;

const isAuthEndpointUrl = (url: string): boolean => {
  const cleanUrl = url.split('?')[0].replace(/\/+$/, '');
  return PUBLIC_OR_SESSION_AUTH_PATHS.some(
    (path) => cleanUrl === path || cleanUrl === `${API_BASE_URL}${path}` || cleanUrl.endsWith(path)
  );
};

const getAuthorizationHeader = (headers?: AxiosRequestConfig['headers']): string | undefined => {
  if (!headers) return undefined;
  if (typeof (headers as AxiosHeaders).get === 'function') {
    const value =
      (headers as AxiosHeaders).get('Authorization') ??
      (headers as AxiosHeaders).get('authorization');
    return typeof value === 'string' ? value : undefined;
  }
  const record = headers as Record<string, unknown>;
  const value = record.Authorization ?? record.authorization;
  return typeof value === 'string' ? value : undefined;
};

const setAuthorizationHeader = (config: AxiosRequestConfig, token: string): void => {
  if (!config.headers) {
    config.headers = new AxiosHeaders();
  }
  if (typeof (config.headers as AxiosHeaders).set === 'function') {
    (config.headers as AxiosHeaders).set('Authorization', `Bearer ${token}`);
  } else {
    (config.headers as Record<string, unknown>).Authorization = `Bearer ${token}`;
  }
};

const stripUserHeader = (headers?: AxiosRequestConfig['headers']): void => {
  if (!headers) return;
  if (typeof (headers as AxiosHeaders).delete === 'function') {
    (headers as AxiosHeaders).delete('X-User-Id');
    (headers as AxiosHeaders).delete('x-user-id');
  } else {
    delete (headers as Record<string, unknown>)['X-User-Id'];
    delete (headers as Record<string, unknown>)['x-user-id'];
  }
};

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use(
  (config) => {
    stripUserHeader(config.headers);
    const accessToken = localStorage.getItem('accessToken');
    if (accessToken) {
      setAuthorizationHeader(config, accessToken);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

axiosClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const requestUrl = originalRequest?.url || '';

    if (isAuthEndpointUrl(requestUrl)) {
      return Promise.reject(error);
    }

    if (error.response?.status !== 401 || !originalRequest) {
      return Promise.reject(error);
    }

    if (originalRequest._refreshed) {
      return Promise.reject(error);
    }

    const currentAccessToken = localStorage.getItem('accessToken');
    const requestAuthorization = getAuthorizationHeader(originalRequest.headers);

    // If another request already refreshed the token, retry with it instead of
    // attempting to rotate the same refresh token a second time.
    if (
      !originalRequest._retry &&
      currentAccessToken &&
      requestAuthorization &&
      requestAuthorization !== `Bearer ${currentAccessToken}`
    ) {
      originalRequest._retry = true;
      originalRequest._refreshed = true;
      setAuthorizationHeader(originalRequest, currentAccessToken);
      return axiosClient(originalRequest);
    }

    if (!originalRequest._retry) {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        originalRequest._retry = true;

        if (!refreshInFlight) {
          refreshInFlight = axios
            .post(`${API_BASE_URL}/auth/refresh-token`, { refreshToken })
            .then(async (response): Promise<RefreshTokens | null> => {
              const tokens = response.data?.data;
              if (!response.data?.success || !tokens?.accessToken) return null;

              const nextTokens: RefreshTokens = {
                accessToken: tokens.accessToken as string,
                refreshToken: (tokens.refreshToken as string) || refreshToken,
              };
              const { useAuthStore } = await import('../stores/authStore');
              useAuthStore.getState().setTokens(nextTokens.accessToken, nextTokens.refreshToken);
              return nextTokens;
            })
            .catch(() => null)
            .finally(() => {
              refreshInFlight = null;
            });
        }

        const tokens = await refreshInFlight;
        if (tokens) {
          originalRequest._refreshed = true;
          setAuthorizationHeader(originalRequest, tokens.accessToken);
          return axiosClient(originalRequest);
        }
      }
    }

    const { useAuthStore } = await import('../stores/authStore');
    useAuthStore.getState().clearAuth();

    if (!isHandlingSessionExpiry) {
      isHandlingSessionExpiry = true;
      const { handleApiError } = await import('../utils/errorHandler');
      handleApiError(error);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      window.setTimeout(() => {
        isHandlingSessionExpiry = false;
      }, 1500);
    }

    return Promise.reject(error);
  }
);

export default axiosClient;
