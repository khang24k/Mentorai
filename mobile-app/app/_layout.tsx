import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../src/session/SessionContext';
import { colors } from '../src/ui';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot-password" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="subject/[id]" options={{ headerShown: false }} />
          <Stack.Screen
            name="profile"
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Hồ sơ cá nhân',
              headerStyle: { backgroundColor: colors.card },
              headerTintColor: colors.ink,
              headerTitleStyle: { color: colors.ink, fontWeight: '700' },
              headerShadowVisible: false,
            }}
          />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
