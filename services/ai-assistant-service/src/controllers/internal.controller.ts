import { Request, Response } from 'express';
import { asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { ragService } from '../services/rag.service';
import { ApiResponse } from '../types';

export class InternalAiController {
  /**
   * POST /internal/ai/users/:userId/knowledge-sync
   */
  triggerAcademicKnowledgeSync = asyncHandler(
    async (req: Request, res: Response<ApiResponse>) => {
      const userId = parseBigIntParam(req.params.userId, 'userId');
      const force = Boolean(req.body?.force);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;

      const data = ragService.scheduleAcademicKnowledgeSync(userId, { force, reason });

      return res.status(202).json({
        success: true,
        message: 'Đã lên lịch đồng bộ tự động tri thức RAG học vụ.',
        data,
      });
    }
  );

  /**
   * POST /internal/ai/users/:userId/materials/:materialId/sync
   */
  triggerMaterialSync = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');
    const materialId = parseBigIntParam(req.params.materialId, 'materialId');

    ragService.scheduleMaterialIndex(userId, materialId);

    return res.status(202).json({
      success: true,
      message: 'Đã lên lịch lập chỉ mục tự động tài liệu môn học.',
      data: {
        scheduled: true,
        userId: userId.toString(),
        materialId: materialId.toString(),
      },
    });
  });

  /**
   * DELETE /internal/ai/users/:userId/materials/:materialId/chunks
   */
  deleteMaterialChunks = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');
    const materialId = parseBigIntParam(req.params.materialId, 'materialId');

    const data = await ragService.deleteMaterialChunks(userId, materialId);

    return res.status(200).json({
      success: true,
      data,
    });
  });

  /**
   * DELETE /internal/ai/users/:userId/courses/:courseId/chunks
   */
  deleteCourseChunks = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');
    const courseId = parseBigIntParam(req.params.courseId, 'courseId');

    const data = await ragService.deleteCourseMaterialChunks(userId, courseId);

    return res.status(200).json({
      success: true,
      data,
    });
  });

  /**
   * DELETE /internal/ai/users/:userId/data
   */
  deleteUserData = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    const userId = parseBigIntParam(req.params.userId, 'userId');

    const data = await ragService.deleteAllUserData(userId);

    return res.status(200).json({
      success: true,
      message: 'Đã xóa toàn bộ dữ liệu AI của người dùng.',
      data,
    });
  });
}

export const internalAiController = new InternalAiController();
