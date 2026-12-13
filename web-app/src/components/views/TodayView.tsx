import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs, { Dayjs } from 'dayjs';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  MapPin,
  Plus,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { academicApi, AcademicCourse } from '../../api/academicApi';
import { taskApi } from '../../api/taskApi';
import { useAuthStore } from '../../stores/authStore';
import type {
  AcademicSemester,
  CalendarEventsData,
  CurriculumProgressData,
  TaskItem,
} from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { WEEKDAY_OPTIONS } from '../../utils/scheduleHelpers';
import { Button } from '../common/Button';
import { TaskFormModal } from '../tasks/TaskFormModal';
import { TaskRemindersModal } from '../tasks/TaskRemindersModal';
import { StudyOverviewCharts } from './StudyOverviewCharts';

type CalendarMode = 'week' | 'month';

type DisplayCalendarItem =
  | {
      kind: 'CLASS';
      id: string;
      date: string;
      title: string;
      courseId: string | null;
      room: string | null;
      startTime: string;
      endTime: string | null;
      sortTime: string;
    }
  | {
      kind: 'TASK';
      id: string;
      taskId: string | null;
      date: string;
      title: string;
      status: string | null;
      courseName: string | null;
      hasScheduled: boolean;
      deadlineTime: string | null;
      sortTime: string;
    };

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const getMonday = (date: Dayjs): Dayjs => {
  const day = date.day();
  const diff = day === 0 ? -6 : 1 - day;
  return date.add(diff, 'day').startOf('day');
};

const getIsoDayOfWeek = (isoDate: string): number => {
  const day = dayjs(isoDate).day();
  return day === 0 ? 7 : day;
};

export const TodayView: React.FC = () => {
  const { user } = useAuthStore();
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchorDate, setAnchorDate] = useState<Dayjs>(() => dayjs().startOf('day'));
  const [selectedDate, setSelectedDate] = useState<string>(() => dayjs().format('YYYY-MM-DD'));

  const [calendarData, setCalendarData] = useState<CalendarEventsData | null>(null);
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [curriculumProgress, setCurriculumProgress] = useState<CurriculumProgressData | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showClasses, setShowClasses] = useState(true);
  const [showTasks, setShowTasks] = useState(true);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [reminderTaskId, setReminderTaskId] = useState<string | null>(null);

  const range = useMemo(() => {
    if (mode === 'week') {
      const start = getMonday(anchorDate);
      const end = start.add(6, 'day');
      return {
        startDate: start.format('YYYY-MM-DD'),
        endDate: end.format('YYYY-MM-DD'),
        days: Array.from({ length: 7 }, (_, i) => start.add(i, 'day')),
      };
    }

    const monthStart = anchorDate.startOf('month');
    const monthEnd = anchorDate.endOf('month');
    const gridStart = getMonday(monthStart);
    const endDay = monthEnd.day();
    const gridEnd = endDay === 0 ? monthEnd : monthEnd.add(7 - endDay, 'day');
    const totalDays = gridEnd.diff(gridStart, 'day') + 1;

    return {
      startDate: gridStart.format('YYYY-MM-DD'),
      endDate: gridEnd.format('YYYY-MM-DD'),
      days: Array.from({ length: totalDays }, (_, i) => gridStart.add(i, 'day')),
    };
  }, [mode, anchorDate]);

  const loadTodayData = useCallback(async () => {
    setError('');
    const [eventsRes, coursesRes, tasksRes, semestersRes, progressRes] = await Promise.allSettled([
      taskApi.getCalendarEvents({
        startDate: range.startDate,
        endDate: range.endDate,
      }),
      academicApi.getCourses(),
      taskApi.getTasks(),
      academicApi.getSemesters(),
      academicApi.getCurriculumProgress(),
    ]);

    if (eventsRes.status === 'fulfilled') {
      setCalendarData(eventsRes.value.data ?? null);
    } else {
      setError(getApiErrorMessage(eventsRes.reason, 'Không tải được lịch tổng quan.'));
    }

    if (coursesRes.status === 'fulfilled') {
      setCourses(coursesRes.value.data ?? []);
    }

    if (tasksRes.status === 'fulfilled') {
      setTasks(tasksRes.value.data ?? []);
    }

    if (semestersRes.status === 'fulfilled') {
      setSemesters(semestersRes.value.data ?? []);
    }

    if (progressRes.status === 'fulfilled') {
      setCurriculumProgress(progressRes.value.data ?? null);
    }
  }, [range.startDate, range.endDate]);

  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const reminderTask = reminderTaskId ? tasksById.get(reminderTaskId) ?? null : null;

  useEffect(() => {
    setLoading(true);
    void loadTodayData().finally(() => setLoading(false));
  }, [loadTodayData]);

  // Gom lịch trên trường và gộp nhiệm vụ trùng (date, taskId) thành 1 mục duy nhất mỗi ngày
  const { allItemsByDate, classCount, taskCount } = useMemo(() => {
    const classItemsByDate = new Map<string, Extract<DisplayCalendarItem, { kind: 'CLASS' }>[]>();
    const taskMapByDate = new Map<
      string,
      Map<string, Extract<DisplayCalendarItem, { kind: 'TASK' }>>
    >();
    let classesTotal = 0;
    let tasksTotal = 0;

    for (const ev of calendarData?.events || []) {
      if (ev.type === 'CLASS_SCHEDULE') {
        const list = classItemsByDate.get(ev.date) || [];
        list.push({
          kind: 'CLASS',
          id: ev.id,
          date: ev.date,
          title: ev.title,
          courseId: ev.courseId ?? null,
          room: ev.room ?? null,
          startTime: dayjs(ev.startDateTime).format('HH:mm'),
          endTime: ev.endDateTime ? dayjs(ev.endDateTime).format('HH:mm') : null,
          sortTime: ev.startDateTime,
        });
        classItemsByDate.set(ev.date, list);
        classesTotal += 1;
        continue;
      }

      const taskKey = ev.taskId || ev.id;
      let dateTasks = taskMapByDate.get(ev.date);
      if (!dateTasks) {
        dateTasks = new Map();
        taskMapByDate.set(ev.date, dateTasks);
      }

      const existing = dateTasks.get(taskKey);
      const isDeadline = ev.type === 'TASK_DEADLINE';
      const timeStr = dayjs(ev.startDateTime).format('HH:mm');

      if (existing) {
        if (isDeadline) {
          existing.deadlineTime = timeStr;
          existing.sortTime = ev.startDateTime;
        } else {
          existing.hasScheduled = true;
        }
        if (!existing.courseName && ev.courseName) {
          existing.courseName = ev.courseName;
        }
        if (!existing.status && ev.status) {
          existing.status = ev.status;
        }
      } else {
        tasksTotal += 1;
        dateTasks.set(taskKey, {
          kind: 'TASK',
          id: `task-${ev.date}-${taskKey}`,
          taskId: ev.taskId ?? null,
          date: ev.date,
          title: ev.title,
          status: ev.status ?? null,
          courseName: ev.courseName ?? null,
          hasScheduled: !isDeadline,
          deadlineTime: isDeadline ? timeStr : null,
          sortTime: ev.startDateTime,
        });
      }
    }

    const merged = new Map<string, DisplayCalendarItem[]>();
    const allDates = new Set<string>([
      ...classItemsByDate.keys(),
      ...taskMapByDate.keys(),
    ]);

    for (const date of allDates) {
      const classes = (classItemsByDate.get(date) || []).slice().sort((a, b) =>
        a.sortTime.localeCompare(b.sortTime)
      );
      const tasks = Array.from(taskMapByDate.get(date)?.values() || []).sort((a, b) => {
        if (a.hasScheduled !== b.hasScheduled) return a.hasScheduled ? -1 : 1;
        const timeCmp = a.sortTime.localeCompare(b.sortTime);
        return timeCmp !== 0 ? timeCmp : a.title.localeCompare(b.title, 'vi');
      });
      merged.set(date, [...classes, ...tasks]);
    }

    return {
      allItemsByDate: merged,
      classCount: classesTotal,
      taskCount: tasksTotal,
    };
  }, [calendarData]);

  const eventsByDate = useMemo(() => {
    const filtered = new Map<string, DisplayCalendarItem[]>();
    for (const [date, items] of allItemsByDate.entries()) {
      const visible = items.filter((item) =>
        item.kind === 'CLASS' ? showClasses : showTasks
      );
      if (visible.length > 0) {
        filtered.set(date, visible);
      }
    }
    return filtered;
  }, [allItemsByDate, showClasses, showTasks]);

  const goPrev = () => {
    setAnchorDate((d) => (mode === 'week' ? d.subtract(7, 'day') : d.subtract(1, 'month')));
  };

  const goNext = () => {
    setAnchorDate((d) => (mode === 'week' ? d.add(7, 'day') : d.add(1, 'month')));
  };

  const goToday = () => {
    const today = dayjs().startOf('day');
    setAnchorDate(today);
    setSelectedDate(today.format('YYYY-MM-DD'));
  };

  const handleToggleTaskDone = async (
    item: Extract<DisplayCalendarItem, { kind: 'TASK' }>
  ) => {
    if (!item.taskId) return;
    const nextStatus = item.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await taskApi.updateTaskStatus(item.taskId, nextStatus);
      toast.success(
        nextStatus === 'DONE' ? 'Đã đánh dấu hoàn thành.' : 'Đã chuyển lại sang Cần làm.'
      );
      await loadTodayData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không cập nhật được trạng thái nhiệm vụ.'));
    }
  };

  const handleOpenReminderModal = async (taskId: string) => {
    if (tasksById.has(taskId)) {
      setReminderTaskId(taskId);
      return;
    }

    try {
      const response = await taskApi.getTask(taskId);
      const fetched = response.data;
      if (fetched) {
        setTasks((prev) => {
          const exists = prev.some((t) => t.id === fetched.id);
          return exists ? prev.map((t) => (t.id === fetched.id ? fetched : t)) : [...prev, fetched];
        });
        setReminderTaskId(fetched.id);
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không tải được thông tin nhắc nhở của nhiệm vụ.'));
    }
  };

  const renderEventCard = (item: DisplayCalendarItem, compact = false) => {
    if (item.kind === 'CLASS') {
      return (
        <div
          key={item.id}
          className="rounded-xl border border-sky-200 bg-sky-50/80 p-2.5 text-xs text-sky-950 transition"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold opacity-80 tabular-nums">
              <Clock className="h-2.5 w-2.5 shrink-0" />
              {item.endTime ? `${item.startTime}–${item.endTime}` : item.startTime}
            </span>
          </div>

          {item.courseId ? (
            <Link
              to={`/subjects/${item.courseId}`}
              onClick={(e) => e.stopPropagation()}
              className={`mt-1 block font-semibold leading-4 text-slate-900 hover:text-sky-800 hover:underline ${
                compact ? 'line-clamp-2 text-[11px]' : 'text-xs'
              }`}
            >
              {item.title}
            </Link>
          ) : (
            <p
              className={`mt-1 font-semibold leading-4 ${
                compact ? 'line-clamp-2 text-[11px]' : 'text-xs'
              }`}
            >
              {item.title}
            </p>
          )}

          {item.room && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] opacity-80">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" /> {item.room}
              </span>
            </div>
          )}
        </div>
      );
    }

    const isDone = item.status === 'DONE';
    const hasDeadlineOnly = !item.hasScheduled && item.deadlineTime !== null;
    const fullTask = item.taskId ? tasksById.get(item.taskId) : undefined;
    const enabledRemindersCount = fullTask
      ? fullTask.reminders.filter((r) => r.isEnabled).length
      : 0;

    const styleClass = isDone
      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 opacity-75'
      : hasDeadlineOnly
        ? 'border-rose-200 bg-rose-50/80 text-rose-950'
        : 'border-indigo-200 bg-indigo-50/80 text-indigo-950';

    return (
      <div
        key={item.id}
        className={`rounded-xl border p-2.5 text-xs transition ${styleClass}`}
      >
        <div className="flex items-start justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold opacity-85 tabular-nums">
            {item.hasScheduled ? (
              <>
                <ClipboardList className="h-2.5 w-2.5 shrink-0" />
                <span>Nhiệm vụ</span>
              </>
            ) : (
              <>
                <Clock className="h-2.5 w-2.5 shrink-0" />
                <span className="font-mono">Hạn {item.deadlineTime}</span>
              </>
            )}
          </span>

          {item.taskId && (
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (item.taskId) {
                    void handleOpenReminderModal(item.taskId);
                  }
                }}
                title={
                  enabledRemindersCount > 0
                    ? `Cài đặt nhắc nhở (${enabledRemindersCount})`
                    : 'Tạo nhanh nhắc nhở'
                }
                aria-label="Tạo nhanh nhắc nhở"
                className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] transition ${
                  enabledRemindersCount > 0
                    ? 'bg-sky-100/80 text-sky-800 hover:bg-sky-200/80'
                    : 'text-slate-400 hover:bg-white/70 hover:text-sky-700'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                {enabledRemindersCount > 0 && (
                  <span className="font-bold tabular-nums">{enabledRemindersCount}</span>
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleTaskDone(item);
                }}
                title={isDone ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}
                className={`rounded p-0.5 transition ${
                  isDone ? 'text-emerald-700' : 'text-slate-400 hover:text-emerald-700'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <p
          className={`mt-1 font-semibold leading-4 ${
            compact ? 'line-clamp-2 text-[11px]' : 'text-xs'
          } ${isDone ? 'line-through' : ''}`}
        >
          {item.title}
        </p>

        {((item.hasScheduled && item.deadlineTime) || item.courseName) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] opacity-85">
            {item.hasScheduled && item.deadlineTime && (
              <span
                className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                  isDone ? '' : 'text-rose-700'
                }`}
              >
                <Clock className="h-3 w-3 shrink-0" /> Hạn {item.deadlineTime}
              </span>
            )}
            {item.courseName && (
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3 w-3 shrink-0" /> {item.courseName}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const firstName = user?.fullName?.trim().split(/\s+/).pop() || 'bạn';
  const todayStr = dayjs().format('YYYY-MM-DD');
  const selectedDayOccurrences = eventsByDate.get(selectedDate) || [];
  const selectedDayOfWeek = getIsoDayOfWeek(selectedDate);
  const selectedWeekdayLabel =
    WEEKDAY_OPTIONS.find((opt) => opt.value === selectedDayOfWeek)?.label || 'Thứ 2';

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-10">
      {isTaskModalOpen && (
        <TaskFormModal
          courses={courses}
          defaultScheduledDate={selectedDate}
          onClose={() => setIsTaskModalOpen(false)}
          onSaved={loadTodayData}
        />
      )}

      {reminderTask && (
        <TaskRemindersModal
          task={reminderTask}
          onClose={() => setReminderTaskId(null)}
          onChanged={loadTodayData}
        />
      )}

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Chào {firstName}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E6F6] bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <CalendarDays className="h-3.5 w-3.5 text-sky-700" />
            Lịch trên trường
          </Link>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsTaskModalOpen(true)}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Thêm nhiệm vụ
          </Button>
        </div>
      </header>

      {/* Navigation & Legend Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EDF7] bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setMode('week')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                mode === 'week'
                  ? 'bg-white text-sky-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tuần
            </button>
            <button
              type="button"
              onClick={() => setMode('month')}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                mode === 'month'
                  ? 'bg-white text-sky-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tháng
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Khoảng trước"
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Khoảng tiếp"
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <span className="ml-1 text-xs font-bold text-slate-800 tabular-nums">
            {mode === 'week'
              ? `${dayjs(range.startDate).format('DD/MM')} – ${dayjs(range.endDate).format(
                  'DD/MM/YYYY'
                )}`
              : `Tháng ${anchorDate.month() + 1}, ${anchorDate.year()}`}
          </span>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowClasses((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
              showClasses
                ? 'border-sky-300 bg-sky-50 text-sky-900'
                : 'border-slate-200 bg-white text-slate-400'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-sky-600" />
            Lịch trên trường ({classCount})
          </button>
          <button
            type="button"
            onClick={() => setShowTasks((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
              showTasks
                ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                : 'border-slate-200 bg-white text-slate-400'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-indigo-600" />
            Nhiệm vụ ({taskCount})
          </button>
        </div>
      </section>

      {calendarData?.warnings && calendarData.warnings.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{calendarData.warnings.join(' ')}</span>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#E2EDF7] bg-white p-10 text-center text-xs text-slate-500">
          Đang tải lịch tổng quan…
        </div>
      ) : mode === 'week' ? (
        /* WEEK VIEW */
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {range.days.map((dayObj, idx) => {
            const iso = dayObj.format('YYYY-MM-DD');
            const isToday = iso === todayStr;
            const isSelected = iso === selectedDate;
            const dayEvents = eventsByDate.get(iso) || [];
            const dayLabel = WEEKDAY_OPTIONS[idx]?.label || WEEKDAY_SHORT[idx];

            return (
              <section
                key={iso}
                onClick={() => setSelectedDate(iso)}
                className={`flex min-h-[210px] cursor-pointer flex-col rounded-2xl border p-3 transition ${
                  isSelected
                    ? 'border-sky-500 bg-sky-50/30 ring-2 ring-sky-200/80'
                    : isToday
                      ? 'border-sky-400 bg-white ring-1 ring-sky-300'
                      : 'border-[#E2EDF7] bg-white hover:border-sky-200'
                }`}
              >
                <header className="mb-2.5 border-b border-slate-100 pb-2">
                  <p
                    className={`text-xs font-bold ${
                      isSelected
                        ? 'text-sky-900'
                        : isToday
                          ? 'text-sky-800'
                          : 'text-slate-600'
                    }`}
                  >
                    {dayLabel}
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-bold tabular-nums ${
                      isSelected || isToday ? 'text-sky-900' : 'text-slate-900'
                    }`}
                  >
                    {dayObj.format('DD/MM')}
                  </p>
                </header>

                <div className="flex-1 space-y-2">
                  {dayEvents.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-slate-300">Trống</p>
                  ) : (
                    dayEvents.map((item) => renderEventCard(item, true))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* MONTH VIEW */
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xs">
            <div className="grid grid-cols-7 border-b border-[#E2EDF7] bg-slate-50/70">
              {WEEKDAY_SHORT.map((label) => (
                <div
                  key={label}
                  className="py-2 text-center text-[11px] font-bold text-slate-500"
                >
                  {label}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {range.days.map((dayObj) => {
                const iso = dayObj.format('YYYY-MM-DD');
                const inCurrentMonth = dayObj.month() === anchorDate.month();
                const isToday = iso === todayStr;
                const isSelected = iso === selectedDate;
                const dayEvents = eventsByDate.get(iso) || [];

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate(iso)}
                    className={`flex min-h-[84px] flex-col p-1.5 text-left transition sm:min-h-[104px] sm:p-2 ${
                      isSelected
                        ? 'bg-sky-50/80 ring-1 ring-inset ring-sky-400'
                        : inCurrentMonth
                          ? 'bg-white hover:bg-slate-50/70'
                          : 'bg-slate-50/50 text-slate-400'
                    }`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        isToday
                          ? 'bg-sky-800 text-white'
                          : inCurrentMonth
                            ? 'text-slate-800'
                            : 'text-slate-400'
                      }`}
                    >
                      {dayObj.date()}
                    </span>

                    <div className="mt-1 w-full space-y-1">
                      {dayEvents.slice(0, 2).map((item) => (
                        <div
                          key={item.id}
                          className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            item.kind === 'CLASS'
                              ? 'bg-sky-100 text-sky-900'
                              : item.status === 'DONE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : !item.hasScheduled && item.deadlineTime
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-indigo-100 text-indigo-900'
                          }`}
                        >
                          {item.title}
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="px-1 text-[10px] font-semibold text-slate-500">
                          +{dayEvents.length - 2} khác
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Details */}
          <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-sky-700" />
                <h2 className="text-sm font-bold text-slate-900 tabular-nums">
                  Lịch {selectedWeekdayLabel}, ngày {dayjs(selectedDate).format('DD/MM/YYYY')}
                </h2>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsTaskModalOpen(true)}
                className="gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm nhiệm vụ
              </Button>
            </div>

            {selectedDayOccurrences.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                Không có lịch học hay nhiệm vụ nào trong ngày này.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {selectedDayOccurrences.map((item) => renderEventCard(item, false))}
              </div>
            )}
          </section>
        </div>
      )}

      {!loading && (
        <StudyOverviewCharts
          semesters={semesters}
          courses={courses}
          progress={curriculumProgress}
        />
      )}
    </div>
  );
};
