import React, { useState } from 'react';
import dayjs from 'dayjs';
import { CalendarClock, X } from 'lucide-react';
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

const fromLocalDateTimeInput = (value: string): string | null => {
  if (!value.trim()) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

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
  const [scheduledStart, setScheduledStart] = useState(() => {
    if (task?.scheduledStart) return toLocalDateTimeInput(task.scheduledStart);
    if (defaultScheduledDate) return `${defaultScheduledDate}T19:00`;
    return '';
  });
  const [scheduledEnd, setScheduledEnd] = useState(() => {
    if (task?.scheduledEnd) return toLocalDateTimeInput(task.scheduledEnd);
    if (defaultScheduledDate) return `${defaultScheduledDate}T21:00`;
    return '';
  });
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    task?.estimatedMinutes != null ? String(task.estimatedMinutes) : ''
  );
  const [defaultReminderOffset, setDefaultReminderOffset] = useState<string>(
    isEditing ? 'NONE' : '120'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề nhiệm vụ.');
      return;
    }

    const dueIso = fromLocalDateTimeInput(dueDate);
    const startIso = fromLocalDateTimeInput(scheduledStart);
    const endIso = fromLocalDateTimeInput(scheduledEnd);

    if (startIso && endIso && new Date(endIso) < new Date(startIso)) {
      setError('Thời gian kết thúc tự học phải lớn hơn hoặc bằng thời gian bắt đầu.');
      return;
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
        await taskApi.updateTask(task.id, {
          title: title.trim(),
          description: description.trim() || null,
          courseId: courseId || null,
          courseName: resolvedCourseName,
          status,
          priority,
          dueDate: dueIso,
          scheduledStart: startIso,
          scheduledEnd: endIso,
          estimatedMinutes: estimatedMinutes.trim() ? Number(estimatedMinutes) : null,
        });
        toast.success('Đã cập nhật nhiệm vụ.');
      } else {
        const reminders =
          dueIso && defaultReminderOffset !== 'NONE'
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
          dueDate: dueIso,
          scheduledStart: startIso,
          scheduledEnd: endIso,
          estimatedMinutes: estimatedMinutes.trim() ? Number(estimatedMinutes) : null,
          reminders,
        });
        toast.success('Đã tạo nhiệm vụ mới.');
      }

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
                Gắn môn học, hạn chót và khung giờ tự học nếu muốn hiển thị trên Lịch học.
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
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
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
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hạn chót (Deadline)
              </label>
              <input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Thời lượng ước tính (phút)
              </label>
              <input
                type="number"
                min="1"
                max="14400"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="VD: 90"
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

          <div className="rounded-xl border border-[#E2EDF7] bg-slate-50/70 p-3.5">
            <p className="mb-2 text-xs font-semibold text-slate-700">
              Khung giờ tự học dự kiến (tùy chọn — hiển thị trên Lịch học)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Bắt đầu</label>
                <input
                  type="datetime-local"
                  value={scheduledStart}
                  onChange={(e) => setScheduledStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Kết thúc</label>
                <input
                  type="datetime-local"
                  value={scheduledEnd}
                  onChange={(e) => setScheduledEnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2EDF7] pt-4">
            <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" size="sm" isLoading={submitting}>
              {isEditing ? 'Lưu thay đổi' : 'Tạo nhiệm vụ'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
};
