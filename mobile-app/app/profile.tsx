import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import api, { errorMessage } from '../src/api/client';
import { useSession } from '../src/session/SessionContext';
import { Button, Card, Field, Page, Title, colors, styles } from '../src/ui';

export default function ProfileScreen() {
  const { user, signOut } = useSession();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [busy, setBusy] = useState(false);
  const initials = (user?.fullName || user?.email || 'M').trim().charAt(0).toUpperCase();

  const save = async () => {
    setBusy(true);
    try {
      const response = await api.put('/users/me', { fullName: fullName.trim() });
      if (response?.data) Alert.alert('Đã lưu', 'Hồ sơ của bạn đã được cập nhật.');
    } catch (requestError) {
      Alert.alert('Không lưu được hồ sơ', errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const confirmSignOut = () => Alert.alert('Đăng xuất?', 'Bạn có thể đăng nhập lại bất cứ lúc nào.', [
    { text: 'Ở lại', style: 'cancel' },
    { text: 'Đăng xuất', style: 'destructive', onPress: async () => { await signOut(); router.replace('/login'); } },
  ]);

  return (
    <Page>
      <Title subtitle="Thông tin cá nhân và tài khoản MentorAI.">Hồ sơ</Title>

      <Card style={{ padding: 18, backgroundColor: '#1A1C36', borderColor: '#39355F' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 66, height: 66, borderRadius: 23, backgroundColor: '#302A61', borderWidth: 1, borderColor: '#514A87', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#C6BFFF', fontSize: 25, fontWeight: '900' }}>{initials}</Text>
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.ink, fontSize: 19, fontWeight: '900' }}>{user?.fullName || 'Người học MentorAI'}</Text>
            <Text style={{ color: '#B9B6D2', fontSize: 13 }}>{user?.email || 'Tài khoản học tập'}</Text>
            <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900', letterSpacing: 1 }}>KHÔNG GIAN HỌC TẬP</Text>
          </View>
        </View>
      </Card>

      <View style={{ gap: 5, marginTop: 2 }}>
        <Text style={styles.heading}>Thông tin tài khoản</Text>
        <Text style={styles.small}>Tên hiển thị được dùng trong lời chào và hồ sơ của bạn.</Text>
      </View>
      <Card>
        <Field label="Họ và tên" value={fullName} onChangeText={setFullName} placeholder="Họ tên" />
        <Field label="Email" value={user?.email || ''} editable={false} />
        <Field label="Tên đăng nhập" value={user?.username || ''} editable={false} />
        <Button title="Lưu thay đổi" onPress={() => void save()} loading={busy} />
      </Card>

      <Card style={{ borderColor: '#49303A' }}>
        <Text style={styles.heading}>Phiên đăng nhập</Text>
        <Text style={styles.small}>Đăng xuất khỏi MentorAI trên thiết bị này.</Text>
        <Button title="Đăng xuất" secondary onPress={confirmSignOut} />
      </Card>
    </Page>
  );
}
