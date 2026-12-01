import { Router } from 'express';
import { internalAiController } from '../controllers/internal.controller';

const router = Router();

/**
 * Internal APIs giữa các Microservices (không gắn authMiddleware X-User-Id,
 * mạng nội bộ Docker/Kubernetes và api-gateway chịu trách nhiệm chặn truy cập từ bên ngoài).
 */
router.post('/users/:userId/knowledge-sync', internalAiController.triggerAcademicKnowledgeSync);
router.post('/users/:userId/materials/:materialId/sync', internalAiController.triggerMaterialSync);
router.delete('/users/:userId/materials/:materialId/chunks', internalAiController.deleteMaterialChunks);
router.delete('/users/:userId/courses/:courseId/chunks', internalAiController.deleteCourseChunks);

export default router;
