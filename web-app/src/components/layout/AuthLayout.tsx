import React from 'react';
import { SYSTEM_META } from '../../design-system/tokens';
import { LogoIcon } from '../ui/Logo';

interface AuthLayoutProps {
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children }) => {
  return (
    <main className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-100/80 via-slate-50 to-indigo-50/70 px-4 py-10 antialiased sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/4 h-72 w-72 rounded-full bg-sky-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-1/4 h-80 w-80 rounded-full bg-indigo-200/25 blur-3xl" />

      <div className="relative mx-auto w-full max-w-[440px]">
        <header className="mb-7 text-center">
          <div className="mb-3 flex justify-center">
            <div className="rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200/80">
              <LogoIcon className="h-11 w-11" />
            </div>
          </div>
          <h2 className="text-[26px] font-bold leading-tight tracking-tight text-slate-900">
            {SYSTEM_META.appName}
          </h2>
          <p className="mt-1.5 text-sm font-medium leading-5 text-slate-500">
            {SYSTEM_META.tagline}
          </p>
        </header>

        <section className="rounded-3xl border border-slate-200/80 bg-white/95 px-6 py-7 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.28)] backdrop-blur sm:px-9 sm:py-8">
          {children}
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-slate-400">
          PLMS-AI <span className="mx-1 text-slate-300">·</span> Nền tảng học tập thông minh dành cho sinh viên
        </p>
      </div>
    </main>
  );
};
