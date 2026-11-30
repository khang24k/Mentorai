import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Sun,
  Search,
  Bell,
  Moon,
  Settings,
  LogOut,
  BookOpen,
  GraduationCap,
  ListTodo,
  CalendarDays,
  Sparkles,
} from 'lucide-react';
import { LogoIcon } from '../common/Logo';
import { AiChatBubble } from '../ai/AiChatBubble';

const WEEKDAYS_VI = [
  'Chủ nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopMenuOpen, setIsDesktopMenuOpen] = useState(true);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [now, setNow] = useState<Date>(() => new Date());

  const toggleMenu = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setIsDesktopMenuOpen((prev) => !prev);
    } else {
      setIsMobileMenuOpen((prev) => !prev);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentTime = now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const currentDate = `${WEEKDAYS_VI[now.getDay()]}, ${day}/${month}/${now.getFullYear()}`;

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
      setIsLogoutDialogOpen(false);
    }
  };

  const navItems = [
    {
      name: 'Hôm nay',
      href: '/dashboard',
      icon: Sun,
    },
    {
      name: 'Lịch học',
      href: '/calendar',
      icon: CalendarDays,
    },
    {
      name: 'Nhiệm vụ',
      href: '/tasks',
      icon: ListTodo,
    },
    {
      name: 'Môn học',
      href: '/subjects',
      icon: BookOpen,
    },
    {
      name: 'Chương trình học',
      href: '/curriculum',
      icon: GraduationCap,
    },
    {
      name: 'Trợ lý AI',
      href: '/ai-chat',
      icon: Sparkles,
    },
  ];

  const displayName = user?.fullName || 'Người dùng';

  return (
    <div className="flex h-screen bg-[#F0F5FA] text-slate-800 antialiased overflow-hidden font-sans selection:bg-sky-100">
      {isLogoutDialogOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/35 px-4 py-6 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isLoggingOut) setIsLogoutDialogOpen(false);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="logout-title" className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-950/15">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <LogOut aria-hidden="true" className="h-5 w-5" />
            </div>
            <h2 id="logout-title" className="text-lg font-bold tracking-tight text-slate-900">Đăng xuất khỏi hệ thống?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">Bạn có thể đăng nhập lại bất cứ lúc nào để tiếp tục kế hoạch học tập.</p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={isLoggingOut} onClick={() => setIsLogoutDialogOpen(false)} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50">Ở lại</button>
              <button type="button" disabled={isLoggingOut} onClick={handleLogout} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-sky-800 px-4 text-sm font-semibold text-white transition hover:bg-sky-900 disabled:cursor-wait disabled:opacity-70">
                {isLoggingOut && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
                {isLoggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
              </button>
            </div>
          </section>
        </div>
      )}
      {/* Mobile sidebar overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Minimalist Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#F8FAFC] border-r border-[#E2EDF7] flex flex-col justify-between transition-all duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        } ${
          isDesktopMenuOpen
            ? 'lg:w-64'
            : 'lg:w-0 lg:border-r-0 lg:overflow-hidden lg:opacity-0 lg:pointer-events-none'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0">
          {/* Brand header */}
          <div className="h-16 px-5 flex items-center gap-3 border-b border-[#EBF2F8] shrink-0">
            <button
              type="button"
              onClick={toggleMenu}
              aria-label="Đóng/mở menu"
              title="Đóng/mở menu"
              className="flex items-center gap-2.5 group rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer shrink-0"
            >
              <LogoIcon className="w-8 h-8 rounded-lg shadow-2xs border border-[#DFECF7] transition group-hover:scale-95" />
            </button>
            <span className="text-[13px] sm:text-sm font-semibold text-slate-800 tracking-tight whitespace-nowrap tabular-nums">
              {currentDate}
            </span>
          </div>

          {/* Navigation Menu */}
          <div className="px-3 py-4 space-y-6 flex-1 overflow-y-auto">
            {/* Core Views */}
            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  location.pathname === item.href ||
                  location.pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.name}
                    to={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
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

          </div>
        </div>

        {/* User profile & footer */}
        <div className="p-3 border-t border-[#E2EDF7] bg-[#F4F8FC]/60">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-white border border-[#E2EDF7] shadow-2xs">
            <p className="text-xs font-semibold text-slate-800 truncate min-w-0">
              {displayName}
            </p>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                to="/profile"
                title="Cài đặt & Hồ sơ tài khoản"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
              </Link>
              <button
                onClick={() => setIsLogoutDialogOpen(true)}
                title="Đăng xuất"
                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-16 px-4 sm:px-8 bg-transparent flex items-center justify-between gap-3 shrink-0">
          <div
            className={`flex items-center gap-2.5 min-w-0 ${
              isDesktopMenuOpen ? 'lg:hidden' : ''
            }`}
          >
            <button
              type="button"
              onClick={toggleMenu}
              aria-label="Đóng/mở menu"
              title="Đóng/mở menu"
              className="rounded-lg transition hover:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer shrink-0"
            >
              <LogoIcon className="w-8 h-8 rounded-lg shadow-2xs border border-[#DFECF7]" />
            </button>
            <span className="text-[13px] sm:text-sm font-semibold text-slate-800 tracking-tight whitespace-nowrap tabular-nums truncate">
              {currentDate}
            </span>
          </div>

          {/* Right Header Actions */}
          <div className="ml-auto flex items-center gap-2 sm:gap-3 shrink-0">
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
              className="font-mono text-base sm:text-xl font-bold tracking-tight text-slate-800 tabular-nums select-none pl-1 sm:pl-2"
              title="Thời gian hiện tại"
            >
              {currentTime}
            </div>
          </div>
        </header>

        {/* Content body */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 sm:py-6">
          {children}
        </main>
      </div>

      <AiChatBubble />
    </div>
  );
};
