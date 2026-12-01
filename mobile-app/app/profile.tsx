import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Alert, Text, View } from 'react-native';
import api, { errorMessage } from '../src/api/client';
import { useSession } from '../src/session/SessionContext';
import type { User } from '../src/types';
import { Button, Card, Field, Page, Title, colors, styles } from '../src/ui';

export default function ProfileScreen() {
  const { user, updateUser, refreshProfile, signOut } = useSession();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshProfile()
        .then((fresh) => {
          if (fresh?.fullName) setFullName(fresh.fullName);
        })
        .catch(() => {});
    }, [refreshProfile])
  );

  const initials = (user?.fullName || user?.email || 'M').trim().charAt(0).toUpperCase();

  const saveProfile = async () => {
    const trimmed = fullName.trim();
    if (trimmed.length < 2 || trimmed.length > 255) {
      Alert.alert('Họ và tên chưa hợp lệ', 'Họ và tên phải từ 2 đến 255 ký tự.');
      return;
    }

    setSavingProfile(true);
    try {
      const response = await api.put<User>('/users/me', { fullName: trimmed });
      if (response?.data) {
        updateUser(response.data);
      } else if (user) {
        updateUser({ ...user, fullName: trimmed });
      }
      Alert.alert('Đã lưu', 'Hồ sơ cá nhân của bạn đã được cập nhật.');
    } catch (requestError) {
      Alert.alert('Không lưu được hồ sơ', errorMessage(requestError));
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async () => {
    if (!oldPassword) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      Alert.alert('Mật khẩu chưa hợp lệ', 'Mật khẩu mới phải từ 8 đến 128 ký tự.');
      return;
    }
    if (newPassword === oldPassword) {
      Alert.alert('Mật khẩu trùng lặp', 'Mật khẩu mới không được trùng mật khẩu hiện tại.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mật khẩu không khớp', 'Mật khẩu xác nhận không khớp.');
      return;
    }

    setSavingPassword(true);
    try {
      const response = await api.put<{ message?: string }>('/users/me/password', {
        oldPassword,
        newPassword,
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert(
        'Đổi mật khẩu thành công',
        response?.data?.message || 'Vui lòng đăng nhập lại bằng mật khẩu mới.',
        [
          {
            text: 'Đăng nhập lại',
            onPress: async () => {
              await signOut();
              router.replace('/login');
            },
          },
        ]
      );
    } catch (requestError) {
      Alert.alert('Không đổi được mật khẩu', errorMessage(requestError));
    } finally {
      setSavingPassword(false);
    }
  };

  const confirmSignOut = () =>
    Alert.alert('Đăng xuất?', 'Bạn có thể đăng nhập lại bất cứ lúc nào.', [
      { text: 'Ở lại', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/login');
        },
      },
    ]);

  return (
    <Page>
      <Card style={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 18,
              backgroundColor: colors.primaryLight,
              borderWidth: 1,
              borderColor: colors.skyBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: colors.primaryDeep, fontSize: 22, fontWeight: '700' }}>
              {initials}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '700' }}>
              {user?.fullName || 'Sinh viên'}
            </Text>
            <Text style={styles.small}>{user?.email || 'Tài khoản học tập'}</Text>
          </View>
        </View>
      </Card>

      <Card>
        <Title style={{ marginBottom: 0 }}>Thông tin cá nhân</Title>
        <Field
          label="Họ và tên"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Nhập họ tên"
          autoCapitalize="words"
        />
        <Field label="Email" value={user?.email || ''} editable={false} />
        {user?.username ? (
          <Field label="Tên đăng nhập" value={user.username} editable={false} />
        ) : null}
        <Button title="Lưu hồ sơ" onPress={() => void saveProfile()} loading={savingProfile} />
      </Card>

      <Card>
        <Text style={styles.heading}>Đổi mật khẩu</Text>
        <Field
          label="Mật khẩu hiện tại"
          value={oldPassword}
          onChangeText={setOldPassword}
          placeholder="Nhập mật khẩu hiện tại"
          secureTextEntry
        />
        <Field
          label="Mật khẩu mới (tối thiểu 8 ký tự)"
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="Nhập mật khẩu mới"
          secureTextEntry
        />
        <Field
          label="Nhập lại mật khẩu mới"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Xác nhận mật khẩu mới"
          secureTextEntry
        />
        <Button
          title="Đổi mật khẩu"
          variant="secondary"
          onPress={() => void savePassword()}
          loading={savingPassword}
        />
      </Card>

      <Card>
        <Text style={styles.heading}>Phiên đăng nhập</Text>
        <Text style={styles.small}>Đăng xuất khỏi tài khoản trên thiết bị này.</Text>
        <Button title="Đăng xuất" variant="danger" icon="log-out" onPress={confirmSignOut} />
      </Card>
    </Page>
  );
}
