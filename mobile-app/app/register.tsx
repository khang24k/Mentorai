import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Link, Redirect, router } from 'expo-router';
import { errorMessage } from '../src/api/client';
import { useSession } from '../src/session/SessionContext';
import { BrandMark, Button, Card, Field, Page, Title, colors, styles } from '../src/ui';

export default function RegisterScreen() {
  const { user, signUp } = useSession();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    form?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  if (user) return <Redirect href="/(tabs)" />;

  const submit = async () => {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const nextErrors: typeof errors = {};

    if (trimmedName.length < 2) nextErrors.fullName = 'Họ và tên cần ít nhất 2 ký tự';
    if (!trimmedEmail) nextErrors.email = 'Vui lòng nhập email';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) nextErrors.email = 'Email không hợp lệ';
    if (password.length < 8 || password.length > 128) nextErrors.password = 'Mật khẩu cần từ 8 đến 128 ký tự';
    if (confirmPassword !== password) nextErrors.confirmPassword = 'Mật khẩu xác nhận không khớp';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await signUp({ fullName: trimmedName, email: trimmedEmail, password });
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

        <Card style={{ padding: 20, gap: 13 }}>
          <Title subtitle="Tạo tài khoản để quản lý lịch học, môn học và nhiệm vụ.">Đăng ký</Title>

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
            label="Họ và tên"
            value={fullName}
            onChangeText={(value) => {
              setFullName(value);
              if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
            }}
            placeholder="Nguyễn Văn A"
            autoCapitalize="words"
            error={errors.fullName}
          />

          <Field
            label="Email"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
            }}
            placeholder="nhapemail@example.com"
            keyboardType="email-address"
            error={errors.email}
          />

          <Field
            label="Mật khẩu (tối thiểu 8 ký tự)"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            placeholder="Tạo mật khẩu"
            secureTextEntry
            error={errors.password}
          />

          <Field
            label="Nhập lại mật khẩu"
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
            }}
            placeholder="Nhập lại mật khẩu"
            secureTextEntry
            error={errors.confirmPassword}
          />

          <Button title="Tạo tài khoản" onPress={() => void submit()} loading={busy} />

          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 4, marginTop: 4 }}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>Đã có tài khoản?</Text>
            <Link href="/login" asChild>
              <Pressable hitSlop={6}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                  Đăng nhập
                </Text>
              </Pressable>
            </Link>
          </View>
        </Card>
      </Page>
    </KeyboardAvoidingView>
  );
}
