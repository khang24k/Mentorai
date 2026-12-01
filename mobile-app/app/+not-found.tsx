import { Link, Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { Button, colors } from '@/src/ui';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Không tìm thấy trang', headerShown: true }} />
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 12,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink }}>
          Trang này không tồn tại
        </Text>
        <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>
          Đường dẫn bạn vừa mở không có trong ứng dụng.
        </Text>
        <Link href="/" asChild>
          <Button title="Về trang chính" size="sm" onPress={() => {}} />
        </Link>
      </View>
    </>
  );
}
