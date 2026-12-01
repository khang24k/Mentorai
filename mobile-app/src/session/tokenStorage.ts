import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'mentorai.accessToken';
const REFRESH_TOKEN_KEY = 'mentorai.refreshToken';
type SessionListener = () => void;
const listeners = new Set<SessionListener>();

export const tokenStorage = {
  getAccessToken: () => SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
  getRefreshToken: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  async save(accessToken: string, refreshToken: string) {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
    ]);
  },
  async clear() {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: SessionListener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};
