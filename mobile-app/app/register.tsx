import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Link, Redirect, router } from 'expo-router';
import { Button, Card, Field, Page, Title, colors } from '../src/ui';
import { errorMessage } from '../src/api/client';
import { useSession } from '../src/session/SessionContext';
export default function RegisterScreen() {
  const { user, signUp } = useSession(); const [fullName, setFullName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Redirect href="/(tabs)" />;
  const submit = async () => { if (password.length < 8) return Alert.alert('Mật khẩu chưa đủ mạnh', 'Mật khẩu cần ít nhất 8 ký tự.'); setBusy(true); try { await signUp({ fullName: fullName.trim(), email: email.trim(), password }); router.replace('/(tabs)'); } catch (e) { Alert.alert('Không tạo được tài khoản', errorMessage(e)); } finally { setBusy(false); } };
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Page style={{ flexGrow: 1, justifyContent: 'center' }}><Title subtitle="Tạo tài khoản để bắt đầu quản lý kế hoạch học tập.">Tạo tài khoản</Title><Card><Field label="Họ và tên" value={fullName} onChangeText={setFullName} placeholder="Nguyễn Văn A" /><Field label="Email" value={email} onChangeText={setEmail} placeholder="ban@email.com" keyboardType="email-address" /><Field label="Mật khẩu (tối thiểu 8 ký tự)" value={password} onChangeText={setPassword} placeholder="Tạo mật khẩu" secureTextEntry /><Button title="Đăng ký" onPress={submit} loading={busy} /><Link href="/login"><Text style={{ color: colors.primary, textAlign: 'center', fontWeight: '700' }}>Đã có tài khoản? Đăng nhập</Text></Link></Card></Page></KeyboardAvoidingView>;
}
