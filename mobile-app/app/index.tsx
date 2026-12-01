import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useSession } from '../src/session/SessionContext';
export default function Index() {
  const { user, loading } = useSession();
  if (loading) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator size="large" color="#3156D3" /></View>;
  return <Redirect href={user ? '/(tabs)' : '/login'} />;
}
