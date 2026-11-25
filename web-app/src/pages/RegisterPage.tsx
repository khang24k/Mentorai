import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { useAuthStore } from '../stores/authStore';
import { getApiErrorMessage, getApiFieldErrors } from '../utils/errorHandler';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { register, isLoading } = useAuthStore();
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    let isValid = true;
    const newErrors: Record<string, string> = {};
    const trimmedFullName = formData.fullName.trim();
    const trimmedEmail = formData.email.trim();

    if (!trimmedFullName || trimmedFullName.length < 2 || trimmedFullName.length > 255) {
      newErrors.fullName = 'Họ và tên phải từ 2-255 ký tự';
      isValid = false;
    }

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
    } else if (formData.password.length < 8 || formData.password.length > 128) {
      newErrors.password = 'Mật khẩu phải từ 8-128 ký tự';
      isValid = false;
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Mật khẩu xác nhận không khớp';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    try {
      await register({
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        password: formData.password,
      });
      toast.success('Đăng ký thành công!');
      navigate('/dashboard');
    } catch (error: unknown) {
      const apiFieldErrors = getApiFieldErrors(error);
      if (Object.keys(apiFieldErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...apiFieldErrors }));
      }
      toast.error(getApiErrorMessage(error, 'Có lỗi xảy ra khi đăng ký. Vui lòng thử lại.'));
    }
  };

  return (
    <AuthLayout title="Tạo tài khoản" description="Tạo không gian học tập cá nhân của bạn.">
      <form className="space-y-0" onSubmit={handleSubmit}>
        <Input
          label="Họ và tên"
          name="fullName"
          type="text"
          autoComplete="name"
          maxLength={255}
          placeholder="Nguyễn Văn A"
          value={formData.fullName}
          onChange={handleChange}
          error={errors.fullName}
        />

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
          autoComplete="new-password"
          maxLength={128}
          placeholder="••••••••"
          value={formData.password}
          onChange={handleChange}
          error={errors.password}
        />

        <Input
          label="Xác nhận mật khẩu"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          maxLength={128}
          placeholder="••••••••"
          value={formData.confirmPassword}
          onChange={handleChange}
          error={errors.confirmPassword}
        />

        <Button type="submit" fullWidth isLoading={isLoading} className="mt-6">
          Đăng ký
        </Button>

        <div className="mt-4 text-center text-sm">
          <span className="text-slate-600">Đã có tài khoản? </span>
          <Link to="/login" className="font-semibold text-sky-800 transition-colors hover:text-sky-950">
            Đăng nhập
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
};
