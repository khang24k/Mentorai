import React, { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { AppLayout } from '../components/layout/AppLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { authApi } from '../api/authApi';
import { useAuthStore } from '../stores/authStore';
import { User } from '../types';

export const ProfilePage: React.FC = () => {
  const { user, updateUser, logout } = useAuthStore();
  const [profile, setProfile] = useState<User | null>(user);
  const [loading, setLoading] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    authApi.getProfile().then(response => {
      if (response.data) { setProfile(response.data); updateUser(response.data); }
    }).catch(() => toast.error('Không tải được hồ sơ tài khoản.'));
  }, [updateUser]);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!profile) return;
    setLoading(true);
    try {
      const response = await authApi.updateProfile({
        fullName: profile.fullName,
        university: profile.university || '',
        major: profile.major || '',
        targetGpa: profile.targetGpa ?? 0,
      });
      if (response.data) { setProfile(response.data); updateUser(response.data); }
      toast.success('Đã cập nhật hồ sơ.');
    } catch (error: any) { toast.error(error.response?.data?.error?.message || 'Không cập nhật được hồ sơ.'); }
    finally { setLoading(false); }
  };

  const saveAvatar = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const url = new FormData(event.currentTarget).get('avatarUrl')?.toString() || '';
    try {
      const response = await authApi.updateAvatar(url);
      if (response.data) { setProfile(response.data); updateUser(response.data); }
      toast.success('Đã cập nhật ảnh đại diện.');
    } catch (error: any) { toast.error(error.response?.data?.error?.message || 'URL ảnh không hợp lệ.'); }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) return toast.error('Mật khẩu xác nhận không khớp.');
    try {
      const response = await authApi.changePassword(oldPassword, newPassword);
      toast.success(response.data?.message || 'Đổi mật khẩu thành công.');
      await logout();
    } catch (error: any) { toast.error(error.response?.data?.error?.message || 'Không đổi được mật khẩu.'); }
  };

  if (!profile) return <AppLayout><p>Đang tải hồ sơ...</p></AppLayout>;

  return <AppLayout>
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
        <p className="mt-1 text-sm text-slate-500">Cập nhật thông tin và mục tiêu học tập.</p>
        <form onSubmit={saveProfile} className="mt-5 grid gap-3 sm:grid-cols-2">
          <Input label="Họ và tên" required minLength={2} value={profile.fullName} onChange={e => setProfile({ ...profile, fullName: e.target.value })} />
          <Input label="Email" value={profile.email} disabled />
          <Input label="Tên đăng nhập" value={profile.username} disabled />
          <Input label="Trường đại học" value={profile.university || ''} onChange={e => setProfile({ ...profile, university: e.target.value })} />
          <Input label="Ngành học" value={profile.major || ''} onChange={e => setProfile({ ...profile, major: e.target.value })} />
          <Input label="GPA mục tiêu (0–4)" type="number" min={0} max={4} step={0.01} value={profile.targetGpa ?? 0} onChange={e => setProfile({ ...profile, targetGpa: Number(e.target.value) })} />
          <div className="sm:col-span-2"><Button type="submit" isLoading={loading}>Lưu hồ sơ</Button></div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-bold text-slate-900">Ảnh đại diện</h2>
        {profile.avatarUrl && <img src={profile.avatarUrl} alt="Ảnh đại diện hiện tại" className="mt-3 h-16 w-16 rounded-full border border-slate-200 object-cover" />}
        <form onSubmit={saveAvatar} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Input className="mb-0 flex-1" label="URL ảnh (http/https)" name="avatarUrl" type="url" value={profile.avatarUrl || ''} onChange={e => setProfile({ ...profile, avatarUrl: e.target.value })} />
          <Button type="submit" variant="secondary">Cập nhật ảnh</Button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-bold text-slate-900">Đổi mật khẩu</h2>
        <form onSubmit={savePassword} className="mt-4 space-y-2">
          <Input label="Mật khẩu hiện tại" type="password" required value={oldPassword} onChange={e => setOldPassword(e.target.value)} />
          <Input label="Mật khẩu mới (ít nhất 8 ký tự)" type="password" minLength={8} required value={newPassword} onChange={e => setNewPassword(e.target.value)} />
          <Input label="Nhập lại mật khẩu mới" type="password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
          <Button type="submit" variant="secondary">Đổi mật khẩu</Button>
        </form>
      </section>
    </div>
  </AppLayout>;
};
