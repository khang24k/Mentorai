import React from 'react';

interface AuthLayoutProps {
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center text-indigo-600">
          <span className="text-4xl">🎓</span>
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
          MentorAI
        </h2>
        <p className="mt-2 text-center text-sm text-gray-600">
          Trợ lý học tập cá nhân của bạn
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow-lg sm:rounded-xl sm:px-10">
          {children}
        </div>
      </div>
    </div>
  );
};
