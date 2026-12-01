import { Request, Response } from 'express';
import { asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { internalAcademicService } from '../services/internal.service';
import { ApiResponse } from '../types';

export class InternalAcademicController {
  /**
   * GET /internal/academic/users/:userId/schedule
   * Query tùy chọn: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&semesterId=...
   */
  getUserSchedule = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');
    const semesterId =
      req.query.semesterId !== undefined && String(req.query.semesterId).trim() !== ''
        ? parseBigIntParam(String(req.query.semesterId), 'semesterId')
        : undefined;

    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;

    const data = await internalAcademicService.getUserSchedule(userId, {
      startDate,
      endDate,
      semesterId,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  });

  /**
   * GET /internal/academic/users/:userId/performance-summary
   */
  getUserPerformanceSummary = asyncHandler(
    async (req: Request, res: Response<ApiResponse>) => {
      const userId = parseBigIntParam(req.params.userId, 'userId');

      const data = await internalAcademicService.getUserPerformanceSummary(userId);
      return res.status(200).json({
        success: true,
        data,
      });
    }
  );

  /**
   * GET /internal/academic/users/:userId/knowledge-snapshot
   * Phục vụ ai-assistant-service lập chỉ mục Embedding RAG cho Niên giám, Học kỳ & Môn học (Điểm số)
   */
  getUserKnowledgeSnapshot = asyncHandler(
    async (req: Request, res: Response<ApiResponse>) => {
      const userId = parseBigIntParam(req.params.userId, 'userId');

      const data = await internalAcademicService.getUserKnowledgeSnapshot(userId);
      return res.status(200).json({
        success: true,
        data,
      });
    }
  );

  /**
   * GET /internal/academic/materials/:materialId/content
   * Query tùy chọn: ?userId=... (kiểm tra quyền sở hữu khi service gọi kèm userId)
   */
  getMaterialContent = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const materialId = parseBigIntParam(req.params.materialId, 'materialId');
    const ownerUserIdFilter =
      req.query.userId !== undefined && String(req.query.userId).trim() !== ''
        ? parseBigIntParam(String(req.query.userId), 'userId')
        : undefined;

    const data = await internalAcademicService.getMaterialContent(
      materialId,
      ownerUserIdFilter
    );

    return res.status(200).json({
      success: true,
      data,
    });
  });
}

export const internalAcademicController = new InternalAcademicController();
