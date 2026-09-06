import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useNavigate } from 'react-router-dom';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', icon: '📊' },
    { name: 'Môn học', icon: '📚' },
    { name: 'Tasks', icon: '✅' },
    { name: 'Kế hoạch học', icon: '📅' },
    { name: 'AI Chat', icon: '🤖' },
    { name: 'Thông báo', icon: '🔔' },
  ];

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Mobile sidebar backdrop */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-20 bg-gray-900 bg-opacity-50 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        ></div>
      )}

      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-30 w-64 bg-indigo-700 text-white transform transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-center h-16 border-b border-indigo-600">
          <span className="text-2xl mr-2">🎓</span>
          <span className="text-xl font-bold">MentorAI</span>
        </div>
        <nav className="mt-5 px-2">
          {navItems.map((item, index) => (
            <a key={index} href="#" className={`mt-1 group flex items-center px-2 py-2 text-base leading-6 font-medium rounded-md ${index === 0 ? 'bg-indigo-800' : 'hover:bg-indigo-600'} transition ease-in-out duration-150`}>
              <span className="mr-4 text-xl">{item.icon}</span>
              {item.name}
            </a>
          ))}
        </nav>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex justify-between items-center py-4 px-6 bg-white border-b border-gray-200">
          <div className="flex items-center">
            <button 
              className="text-gray-500 focus:outline-none lg:hidden"
              onClick={() => setIsSidebarOpen(true)}
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M4 6H20M4 12H20M4 18H11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
          
          <div className="flex items-center">
            <div className="flex items-center space-x-3">
              <span className="text-gray-700 font-medium hidden sm:block">{user?.fullName || 'User'}</span>
              <div className="h-9 w-9 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold border border-indigo-200">
                {user?.fullName?.charAt(0) || 'U'}
              </div>
              <button 
                onClick={handleLogout}
                className="ml-4 text-sm font-medium text-gray-500 hover:text-indigo-600 transition-colors"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </header>

        {/* Main */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50">
          {children}
        </main>
      </div>
    </div>
  );
};
