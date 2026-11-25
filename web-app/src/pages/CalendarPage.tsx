import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs, { Dayjs } from 'dayjs';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { academicApi } from '../api/academicApi';
import { taskApi } from '../api/taskApi';
import { Button } from '../components/common/Button';
import { AppLayout } from '../components/layout/AppLayout';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import type {
  AcademicCourse,
  CalendarEventItem,
  CalendarEventsData,
  CalendarEventType,
} from '../types';
import { getApiErrorMessage } from '../utils/errorHandler';

type CalendarMode = 'week' | 'month';

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const getMonday = (date: Dayjs): Dayjs => {
  const day = date.day(); // 0 = Sunday .. 6 = Saturday
  const diff = day === 0 ? -6 : 1 - day;
  return date.add(diff, 'day').startOf('day');
};

export const CalendarPage: React.FC = () => {
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchorDate, setAnchorDate] = useState<Dayjs>(() => dayjs().startOf('day'));
  const [selectedDate, setSelectedDate] = useState<string>(() => dayjs().format('YYYY-MM-DD'));

  const [calendarData, setCalendarData] = useState<CalendarEventsData | null>(null);
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showClasses, setShowClasses] = useState(true);
  const [showDeadlines, setShowDeadlines] = useState(true);
  const [showSelfStudy, setShowSelfStudy] = useState(true);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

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

  const loadCalendar = useCallback(async () => {
    setError('');
    const [eventsRes, coursesRes] = await Promise.allSettled([
      taskApi.getCalendarEvents({
        startDate: range.startDate,
        endDate: range.endDate,
      }),
      academicApi.getCourses(),
    ]);

    if (eventsRes.status === 'fulfilled') {
      setCalendarData(eventsRes.value.data ?? null);
    } else {
      setError(getApiErrorMessage(eventsRes.reason, 'Không tải được lịch biểu tổng hợp.'));
    }

    if (coursesRes.status === 'fulfilled') {
      setCourses(coursesRes.value.data ?? []);
    }
  }, [range.startDate, range.endDate]);

  useEffect(() => {
    setLoading(true);
    void loadCalendar().finally(() => setLoading(false));
  }, [loadCalendar]);

  const visibleTypes = useMemo(() => {
    const set = new Set<CalendarEventType>();
    if (showClasses) set.add('CLASS_SCHEDULE');
    if (showDeadlines) set.add('TASK_DEADLINE');
    if (showSelfStudy) set.add('SELF_STUDY');
    return set;
  }, [showClasses, showDeadlines, showSelfStudy]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of calendarData?.events || []) {
      if (!visibleTypes.has(ev.type)) continue;
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [calendarData, visibleTypes]);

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

  const handleToggleTaskDone = async (ev: CalendarEventItem) => {
    if (!ev.taskId) return;
    const nextStatus = ev.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await taskApi.updateTaskStatus(ev.taskId, nextStatus);
      toast.success(
        nextStatus === 'DONE' ? 'Đã đánh dấu hoàn thành.' : 'Đã chuyển lại sang Cần làm.'
      );
      await loadCalendar();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không cập nhật được trạng thái nhiệm vụ.'));
    }
  };

  const renderEventCard = (ev: CalendarEventItem, compact = false) => {
    const isClass = ev.type === 'CLASS_SCHEDULE';
    const isDeadline = ev.type === 'TASK_DEADLINE';
    const isDone = ev.status === 'DONE';

    const styleClass = isClass
      ? 'border-sky-200 bg-sky-50/80 text-sky-950'
      : isDeadline
        ? isDone
          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 opacity-75'
          : 'border-rose-200 bg-rose-50/80 text-rose-950'
        : isDone
          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 opacity-75'
          : 'border-indigo-200 bg-indigo-50/80 text-indigo-950';

    const startTimeText = dayjs(ev.startDateTime).format('HH:mm');
    const endTimeText = ev.endDateTime ? dayjs(ev.endDateTime).format('HH:mm') : null;

    return (
      <div
        key={ev.id}
        className={`rounded-xl border p-2 text-xs transition ${styleClass}`}
      >
        <div className="flex items-start justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold opacity-80 tabular-nums">
            <Clock className="h-2.5 w-2.5 shrink-0" />
            {endTimeText ? `${startTimeText}–${endTimeText}` : `Hạn ${startTimeText}`}
          </span>

          {ev.taskId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleToggleTaskDone(ev);
              }}
              title={isDone ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}
              className={`rounded p-0.5 transition ${
                isDone ? 'text-emerald-700' : 'text-slate-400 hover:text-emerald-700'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <p
          className={`mt-1 font-semibold leading-4 ${
            compact ? 'line-clamp-2 text-[11px]' : 'text-xs'
          } ${isDone ? 'line-through' : ''}`}
        >
          {ev.title}
        </p>

        {!compact && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] opacity-80">
            {isClass && ev.room && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {ev.room}
              </span>
            )}
            {!isClass && ev.courseName && (
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3 w-3" /> {ev.courseName}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const todayStr = dayjs().format('YYYY-MM-DD');
  const selectedDayEvents = eventsByDate.get(selectedDate) || [];

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        {isTaskModalOpen && (
          <TaskFormModal
            courses={courses}
            defaultDueDate={selectedDate}
            defaultScheduledDate={selectedDate}
            onClose={() => setIsTaskModalOpen(false)}
            onSaved={loadCalendar}
          />
        )}

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Lịch học & Deadline
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Tổng hợp thời khóa biểu trên trường, hạn nộp bài tập và lịch tự học cá nhân.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/ai-chat?tab=schedule"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-900 shadow-2xs transition hover:bg-indigo-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-700" />
              AI Tối ưu lịch tự học
            </Link>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsTaskModalOpen(true)}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Thêm lịch tự học / Deadline
            </Button>
          </div>
        </div>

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
              Lịch trên trường ({calendarData?.summary.classScheduleCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setShowDeadlines((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                showDeadlines
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Deadline ({calendarData?.summary.deadlineCount ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setShowSelfStudy((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                showSelfStudy
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                  : 'border-slate-200 bg-white text-slate-400'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-indigo-600" />
              Tự học ({calendarData?.summary.selfStudyCount ?? 0})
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
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {error}
          </p>
        )}

        {loading ? (
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-10 text-center text-xs text-slate-500">
            Đang tải lịch biểu…
          </div>
        ) : mode === 'week' ? (
          /* WEEK VIEW */
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {range.days.map((dayObj, idx) => {
              const iso = dayObj.format('YYYY-MM-DD');
              const isToday = iso === todayStr;
              const isSelected = iso === selectedDate;
              const dayEvents = eventsByDate.get(iso) || [];

              return (
                <section
                  key={iso}
                  onClick={() => setSelectedDate(iso)}
                  className={`flex min-h-[210px] cursor-pointer flex-col rounded-2xl border p-3 transition ${
                    isToday
                      ? 'border-sky-400 bg-white ring-1 ring-sky-300'
                      : isSelected
                        ? 'border-sky-300 bg-white'
                        : 'border-[#E2EDF7] bg-white hover:border-sky-200'
                  }`}
                >
                  <header className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">
                        {WEEKDAY_SHORT[idx]}
                      </p>
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          isToday ? 'text-sky-800' : 'text-slate-900'
                        }`}
                      >
                        {dayObj.format('DD/MM')}
                      </p>
                    </div>
                    {isToday && (
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                        Hôm nay
                      </span>
                    )}
                  </header>

                  <div className="flex-1 space-y-2">
                    {dayEvents.length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-slate-300">Trống</p>
                    ) : (
                      dayEvents.map((ev) => renderEventCard(ev, true))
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
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`truncate rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              ev.type === 'CLASS_SCHEDULE'
                                ? 'bg-sky-100 text-sky-900'
                                : ev.type === 'TASK_DEADLINE'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-indigo-100 text-indigo-900'
                            }`}
                          >
                            {ev.title}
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
                    Sự kiện ngày {dayjs(selectedDate).format('DD/MM/YYYY')}
                  </h2>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsTaskModalOpen(true)}
                  className="gap-1"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Thêm vào ngày này
                </Button>
              </div>

              {selectedDayEvents.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                  Không có lịch học, deadline hay buổi tự học nào trong ngày này.
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {selectedDayEvents.map((ev) => renderEventCard(ev, false))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
