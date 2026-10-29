import React from 'react';
import { SYSTEM_META } from '../../design-system/tokens';

export interface LogoIconProps {
  className?: string;
  size?: number;
}

export const LogoIcon: React.FC<LogoIconProps> = ({
  className = 'w-9 h-9',
  size,
}) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 240 240"
      width={size}
      height={size}
      className={`rounded-xl shadow-xs overflow-hidden shrink-0 border border-indigo-100/80 ${className}`}
    >
      <rect width="240" height="240" rx="28" fill="#F8FBFF" />
      <g transform="translate(0 2)">
        <path d="M120 26 18 76 120 126 222 76Z" fill="#2563EB" />
        <path d="M58 96v31l62 30 62-30V96l-62 30Z" fill="#60A5FA" />
        <circle cx="120" cy="76" r="28" fill="#F8FBFF" />
        <path
          d="M120 60v18l13 8"
          fill="none"
          stroke="#2563EB"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M58 135 120 165 182 135v20l-62 31-62-31Z" fill="#60A5FA" />
        <path d="M58 161 120 191 182 161v18l-62 31-62-31Z" fill="#93C5FD" />
        <path d="M220 76v38" stroke="#2563EB" strokeWidth="8" strokeLinecap="round" />
        <circle cx="220" cy="126" r="8" fill="#2563EB" />
      </g>
    </svg>
  );
};

export interface LogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  showTagline?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = 'md',
  showText = true,
  showTagline = false,
  className = '',
}) => {
  const sizeMap = {
    sm: { icon: 'w-7 h-7', text: 'text-sm font-bold', badge: 'text-[9px] px-1 py-0.2' },
    md: { icon: 'w-9 h-9', text: 'text-base font-bold', badge: 'text-[10px] px-1.5 py-0.2' },
    lg: { icon: 'w-12 h-12', text: 'text-xl font-extrabold', badge: 'text-xs px-2 py-0.5' },
    xl: { icon: 'w-16 h-16', text: 'text-2xl sm:text-3xl font-black', badge: 'text-xs px-2.5 py-0.5' },
  };

  const currentSize = sizeMap[size];

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <LogoIcon className={currentSize.icon} />
      {showText && (
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className={`${currentSize.text} text-slate-900 tracking-tight leading-tight`}>
              {SYSTEM_META.appName}
            </span>
            <span
              className={`font-mono rounded-md bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200/60 ${currentSize.badge}`}
            >
              PLMS
            </span>
          </div>
          {showTagline && (
            <p className="text-[11px] sm:text-xs text-slate-400 font-medium truncate max-w-[200px]">
              {SYSTEM_META.tagline}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
