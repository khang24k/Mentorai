import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client';
import { tokenStorage } from './tokenStorage';

export type MobileUser = { id?: string; email: string; fullName?: string; username?: string };
type SessionContextValue = {
  user: MobileUser | null;
  loading: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(input: { email: string; password: string; fullName: string; username?: string }): Promise<void>;
  signOut(): Promise<void>;
};
const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = tokenStorage.subscribe(() => setUser(null));
    void (async () => {
      try {
        const token = await tokenStorage.getAccessToken();
        if (token) {
          const response = await api.get<MobileUser>('/users/me');
          if (response?.success && response.data) setUser(response.data);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
    return unsubscribe;
  }, []);

  const value = useMemo<SessionContextValue>(() => ({
    user,
    loading,
    async signIn(email, password) {
      const response = await api.post<{ accessToken: string; refreshToken: string; user: MobileUser }>('/auth/login', { email, password });
      const data = response?.data;
      if (!response?.success || !data?.accessToken || !data?.refreshToken || !data?.user) {
        throw new Error(response?.error?.message || 'Phản hồi đăng nhập không hợp lệ.');
      }
      await tokenStorage.save(data.accessToken, data.refreshToken);
      setUser(data.user);
    },
    async signUp(input) {
      const response = await api.post<{ accessToken: string; refreshToken: string; user: MobileUser }>('/auth/register', input);
      const data = response?.data;
      if (!response?.success || !data?.accessToken || !data?.refreshToken || !data?.user) {
        throw new Error(response?.error?.message || 'Phản hồi đăng ký không hợp lệ.');
      }
      await tokenStorage.save(data.accessToken, data.refreshToken);
      setUser(data.user);
    },
    async signOut() {
      try { await api.post('/auth/logout'); } catch { /* local sign-out still wins */ }
      await tokenStorage.clear();
      setUser(null);
    },
  }), [user, loading]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside SessionProvider');
  return context;
}
