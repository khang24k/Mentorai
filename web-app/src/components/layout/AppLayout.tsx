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
  BookOpen,
  CheckSquare,
  ListTodo,
  CalendarDays,
  Bot,
} from 'lucide-react';
import { LogoIcon } from '../ui/Logo';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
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
    {
      name: 'Môn học',
      vietnameseName: 'Môn học',
      href: '/subjects',
      viewKey: 'subjects',
      icon: BookOpen,
    },
    {
      name: 'Học kỳ',
      vietnameseName: 'Học kỳ',
      href: '/plans',
      viewKey: 'plans',
      icon: CheckSquare,
    },
    {
      name: 'Nhiệm vụ',
      vietnameseName: 'Nhiệm vụ',
      href: '/tasks',
      viewKey: 'tasks',
      icon: ListTodo,
    },
    {
      name: 'Lịch',
      vietnameseName: 'Lịch học',
      href: '/calendar',
      viewKey: 'calendar',
      icon: CalendarDays,
    },
    {
      name: 'Trợ lý AI',
      vietnameseName: 'Trợ lý AI',
      href: '/ai-chat',
      viewKey: 'ai-chat',
      icon: Bot,
    },
  ];

  // Determine current active view title
  const currentView = location.pathname === '/subjects'
    ? 'Môn học'
    : location.pathname.startsWith('/subjects/')
    ? 'Chi tiết Môn học'
    : location.pathname === '/plans'
    ? 'Kế hoạch học tập'
    : location.pathname === '/tasks'
    ? 'Nhiệm vụ'
    : location.pathname === '/calendar'
    ? 'Lịch'
    : location.pathname === '/ai-chat'
    ? 'Trợ lý AI'
    : location.search.includes('dashboard')
    ? 'Dashboard'
    : location.search.includes('timetable')
    ? 'Schedule'
    : 'Today';

  const viewSubtitles: Record<string, string> = {
    Today: 'Your focus for the day • Trọng tâm học tập trong ngày',
    Dashboard: 'Academic progress & performance • Toàn cảnh học tập & điểm số',
    Schedule: 'Weekly timetable & classes • Thời khóa biểu & lịch học tuần',
    'Môn học': 'Danh sách & Tiến độ các môn học',
    'Chi tiết Môn học': 'Thông tin chi tiết môn học',
    'Kế hoạch học tập': 'Quản lý các kế hoạch học tập cá nhân',
    'Nhiệm vụ': 'Danh sách công việc & hạn nộp bài tập',
    'Lịch': 'Lịch học và thời hạn công việc theo tuần/tháng',
    'Trợ lý AI': 'Cố vấn học tập thông minh',
  };

  const displayName = user?.fullName || 'Người dùng';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join('')
    .toUpperCase() || 'ME';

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
            <h2 id="logout-title" className="text-lg font-bold tracking-tight text-slate-900">Đăng xuất khỏi Mentorai?</h2>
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
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-xs lg:hidden transition-opacity"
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
                const isActive = item.href.startsWith('/dashboard?')
                  ? ((location.pathname === '/dashboard' && !location.search && item.viewKey === 'today') ||
                     (location.pathname === '/dashboard' && location.search.includes(item.viewKey)))
                  : (location.pathname === item.href || location.pathname.startsWith(`${item.href}/`));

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

          </div>
        </div>

        {/* User profile & footer */}
        <div className="p-3 border-t border-[#E2EDF7] bg-[#F4F8FC]/60">
          <div className="flex items-center justify-between p-2 rounded-lg bg-white border border-[#E2EDF7] shadow-2xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt="Ảnh đại diện" className="w-8 h-8 rounded-full object-cover shrink-0 border border-[#D5E6F6]" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#E2EFFB] text-[#162E4A] flex items-center justify-center font-bold text-xs shrink-0 border border-[#D5E6F6]">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-800 truncate leading-snug">
                  {displayName}
                </p>
                <p className="text-[12px] text-slate-400 truncate">
                  Focused plan
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Link
                to="/profile"
                title="Hồ sơ tài khoản"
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
          {children}
        </main>
      </div>
    </div>
  );
};
