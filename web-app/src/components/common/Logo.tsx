import React from 'react';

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
