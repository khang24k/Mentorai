import React from 'react';
import dayjs from 'dayjs';
import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { TaskItem, TaskPriority, TaskStatus } from '../../types';

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string }
> = {
  HIGH: { label: 'Cao', badgeClass: 'bg-rose-50 text-rose-700 ring-rose-200/80' },
  MEDIUM: { label: 'Trung bình', badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200/80' },
  LOW: { label: 'Thấp', badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80' },
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'Cần làm',
  IN_PROGRESS: 'Đang làm',
  DONE: 'Hoàn thành',
};

interface TaskCardProps {
  task: TaskItem;
  draggable?: boolean;
  compact?: boolean;
  onDragStart?: (taskId: string) => void;
  onStatusChange: (task: TaskItem, status: TaskStatus) => void;
  onEdit: (task: TaskItem) => void;
  onManageReminders: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  draggable = false,
  compact = false,
  onDragStart,
  onStatusChange,
  onEdit,
  onManageReminders,
  onDelete,
}) => {
  const priorityMeta = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
  const enabledRemindersCount = task.reminders.filter((r) => r.isEnabled).length;

  const isDone = task.status === 'DONE';
  const dueDiffHours = task.dueDate ? dayjs(task.dueDate).diff(dayjs(), 'hour', true) : null;
  const isOverdue = !isDone && dueDiffHours !== null && dueDiffHours < 0;
  const isSoon = !isDone && dueDiffHours !== null && dueDiffHours >= 0 && dueDiffHours <= 24;

  return (
    <article
      draggable={draggable}
      onDragStart={() => onDragStart?.(task.id)}
      className={`group rounded-2xl border bg-white p-3.5 shadow-2xs transition hover:border-sky-300 ${
        isOverdue
          ? 'border-rose-200 bg-rose-50/20'
          : isDone
            ? 'border-slate-200/80 opacity-85'
            : 'border-[#E2EDF7]'
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${priorityMeta.badgeClass}`}
          >
            {priorityMeta.label}
          </span>
          {task.courseName && (
            <span className="max-w-[180px] truncate rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
              {task.courseName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onManageReminders(task)}
            title="Cài đặt nhắc nhở"
            className={`inline-flex items-center gap-0.5 rounded-lg p-1.5 text-[11px] transition ${
              enabledRemindersCount > 0
                ? 'bg-sky-50 text-sky-800 hover:bg-sky-100'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            {enabledRemindersCount > 0 && (
              <span className="font-bold tabular-nums">{enabledRemindersCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onEdit(task)}
            title="Chỉnh sửa nhiệm vụ"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(task)}
            title="Xóa nhiệm vụ"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <h3
        className={`mt-2 text-xs font-bold leading-5 ${
          isDone ? 'text-slate-500 line-through' : 'text-slate-900'
        }`}
      >
        {task.title}
      </h3>

      {!compact && task.description && (
        <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-slate-500">
          {task.description}
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
        {task.dueDate && (
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              isOverdue
                ? 'text-rose-700'
                : isSoon
                  ? 'text-amber-700'
                  : 'text-slate-500'
            }`}
          >
            <Clock className="h-3 w-3" />
            {isOverdue ? 'Quá hạn: ' : 'Hạn: '}
            {dayjs(task.dueDate).format('DD/MM HH:mm')}
          </span>
        )}
        {task.scheduledStart && (
          <span className="inline-flex items-center gap-1 text-indigo-700">
            <Calendar className="h-3 w-3" />
            Tự học: {dayjs(task.scheduledStart).format('DD/MM HH:mm')}
          </span>
        )}
        {task.estimatedMinutes != null && (
          <span className="text-slate-400">~{task.estimatedMinutes}p</span>
        )}
      </div>

      {/* Quick status switcher */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <div className="flex flex-wrap gap-1">
          {(['TODO', 'IN_PROGRESS', 'DONE'] as TaskStatus[]).map((st) => {
            const active = task.status === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  if (!active) onStatusChange(task, st);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  active
                    ? st === 'DONE'
                      ? 'bg-emerald-100 text-emerald-800'
                      : st === 'IN_PROGRESS'
                        ? 'bg-sky-100 text-sky-900'
                        : 'bg-slate-200 text-slate-900'
                    : 'bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                {st === 'DONE' && <CheckCircle2 className="h-3 w-3" />}
                {STATUS_LABELS[st]}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
};
