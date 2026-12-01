import { Router } from 'express';
import { internalAcademicController } from '../controllers/internal.controller';

const router = Router();

/**
 * Internal APIs giữa các Microservices (không gắn authMiddleware X-User-Id,
 * mạng nội bộ Docker/Kubernetes và api-gateway chịu trách nhiệm chặn truy cập từ bên ngoài).
 */
router.get('/users/:userId/schedule', internalAcademicController.getUserSchedule);
router.get(
  '/users/:userId/performance-summary',
  internalAcademicController.getUserPerformanceSummary
);
router.get(
  '/users/:userId/knowledge-snapshot',
  internalAcademicController.getUserKnowledgeSnapshot
);
router.get('/materials/:materialId/content', internalAcademicController.getMaterialContent);

export default router;

