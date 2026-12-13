import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { adminApi } from '../../api/adminApi';
import { useAuthStore } from '../../stores/authStore';
import { AdminUserListResponse, User, UserRole } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';

type RoleFilter = 'ALL' | UserRole;

interface PendingRoleChange {
  user: User;
  nextRole: UserRole;
}

const formatDate = (value: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export const AdminUsersPage: React.FC = () => {
  const currentUser = useAuthStore((state) => state.user);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [page, setPage] = useState(1);
  const limit = 10;

  const [data, setData] = useState<AdminUserListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<PendingRoleChange | null>(null);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<User | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await adminApi.listUsers({
        search: debouncedSearch || undefined,
        role: roleFilter,
        page,
        limit,
      });
      if (response.data) {
        setData(response.data);
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Không tải được danh sách người dùng.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, page]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    const { user, nextRole } = pendingRoleChange;

    setUpdatingUserId(user.id);
    try {
      const response = await adminApi.updateUserRole(user.id, nextRole);
      const updatedUser = response.data;
      if (updatedUser) {
        setData((prev) => {
          if (!prev) return prev;
          const shouldFilterOut = roleFilter !== 'ALL' && updatedUser.role !== roleFilter;
          return {
            ...prev,
            items: shouldFilterOut
              ? prev.items.filter((item) => item.id !== updatedUser.id)
              : prev.items.map((item) => (item.id === updatedUser.id ? updatedUser : item)),
          };
        });
      }
      toast.success(
        nextRole === 'ADMIN'
          ? `Đã cấp quyền ADMIN cho ${user.fullName}.`
          : `Đã chuyển ${user.fullName} về vai trò USER.`
      );
      setPendingRoleChange(null);
      if (roleFilter !== 'ALL') {
        void fetchUsers();
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Không cập nhật được vai trò người dùng.'));
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!pendingDeleteUser) return;
    const targetUser = pendingDeleteUser;
    const shouldGoToPrevPage = users.length <= 1 && page > 1;

    setDeletingUserId(targetUser.id);
    try {
      await adminApi.deleteUser(targetUser.id);
      toast.success(`Đã xóa tài khoản ${targetUser.fullName}.`);
      setPendingDeleteUser(null);
      if (shouldGoToPrevPage) {
        setPage((prev) => Math.max(1, prev - 1));
      } else {
        await fetchUsers();
      }
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Không xóa được tài khoản người dùng.'));
    } finally {
      setDeletingUserId(null);
    }
  };

  const users = data?.items ?? [];
  const pagination = data?.pagination ?? { page: 1, limit, total: 0, totalPages: 1 };

  const filterButtons: Array<{ label: string; value: RoleFilter }> = [
    { label: 'Tất cả', value: 'ALL' },
    { label: 'Admin', value: 'ADMIN' },
    { label: 'User', value: 'USER' },
  ];

  return (
    <AdminLayout>
      {pendingRoleChange && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !updatingUserId) {
              setPendingRoleChange(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="role-change-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-950/20"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h2 id="role-change-title" className="text-lg font-bold text-slate-900">
              {pendingRoleChange.nextRole === 'ADMIN'
                ? 'Cấp quyền quản trị viên?'
                : 'Hạ về tài khoản người dùng?'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Tài khoản <strong>{pendingRoleChange.user.fullName}</strong> (
              <span className="text-slate-500">{pendingRoleChange.user.email}</span>) sẽ được đổi
              vai trò từ <strong>{pendingRoleChange.user.role}</strong> sang{' '}
              <strong>{pendingRoleChange.nextRole}</strong>.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(updatingUserId)}
                onClick={() => setPendingRoleChange(null)}
                className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(updatingUserId)}
                onClick={() => void handleConfirmRoleChange()}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {updatingUserId ? 'Đang cập nhật…' : 'Xác nhận'}
              </button>
            </div>
          </section>
        </div>
      )}

      {pendingDeleteUser && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deletingUserId) {
              setPendingDeleteUser(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-950/20"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700">
              <Trash2 className="h-5 w-5" />
            </div>
            <h2 id="delete-user-title" className="text-lg font-bold text-slate-900">
              Xóa tài khoản người dùng?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Tài khoản <strong>{pendingDeleteUser.fullName}</strong> (
              <span className="text-slate-500">@{pendingDeleteUser.username}</span> —{' '}
              <span className="text-slate-500">{pendingDeleteUser.email}</span>) sẽ bị xóa khỏi hệ
              thống. Toàn bộ phiên đăng nhập đang hoạt động sẽ bị thu hồi và người dùng này sẽ
              không thể đăng nhập lại.
            </p>
            {pendingDeleteUser.role === 'ADMIN' && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                Lưu ý: Tài khoản này đang có quyền <strong>ADMIN</strong>.
              </div>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={Boolean(deletingUserId)}
                onClick={() => setPendingDeleteUser(null)}
                className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(deletingUserId)}
                onClick={() => void handleConfirmDeleteUser()}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingUserId ? 'Đang xóa…' : 'Xóa tài khoản'}
              </button>
            </div>
          </section>
        </div>
      )}

      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý người dùng</h1>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm theo họ tên, email hoặc username..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-9 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1 self-start md:self-auto">
              {filterButtons.map((btn) => {
                const active = roleFilter === btn.value;
                return (
                  <button
                    key={btn.value}
                    type="button"
                    onClick={() => {
                      setRoleFilter(btn.value);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Đang tải danh sách người dùng...
            </div>
          ) : users.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Không tìm thấy người dùng phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3.5">Người dùng</th>
                    <th className="px-6 py-3.5">Email</th>
                    <th className="px-6 py-3.5">Vai trò</th>
                    <th className="px-6 py-3.5">Ngày tạo</th>
                    <th className="px-6 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((row) => {
                    const isSelf = row.id === currentUser?.id;
                    const nextRole: UserRole = row.role === 'ADMIN' ? 'USER' : 'ADMIN';
                    const isRowBusy = updatingUserId === row.id || deletingUserId === row.id;

                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-900">{row.fullName}</div>
                          <div className="text-xs text-slate-500">@{row.username}</div>
                        </td>
                        <td className="px-6 py-4 text-slate-600">{row.email}</td>
                        <td className="px-6 py-4">
                          {row.role === 'ADMIN' ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              ADMIN
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                              USER
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-slate-500 tabular-nums">
                          {formatDate(row.createdAt)}
                        </td>
                        <td className="px-6 py-4 text-right">
                          {isSelf ? (
                            <span className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-500">
                              Tài khoản hiện tại
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => setPendingRoleChange({ user: row, nextRole })}
                                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                                  row.role === 'USER'
                                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <UserCog className="h-3.5 w-3.5" />
                                <span>
                                  {row.role === 'USER' ? 'Cấp quyền Admin' : 'Hạ về User'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={isRowBusy}
                                onClick={() => setPendingDeleteUser(row)}
                                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/50 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Hiển thị trang <strong className="text-slate-800">{pagination.page}</strong> /{' '}
              <strong className="text-slate-800">{pagination.totalPages}</strong> — Tổng{' '}
              <strong className="text-slate-800">{pagination.total}</strong> người dùng
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1 || loading}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => setPage((prev) => prev + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>Sau</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};
