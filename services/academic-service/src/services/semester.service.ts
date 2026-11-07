import prisma from '../config/database';
import { convertScore10ToGrade, IUH_GRADING_SCALE } from '../config/grading.config';
import { CourseStatus, SemesterStatus } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import { GradingScaleRule } from '../types';
import {
  CurriculumCourseWithPrereqs,
  validatePrerequisitesForSemesterEnrollment,
} from './prerequisite.service';

export interface EnrollCourseItemInput {
  curriculumCourseId?: string | number;
  subjectCode?: string;
  classCode?: string;
  name?: string;
  credits?: number;
  theoryPeriods?: number;
  practicePeriods?: number;
  isConditional?: boolean;
  instructorName?: string;
  instructorEmail?: string;
  roomDefault?: string;
  colorCode?: string;
  status?: CourseStatus;
  finalScore10?: number | null; // Cho phép nhập nhanh điểm tổng kết của các học kỳ cũ
  targetLetterGrade?: string;
}

export class SemesterService {
  /**
   * Lấy danh sách toàn bộ các học kỳ của sinh viên kèm thống kê tín chỉ & GPA sơ bộ từng kỳ
   */
  async listSemesters(userId: bigint) {
    const semesters = await prisma.semester.findMany({
      where: { user_id: userId },
      orderBy: [{ term_order: 'asc' }, { id: 'asc' }],
      include: {
        courses: {
          where: { status: { not: CourseStatus.WITHDRAWN } },
          orderBy: { id: 'asc' },
        },
      },
    });

    return semesters.map((sem) => this.formatSemesterWithSummary(sem));
  }

  /**
   * Tạo học kỳ mới cho sinh viên
   */
  async createSemester(
    userId: bigint,
    input: {
      name: string;
      academicYear?: string | null;
      termOrder?: number;
      startDate?: string | Date | null;
      endDate?: string | Date | null;
      status?: SemesterStatus;
      targetGpa4?: number | null;
      notes?: string | null;
    }
  ) {
    if (input.startDate && input.endDate) {
      const start = new Date(input.startDate);
      const end = new Date(input.endDate);
      if (start > end) {
        throw new AppError(
          400,
          'ERR_ACAD_INVALID_DATES',
          'Ngày bắt đầu học kỳ không được lớn hơn ngày kết thúc.'
        );
      }
    }

    let termOrder = input.termOrder;
    if (termOrder === undefined || termOrder === null) {
      const lastSem = await prisma.semester.findFirst({
        where: { user_id: userId },
        orderBy: { term_order: 'desc' },
      });
      termOrder = lastSem ? lastSem.term_order + 1 : 1;
    }

    const created = await prisma.semester.create({
      data: {
        user_id: userId,
        name: input.name.trim(),
        academic_year: input.academicYear ? input.academicYear.trim() : null,
        term_order: termOrder,
        start_date: input.startDate ? new Date(input.startDate) : null,
        end_date: input.endDate ? new Date(input.endDate) : null,
        status: input.status || SemesterStatus.PLANNED,
        target_gpa_4: input.targetGpa4 ?? null,
        notes: input.notes ?? null,
      },
      include: {
        courses: true,
      },
    });

    return this.formatSemesterWithSummary(created);
  }

  /**
   * Cập nhật thông tin học kỳ
   */
  async updateSemester(
    userId: bigint,
    semesterId: bigint,
    input: {
      name?: string;
      academicYear?: string | null;
      termOrder?: number;
      startDate?: string | Date | null;
      endDate?: string | Date | null;
      status?: SemesterStatus;
      targetGpa4?: number | null;
      notes?: string | null;
    }
  ) {
    const existing = await prisma.semester.findUnique({
      where: { id: semesterId },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_SEMESTER_NOT_FOUND', 'Không tìm thấy học kỳ.');
    }

    const nextStart =
      input.startDate !== undefined
        ? input.startDate
          ? new Date(input.startDate)
          : null
        : existing.start_date;
    const nextEnd =
      input.endDate !== undefined
        ? input.endDate
          ? new Date(input.endDate)
          : null
        : existing.end_date;

    if (nextStart && nextEnd && nextStart > nextEnd) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_DATES',
        'Ngày bắt đầu học kỳ không được lớn hơn ngày kết thúc.'
      );
    }

    const updated = await prisma.semester.update({
      where: { id: semesterId },
      data: {
        name: input.name !== undefined ? input.name.trim() : undefined,
        academic_year: input.academicYear !== undefined ? input.academicYear : undefined,
        term_order: input.termOrder !== undefined ? input.termOrder : undefined,
        start_date: nextStart,
        end_date: nextEnd,
        status: input.status !== undefined ? input.status : undefined,
        target_gpa_4: input.targetGpa4 !== undefined ? input.targetGpa4 : undefined,
        notes: input.notes !== undefined ? input.notes : undefined,
      },
      include: {
        courses: {
          where: { status: { not: CourseStatus.WITHDRAWN } },
        },
      },
    });

    return this.formatSemesterWithSummary(updated);
  }

  /**
   * Xóa học kỳ
   */
  async deleteSemester(userId: bigint, semesterId: bigint) {
    const existing = await prisma.semester.findUnique({
      where: { id: semesterId },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_SEMESTER_NOT_FOUND', 'Không tìm thấy học kỳ.');
    }

    await prisma.semester.delete({
      where: { id: semesterId },
    });
  }

  /**
   * Phân bổ / đăng ký 1 hoặc nhiều môn học từ Niên giám (hoặc môn tự do) vào Học kỳ
   * Kèm kiểm tra điều kiện học trước (a), tiên quyết (b), song hành (c) và hỗ trợ override
   */
  async enrollCoursesToSemester(
    userId: bigint,
    semesterId: bigint,
    options: {
      items: EnrollCourseItemInput[];
      ignorePrerequisites?: boolean;
    }
  ) {
    const semester = await prisma.semester.findUnique({
      where: { id: semesterId },
    });

    if (!semester || semester.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_SEMESTER_NOT_FOUND', 'Không tìm thấy học kỳ.');
    }

    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
    });
    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;

    const existingUserCourses = await prisma.course.findMany({
      where: { user_id: userId },
      include: {
        semester: {
          select: { id: true, name: true, term_order: true, status: true },
        },
      },
    });

    // Chuẩn hóa danh sách môn từ Niên giám nếu có truyền curriculumCourseId hoặc subjectCode
    const resolvedItems: Array<{
      input: EnrollCourseItemInput;
      currCourse: CurriculumCourseWithPrereqs & {
        credits: number;
        theory_periods: number;
        practice_periods: number;
        is_conditional: boolean;
        syllabus_url: string | null;
      } | null;
    }> = [];

    const batchCurrIds = new Set<string>();

    for (const item of options.items) {
      let currCourse: any = null;

      if (item.curriculumCourseId !== undefined && item.curriculumCourseId !== null) {
        const cid = BigInt(String(item.curriculumCourseId));
        currCourse = await prisma.curriculumCourse.findFirst({
          where: {
            id: cid,
            curriculum: { user_id: userId },
          },
          include: {
            prerequisites: {
              include: {
                required_course: {
                  select: { id: true, subject_code: true, name: true },
                },
              },
            },
          },
        });

        if (!currCourse) {
          throw new AppError(
            404,
            'ERR_ACAD_CURRICULUM_COURSE_NOT_FOUND',
            `Không tìm thấy môn học ID "${item.curriculumCourseId}" trong Niên giám của bạn.`
          );
        }
      } else if (item.subjectCode && curriculum) {
        currCourse = await prisma.curriculumCourse.findUnique({
          where: {
            curriculum_id_subject_code: {
              curriculum_id: curriculum.id,
              subject_code: item.subjectCode.trim(),
            },
          },
          include: {
            prerequisites: {
              include: {
                required_course: {
                  select: { id: true, subject_code: true, name: true },
                },
              },
            },
          },
        });
      }

      if (!currCourse && (!item.name || item.credits === undefined)) {
        throw new AppError(
          400,
          'ERR_ACAD_MISSING_COURSE_INFO',
          'Khi thêm môn học ngoài Niên giám, vui lòng cung cấp đầy đủ tên môn học (name) và số tín chỉ (credits).'
        );
      }

      if (currCourse) {
        const cidStr = currCourse.id.toString();
        if (batchCurrIds.has(cidStr)) {
          throw new AppError(
            400,
            'ERR_ACAD_DUPLICATE_IN_BATCH',
            `Môn "${currCourse.name}" bị lặp lại nhiều lần trong cùng danh sách đăng ký.`
          );
        }
        batchCurrIds.add(cidStr);

        const alreadyInSameSem = existingUserCourses.some(
          (ec) =>
            ec.semester_id === semesterId &&
            ec.status !== CourseStatus.WITHDRAWN &&
            ec.curriculum_course_id === currCourse.id
        );
        if (alreadyInSameSem) {
          throw new AppError(
            409,
            'ERR_ACAD_ALREADY_ENROLLED_IN_SEMESTER',
            `Môn "${currCourse.name}" (${currCourse.subject_code}) đã được đăng ký trong học kỳ "${semester.name}".`
          );
        }
      }

      resolvedItems.push({ input: item, currCourse });
    }

    // Kiểm tra điều kiện học trước (a), tiên quyết (b), song hành (c)
    const currCoursesToValidate = resolvedItems
      .map((r) => r.currCourse)
      .filter((c): c is NonNullable<typeof c> => c !== null);

    const violations = validatePrerequisitesForSemesterEnrollment({
      targetSemester: {
        id: semester.id,
        name: semester.name,
        term_order: semester.term_order,
        status: semester.status,
      },
      coursesToEnroll: currCoursesToValidate,
      existingUserCourses,
    });

    if (violations.length > 0 && !options.ignorePrerequisites) {
      throw new AppError(
        400,
        'ERR_ACAD_PREREQ_FAILED',
        'Không đủ điều kiện môn học trước / tiên quyết / song hành. Bạn có thể truyền ignorePrerequisites=true nếu muốn bỏ qua cảnh báo để lập kế hoạch sớm.',
        { violations }
      );
    }

    // Xác định trạng thái mặc định của môn học dựa trên trạng thái Học kỳ hoặc điểm tổng kết nhập nhanh
    const defaultStatusBySemester: CourseStatus =
      semester.status === SemesterStatus.ONGOING
        ? CourseStatus.IN_PROGRESS
        : CourseStatus.PLANNED;

    const createdCourses = await prisma.$transaction(async (tx) => {
      const results = [];

      for (const { input, currCourse } of resolvedItems) {
        let finalScore10: number | null = null;
        let finalScore4: number | null = null;
        let letterGrade: string | null = null;
        let isPass: boolean | null = null;
        let isManualFinalScore = false;
        let resolvedStatus: CourseStatus = input.status || defaultStatusBySemester;

        if (input.finalScore10 !== undefined && input.finalScore10 !== null) {
          const converted = convertScore10ToGrade(Number(input.finalScore10), gradingScale);
          finalScore10 = converted.roundedScore10;
          finalScore4 = converted.gpa4;
          letterGrade = converted.letterGrade;
          isPass = converted.isPass;
          isManualFinalScore = true;
          resolvedStatus = converted.isPass ? CourseStatus.PASSED : CourseStatus.FAILED;
        }

        const created = await tx.course.create({
          data: {
            user_id: userId,
            semester_id: semesterId,
            curriculum_course_id: currCourse ? currCourse.id : null,
            subject_code: currCourse
              ? currCourse.subject_code
              : input.subjectCode?.trim() || null,
            class_code: input.classCode?.trim() || null,
            name: currCourse ? currCourse.name : input.name!.trim(),
            credits: currCourse ? currCourse.credits : Number(input.credits || 0),
            theory_periods: currCourse
              ? currCourse.theory_periods
              : Number(input.theoryPeriods || 0),
            practice_periods: currCourse
              ? currCourse.practice_periods
              : Number(input.practicePeriods || 0),
            is_conditional: currCourse
              ? currCourse.is_conditional
              : Boolean(input.isConditional),
            syllabus_url: currCourse ? currCourse.syllabus_url : null,
            instructor_name: input.instructorName?.trim() || null,
            instructor_email: input.instructorEmail?.trim() || null,
            room_default: input.roomDefault?.trim() || null,
            color_code: input.colorCode || '#3B82F6',
            status: resolvedStatus,
            is_manual_final_score: isManualFinalScore,
            final_score_10: finalScore10,
            final_score_4: finalScore4,
            letter_grade: letterGrade,
            is_pass: isPass,
            target_letter_grade: input.targetLetterGrade || null,
          },
        });

        results.push({
          id: created.id.toString(),
          semesterId: created.semester_id.toString(),
          curriculumCourseId: created.curriculum_course_id?.toString() || null,
          subjectCode: created.subject_code,
          classCode: created.class_code,
          name: created.name,
          credits: created.credits,
          theoryPeriods: created.theory_periods,
          practicePeriods: created.practice_periods,
          isConditional: created.is_conditional,
          instructorName: created.instructor_name,
          roomDefault: created.room_default,
          colorCode: created.color_code,
          status: created.status,
          finalScore10:
            created.final_score_10 !== null ? Number(created.final_score_10) : null,
          finalScore4:
            created.final_score_4 !== null ? Number(created.final_score_4) : null,
          letterGrade: created.letter_grade,
          isPass: created.is_pass,
        });
      }

      return results;
    });

    return {
      semesterId: semester.id.toString(),
      semesterName: semester.name,
      enrolledCourses: createdCourses,
      warnings: violations,
    };
  }

  private formatSemesterWithSummary(sem: any) {
    const activeCourses = sem.courses || [];
    let accumulatedCredits = 0; // Loại trừ môn điều kiện (*)
    let displayCredits = 0;     // Tổng số tín chỉ hiển thị trên TKB (kể cả môn *)
    let weighted10 = 0;
    let weighted4 = 0;
    let gradedCredits = 0;

    for (const c of activeCourses) {
      displayCredits += c.credits;
      if (!c.is_conditional) {
        accumulatedCredits += c.credits;
        if (c.final_score_10 !== null && c.credits > 0) {
          weighted10 += Number(c.final_score_10) * c.credits;
          weighted4 += Number(c.final_score_4 ?? 0) * c.credits;
          gradedCredits += c.credits;
        }
      }
    }

    return {
      id: sem.id.toString(),
      userId: sem.user_id.toString(),
      name: sem.name,
      academicYear: sem.academic_year,
      termOrder: sem.term_order,
      startDate: sem.start_date,
      endDate: sem.end_date,
      status: sem.status,
      targetGpa4: sem.target_gpa_4 !== null ? Number(sem.target_gpa_4) : null,
      notes: sem.notes,
      summary: {
        totalCourses: activeCourses.length,
        accumulatedCredits,
        displayCredits,
        semesterGpa4:
          gradedCredits > 0 ? Math.round((weighted4 / gradedCredits) * 100) / 100 : null,
        semesterGpa10:
          gradedCredits > 0 ? Math.round((weighted10 / gradedCredits) * 100) / 100 : null,
      },
      courses: activeCourses.map((c: any) => ({
        id: c.id.toString(),
        curriculumCourseId: c.curriculum_course_id?.toString() || null,
        subjectCode: c.subject_code,
        classCode: c.class_code,
        name: c.name,
        credits: c.credits,
        isConditional: c.is_conditional,
        status: c.status,
        finalScore10: c.final_score_10 !== null ? Number(c.final_score_10) : null,
        finalScore4: c.final_score_4 !== null ? Number(c.final_score_4) : null,
        letterGrade: c.letter_grade,
        isPass: c.is_pass,
      })),
    };
  }
}

export const semesterService = new SemesterService();

