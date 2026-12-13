import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Columns3, ListFilter, Plus, Search } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { academicApi } from '../api/academicApi';
import { taskApi } from '../api/taskApi';
import { Button } from '../components/common/Button';
import { AppLayout } from '../components/layout/AppLayout';
import { TaskCard } from '../components/tasks/TaskCard';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskRemindersModal } from '../components/tasks/TaskRemindersModal';
import type { AcademicCourse, TaskItem, TaskPriority, TaskStatus } from '../types';
import { normalizeSearchText } from '../utils/academicHelpers';
import { getApiErrorMessage } from '../utils/errorHandler';

type TasksTab = 'kanban' | 'list';

const PRIORITY_RANK: Record<TaskPriority, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

const getClosestTaskTimeMeta = (
  task: Pick<TaskItem, 'scheduledStart' | 'dueDate'>,
  nowMs: number
): { distance: number; isUpcoming: boolean; timestamp: number } => {
  const candidates: number[] = [];
  if (task.scheduledStart) {
    const ms = new Date(task.scheduledStart).getTime();
    if (Number.isFinite(ms)) candidates.push(ms);
  }
  if (task.dueDate) {
    const ms = new Date(task.dueDate).getTime();
    if (Number.isFinite(ms)) candidates.push(ms);
  }

  if (candidates.length === 0) {
    return {
      distance: Number.POSITIVE_INFINITY,
      isUpcoming: false,
      timestamp: Number.POSITIVE_INFINITY,
    };
  }

  let bestTimestamp = candidates[0];
  let bestDistance = Math.abs(bestTimestamp - nowMs);
  let bestUpcoming = bestTimestamp >= nowMs;

  for (let i = 1; i < candidates.length; i++) {
    const ts = candidates[i];
    const dist = Math.abs(ts - nowMs);
    const upcoming = ts >= nowMs;
    if (dist < bestDistance || (dist === bestDistance && upcoming && !bestUpcoming)) {
      bestTimestamp = ts;
      bestDistance = dist;
      bestUpcoming = upcoming;
    }
  }

  return {
    distance: bestDistance,
    isUpcoming: bestUpcoming,
    timestamp: bestTimestamp,
  };
};

const compareTasksByClosestTime = (a: TaskItem, b: TaskItem, nowMs: number): number => {
  const metaA = getClosestTaskTimeMeta(a, nowMs);
  const metaB = getClosestTaskTimeMeta(b, nowMs);

  if (metaA.distance !== metaB.distance) {
    return metaA.distance - metaB.distance;
  }
  if (metaA.isUpcoming !== metaB.isUpcoming) {
    return metaA.isUpcoming ? -1 : 1;
  }
  if (metaA.timestamp !== metaB.timestamp) {
    return metaA.timestamp - metaB.timestamp;
  }

  const priorityDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
  if (priorityDiff !== 0) return priorityDiff;

  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
};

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

export const TasksPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TasksTab>('kanban');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [courses, setCourses] = useState<AcademicCourse[]>([]);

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
    const [tasksRes, coursesRes] = await Promise.allSettled([
      taskApi.getTasks(),
      academicApi.getCourses(),
    ]);

    if (tasksRes.status === 'fulfilled') {
      setTasks(tasksRes.value.data ?? []);
    } else {
      setError(getApiErrorMessage(tasksRes.reason, 'Không tải được danh sách nhiệm vụ.'));
    }

    if (coursesRes.status === 'fulfilled') {
      setCourses(coursesRes.value.data ?? []);
    }
  }, []);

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
    const nowMs = Date.now();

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
        if (!a.dueDate && !b.dueDate) return compareTasksByClosestTime(a, b, nowMs);
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        const diff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        return diff !== 0 ? diff : compareTasksByClosestTime(a, b, nowMs);
      });
    }

    if (sortBy === 'priority') {
      return [...result].sort((a, b) => {
        const diff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        return diff !== 0 ? diff : compareTasksByClosestTime(a, b, nowMs);
      });
    }

    return [...result].sort((a, b) => compareTasksByClosestTime(a, b, nowMs));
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
          </div>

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
          </div>
        </div>

        {/* Filters bar for Kanban & List */}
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
              <option value="default">Gần hiện tại nhất</option>
              <option value="dueDate">Theo hạn chót</option>
              <option value="priority">Theo độ ưu tiên</option>
            </select>
          )}
        </div>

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
        ) : filteredTasks.length === 0 ? (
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
        )}
      </div>
    </AppLayout>
  );
};
