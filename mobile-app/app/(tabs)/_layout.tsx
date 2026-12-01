import { Tabs } from 'expo-router';
import { Text, useWindowDimensions } from 'react-native';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../src/ui';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useSession } from '../../src/session/SessionContext';

const tabIcon = (glyph: string) => ({ color, focused }: { color: ColorValue | null; focused: boolean }) => (
  <View style={{ minWidth: 42, height: 32, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.pale : 'transparent' }}>
    <Text style={{ color: color || colors.muted, fontSize: focused ? 20 : 19, fontWeight: '700' }}>{glyph}</Text>
  </View>
);

export default function TabLayout() {
  const { user, loading } = useSession();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (loading) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><ActivityIndicator color={colors.primary} size="large" /></View>;
  if (!user) return <Redirect href="/login" />;
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    tabBarHideOnKeyboard: true,
    tabBarStyle: {
      height: 66 + insets.bottom,
      paddingTop: 7,
      paddingBottom: Math.max(insets.bottom, 7),
      borderTopColor: colors.line,
      backgroundColor: colors.bg,
      borderTopWidth: 1,
    },
    tabBarItemStyle: { minWidth: 0, paddingHorizontal: 0 },
    tabBarLabelStyle: { fontSize: width < 360 ? 9 : 10, fontWeight: '700', marginTop: 1 },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Hôm nay', tabBarIcon: tabIcon('⌂') }} />
    <Tabs.Screen name="tasks" options={{ title: 'Công việc', tabBarIcon: tabIcon('✓') }} />
    <Tabs.Screen name="calendar" options={{ title: 'Lịch', tabBarIcon: tabIcon('▦') }} />
    <Tabs.Screen name="academic" options={{ title: 'Học tập', tabBarIcon: tabIcon('▤') }} />
    <Tabs.Screen name="ai" options={{ title: 'AI', tabBarIcon: tabIcon('✦') }} />
  </Tabs>;
}
