import React from 'react';
import { Clock, MapPin, Sparkles, BookOpen } from 'lucide-react';

export type TimeSlotType = 'class' | 'smart_study' | 'exam';

export interface TimeSlotProps {
  id: string;
  type: TimeSlotType;
  title: string;
  courseName?: string;
  startTime: string; // e.g. "08:00"
  endTime: string;   // e.g. "10:30"
  location?: string; // e.g. "Phòng B204" or "Thư viện tầng 3"
  instructor?: string;
  smartNotes?: string;
  isCurrentNow?: boolean;
  className?: string;
}

export const TimeSlotCard: React.FC<TimeSlotProps> = ({
  type,
  title,
  courseName,
  startTime,
  endTime,
  location,
  instructor,
  smartNotes,
  isCurrentNow = false,
  className = '',
}) => {
  const typeStyles: Record<TimeSlotType, { border: string; bg: string; badge: string; badgeText: string; icon: React.ReactNode }> = {
    class: {
      border: 'border-l-4 border-l-indigo-500',
      bg: 'bg-indigo-50/40 hover:bg-indigo-50/70',
      badge: 'bg-indigo-100 text-indigo-700',
      badgeText: 'Lớp học cố định',
      icon: <BookOpen className="w-3 h-3" />,
    },
    smart_study: {
      border: 'border-l-4 border-l-teal-500',
      bg: 'bg-teal-50/40 hover:bg-teal-50/70',
      badge: 'bg-teal-100 text-teal-800',
      badgeText: 'Tự học thông minh',
      icon: <Sparkles className="w-3 h-3 text-teal-600" />,
    },
    exam: {
      border: 'border-l-4 border-l-rose-500',
      bg: 'bg-rose-50/40 hover:bg-rose-50/70',
      badge: 'bg-rose-100 text-rose-800 font-semibold',
      badgeText: 'Lịch thi / Kiểm tra',
      icon: <Clock className="w-3 h-3" />,
    },
  };

  const style = typeStyles[type];

  return (
    <div
      className={`p-3.5 sm:p-4 rounded-xl border border-slate-200/80 transition-all duration-150 ${
        style.border
      } ${style.bg} ${
        isCurrentNow ? 'ring-2 ring-indigo-500/50 shadow-sm bg-white' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md ${style.badge}`}
        >
          {style.icon}
          {style.badgeText}
        </span>

        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
          {startTime} - {endTime}
        </span>
      </div>

      <h4 className="text-sm font-semibold text-slate-900 leading-snug">
        {title}
      </h4>

      {courseName && (
        <p className="text-xs text-slate-500 mt-0.5">{courseName}</p>
      )}

      {smartNotes && (
        <div className="mt-2 text-xs text-teal-900/80 bg-white/70 p-2 rounded-lg border border-teal-200/50">
          <span className="font-medium">Mục tiêu:</span> {smartNotes}
        </div>
      )}

      <div className="mt-2.5 pt-2 border-t border-slate-200/50 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {location && (
          <span className="inline-flex items-center gap-1 text-slate-600">
            <MapPin className="w-3 h-3 text-slate-400" />
            {location}
          </span>
        )}

        {instructor && (
          <span className="text-slate-500">
            GV: <strong className="text-slate-700 font-normal">{instructor}</strong>
          </span>
        )}
      </div>
    </div>
  );
};
