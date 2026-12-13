import { timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import { env } from '../config/env';
import { internalAiController } from '../controllers/internal.controller';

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

/**
 * Internal APIs giữa các Microservices (không gắn authMiddleware X-User-Id,
 * mạng nội bộ Docker/Kubernetes và api-gateway chịu trách nhiệm chặn truy cập từ bên ngoài).
 */
router.post('/users/:userId/knowledge-sync', internalAiController.triggerAcademicKnowledgeSync);
router.post('/users/:userId/materials/:materialId/sync', internalAiController.triggerMaterialSync);
router.delete('/users/:userId/materials/:materialId/chunks', internalAiController.deleteMaterialChunks);
router.delete('/users/:userId/courses/:courseId/chunks', internalAiController.deleteCourseChunks);
router.delete('/users/:userId/data', requireInternalToken, internalAiController.deleteUserData);

export default router;
