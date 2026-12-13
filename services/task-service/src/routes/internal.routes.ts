import { timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import { env } from '../config/env';
import {
  bulkCreateTasksSchema,
  internalTaskController,
} from '../controllers/internal.controller';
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

router.get('/users/:userId/workload', internalTaskController.getUserWorkload);
router.post('/bulk-create', validate(bulkCreateTasksSchema), internalTaskController.bulkCreateTasks);
router.delete('/users/:userId/data', requireInternalToken, internalTaskController.deleteUserData);

export default router;
