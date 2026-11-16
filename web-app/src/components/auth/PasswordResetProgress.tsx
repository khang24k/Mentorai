import React from 'react';

const steps = ['Email', 'Xác minh', 'Mật khẩu'];

interface PasswordResetProgressProps {
  currentStep: 1 | 2 | 3;
}

export const PasswordResetProgress: React.FC<PasswordResetProgressProps> = ({ currentStep }) => (
  <nav aria-label="Tiến trình đặt lại mật khẩu" className="mb-6">
    <div className="flex gap-2" aria-hidden="true">
      {steps.map((step, index) => (
      <span key={step} className={`h-1 flex-1 rounded-full transition-colors ${index < currentStep ? 'bg-sky-700' : 'bg-slate-200'}`} />
      ))}
    </div>
    <ol className="mt-2 grid grid-cols-3 text-[11px] font-medium leading-4 sm:text-xs">
      {steps.map((step, index) => (
        <li key={step} aria-current={index + 1 === currentStep ? 'step' : undefined} className={`${index + 1 === currentStep ? 'font-semibold text-sky-800' : index + 1 < currentStep ? 'text-slate-600' : 'text-slate-400'} ${index === 0 ? 'text-left' : index === 1 ? 'text-center' : 'text-right'}`}>
          {step}
        </li>
      ))}
    </ol>
  </nav>
);
