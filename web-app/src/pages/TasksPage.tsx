import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Columns3,
  ListFilter,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { academicApi } from '../api/academicApi';
import { taskApi } from '../api/taskApi';
import { Button } from '../components/common/Button';
import { AppLayout } from '../components/layout/AppLayout';
import { PRIORITY_META, TaskCard } from '../components/tasks/TaskCard';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskRemindersModal } from '../components/tasks/TaskRemindersModal';
import type {
  AcademicCourse,
  DeadlineTaskItem,
  DeadlineUrgency,
  ProductivityAnalyticsData,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UpcomingDeadlinesData,
} from '../types';
import { normalizeSearchText } from '../utils/academicHelpers';
import { getApiErrorMessage } from '../utils/errorHandler';

type TasksTab = 'kanban' | 'list' | 'deadlines' | 'analytics';

const KANBAN_COLUMNS: Array<{
  status: TaskStatus;
  title: string;
  accentClass: string;
  dotClass: string;
}> = [
  {
    status: 'TODO',
    title: 'Cần làm',
    accentClass: 'border-slate-200 bg-slate-50/70',
    dotClass: 'bg-slate-400',
  },
  {
    status: 'IN_PROGRESS',
    title: 'Đang làm',
    accentClass: 'border-sky-200 bg-sky-50/40',
    dotClass: 'bg-sky-600',
  },
  {
    status: 'DONE',
    title: 'Hoàn thành',
    accentClass: 'border-emerald-200 bg-emerald-50/40',
    dotClass: 'bg-emerald-600',
  },
];

const URGENCY_META: Record<DeadlineUrgency, { label: string; className: string }> = {
  OVERDUE: { label: 'Đã quá hạn', className: 'bg-rose-100 text-rose-800' },
  CRITICAL_24H: { label: 'Trong 24h', className: 'bg-amber-100 text-amber-900' },
  SOON_3D: { label: 'Trong 3 ngày', className: 'bg-sky-100 text-sky-900' },
  UPCOMING_7D: { label: 'Trong 7 ngày', className: 'bg-slate-100 text-slate-700' },
};

export const TasksPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TasksTab>('kanban');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [deadlines, setDeadlines] = useState<UpcomingDeadlinesData | null>(null);
  const [analytics, setAnalytics] = useState<ProductivityAnalyticsData | null>(null);
  const [deadlineRange, setDeadlineRange] = useState<'24h' | '7d'>('7d');
  const [analyticsDays, setAnalyticsDays] = useState<7 | 30>(7);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters for list/kanban
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCourseId, setFilterCourseId] = useState('');
  const [filterPriority, setFilterPriority] = useState<'' | TaskPriority>('');
  const [filterStatus, setFilterStatus] = useState<'' | TaskStatus>('');
  const [sortBy, setSortBy] = useState<'default' | 'dueDate' | 'priority'>('default');

  // Modals & Drag state
  const [formState, setFormState] = useState<{
    open: boolean;
    task?: TaskItem | null;
    defaultStatus?: TaskStatus;
  }>({ open: false });
  const [reminderTaskId, setReminderTaskId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  const loadAll = useCallback(async () => {
    setError('');
    const [tasksRes, deadlinesRes, analyticsRes, coursesRes] = await Promise.allSettled([
      taskApi.getTasks(),
      taskApi.getUpcomingDeadlines({ range: deadlineRange }),
      taskApi.getProductivityAnalytics({ days: analyticsDays }),
      academicApi.getCourses(),
    ]);

    const errors: string[] = [];

    if (tasksRes.status === 'fulfilled') {
      setTasks(tasksRes.value.data ?? []);
    } else {
      errors.push(getApiErrorMessage(tasksRes.reason, 'Không tải được danh sách nhiệm vụ.'));
    }

    if (deadlinesRes.status === 'fulfilled') {
      setDeadlines(deadlinesRes.value.data ?? null);
    }

    if (analyticsRes.status === 'fulfilled') {
      setAnalytics(analyticsRes.value.data ?? null);
    }

    if (coursesRes.status === 'fulfilled') {
      setCourses(coursesRes.value.data ?? []);
    }

    if (errors.length > 0) {
      setError(errors.join(' '));
    }
  }, [deadlineRange, analyticsDays]);

  useEffect(() => {
    setLoading(true);
    void loadAll().finally(() => setLoading(false));
  }, [loadAll]);

  const reminderTask = useMemo(
    () => tasks.find((t) => t.id === reminderTaskId) || null,
    [tasks, reminderTaskId]
  );

  const normalizedQuery = normalizeSearchText(searchQuery);

  const filteredTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

    const result = tasks.filter((task) => {
      if (filterCourseId && task.courseId !== filterCourseId) return false;
      if (filterPriority && task.priority !== filterPriority) return false;
      if (activeTab === 'list' && filterStatus && task.status !== filterStatus) return false;
      if (normalizedQuery) {
        const target = normalizeSearchText(
          `${task.title} ${task.description || ''} ${task.courseName || ''}`
        );
        if (!target.includes(normalizedQuery)) return false;
      }
      return true;
    });

    if (sortBy === 'dueDate') {
      return [...result].sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      });
    }

    if (sortBy === 'priority') {
      return [...result].sort((a, b) => priorityRank[b.priority] - priorityRank[a.priority]);
    }

    return result;
  }, [tasks, filterCourseId, filterPriority, filterStatus, activeTab, normalizedQuery, sortBy]);

  const handleStatusChange = async (task: TaskItem, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return;

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );

    try {
      await taskApi.updateTaskStatus(task.id, nextStatus);
      await loadAll();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không cập nhật được trạng thái nhiệm vụ.'));
      await loadAll();
    }
  };

  const handleDropToColumn = async (targetStatus: TaskStatus) => {
    setDragOverColumn(null);
    if (!draggedTaskId) return;
    const task = tasks.find((t) => t.id === draggedTaskId);
    setDraggedTaskId(null);
    if (!task || task.status === targetStatus) return;
    await handleStatusChange(task, targetStatus);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await taskApi.deleteTask(deleteTarget.id);
      toast.success('Đã xóa nhiệm vụ.');
      setDeleteTarget(null);
      await loadAll();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không xóa được nhiệm vụ.'));
    } finally {
      setDeleting(false);
    }
  };

  const summaryCounts = useMemo(() => {
    const todo = tasks.filter((t) => t.status === 'TODO').length;
    const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const done = tasks.filter((t) => t.status === 'DONE').length;
    const overdue = tasks.filter(
      (t) => t.status !== 'DONE' && t.dueDate && new Date(t.dueDate).getTime() < Date.now()
    ).length;
    return { todo, inProgress, done, overdue };
  }, [tasks]);

  const renderDeadlineCard = (item: DeadlineTaskItem) => {
    const urgencyMeta = URGENCY_META[item.urgency];
    const priorityMeta = PRIORITY_META[item.priority];

    return (
      <div
        key={item.id}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${urgencyMeta.className}`}>
              {urgencyMeta.label}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${priorityMeta.badgeClass}`}
            >
              {priorityMeta.label}
            </span>
            {item.courseName && (
              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900">
                {item.courseName}
              </span>
            )}
          </div>
          <h4 className="mt-1.5 text-sm font-bold text-slate-900">{item.title}</h4>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Hạn chót: {item.dueDate ? dayjs(item.dueDate).format('DD/MM/YYYY HH:mm') : '—'} ·{' '}
            {item.hoursRemaining < 0
              ? `Trễ ${Math.abs(item.hoursRemaining)} giờ`
              : `Còn ${item.hoursRemaining} giờ`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReminderTaskId(item.id)}
            className="gap-1.5"
          >
            <Bell className="h-3.5 w-3.5" />
            Nhắc nhở ({item.reminders.filter((r) => r.isEnabled).length})
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleStatusChange(item, 'DONE')}
            className="gap-1.5"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Hoàn thành
          </Button>
        </div>
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        {formState.open && (
          <TaskFormModal
            task={formState.task}
            courses={courses}
            defaultStatus={formState.defaultStatus}
            onClose={() => setFormState({ open: false })}
            onSaved={loadAll}
          />
        )}

        {reminderTask && (
          <TaskRemindersModal
            task={reminderTask}
            onClose={() => setReminderTaskId(null)}
            onChanged={loadAll}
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
              <h3 className="text-base font-bold text-slate-900">Xóa nhiệm vụ này?</h3>
              <p className="mt-2 text-xs leading-5 text-slate-600">
                Nhiệm vụ <strong>{deleteTarget.title}</strong> và các nhắc nhở đi kèm sẽ bị xóa vĩnh viễn.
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
                  onClick={() => void handleConfirmDelete()}
                >
                  Xóa nhiệm vụ
                </Button>
              </div>
            </section>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Quản lý nhiệm vụ
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Theo dõi công việc, deadline, nhắc nhở và hiệu suất hoàn thành đúng hạn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/ai-chat?tab=breakdown"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 shadow-2xs transition hover:bg-sky-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-700" />
              AI Chia nhỏ mục tiêu
            </Link>
            <Button
              type="button"
              size="sm"
              onClick={() => setFormState({ open: true, task: null, defaultStatus: 'TODO' })}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Tạo nhiệm vụ
            </Button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Cần làm</p>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {summaryCounts.todo}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Đang thực hiện</p>
            <p className="mt-1.5 text-2xl font-bold text-sky-800 tabular-nums">
              {summaryCounts.inProgress}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Đã hoàn thành</p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
              {summaryCounts.done}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Quá hạn chưa xong</p>
            <p
              className={`mt-1.5 text-2xl font-bold tabular-nums ${
                summaryCounts.overdue > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {summaryCounts.overdue}
            </p>
          </div>
        </div>

        {/* View Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl border border-[#D5E6F6] bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveTab('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'kanban'
                  ? 'bg-[#E2EFFB] text-[#162E4A]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'list'
                  ? 'bg-[#E2EFFB] text-[#162E4A]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListFilter className="h-3.5 w-3.5" />
              Danh sách
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('deadlines')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'deadlines'
                  ? 'bg-[#E2EFFB] text-[#162E4A]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Deadline sắp tới
              {(deadlines?.summary.overdueCount || 0) + (deadlines?.summary.upcomingCount || 0) >
                0 && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-900 tabular-nums">
                  {(deadlines?.summary.overdueCount || 0) +
                    (deadlines?.summary.upcomingCount || 0)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'analytics'
                  ? 'bg-[#E2EFFB] text-[#162E4A]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Thống kê hiệu suất
            </button>
          </div>
        </div>

        {/* Filters bar for Kanban & List */}
        {(activeTab === 'kanban' || activeTab === 'list') && (
          <div className="grid gap-2.5 rounded-2xl border border-[#E2EDF7] bg-white p-3.5 shadow-2xs sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhiệm vụ hoặc môn học..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-8 pr-3 text-xs text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={filterCourseId}
              onChange={(e) => setFilterCourseId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">Tất cả môn học</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as '' | TaskPriority)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="">Mọi độ ưu tiên</option>
              <option value="HIGH">Ưu tiên Cao</option>
              <option value="MEDIUM">Ưu tiên Trung bình</option>
              <option value="LOW">Ưu tiên Thấp</option>
            </select>
            {activeTab === 'list' ? (
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as '' | TaskStatus)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
              >
                <option value="">Mọi trạng thái</option>
                <option value="TODO">Cần làm</option>
                <option value="IN_PROGRESS">Đang làm</option>
                <option value="DONE">Hoàn thành</option>
              </select>
            ) : (
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'default' | 'dueDate' | 'priority')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
              >
                <option value="default">Sắp xếp mặc định</option>
                <option value="dueDate">Theo hạn chót</option>
                <option value="priority">Theo độ ưu tiên</option>
              </select>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            {error}
          </p>
        )}

        {loading ? (
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-10 text-center text-xs text-slate-500">
            Đang tải dữ liệu nhiệm vụ…
          </div>
        ) : activeTab === 'kanban' ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {KANBAN_COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.status);
              const isDropActive = dragOverColumn === col.status;

              return (
                <section
                  key={col.status}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverColumn !== col.status) setDragOverColumn(col.status);
                  }}
                  onDragLeave={() => setDragOverColumn(null)}
                  onDrop={() => void handleDropToColumn(col.status)}
                  className={`flex min-h-[260px] flex-col rounded-2xl border p-3.5 transition ${
                    col.accentClass
                  } ${isDropActive ? 'ring-2 ring-sky-400' : ''}`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${col.dotClass}`} />
                      <h2 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                        {col.title}
                      </h2>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200 tabular-nums">
                        {colTasks.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFormState({ open: true, task: null, defaultStatus: col.status })
                      }
                      title={`Thêm vào ${col.title}`}
                      className="rounded-lg bg-white p-1 text-slate-500 ring-1 ring-slate-200 transition hover:bg-sky-50 hover:text-sky-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-2.5">
                    {colTasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300/80 bg-white/50 px-4 py-8 text-center text-xs text-slate-400">
                        Kéo nhiệm vụ vào đây hoặc bấm + để thêm
                      </div>
                    ) : (
                      colTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          draggable
                          onDragStart={setDraggedTaskId}
                          onStatusChange={(t, s) => void handleStatusChange(t, s)}
                          onEdit={(t) => setFormState({ open: true, task: t })}
                          onManageReminders={(t) => setReminderTaskId(t.id)}
                          onDelete={setDeleteTarget}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        ) : activeTab === 'list' ? (
          filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="text-sm font-semibold text-slate-800">Chưa có nhiệm vụ phù hợp</p>
              <p className="mt-1 text-xs text-slate-500">
                Thử xóa bộ lọc hoặc tạo nhiệm vụ mới để bắt đầu quản lý công việc học tập.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onStatusChange={(t, s) => void handleStatusChange(t, s)}
                  onEdit={(t) => setFormState({ open: true, task: t })}
                  onManageReminders={(t) => setReminderTaskId(t.id)}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>
          )
        ) : activeTab === 'deadlines' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Clock className="h-4 w-4 text-sky-700" />
                <span>
                  Hiển thị các nhiệm vụ chưa hoàn thành có hạn chót trong khoảng thời gian:
                </span>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setDeadlineRange('24h')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    deadlineRange === '24h'
                      ? 'bg-white text-sky-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  24 giờ tới
                </button>
                <button
                  type="button"
                  onClick={() => setDeadlineRange('7d')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    deadlineRange === '7d'
                      ? 'bg-white text-sky-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  7 ngày tới
                </button>
              </div>
            </div>

            {deadlines && deadlines.overdue.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-700">
                  <AlertTriangle className="h-4 w-4" />
                  Đã quá hạn ({deadlines.overdue.length})
                </h3>
                <div className="space-y-2.5">{deadlines.overdue.map(renderDeadlineCard)}</div>
              </section>
            )}

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Sắp tới hạn ({deadlines?.upcoming.length || 0})
              </h3>
              {!deadlines || deadlines.upcoming.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center text-xs text-slate-500">
                  Không có deadline nào sắp tới trong {deadlineRange === '24h' ? '24 giờ' : '7 ngày'} tới.
                </div>
              ) : (
                <div className="space-y-2.5">{deadlines.upcoming.map(renderDeadlineCard)}</div>
              )}
            </section>
          </div>
        ) : (
          /* ANALYTICS TAB */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Thống kê hiệu suất nhiệm vụ</h2>
                {analytics && (
                  <p className="text-xs text-slate-500 tabular-nums">
                    Từ {dayjs(analytics.range.startDate).format('DD/MM/YYYY')} đến{' '}
                    {dayjs(analytics.range.endDate).format('DD/MM/YYYY')}
                  </p>
                )}
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setAnalyticsDays(7)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    analyticsDays === 7
                      ? 'bg-white text-sky-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  7 ngày gần nhất
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsDays(30)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    analyticsDays === 30
                      ? 'bg-white text-sky-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  30 ngày gần nhất
                </button>
              </div>
            </div>

            {analytics && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-600">Tỷ lệ hoàn thành</p>
                      <span className="text-lg font-bold text-sky-900 tabular-nums">
                        {analytics.tasks.completionRatePercent}%
                      </span>
                    </div>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-sky-700 transition-all"
                        style={{ width: `${Math.min(100, analytics.tasks.completionRatePercent)}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500 tabular-nums">
                      Đã xong {analytics.tasks.done} / {analytics.tasks.total} nhiệm vụ trong kỳ
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-600">
                        Tỷ lệ hoàn thành đúng hạn
                      </p>
                      <span className="text-lg font-bold text-emerald-700 tabular-nums">
                        {analytics.tasks.onTimeRatePercent}%
                      </span>
                    </div>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.min(100, analytics.tasks.onTimeRatePercent)}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500 tabular-nums">
                      Đúng hạn: {analytics.tasks.onTimeCount} · Trễ hạn: {analytics.tasks.lateCount}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
                    <h3 className="text-sm font-bold text-slate-900">Theo môn học</h3>
                    {analytics.tasks.byCourse.length === 0 ? (
                      <p className="mt-4 text-xs text-slate-400">Chưa có dữ liệu trong khoảng này.</p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {analytics.tasks.byCourse.map((row, idx) => {
                          const pct = row.total > 0 ? Math.round((row.done / row.total) * 100) : 0;
                          return (
                            <div key={row.courseId || `unassigned-${idx}`} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800">
                                  {row.courseName || 'Chưa gắn môn học'}
                                </span>
                                <span className="text-slate-500 tabular-nums">
                                  {row.done}/{row.total} ({pct}%)
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-slate-100">
                                <div
                                  className="h-2 rounded-full bg-sky-600"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
                    <h3 className="text-sm font-bold text-slate-900">Hoàn thành theo ngày</h3>
                    {analytics.tasks.byDay.length === 0 ? (
                      <p className="mt-4 text-xs text-slate-400">
                        Chưa có nhiệm vụ hoàn thành trong khoảng thời gian này.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {analytics.tasks.byDay.map((d) => {
                          const maxDone = Math.max(
                            1,
                            ...analytics.tasks.byDay.map((x) => x.completedCount)
                          );
                          const widthPct = Math.round((d.completedCount / maxDone) * 100);
                          return (
                            <div key={d.date} className="flex items-center gap-3 text-xs tabular-nums">
                              <span className="w-24 text-slate-600">
                                {dayjs(d.date).format('DD/MM/YYYY')}
                              </span>
                              <div className="h-2.5 flex-1 rounded-full bg-slate-100">
                                <div
                                  className="h-2.5 rounded-full bg-emerald-500"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                              <span className="w-12 text-right font-semibold text-slate-800">
                                {d.completedCount}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
