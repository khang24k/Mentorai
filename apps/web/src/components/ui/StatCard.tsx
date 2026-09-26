import React, { ReactNode } from 'react';

export interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon?: ReactNode;
  trend?: {
    text: string;
    positive?: boolean;
    neutral?: boolean;
  };
  statusBadge?: ReactNode;
  variant?: 'neutral' | 'brand' | 'success' | 'warning' | 'urgent';
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  icon,
  trend,
  statusBadge,
  variant = 'neutral',
  className = '',
}) => {
  const iconBgMap = {
    neutral: 'bg-slate-100 text-slate-700',
    brand: 'bg-indigo-50 text-indigo-600',
    success: 'bg-emerald-50 text-emerald-600',
    warning: 'bg-amber-50 text-amber-600',
    urgent: 'bg-rose-50 text-rose-600',
  };

  return (
    <div
      className={`p-4 sm:p-5 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-sm transition-all duration-200 flex flex-col justify-between ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
          {label}
        </span>
        {icon && (
          <div className={`p-2 rounded-lg shrink-0 ${iconBgMap[variant]}`}>
            {icon}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
          {value}
        </span>
        {subValue && (
          <span className="text-xs text-slate-500 font-normal">
            {subValue}
          </span>
        )}
      </div>

      {(trend || statusBadge) && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
          {trend && (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                trend.neutral
                  ? 'text-slate-600'
                  : trend.positive
                  ? 'text-emerald-700'
                  : 'text-rose-700'
              }`}
            >
              {trend.text}
            </span>
          )}
          {statusBadge && <div className="ml-auto">{statusBadge}</div>}
        </div>
      )}
    </div>
  );
};
