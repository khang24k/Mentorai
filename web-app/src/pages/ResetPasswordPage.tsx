import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authApi } from '../api/authApi';
import { PasswordResetProgress } from '../components/auth/PasswordResetProgress';
import { getApiErrorMessage } from '../utils/errorHandler';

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
    if (password.length < 8 || password.length > 128) {
      toast.error('Mật khẩu mới phải từ 8 đến 128 ký tự.');
      return;
    }
    if (password !== confirm) {
      toast.error('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.resetPassword(resetToken, password);
      toast.success(response.data?.message || 'Đặt lại mật khẩu thành công.');
      navigate('/login', { replace: true });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Phiên đổi mật khẩu không hợp lệ hoặc đã hết hạn.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Tạo mật khẩu mới" description="Chọn mật khẩu mạnh, tối thiểu 8 ký tự để bảo vệ tài khoản của bạn.">
      <PasswordResetProgress currentStep={3} />
      <form onSubmit={submit}>
        <Input
          label="Mật khẩu mới"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="Tối thiểu 8 ký tự"
          required
          minLength={8}
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Input
          label="Xác nhận mật khẩu mới"
          name="confirm"
          type="password"
          autoComplete="new-password"
          placeholder="Nhập lại mật khẩu mới"
          required
          maxLength={128}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
        <Button type="submit" size="lg" fullWidth isLoading={loading}>
          Cập nhật mật khẩu
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        <Link to="/login" className="font-semibold text-slate-500 transition-colors hover:text-slate-800">
          Quay lại đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
};
