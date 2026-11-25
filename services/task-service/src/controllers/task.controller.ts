import { Response } from 'express';
import Joi from 'joi';
import { TaskPriority, TaskStatus } from '../generated/client';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { taskService } from '../services/task.service';
import { ApiResponse, AuthRequest } from '../types';
import { parseIsoDateUtc } from '../utils/date.util';

const VALID_STATUSES = new Set<string>(['TODO', 'IN_PROGRESS', 'DONE']);
const VALID_PRIORITIES = new Set<string>(['LOW', 'MEDIUM', 'HIGH']);

const optionalIdSchema = Joi.alternatives()
  .try(Joi.string().trim().pattern(/^\d+$/), Joi.number().integer().positive())
  .allow(null, '')
  .optional();

const reminderItemSchema = Joi.object({
  remindAt: Joi.date().iso().optional(),
  offsetMinutes: Joi.number().integer().min(0).max(525600).optional(),
  channel: Joi.string().valid('IN_APP', 'EMAIL', 'PUSH').default('IN_APP'),
  message: Joi.string().trim().max(255).allow('', null).optional(),
  isEnabled: Joi.boolean().default(true),
}).or('remindAt', 'offsetMinutes');

export const createTaskSchema = Joi.object({
  courseId: optionalIdSchema,
  courseName: Joi.string().trim().max(255).allow('', null).optional(),
  title: Joi.string().trim().min(1).max(255).required(),
  description: Joi.string().allow('', null).optional(),
  status: Joi.string().valid('TODO', 'IN_PROGRESS', 'DONE').default('TODO'),
  priority: Joi.string().valid('LOW', 'MEDIUM', 'HIGH').default('MEDIUM'),
  dueDate: Joi.date().iso().allow(null).optional(),
  scheduledStart: Joi.date().iso().allow(null).optional(),
  scheduledEnd: Joi.date().iso().allow(null).optional(),
  estimatedMinutes: Joi.number().integer().min(1).max(14400).allow(null).optional(),
  source: Joi.string().valid('MANUAL', 'AI_BREAKDOWN', 'AI_SCHEDULE').default('MANUAL'),
  sortOrder: Joi.number().integer().min(0).optional(),
  reminders: Joi.array().items(reminderItemSchema).max(10).optional(),
});

export const updateTaskSchema = Joi.object({
  courseId: optionalIdSchema,
  courseName: Joi.string().trim().max(255).allow('', null).optional(),
  title: Joi.string().trim().min(1).max(255).optional(),
  description: Joi.string().allow('', null).optional(),
  status: Joi.string().valid('TODO', 'IN_PROGRESS', 'DONE').optional(),
  priority: Joi.string().valid('LOW', 'MEDIUM', 'HIGH').optional(),
  dueDate: Joi.date().iso().allow(null).optional(),
  scheduledStart: Joi.date().iso().allow(null).optional(),
  scheduledEnd: Joi.date().iso().allow(null).optional(),
  estimatedMinutes: Joi.number().integer().min(1).max(14400).allow(null).optional(),
  sortOrder: Joi.number().integer().min(0).optional(),
}).min(1);

export const updateTaskStatusSchema = Joi.object({
  status: Joi.string().valid('TODO', 'IN_PROGRESS', 'DONE').required(),
  sortOrder: Joi.number().integer().min(0).optional(),
});

export const createReminderSchema = reminderItemSchema;

export const updateReminderSchema = Joi.object({
  remindAt: Joi.date().iso().optional(),
  offsetMinutes: Joi.number().integer().min(0).max(525600).allow(null).optional(),
  channel: Joi.string().valid('IN_APP', 'EMAIL', 'PUSH').optional(),
  message: Joi.string().trim().max(255).allow('', null).optional(),
  isEnabled: Joi.boolean().optional(),
}).min(1);

export class TaskController {
  listTasks = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;

    let statuses: TaskStatus[] | undefined;
    if (req.query.status) {
      const raw = String(req.query.status)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      for (const st of raw) {
        if (!VALID_STATUSES.has(st)) {
          throw new AppError(
            400,
            'ERR_VALIDATION',
            `Trạng thái "${st}" không hợp lệ. Chấp nhận: TODO, IN_PROGRESS, DONE.`
          );
        }
      }
      statuses = raw as TaskStatus[];
    }

    let priorities: TaskPriority[] | undefined;
    if (req.query.priority) {
      const raw = String(req.query.priority)
        .split(',')
        .map((p) => p.trim().toUpperCase())
        .filter(Boolean);
      for (const pr of raw) {
        if (!VALID_PRIORITIES.has(pr)) {
          throw new AppError(
            400,
            'ERR_VALIDATION',
            `Mức ưu tiên "${pr}" không hợp lệ. Chấp nhận: LOW, MEDIUM, HIGH.`
          );
        }
      }
      priorities = raw as TaskPriority[];
    }

    const courseId =
      req.query.courseId !== undefined && String(req.query.courseId).trim() !== ''
        ? parseBigIntParam(String(req.query.courseId), 'courseId')
        : undefined;

    const date = req.query.date ? String(req.query.date).trim() : undefined;
    const from = req.query.from ? String(req.query.from).trim() : undefined;
    const to = req.query.to ? String(req.query.to).trim() : undefined;
    if (date) parseIsoDateUtc(date);
    if (from) parseIsoDateUtc(from);
    if (to) parseIsoDateUtc(to);

    const search = req.query.search ? String(req.query.search) : undefined;
    const rawSortBy = req.query.sortBy ? String(req.query.sortBy).trim() : undefined;
    const sortBy =
      rawSortBy === 'dueDate' ||
      rawSortBy === 'priority' ||
      rawSortBy === 'createdAt' ||
      rawSortBy === 'sortOrder'
        ? rawSortBy
        : undefined;

    const tasks = await taskService.listTasks(userId, {
      date,
      from,
      to,
      statuses,
      priorities,
      courseId,
      search,
      sortBy,
    });

    return res.status(200).json({
      success: true,
      data: tasks,
    });
  });

  getTaskDetail = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const taskId = parseBigIntParam(req.params.taskId, 'taskId');

    const task = await taskService.getTaskById(userId, taskId);
    return res.status(200).json({
      success: true,
      data: task,
    });
  });

  createTask = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const created = await taskService.createTask(userId, req.body);
    return res.status(201).json({
      success: true,
      message: 'Tạo nhiệm vụ thành công.',
      data: created,
    });
  });

  updateTask = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const taskId = parseBigIntParam(req.params.taskId, 'taskId');

    const updated = await taskService.updateTask(userId, taskId, req.body);
    return res.status(200).json({
      success: true,
      message: 'Cập nhật nhiệm vụ thành công.',
      data: updated,
    });
  });

  updateTaskStatus = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const taskId = parseBigIntParam(req.params.taskId, 'taskId');

    const updated = await taskService.updateTaskStatus(
      userId,
      taskId,
      req.body.status,
      req.body.sortOrder
    );
    return res.status(200).json({
      success: true,
      message: 'Cập nhật trạng thái nhiệm vụ thành công.',
      data: updated,
    });
  });

  deleteTask = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const taskId = parseBigIntParam(req.params.taskId, 'taskId');

    await taskService.deleteTask(userId, taskId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa nhiệm vụ.',
    });
  });

  getUpcomingDeadlines = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const rawRange = req.query.range ? String(req.query.range).trim().toLowerCase() : undefined;
    const range = rawRange === '24h' || rawRange === '7d' ? rawRange : undefined;

    const hours =
      req.query.hours !== undefined && String(req.query.hours).trim() !== ''
        ? Math.max(1, Math.min(2160, Number(req.query.hours)))
        : undefined;
    const days =
      req.query.days !== undefined && String(req.query.days).trim() !== ''
        ? Math.max(1, Math.min(90, Number(req.query.days)))
        : undefined;

    if ((hours !== undefined && Number.isNaN(hours)) || (days !== undefined && Number.isNaN(days))) {
      throw new AppError(400, 'ERR_VALIDATION', 'Tham số hours/days không hợp lệ.');
    }

    const includeOverdue =
      req.query.includeOverdue !== undefined
        ? String(req.query.includeOverdue).toLowerCase() !== 'false'
        : true;

    const data = await taskService.getUpcomingDeadlines(userId, {
      range,
      hours,
      days,
      includeOverdue,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  });

  createReminder = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const taskId = parseBigIntParam(req.params.taskId, 'taskId');

    const created = await taskService.createReminder(userId, taskId, req.body);
    return res.status(201).json({
      success: true,
      message: 'Đã cài đặt nhắc nhở cho nhiệm vụ.',
      data: created,
    });
  });

  updateReminder = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const reminderId = parseBigIntParam(req.params.reminderId, 'reminderId');

    const updated = await taskService.updateReminder(userId, reminderId, req.body);
    return res.status(200).json({
      success: true,
      message: 'Đã cập nhật nhắc nhở.',
      data: updated,
    });
  });

  deleteReminder = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const reminderId = parseBigIntParam(req.params.reminderId, 'reminderId');

    await taskService.deleteReminder(userId, reminderId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa nhắc nhở.',
    });
  });

  getProductivityAnalytics = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
      const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
      const days =
        req.query.days !== undefined && String(req.query.days).trim() !== ''
          ? Math.max(1, Math.min(365, Number(req.query.days)))
          : undefined;
      if (days !== undefined && Number.isNaN(days)) {
        throw new AppError(400, 'ERR_VALIDATION', 'Tham số days không hợp lệ.');
      }

      const courseId =
        req.query.courseId !== undefined && String(req.query.courseId).trim() !== ''
          ? parseBigIntParam(String(req.query.courseId), 'courseId')
          : undefined;

      const analytics = await taskService.getProductivityAnalytics(userId, {
        startDate,
        endDate,
        days,
        courseId,
      });

      return res.status(200).json({
        success: true,
        data: analytics,
      });
    }
  );
}

export const taskController = new TaskController();
