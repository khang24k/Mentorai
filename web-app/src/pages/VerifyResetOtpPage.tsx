import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authApi } from '../api/authApi';
import { PasswordResetProgress } from '../components/auth/PasswordResetProgress';
import { getApiErrorMessage } from '../utils/errorHandler';

export const VerifyResetOtpPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const email = (location.state as { email?: string } | null)?.email || '';
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendIn, setResendIn] = useState(60);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  if (!email) return <Navigate to="/forgot-password" replace />;

  const maskedEmail = email.replace(/^(.).+(@.+)$/, '$1***$2');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      toast.error('Mã OTP phải gồm đúng 6 chữ số.');
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.verifyResetOtp(email, code);
      toast.success(response.data?.message || 'Xác minh OTP thành công.');
      navigate('/reset-password', { state: { resetToken: response.data?.resetToken } });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'OTP không hợp lệ hoặc đã hết hạn.'));
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setResending(true);
    try {
      const response = await authApi.forgotPassword(email);
      toast.success(response.data?.message || 'Nếu email tồn tại, OTP mới sẽ được gửi.');
      setCode('');
      setResendIn(60);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Chưa gửi lại được OTP. Vui lòng thử sau.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout title="Kiểm tra email" description="Nhập mã xác minh 6 chữ số chúng tôi vừa gửi cho bạn.">
      <PasswordResetProgress currentStep={2} />
      <div className="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-800">
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.7">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m4 7 8 6 8-6" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Mã được gửi tới</p>
          <p className="truncate text-sm font-semibold text-slate-800">{maskedEmail}</p>
        </div>
      </div>
      <form onSubmit={submit}>
        <label htmlFor="reset-code" className="mb-2 block text-sm font-semibold text-slate-700">
          Mã OTP
        </label>
        <Input
          label=""
          name="code"
          id="reset-code"
          className="mb-1"
          inputClassName="h-14 text-center text-xl font-semibold tracking-[0.45em] placeholder:tracking-[0.25em]"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          placeholder="• • • • • •"
          required
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <p className="mb-5 text-xs leading-5 text-slate-400">Mã có hiệu lực trong 10 phút. Không chia sẻ mã này với người khác.</p>
        <Button type="submit" size="lg" fullWidth isLoading={loading}>
          Xác minh và tiếp tục
        </Button>
      </form>
      <div className="mt-5 text-center text-sm leading-6 text-slate-500">
        Không nhận được mã?{' '}
        {resendIn > 0 ? (
          <span className="tabular-nums">Gửi lại sau {resendIn} giây</span>
        ) : (
          <button
            type="button"
            disabled={resending}
            onClick={resendCode}
            className="font-semibold text-sky-800 transition-colors hover:text-sky-950 disabled:opacity-50"
          >
            {resending ? 'Đang gửi...' : 'Gửi lại mã'}
          </button>
        )}
      </div>
      <p className="mt-5 text-center text-sm">
        <Link to="/forgot-password" className="font-semibold text-slate-500 transition-colors hover:text-slate-800">
          Quay lại nhập email
        </Link>
      </p>
    </AuthLayout>
  );
};
