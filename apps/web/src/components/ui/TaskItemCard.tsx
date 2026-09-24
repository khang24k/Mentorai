import React from 'react';
import { UrgencyLevel } from '../../design-system/tokens';
import { UrgencyBadge } from './UrgencyBadge';
import { Clock, Check, BookOpen } from 'lucide-react';

export interface TaskItemProps {
  id: string;
  title: string;
  courseName: string;
  courseColorId?: string;
  dueDateFormatted: string;
  urgency: UrgencyLevel;
  estimatedMinutes?: number;
  completed?: boolean;
  onToggleComplete?: (id: string) => void;
  subtaskCount?: { completed: number; total: number };
  smartFocusBlockSuggested?: boolean;
  className?: string;
}

export const TaskItemCard: React.FC<TaskItemProps> = ({
  id,
  title,
  courseName,
  dueDateFormatted,
  urgency,
  estimatedMinutes,
  completed = false,
  onToggleComplete,
  subtaskCount,
  smartFocusBlockSuggested = false,
  className = '',
}) => {
  const urgencyBorderMap: Record<UrgencyLevel, string> = {
    calm: 'border-l-2 border-l-emerald-400',
    moderate: 'border-l-2 border-l-amber-400',
    urgent: 'border-l-3 border-l-orange-500',
    critical: 'border-l-4 border-l-rose-500 bg-rose-50/20',
    overdue: 'border-l-4 border-l-red-600 bg-red-50/30',
  };

  return (
    <div
      className={`group relative p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-sm transition-all duration-200 flex items-start gap-3 sm:gap-4 ${
        urgencyBorderMap[urgency]
      } ${completed ? 'opacity-60 bg-slate-50' : ''} ${className}`}
    >
      {/* Checkbox */}
      <button
        type="button"
        onClick={() => onToggleComplete?.(id)}
        aria-label={completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}
        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          completed
            ? 'bg-emerald-600 border-emerald-600 text-white'
            : 'border-slate-300 hover:border-indigo-500 bg-white'
        }`}
      >
        {completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
      </button>

      {/* Task Content */}
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
            <BookOpen className="w-3 h-3 text-slate-400" />
            <span className="truncate max-w-[130px] sm:max-w-[200px]">{courseName}</span>
          </span>

          <UrgencyBadge level={urgency} size="sm" showTimeframe />

          {smartFocusBlockSuggested && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-teal-700 bg-teal-50 border border-teal-200/70 px-1.5 py-0.2 rounded-md">
              ✨ Đã xếp lịch học
            </span>
          )}
        </div>

        <h4
          className={`text-sm font-semibold text-slate-900 leading-snug line-clamp-2 ${
            completed ? 'line-through text-slate-400' : ''
          }`}
        >
          {title}
        </h4>

        {/* Task Meta Footer */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            Hạn: {dueDateFormatted}
          </span>

          {estimatedMinutes && (
            <span className="text-[11px] text-slate-500">
              Ước tính: <strong className="font-mono text-slate-700">{estimatedMinutes}p</strong>
            </span>
          )}

          {subtaskCount && (
            <span className="text-[11px] text-slate-500 font-mono">
              Tiểu mục: {subtaskCount.completed}/{subtaskCount.total}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
