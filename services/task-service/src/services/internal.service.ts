import prisma from '../config/database';
import {
  ReminderChannel,
  TaskPriority,
  TaskSource,
  TaskStatus,
} from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import { CreateTaskInput, parseOptionalBigInt, taskService } from './task.service';
import { notifyTaskReminderEmailScheduleChanged } from './task-reminder-email.worker';

export class InternalTaskService {
  /**
   * GET /internal/tasks/users/:userId/workload
   * Phục vụ ai-assistant-service (Schedule Optimizer / Task Breakdown)
   */
  async getUserWorkload(userId: bigint, days = 14) {
    const now = new Date();
    const horizon = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const pendingTasks = await prisma.task.findMany({
      where: {
        user_id: userId,
        status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] },
      },
      orderBy: [{ due_date: { sort: 'asc', nulls: 'last' } }, { priority: 'desc' }],
      include: {
        reminders: {
          where: { is_enabled: true },
        },
      },
    });

    const formattedPending = pendingTasks.map((t) => taskService.formatTask(t));
    const overdueTasks = formattedPending.filter(
      (t) => t.dueDate && new Date(t.dueDate).getTime() < now.getTime()
    );
    const upcomingDeadlines = formattedPending.filter(
      (t) =>
        t.dueDate &&
        new Date(t.dueDate).getTime() >= now.getTime() &&
        new Date(t.dueDate).getTime() <= horizon.getTime()
    );
    const scheduledSelfStudy = formattedPending.filter(
      (t) => t.scheduledStart !== null
    );

    return {
      userId: userId.toString(),
      generatedAt: now.toISOString(),
      horizonDays: days,
      summary: {
        pendingTasksCount: formattedPending.length,
        overdueCount: overdueTasks.length,
        upcomingDeadlinesCount: upcomingDeadlines.length,
        totalEstimatedMinutesRemaining: formattedPending.reduce(
          (sum, t) => sum + (t.estimatedMinutes || 0),
          0
        ),
      },
      pendingTasks: formattedPending,
      overdueTasks,
      upcomingDeadlines,
      scheduledSelfStudy,
    };
  }

  /**
   * POST /internal/tasks/bulk-create
   * Tạo hàng loạt task khi sinh viên áp dụng kết quả từ AI Task Breakdown hoặc Schedule Optimizer
   */
  async bulkCreateTasks(
    userId: bigint,
    items: CreateTaskInput[],
    defaultSource: TaskSource = TaskSource.AI_BREAKDOWN
  ) {
    if (!items || items.length === 0) {
      throw new AppError(400, 'ERR_VALIDATION', 'Danh sách tasks tạo hàng loạt không được rỗng.');
    }

    const createdTasks = await prisma.$transaction(async (tx) => {
      const results = [];

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        const dueDate = item.dueDate ? new Date(item.dueDate) : null;
        const scheduledStart = item.scheduledStart ? new Date(item.scheduledStart) : null;
        const scheduledEnd = item.scheduledEnd ? new Date(item.scheduledEnd) : null;

        if (scheduledStart && scheduledEnd && scheduledEnd < scheduledStart) {
          throw new AppError(
            400,
            'ERR_TASK_INVALID_SCHEDULE',
            `Task "${item.title}" có scheduledEnd nhỏ hơn scheduledStart.`
          );
        }

        const status = item.status || TaskStatus.TODO;
        const remindersData = (item.reminders || [])
          .filter((r) => r.remindAt || (r.offsetMinutes !== undefined && dueDate))
          .map((r) => ({
            user_id: userId,
            remind_at: r.remindAt
              ? new Date(r.remindAt)
              : new Date(dueDate!.getTime() - Number(r.offsetMinutes) * 60 * 1000),
            offset_minutes: r.offsetMinutes ?? null,
            channel: r.channel || ReminderChannel.IN_APP,
            message: r.message?.trim() || null,
            is_enabled: r.isEnabled ?? true,
          }));

        const created = await tx.task.create({
          data: {
            user_id: userId,
            course_id: parseOptionalBigInt(item.courseId),
            course_name: item.courseName?.trim() || null,
            title: item.title.trim(),
            description: item.description?.trim() || null,
            status,
            priority: item.priority || TaskPriority.MEDIUM,
            due_date: dueDate,
            scheduled_start: scheduledStart,
            scheduled_end: scheduledEnd,
            estimated_minutes: item.estimatedMinutes ?? null,
            completed_at: status === TaskStatus.DONE ? new Date() : null,
            source: item.source || defaultSource,
            sort_order: item.sortOrder ?? idx,
            reminders: remindersData.length > 0 ? { create: remindersData } : undefined,
          },
          include: {
            reminders: true,
          },
        });

        results.push(taskService.formatTask(created));
      }

      return results;
    });

    if (
      createdTasks.some((t) =>
        t.reminders.some(
          (r: { channel?: ReminderChannel; isEnabled?: boolean }) =>
            r.channel === ReminderChannel.EMAIL && r.isEnabled
        )
      )
    ) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return {
      userId: userId.toString(),
      createdCount: createdTasks.length,
      tasks: createdTasks,
    };
  }

  /**
   * DELETE /internal/tasks/users/:userId/data
   * Xóa toàn bộ Task và TaskReminder của người dùng khi reset niên giám
   */
  async deleteUserData(userId: bigint) {
    const [remindersResult, tasksResult] = await prisma.$transaction([
      prisma.taskReminder.deleteMany({ where: { user_id: userId } }),
      prisma.task.deleteMany({ where: { user_id: userId } }),
    ]);

    if (remindersResult.count > 0) {
      notifyTaskReminderEmailScheduleChanged();
    }

    return {
      userId: userId.toString(),
      deletedTasks: tasksResult.count,
      deletedReminders: remindersResult.count,
    };
  }
}

export const internalTaskService = new InternalTaskService();
