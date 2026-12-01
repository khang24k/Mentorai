import { Feather } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../../src/session/SessionContext';
import { FeatherName, colors } from '../../src/ui';

const renderTabIcon =
  (name: FeatherName) =>
  ({ focused }: { focused: boolean }) => (
    <View
      style={{
        minWidth: 46,
        height: 30,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: focused ? colors.primaryLight : 'transparent',
      }}
    >
      <Feather
        name={name}
        size={19}
        color={focused ? colors.primaryDeep : colors.muted}
      />
    </View>
  );

export default function TabLayout() {
  const { user, loading } = useSession();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  if (!user) return <Redirect href="/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryDeep,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: 62 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
          borderTopColor: colors.line,
          backgroundColor: colors.card,
          borderTopWidth: 1,
        },
        tabBarItemStyle: { minWidth: 0, paddingHorizontal: 0 },
        tabBarLabelStyle: {
          fontSize: width < 360 ? 10 : 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Hôm nay', tabBarIcon: renderTabIcon('sun') }}
      />
      <Tabs.Screen
        name="calendar"
        options={{ title: 'Lịch học', tabBarIcon: renderTabIcon('calendar') }}
      />
      <Tabs.Screen
        name="tasks"
        options={{ title: 'Nhiệm vụ', tabBarIcon: renderTabIcon('check-square') }}
      />
      <Tabs.Screen
        name="academic"
        options={{ title: 'Học tập', tabBarIcon: renderTabIcon('book-open') }}
      />
      <Tabs.Screen
        name="ai"
        options={{ title: 'Hỏi đáp', tabBarIcon: renderTabIcon('message-square') }}
      />
    </Tabs>
  );
}
