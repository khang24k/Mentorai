import React from 'react';
import { ViewMode } from '../../design-system/tokens';
import { Calendar, LayoutDashboard, CheckSquare } from 'lucide-react';

export interface ViewSwitcherProps {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  todayCount?: number;
  urgentCount?: number;
  className?: string;
}

export const ViewSwitcher: React.FC<ViewSwitcherProps> = ({
  currentView,
  onViewChange,
  todayCount,
  urgentCount,
  className = '',
}) => {
  const views: {
    id: ViewMode;
    label: string;
    description: string;
    icon: React.ReactNode;
    badge?: number;
    badgeColor?: string;
  }[] = [
    {
      id: 'today',
      label: 'Hôm nay',
      description: 'Tập trung việc cần làm ngay',
      icon: <CheckSquare className="w-4 h-4" />,
      badge: todayCount,
      badgeColor: 'bg-indigo-100 text-indigo-700',
    },
    {
      id: 'dashboard',
      label: 'Bảng điều khiển',
      description: 'Bức tranh toàn cảnh học kỳ',
      icon: <LayoutDashboard className="w-4 h-4" />,
      badge: urgentCount,
      badgeColor: 'bg-rose-100 text-rose-700',
    },
    {
      id: 'timetable',
      label: 'Thời khóa biểu',
      description: 'Lịch học & tự học thông minh',
      icon: <Calendar className="w-4 h-4" />,
    },
  ];

  return (
    <div
      className={`inline-flex p-1 bg-slate-100/90 border border-slate-200/80 rounded-xl shadow-2xs ${className}`}
      role="tablist"
      aria-label="Chế độ xem học tập"
    >
      {views.map((tab) => {
        const isActive = currentView === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onViewChange(tab.id)}
            className={`flex items-center gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all duration-150 cursor-pointer ${
              isActive
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60 font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <span className={isActive ? 'text-indigo-600' : 'text-slate-500'}>
              {tab.icon}
            </span>
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge > 0 && (
              <span
                className={`ml-0.5 text-[10px] font-mono px-1.5 py-0.2 rounded-full tabular-nums ${tab.badgeColor || 'bg-slate-200 text-slate-700'}`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
