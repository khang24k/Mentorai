import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs, { Dayjs } from 'dayjs';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { academicApi } from '../api/academicApi';
import { ClassScheduleModal } from '../components/academic/ClassScheduleModal';
import { Button } from '../components/common/Button';
import { AppLayout } from '../components/layout/AppLayout';
import type { AcademicCourse, AcademicSchedule, AcademicSemester } from '../types';
import { getApiErrorMessage } from '../utils/errorHandler';
import {
  ClassOccurrence,
  expandClassOccurrences,
  scheduleToInput,
  SESSION_TYPE_META,
  WEEKDAY_OPTIONS,
} from '../utils/scheduleHelpers';

type CalendarMode = 'week' | 'month';

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const getMonday = (date: Dayjs): Dayjs => {
  const day = date.day(); // 0 = Sunday .. 6 = Saturday
  const diff = day === 0 ? -6 : 1 - day;
  return date.add(diff, 'day').startOf('day');
};

const getIsoDayOfWeek = (isoDate: string): number => {
  const day = dayjs(isoDate).day();
  return day === 0 ? 7 : day;
};

export const CalendarPage: React.FC = () => {
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchorDate, setAnchorDate] = useState<Dayjs>(() => dayjs().startOf('day'));
  const [selectedDate, setSelectedDate] = useState<string>(() => dayjs().format('YYYY-MM-DD'));

  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalState, setModalState] = useState<{
    open: boolean;
    editingTarget?: { course: AcademicCourse; slot: AcademicSchedule } | null;
    defaultDayOfWeek?: number;
  }>({ open: false });

  const [deleteTarget, setDeleteTarget] = useState<{
    course: AcademicCourse;
    slot: AcademicSchedule;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const loadData = useCallback(async () => {
    setError('');
    const [coursesRes, semestersRes] = await Promise.allSettled([
      academicApi.getCourses(),
      academicApi.getSemesters(),
    ]);

    const errors: string[] = [];

    if (coursesRes.status === 'fulfilled') {
      setCourses(coursesRes.value.data ?? []);
    } else {
      errors.push(getApiErrorMessage(coursesRes.reason, 'Không tải được danh sách môn học.'));
    }

    if (semestersRes.status === 'fulfilled') {
      setSemesters(semestersRes.value.data ?? []);
    } else {
      errors.push(getApiErrorMessage(semestersRes.reason, 'Không tải được danh sách học kỳ.'));
    }

    if (errors.length > 0) {
      setError(errors.join(' '));
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadData().finally(() => setLoading(false));
  }, [loadData]);

  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => a.termOrder - b.termOrder),
    [semesters]
  );

  const semesterMap = useMemo(() => {
    const map = new Map<string, AcademicSemester>();
    for (const sem of semesters) {
      map.set(sem.id, sem);
    }
    return map;
  }, [semesters]);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status !== 'WITHDRAWN'),
    [courses]
  );

  const filteredCourses = useMemo(() => {
    if (!selectedSemesterId) return activeCourses;
    return activeCourses.filter(
      (c) => (c.semesterId || c.semester?.id) === selectedSemesterId
    );
  }, [activeCourses, selectedSemesterId]);

  const allSlots = useMemo(() => {
    const list: Array<{ course: AcademicCourse; slot: AcademicSchedule }> = [];
    for (const course of filteredCourses) {
      for (const slot of course.schedules || []) {
        list.push({ course, slot });
      }
    }
    list.sort((a, b) => {
      if (a.slot.dayOfWeek !== b.slot.dayOfWeek) {
        return a.slot.dayOfWeek - b.slot.dayOfWeek;
      }
      const timeCmp = a.slot.startTime.localeCompare(b.slot.startTime);
      if (timeCmp !== 0) return timeCmp;
      return a.course.name.localeCompare(b.course.name, 'vi');
    });
    return list;
  }, [filteredCourses]);

  const occurrencesByDate = useMemo(() => {
    const expanded = expandClassOccurrences(
      filteredCourses,
      semesterMap,
      range.startDate,
      range.endDate
    );
    const map = new Map<string, ClassOccurrence[]>();
    for (const item of expanded) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [filteredCourses, semesterMap, range.startDate, range.endDate]);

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

  const openAddModal = (defaultDayOfWeek = 1) => {
    setModalState({
      open: true,
      editingTarget: null,
      defaultDayOfWeek,
    });
  };

  const openEditModal = (course: AcademicCourse, slot: AcademicSchedule) => {
    setModalState({
      open: true,
      editingTarget: { course, slot },
    });
  };

  const handleConfirmDeleteSlot = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const remaining = (deleteTarget.course.schedules || [])
        .filter((s) => s.id !== deleteTarget.slot.id)
        .map(scheduleToInput);

      await academicApi.updateCourse(deleteTarget.course.id, { schedules: remaining });
      toast.success(`Đã xóa buổi học của môn "${deleteTarget.course.name}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không xóa được buổi học khỏi thời khóa biểu.'));
    } finally {
      setDeleting(false);
    }
  };

  const renderOccurrenceCard = (item: ClassOccurrence, compact = false) => {
    const sessionMeta = SESSION_TYPE_META[item.sessionType];
    const startTimeText = item.slot.startTime.slice(0, 5);
    const endTimeText = item.slot.endTime.slice(0, 5);
    const periodText =
      item.slot.startPeriod != null && item.slot.endPeriod != null
        ? `Tiết ${item.slot.startPeriod}–${item.slot.endPeriod}`
        : null;

    return (
      <div
        key={item.occurrenceKey}
        className="rounded-xl border border-sky-200 bg-sky-50/75 p-2.5 text-xs text-sky-950 transition hover:border-sky-300"
      >
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-sky-900 tabular-nums">
              <Clock className="h-2.5 w-2.5 shrink-0" />
              {startTimeText}–{endTimeText}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${sessionMeta.badgeClassName}`}
            >
              {compact ? sessionMeta.shortLabel : sessionMeta.label}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openEditModal(item.course, item.slot);
              }}
              title="Chỉnh sửa buổi học"
              className="rounded p-1 text-slate-500 transition hover:bg-white hover:text-sky-900"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeleteTarget({ course: item.course, slot: item.slot });
              }}
              title="Xóa buổi học"
              className="rounded p-1 text-slate-400 transition hover:bg-white hover:text-rose-600"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        <Link
          to={`/subjects/${item.course.id}`}
          onClick={(e) => e.stopPropagation()}
          className={`mt-1 block font-semibold leading-4 text-slate-900 hover:text-sky-800 hover:underline ${
            compact ? 'line-clamp-2 text-[11px]' : 'text-xs'
          }`}
        >
          {item.course.name}
        </Link>

        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-600">
          {periodText && <span className="font-medium tabular-nums">{periodText}</span>}
          {item.room && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0" /> {item.room}
            </span>
          )}
          {!compact && item.instructor && (
            <span className="inline-flex items-center gap-1">
              <User className="h-3 w-3 shrink-0" /> {item.instructor}
            </span>
          )}
        </div>
      </div>
    );
  };

  const todayStr = dayjs().format('YYYY-MM-DD');
  const selectedDayOccurrences = occurrencesByDate.get(selectedDate) || [];
  const selectedDayOfWeek = getIsoDayOfWeek(selectedDate);
  const selectedWeekdayLabel =
    WEEKDAY_OPTIONS.find((opt) => opt.value === selectedDayOfWeek)?.label || 'Thứ 2';

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        {modalState.open && (
          <ClassScheduleModal
            courses={activeCourses}
            editingTarget={modalState.editingTarget}
            defaultSemesterId={selectedSemesterId}
            defaultDayOfWeek={modalState.defaultDayOfWeek}
            onClose={() => setModalState({ open: false })}
            onSaved={loadData}
          />
        )}

        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
            }}
          >
            <section className="w-full max-w-sm rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xl">
              <h3 className="text-base font-bold text-slate-900">Xóa buổi học này?</h3>
              <p className="mt-2 text-xs leading-5 text-slate-600">
                Buổi học{' '}
                <strong>
                  {deleteTarget.slot.dayLabel} ({deleteTarget.slot.startTime.slice(0, 5)}–
                  {deleteTarget.slot.endTime.slice(0, 5)})
                </strong>{' '}
                của môn <strong>{deleteTarget.course.name}</strong> sẽ bị xóa khỏi thời khóa biểu trên trường.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  isLoading={deleting}
                  onClick={() => void handleConfirmDeleteSlot()}
                >
                  Xóa buổi học
                </Button>
              </div>
            </section>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Lịch học trên trường
            </h1>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => openAddModal(selectedDayOfWeek)}
            className="gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Thêm buổi học
          </Button>
        </div>

        {/* Navigation & Filter Bar */}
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

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo học kỳ"
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">Tất cả học kỳ</option>
              {sortedSemesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  Kỳ {sem.termOrder} · {sem.name}
                </option>
              ))}
            </select>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-900 tabular-nums">
              <span className="h-2 w-2 rounded-full bg-sky-600" />
              {allSlots.length} buổi cố định
            </span>
          </div>
        </section>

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
            Đang tải lịch học trên trường…
          </div>
        ) : (
          <>
            {mode === 'week' ? (
              /* WEEK VIEW */
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
                {range.days.map((dayObj, idx) => {
                  const iso = dayObj.format('YYYY-MM-DD');
                  const isToday = iso === todayStr;
                  const isSelected = iso === selectedDate;
                  const dayItems = occurrencesByDate.get(iso) || [];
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
                        {dayItems.length === 0 ? (
                          <p className="py-6 text-center text-[11px] text-slate-300">Trống</p>
                        ) : (
                          dayItems.map((item) => renderOccurrenceCard(item, true))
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
                      const dayItems = occurrencesByDate.get(iso) || [];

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
                            {dayItems.slice(0, 2).map((item) => (
                              <div
                                key={item.occurrenceKey}
                                className="truncate rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900"
                              >
                                {item.slot.startTime.slice(0, 5)} {item.course.name}
                              </div>
                            ))}
                            {dayItems.length > 2 && (
                              <p className="px-1 text-[10px] font-semibold text-slate-500">
                                +{dayItems.length - 2} buổi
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
                        Lịch học {selectedWeekdayLabel}, ngày {dayjs(selectedDate).format('DD/MM/YYYY')}
                      </h2>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => openAddModal(selectedDayOfWeek)}
                      className="gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Thêm buổi học ({selectedWeekdayLabel})
                    </Button>
                  </div>

                  {selectedDayOccurrences.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
                      Không có buổi học trên trường nào trong ngày này.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {selectedDayOccurrences.map((item) => renderOccurrenceCard(item, false))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
};
