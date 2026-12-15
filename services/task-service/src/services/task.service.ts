import prisma from '../config/database';
import {
  ReminderChannel,
  TaskPriority,
  TaskSource,
  TaskStatus,
} from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import {
  endOfVietnamDayUtc,
  formatVietnamDate,
  resolveDateRange,
  startOfVietnamDayUtc,
} from '../utils/date.util';
import { notifyTaskReminderEmailScheduleChanged } from './task-reminder-email.worker';

export interface ReminderInput {
  remindAt?: string | Date;
  offsetMinutes?: number;
  channel?: ReminderChannel;
  message?: string | null;
  isEnabled?: boolean;
}

export interface CreateTaskInput {
  courseId?: string | number | null;
  courseName?: string | null;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | Date | null;
  scheduledStart?: string | Date | null;
  scheduledEnd?: string | Date | null;
  estimatedMinutes?: number | null;
  source?: TaskSource;
  sortOrder?: number;
  reminders?: ReminderInput[];
}

export interface UpdateTaskInput {
  courseId?: string | number | null;
  courseName?: string | null;
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | Date | null;
  scheduledStart?: string | Date | null;
  scheduledEnd?: string | Date | null;
  estimatedMinutes?: number | null;
  sortOrder?: number;
}

export function parseOptionalBigInt(value: string | number | null | undefined): bigint | null {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const trimmed = String(value).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new AppError(400, 'ERR_VALIDATION', 'Định danh courseId không hợp lệ.');
  }
  const parsed = BigInt(trimmed);
  if (parsed <= 0n) {
    throw new AppError(400, 'ERR_VALIDATION', 'Định danh courseId không hợp lệ.');
  }
  return parsed;
}

function resolveReminderAt(input: ReminderInput, dueDate: Date | null): Date {
  if (input.remindAt !== undefined && input.remindAt !== null) {
    const dt = new Date(input.remindAt);
    if (Number.isNaN(dt.getTime())) {
      throw new AppError(400, 'ERR_VALIDATION', 'Thời gian nhắc nhở (remindAt) không hợp lệ.');
    }
    return dt;
  }

  if (input.offsetMinutes !== undefined && input.offsetMinutes !== null) {
    if (!dueDate) {
      throw new AppError(
        400,
        'ERR_TASK_MISSING_DUE_DATE',
        'Task chưa có hạn chót (dueDate) nên không thể tính thời gian nhắc theo offsetMinutes.'
      );
    }
    return new Date(dueDate.getTime() - Number(input.offsetMinutes) * 60 * 1000);
  }

  throw new AppError(
    400,
    'ERR_VALIDATION',
    'Vui lòng cung cấp remindAt hoặc offsetMinutes để tạo nhắc nhở.'
  );
}

function assertValidScheduleRange(start: Date | null, end: Date | null) {
  if (start && end && end < start) {
    throw new AppError(
      400,
      'ERR_TASK_INVALID_SCHEDULE',
      'Thời gian kết thúc tự học (scheduledEnd) không được nhỏ hơn thời gian bắt đầu.'
    );
  }
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function getClosestTaskTimeMeta(
  task: { scheduled_start: Date | null; due_date: Date | null },
  nowMs: number
): { distance: number; isUpcoming: boolean; timestamp: number } {
  const candidates: number[] = [];
  if (task.scheduled_start) {
    const ms = new Date(task.scheduled_start).getTime();
    if (Number.isFinite(ms)) candidates.push(ms);
  }
  if (task.due_date) {
    const ms = new Date(task.due_date).getTime();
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
}

function compareTasksByClosestTime(
  a: { scheduled_start: Date | null; due_date: Date | null; priority: TaskPriority; created_at: Date },
  b: { scheduled_start: Date | null; due_date: Date | null; priority: TaskPriority; created_at: Date },
  nowMs: number
): number {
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

  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}

export class TaskService {
  async listTasks(
    userId: bigint,
    filters: {
      date?: string;
      from?: string;
      to?: string;
      statuses?: TaskStatus[];
      priorities?: TaskPriority[];
      courseId?: bigint;
      search?: string;
      sortBy?: 'dueDate' | 'priority' | 'createdAt' | 'sortOrder';
    }
  ) {
    const whereClause: any = {
      user_id: userId,
    };

    if (filters.statuses && filters.statuses.length > 0) {
      whereClause.status =
        filters.statuses.length === 1 ? filters.statuses[0] : { in: filters.statuses };
    }

    if (filters.priorities && filters.priorities.length > 0) {
      whereClause.priority =
        filters.priorities.length === 1 ? filters.priorities[0] : { in: filters.priorities };
    }

    if (filters.courseId !== undefined) {
      whereClause.course_id = filters.courseId;
    }

    if (filters.date) {
      const startUtc = startOfVietnamDayUtc(filters.date);
      const endUtc = endOfVietnamDayUtc(filters.date);
      whereClause.AND = [
        ...(whereClause.AND || []),
        {
          OR: [
            { due_date: { gte: startUtc, lte: endUtc } },
            { scheduled_start: { gte: startUtc, lte: endUtc } },
          ],
        },
      ];
    } else if (filters.from || filters.to) {
      const dueRange: any = {};
      const schedRange: any = {};
      if (filters.from) {
        const fromUtc = startOfVietnamDayUtc(filters.from);
        dueRange.gte = fromUtc;
        schedRange.gte = fromUtc;
      }
      if (filters.to) {
        const toUtc = endOfVietnamDayUtc(filters.to);
        dueRange.lte = toUtc;
        schedRange.lte = toUtc;
      }
      whereClause.AND = [
        ...(whereClause.AND || []),
        {
          OR: [{ due_date: dueRange }, { scheduled_start: schedRange }],
        },
      ];
    }

    if (filters.search && filters.search.trim()) {
      const keyword = filters.search.trim();
      whereClause.AND = [
        ...(whereClause.AND || []),
        {
          OR: [
            { title: { contains: keyword, mode: 'insensitive' } },
            { description: { contains: keyword, mode: 'insensitive' } },
            { course_name: { contains: keyword, mode: 'insensitive' } },
          ],
        },
      ];
    }

    let orderBy: any[] = [
      { sort_order: 'asc' },
      { due_date: { sort: 'asc', nulls: 'last' } },
      { created_at: 'desc' },
    ];
    if (filters.sortBy === 'dueDate') {
      orderBy = [{ due_date: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }];
    } else if (filters.sortBy === 'priority') {
      orderBy = [{ priority: 'desc' }, { due_date: { sort: 'asc', nulls: 'last' } }];
    } else if (filters.sortBy === 'createdAt') {
      orderBy = [{ created_at: 'desc' }];
    }

    const tasks = await prisma.task.findMany({
      where: whereClause,
      orderBy,
      include: {
        reminders: {
          orderBy: { remind_at: 'asc' },
        },
      },
    });

    if (!filters.sortBy) {
      const nowMs = Date.now();
      tasks.sort((a, b) => compareTasksByClosestTime(a, b, nowMs));
    }

    return tasks.map((t) => this.formatTask(t));
  }

  async getTaskById(userId: bigint, taskId: bigint) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        reminders: {
          orderBy: { remind_at: 'asc' },
        },
      },
    });

    if (!task || task.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ.');
    }

    return this.formatTask(task);
  }

  async createTask(userId: bigint, input: CreateTaskInput) {
    const dueDate = input.dueDate ? new Date(input.dueDate) : null;
    const scheduledStart = input.scheduledStart ? new Date(input.scheduledStart) : null;
    const scheduledEnd = input.scheduledEnd ? new Date(input.scheduledEnd) : null;
    assertValidScheduleRange(scheduledStart, scheduledEnd);

    const status = input.status || TaskStatus.TODO;
    const completedAt = status === TaskStatus.DONE ? new Date() : null;
    const courseId = parseOptionalBigInt(input.courseId);

    const remindersToCreate = (input.reminders || []).map((r) => ({
      user_id: userId,
      remind_at: resolveReminderAt(r, dueDate),
      offset_minutes: r.offsetMinutes ?? null,
      channel: r.channel || ReminderChannel.IN_APP,
      message: r.message?.trim() || null,
      is_enabled: status === TaskStatus.DONE ? false : r.isEnabled ?? true,
    }));

    const created = await prisma.task.create({
      data: {
        user_id: userId,
        course_id: courseId,
        course_name: input.courseName?.trim() || null,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        status,
        priority: input.priority || TaskPriority.MEDIUM,
        due_date: dueDate,
        scheduled_start: scheduledStart,
        scheduled_end: scheduledEnd,
        estimated_minutes: input.estimatedMinutes ?? null,
        completed_at: completedAt,
        source: input.source || TaskSource.MANUAL,
        sort_order: input.sortOrder ?? 0,
        reminders:
          remindersToCreate.length > 0
            ? {
                create: remindersToCreate,
              }
            : undefined,
      },
      include: {
        reminders: {
          orderBy: { remind_at: 'asc' },
        },
      },
    });

    if (
      created.reminders.some(
        (r) => r.channel === ReminderChannel.EMAIL && r.is_enabled
      )
    ) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return this.formatTask(created);
  }

  async updateTask(userId: bigint, taskId: bigint, input: UpdateTaskInput) {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      include: { reminders: true },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ.');
    }

    const nextScheduledStart =
      input.scheduledStart !== undefined
        ? input.scheduledStart
          ? new Date(input.scheduledStart)
          : null
        : existing.scheduled_start;
    const nextScheduledEnd =
      input.scheduledEnd !== undefined
        ? input.scheduledEnd
          ? new Date(input.scheduledEnd)
          : null
        : existing.scheduled_end;

    assertValidScheduleRange(nextScheduledStart, nextScheduledEnd);

    const nextDueDate =
      input.dueDate !== undefined
        ? input.dueDate
          ? new Date(input.dueDate)
          : null
        : existing.due_date;
    const dueDateChanged =
      input.dueDate !== undefined &&
      (nextDueDate?.getTime() ?? null) !== (existing.due_date?.getTime() ?? null);
    const completingTask =
      input.status === TaskStatus.DONE && existing.status !== TaskStatus.DONE;

    const reminderUpdates = completingTask
      ? existing.reminders
          .filter((reminder) => reminder.is_enabled)
          .map((reminder) => ({ where: { id: reminder.id }, data: { is_enabled: false } }))
      : dueDateChanged
        ? existing.reminders
            .filter((reminder) => reminder.is_enabled && reminder.offset_minutes !== null)
            .map((reminder) => ({
              where: { id: reminder.id },
              data: nextDueDate
                ? {
                    remind_at: new Date(
                      nextDueDate.getTime() - reminder.offset_minutes! * 60 * 1000
                    ),
                  }
                : { is_enabled: false },
            }))
        : [];

    let nextCompletedAt: Date | null | undefined = undefined;
    if (input.status !== undefined && input.status !== existing.status) {
      if (input.status === TaskStatus.DONE) {
        nextCompletedAt = new Date();
      } else if (existing.status === TaskStatus.DONE) {
        nextCompletedAt = null;
      }
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        course_id:
          input.courseId !== undefined ? parseOptionalBigInt(input.courseId) : undefined,
        course_name:
          input.courseName !== undefined ? input.courseName?.trim() || null : undefined,
        title: input.title !== undefined ? input.title.trim() : undefined,
        description:
          input.description !== undefined ? input.description?.trim() || null : undefined,
        status: input.status,
        priority: input.priority,
        due_date: input.dueDate !== undefined ? nextDueDate : undefined,
        scheduled_start: input.scheduledStart !== undefined ? nextScheduledStart : undefined,
        scheduled_end: input.scheduledEnd !== undefined ? nextScheduledEnd : undefined,
        estimated_minutes:
          input.estimatedMinutes !== undefined ? input.estimatedMinutes : undefined,
        sort_order: input.sortOrder !== undefined ? input.sortOrder : undefined,
        completed_at: nextCompletedAt,
        reminders: reminderUpdates.length > 0 ? { update: reminderUpdates } : undefined,
      },
      include: {
        reminders: {
          orderBy: { remind_at: 'asc' },
        },
      },
    });

    if (
      existing.reminders.some((r) => r.channel === ReminderChannel.EMAIL) ||
      updated.reminders.some((r) => r.channel === ReminderChannel.EMAIL)
    ) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return this.formatTask(updated);
  }

  async updateTaskStatus(
    userId: bigint,
    taskId: bigint,
    status: TaskStatus,
    sortOrder?: number
  ) {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ.');
    }

    let nextCompletedAt: Date | null | undefined = undefined;
    if (status === TaskStatus.DONE && existing.status !== TaskStatus.DONE) {
      nextCompletedAt = new Date();
    } else if (status !== TaskStatus.DONE && existing.status === TaskStatus.DONE) {
      nextCompletedAt = null;
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: {
        status,
        sort_order: sortOrder !== undefined ? sortOrder : undefined,
        completed_at: nextCompletedAt,
        reminders:
          status === TaskStatus.DONE && existing.status !== TaskStatus.DONE
            ? { updateMany: { where: { is_enabled: true }, data: { is_enabled: false } } }
            : undefined,
      },
      include: {
        reminders: {
          orderBy: { remind_at: 'asc' },
        },
      },
    });

    if (
      status !== existing.status &&
      updated.reminders.some((r) => r.channel === ReminderChannel.EMAIL)
    ) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return this.formatTask(updated);
  }

  async deleteTask(userId: bigint, taskId: bigint) {
    const existing = await prisma.task.findUnique({
      where: { id: taskId },
      include: {
        reminders: {
          where: { channel: ReminderChannel.EMAIL },
          select: { id: true },
        },
      },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ.');
    }

    await prisma.task.delete({
      where: { id: taskId },
    });

    if (existing.reminders.length > 0) {
      notifyTaskReminderEmailScheduleChanged();
    }
  }

  /**
   * Lấy các task sắp tới hạn trong 24h / 7 ngày tới (kèm danh sách quá hạn chưa hoàn thành)
   */
  async getUpcomingDeadlines(
    userId: bigint,
    options: {
      range?: '24h' | '7d';
      hours?: number;
      days?: number;
      includeOverdue?: boolean;
    }
  ) {
    const now = new Date();
    let windowHours = 7 * 24;
    if (options.hours !== undefined) {
      windowHours = options.hours;
    } else if (options.days !== undefined) {
      windowHours = options.days * 24;
    } else if (options.range === '24h') {
      windowHours = 24;
    }

    const horizon = new Date(now.getTime() + windowHours * 60 * 60 * 1000);
    const includeOverdue = options.includeOverdue !== false;

    const tasks = await prisma.task.findMany({
      where: {
        user_id: userId,
        status: { not: TaskStatus.DONE },
        due_date: {
          not: null,
          lte: horizon,
          ...(includeOverdue ? {} : { gte: now }),
        },
      },
      orderBy: [{ due_date: 'asc' }, { priority: 'desc' }],
      include: {
        reminders: {
          where: { is_enabled: true },
          orderBy: { remind_at: 'asc' },
        },
      },
    });

    const overdue: any[] = [];
    const upcoming: any[] = [];

    for (const t of tasks) {
      const dueMs = t.due_date!.getTime();
      const hoursRemaining = Math.round(((dueMs - now.getTime()) / (60 * 60 * 1000)) * 10) / 10;

      let urgency: 'OVERDUE' | 'CRITICAL_24H' | 'SOON_3D' | 'UPCOMING_7D' = 'UPCOMING_7D';
      if (dueMs < now.getTime()) {
        urgency = 'OVERDUE';
      } else if (hoursRemaining <= 24) {
        urgency = 'CRITICAL_24H';
      } else if (hoursRemaining <= 72) {
        urgency = 'SOON_3D';
      }

      const item = {
        ...this.formatTask(t),
        hoursRemaining,
        urgency,
      };

      if (urgency === 'OVERDUE') {
        overdue.push(item);
      } else {
        upcoming.push(item);
      }
    }

    return {
      windowHours,
      generatedAt: now.toISOString(),
      summary: {
        overdueCount: overdue.length,
        upcomingCount: upcoming.length,
        critical24hCount: upcoming.filter((u) => u.urgency === 'CRITICAL_24H').length,
      },
      overdue,
      upcoming,
    };
  }

  async createReminder(userId: bigint, taskId: bigint, input: ReminderInput) {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
    });

    if (!task || task.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ.');
    }

    if (task.status === TaskStatus.DONE) {
      throw new AppError(400, 'ERR_TASK_ALREADY_DONE', 'Không thể bật nhắc nhở cho nhiệm vụ đã hoàn thành.');
    }

    const remindAt = resolveReminderAt(input, task.due_date);

    const created = await prisma.taskReminder.create({
      data: {
        task_id: taskId,
        user_id: userId,
        remind_at: remindAt,
        offset_minutes: input.offsetMinutes ?? null,
        channel: input.channel || ReminderChannel.IN_APP,
        message: input.message?.trim() || null,
        is_enabled: input.isEnabled ?? true,
      },
    });

    if (created.channel === ReminderChannel.EMAIL && created.is_enabled) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return this.formatReminder(created);
  }

  async updateReminder(
    userId: bigint,
    reminderId: bigint,
    input: {
      remindAt?: string | Date;
      offsetMinutes?: number | null;
      channel?: ReminderChannel;
      message?: string | null;
      isEnabled?: boolean;
    }
  ) {
    const existing = await prisma.taskReminder.findUnique({
      where: { id: reminderId },
      include: { task: true },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_REMINDER_NOT_FOUND', 'Không tìm thấy nhắc nhở.');
    }

    if (input.isEnabled === true && existing.task.status === TaskStatus.DONE) {
      throw new AppError(400, 'ERR_TASK_ALREADY_DONE', 'Hãy mở lại nhiệm vụ trước khi bật nhắc nhở.');
    }

    let nextRemindAt = existing.remind_at;
    let nextIsSent = existing.is_sent;
    let resetSentState = false;

    if (input.remindAt !== undefined) {
      nextRemindAt = new Date(input.remindAt);
      nextIsSent = false;
      resetSentState = true;
    } else if (input.offsetMinutes !== undefined && input.offsetMinutes !== null) {
      nextRemindAt = resolveReminderAt(
        { offsetMinutes: input.offsetMinutes },
        existing.task.due_date
      );
      nextIsSent = false;
      resetSentState = true;
    }

    const updated = await prisma.taskReminder.update({
      where: { id: reminderId },
      data: {
        remind_at: nextRemindAt,
        offset_minutes:
          input.offsetMinutes !== undefined ? input.offsetMinutes : undefined,
        channel: input.channel,
        message: input.message !== undefined ? input.message?.trim() || null : undefined,
        is_enabled: input.isEnabled !== undefined ? input.isEnabled : undefined,
        is_sent: nextIsSent,
        sent_at: resetSentState ? null : undefined,
      },
    });

    if (
      existing.channel === ReminderChannel.EMAIL ||
      updated.channel === ReminderChannel.EMAIL
    ) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return this.formatReminder(updated);
  }

  async deleteReminder(userId: bigint, reminderId: bigint) {
    const existing = await prisma.taskReminder.findUnique({
      where: { id: reminderId },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_TASK_REMINDER_NOT_FOUND', 'Không tìm thấy nhắc nhở.');
    }

    await prisma.taskReminder.delete({
      where: { id: reminderId },
    });

    if (existing.channel === ReminderChannel.EMAIL) {
      notifyTaskReminderEmailScheduleChanged();
    }
  }

  /**
   * Thống kê hiệu suất hoàn thành Task: đúng hạn vs trễ hạn, theo môn học và theo ngày
   */
  async getProductivityAnalytics(
    userId: bigint,
    options: {
      startDate?: string;
      endDate?: string;
      days?: number;
      courseId?: bigint;
    }
  ) {
    const defaultDaysBack = options.days ? Math.max(1, options.days - 1) : 6;
    const { startDateStr, endDateStr, startUtc, endUtc, spanDays } = resolveDateRange({
      startDate: options.startDate,
      endDate: options.endDate,
      defaultDaysBack,
    });

    const taskWhere: any = {
      user_id: userId,
    };

    if (options.courseId !== undefined) {
      taskWhere.course_id = options.courseId;
    }

    const allTasks = await prisma.task.findMany({
      where: taskWhere,
    });

    // Lọc các task thuộc phạm vi thống kê (có hoạt động hoặc due_date trong khoảng)
    const tasksInRange = allTasks.filter((t) => {
      const inDue = t.due_date && t.due_date >= startUtc && t.due_date <= endUtc;
      const inCompleted = t.completed_at && t.completed_at >= startUtc && t.completed_at <= endUtc;
      const inCreated = t.created_at >= startUtc && t.created_at <= endUtc;
      return Boolean(inDue || inCompleted || inCreated);
    });

    const now = new Date();
    const todoCount = tasksInRange.filter((t) => t.status === TaskStatus.TODO).length;
    const inProgressCount = tasksInRange.filter((t) => t.status === TaskStatus.IN_PROGRESS).length;
    const doneTasks = tasksInRange.filter((t) => t.status === TaskStatus.DONE);

    let onTimeCount = 0;
    let lateCount = 0;
    let noDeadlineDoneCount = 0;

    const courseMap = new Map<
      string,
      { courseId: string | null; courseName: string | null; total: number; done: number }
    >();
    const dayMap = new Map<string, { date: string; completedCount: number }>();

    for (const t of tasksInRange) {
      const cid = t.course_id ? t.course_id.toString() : null;
      const key = cid || 'UNASSIGNED';
      const entry = courseMap.get(key) || {
        courseId: cid,
        courseName: t.course_name || null,
        total: 0,
        done: 0,
      };
      entry.total += 1;
      if (t.status === TaskStatus.DONE) {
        entry.done += 1;
      }
      if (!entry.courseName && t.course_name) {
        entry.courseName = t.course_name;
      }
      courseMap.set(key, entry);
    }

    for (const t of doneTasks) {
      if (!t.due_date) {
        noDeadlineDoneCount += 1;
      } else if ((t.completed_at || t.updated_at) <= t.due_date) {
        onTimeCount += 1;
      } else {
        lateCount += 1;
      }

      const doneDate = t.completed_at || t.updated_at;
      if (doneDate >= startUtc && doneDate <= endUtc) {
        const dayKey = formatVietnamDate(doneDate);
        const existingDay = dayMap.get(dayKey) || { date: dayKey, completedCount: 0 };
        existingDay.completedCount += 1;
        dayMap.set(dayKey, existingDay);
      }
    }

    const overdueCount = allTasks.filter(
      (t) => t.status !== TaskStatus.DONE && t.due_date && t.due_date < now
    ).length;

    const totalTasks = tasksInRange.length;
    const doneCount = doneTasks.length;
    const doneWithDeadline = onTimeCount + lateCount;

    return {
      range: {
        startDate: startDateStr,
        endDate: endDateStr,
        daysCount: spanDays,
      },
      tasks: {
        total: totalTasks,
        todo: todoCount,
        inProgress: inProgressCount,
        done: doneCount,
        overdue: overdueCount,
        onTimeCount,
        lateCount,
        noDeadlineDoneCount,
        completionRatePercent:
          totalTasks > 0 ? Math.round((doneCount / totalTasks) * 10000) / 100 : 0,
        onTimeRatePercent:
          doneWithDeadline > 0
            ? Math.round((onTimeCount / doneWithDeadline) * 10000) / 100
            : 100,
        byCourse: Array.from(courseMap.values()).sort((a, b) => b.total - a.total),
        byDay: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      },
    };
  }

  private formatReminder(r: any) {
    return {
      id: r.id.toString(),
      taskId: r.task_id.toString(),
      remindAt: r.remind_at,
      offsetMinutes: r.offset_minutes,
      channel: r.channel,
      message: r.message,
      isEnabled: r.is_enabled,
      isSent: r.is_sent,
      sentAt: r.sent_at,
    };
  }

  formatTask(t: any) {
    return {
      id: t.id.toString(),
      userId: t.user_id.toString(),
      courseId: t.course_id ? t.course_id.toString() : null,
      courseName: t.course_name,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      dueDate: t.due_date,
      scheduledStart: t.scheduled_start,
      scheduledEnd: t.scheduled_end,
      estimatedMinutes: t.estimated_minutes,
      completedAt: t.completed_at,
      source: t.source,
      sortOrder: t.sort_order,
      reminders: Array.isArray(t.reminders)
        ? t.reminders.map((r: any) => this.formatReminder(r))
        : [],
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    };
  }
}

export const taskService = new TaskService();
