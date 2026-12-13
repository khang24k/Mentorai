import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { adminApi } from '../../api/adminApi';
import { AdminOverviewStats, AiKeyPoolStatus, User } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';

const formatDateTime = (value: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export const AdminDashboardPage: React.FC = () => {
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [recentUsers, setRecentUsers] = useState<User[]>([]);
  const [aiKeysStatus, setAiKeysStatus] = useState<AiKeyPoolStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [overviewRes, usersRes, aiKeysRes] = await Promise.all([
        adminApi.getOverview(),
        adminApi.listUsers({ page: 1, limit: 5 }),
        adminApi.getAiKeysStatus().catch(() => null),
      ]);

      if (overviewRes.data) {
        setOverview(overviewRes.data);
      }
      if (usersRes.data) {
        setRecentUsers(usersRes.data.items);
      }
      setAiKeysStatus(aiKeysRes?.data || null);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Không tải được dữ liệu tổng quan quản trị.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const statCards = [
    {
      label: 'Tổng người dùng',
      value: overview?.totalUsers ?? 0,
      icon: Users,
      iconBg: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
      label: 'Quản trị viên',
      value: overview?.totalAdmins ?? 0,
      icon: ShieldCheck,
      iconBg: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      label: 'Người dùng thường',
      value: overview?.totalRegularUsers ?? 0,
      icon: UserCheck,
      iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      label: 'Người dùng mới (7 ngày)',
      value: overview?.newUsersLast7Days ?? 0,
      icon: UserPlus,
      iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Tổng quan quản trị
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-2xs">
              <Activity className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                Phiên hoạt động:{' '}
                <strong className="text-slate-900">
                  {loading ? '…' : overview?.activeRefreshSessions ?? 0}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            <Link
              to="/admin/users"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <span>Quản lý người dùng</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border ${card.iconBg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {loading ? '—' : card.value.toLocaleString('vi-VN')}
                </p>
              </div>
            );
          })}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Trạng thái API Key AI</h2>
                <p className="text-xs text-slate-500">
                  {aiKeysStatus
                    ? `${aiKeysStatus.provider} · Model Chat: ${aiKeysStatus.models.chat} · Reasoning: ${aiKeysStatus.models.reasoning}`
                    : 'Giám sát khả năng kết nối và xoay vòng API key của ai-assistant-service'}
                </p>
              </div>
            </div>

            <Link
              to="/admin/ai-keys"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900"
            >
              <span>Xem chi tiết API Keys</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <p className="mt-3 text-xs text-slate-500">Đang kiểm tra trạng thái API key…</p>
          ) : !aiKeysStatus ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Chưa kết nối được tới dịch vụ AI (<code className="font-mono">ai-assistant-service</code>).
              </span>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Sẵn sàng: {aiKeysStatus.summary.active}/{aiKeysStatus.summary.total}
              </span>
              {aiKeysStatus.summary.cooldown > 0 && (
                <span className="rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-800 ring-1 ring-amber-200">
                  Tạm nghỉ: {aiKeysStatus.summary.cooldown}
                </span>
              )}
              {aiKeysStatus.summary.invalid > 0 && (
                <span className="rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-800 ring-1 ring-rose-200">
                  Lỗi / Hết hạn: {aiKeysStatus.summary.invalid}
                </span>
              )}
              {(() => {
                const activeKey = aiKeysStatus.keys.find(
                  (k) => k.id === aiKeysStatus.currentKeyId
                );
                return activeKey ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
                    Đang dùng: <strong>{activeKey.label}</strong> ({activeKey.maskedKey})
                  </span>
                ) : null;
              })()}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Tài khoản mới nhất</h2>
              <p className="text-xs text-slate-500">5 tài khoản đăng ký gần đây nhất trong hệ thống</p>
            </div>
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900"
            >
              <span>Xem tất cả người dùng</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Đang tải danh sách...</div>
          ) : recentUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Chưa có người dùng nào.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Họ và tên</th>
                    <th className="px-6 py-3">Username</th>
                    <th className="px-6 py-3">Email</th>
                    <th className="px-6 py-3">Vai trò</th>
                    <th className="px-6 py-3">Ngày tạo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentUsers.map((account) => (
                    <tr key={account.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-3.5 font-semibold text-slate-900">
                        {account.fullName}
                      </td>
                      <td className="px-6 py-3.5 text-slate-600">@{account.username}</td>
                      <td className="px-6 py-3.5 text-slate-600">{account.email}</td>
                      <td className="px-6 py-3.5">
                        {account.role === 'ADMIN' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                            <ShieldCheck className="h-3 w-3" />
                            ADMIN
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                            USER
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-3.5 text-slate-500 tabular-nums">
                        {formatDateTime(account.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};
