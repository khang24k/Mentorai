import React, { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { CalendarClock, Repeat, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { taskApi } from '../../api/taskApi';
import type { AcademicCourse, TaskItem, TaskPriority, TaskStatus } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';

interface TaskFormModalProps {
  task?: TaskItem | null;
  courses: AcademicCourse[];
  defaultStatus?: TaskStatus;
  defaultDueDate?: string; // YYYY-MM-DD
  defaultScheduledDate?: string; // YYYY-MM-DD
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

const toLocalDateTimeInput = (iso?: string | null): string => {
  if (!iso) return '';
  const parsed = dayjs(iso);
  return parsed.isValid() ? parsed.format('YYYY-MM-DDTHH:mm') : '';
};

const toLocalDateInput = (iso?: string | null): string => {
  if (!iso) return '';
  const parsed = dayjs(iso);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : '';
};

const fromLocalDateTimeInput = (value: string): string | null => {
  if (!value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

const toMiddayVietnamIso = (dateStr: string): string => `${dateStr}T12:00:00+07:00`;

const QUICK_REPEAT_WEEKS = [2, 4, 8, 12] as const;

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  task,
  courses,
  defaultStatus = 'TODO',
  defaultDueDate,
  defaultScheduledDate,
  onClose,
  onSaved,
}) => {
  const isEditing = Boolean(task);

  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [courseId, setCourseId] = useState(task?.courseId || '');
  const [status, setStatus] = useState<TaskStatus>(task?.status || defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>(task?.priority || 'MEDIUM');
  const [dueDate, setDueDate] = useState(() => {
    if (task?.dueDate) return toLocalDateTimeInput(task.dueDate);
    if (defaultDueDate) return `${defaultDueDate}T23:59`;
    return '';
  });
  const [scheduledDate, setScheduledDate] = useState(() => {
    if (task?.scheduledStart) return toLocalDateInput(task.scheduledStart);
    return defaultScheduledDate || '';
  });
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState('4');
  const [defaultReminderOffset, setDefaultReminderOffset] = useState<string>(
    isEditing ? 'NONE' : '120'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const parsedWeeksCount = Number(repeatWeeks);
  const isValidWeeks =
    Number.isInteger(parsedWeeksCount) && parsedWeeksCount >= 2 && parsedWeeksCount <= 20;

  const repeatPreviewDates = useMemo(() => {
    if (!repeatWeekly || !isValidWeeks) return [];
    const anchorDate =
      scheduledDate.trim() || (dueDate.trim() ? dayjs(dueDate).format('YYYY-MM-DD') : '');
    if (!anchorDate) return [];

    return Array.from({ length: parsedWeeksCount }, (_, idx) =>
      dayjs(anchorDate).add(idx * 7, 'day').format('DD/MM')
    );
  }, [repeatWeekly, isValidWeeks, parsedWeeksCount, scheduledDate, dueDate]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề nhiệm vụ.');
      return;
    }

    const cleanScheduledDate = scheduledDate.trim();
    const cleanDueDate = dueDate.trim();

    if (!isEditing && repeatWeekly) {
      if (!cleanScheduledDate && !cleanDueDate) {
        setError('Vui lòng chọn Ngày thực hiện hoặc Hạn chót để lặp hằng tuần.');
        return;
      }
      if (!isValidWeeks) {
        setError('Số tuần lặp phải là số nguyên từ 2 đến 20.');
        return;
      }
    }

    const selectedCourse = courses.find((c) => c.id === courseId);
    const resolvedCourseName = selectedCourse
      ? selectedCourse.name
      : courseId
        ? task?.courseName || null
        : null;

    setSubmitting(true);
    setError('');
    try {
      if (isEditing && task) {
        const dueIso = fromLocalDateTimeInput(cleanDueDate);
        const startIso = cleanScheduledDate ? toMiddayVietnamIso(cleanScheduledDate) : null;

        await taskApi.updateTask(task.id, {
          title: title.trim(),
          description: description.trim() || null,
          courseId: courseId || null,
          courseName: resolvedCourseName,
          status,
          priority,
          dueDate: dueIso,
          scheduledStart: startIso,
          scheduledEnd: null,
        });
        toast.success('Đã cập nhật nhiệm vụ.');
        await onSaved();
        onClose();
        return;
      }

      const totalCreates = repeatWeekly ? parsedWeeksCount : 1;
      let createdCount = 0;

      try {
        for (let i = 0; i < totalCreates; i += 1) {
          const offsetDays = i * 7;
          const weekScheduledStart = cleanScheduledDate
            ? toMiddayVietnamIso(
                dayjs(cleanScheduledDate).add(offsetDays, 'day').format('YYYY-MM-DD')
              )
            : null;
          const weekDueIso = cleanDueDate
            ? (() => {
                const baseDue = new Date(cleanDueDate);
                if (Number.isNaN(baseDue.getTime())) return null;
                return dayjs(baseDue).add(offsetDays, 'day').toDate().toISOString();
              })()
            : null;

          const reminders =
            weekDueIso && defaultReminderOffset !== 'NONE'
              ? [
                  {
                    offsetMinutes: Number(defaultReminderOffset),
                    channel: 'IN_APP' as const,
                  },
                ]
              : undefined;

          await taskApi.createTask({
            title: title.trim(),
            description: description.trim() || null,
            courseId: courseId || null,
            courseName: resolvedCourseName,
            status,
            priority,
            dueDate: weekDueIso,
            scheduledStart: weekScheduledStart,
            scheduledEnd: null,
            reminders,
          });
          createdCount += 1;
        }
      } catch (batchErr: unknown) {
        if (createdCount > 0) {
          await onSaved();
          setError(
            `Đã tạo ${createdCount}/${totalCreates} nhiệm vụ trước khi gặp lỗi: ${getApiErrorMessage(
              batchErr,
              'Không tạo tiếp được.'
            )}`
          );
          return;
        }
        throw batchErr;
      }

      toast.success(
        totalCreates > 1
          ? `Đã tạo ${totalCreates} nhiệm vụ lặp hằng tuần.`
          : 'Đã tạo nhiệm vụ mới.'
      );
      await onSaved();
      onClose();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không lưu được nhiệm vụ.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-title"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xl shadow-slate-950/15"
      >
        <div className="flex items-center justify-between border-b border-[#E2EDF7] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-800">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <h2 id="task-form-title" className="text-base font-bold text-slate-900">
                {isEditing ? 'Chỉnh sửa nhiệm vụ' : 'Tạo nhiệm vụ mới'}
              </h2>
              <p className="text-xs text-slate-500">
                Gắn môn học, ngày thực hiện (tùy chọn) và hạn chót (tùy chọn).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
            >
              {error}
            </p>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tiêu đề nhiệm vụ <span className="text-rose-500">*</span>
            </label>
            <input
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Hoàn thành bài tập lớn Cấu trúc dữ liệu"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả chi tiết</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú yêu cầu bài tập, tài liệu cần đọc..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Môn học</label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                <option value="">Không gắn môn học</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.subjectCode ? `${course.subjectCode} - ` : ''}
                    {course.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Ưu tiên</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                >
                  <option value="LOW">Thấp</option>
                  <option value="MEDIUM">Trung bình</option>
                  <option value="HIGH">Cao</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Trạng thái</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                >
                  <option value="TODO">Cần làm</option>
                  <option value="IN_PROGRESS">Đang làm</option>
                  <option value="DONE">Hoàn thành</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Ngày thực hiện (tùy chọn)
                </label>
                {scheduledDate && (
                  <button
                    type="button"
                    onClick={() => setScheduledDate('')}
                    className="text-[11px] font-semibold text-slate-500 transition hover:text-rose-600"
                  >
                    Xóa ngày
                  </button>
                )}
              </div>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Hạn chót (tùy chọn)
                </label>
                {dueDate && (
                  <button
                    type="button"
                    onClick={() => setDueDate('')}
                    className="text-[11px] font-semibold text-slate-500 transition hover:text-rose-600"
                  >
                    Xóa
                  </button>
                )}
              </div>
              <input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {!isEditing && dueDate && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nhắc nhở tự động trước hạn chót
              </label>
              <select
                value={defaultReminderOffset}
                onChange={(e) => setDefaultReminderOffset(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                <option value="NONE">Không tạo nhắc nhở</option>
                <option value="30">Trước 30 phút</option>
                <option value="120">Trước 2 giờ</option>
                <option value="1440">Trước 1 ngày</option>
              </select>
            </div>
          )}

          {!isEditing && (
            <div className="rounded-xl border border-[#E2EDF7] bg-slate-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  aria-pressed={repeatWeekly}
                  onClick={() => setRepeatWeekly((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    repeatWeekly
                      ? 'border-sky-800 bg-sky-800 text-white shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/50'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  Lặp hằng tuần
                </button>
                <span className="text-[11px] text-slate-500">
                  {repeatWeekly ? 'Đang bật lặp theo tuần' : 'Tạo 1 nhiệm vụ đơn lẻ'}
                </span>
              </div>

              {repeatWeekly && (
                <div className="mt-3 space-y-2.5 border-t border-slate-200/80 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="task-repeat-weeks"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Số tuần lặp (2–20 tuần)
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUICK_REPEAT_WEEKS.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setRepeatWeeks(String(w))}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                            repeatWeeks === String(w)
                              ? 'border-sky-500 bg-sky-50 text-sky-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {w} tuần
                        </button>
                      ))}
                      <input
                        id="task-repeat-weeks"
                        type="number"
                        min={2}
                        max={20}
                        value={repeatWeeks}
                        onChange={(e) => setRepeatWeeks(e.target.value)}
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {repeatPreviewDates.length > 0 ? (
                    <p className="text-[11px] leading-5 text-sky-900 tabular-nums">
                      Sẽ tạo <strong>{repeatPreviewDates.length}</strong> nhiệm vụ hàng tuần vào các ngày:{' '}
                      {repeatPreviewDates.join(', ')}
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-700">
                      Hãy chọn Ngày thực hiện hoặc Hạn chót để xem trước lịch lặp hằng tuần.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#E2EDF7] pt-4">
            <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" size="sm" isLoading={submitting}>
              {isEditing
                ? 'Lưu thay đổi'
                : repeatWeekly && isValidWeeks
                  ? `Tạo ${parsedWeeksCount} nhiệm vụ`
                  : 'Tạo nhiệm vụ'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
};
