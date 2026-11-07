import { Router } from 'express';
import {
  courseController,
  updateCourseSchema,
} from '../controllers/course.controller';
import {
  curriculumController,
  updateCurriculumCourseSchema,
} from '../controllers/curriculum.controller';
import {
  createSemesterSchema,
  enrollSemesterCoursesSchema,
  semesterController,
  updateSemesterSchema,
} from '../controllers/semester.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { curriculumUpload, materialUpload } from '../middlewares/upload.middleware';
import { validate } from '../middlewares/validation.middleware';

const router = Router();

// Tất cả public endpoints của academic-service đều yêu cầu định danh sinh viên (X-User-Id / JWT)
router.use(authMiddleware);

// ==========================================
// 2.1. Nhóm API Niên giám & Tiến độ tín chỉ
// ==========================================
router.get('/curriculum/templates', curriculumController.getTemplates);
router.get('/curriculum', curriculumController.getCurriculum);
router.post(
  '/curriculum',
  curriculumUpload.single('file'),
  curriculumController.createOrImportCurriculum
);
router.put(
  '/curriculum/courses/:curriculumCourseId',
  validate(updateCurriculumCourseSchema),
  curriculumController.updateCurriculumCourse
);
router.delete(
  '/curriculum/courses/:curriculumCourseId',
  curriculumController.deleteCurriculumCourse
);
router.get('/curriculum/progress', curriculumController.getProgress);

// ==========================================
// 2.2. Nhóm API Quản lý Học kỳ & Phân bổ môn học
// ==========================================
router.get('/semesters', semesterController.listSemesters);
router.post(
  '/semesters',
  validate(createSemesterSchema),
  semesterController.createSemester
);
router.put(
  '/semesters/:semesterId',
  validate(updateSemesterSchema),
  semesterController.updateSemester
);
router.delete('/semesters/:semesterId', semesterController.deleteSemester);
router.post(
  '/semesters/:semesterId/courses',
  validate(enrollSemesterCoursesSchema),
  semesterController.enrollCourses
);

// ==========================================
// 2.3. Nhóm API Quản lý Môn học, Thời khóa biểu & Tài liệu
// ==========================================
router.get('/courses', courseController.listCourses);
router.get('/courses/:courseId', courseController.getCourseDetail);
router.put(
  '/courses/:courseId',
  validate(updateCourseSchema),
  courseController.updateCourse
);
router.delete('/courses/:courseId', courseController.deleteCourse);

router.get('/courses/:courseId/materials', courseController.listCourseMaterials);
router.post(
  '/courses/:courseId/materials',
  materialUpload.single('file'),
  courseController.createCourseMaterial
);
router.get('/materials/:materialId/download', courseController.downloadOrViewMaterial);
router.delete('/materials/:materialId', courseController.deleteMaterial);

export default router;
