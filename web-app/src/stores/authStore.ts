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
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  clearAuth: () => void;
  updateUser: (user: User) => void;
  fetchProfile: () => Promise<User | null>;
  setTokens: (access: string, refresh: string) => void;
  loadFromStorage: () => void;
}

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
      const parsedUser = JSON.parse(userStr) as User;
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

      const { accessToken, refreshToken, user } = authData;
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

  register: async (input: RegisterInput) => {
    set({ isLoading: true });
    try {
      const response = await authApi.register(input);
      const authData = response.data;
      if (!authData?.accessToken || !authData?.refreshToken || !authData?.user) {
        throw new Error('Phản hồi đăng ký không hợp lệ.');
      }

      const { accessToken, refreshToken, user } = authData;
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
    localStorage.setItem('user', JSON.stringify(user));
    set({ user });
  },

  fetchProfile: async () => {
    const response = await authApi.getProfile();
    if (response.data) {
      localStorage.setItem('user', JSON.stringify(response.data));
      set({ user: response.data });
      return response.data;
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
