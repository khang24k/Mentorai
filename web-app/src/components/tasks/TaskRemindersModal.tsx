import React, { useState } from 'react';
import dayjs from 'dayjs';
import { Bell, BellOff, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { taskApi } from '../../api/taskApi';
import type { ReminderChannel, TaskItem, TaskReminder } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';

interface TaskRemindersModalProps {
  task: TaskItem;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}

const QUICK_OFFSETS = [
  { label: 'Trước 30 phút', minutes: 30 },
  { label: 'Trước 2 giờ', minutes: 120 },
  { label: 'Trước 1 ngày', minutes: 1440 },
];

const CHANNEL_LABELS: Record<ReminderChannel, string> = {
  IN_APP: 'Trong ứng dụng',
  EMAIL: 'Email',
  PUSH: 'Thông báo đẩy',
};

export const TaskRemindersModal: React.FC<TaskRemindersModalProps> = ({
  task,
  onClose,
  onChanged,
}) => {
  const [customRemindAt, setCustomRemindAt] = useState(() =>
    dayjs().add(1, 'hour').format('YYYY-MM-DDTHH:mm')
  );
  const [channel, setChannel] = useState<ReminderChannel>('IN_APP');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleQuickAdd = async (offsetMinutes: number) => {
    setBusy(true);
    setError('');
    try {
      await taskApi.createReminder(task.id, {
        offsetMinutes,
        channel,
        message: message.trim() || null,
      });
      toast.success('Đã thêm nhắc nhở.');
      setMessage('');
      await onChanged();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không thêm được nhắc nhở.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCustomAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!customRemindAt) return;
    const dt = new Date(customRemindAt);
    if (Number.isNaN(dt.getTime())) {
      setError('Thời gian nhắc nhở không hợp lệ.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await taskApi.createReminder(task.id, {
        remindAt: dt.toISOString(),
        channel,
        message: message.trim() || null,
      });
      toast.success('Đã thêm nhắc nhở.');
      setMessage('');
      await onChanged();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không thêm được nhắc nhở.'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (reminder: TaskReminder) => {
    setBusy(true);
    setError('');
    try {
      await taskApi.updateReminder(reminder.id, { isEnabled: !reminder.isEnabled });
      await onChanged();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không cập nhật được nhắc nhở.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (reminderId: string) => {
    setBusy(true);
    setError('');
    try {
      await taskApi.deleteReminder(reminderId);
      toast.success('Đã xóa nhắc nhở.');
      await onChanged();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không xóa được nhắc nhở.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminders-modal-title"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xl shadow-slate-950/15"
      >
        <div className="flex items-center justify-between border-b border-[#E2EDF7] px-6 py-4">
          <div className="min-w-0">
            <h2 id="reminders-modal-title" className="text-base font-bold text-slate-900">
              Cài đặt nhắc nhở
            </h2>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {task.title}
              {task.dueDate
                ? ` · Hạn: ${dayjs(task.dueDate).format('DD/MM/YYYY HH:mm')}`
                : ' · Chưa đặt hạn chót'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {error && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </p>
          )}

          {/* Existing reminders */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Danh sách nhắc nhở ({task.reminders.length})
            </h3>
            {task.reminders.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500">
                Chưa có nhắc nhở nào cho nhiệm vụ này.
              </p>
            ) : (
              <div className="space-y-2">
                {task.reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                      rem.isEnabled
                        ? 'border-[#E2EDF7] bg-white'
                        : 'border-slate-100 bg-slate-50 opacity-65'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 tabular-nums">
                        {dayjs(rem.remindAt).format('DD/MM/YYYY HH:mm')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {CHANNEL_LABELS[rem.channel]}
                        {rem.message ? ` · ${rem.message}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggle(rem)}
                        title={rem.isEnabled ? 'Tắt nhắc nhở' : 'Bật nhắc nhở'}
                        className={`rounded-lg p-1.5 transition ${
                          rem.isEnabled
                            ? 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                            : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        {rem.isEnabled ? (
                          <Bell className="h-3.5 w-3.5" />
                        ) : (
                          <BellOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(rem.id)}
                        title="Xóa nhắc nhở"
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add new reminder */}
          <div className="space-y-3 rounded-xl border border-[#E2EDF7] bg-slate-50/70 p-4">
            <h3 className="text-xs font-bold text-slate-800">Thêm nhắc nhở mới</h3>

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">Kênh nhắc</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as ReminderChannel)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                >
                  <option value="IN_APP">Trong ứng dụng</option>
                  <option value="EMAIL">Email</option>
                  <option value="PUSH">Thông báo đẩy</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Nội dung (tùy chọn)
                </label>
                <input
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="VD: Chuẩn bị nộp bài"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            {task.dueDate && (
              <div>
                <p className="mb-1.5 text-[11px] font-medium text-slate-600">
                  Chọn nhanh theo hạn chót:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_OFFSETS.map((item) => (
                    <button
                      key={item.minutes}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickAdd(item.minutes)}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-900 transition hover:bg-sky-50 disabled:opacity-50"
                    >
                      <Plus className="h-3 w-3" />
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleCustomAdd} className="space-y-2 border-t border-slate-200/70 pt-3">
              <label className="block text-[11px] font-medium text-slate-600">
                Hoặc chọn mốc thời gian cụ thể:
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="datetime-local"
                  required
                  value={customRemindAt}
                  onChange={(e) => setCustomRemindAt(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
                <Button type="submit" size="sm" isLoading={busy}>
                  Thêm mốc nhắc
                </Button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
