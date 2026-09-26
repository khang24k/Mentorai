import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';

import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Sun,
  LayoutGrid,
  Calendar,
  Search,
  Bell,
  Moon,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { LogoIcon } from '../ui/Logo';

import { useNavigate, NavLink } from 'react-router-dom';


interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTime, setCurrentTime] = useState<string>(() => {
    return new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(
        new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    {
      name: 'Today',
      vietnameseName: 'Hôm nay',
      href: '/dashboard?view=today',
      viewKey: 'today',
      icon: Sun,
    },
    {
      name: 'Dashboard',
      vietnameseName: 'Bảng điều khiển',
      href: '/dashboard?view=dashboard',
      viewKey: 'dashboard',
      icon: LayoutGrid,
    },
    {
      name: 'Schedule',
      vietnameseName: 'Thời khóa biểu & Lịch học',
      href: '/dashboard?view=timetable',
      viewKey: 'timetable',
      icon: Calendar,
    },
  ];

  const subjects = [
    { name: 'Kỹ thuật phần mềm & Web', dotColor: 'bg-emerald-500', progress: 62 },
    { name: 'Cơ sở dữ liệu nâng cao', dotColor: 'bg-sky-500', progress: 40 },
    { name: 'Hệ thống phân tán & Cloud', dotColor: 'bg-amber-500', progress: 28 },
    { name: 'Đồ án chuyên ngành', dotColor: 'bg-purple-500', progress: 85 },
    { 
      name: 'Tổng quan', 
      path: '/dashboard', 
      icon: (
        <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      )
    },
    { 
      name: 'Môn học', 
      path: '/subjects', 
      icon: (
        <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      )
    },
    { 
      name: 'Kế hoạch', 
      path: '/plans', 
      icon: (
        <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      )
    },
    { 
      name: 'Nhiệm vụ', 
      path: '/tasks', 
      icon: (
        <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      )
    },
    { 
      name: 'Lịch học', 
      path: '/calendar', 
      icon: (
        <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      )
    }
  ];

  // Determine current active view title
  const currentView = location.search.includes('dashboard')
    ? 'Dashboard'
    : location.search.includes('timetable')
    ? 'Schedule'
    : 'Today';

  const viewSubtitles: Record<string, string> = {
    Today: 'Your focus for the day • Trọng tâm học tập trong ngày',
    Dashboard: 'Academic progress & performance • Toàn cảnh học tập & điểm số',
    Schedule: 'Weekly timetable & classes • Thời khóa biểu & lịch học tuần',
  };

  const displayName = user?.fullName || 'Mara Ellis';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join('')
    .toUpperCase() || 'ME';

  return (

    <div className="flex h-screen bg-[#F0F5FA] text-slate-800 antialiased overflow-hidden font-sans selection:bg-sky-100">
      {/* Mobile sidebar overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-xs lg:hidden transition-opacity"
    <div className="flex h-screen bg-slate-50">
      {/* Mobile sidebar backdrop */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-20 bg-slate-900/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}


      {/* Minimalist Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#F8FAFC] border-r border-[#E2EDF7] flex flex-col justify-between transform transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand header */}
          <div className="px-5 py-5 flex items-center justify-between border-b border-[#EBF2F8]">
            <Link to="/dashboard" className="flex items-center gap-2.5 group">
              <LogoIcon className="w-8 h-8 rounded-lg shadow-2xs border border-[#DFECF7]" />
              <div className="flex items-baseline gap-1">
                <span className="font-serif text-xl font-bold tracking-tight text-slate-900">
                  Mentorai
                </span>
                <span className="text-[11px] font-mono uppercase text-sky-600 font-semibold px-1 rounded bg-sky-50">
                  PLMS
                </span>
              </div>
            </Link>

            <button
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-1 rounded-md text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Menu */}
          <div className="px-3 py-4 space-y-6 flex-1 overflow-y-auto">
            {/* Core Views */}
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  (location.pathname === '/dashboard' &&
                    !location.search &&
                    item.viewKey === 'today') ||
                  location.search.includes(item.viewKey);

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onClick={() => setIsSidebarOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-[#E2EFFB] text-[#162E4A] font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-[#EEF5FB]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        isActive ? 'text-[#162E4A]' : 'text-slate-400'
                      }`}
                    />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </div>

            {/* Subjects / Course Progress Section */}
            <div className="pt-2">
              <div className="px-3 pb-2 text-[12px] font-semibold text-slate-400 uppercase tracking-widest">
                SUBJECTS
              </div>
              <div className="space-y-1">
                {subjects.map((subject, idx) => (
                  <Link
                    key={idx}
                    to="/dashboard?view=dashboard"
                    onClick={() => setIsSidebarOpen(false)}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:bg-[#EEF5FB] transition-colors group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${subject.dotColor}`} />
                      <span className="truncate text-[14px]">{subject.name}</span>
                    </div>
                    <span className="text-[13px] font-mono text-slate-400 shrink-0 tabular-nums">
                      {subject.progress}%
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* User profile & footer */}
        <div className="p-3 border-t border-[#E2EDF7] bg-[#F4F8FC]/60">
          <div className="flex items-center justify-between p-2 rounded-lg bg-white border border-[#E2EDF7] shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#E2EFFB] text-[#162E4A] flex items-center justify-center font-bold text-xs shrink-0 border border-[#D5E6F6]">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate leading-snug">
                  {displayName}
                </p>
                <p className="text-[12px] text-slate-400 truncate">
                  Focused plan
                </p>
      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-30 w-64 bg-white border-r border-slate-200 transform transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-center h-16 border-b border-slate-100">
          <svg className="w-8 h-8 text-blue-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14v6" />
          </svg>
          <span className="text-xl font-bold text-slate-900 tracking-tight">MentorAI</span>
        </div>
        
        <div className="px-4 py-6">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Menu chính</div>
          <nav className="space-y-1">
            {navItems.map((item) => (
              <NavLink 
                key={item.path} 
                to={item.path}
                className={({ isActive }) => 
                  `flex items-center px-3 py-2.5 text-sm font-medium rounded-lg transition-colors duration-200 ${
                    isActive 
                      ? 'bg-blue-50 text-blue-600' 
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
                onClick={() => setIsSidebarOpen(false)}
              >
                {item.icon}
                {item.name}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="flex justify-between items-center py-3 px-4 sm:px-6 lg:px-8 bg-white border-b border-slate-200 sticky top-0 z-10">
          <div className="flex items-center">
            <button 
              className="text-slate-500 hover:text-slate-700 focus:outline-none lg:hidden mr-4"
              onClick={() => setIsSidebarOpen(true)}
            >
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-3">
              <div className="flex flex-col items-end hidden sm:block">
                <span className="text-sm font-medium text-slate-900">{user?.fullName || 'Người dùng'}</span>
                <span className="text-xs text-slate-500">{user?.email || 'user@example.com'}</span>
              </div>
              <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold border border-blue-200">
                {user?.fullName?.charAt(0).toUpperCase() || 'U'}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                to="/design-system"
                title="Design System"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
              </Link>
              <button
                onClick={handleLogout}

                title="Đăng xuất"
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                className="ml-2 text-slate-400 hover:text-slate-600 focus:outline-none transition-colors"
                title="Đăng xuất"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-16 px-4 sm:px-8 bg-transparent flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-white lg:hidden border border-[#E2EDF7]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-none">
                {currentView}
              </h2>
              <p className="text-[13px] text-slate-400 mt-0.5">
                {viewSubtitles[currentView] || 'Your focus for the day'}
              </p>
            </div>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Search Input */}
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search subjects & tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 w-52 lg:w-64 bg-white border border-[#E2EDF7] rounded-lg text-xs placeholder:text-slate-400 text-slate-800 focus:outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400 transition-all shadow-2xs"
              />
            </div>

            {/* Notification Bell */}
            <button
              className="p-2 rounded-lg bg-white border border-[#E2EDF7] text-slate-500 hover:text-slate-800 hover:border-slate-300 transition-colors shadow-2xs"
              title="Thông báo"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>

            {/* Theme Toggle Button */}
            <button
              className="p-2 rounded-lg bg-white border border-[#E2EDF7] text-slate-500 hover:text-slate-800 hover:border-slate-300 transition-colors shadow-2xs"
              title="Chế độ tập trung"
            >
              <Moon className="w-3.5 h-3.5" />
            </button>

            {/* Live Clock Display */}
            <div
              className="font-mono text-xl sm:text-2xl font-bold tracking-tight text-slate-800 tabular-nums select-none pl-2"
              title="Thời gian hiện tại"
            >
              {currentTime}
            </div>
          </div>
        </header>


        {/* Content body */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 sm:py-6">
        {/* Main */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-slate-50 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
};
