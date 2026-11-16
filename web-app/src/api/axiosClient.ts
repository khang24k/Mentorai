import axios from 'axios';

interface RefreshTokens {
  accessToken: string;
  refreshToken: string;
}

let refreshInFlight: Promise<RefreshTokens | null> | null = null;

const axiosClient = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use(
  (config) => {
    const accessToken = localStorage.getItem('accessToken');
    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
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
  async (error) => {
    const originalRequest = error.config;
    const requestUrl = originalRequest?.url || '';
    const isAuthEndpoint =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/refresh-token') ||
      requestUrl.includes('/auth/logout') ||
      requestUrl.includes('/auth/forgot-password') ||
      requestUrl.includes('/auth/verify-reset-otp') ||
      requestUrl.includes('/auth/reset-password');

    if (isAuthEndpoint) {
      return Promise.reject(error);
    }

    if (error.response?.status !== 401 || !originalRequest) {
      const { handleApiError } = await import('../utils/errorHandler');
      handleApiError(error);
      return Promise.reject(error);
    }

    const currentAccessToken = localStorage.getItem('accessToken');
    const requestAuthorization = originalRequest.headers?.Authorization || originalRequest.headers?.authorization;

    // If another request already refreshed the token, retry with it instead of
    // attempting to rotate the same refresh token a second time.
    if (
      !originalRequest._retry &&
      currentAccessToken &&
      requestAuthorization &&
      requestAuthorization !== `Bearer ${currentAccessToken}`
    ) {
      originalRequest._retry = true;
      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${currentAccessToken}`;
      return axiosClient(originalRequest);
    }

    if (!originalRequest._retry) {
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        originalRequest._retry = true;

        if (!refreshInFlight) {
          refreshInFlight = axios
            .post('/api/v1/auth/refresh-token', { refreshToken })
            .then((response): RefreshTokens | null => {
              const tokens = response.data?.data;
              if (!response.data?.success || !tokens?.accessToken) return null;

              const nextTokens = {
                accessToken: tokens.accessToken as string,
                refreshToken: (tokens.refreshToken as string) || refreshToken,
              };
              localStorage.setItem('accessToken', nextTokens.accessToken);
              localStorage.setItem('refreshToken', nextTokens.refreshToken);
              return nextTokens;
            })
            .catch(() => null)
            .finally(() => {
              refreshInFlight = null;
            });
        }

        const tokens = await refreshInFlight;
        if (tokens) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
          return axiosClient(originalRequest);
        }
      }
    }

    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    const { handleApiError } = await import('../utils/errorHandler');
    handleApiError(error);
    if (window.location.pathname !== '/login') window.location.href = '/login';
    return Promise.reject(error);
  }
);

export default axiosClient;
