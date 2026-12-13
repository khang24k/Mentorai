import { Response } from 'express';
import Joi from 'joi';
import path from 'path';
import { AppError, asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { parseExcelToCurriculumPayload } from '../services/curriculum-import.service';
import { aiSyncService } from '../services/ai-sync.service';
import { curriculumService } from '../services/curriculum.service';
import { ApiResponse, AuthRequest, CurriculumImportPayload } from '../types';

const prerequisiteItemSchema = Joi.object({
  subjectCode: Joi.string().trim().required(),
  type: Joi.string()
    .valid('PREVIOUS', 'PREREQUISITE', 'COREQUISITE', 'a', 'b', 'c', 'A', 'B', 'C')
    .default('PREVIOUS'),
});

const courseItemSchema = Joi.object({
  subjectCode: Joi.string().trim().max(50).required(),
  courseCode: Joi.string().trim().max(50).allow('', null).optional(),
  name: Joi.string().trim().max(255).required(),
  credits: Joi.number().integer().min(0).max(30).required(),
  theoryPeriods: Joi.number().integer().min(0).default(0),
  practicePeriods: Joi.number().integer().min(0).default(0),
  isConditional: Joi.boolean().optional(),
  syllabusUrl: Joi.string().trim().max(1000).allow('', null).optional(),
  syllabusSummary: Joi.string().allow('', null).optional(),
  sortOrder: Joi.number().integer().min(1).optional(),
  prerequisites: Joi.alternatives()
    .try(Joi.string().allow('', null), Joi.array().items(prerequisiteItemSchema))
    .optional(),
});

const importPayloadSchema = Joi.object({
  name: Joi.string().trim().max(255).default('Chương trình đào tạo cá nhân'),
  university: Joi.string().trim().max(255).allow('', null).optional(),
  major: Joi.string().trim().max(255).allow('', null).optional(),
  cohort: Joi.string().trim().max(50).allow('', null).optional(),
  totalRequiredCredits: Joi.number().integer().min(0).optional(),
  sourceTemplateCode: Joi.string().trim().max(50).allow('', null).optional(),
  replaceExisting: Joi.boolean().default(true),
  confirmReset: Joi.boolean().optional(),
  password: Joi.string().max(128).allow('', null).optional(),
  gradingScale: Joi.array().optional(),
  periodConfig: Joi.array().optional(),
  semesters: Joi.array()
    .items(
      Joi.object({
        semesterOrder: Joi.number().integer().min(1).max(20).required(),
        name: Joi.string().trim().max(100).optional(),
        groups: Joi.array()
          .items(
            Joi.object({
              name: Joi.string().trim().max(150).required(),
              groupType: Joi.string().valid('COMPULSORY', 'ELECTIVE').default('COMPULSORY'),
              requiredCredits: Joi.number().integer().min(0).optional(),
              sortOrder: Joi.number().integer().min(1).optional(),
              courses: Joi.array().items(courseItemSchema).required(),
            })
          )
          .min(1)
          .required(),
      })
    )
    .min(1)
    .required(),
});

const addSingleCourseSchema = Joi.object({
  mode: Joi.string().valid('ADD_COURSE').optional(),
  semesterOrder: Joi.number().integer().min(1).max(20).required(),
  semesterName: Joi.string().trim().max(100).optional(),
  groupType: Joi.string().valid('COMPULSORY', 'ELECTIVE').default('COMPULSORY'),
  groupName: Joi.string().trim().max(150).optional(),
  requiredGroupCredits: Joi.number().integer().min(0).optional(),
  course: courseItemSchema.required(),
});

export const updateCurriculumCourseSchema = Joi.object({
  subjectCode: Joi.string().trim().max(50).optional(),
  courseCode: Joi.string().trim().max(50).allow('', null).optional(),
  name: Joi.string().trim().max(255).optional(),
  credits: Joi.number().integer().min(0).max(30).optional(),
  theoryPeriods: Joi.number().integer().min(0).optional(),
  practicePeriods: Joi.number().integer().min(0).optional(),
  isConditional: Joi.boolean().optional(),
  syllabusUrl: Joi.string().trim().max(1000).allow('', null).optional(),
  syllabusSummary: Joi.string().allow('', null).optional(),
  sortOrder: Joi.number().integer().min(1).optional(),
  semesterOrder: Joi.number().integer().min(1).max(20).optional(),
  groupType: Joi.string().valid('COMPULSORY', 'ELECTIVE').optional(),
  groupName: Joi.string().trim().max(150).optional(),
  requiredGroupCredits: Joi.number().integer().min(0).optional(),
  prerequisites: Joi.alternatives()
    .try(Joi.string().allow('', null), Joi.array().items(prerequisiteItemSchema))
    .optional(),
}).min(1);

export class CurriculumController {
  /**
   * GET /api/v1/academic/curriculum/templates
   */
  getTemplates = asyncHandler(async (_req: AuthRequest, res: Response<ApiResponse>) => {
    const templates = await curriculumService.listTemplates();
    return res.status(200).json({
      success: true,
      data: templates,
    });
  });

  /**
   * GET /api/v1/academic/curriculum
   */
  getCurriculum = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const curriculum = await curriculumService.getUserCurriculum(userId);

    return res.status(200).json({
      success: true,
      message: curriculum
        ? 'Lấy thông tin Niên giám thành công.'
        : 'Sinh viên chưa khởi tạo khung Niên giám.',
      data: curriculum,
    });
  });

  /**
   * POST /api/v1/academic/curriculum/import-preview
   * Đọc file Niên giám (.xlsx, .xls, .csv, .json) hoặc templateCode để trả về cấu trúc cho phép chỉnh sửa trước khi lưu (không ghi DB)
   */
  previewImportCurriculum = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        let payload: CurriculumImportPayload;

        if (ext === '.json') {
          let parsedJson: any;
          try {
            parsedJson = JSON.parse(req.file.buffer.toString('utf-8'));
          } catch (_e) {
            throw new AppError(400, 'ERR_ACAD_INVALID_JSON', 'Tệp JSON không đúng cú pháp.');
          }
          const { error, value } = importPayloadSchema.validate(parsedJson, {
            abortEarly: false,
            stripUnknown: true,
          });
          if (error) {
            throw new AppError(
              400,
              'ERR_VALIDATION',
              'Cấu trúc tệp JSON Niên giám không hợp lệ.',
              error.details
            );
          }
          payload = value;
        } else {
          payload = parseExcelToCurriculumPayload(req.file.buffer, {
            name: req.body?.name,
            university: req.body?.university,
            major: req.body?.major,
            cohort: req.body?.cohort,
          });
        }

        return res.status(200).json({
          success: true,
          message:
            'Đã đọc dữ liệu Niên giám. Vui lòng kiểm tra, chỉnh sửa nếu cần và nhấn Lưu để xác nhận.',
          data: payload,
        });
      }

      if (req.body?.templateCode) {
        const payload = await curriculumService.getTemplatePayload(
          String(req.body.templateCode).trim()
        );
        return res.status(200).json({
          success: true,
          message: 'Đã tải Template mẫu để kiểm tra và chỉnh sửa.',
          data: payload,
        });
      }

      throw new AppError(
        400,
        'ERR_VALIDATION',
        'Vui lòng tải lên tệp Niên giám (.xlsx, .xls, .csv, .json) hoặc chọn mã Template mẫu.'
      );
    }
  );

  /**
   * POST /api/v1/academic/curriculum
   * Hỗ trợ đa chế độ:
   * 1. Upload file (.xlsx / .csv / .json) qua multipart/form-data (field "file")
   * 2. Khởi tạo từ Template mẫu: { templateCode: "IUH_KTPM", replaceExisting?: boolean }
   * 3. Import cấu trúc JSON trực tiếp: { name, semesters: [...] }
   * 4. Thêm lẻ 1 môn học: { mode: "ADD_COURSE", semesterOrder, groupType, course: {...} }
   */
  createOrImportCurriculum = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      const replaceExisting =
        req.body?.replaceExisting === undefined
          ? true
          : String(req.body.replaceExisting) !== 'false';
      const resetOptions = {
        confirmReset:
          req.body?.confirmReset === true ||
          String(req.body?.confirmReset || '').toLowerCase() === 'true',
        password: typeof req.body?.password === 'string' ? req.body.password : undefined,
      };

      // Chế độ 1: Có tệp tải lên (.xlsx, .xls, .csv, .json)
      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        let payload: CurriculumImportPayload;

        if (ext === '.json') {
          let parsedJson: any;
          try {
            parsedJson = JSON.parse(req.file.buffer.toString('utf-8'));
          } catch (_e) {
            throw new AppError(400, 'ERR_ACAD_INVALID_JSON', 'Tệp JSON không đúng cú pháp.');
          }
          const { error, value } = importPayloadSchema.validate(parsedJson, {
            abortEarly: false,
            stripUnknown: true,
          });
          if (error) {
            throw new AppError(
              400,
              'ERR_VALIDATION',
              'Cấu trúc tệp JSON Niên giám không hợp lệ.',
              error.details
            );
          }
          payload = value;
        } else {
          payload = parseExcelToCurriculumPayload(req.file.buffer, {
            name: req.body?.name,
            university: req.body?.university,
            major: req.body?.major,
            cohort: req.body?.cohort,
          });
        }

        const result = await curriculumService.importCurriculumPayload(
          userId,
          payload,
          replaceExisting,
          resetOptions
        );
        aiSyncService.notifyAcademicChanged(
          userId,
          result.resetPerformed ? 'curriculum_reset' : 'curriculum_updated'
        );
        return res.status(201).json({
          success: true,
          message: result.resetPerformed
            ? 'Đã thay đổi Niên giám và xóa toàn bộ dữ liệu trước đó thành công.'
            : 'Nhập khung Niên giám từ tệp thành công.',
          data: result,
        });
      }

      // Chế độ 2: Khởi tạo từ Template mẫu (VD: templateCode = "IUH_KTPM")
      if (req.body?.templateCode) {
        const result = await curriculumService.initFromTemplate(
          userId,
          String(req.body.templateCode).trim(),
          replaceExisting,
          resetOptions
        );
        aiSyncService.notifyAcademicChanged(
          userId,
          result.resetPerformed ? 'curriculum_reset' : 'curriculum_updated'
        );
        return res.status(201).json({
          success: true,
          message: result.resetPerformed
            ? 'Đã thay đổi Niên giám từ Template mẫu và xóa toàn bộ dữ liệu trước đó thành công.'
            : 'Khởi tạo Niên giám từ Template mẫu thành công.',
          data: result,
        });
      }

      // Chế độ 3: Thêm lẻ một môn học vào Niên giám
      if (req.body?.mode === 'ADD_COURSE' || req.body?.course) {
        const { error, value } = addSingleCourseSchema.validate(req.body, {
          abortEarly: false,
          stripUnknown: true,
        });
        if (error) {
          throw new AppError(
            400,
            'ERR_VALIDATION',
            'Thông tin môn học thêm vào Niên giám không hợp lệ.',
            error.details
          );
        }

        const result = await curriculumService.addSingleCourseToCurriculum(userId, value);
        aiSyncService.notifyAcademicChanged(userId, 'curriculum_updated');
        return res.status(201).json({
          success: true,
          message: 'Đã thêm môn học vào Niên giám thành công.',
          data: result,
        });
      }

      // Chế độ 4: Import toàn bộ cây Niên giám qua JSON body
      const { error, value } = importPayloadSchema.validate(req.body, {
        abortEarly: false,
        stripUnknown: true,
      });
      if (error) {
        throw new AppError(
          400,
          'ERR_VALIDATION',
          'Dữ liệu khởi tạo Niên giám không hợp lệ. Hãy truyền templateCode, file Excel/JSON, semesters[] hoặc course{}.',
          error.details
        );
      }

      const result = await curriculumService.importCurriculumPayload(
        userId,
        value,
        value.replaceExisting,
        resetOptions
      );
      aiSyncService.notifyAcademicChanged(
        userId,
        result.resetPerformed ? 'curriculum_reset' : 'curriculum_updated'
      );
      return res.status(201).json({
        success: true,
        message: result.resetPerformed
          ? 'Đã thay đổi Niên giám và xóa toàn bộ dữ liệu trước đó thành công.'
          : 'Khởi tạo khung Niên giám thành công.',
        data: result,
      });
    }
  );

  /**
   * PUT /api/v1/academic/curriculum/courses/:curriculumCourseId
   */
  updateCurriculumCourse = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      const courseId = parseBigIntParam(req.params.curriculumCourseId, 'curriculumCourseId');

      const result = await curriculumService.updateCurriculumCourse(userId, courseId, req.body);
      aiSyncService.notifyAcademicChanged(userId, 'curriculum_course_updated');
      return res.status(200).json({
        success: true,
        message: 'Cập nhật môn học trong Niên giám thành công.',
        data: result,
      });
    }
  );

  /**
   * DELETE /api/v1/academic/curriculum/courses/:curriculumCourseId
   */
  deleteCurriculumCourse = asyncHandler(
    async (req: AuthRequest, res: Response<ApiResponse>) => {
      const userId = req.user!.userId;
      const courseId = parseBigIntParam(req.params.curriculumCourseId, 'curriculumCourseId');

      await curriculumService.deleteCurriculumCourse(userId, courseId);
      aiSyncService.notifyAcademicChanged(userId, 'curriculum_course_deleted');
      return res.status(200).json({
        success: true,
        message: 'Đã xóa môn học khỏi khung Niên giám.',
      });
    }
  );

  /**
   * GET /api/v1/academic/curriculum/progress
   */
  getProgress = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;
    const progress = await curriculumService.getCurriculumProgress(userId);

    return res.status(200).json({
      success: true,
      message: progress
        ? 'Lấy tiến độ Niên giám thành công.'
        : 'Tài khoản chưa có Niên giám; có thể thêm khi sẵn sàng.',
      data: progress,
    });
  });
}

export const curriculumController = new CurriculumController();

