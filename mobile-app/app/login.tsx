import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Link, Redirect, router } from 'expo-router';
import { errorMessage } from '../src/api/client';
import { useSession } from '../src/session/SessionContext';
import { BrandMark, Button, Card, Field, Page, Title, colors, styles } from '../src/ui';

export default function LoginScreen() {
  const { user, signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  if (user) return <Redirect href="/(tabs)" />;

  const submit = async () => {
    const trimmedEmail = email.trim();
    const nextErrors: { email?: string; password?: string } = {};
    if (!trimmedEmail) nextErrors.email = 'Vui lòng nhập email';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) nextErrors.email = 'Email không hợp lệ';
    if (!password) nextErrors.password = 'Vui lòng nhập mật khẩu';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await signIn(trimmedEmail, password);
      router.replace('/(tabs)');
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Page style={{ flexGrow: 1, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', marginBottom: 8 }}>
          <View
            style={{
              padding: 8,
              borderRadius: 16,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.line,
            }}
          >
            <BrandMark size={40} />
          </View>
        </View>

        <Card style={{ padding: 20, gap: 14 }}>
          <Title subtitle="Tiếp tục kế hoạch học tập của bạn.">Đăng nhập</Title>

          {errors.form ? (
            <View
              style={{
                backgroundColor: colors.redSoft,
                borderWidth: 1,
                borderColor: colors.redBorder,
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              <Text style={styles.error}>{errors.form}</Text>
            </View>
          ) : null}

          <Field
            label="Email"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (errors.email || errors.form) setErrors((prev) => ({ ...prev, email: undefined, form: undefined }));
            }}
            placeholder="nhapemail@example.com"
            keyboardType="email-address"
            error={errors.email}
          />

          <Field
            label="Mật khẩu"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (errors.password || errors.form) setErrors((prev) => ({ ...prev, password: undefined, form: undefined }));
            }}
            placeholder="Nhập mật khẩu"
            secureTextEntry
            error={errors.password}
          />

          <View style={{ alignItems: 'flex-end' }}>
            <Link href="/forgot-password" asChild>
              <Pressable hitSlop={6}>
                <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 13 }}>
                  Quên mật khẩu?
                </Text>
              </Pressable>
            </Link>
          </View>

          <Button title="Đăng nhập" onPress={() => void submit()} loading={busy} />

          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: 4 }}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Chưa có tài khoản?</Text>
            <Link href="/register" asChild>
              <Pressable hitSlop={6}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                  Đăng ký ngay
                </Text>
              </Pressable>
            </Link>
          </View>
        </Card>

        <Text style={{ textAlign: 'center', color: colors.placeholder, fontSize: 12, marginTop: 4 }}>
          Hệ thống quản lý học tập dành cho sinh viên
        </Text>
      </Page>
    </KeyboardAvoidingView>
  );
}
