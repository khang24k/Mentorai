import React, { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  calmMessage?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  calmMessage = true,
  className = '',
}) => {
  return (
    <div
      className={`p-8 text-center flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white/60 ${className}`}
    >
      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 mb-3.5">
        {icon || <CheckCircle2 className="w-6 h-6 text-emerald-600" />}
      </div>

      <h4 className="text-sm font-semibold text-slate-800 mb-1">{title}</h4>
      <p className="text-xs text-slate-500 max-w-sm mb-4 leading-relaxed">
        {description}
      </p>

      {action && <div>{action}</div>}

      {calmMessage && (
        <span className="mt-4 text-[11px] text-slate-400 font-medium">
          🌱 Mentorai • Giữ nhịp học tập thư thái, không dồn ứ deadline.
        </span>
      )}
    </div>
  );
};
