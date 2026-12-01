import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { Link, Redirect, router } from 'expo-router';
import { Button, Card, Field, Page, Title, colors, styles } from '../src/ui';
import { errorMessage } from '../src/api/client';
import { useSession } from '../src/session/SessionContext';

export default function LoginScreen() {
  const { user, signIn } = useSession();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false);
  if (user) return <Redirect href="/(tabs)" />;
  const submit = async () => { setBusy(true); try { await signIn(email.trim(), password); router.replace('/(tabs)'); } catch (e) { Alert.alert('Không đăng nhập được', errorMessage(e)); } finally { setBusy(false); } };
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Page style={{ flexGrow: 1, justifyContent: 'center' }}><View style={{ gap: 8, marginBottom: 14 }}><Text style={{ color: colors.primary, fontWeight: '900', letterSpacing: 1.4 }}>MENTORAI</Text><Title subtitle="Đăng nhập để tiếp tục hành trình học tập của bạn.">Chào mừng trở lại</Title></View><Card><Field label="Email" value={email} onChangeText={setEmail} placeholder="ban@email.com" keyboardType="email-address" /><Field label="Mật khẩu" value={password} onChangeText={setPassword} placeholder="Nhập mật khẩu" secureTextEntry /><Link href="/forgot-password" asChild><Pressable><Text style={{ color: colors.primary, fontWeight: '700', textAlign: 'right' }}>Quên mật khẩu?</Text></Pressable></Link><Button title="Đăng nhập" onPress={submit} loading={busy} /><Link href="/register" asChild><Pressable><Text style={{ color: colors.muted, textAlign: 'center' }}>Chưa có tài khoản? <Text style={{ color: colors.primary, fontWeight: '800' }}>Đăng ký</Text></Text></Pressable></Link></Card></Page></KeyboardAvoidingView>;
}
