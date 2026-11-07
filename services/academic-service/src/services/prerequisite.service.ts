import { Course, CourseStatus, PrerequisiteType, Semester, SemesterStatus } from '../generated/client';

export interface PrerequisiteViolation {
  courseSubjectCode: string;
  courseName: string;
  requiredCourseId: string;
  requiredSubjectCode: string;
  requiredCourseName: string;
  type: PrerequisiteType;
  typeLabel: string; // "(a) Học trước" | "(b) Tiên quyết" | "(c) Song hành"
  reason: string;
}

export interface CourseWithSemester extends Course {
  semester: Pick<Semester, 'id' | 'name' | 'term_order' | 'status'>;
}

export interface CurriculumCourseWithPrereqs {
  id: bigint;
  subject_code: string;
  name: string;
  prerequisites: Array<{
    type: PrerequisiteType;
    required_course: {
      id: bigint;
      subject_code: string;
      name: string;
    };
  }>;
}

export function formatPrereqFlag(type: PrerequisiteType): 'a' | 'b' | 'c' {
  if (type === 'PREREQUISITE') return 'b';
  if (type === 'COREQUISITE') return 'c';
  return 'a';
}

export function formatPrerequisiteExpression(
  prerequisites: Array<{
    type: PrerequisiteType;
    required_course: { subject_code: string };
  }>
): string {
  if (!prerequisites || prerequisites.length === 0) return '';
  return prerequisites
    .map((p) => `${p.required_course.subject_code}(${formatPrereqFlag(p.type)})`)
    .join(', ');
}

/**
 * Kiểm tra điều kiện (a) học trước, (b) tiên quyết, (c) song hành
 * khi phân bổ 1 hoặc nhiều môn từ Niên giám vào một Học kỳ mục tiêu.
 */
export function validatePrerequisitesForSemesterEnrollment(params: {
  targetSemester: Pick<Semester, 'id' | 'name' | 'term_order' | 'status'>;
  coursesToEnroll: CurriculumCourseWithPrereqs[];
  existingUserCourses: CourseWithSemester[];
}): PrerequisiteViolation[] {
  const { targetSemester, coursesToEnroll, existingUserCourses } = params;
  const violations: PrerequisiteViolation[] = [];

  // Tập các curriculum_course_id có mặt trong cùng học kỳ mục tiêu (đã đăng ký trước đó + đang đăng ký cùng đợt)
  const sameSemesterCurriculumIds = new Set<string>();
  for (const existing of existingUserCourses) {
    if (
      existing.semester.id === targetSemester.id &&
      existing.status !== CourseStatus.WITHDRAWN &&
      existing.curriculum_course_id
    ) {
      sameSemesterCurriculumIds.add(existing.curriculum_course_id.toString());
    }
  }
  for (const incoming of coursesToEnroll) {
    sameSemesterCurriculumIds.add(incoming.id.toString());
  }

  for (const targetCourse of coursesToEnroll) {
    for (const prereq of targetCourse.prerequisites) {
      const reqCourse = prereq.required_course;
      const reqIdStr = reqCourse.id.toString();

      // Các lần học của môn điều kiện ở các học kỳ TRƯỚC học kỳ mục tiêu (term_order < targetSemester.term_order)
      const earlierEnrollments = existingUserCourses.filter(
        (c) =>
          c.curriculum_course_id?.toString() === reqIdStr &&
          c.status !== CourseStatus.WITHDRAWN &&
          c.semester.term_order < targetSemester.term_order
      );

      const hasPassedEarlier = earlierEnrollments.some(
        (c) => c.is_pass === true || c.status === CourseStatus.PASSED
      );

      // Đã từng học ở kỳ trước: PASSED hoặc FAILED; nếu kỳ mục tiêu là PLANNED (lập kế hoạch tương lai)
      // thì chấp nhận cả môn đang học (IN_PROGRESS) hoặc đã xếp kế hoạch (PLANNED) ở kỳ trước đó.
      const hasStudiedEarlier = earlierEnrollments.some((c) => {
        if (c.status === CourseStatus.PASSED || c.status === CourseStatus.FAILED || c.is_pass !== null) {
          return true;
        }
        if (targetSemester.status === SemesterStatus.PLANNED) {
          return c.status === CourseStatus.IN_PROGRESS || c.status === CourseStatus.PLANNED;
        }
        return false;
      });

      const isEnrolledSameSemester = sameSemesterCurriculumIds.has(reqIdStr);

      if (prereq.type === PrerequisiteType.PREREQUISITE) {
        // (b) Tiên quyết: bắt buộc đã Đạt ở học kỳ trước
        if (!hasPassedEarlier) {
          violations.push({
            courseSubjectCode: targetCourse.subject_code,
            courseName: targetCourse.name,
            requiredCourseId: reqIdStr,
            requiredSubjectCode: reqCourse.subject_code,
            requiredCourseName: reqCourse.name,
            type: prereq.type,
            typeLabel: '(b) Tiên quyết',
            reason: `Môn "${targetCourse.name}" yêu cầu phải ĐẠT môn tiên quyết "${reqCourse.name}" (${reqCourse.subject_code}(b)) ở học kỳ trước.`,
          });
        }
      } else if (prereq.type === PrerequisiteType.PREVIOUS) {
        // (a) Học trước: phải đã từng học qua ở kỳ trước (kể cả chưa đạt)
        if (!hasStudiedEarlier) {
          violations.push({
            courseSubjectCode: targetCourse.subject_code,
            courseName: targetCourse.name,
            requiredCourseId: reqIdStr,
            requiredSubjectCode: reqCourse.subject_code,
            requiredCourseName: reqCourse.name,
            type: prereq.type,
            typeLabel: '(a) Học trước',
            reason: `Môn "${targetCourse.name}" yêu cầu phải học trước môn "${reqCourse.name}" (${reqCourse.subject_code}(a)) ở học kỳ trước.`,
          });
        }
      } else if (prereq.type === PrerequisiteType.COREQUISITE) {
        // (c) Song hành: đã học ở kỳ trước HOẶC đăng ký học cùng kỳ hiện tại
        if (!hasStudiedEarlier && !isEnrolledSameSemester) {
          violations.push({
            courseSubjectCode: targetCourse.subject_code,
            courseName: targetCourse.name,
            requiredCourseId: reqIdStr,
            requiredSubjectCode: reqCourse.subject_code,
            requiredCourseName: reqCourse.name,
            type: prereq.type,
            typeLabel: '(c) Song hành',
            reason: `Môn "${targetCourse.name}" yêu cầu học trước hoặc đăng ký song hành cùng kỳ với môn "${reqCourse.name}" (${reqCourse.subject_code}(c)).`,
          });
        }
      }
    }
  }

  return violations;
}

