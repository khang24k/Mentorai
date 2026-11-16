import React from 'react';
import { SYSTEM_META } from '../../design-system/tokens';
import { LogoIcon } from '../ui/Logo';

interface AuthLayoutProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, title, description }) => {
  return (
    <main className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#f3f7fb] px-4 py-8 antialiased sm:px-6 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/4 h-72 w-72 rounded-full bg-sky-200/35 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-1/4 h-80 w-80 rounded-full bg-indigo-100/60 blur-3xl" />

      <div className="relative mx-auto w-full max-w-[440px]">
        <header className="mb-6 text-center">
          <div className="mb-3 flex justify-center">
            <div className="rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200/80">
              <LogoIcon className="h-10 w-10" />
            </div>
          </div>
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900">
            {SYSTEM_META.appName}
          </h1>
        </header>

        <section className="rounded-2xl border border-slate-200/80 bg-white px-6 py-6 shadow-[0_20px_55px_-32px_rgba(15,35,60,0.35)] sm:px-8 sm:py-7">
          {(title || description) && (
            <div className="mb-6">
              {title && <h2 className="text-2xl font-bold leading-tight tracking-tight text-slate-900">{title}</h2>}
              {description && <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>}
            </div>
          )}
          {children}
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-slate-400">
          PLMS-AI <span className="mx-1 text-slate-300">·</span> Nền tảng học tập thông minh dành cho sinh viên
        </p>
      </div>
    </main>
  );
};
