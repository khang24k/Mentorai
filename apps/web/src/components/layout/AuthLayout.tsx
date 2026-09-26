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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center text-blue-500">
          <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14v6" />
          </svg>
        </div>
        <h2 className="mt-4 text-center text-2xl font-bold text-slate-900 tracking-tight">
          MentorAI
        </h2>
        <p className="mt-2 text-center text-sm text-slate-500">
          Hệ thống Quản lý Học tập Cá nhân
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-sm sm:rounded-xl sm:px-10 border border-slate-200">
          {children}
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          PLMS-AI • Nền tảng học tập thông minh & thư thái dành cho sinh viên
        </p>
      </div>
    </div>
  );
};
