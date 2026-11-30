import { create } from 'zustand';
import { LoginInput, RegisterInput, User } from '../types';
import { authApi } from '../api/authApi';

interface StoredAuthSnapshot {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
}

interface AuthState extends StoredAuthSnapshot {
  isLoading: boolean;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  clearAuth: () => void;
  updateUser: (user: User) => void;
  fetchProfile: () => Promise<User | null>;
  setTokens: (access: string, refresh: string) => void;
  loadFromStorage: () => void;
}

const normalizeUser = (rawUser: User): User => ({
  ...rawUser,
  role: rawUser.role === 'ADMIN' ? 'ADMIN' : 'USER',
});

export const getDefaultHomeRoute = (user: User | null): string =>
  user?.role === 'ADMIN' ? '/admin' : '/dashboard';

const clearStorageAuth = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
};

const readStoredAuth = (): StoredAuthSnapshot => {
  try {
    const accessToken = localStorage.getItem('accessToken');
    const refreshToken = localStorage.getItem('refreshToken');
    const userStr = localStorage.getItem('user');

    if (accessToken && refreshToken && userStr) {
      const parsedUser = normalizeUser(JSON.parse(userStr) as User);
      return {
        user: parsedUser,
        accessToken,
        refreshToken,
        isAuthenticated: true,
      };
    }
  } catch {
    clearStorageAuth();
  }

  return {
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
  };
};

const initialAuth = readStoredAuth();

export const useAuthStore = create<AuthState>((set, get) => ({
  ...initialAuth,
  isLoading: false,

  login: async (input: LoginInput) => {
    set({ isLoading: true });
    try {
      const response = await authApi.login(input);
      const authData = response.data;
      if (!authData?.accessToken || !authData?.refreshToken || !authData?.user) {
        throw new Error('Phản hồi đăng nhập không hợp lệ.');
      }

      const accessToken = authData.accessToken;
      const refreshToken = authData.refreshToken;
      const user = normalizeUser(authData.user);
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(user));

      set({
        user,
        accessToken,
        refreshToken,
        isAuthenticated: true,
        isLoading: false,
      });

      return user;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  register: async (input: RegisterInput) => {
    set({ isLoading: true });
    try {
      const response = await authApi.register(input);
      const authData = response.data;
      if (!authData?.accessToken || !authData?.refreshToken || !authData?.user) {
        throw new Error('Phản hồi đăng ký không hợp lệ.');
      }

      const accessToken = authData.accessToken;
      const refreshToken = authData.refreshToken;
      const user = normalizeUser(authData.user);
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(user));

      set({
        user,
        accessToken,
        refreshToken,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  logout: async () => {
    try {
      if (localStorage.getItem('accessToken')) {
        await authApi.logout().catch(() => {});
      }
    } finally {
      get().clearAuth();
    }
  },

  clearAuth: () => {
    clearStorageAuth();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },

  updateUser: (user: User) => {
    const normalized = normalizeUser(user);
    localStorage.setItem('user', JSON.stringify(normalized));
    set({ user: normalized });
  },

  fetchProfile: async () => {
    const response = await authApi.getProfile();
    if (response.data) {
      const normalized = normalizeUser(response.data);
      localStorage.setItem('user', JSON.stringify(normalized));
      set({ user: normalized });
      return normalized;
    }
    return null;
  },

  setTokens: (access: string, refresh: string) => {
    localStorage.setItem('accessToken', access);
    localStorage.setItem('refreshToken', refresh);
    set({ accessToken: access, refreshToken: refresh, isAuthenticated: true });
  },

  loadFromStorage: () => {
    set(readStoredAuth());
  },
}));
