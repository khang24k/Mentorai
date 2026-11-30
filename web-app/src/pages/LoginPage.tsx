import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { getDefaultHomeRoute, useAuthStore } from '../stores/authStore';
import { getApiErrorMessage } from '../utils/errorHandler';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({ email: '', password: '' });

  const validate = () => {
    let isValid = true;
    const newErrors = { email: '', password: '' };
    const trimmedEmail = formData.email.trim();

    if (!trimmedEmail) {
      newErrors.email = 'Vui lòng nhập email';
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      newErrors.email = 'Email không hợp lệ';
      isValid = false;
    }

    if (!formData.password) {
      newErrors.password = 'Vui lòng nhập mật khẩu';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      const loggedInUser = await login({
        email: formData.email.trim(),
        password: formData.password,
      });
      toast.success('Đăng nhập thành công!');
      navigate(getDefaultHomeRoute(loggedInUser), { replace: true });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Email hoặc mật khẩu không chính xác.'));
    }
  };

  return (
    <AuthLayout title="Đăng nhập" description="Tiếp tục hành trình học tập của bạn.">
      <form className="space-y-1" onSubmit={handleSubmit}>
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="nhapemail@example.com"
          value={formData.email}
          onChange={handleChange}
          error={errors.email}
        />

        <Input
          label="Mật khẩu"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={formData.password}
          onChange={handleChange}
          error={errors.password}
        />

        <div className="flex justify-end">
          <div className="text-sm">
            <Link to="/forgot-password" className="font-semibold text-sky-800 transition-colors hover:text-sky-950">
              Quên mật khẩu?
            </Link>
          </div>
        </div>

        <Button type="submit" fullWidth isLoading={isLoading}>
          Đăng nhập
        </Button>

        <div className="mt-6 text-center text-sm">
          <span className="text-slate-600">Chưa có tài khoản? </span>
          <Link to="/register" className="font-semibold text-sky-800 transition-colors hover:text-sky-950">
            Đăng ký ngay
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
};
