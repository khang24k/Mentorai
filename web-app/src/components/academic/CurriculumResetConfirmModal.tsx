import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock, X } from 'lucide-react';
import { Button } from '../common/Button';

interface CurriculumResetConfirmModalProps {
  open: boolean;
  semesterCount: number;
  actionSummary?: string;
  submitting: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: (password: string) => Promise<void> | void;
}

export const CurriculumResetConfirmModal: React.FC<CurriculumResetConfirmModalProps> = ({
  open,
  semesterCount,
  actionSummary,
  submitting,
  error,
  onCancel,
  onConfirm,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setShowPassword(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!password.trim() || submitting) return;
    void onConfirm(password);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 px-4 py-6 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onCancel();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="curriculum-reset-confirm-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-2xl shadow-slate-950/20"
      >
        <div className="flex items-start justify-between gap-3 border-b border-rose-100 bg-rose-50/70 px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="curriculum-reset-confirm-title"
                className="text-base font-bold text-rose-950"
              >
                Cảnh báo: Xóa toàn bộ dữ liệu trước đó
              </h3>
              <p className="mt-0.5 text-xs text-rose-800/80">
                {actionSummary || 'Thay đổi niên giám sau khi đã thiết lập học kỳ'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg p-1 text-rose-400 transition hover:bg-rose-100 hover:text-rose-700 disabled:opacity-50"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 text-xs leading-5 text-rose-950">
            <p className="font-semibold">
              Vì bạn đã thiết lập {semesterCount} học kỳ, việc đổi sang niên giám mới sẽ{' '}
              <span className="underline">xóa vĩnh viễn</span> toàn bộ dữ liệu trước đó, bao gồm:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-rose-900">
              <li>
                Toàn bộ <strong>{semesterCount} học kỳ</strong> đã thiết lập và danh sách{' '}
                <strong>môn học</strong> đã đăng ký
              </li>
              <li>
                Toàn bộ <strong>thời khóa biểu</strong>, <strong>bảng điểm / GPA</strong> và{' '}
                <strong>tài liệu môn học</strong> đã tải lên
              </li>
              <li>
                Toàn bộ <strong>nhiệm vụ (Tasks)</strong>, <strong>deadline</strong> và{' '}
                <strong>nhắc nhở</strong>
              </li>
              <li>
                Toàn bộ <strong>lịch sử hội thoại AI</strong>, <strong>bản nháp kế hoạch</strong>{' '}
                và <strong>dữ liệu phân tích AI</strong>
              </li>
            </ul>
            <p className="mt-2.5 font-medium text-rose-800">
              Hành động này không thể hoàn tác. Tài khoản đăng nhập của bạn vẫn được giữ nguyên.
            </p>
          </div>

          <div>
            <label
              htmlFor="curriculum-reset-password"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Nhập mật khẩu tài khoản để xác nhận tiếp tục{' '}
              <span className="text-rose-600">*</span>
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="curriculum-reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                required
                disabled={submitting}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại của bạn"
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-10 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 disabled:bg-slate-50"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={onCancel}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={submitting}
              disabled={!password.trim() || submitting}
            >
              Xác nhận xóa dữ liệu &amp; tiếp tục
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
};
