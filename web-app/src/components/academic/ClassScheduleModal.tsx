import React, { useMemo, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { academicApi } from '../../api/academicApi';
import type {
  AcademicCourse,
  AcademicSchedule,
  CourseScheduleInput,
  ScheduleSessionType,
} from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import {
  IUH_PERIOD_SLOTS,
  normalizeSessionType,
  resolvePeriodTimeRange,
  scheduleToInput,
  WEEKDAY_OPTIONS,
} from '../../utils/scheduleHelpers';
import { Button } from '../common/Button';

interface ClassScheduleModalProps {
  courses: AcademicCourse[];
  editingTarget?: { course: AcademicCourse; slot: AcademicSchedule } | null;
  defaultSemesterId?: string;
  defaultDayOfWeek?: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const ClassScheduleModal: React.FC<ClassScheduleModalProps> = ({
  courses,
  editingTarget = null,
  defaultSemesterId = '',
  defaultDayOfWeek = 1,
  onClose,
  onSaved,
}) => {
  const isEditing = Boolean(editingTarget);

  const selectableCourses = useMemo(
    () =>
      courses
        .filter((c) => c.status !== 'WITHDRAWN')
        .slice()
        .sort(
          (a, b) =>
            (b.semester?.termOrder ?? 0) - (a.semester?.termOrder ?? 0) ||
            a.name.localeCompare(b.name, 'vi')
        ),
    [courses]
  );

  const initialCourseId = useMemo(() => {
    if (editingTarget) return editingTarget.course.id;
    if (defaultSemesterId) {
      const matched = selectableCourses.find(
        (c) => (c.semesterId || c.semester?.id) === defaultSemesterId
      );
      if (matched) return matched.id;
    }
    return selectableCourses[0]?.id || '';
  }, [editingTarget, defaultSemesterId, selectableCourses]);

  const [courseId, setCourseId] = useState(initialCourseId);
  const [sessionType, setSessionType] = useState<ScheduleSessionType>(() =>
    editingTarget ? normalizeSessionType(editingTarget.slot.sessionType) : 'THEORY'
  );
  const [dayOfWeek, setDayOfWeek] = useState<number>(() =>
    editingTarget ? editingTarget.slot.dayOfWeek : defaultDayOfWeek
  );
  const [startPeriod, setStartPeriod] = useState<string>(() =>
    editingTarget?.slot.startPeriod != null ? String(editingTarget.slot.startPeriod) : ''
  );
  const [endPeriod, setEndPeriod] = useState<string>(() =>
    editingTarget?.slot.endPeriod != null ? String(editingTarget.slot.endPeriod) : ''
  );
  const [startTime, setStartTime] = useState<string>(() =>
    editingTarget ? editingTarget.slot.startTime.slice(0, 5) : '07:00'
  );
  const [endTime, setEndTime] = useState<string>(() =>
    editingTarget ? editingTarget.slot.endTime.slice(0, 5) : '09:30'
  );
  const [room, setRoom] = useState<string>(() =>
    editingTarget ? editingTarget.slot.room || '' : ''
  );
  const [instructor, setInstructor] = useState<string>(() =>
    editingTarget ? editingTarget.slot.instructor || '' : ''
  );
  const [weekInterval, setWeekInterval] = useState<string>(() =>
    String(editingTarget?.slot.weekInterval ?? 1)
  );
  const [startDate, setStartDate] = useState<string>(() =>
    editingTarget?.slot.startDate ? editingTarget.slot.startDate.slice(0, 10) : ''
  );
  const [endDate, setEndDate] = useState<string>(() =>
    editingTarget?.slot.endDate ? editingTarget.slot.endDate.slice(0, 10) : ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handlePeriodChange = (nextStart: string, nextEnd: string) => {
    setStartPeriod(nextStart);
    setEndPeriod(nextEnd);
    if (nextStart && nextEnd) {
      const resolved = resolvePeriodTimeRange(Number(nextStart), Number(nextEnd));
      if (resolved) {
        setStartTime(resolved.startTime);
        setEndTime(resolved.endTime);
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    const targetCourse = selectableCourses.find((c) => c.id === courseId);
    if (!targetCourse) {
      setError('Vui lòng chọn môn học.');
      return;
    }

    const parsedStartPeriod = startPeriod ? Number(startPeriod) : null;
    const parsedEndPeriod = endPeriod ? Number(endPeriod) : null;

    if (
      parsedStartPeriod != null &&
      parsedEndPeriod != null &&
      parsedStartPeriod > parsedEndPeriod
    ) {
      setError('Tiết bắt đầu không được lớn hơn tiết kết thúc.');
      return;
    }

    const cleanStartTime = startTime.trim().slice(0, 5);
    const cleanEndTime = endTime.trim().slice(0, 5);

    if (!cleanStartTime || !cleanEndTime) {
      setError('Vui lòng nhập đầy đủ giờ bắt đầu và giờ kết thúc.');
      return;
    }

    if (cleanStartTime >= cleanEndTime) {
      setError('Giờ bắt đầu phải nhỏ hơn giờ kết thúc.');
      return;
    }

    if (startDate && endDate && startDate > endDate) {
      setError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }

    const newSlotInput: CourseScheduleInput = {
      sessionType,
      dayOfWeek,
      startTime: cleanStartTime,
      endTime: cleanEndTime,
      startPeriod: parsedStartPeriod,
      endPeriod: parsedEndPeriod,
      room: room.trim() || null,
      instructor: instructor.trim() || null,
      startDate: startDate || null,
      endDate: endDate || null,
      weekInterval: Math.min(4, Math.max(1, Number(weekInterval || 1))),
      excludedDates: editingTarget?.slot.excludedDates || [],
    };

    const existingInputs = (targetCourse.schedules || []).map(scheduleToInput);
    const nextSchedules: CourseScheduleInput[] = editingTarget
      ? (targetCourse.schedules || []).map((slot) =>
          slot.id === editingTarget.slot.id ? newSlotInput : scheduleToInput(slot)
        )
      : [...existingInputs, newSlotInput];

    setSubmitting(true);
    try {
      const res = await academicApi.updateCourse(targetCourse.id, { schedules: nextSchedules });
      toast.success(
        isEditing ? 'Đã cập nhật buổi học trên trường.' : 'Đã thêm buổi học vào thời khóa biểu.'
      );

      const warnings = res.data?.scheduleWarnings || [];
      if (warnings.length > 0) {
        toast(warnings.map((w) => w.message).join(' '), { icon: '⚠️', duration: 5000 });
      }

      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không lưu được lịch học trên trường.'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedDayLabel =
    WEEKDAY_OPTIONS.find((opt) => opt.value === dayOfWeek)?.label || 'Thứ 2';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-schedule-modal-title"
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-[#E2EDF7] px-6 py-4">
          <div className="flex items-start gap-2.5">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
            <div>
              <h2 id="class-schedule-modal-title" className="text-base font-bold text-slate-900">
                {isEditing ? 'Chỉnh sửa buổi học trên trường' : 'Thêm buổi học trên trường'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isEditing ? 'Đang chỉnh sửa buổi học vào ' : 'Đang xếp lịch cho '}
                <strong className="font-semibold text-sky-800">{selectedDayLabel}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {selectableCourses.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Bạn chưa có môn học nào trong học kỳ
              </p>
              <p className="text-xs text-slate-500">
                Hãy tạo học kỳ và thêm môn học ở trang Chương trình học trước khi xếp thời khóa biểu.
              </p>
              <Link
                to="/curriculum"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900"
              >
                Đi tới Chương trình học
              </Link>
            </div>
          ) : (
            <form id="class-schedule-form" onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
                >
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Môn học <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  disabled={isEditing}
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 disabled:bg-slate-50 disabled:text-slate-600 focus:border-sky-500 focus:outline-none"
                >
                  {selectableCourses.map((course) => (
                    <option key={course.id} value={course.id}>
                      [Kỳ {course.semester?.termOrder ?? '?'}] {course.name}
                      {course.subjectCode ? ` (${course.subjectCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-600">
                    Thứ trong tuần <span className="text-rose-500">*</span>
                  </label>
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900 ring-1 ring-sky-200/80">
                    Đang chọn: {selectedDayLabel}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_OPTIONS.map((opt) => {
                    const active = dayOfWeek === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDayOfWeek(opt.value)}
                        className={`rounded-xl border py-2 text-center text-xs font-semibold transition ${
                          active
                            ? 'border-sky-800 bg-sky-800 text-white shadow-2xs ring-2 ring-sky-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/50'
                        }`}
                      >
                        <span className="sm:hidden">{opt.shortLabel}</span>
                        <span className="hidden sm:inline">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Loại buổi học
                  </label>
                  <select
                    value={sessionType}
                    onChange={(e) => setSessionType(e.target.value as ScheduleSessionType)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="THEORY">Lý thuyết</option>
                    <option value="PRACTICE">Thực hành</option>
                    <option value="OTHER">Khác</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tiết bắt đầu (tùy chọn)
                  </label>
                  <select
                    value={startPeriod}
                    onChange={(e) => handlePeriodChange(e.target.value, endPeriod)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">Chọn tiết...</option>
                    {IUH_PERIOD_SLOTS.map((p) => (
                      <option key={p.period} value={String(p.period)}>
                        Tiết {p.period} ({p.startTime})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tiết kết thúc (tùy chọn)
                  </label>
                  <select
                    value={endPeriod}
                    onChange={(e) => handlePeriodChange(startPeriod, e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">Chọn tiết...</option>
                    {IUH_PERIOD_SLOTS.map((p) => (
                      <option key={p.period} value={String(p.period)}>
                        Tiết {p.period} ({p.endTime})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giờ bắt đầu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giờ kết thúc <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Phòng học</label>
                  <input
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="VD: A4.02"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Giảng viên (tùy chọn)
                  </label>
                  <input
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    placeholder="Tên giảng viên"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Chu kỳ lặp (tuần/lần)
                  </label>
                  <select
                    value={weekInterval}
                    onChange={(e) => setWeekInterval(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="1">Hàng tuần (1 tuần/lần)</option>
                    <option value="2">Cách tuần (2 tuần/lần)</option>
                    <option value="3">3 tuần/lần</option>
                    <option value="4">4 tuần/lần</option>
                  </select>
                </div>

                <div className="hidden sm:block" />

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Từ ngày (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Đến ngày (tùy chọn)
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Nếu để trống Từ ngày / Đến ngày, hệ thống tự dùng mốc thời gian của học kỳ tương ứng.
              </p>
            </form>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E2EDF7] bg-slate-50/70 px-6 py-3.5">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Hủy
          </Button>
          {selectableCourses.length > 0 && (
            <Button type="submit" form="class-schedule-form" size="sm" isLoading={submitting}>
              {isEditing ? 'Lưu thay đổi' : 'Thêm buổi học'}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
};
