import { Request, Response } from 'express';
import Joi from 'joi';
import { TaskSource } from '../generated/client';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { internalTaskService } from '../services/internal.service';
import { ApiResponse } from '../types';

const optionalIdSchema = Joi.alternatives()
  .try(Joi.string().trim().pattern(/^\d+$/), Joi.number().integer().positive())
  .allow(null, '')
  .optional();

const bulkTaskItemSchema = Joi.object({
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
  source: Joi.string().valid('MANUAL', 'AI_BREAKDOWN', 'AI_SCHEDULE').optional(),
  sortOrder: Joi.number().integer().min(0).optional(),
  reminders: Joi.array()
    .items(
      Joi.object({
        remindAt: Joi.date().iso().optional(),
        offsetMinutes: Joi.number().integer().min(0).max(525600).optional(),
        channel: Joi.string().valid('IN_APP', 'EMAIL', 'PUSH').default('IN_APP'),
        message: Joi.string().trim().max(255).allow('', null).optional(),
        isEnabled: Joi.boolean().default(true),
      }).or('remindAt', 'offsetMinutes')
    )
    .max(5)
    .optional(),
});

export const bulkCreateTasksSchema = Joi.object({
  userId: Joi.alternatives()
    .try(Joi.string().trim().pattern(/^\d+$/), Joi.number().integer().positive())
    .required(),
  source: Joi.string()
    .valid('MANUAL', 'AI_BREAKDOWN', 'AI_SCHEDULE')
    .default('AI_BREAKDOWN'),
  tasks: Joi.array().items(bulkTaskItemSchema).min(1).max(100).required(),
});

export class InternalTaskController {
  /**
   * GET /internal/tasks/users/:userId/workload
   */
  getUserWorkload = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');
    const days =
      req.query.days !== undefined && String(req.query.days).trim() !== ''
        ? Math.max(1, Math.min(90, Number(req.query.days)))
        : 14;
    if (Number.isNaN(days)) {
      throw new AppError(400, 'ERR_VALIDATION', 'Tham số days không hợp lệ.');
    }

    const data = await internalTaskService.getUserWorkload(userId, days);
    return res.status(200).json({
      success: true,
      data,
    });
  });

  /**
   * POST /internal/tasks/bulk-create
   */
  bulkCreateTasks = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(String(req.body.userId), 'userId');
    const source = (req.body.source || 'AI_BREAKDOWN') as TaskSource;

    const data = await internalTaskService.bulkCreateTasks(userId, req.body.tasks, source);
    return res.status(201).json({
      success: true,
      message: `Đã tạo ${data.createdCount} nhiệm vụ mới.`,
      data,
    });
  });

  /**
   * DELETE /internal/tasks/users/:userId/data
   */
  deleteUserData = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');
    const data = await internalTaskService.deleteUserData(userId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa toàn bộ dữ liệu công việc của người dùng.',
      data,
    });
  });
}

export const internalTaskController = new InternalTaskController();
