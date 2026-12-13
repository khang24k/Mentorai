import { Response } from 'express';
import Joi from 'joi';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { aiSyncService } from '../services/ai-sync.service';
import { gradeService } from '../services/grade.service';
import { ApiResponse, AuthRequest } from '../types';

const gradeComponentItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).required(),
  weightPercent: Joi.number().min(0).max(100).default(0).optional(),
  score: Joi.number().min(0).max(10).allow(null).optional(),
  scores: Joi.array().items(Joi.number().min(0).max(10)).max(30).optional(),
  isFinalExam: Joi.boolean().default(false),
  sortOrder: Joi.number().integer().min(1).optional(),
  notes: Joi.string().trim().max(255).allow('', null).optional(),
});

const gradeScorePatchSchema = Joi.object({
  componentId: Joi.alternatives().try(Joi.string().pattern(/^\d+$/), Joi.number().integer().positive()).optional(),
  id: Joi.alternatives().try(Joi.string().pattern(/^\d+$/), Joi.number().integer().positive()).optional(),
  name: Joi.string().trim().min(1).max(100).optional(),
  score: Joi.number().min(0).max(10).allow(null).required(),
}).or('componentId', 'id', 'name');

export const updateCourseGradesSchema = Joi.object({
  components: Joi.array().items(gradeComponentItemSchema).optional(),
  preset: Joi.string().valid('THEORY_ONLY', 'THEORY_PRACTICE').optional(),
  scores: Joi.array().items(gradeScorePatchSchema).min(1).optional(),
  manualFinalScore10: Joi.number().min(0).max(10).allow(null).optional(),
  targetLetterGrade: Joi.string().trim().max(5).allow('', null).optional(),
}).or('components', 'preset', 'scores', 'manualFinalScore10', 'targetLetterGrade');

export class GradeController {
  /**
   * GET /api/v1/academic/courses/:courseId/grades
   */
  getCourseGrades = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const courseId = parseBigIntParam(req.params.courseId, 'courseId');

    const data = await gradeService.getCourseGrades(userId, courseId);
    return res.status(200).json({
      success: true,
      data,
    });
  });

  /**
   * PUT /api/v1/academic/courses/:courseId/grades
   */
  updateCourseGrades = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const courseId = parseBigIntParam(req.params.courseId, 'courseId');

    const data = await gradeService.updateCourseGrades(userId, courseId, req.body);
    aiSyncService.notifyAcademicChanged(userId, 'grades_updated');
    return res.status(200).json({
      success: true,
      message: 'Cập nhật bảng điểm môn học thành công.',
      data,
    });
  });

  /**
   * GET /api/v1/academic/semesters/:semesterId/gpa
   * Hỗ trợ query ?targetGpa4=3.2 để giả lập dự phóng điểm kỳ
   */
  getSemesterGpa = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const semesterId = parseBigIntParam(req.params.semesterId, 'semesterId');

    let targetGpa4Override: number | null | undefined = undefined;
    if (req.query.targetGpa4 !== undefined && String(req.query.targetGpa4).trim() !== '') {
      const parsed = Number(req.query.targetGpa4);
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 4) {
        throw new AppError(
          400,
          'ERR_VALIDATION',
          'Tham số targetGpa4 phải là số trong khoảng từ 0.00 đến 4.00.'
        );
      }
      targetGpa4Override = parsed;
    }

    const data = await gradeService.getSemesterGpa(userId, semesterId, targetGpa4Override);
    return res.status(200).json({
      success: true,
      data,
    });
  });

  /**
   * GET /api/v1/academic/analytics/gpa-trends
   */
  getGpaTrends = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const data = await gradeService.getGpaTrends(userId);
    return res.status(200).json({
      success: true,
      data,
    });
  });
}

export const gradeController = new GradeController();

