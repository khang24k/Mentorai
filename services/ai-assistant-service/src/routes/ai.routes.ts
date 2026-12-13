import { Router } from 'express';
import {
  academicAdvisorSchema,
  aiController,
  applyTaskBreakdownSchema,
  createConversationSchema,
  generateQuizzesSchema,
  scheduleOptimizerSchema,
  sendMessageSchema,
  summarizeMaterialSchema,
  syncKnowledgeSchema,
  taskBreakdownSchema,
  testApiKeysSchema,
  toggleApiKeySchema,
} from '../controllers/ai.controller';
import { authMiddleware, requireAdmin } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';

const router = Router();

router.use(authMiddleware);

// Nhóm API Hội thoại & Hỏi đáp (hỗ trợ SSE Streaming)
router.get('/conversations', aiController.listConversations);
router.post('/conversations', validate(createConversationSchema), aiController.createConversation);
router.get('/conversations/:conversationId/messages', aiController.getConversationMessages);
router.post(
  '/conversations/:conversationId/messages',
  validate(sendMessageSchema),
  aiController.sendMessage
);
router.delete('/conversations/:conversationId', aiController.deleteConversation);

// Nhóm API Tính năng AI Chuyên biệt
router.post('/task-breakdown', validate(taskBreakdownSchema), aiController.taskBreakdown);
router.post(
  '/task-breakdown/apply',
  validate(applyTaskBreakdownSchema),
  aiController.applyTaskBreakdown
);
router.post('/schedule-optimizer', validate(scheduleOptimizerSchema), aiController.scheduleOptimizer);
router.post('/academic-advisor', validate(academicAdvisorSchema), aiController.academicAdvisor);
router.post(
  '/materials/:materialId/summarize',
  validate(summarizeMaterialSchema),
  aiController.summarizeMaterial
);
router.post(
  '/materials/:materialId/quizzes',
  validate(generateQuizzesSchema),
  aiController.generateMaterialQuizzes
);

// Nhóm API Embedding & Đồng bộ tri thức Niên giám, Học kỳ, Môn học (Điểm số)
router.get('/knowledge/status', aiController.getKnowledgeStatus);
router.post('/knowledge/sync', validate(syncKnowledgeSchema), aiController.syncAcademicKnowledge);

// Nhóm API Quản trị giám sát API Key AI (chỉ ADMIN)
router.get('/admin/keys/status', requireAdmin, aiController.getAdminKeysStatus);
router.post(
  '/admin/keys/test',
  requireAdmin,
  validate(testApiKeysSchema),
  aiController.testAdminKeys
);
router.post('/admin/keys/:keyId/reset', requireAdmin, aiController.resetAdminKey);
router.patch(
  '/admin/keys/:keyId/toggle',
  requireAdmin,
  validate(toggleApiKeySchema),
  aiController.toggleAdminKey
);

export default router;
