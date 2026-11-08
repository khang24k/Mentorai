import { Request, Response } from 'express';
import { parseBigIntParam } from '../middlewares/auth.middleware';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { internalAcademicService } from '../services/internal.service';
import { ApiResponse } from '../types';

export class InternalAcademicController {
  /**
   * GET /internal/academic/users/:userId/schedule
   * Query tùy chọn: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&semesterId=...
   */
  getUserSchedule = asyncHandler(async (req: Request, res: Response<ApiResponse>) => {
    let userId: bigint;
    try {
      userId = parseBigIntParam(req.params.userId, 'userId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'userId không hợp lệ.');
    }

    let semesterId: bigint | undefined;
    if (req.query.semesterId !== undefined && String(req.query.semesterId).trim() !== '') {
      try {
        semesterId = parseBigIntParam(String(req.query.semesterId), 'semesterId');
      } catch (_e) {
        throw new AppError(400, 'ERR_VALIDATION', 'semesterId không hợp lệ.');
      }
    }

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
      let userId: bigint;
      try {
        userId = parseBigIntParam(req.params.userId, 'userId');
      } catch (_e) {
        throw new AppError(400, 'ERR_VALIDATION', 'userId không hợp lệ.');
      }

      const data = await internalAcademicService.getUserPerformanceSummary(userId);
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
    let materialId: bigint;
    try {
      materialId = parseBigIntParam(req.params.materialId, 'materialId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'materialId không hợp lệ.');
    }

    let ownerUserIdFilter: bigint | undefined;
    if (req.query.userId !== undefined && String(req.query.userId).trim() !== '') {
      try {
        ownerUserIdFilter = parseBigIntParam(String(req.query.userId), 'userId');
      } catch (_e) {
        throw new AppError(400, 'ERR_VALIDATION', 'userId không hợp lệ.');
      }
    }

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

