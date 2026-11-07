import fs from 'fs';
import { Response } from 'express';
import Joi from 'joi';
import { CourseStatus, MaterialType } from '../generated/client';
import { parseBigIntParam } from '../middlewares/auth.middleware';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { courseService } from '../services/course.service';
import { materialService } from '../services/material.service';
import { ApiResponse, AuthRequest } from '../types';

const VALID_COURSE_STATUSES = new Set<string>([
  'PLANNED',
  'IN_PROGRESS',
  'PASSED',
  'FAILED',
  'WITHDRAWN',
]);

const scheduleItemSchema = Joi.object({
  sessionType: Joi.string().valid('THEORY', 'PRACTICE', 'OTHER').default('THEORY'),
  dayOfWeek: Joi.number().integer().min(1).max(7).required(), // 1 = Thứ 2 .. 7 = Chủ nhật
  startTime: Joi.string()
    .trim()
    .pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  endTime: Joi.string()
    .trim()
    .pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  startPeriod: Joi.number().integer().min(1).max(15).allow(null).optional(),
  endPeriod: Joi.number().integer().min(1).max(15).allow(null).optional(),
  room: Joi.string().trim().max(100).allow('', null).optional(),
  instructor: Joi.string().trim().max(150).allow('', null).optional(),
  startDate: Joi.date().iso().allow(null).optional(),
  endDate: Joi.date().iso().allow(null).optional(),
  weekInterval: Joi.number().integer().min(1).max(4).default(1),
  excludedDates: Joi.array()
    .items(Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
});

export const updateCourseSchema = Joi.object({
  subjectCode: Joi.string().trim().max(50).allow('', null).optional(),
  classCode: Joi.string().trim().max(80).allow('', null).optional(),
  name: Joi.string().trim().max(255).optional(),
  credits: Joi.number().integer().min(0).max(30).optional(),
  theoryPeriods: Joi.number().integer().min(0).optional(),
  practicePeriods: Joi.number().integer().min(0).optional(),
  isConditional: Joi.boolean().optional(),
  instructorName: Joi.string().trim().max(150).allow('', null).optional(),
  instructorEmail: Joi.string().email().allow('', null).optional(),
  roomDefault: Joi.string().trim().max(100).allow('', null).optional(),
  syllabusUrl: Joi.string().trim().max(1000).allow('', null).optional(),
  notes: Joi.string().allow('', null).optional(),
  colorCode: Joi.string().trim().max(20).optional(),
  status: Joi.string()
    .valid('PLANNED', 'IN_PROGRESS', 'PASSED', 'FAILED', 'WITHDRAWN')
    .optional(),
  finalScore10: Joi.number().min(0).max(10).allow(null).optional(),
  targetLetterGrade: Joi.string().trim().max(5).allow('', null).optional(),
  schedules: Joi.array().items(scheduleItemSchema).optional(),
}).min(1);

export class CourseController {
  /**
   * GET /api/v1/academic/courses
   * Hỗ trợ filter: ?semesterId=...&status=IN_PROGRESS,PLANNED&isConditional=false&search=...
   */
  listCourses = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;

    let semesterId: bigint | undefined;
    if (req.query.semesterId !== undefined && String(req.query.semesterId).trim() !== '') {
      try {
        semesterId = parseBigIntParam(String(req.query.semesterId), 'semesterId');
      } catch (_e) {
        throw new AppError(400, 'ERR_VALIDATION', 'semesterId không hợp lệ.');
      }
    }

    let statuses: CourseStatus[] | undefined;
    if (req.query.status) {
      const rawStatuses = String(req.query.status)
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);

      for (const st of rawStatuses) {
        if (!VALID_COURSE_STATUSES.has(st)) {
          throw new AppError(
            400,
            'ERR_VALIDATION',
            `Trạng thái môn học "${st}" không hợp lệ. Chấp nhận: PLANNED, IN_PROGRESS, PASSED, FAILED, WITHDRAWN.`
          );
        }
      }
      statuses = rawStatuses as CourseStatus[];
    }

    let isConditional: boolean | undefined;
    if (req.query.isConditional !== undefined) {
      const val = String(req.query.isConditional).trim().toLowerCase();
      if (val === 'true' || val === '1') isConditional = true;
      else if (val === 'false' || val === '0') isConditional = false;
    }

    const search = req.query.search ? String(req.query.search) : undefined;

    const courses = await courseService.listCourses(userId, {
      semesterId,
      statuses,
      isConditional,
      search,
    });

    return res.status(200).json({
      success: true,
      data: courses,
    });
  });

  /**
   * GET /api/v1/academic/courses/:courseId
   */
  getCourseDetail = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let courseId: bigint;
    try {
      courseId = parseBigIntParam(req.params.courseId, 'courseId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'courseId không hợp lệ.');
    }

    const course = await courseService.getCourseDetail(userId, courseId);
    return res.status(200).json({
      success: true,
      data: course,
    });
  });

  /**
   * PUT /api/v1/academic/courses/:courseId
   */
  updateCourse = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let courseId: bigint;
    try {
      courseId = parseBigIntParam(req.params.courseId, 'courseId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'courseId không hợp lệ.');
    }

    const result = await courseService.updateCourse(userId, courseId, req.body);
    return res.status(200).json({
      success: true,
      message:
        result.scheduleWarnings.length > 0
          ? 'Cập nhật môn học & thời khóa biểu thành công (có cảnh báo trùng lịch học trong kỳ).'
          : 'Cập nhật thông tin môn học & thời khóa biểu thành công.',
      data: result,
    });
  });

  /**
   * DELETE /api/v1/academic/courses/:courseId
   */
  deleteCourse = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let courseId: bigint;
    try {
      courseId = parseBigIntParam(req.params.courseId, 'courseId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'courseId không hợp lệ.');
    }

    await courseService.deleteCourse(userId, courseId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa môn học khỏi học kỳ.',
    });
  });

  /**
   * GET /api/v1/academic/courses/:courseId/materials
   */
  listCourseMaterials = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      let courseId: bigint;
      try {
        courseId = parseBigIntParam(req.params.courseId, 'courseId');
      } catch (_e) {
        throw new AppError(400, 'ERR_VALIDATION', 'courseId không hợp lệ.');
      }

      let materialType: MaterialType | undefined;
      if (req.query.materialType) {
        const mt = String(req.query.materialType).trim().toUpperCase();
        if (mt !== 'FILE' && mt !== 'LINK' && mt !== 'NOTE') {
          throw new AppError(
            400,
            'ERR_VALIDATION',
            'materialType chỉ chấp nhận FILE, LINK hoặc NOTE.'
          );
        }
        materialType = mt as MaterialType;
      }

      const category = req.query.category ? String(req.query.category) : undefined;
      const materials = await materialService.listCourseMaterials(userId, courseId, {
        materialType,
        category,
      });

      return res.status(200).json({
        success: true,
        data: materials,
      });
    }
  );

  /**
   * POST /api/v1/academic/courses/:courseId/materials
   */
  createCourseMaterial = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      let courseId: bigint;
      try {
        courseId = parseBigIntParam(req.params.courseId, 'courseId');
      } catch (_e) {
        throw new AppError(400, 'ERR_VALIDATION', 'courseId không hợp lệ.');
      }

      const rawType = req.body?.materialType
        ? String(req.body.materialType).trim().toUpperCase()
        : undefined;

      if (rawType && rawType !== 'FILE' && rawType !== 'LINK' && rawType !== 'NOTE') {
        throw new AppError(
          400,
          'ERR_VALIDATION',
          'materialType chỉ chấp nhận FILE, LINK hoặc NOTE.'
        );
      }

      const created = await materialService.createCourseMaterial(userId, courseId, {
        title: req.body?.title,
        materialType: rawType as 'FILE' | 'LINK' | 'NOTE' | undefined,
        category: req.body?.category,
        url: req.body?.url,
        content: req.body?.content,
        file: req.file,
      });

      return res.status(201).json({
        success: true,
        message: 'Thêm tài liệu môn học thành công.',
        data: created,
      });
    }
  );

  /**
   * GET /api/v1/academic/materials/:materialId/download
   */
  downloadOrViewMaterial = asyncHandler(async (req: AuthRequest, res: Response) => {
    const userId = req.user!.userId;
    let materialId: bigint;
    try {
      materialId = parseBigIntParam(req.params.materialId, 'materialId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'materialId không hợp lệ.');
    }

    const result = await materialService.getMaterialForDownload(userId, materialId);
    if (result.isFileDownload) {
      if (!fs.existsSync(result.absolutePath)) {
        throw new AppError(
          404,
          'ERR_ACAD_FILE_MISSING',
          'Tệp vật lý của tài liệu không còn tồn tại trên máy chủ.'
        );
      }
      res.setHeader('Content-Type', result.mimeType);
      return res.download(result.absolutePath, result.originalFilename);
    }

    return res.status(200).json({
      success: true,
      data: result.material,
    });
  });

  /**
   * DELETE /api/v1/academic/materials/:materialId
   */
  deleteMaterial = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    let materialId: bigint;
    try {
      materialId = parseBigIntParam(req.params.materialId, 'materialId');
    } catch (_e) {
      throw new AppError(400, 'ERR_VALIDATION', 'materialId không hợp lệ.');
    }

    await materialService.deleteMaterial(userId, materialId);
    return res.status(200).json({
      success: true,
      message: 'Đã xóa tài liệu môn học.',
    });
  });
}

export const courseController = new CourseController();
