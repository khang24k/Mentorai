import { Response } from 'express';
import Joi from 'joi';
import { asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { aiFeaturesService } from '../services/ai-features.service';
import { aiKeyPoolService } from '../services/ai-key-pool.service';
import { conversationService } from '../services/conversation.service';
import { openRouterService } from '../services/openrouter.service';
import { ragService } from '../services/rag.service';
import { ApiResponse, AuthRequest } from '../types';

const optionalIdSchema = Joi.alternatives()
  .try(Joi.string().trim().pattern(/^\d+$/), Joi.number().integer().positive())
  .allow(null, '')
  .optional();

export const createConversationSchema = Joi.object({
  courseId: optionalIdSchema,
  courseName: Joi.string().trim().max(255).allow('', null).optional(),
  title: Joi.string().trim().max(255).allow('', null).optional(),
});

export const sendMessageSchema = Joi.object({
  content: Joi.string().trim().min(1).max(8000).required(),
  materialIds: Joi.array()
    .items(Joi.alternatives().try(Joi.string().trim().pattern(/^\d+$/), Joi.number().integer().positive()))
    .max(10)
    .optional(),
  stream: Joi.boolean().optional(),
});

export const taskBreakdownSchema = Joi.object({
  goal: Joi.string().trim().min(3).max(2000).required(),
  courseId: optionalIdSchema,
  courseName: Joi.string().trim().max(255).allow('', null).optional(),
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  targetDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dailyHoursBudget: Joi.number().min(0.5).max(16).optional(),
  contextNotes: Joi.string().trim().max(2000).allow('', null).optional(),
});

export const applyTaskBreakdownSchema = Joi.object({
  proposalId: optionalIdSchema,
  source: Joi.string().valid('AI_BREAKDOWN', 'AI_SCHEDULE').optional(),
  tasks: Joi.array()
    .items(
      Joi.object({
        courseId: optionalIdSchema,
        courseName: Joi.string().trim().max(255).allow('', null).optional(),
        title: Joi.string().trim().min(1).max(255).required(),
        description: Joi.string().allow('', null).optional(),
        status: Joi.string().valid('TODO', 'IN_PROGRESS', 'DONE').optional(),
        priority: Joi.string().valid('LOW', 'MEDIUM', 'HIGH').optional(),
        dueDate: Joi.date().iso().allow(null).optional(),
        scheduledStart: Joi.date().iso().allow(null).optional(),
        scheduledEnd: Joi.date().iso().allow(null).optional(),
        estimatedMinutes: Joi.number().integer().min(1).max(14400).allow(null).optional(),
        source: Joi.string().valid('MANUAL', 'AI_BREAKDOWN', 'AI_SCHEDULE').optional(),
        sortOrder: Joi.number().integer().min(0).optional(),
      })
    )
    .max(100)
    .optional(),
}).or('proposalId', 'tasks');

export const scheduleOptimizerSchema = Joi.object({
  startDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dailyStartTime: Joi.string().pattern(/^\d{2}:\d{2}$/).optional(),
  dailyEndTime: Joi.string().pattern(/^\d{2}:\d{2}$/).optional(),
  preferredSessionMinutes: Joi.number().integer().min(25).max(180).optional(),
  breakMinutes: Joi.number().integer().min(0).max(60).optional(),
  maxSessionsPerDay: Joi.number().integer().min(1).max(8).optional(),
  autoApply: Joi.boolean().optional(),
});

export const academicAdvisorSchema = Joi.object({
  focusQuestion: Joi.string().trim().max(1000).allow('', null).optional(),
  targetCpa4: Joi.number().min(0).max(4).optional(),
});

export const summarizeMaterialSchema = Joi.object({
  length: Joi.string().valid('short', 'medium', 'detailed').optional(),
  language: Joi.string().valid('vi', 'en').optional(),
  forceRefresh: Joi.boolean().optional(),
});

export const generateQuizzesSchema = Joi.object({
  questionCount: Joi.number().integer().min(1).max(20).optional(),
  quizType: Joi.string().valid('MULTIPLE_CHOICE', 'FLASHCARD', 'MIXED').optional(),
  difficulty: Joi.string().valid('EASY', 'MEDIUM', 'HARD').optional(),
  forceRefresh: Joi.boolean().optional(),
});

export const syncKnowledgeSchema = Joi.object({
  force: Joi.boolean().optional(),
});

export const testApiKeysSchema = Joi.object({
  keyId: Joi.string().trim().max(64).optional(),
});

export const toggleApiKeySchema = Joi.object({
  enabled: Joi.boolean().required(),
});

export class AiController {
  listConversations = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const courseId =
      req.query.courseId !== undefined && String(req.query.courseId).trim() !== ''
        ? parseBigIntParam(String(req.query.courseId), 'courseId')
        : undefined;
    const limit =
      req.query.limit !== undefined && String(req.query.limit).trim() !== ''
        ? Math.max(1, Math.min(100, Number(req.query.limit) || 30))
        : 30;

    const data = await conversationService.listConversations(userId, { courseId, limit });
    return res.status(200).json({ success: true, data });
  });

  createConversation = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const courseId =
      req.body.courseId !== undefined &&
      req.body.courseId !== null &&
      String(req.body.courseId).trim() !== ''
        ? parseBigIntParam(String(req.body.courseId), 'courseId')
        : null;

    const data = await conversationService.createConversation(userId, {
      courseId,
      courseName: req.body.courseName,
      title: req.body.title,
    });
    return res.status(201).json({
      success: true,
      message: 'Tạo phiên hội thoại AI thành công.',
      data,
    });
  });

  getConversationMessages = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      const conversationId = parseBigIntParam(req.params.conversationId, 'conversationId');
      const data = await conversationService.getConversationMessages(userId, conversationId);
      return res.status(200).json({ success: true, data });
    }
  );

  sendMessage = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const conversationId = parseBigIntParam(req.params.conversationId, 'conversationId');

    const materialIds: bigint[] = Array.isArray(req.body.materialIds)
      ? req.body.materialIds.map((id: any) => parseBigIntParam(String(id), 'materialId'))
      : [];

    const wantsStream =
      req.body.stream === true ||
      req.query.stream === 'true' ||
      Boolean(req.headers.accept && req.headers.accept.includes('text/event-stream'));

    const result = await conversationService.sendMessage({
      userId,
      conversationId,
      content: req.body.content,
      materialIds,
      stream: wantsStream,
      res: wantsStream ? res : undefined,
    });

    if (wantsStream) {
      return;
    }

    return res.status(200).json({
      success: true,
      data: result,
    });
  });

  deleteConversation = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const conversationId = parseBigIntParam(req.params.conversationId, 'conversationId');
    const data = await conversationService.deleteConversation(userId, conversationId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa cuộc hội thoại.',
      data,
    });
  });

  taskBreakdown = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const courseId =
      req.body.courseId !== undefined &&
      req.body.courseId !== null &&
      String(req.body.courseId).trim() !== ''
        ? parseBigIntParam(String(req.body.courseId), 'courseId')
        : null;

    const data = await aiFeaturesService.taskBreakdown(userId, {
      ...req.body,
      courseId,
    });
    return res.status(200).json({ success: true, data });
  });

  applyTaskBreakdown = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const proposalId =
      req.body.proposalId !== undefined &&
      req.body.proposalId !== null &&
      String(req.body.proposalId).trim() !== ''
        ? parseBigIntParam(String(req.body.proposalId), 'proposalId')
        : undefined;

    const data = await aiFeaturesService.applyTaskBreakdown(userId, {
      proposalId,
      tasks: req.body.tasks,
      source: req.body.source,
    });
    return res.status(201).json({
      success: true,
      message: `Đã áp dụng ${data.createdCount} công việc vào danh sách task.`,
      data,
    });
  });

  scheduleOptimizer = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const data = await aiFeaturesService.optimizeSchedule(userId, req.body);
    return res.status(200).json({ success: true, data });
  });

  academicAdvisor = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const data = await aiFeaturesService.academicAdvisor(userId, req.body);
    return res.status(200).json({ success: true, data });
  });

  summarizeMaterial = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const materialId = parseBigIntParam(req.params.materialId, 'materialId');
    const data = await aiFeaturesService.summarizeMaterial(userId, materialId, req.body);
    return res.status(200).json({ success: true, data });
  });

  generateMaterialQuizzes = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      const materialId = parseBigIntParam(req.params.materialId, 'materialId');
      const data = await aiFeaturesService.generateMaterialQuizzes(userId, materialId, req.body);
      return res.status(200).json({ success: true, data });
    }
  );

  getKnowledgeStatus = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const data = await ragService.getAcademicKnowledgeStatus(userId);
    return res.status(200).json({ success: true, data });
  });

  syncAcademicKnowledge = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const force = Boolean(req.body?.force);
    const data = await ragService.syncAcademicKnowledge(userId, force);
    return res.status(200).json({
      success: true,
      message: `Đã đồng bộ ${data.totalDocs} mục tri thức học vụ (cập nhật embedding ${data.embeddedOrUpdatedCount} mục).`,
      data,
    });
  });

  getAdminKeysStatus = asyncHandler(async (_req: AuthRequest, res: Response<ApiResponse>) => {
    const data = aiKeyPoolService.getStatusSnapshot();
    return res.status(200).json({ success: true, data });
  });

  testAdminKeys = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const keyId = typeof req.body?.keyId === 'string' && req.body.keyId.trim() ? req.body.keyId.trim() : undefined;
    const data = await openRouterService.testApiKey(keyId);
    const passed = data.results.filter((r) => r.ok).length;
    return res.status(200).json({
      success: true,
      message: `Đã kiểm tra ${data.results.length} API key (${passed}/${data.results.length} hoạt động bình thường).`,
      data,
    });
  });

  resetAdminKey = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const key = aiKeyPoolService.resetKey(req.params.keyId);
    return res.status(200).json({
      success: true,
      message: `Đã đặt lại trạng thái cho ${key.label}.`,
      data: {
        key,
        status: aiKeyPoolService.getStatusSnapshot(),
      },
    });
  });

  toggleAdminKey = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const enabled = Boolean(req.body.enabled);
    const key = aiKeyPoolService.setKeyEnabled(req.params.keyId, enabled);
    return res.status(200).json({
      success: true,
      message: enabled ? `Đã bật ${key.label}.` : `Đã tạm tắt ${key.label}.`,
      data: {
        key,
        status: aiKeyPoolService.getStatusSnapshot(),
      },
    });
  });
}

export const aiController = new AiController();
