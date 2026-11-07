import { Response } from 'express';
import Joi from 'joi';
import { parseBigIntParam } from '../middlewares/auth.middleware';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { EnrollCourseItemInput, semesterService } from '../services/semester.service';
import { ApiResponse, AuthRequest } from '../types';

export const createSemesterSchema = Joi.object({
  name: Joi.string().trim().max(150).required(),
  academicYear: Joi.string().trim().max(30).allow('', null).optional(),
  termOrder: Joi.number().integer().min(1).max(50).optional(),
  startDate: Joi.date().iso().allow(null).optional(),
  endDate: Joi.date().iso().allow(null).optional(),
  status: Joi.string().valid('PLANNED', 'ONGOING', 'COMPLETED').default('PLANNED'),
  targetGpa4: Joi.number().min(0).max(4).allow(null).optional(),
  notes: Joi.string().allow('', null).optional(),
});

export const updateSemesterSchema = Joi.object({
  name: Joi.string().trim().max(150).optional(),
  academicYear: Joi.string().trim().max(30).allow('', null).optional(),
  termOrder: Joi.number().integer().min(1).max(50).optional(),
  startDate: Joi.date().iso().allow(null).optional(),
  endDate: Joi.date().iso().allow(null).optional(),
  status: Joi.string().valid('PLANNED', 'ONGOING', 'COMPLETED').optional(),
  targetGpa4: Joi.number().min(0).max(4).allow(null).optional(),
  notes: Joi.string().allow('', null).optional(),
}).min(1);

const enrollSingleItemSchema = Joi.object({
  curriculumCourseId: Joi.alternatives()
    .try(Joi.string().pattern(/^\d+$/), Joi.number().integer().positive())
    .optional(),
  subjectCode: Joi.string().trim().max(50).optional(),
  classCode: Joi.string().trim().max(80).allow('', null).optional(),
  name: Joi.string().trim().max(255).optional(),
  credits: Joi.number().integer().min(0).max(30).optional(),
  theoryPeriods: Joi.number().integer().min(0).optional(),
  practicePeriods: Joi.number().integer().min(0).optional(),
  isConditional: Joi.boolean().optional(),
  instructorName: Joi.string().trim().max(150).allow('', null).optional(),
  instructorEmail: Joi.string().email().allow('', null).optional(),
  roomDefault: Joi.string().trim().max(100).allow('', null).optional(),
  colorCode: Joi.string().trim().max(20).optional(),
  status: Joi.string()
    .valid('PLANNED', 'IN_PROGRESS', 'PASSED', 'FAILED', 'WITHDRAWN')
    .optional(),
  finalScore10: Joi.number().min(0).max(10).allow(null).optional(),
  targetLetterGrade: Joi.string().trim().max(5).allow('', null).optional(),
});

export const enrollSemesterCoursesSchema = Joi.alternatives().try(
  // Cách 1: Đăng ký hàng loạt { courses: [...], ignorePrerequisites?: boolean }
  Joi.object({
    courses: Joi.array().items(enrollSingleItemSchema).min(1).required(),
    ignorePrerequisites: Joi.boolean().default(false),
  }),
  // Cách 2: Đăng ký 1 môn trực tiếp ở top-level kèm ignorePrerequisites tùy chọn
  enrollSingleItemSchema.keys({
    ignorePrerequisites: Joi.boolean().default(false),
  })
);

export class SemesterController {
  /**
   * GET /api/v1/academic/semesters
   */
  listSemesters = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const semesters = await semesterService.listSemesters(userId);
    return res.status(200).json({
      success: true,
      data: semesters,
    });
  });

  /**
   * POST /api/v1/academic/semesters
   */
  createSemester = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const created = await semesterService.createSemester(userId, req.body);
    return res.status(201).json({
      success: true,
      message: 'Tạo học kỳ mới thành công.',
      data: created,
    });
  });

  /**
   * PUT /api/v1/academic/semesters/:semesterId
   */
  updateSemester = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let semesterId: bigint;
    try {
      semesterId = parseBigIntParam(req.params.semesterId, 'semesterId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'semesterId không hợp lệ.');
    }

    const updated = await semesterService.updateSemester(userId, semesterId, req.body);
    return res.status(200).json({
      success: true,
      message: 'Cập nhật học kỳ thành công.',
      data: updated,
    });
  });

  /**
   * DELETE /api/v1/academic/semesters/:semesterId
   */
  deleteSemester = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let semesterId: bigint;
    try {
      semesterId = parseBigIntParam(req.params.semesterId, 'semesterId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'semesterId không hợp lệ.');
    }

    await semesterService.deleteSemester(userId, semesterId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa học kỳ thành công.',
    });
  });

  /**
   * POST /api/v1/academic/semesters/:semesterId/courses
   */
  enrollCourses = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let semesterId: bigint;
    try {
      semesterId = parseBigIntParam(req.params.semesterId, 'semesterId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'semesterId không hợp lệ.');
    }

    const body = req.body;
    const items: EnrollCourseItemInput[] = Array.isArray(body.courses)
      ? body.courses
      : [body];
    const ignorePrerequisites = Boolean(body.ignorePrerequisites);

    const result = await semesterService.enrollCoursesToSemester(userId, semesterId, {
      items,
      ignorePrerequisites,
    });

    return res.status(201).json({
      success: true,
      message:
        result.warnings.length > 0
          ? 'Đã đăng ký môn học vào học kỳ (có bỏ qua cảnh báo điều kiện học phần).'
          : 'Phân bổ môn học vào học kỳ thành công.',
      data: result,
    });
  });
}

export const semesterController = new SemesterController();

