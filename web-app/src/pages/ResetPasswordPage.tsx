import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authApi } from '../api/authApi';
import { PasswordResetProgress } from '../components/auth/PasswordResetProgress';

export const ResetPasswordPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const resetToken = (location.state as { resetToken?: string } | null)?.resetToken || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  if (!resetToken) return <Navigate to="/forgot-password" replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 8) return toast.error('Mật khẩu cần ít nhất 8 ký tự.');
    if (password !== confirm) return toast.error('Mật khẩu xác nhận không khớp.');
    setLoading(true);
    try {
      const response = await authApi.resetPassword(resetToken, password);
      toast.success(response.data?.message || 'Đặt lại mật khẩu thành công.');
      navigate('/login', { replace: true });
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Phiên đổi mật khẩu không hợp lệ hoặc đã hết hạn.');
    } finally { setLoading(false); }
  };

  return <AuthLayout>
    <PasswordResetProgress currentStep={3} />
    <div className="mb-6">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">Đã xác minh thành công</p>
      <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900">Tạo mật khẩu mới</h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">Chọn mật khẩu mạnh, tối thiểu 8 ký tự để bảo vệ tài khoản của bạn.</p>
    </div>
    <form onSubmit={submit}>
      <Input label="Mật khẩu mới" name="password" type="password" autoComplete="new-password" placeholder="Tối thiểu 8 ký tự" required minLength={8} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} />
      <Input label="Xác nhận mật khẩu mới" name="confirm" type="password" autoComplete="new-password" placeholder="Nhập lại mật khẩu mới" required value={confirm} onChange={event => setConfirm(event.target.value)} />
      <Button type="submit" size="lg" className="h-12 rounded-xl shadow-md shadow-blue-600/15" fullWidth isLoading={loading}>Cập nhật mật khẩu</Button>
    </form>
    <p className="mt-6 text-center text-sm text-slate-500"><Link to="/login" className="font-semibold text-slate-500 transition-colors hover:text-slate-800">Quay lại đăng nhập</Link></p>
  </AuthLayout>;
};
