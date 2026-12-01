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
} from '../controllers/ai.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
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

export default router;
