import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  KeyRound,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../api/adminApi';
import { AiErrorBanner } from '../../components/ai/AiErrorBanner';
import { AdminLayout } from '../../components/layout/AdminLayout';
import type { AiApiKeyItem, AiApiKeyStatus, AiFailoverEvent, AiKeyPoolStatus } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';

const KEY_STATUS_META: Record<
  AiApiKeyStatus,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  ACTIVE: {
    label: 'Sẵn sàng',
    badgeClass: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
    icon: CheckCircle2,
  },
  COOLDOWN: {
    label: 'Tạm nghỉ',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    icon: Clock,
  },
  INVALID: {
    label: 'Lỗi / Hết hạn',
    badgeClass: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
    icon: XCircle,
  },
  DISABLED: {
    label: 'Đã tắt',
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    icon: Power,
  },
};

const EVENT_TYPE_META: Record<
  AiFailoverEvent['type'],
  { label: string; badgeClass: string }
> = {
  KEY_SWITCH: {
    label: 'Chuyển Key',
    badgeClass: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  },
  MODEL_SWITCH: {
    label: 'Chuyển Model',
    badgeClass: 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200',
  },
  KEY_ERROR: {
    label: 'Lỗi Key',
    badgeClass: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
  },
  KEY_RECOVERED: {
    label: 'Khôi phục',
    badgeClass: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  },
  KEY_TEST: {
    label: 'Kiểm tra',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  },
};

const formatDateTime = (iso: string | null): string => {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

export const AdminAiKeysPage: React.FC = () => {
  const [statusData, setStatusData] = useState<AiKeyPoolStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [testingAll, setTestingAll] = useState(false);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchStatus = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setLoadError(null);
    try {
      const res = await adminApi.getAiKeysStatus();
      if (res.data) {
        setStatusData(res.data);
      }
    } catch (err) {
      const msg = getApiErrorMessage(
        err,
        'Không thể kết nối tới ai-assistant-service để lấy trạng thái API Key.'
      );
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus(false);
  }, [fetchStatus]);

  const handleTestAll = async () => {
    setTestingAll(true);
    try {
      const res = await adminApi.testAiKeys();
      if (res.data?.status) {
        setStatusData(res.data.status);
      }
      const results = res.data?.results || [];
      const okCount = results.filter((r) => r.ok).length;
      if (results.length === 0) {
        toast('Không có API key khả dụng nào để kiểm tra.');
      } else if (okCount === results.length) {
        toast.success(`Kiểm tra hoàn tất: ${okCount}/${results.length} API key hoạt động tốt.`);
      } else {
        toast.error(`Có ${results.length - okCount}/${results.length} API key gặp sự cố.`);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể kiểm tra API keys.'));
    } finally {
      setTestingAll(false);
    }
  };

  const handleTestSingleKey = async (key: AiApiKeyItem) => {
    setBusyKeyId(key.id);
    try {
      const res = await adminApi.testAiKeys(key.id);
      if (res.data?.status) {
        setStatusData(res.data.status);
      }
      const item = res.data?.results?.[0];
      if (item?.ok) {
        toast.success(`${key.label}: hoạt động tốt (${item.latencyMs}ms).`);
      } else {
        toast.error(`${key.label}: ${item?.message || 'Kiểm tra thất bại.'}`);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Không kiểm tra được ${key.label}.`));
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleResetKey = async (key: AiApiKeyItem) => {
    setBusyKeyId(key.id);
    try {
      const res = await adminApi.resetAiKey(key.id);
      if (res.data?.status) {
        setStatusData(res.data.status);
      }
      toast.success(`Đã đặt lại trạng thái cho ${key.label}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Không đặt lại được ${key.label}.`));
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleToggleKey = async (key: AiApiKeyItem) => {
    const nextEnabled = key.status === 'DISABLED';
    setBusyKeyId(key.id);
    try {
      const res = await adminApi.toggleAiKey(key.id, nextEnabled);
      if (res.data?.status) {
        setStatusData(res.data.status);
      }
      toast.success(nextEnabled ? `Đã bật ${key.label}.` : `Đã tạm tắt ${key.label}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Không thay đổi được trạng thái ${key.label}.`));
    } finally {
      setBusyKeyId(null);
    }
  };

  const summary = statusData?.summary;
  const currentKey = statusData?.keys.find((k) => k.id === statusData.currentKeyId) || null;

  const statCards = [
    {
      label: 'Tổng số API Key',
      value: summary?.total ?? 0,
      icon: KeyRound,
      iconBg: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
      label: 'Sẵn sàng (ACTIVE)',
      value: summary?.active ?? 0,
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      label: 'Đang tạm nghỉ (COOLDOWN)',
      value: summary?.cooldown ?? 0,
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      label: 'Lỗi / Đã tắt',
      value: (summary?.invalid ?? 0) + (summary?.disabled ?? 0),
      icon: ShieldAlert,
      iconBg: 'bg-rose-50 text-rose-700 border-rose-200',
    },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Trạng thái API Key AI
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Giám sát sức khỏe các API key, cơ chế tự xoay vòng (Failover) và chuỗi model dự phòng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchStatus(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestAll()}
              disabled={testingAll || loading || !statusData || statusData.keys.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {testingAll ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>{testingAll ? 'Đang kiểm tra…' : 'Kiểm tra tất cả Key'}</span>
            </button>
          </div>
        </div>

        {loadError && (
          <AiErrorBanner
            title="Không tải được trạng thái API Key AI"
            message={loadError}
            onRetry={() => void fetchStatus(true)}
            onDismiss={() => setLoadError(null)}
          />
        )}

        {/* Summary Stat Cards */}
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

        {/* Provider & Model Routing Info */}
        {statusData && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-amber-300">
                  <Cpu className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Cấu hình Provider &amp; Model Routing
                  </h2>
                  <p className="text-xs text-slate-500">
                    {statusData.provider} · Timeout{' '}
                    {Math.round(statusData.timeoutMs / 1000)}s · Tổng request:{' '}
                    <strong className="text-slate-700">{statusData.summary.totalRequests}</strong>{' '}
                    (thành công {statusData.summary.totalSuccess}, lỗi{' '}
                    {statusData.summary.totalFailures})
                  </p>
                </div>
              </div>

              {currentKey ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                  <Activity className="h-3.5 w-3.5 text-emerald-600" />
                  Đang dùng: {currentKey.label} ({currentKey.maskedKey})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 ring-1 ring-rose-200">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Không có Key khả dụng
                </span>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="font-semibold text-slate-500">Model Chat chính</p>
                <p className="mt-1 font-mono font-semibold text-slate-900 break-all">
                  {statusData.models.chat}
                </p>
                {statusData.models.chatFallbacks.length > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Dự phòng: {statusData.models.chatFallbacks.join(' → ')}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="font-semibold text-slate-500">Model Reasoning</p>
                <p className="mt-1 font-mono font-semibold text-slate-900 break-all">
                  {statusData.models.reasoning}
                </p>
                {statusData.models.reasoningFallbacks.length > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Dự phòng: {statusData.models.reasoningFallbacks.join(' → ')}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="font-semibold text-slate-500">Model Embedding (RAG)</p>
                <p className="mt-1 font-mono font-semibold text-slate-900 break-all">
                  {statusData.models.embedding}
                </p>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="font-semibold text-slate-500">API Base URL</p>
                <p className="mt-1 font-mono text-[11px] text-slate-700 break-all">
                  {statusData.baseUrl}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* API Keys Table */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Danh sách API Key đã cấu hình</h2>
              <p className="text-xs text-slate-500">
                Chỉ hiển thị mã rút gọn (masked). Tự động chuyển đổi khi gặp 429, 401/402/403, quá tải hoặc timeout.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Đang tải trạng thái API keys…
            </div>
          ) : !statusData || statusData.keys.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Chưa có API key nào được cấu hình trong <code className="font-mono">.env</code> của{' '}
              <code className="font-mono">ai-assistant-service</code>.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Key / Nguồn</th>
                    <th className="px-5 py-3">Mã rút gọn</th>
                    <th className="px-5 py-3">Trạng thái</th>
                    <th className="px-5 py-3">Thống kê</th>
                    <th className="px-5 py-3">Hoạt động &amp; Lỗi gần nhất</th>
                    <th className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statusData.keys.map((item) => {
                    const meta = KEY_STATUS_META[item.status] || KEY_STATUS_META.ACTIVE;
                    const StatusIcon = meta.icon;
                    const isBusy = busyKeyId === item.id;
                    const cooldownSec = Math.ceil(item.cooldownRemainingMs / 1000);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/60 transition-colors align-top">
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900">{item.label}</span>
                            {item.isCurrent && (
                              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                Đang dùng
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                            {item.sourceEnv}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <code className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-800">
                            {item.maskedKey}
                          </code>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            <StatusIcon className="h-3 w-3" />
                            {meta.label}
                          </span>
                          {item.status === 'COOLDOWN' && cooldownSec > 0 && (
                            <p className="mt-1 text-[11px] text-amber-700 tabular-nums">
                              Còn ~{cooldownSec}s
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4 space-y-0.5 tabular-nums text-slate-600">
                          <p>
                            Thành công:{' '}
                            <strong className="text-slate-900">
                              {item.successCount}/{item.totalRequests}
                            </strong>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            429: {item.rateLimitCount} · Timeout: {item.timeoutCount}
                            {item.lastLatencyMs !== null ? ` · ${item.lastLatencyMs}ms` : ''}
                          </p>
                        </td>

                        <td className="px-5 py-4 max-w-xs space-y-1">
                          <p className="text-[11px] text-slate-500">
                            Dùng gần nhất: {formatDateTime(item.lastUsedAt)}
                            {item.lastModelUsed ? ` (${item.lastModelUsed})` : ''}
                          </p>
                          {item.lastErrorMessage && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50/80 px-2.5 py-1.5 text-[11px] text-rose-800">
                              <span className="font-mono font-bold">
                                {item.lastErrorCode || 'ERR'}
                                {item.lastHttpStatus ? ` (${item.lastHttpStatus})` : ''}:
                              </span>{' '}
                              {item.lastErrorMessage}
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy || testingAll || item.status === 'DISABLED'}
                              onClick={() => void handleTestSingleKey(item)}
                              title="Kiểm tra kết nối"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                            >
                              <Play className="h-3 w-3" />
                              Kiểm tra
                            </button>

                            {(item.status === 'COOLDOWN' ||
                              item.status === 'INVALID' ||
                              item.lastErrorMessage) && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleResetKey(item)}
                                title="Đặt lại về ACTIVE"
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 transition hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Đặt lại
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleKey(item)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 cursor-pointer ${
                                item.status === 'DISABLED'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <Power className="h-3 w-3" />
                              {item.status === 'DISABLED' ? 'Bật lại' : 'Tắt'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Failover Events */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-bold text-slate-900">
              Nhật ký chuyển đổi Key / Model &amp; Sự cố gần đây
            </h2>
            <p className="text-xs text-slate-500">
              Lưu tối đa 30 sự kiện gần nhất trong bộ nhớ phiên chạy hiện tại.
            </p>
          </div>

          {!statusData || statusData.recentEvents.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Chưa ghi nhận sự kiện chuyển đổi hay lỗi API key nào.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {statusData.recentEvents.map((ev) => {
                const evMeta = EVENT_TYPE_META[ev.type] || EVENT_TYPE_META.KEY_TEST;
                return (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-start justify-between gap-2 px-6 py-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${evMeta.badgeClass}`}
                      >
                        {evMeta.label}
                      </span>
                      {ev.keyLabel && (
                        <span className="font-semibold text-slate-800">{ev.keyLabel}</span>
                      )}
                      {ev.model && (
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          {ev.model}
                        </code>
                      )}
                      <span className="text-slate-700 break-words">{ev.message}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatDateTime(ev.timestamp)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};
