import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Link, router } from 'expo-router';
import api, { errorMessage } from '../src/api/client';
import { BrandMark, Button, Card, Field, Page, Title, colors, styles } from '../src/ui';

type ResetStep = 'email' | 'otp' | 'password';

const STEPS: Array<{ key: ResetStep; label: string }> = [
  { key: 'email', label: '1. Email' },
  { key: 'otp', label: '2. Mã OTP' },
  { key: 'password', label: '3. Mật khẩu mới' },
];

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState<ResetStep>('email');
  const [busy, setBusy] = useState(false);

  const normalizedEmail = email.trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (requestError) {
      Alert.alert('Không thể xử lý yêu cầu', errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const requestOtp = () => {
    if (!validEmail) {
      Alert.alert('Email chưa hợp lệ', 'Hãy nhập địa chỉ email bạn đã dùng để đăng ký.');
      return;
    }
    void run(async () => {
      const response = await api.post<{ message?: string }>('/auth/forgot-password', { email: normalizedEmail });
      setCode('');
      setResetToken('');
      setPassword('');
      setConfirmPassword('');
      setStep('otp');
      Alert.alert(
        'Đã gửi yêu cầu',
        response?.data?.message || 'Nếu email tồn tại, mã xác minh gồm 6 chữ số đã được gửi tới hộp thư của bạn.'
      );
    });
  };

  const verifyOtp = () => {
    if (!/^\d{6}$/.test(code.trim())) {
      Alert.alert('Mã OTP chưa hợp lệ', 'Mã xác minh gồm đúng 6 chữ số.');
      return;
    }
    void run(async () => {
      const response = await api.post<{ resetToken: string }>('/auth/verify-reset-otp', {
        email: normalizedEmail,
        code: code.trim(),
      });
      const token = response?.data?.resetToken;
      if (!response?.success || !token) throw new Error('Máy chủ chưa xác nhận mã OTP. Hãy thử gửi mã mới.');
      setResetToken(token);
      setStep('password');
    });
  };

  const changeEmail = () => {
    setCode('');
    setResetToken('');
    setPassword('');
    setConfirmPassword('');
    setStep('email');
  };

  const resetPassword = () => {
    if (password.length < 8 || password.length > 128) {
      Alert.alert('Mật khẩu chưa hợp lệ', 'Mật khẩu mới cần từ 8 đến 128 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Mật khẩu không khớp', 'Mật khẩu xác nhận phải giống mật khẩu mới.');
      return;
    }
    if (!resetToken) {
      changeEmail();
      Alert.alert('Phiên xác minh hết hạn', 'Hãy yêu cầu và xác minh mã OTP mới.');
      return;
    }
    void run(async () => {
      const response = await api.post('/auth/reset-password', { resetToken, newPassword: password });
      if (!response?.success) throw new Error(response?.error?.message || 'Không thể đổi mật khẩu.');
      setResetToken('');
      Alert.alert('Đổi mật khẩu thành công', 'Đăng nhập bằng mật khẩu mới của bạn.', [
        { text: 'Đến đăng nhập', onPress: () => router.replace('/login') },
      ]);
    });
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
          <Title subtitle="Xác minh email để tạo mật khẩu mới cho tài khoản.">Khôi phục mật khẩu</Title>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {STEPS.map((item, idx) => {
              const active = idx === stepIndex;
              const done = idx < stepIndex;
              return (
                <View
                  key={item.key}
                  style={{
                    flex: 1,
                    borderRadius: 10,
                    paddingVertical: 7,
                    paddingHorizontal: 6,
                    alignItems: 'center',
                    backgroundColor: active
                      ? colors.primaryLight
                      : done
                        ? colors.greenSoft
                        : colors.lineSubtle,
                    borderWidth: 1,
                    borderColor: active
                      ? colors.skyBorder
                      : done
                        ? colors.greenBorder
                        : colors.lineInput,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 11,
                      fontWeight: '600',
                      color: active ? colors.primaryDeep : done ? colors.green : colors.muted,
                    }}
                  >
                    {item.label}
                  </Text>
                </View>
              );
            })}
          </View>

          <Field
            label="Email tài khoản"
            value={email}
            onChangeText={(value) => {
              if (value !== email) changeEmail();
              setEmail(value);
            }}
            placeholder="nhapemail@example.com"
            keyboardType="email-address"
            editable={step === 'email'}
          />

          {step === 'email' ? (
            <>
              <Text style={styles.small}>
                Mã xác minh sẽ được gửi đến email nếu địa chỉ này thuộc một tài khoản.
              </Text>
              <Button title="Gửi mã OTP" onPress={requestOtp} loading={busy} disabled={!validEmail} />
            </>
          ) : null}

          {step === 'otp' ? (
            <>
              <Text style={styles.small}>
                Nhập mã 6 chữ số trong email. Kiểm tra cả thư mục Spam nếu chưa thấy.
              </Text>
              <Field
                label="Mã OTP"
                value={code}
                onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                keyboardType="number-pad"
              />
              <Button title="Xác minh mã" onPress={verifyOtp} loading={busy} disabled={code.length !== 6} />
              <Button title="Gửi lại mã" variant="outline" onPress={requestOtp} loading={busy} disabled={!validEmail} />
            </>
          ) : null}

          {step === 'password' ? (
            <>
              <Text style={styles.small}>
                Email đã được xác minh. Chọn mật khẩu mới từ 8 đến 128 ký tự.
              </Text>
              <Field
                label="Mật khẩu mới"
                value={password}
                onChangeText={setPassword}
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
                title="Đặt mật khẩu mới"
                onPress={resetPassword}
                loading={busy}
                disabled={password.length < 8 || password !== confirmPassword}
              />
            </>
          ) : null}

          {step !== 'email' ? (
            <Button title="Dùng email khác" variant="outline" onPress={changeEmail} disabled={busy} />
          ) : null}

          <View style={{ alignItems: 'center', marginTop: 2 }}>
            <Link href="/login" asChild>
              <Pressable hitSlop={6}>
                <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
                  Quay lại đăng nhập
                </Text>
              </Pressable>
            </Link>
          </View>
        </Card>
      </Page>
    </KeyboardAvoidingView>
  );
}
