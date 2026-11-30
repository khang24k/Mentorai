import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { ArrowLeftRight, ShieldCheck } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authApi } from '../api/authApi';
import { useAuthStore } from '../stores/authStore';
import { UpdateProfileInput, User } from '../types';
import { getApiErrorMessage } from '../utils/errorHandler';

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuthStore();
  const [profile, setProfile] = useState<User | null>(user);
  const [loading, setLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    authApi
      .getProfile()
      .then((response) => {
        if (response.data) {
          setProfile(response.data);
          updateUser(response.data);
        }
      })
      .catch((error: unknown) => {
        toast.error(getApiErrorMessage(error, 'Không tải được hồ sơ tài khoản.'));
      });
  }, [updateUser]);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile) return;

    const trimmedFullName = profile.fullName.trim();
    if (trimmedFullName.length < 2 || trimmedFullName.length > 255) {
      toast.error('Họ và tên phải từ 2 đến 255 ký tự.');
      return;
    }

    const payload: UpdateProfileInput = {
      fullName: trimmedFullName,
    };

    setLoading(true);
    try {
      const response = await authApi.updateProfile(payload);
      if (response.data) {
        setProfile(response.data);
        updateUser(response.data);
      }
      toast.success('Đã cập nhật hồ sơ.');
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Không cập nhật được hồ sơ.'));
    } finally {
      setLoading(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!oldPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      toast.error('Mật khẩu mới phải từ 8 đến 128 ký tự.');
      return;
    }
    if (newPassword === oldPassword) {
      toast.error('Mật khẩu mới không được trùng với mật khẩu hiện tại.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp.');
      return;
    }

    setPasswordLoading(true);
    try {
      const response = await authApi.changePassword(oldPassword, newPassword);
      toast.success(response.data?.message || 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await logout();
      navigate('/login', { replace: true });
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Không đổi được mật khẩu.'));
    } finally {
      setPasswordLoading(false);
    }
  };

  if (!profile) {
    return (
      <AppLayout>
        <p>Đang tải hồ sơ...</p>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-6">
        {profile.role === 'ADMIN' && (
          <section className="rounded-2xl border border-amber-200/80 bg-gradient-to-r from-slate-900 to-slate-800 p-6 text-white shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-amber-400" />
                  <h2 className="text-base font-bold tracking-tight text-white">
                    Chế độ quản trị viên
                  </h2>
                  <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/30">
                    ADMIN
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-300">
                  Tài khoản của bạn có quyền quản trị hệ thống. Chuyển về trang quản trị để xem thống kê tổng quan và quản lý người dùng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 cursor-pointer"
              >
                <ArrowLeftRight className="h-4 w-4" />
                <span>Chuyển sang giao diện Admin</span>
              </button>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
          <p className="mt-1 text-sm text-slate-500">Cập nhật thông tin tài khoản cá nhân.</p>
          <form onSubmit={saveProfile} className="mt-5 grid gap-3 sm:grid-cols-2">
            <Input
              label="Họ và tên"
              required
              minLength={2}
              maxLength={255}
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            />
            <Input label="Email" value={profile.email} disabled />
            <div className="sm:col-span-2">
              <Button type="submit" isLoading={loading}>
                Lưu hồ sơ
              </Button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-bold text-slate-900">Đổi mật khẩu</h2>
          <form onSubmit={savePassword} className="mt-4 space-y-2">
            <Input
              label="Mật khẩu hiện tại"
              type="password"
              autoComplete="current-password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
            />
            <Input
              label="Mật khẩu mới (ít nhất 8 ký tự)"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Nhập lại mật khẩu mới"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button type="submit" variant="secondary" isLoading={passwordLoading}>
              Đổi mật khẩu
            </Button>
          </form>
        </section>
      </div>
    </AppLayout>
  );
};
