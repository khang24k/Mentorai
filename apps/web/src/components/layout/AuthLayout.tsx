import React from 'react';
import { SYSTEM_META } from '../../design-system/tokens';
import { LogoIcon } from '../ui/Logo';

interface AuthLayoutProps {
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8 antialiased">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="flex justify-center mb-3">
          <LogoIcon className="w-14 h-14 shadow-sm" />
        </div>
        <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          {SYSTEM_META.appName}
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-500 font-medium">
          {SYSTEM_META.tagline}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 sm:px-10 border border-slate-200/90 shadow-sm rounded-2xl">
          {children}
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          PLMS-AI • Nền tảng học tập thông minh & thư thái dành cho sinh viên
        </p>
      </div>
    </div>
  );
};
