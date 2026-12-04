import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../src/session/SessionContext';
import { colors } from '../src/ui';

function useTaskNotificationNavigation() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const openTask = (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data;
      const taskId = data?.source === 'mentorai-task-reminder' ? data.taskId : null;
      if (typeof taskId !== 'string') return;

      router.push({ pathname: '/(tabs)/tasks', params: { taskId } });
      Notifications.clearLastNotificationResponse();
    };

    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) openTask(lastResponse);

    const subscription = Notifications.addNotificationResponseReceivedListener(openTask);
    return () => subscription.remove();
  }, []);
}

export default function RootLayout() {
  useTaskNotificationNavigation();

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
