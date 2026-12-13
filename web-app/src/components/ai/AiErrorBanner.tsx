import React from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';

interface AiErrorBannerProps {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export const AiErrorBanner: React.FC<AiErrorBannerProps> = ({
  title = 'Đã xảy ra lỗi khi xử lý AI',
  message,
  code,
  onRetry,
  onDismiss,
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-rose-950 shadow-2xs ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold text-rose-900">{title}</p>
            {code && (
              <span className="rounded-md bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-800 ring-1 ring-rose-200">
                {code}
              </span>
            )}
          </div>
          <p className="text-xs leading-5 text-rose-800 break-words">{message}</p>

          {(onRetry || onDismiss) && (
            <div className="flex flex-wrap items-center gap-2 pt-1.5">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Thử lại
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-800 transition hover:bg-rose-100/70 cursor-pointer"
                >
                  Đóng
                </button>
              )}
            </div>
          )}
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo lỗi"
            className="rounded-lg p-1 text-rose-500 transition hover:bg-rose-100 hover:text-rose-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
