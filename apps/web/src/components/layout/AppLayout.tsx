import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Sun,
  LayoutGrid,
  Calendar,
  Search,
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
  Timer,
} from 'lucide-react';
import { LogoIcon } from '../ui/Logo';
import { NotificationDropdown } from '../NotificationDropdown';
import { PomodoroModal } from '../PomodoroModal';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isPomodoroOpen, setIsPomodoroOpen] = useState(false);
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
    {
      name: 'Môn học',
      vietnameseName: 'Môn học',
      href: '/subjects',
      viewKey: 'subjects',
      icon: BookOpen,
    },
    {
      name: 'Kế hoạch',
      vietnameseName: 'Kế hoạch học tập',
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

  const subjects = [
    { name: 'Kỹ thuật phần mềm & Web', dotColor: 'bg-emerald-500', progress: 62 },
    { name: 'Cơ sở dữ liệu nâng cao', dotColor: 'bg-sky-500', progress: 40 },
    { name: 'Hệ thống phân tán & Cloud', dotColor: 'bg-amber-500', progress: 28 },
    { name: 'Đồ án chuyên ngành', dotColor: 'bg-purple-500', progress: 85 },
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
    : location.pathname === '/design-system'
    ? 'Design System'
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
    'Design System': 'Design tokens & UI components showcase',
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

            {/* Subjects / Course Progress Section */}
            <div className="pt-2">
              <div className="px-3 pb-2 text-[12px] font-semibold text-slate-400 uppercase tracking-widest">
                SUBJECTS
              </div>
              <div className="space-y-1">
                {subjects.map((subject, idx) => (
                  <Link
                    key={idx}
                    to="/subjects"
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

            {/* Pomodoro Focus Mode Button */}
            <button
              onClick={() => setIsPomodoroOpen(true)}
              className="p-2 rounded-lg bg-white border border-[#E2EDF7] text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50/50 hover:border-indigo-300 transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer"
              title="Đồng hồ Pomodoro Tập trung"
            >
              <Timer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-xs font-semibold">Tập trung</span>
            </button>

            {/* Notification Bell Dropdown */}
            <NotificationDropdown />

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

      {/* Global Pomodoro Modal */}
      <PomodoroModal
        isOpen={isPomodoroOpen}
        onClose={() => setIsPomodoroOpen(false)}
      />
    </div>
  );
};
