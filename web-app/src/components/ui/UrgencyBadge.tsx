import React from 'react';
import { URGENCY_CONFIGS, UrgencyLevel } from '../../design-system/tokens';

export interface UrgencyBadgeProps {
  level: UrgencyLevel;
  customText?: string;
  showDot?: boolean;
  showTimeframe?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const UrgencyBadge: React.FC<UrgencyBadgeProps> = ({
  level,
  customText,
  showDot = true,
  showTimeframe = false,
  size = 'md',
  className = '',
}) => {
  const config = URGENCY_CONFIGS[level] || URGENCY_CONFIGS.calm;

  const sizeClasses = size === 'sm' ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border shadow-2xs tabular-nums select-none ${sizeClasses} ${config.badgeClasses} ${className}`}
      title={`${config.label} (${config.sublabel})`}
    >
      {showDot && (
        <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${config.dotColor}`} />
      )}
      <span>{customText || config.label}</span>
      {showTimeframe && (
        <span className="opacity-75 font-mono text-[10px] pl-0.5 border-l border-current/20 ml-0.5">
          {config.timeframe}
        </span>
      )}
    </span>
  );
};
