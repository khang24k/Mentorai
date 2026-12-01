import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { Link, router } from 'expo-router';
import { Button, Card, Field, Page, Title, colors, styles } from '../src/ui';
import api, { errorMessage } from '../src/api/client';

type ResetStep = 'email' | 'otp' | 'password';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<ResetStep>('email');
  const [busy, setBusy] = useState(false);

  const normalizedEmail = email.trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);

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
      setStep('otp');
      Alert.alert('Đã gửi yêu cầu', response?.data?.message || 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi. Hãy kiểm tra cả thư mục Spam.');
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
    setStep('email');
  };

  const resetPassword = () => {
    if (password.length < 8 || password.length > 128) {
      Alert.alert('Mật khẩu chưa hợp lệ', 'Mật khẩu mới cần từ 8 đến 128 ký tự.');
      return;
    }
    if (!resetToken) {
      changeEmail();
      Alert.alert('Phiên xác minh không còn hợp lệ', 'Hãy yêu cầu và xác minh mã OTP mới.');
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
    <Page>
      <Title subtitle="Xác minh email để tạo mật khẩu mới cho tài khoản.">Khôi phục mật khẩu</Title>

      <Card>
        <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '900', letterSpacing: 0.8 }}>
          BƯỚC {step === 'email' ? '1' : step === 'otp' ? '2' : '3'} / 3
        </Text>

        <Field
          label="Email tài khoản"
          value={email}
          onChangeText={(value) => {
            if (value !== email) changeEmail();
            setEmail(value);
          }}
          placeholder="ban@email.com"
          keyboardType="email-address"
          editable={step === 'email'}
        />

        {step === 'email' ? (
          <>
            <Text style={styles.small}>Mã xác minh sẽ được gửi đến email nếu địa chỉ này thuộc một tài khoản.</Text>
            <Button title="Gửi mã OTP" onPress={requestOtp} loading={busy} disabled={!validEmail} />
          </>
        ) : null}

        {step === 'otp' ? (
          <>
            <Text style={styles.small}>Nhập mã 6 chữ số trong email. Mã có thời hạn; hãy kiểm tra cả thư mục Spam.</Text>
            <Field label="Mã OTP" value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" keyboardType="number-pad" />
            <Button title="Xác minh mã" onPress={verifyOtp} loading={busy} disabled={code.length !== 6} />
            <Button title="Gửi lại mã" secondary onPress={requestOtp} loading={busy} disabled={!validEmail} />
          </>
        ) : null}

        {step === 'password' ? (
          <>
            <Text style={styles.small}>Email đã được xác minh. Chọn mật khẩu mới từ 8 đến 128 ký tự.</Text>
            <Field label="Mật khẩu mới" value={password} onChangeText={setPassword} placeholder="Nhập mật khẩu mới" secureTextEntry />
            <Button title="Đặt mật khẩu mới" onPress={resetPassword} loading={busy} disabled={password.length < 8} />
          </>
        ) : null}

        {step !== 'email' ? <Button title="Dùng email khác" secondary onPress={changeEmail} disabled={busy} /> : null}
        <Link href="/login" style={styles.small}>Quay lại đăng nhập</Link>
      </Card>
    </Page>
  );
}
