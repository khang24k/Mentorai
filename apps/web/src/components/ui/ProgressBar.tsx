import React from 'react';

export interface ProgressBarProps {
  value: number; // 0 to 100
  targetValue?: number; // optional target marker (e.g., target GPA mark)
  label?: string;
  subLabel?: string;
  variant?: 'brand' | 'success' | 'warning' | 'danger' | 'teal';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showPercent?: boolean;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  targetValue,
  label,
  subLabel,
  variant = 'brand',
  size = 'md',
  showPercent = true,
  className = '',
}) => {
  const clampedValue = Math.min(Math.max(value, 0), 100);

  const heightClasses = {
    xs: 'h-1.5',
    sm: 'h-2',
    md: 'h-2.5',
    lg: 'h-3.5',
  };

  const fillColors = {
    brand: 'bg-indigo-600',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    teal: 'bg-teal-500',
  };

  return (
    <div className={`w-full ${className}`}>
      {(label || showPercent || subLabel) && (
        <div className="flex items-center justify-between mb-1.5 text-xs">
          <div className="flex items-center gap-2">
            {label && <span className="font-medium text-slate-700">{label}</span>}
            {subLabel && <span className="text-slate-400">{subLabel}</span>}
          </div>
          {showPercent && (
            <span className="font-mono text-slate-600 font-medium tabular-nums">
              {Math.round(clampedValue)}%
            </span>
          )}
        </div>
      )}

      <div className={`relative w-full bg-slate-100 rounded-full overflow-hidden ${heightClasses[size]}`}>
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${fillColors[variant]}`}
          style={{ width: `${clampedValue}%` }}
        />
        {targetValue !== undefined && (
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-slate-700 z-10 opacity-75"
            style={{ left: `${Math.min(Math.max(targetValue, 0), 100)}%` }}
            title={`Mục tiêu: ${targetValue}%`}
          />
        )}
      </div>
    </div>
  );
};
