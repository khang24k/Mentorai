import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authApi } from '../api/authApi';
import { PasswordResetProgress } from '../components/auth/PasswordResetProgress';

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await authApi.forgotPassword(email);
      toast.success(response.data?.message || 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi.');
      navigate('/verify-reset-otp', { state: { email: email.trim() } });
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Không gửi được yêu cầu. Vui lòng thử lại.');
    } finally { setLoading(false); }
  };

  return <AuthLayout title="Quên mật khẩu?" description="Nhập email đã đăng ký. Chúng tôi sẽ gửi mã OTP để xác minh danh tính của bạn.">
    <PasswordResetProgress currentStep={1} />
    <form onSubmit={submit}>
      <Input label="Email" name="email" type="email" placeholder="tenban@example.com" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
      <p className="-mt-2 mb-5 text-xs leading-5 text-slate-400">Mã gồm 6 chữ số và có hiệu lực trong 10 phút.</p>
      <Button type="submit" size="lg" fullWidth isLoading={loading}>Gửi mã OTP</Button>
    </form>
    <p className="mt-6 text-center text-sm text-slate-500"><Link to="/login" className="font-semibold text-sky-800 transition-colors hover:text-sky-950">Quay lại đăng nhập</Link></p>
  </AuthLayout>;
};
