import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardList,
  Plus,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { academicApi, AcademicCourse } from '../../api/academicApi';
import { taskApi } from '../../api/taskApi';
import { useAuthStore } from '../../stores/authStore';
import type { TaskItem, UpcomingDeadlinesData } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';
import { PRIORITY_META } from '../tasks/TaskCard';
import { TaskFormModal } from '../tasks/TaskFormModal';

export const TodayView: React.FC = () => {
  const { user } = useAuthStore();
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [deadlines, setDeadlines] = useState<UpcomingDeadlinesData | null>(null);
  const [scheduleError, setScheduleError] = useState('');
  const [tasksError, setTasksError] = useState('');
  const [loading, setLoading] = useState(true);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  const loadTodayData = useCallback(async () => {
    setScheduleError('');
    setTasksError('');

    const [coursesRes, tasksRes, deadlinesRes] = await Promise.allSettled([
      academicApi.getCourses(),
      taskApi.getTasks(),
      taskApi.getUpcomingDeadlines({ range: '7d' }),
    ]);

    if (coursesRes.status === 'fulfilled') {
      setCourses(coursesRes.value.data || []);
    } else {
      setScheduleError(getApiErrorMessage(coursesRes.reason, 'Không tải được lịch học.'));
    }

    if (tasksRes.status === 'fulfilled') {
      setTasks(tasksRes.value.data || []);
    } else {
      setTasksError(getApiErrorMessage(tasksRes.reason, 'Không tải được nhiệm vụ hôm nay.'));
    }

    if (deadlinesRes.status === 'fulfilled') {
      setDeadlines(deadlinesRes.value.data || null);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadTodayData().finally(() => setLoading(false));
  }, [loadTodayData]);

  const firstName = user?.fullName?.trim().split(/\s+/).pop() || 'bạn';
  const now = new Date();
  const weekday = ((now.getDay() + 6) % 7) + 1;
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const todaySchedule = useMemo(
    () =>
      courses
        .flatMap((course) =>
          (course.schedules || [])
            .filter(
              (slot) =>
                slot.dayOfWeek === weekday &&
                (!slot.startDate || slot.startDate.slice(0, 10) <= todayIso) &&
                (!slot.endDate || slot.endDate.slice(0, 10) >= todayIso) &&
                !(slot.excludedDates || []).some((date) => date.slice(0, 10) === todayIso)
            )
            .map((slot) => ({ course, slot }))
        )
        .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime)),
    [courses, weekday, todayIso]
  );

  // Nhiệm vụ hôm nay (có dueDate/scheduledStart hôm nay, đang làm, hoặc quá hạn chưa xong)
  const focusTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (task.status === 'DONE') return false;
      const dueDay = task.dueDate ? dayjs(task.dueDate).format('YYYY-MM-DD') : null;
      const schedDay = task.scheduledStart
        ? dayjs(task.scheduledStart).format('YYYY-MM-DD')
        : null;
      const isDueOrOverdue = dueDay !== null && dueDay <= todayIso;
      const isScheduledToday = schedDay === todayIso;
      return isDueOrOverdue || isScheduledToday || task.status === 'IN_PROGRESS';
    });
  }, [tasks, todayIso]);

  const handleToggleTaskDone = async (task: TaskItem) => {
    const nextStatus = task.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await taskApi.updateTaskStatus(task.id, nextStatus);
      toast.success(nextStatus === 'DONE' ? 'Đã hoàn thành nhiệm vụ!' : 'Đã mở lại nhiệm vụ.');
      await loadTodayData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không cập nhật được trạng thái nhiệm vụ.'));
    }
  };

  const upcomingList = useMemo(() => {
    if (!deadlines) return [];
    return [...deadlines.overdue, ...deadlines.upcoming].slice(0, 5);
  }, [deadlines]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-10">
      {isTaskModalOpen && (
        <TaskFormModal
          courses={courses}
          defaultDueDate={todayIso}
          defaultScheduledDate={todayIso}
          onClose={() => setIsTaskModalOpen(false)}
          onSaved={loadTodayData}
        />
      )}

      <header className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Chào {firstName}</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Tổng hợp lịch học trên trường, nhiệm vụ trọng tâm và deadline sắp tới của bạn.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => setIsTaskModalOpen(true)}
          className="gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Thêm nhiệm vụ
        </Button>
      </header>

      {/* Today Class Schedule */}
      <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Lịch học hôm nay</h2>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-800 hover:underline"
          >
            Xem lịch đầy đủ <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {scheduleError ? (
          <p role="alert" className="mt-3 text-xs text-rose-700">
            {scheduleError}
          </p>
        ) : loading ? (
          <p className="mt-3 text-xs text-slate-500">Đang tải lịch học…</p>
        ) : todaySchedule.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">Hôm nay chưa có buổi học nào trên trường.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {todaySchedule.map(({ course, slot }) => (
              <div
                key={`${course.id}-${slot.id}`}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{course.name}</p>
                  <p className="text-xs text-slate-500">
                    {slot.room || course.roomDefault || 'Chưa có phòng'} · {course.semester?.name}
                  </p>
                </div>
                <p className="rounded-lg bg-sky-50 px-2.5 py-1 font-mono text-xs font-semibold text-sky-900 tabular-nums">
                  {slot.startTime}–{slot.endTime}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Focus Tasks Today */}
        <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-sky-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Nhiệm vụ trọng tâm ({focusTasks.length})
              </h2>
            </div>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-800 hover:underline"
            >
              Tất cả <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {tasksError ? (
            <p role="alert" className="mt-3 text-xs text-rose-700">
              {tasksError}
            </p>
          ) : loading ? (
            <p className="mt-3 text-xs text-slate-500">Đang tải nhiệm vụ…</p>
          ) : focusTasks.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
              Tuyệt vời! Bạn không có nhiệm vụ tồn đọng hay đến hạn hôm nay.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {focusTasks.map((task) => {
                const priorityMeta = PRIORITY_META[task.priority];
                const isOverdue =
                  task.dueDate && new Date(task.dueDate).getTime() < Date.now();

                return (
                  <div
                    key={task.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 transition hover:border-sky-200"
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleTaskDone(task)}
                      title="Đánh dấu hoàn thành"
                      className="mt-0.5 text-slate-400 transition hover:text-emerald-700"
                    >
                      {task.status === 'DONE' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">{task.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${priorityMeta.badgeClass}`}
                        >
                          {priorityMeta.label}
                        </span>
                        {task.courseName && (
                          <span className="text-sky-900 font-medium">{task.courseName}</span>
                        )}
                        {task.dueDate && (
                          <span
                            className={`tabular-nums ${
                              isOverdue ? 'font-semibold text-rose-700' : 'text-slate-500'
                            }`}
                          >
                            {isOverdue ? 'Quá hạn: ' : 'Hạn: '}
                            {dayjs(task.dueDate).format('DD/MM HH:mm')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming Deadlines 7d */}
        <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-900">Deadline sắp tới (7 ngày)</h2>
            </div>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-800 hover:underline"
            >
              Chi tiết <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <p className="mt-3 text-xs text-slate-500">Đang tải deadline…</p>
          ) : upcomingList.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
              Không có deadline nào trong 7 ngày tới.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {upcomingList.map((item) => {
                const isOverdue = item.urgency === 'OVERDUE';
                const is24h = item.urgency === 'CRITICAL_24H';
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {item.courseName ? `${item.courseName} · ` : ''}
                        {item.dueDate ? dayjs(item.dueDate).format('DD/MM HH:mm') : ''}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isOverdue
                          ? 'bg-rose-100 text-rose-800'
                          : is24h
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-sky-50 text-sky-800'
                      }`}
                    >
                      {isOverdue && <AlertTriangle className="h-3 w-3" />}
                      {isOverdue
                        ? `Trễ ${Math.abs(item.hoursRemaining)}h`
                        : item.hoursRemaining < 24
                          ? `Còn ${item.hoursRemaining}h`
                          : `Còn ${Math.ceil(item.hoursRemaining / 24)} ngày`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
