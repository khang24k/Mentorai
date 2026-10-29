import React, { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  elevated?: boolean;
  interactive?: boolean;
  urgentBorder?: boolean;
  accentBarColor?: string;
  className?: string;
}

export const Card: React.FC<CardProps> = ({
  children,
  elevated = false,
  interactive = false,
  urgentBorder = false,
  accentBarColor,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`relative rounded-xl bg-white border border-slate-200/90 text-slate-800 transition-all duration-200 ${
        elevated ? 'shadow-sm' : 'shadow-2xs'
      } ${
        interactive
          ? 'hover:border-slate-300 hover:shadow-md cursor-pointer hover:-translate-y-0.5'
          : ''
      } ${urgentBorder ? 'border-l-4 border-l-rose-500' : ''} ${className}`}
      {...props}
    >
      {accentBarColor && (
        <div
          className={`absolute top-0 left-0 right-0 h-1 rounded-t-xl ${accentBarColor}`}
        />
      )}
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}> = ({ children, className = '', action }) => (
  <div className={`p-4 sm:p-5 flex items-start justify-between gap-3 border-b border-slate-100 ${className}`}>
    <div className="space-y-1">{children}</div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

export const CardTitle: React.FC<{ children: ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <h3 className={`text-base font-semibold text-slate-900 tracking-tight leading-snug ${className}`}>
    {children}
  </h3>
);

export const CardDescription: React.FC<{ children: ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <p className={`text-xs text-slate-500 leading-relaxed ${className}`}>
    {children}
  </p>
);

export const CardContent: React.FC<{ children: ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`p-4 sm:p-5 ${className}`}>{children}</div>;

export const CardFooter: React.FC<{ children: ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`px-4 sm:px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 rounded-b-xl flex items-center justify-between text-xs text-slate-500 ${className}`}>
    {children}
  </div>
);
