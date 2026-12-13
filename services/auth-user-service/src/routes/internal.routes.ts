import { Router, Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'crypto';
import Joi from 'joi';
import { env } from '../config/env';
import { InternalController } from '../controllers/internal.controller';
import { validate } from '../middlewares/validation.middleware';

const router = Router();

const requireInternalToken = (req: Request, res: Response, next: NextFunction) => {
  const provided = req.header('x-internal-service-token') || '';
  const configured = env.INTERNAL_SERVICE_TOKEN;
  const providedBytes = Buffer.from(provided);
  const configuredBytes = Buffer.from(configured);
  if (
    !configured ||
    providedBytes.length !== configuredBytes.length ||
    !timingSafeEqual(providedBytes, configuredBytes)
  ) {
    res.status(configured ? 401 : 503).json({
      success: false,
      error: {
        code: configured ? 'ERR_INTERNAL_UNAUTHORIZED' : 'ERR_INTERNAL_NOT_CONFIGURED',
        message: 'Internal service authentication failed.',
      },
    });
    return;
  }
  next();
};

const taskReminderSchema = Joi.object({
  userId: Joi.string().pattern(/^\d+$/).required(),
  taskTitle: Joi.string().trim().min(1).max(255).required(),
  remindAt: Joi.date().iso().required(),
  dueDate: Joi.date().iso().allow(null).optional(),
  message: Joi.string().trim().max(255).allow(null, '').optional(),
});

const verifyPasswordSchema = Joi.object({
  userId: Joi.string().pattern(/^\d+$/).required(),
  password: Joi.string().min(1).max(128).required(),
});

router.post(
  '/task-reminders/email',
  requireInternalToken,
  validate(taskReminderSchema),
  InternalController.sendTaskReminder
);

router.post(
  '/auth/verify-password',
  requireInternalToken,
  validate(verifyPasswordSchema),
  InternalController.verifyPassword
);

export default router;
