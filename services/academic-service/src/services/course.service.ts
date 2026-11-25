import prisma from '../config/database';
import {
  convertScore10ToGrade,
  IUH_GRADING_SCALE,
  IUH_PERIOD_CONFIG,
  resolvePeriodsToTimeRange,
} from '../config/grading.config';
import { CourseStatus, ScheduleSessionType } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import { GradingScaleRule, PeriodTimeSlot } from '../types';
import { storageProvider } from '../utils/storage.provider';
import { formatPrereqFlag, formatPrerequisiteExpression } from './prerequisite.service';

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

export interface CourseScheduleInput {
  sessionType?: 'THEORY' | 'PRACTICE' | 'OTHER';
  dayOfWeek: number; // 1 = Thứ 2 .. 7 = Chủ nhật
  startTime?: string; // "HH:mm"
  endTime?: string;   // "HH:mm"
  startPeriod?: number | null;
  endPeriod?: number | null;
  room?: string | null;
  instructor?: string | null;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  weekInterval?: number;
  excludedDates?: string[];
}

export interface UpdateCourseInput {
  semesterId?: string | number;
  subjectCode?: string | null;
  classCode?: string | null;
  name?: string;
  credits?: number;
  theoryPeriods?: number;
  practicePeriods?: number;
  isConditional?: boolean;
  instructorName?: string | null;
  instructorEmail?: string | null;
  roomDefault?: string | null;
  syllabusUrl?: string | null;
  notes?: string | null;
  colorCode?: string;
  status?: CourseStatus;
  finalScore10?: number | null;
  targetLetterGrade?: string | null;
  schedules?: CourseScheduleInput[];
}

export interface ScheduleConflictWarning {
  dayOfWeek: number;
  dayLabel: string;
  timeRange: string;
  conflictingCourseId: string;
  conflictingCourseName: string;
  conflictingRoom: string | null;
  message: string;
}

export class CourseService {
  /**
   * Lấy danh sách môn học của sinh viên (hỗ trợ filter theo semesterId, status, isConditional, search)
   */
  async listCourses(
    userId: bigint,
    filters: {
      semesterId?: bigint;
      statuses?: CourseStatus[];
      isConditional?: boolean;
      search?: string;
    }
  ) {
    const whereClause: any = {
      user_id: userId,
    };

    if (filters.semesterId !== undefined) {
      whereClause.semester_id = filters.semesterId;
    }

    if (filters.statuses && filters.statuses.length > 0) {
      whereClause.status =
        filters.statuses.length === 1 ? filters.statuses[0] : { in: filters.statuses };
    }

    if (filters.isConditional !== undefined) {
      whereClause.is_conditional = filters.isConditional;
    }

    if (filters.search && filters.search.trim()) {
      const keyword = filters.search.trim();
      whereClause.OR = [
        { name: { contains: keyword, mode: 'insensitive' } },
        { subject_code: { contains: keyword, mode: 'insensitive' } },
        { class_code: { contains: keyword, mode: 'insensitive' } },
        { instructor_name: { contains: keyword, mode: 'insensitive' } },
      ];
    }

    const courses = await prisma.course.findMany({
      where: whereClause,
      orderBy: [{ semester: { term_order: 'desc' } }, { id: 'asc' }],
      include: {
        semester: {
          select: {
            id: true,
            name: true,
            academic_year: true,
            term_order: true,
            status: true,
          },
        },
        schedules: {
          orderBy: [{ day_of_week: 'asc' }, { start_time: 'asc' }],
        },
        _count: {
          select: {
            materials: true,
            grade_components: true,
          },
        },
      },
    });

    return courses.map((c) => ({
      id: c.id.toString(),
      semesterId: c.semester_id.toString(),
      semester: {
        id: c.semester.id.toString(),
        name: c.semester.name,
        academicYear: c.semester.academic_year,
        termOrder: c.semester.term_order,
        status: c.semester.status,
      },
      curriculumCourseId: c.curriculum_course_id?.toString() || null,
      subjectCode: c.subject_code,
      classCode: c.class_code,
      name: c.name,
      credits: c.credits,
      theoryPeriods: c.theory_periods,
      practicePeriods: c.practice_periods,
      isConditional: c.is_conditional,
      instructorName: c.instructor_name,
      instructorEmail: c.instructor_email,
      roomDefault: c.room_default,
      syllabusUrl: c.syllabus_url,
      colorCode: c.color_code,
      status: c.status,
      isManualFinalScore: c.is_manual_final_score,
      finalScore10: c.final_score_10 !== null ? Number(c.final_score_10) : null,
      finalScore4: c.final_score_4 !== null ? Number(c.final_score_4) : null,
      letterGrade: c.letter_grade,
      isPass: c.is_pass,
      targetLetterGrade: c.target_letter_grade,
      materialsCount: c._count.materials,
      gradeComponentsCount: c._count.grade_components,
      schedules: c.schedules.map((s) => this.formatSchedule(s)),
    }));
  }

  /**
   * Xem chi tiết đầy đủ một môn học (thông tin GV, phòng học, TKB lặp hàng tuần, đề cương, tài liệu & cột điểm)
   */
  async getCourseDetail(userId: bigint, courseId: bigint) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        semester: true,
        curriculum_course: {
          include: {
            prerequisites: {
              include: {
                required_course: {
                  select: { id: true, subject_code: true, name: true },
                },
              },
            },
          },
        },
        schedules: {
          orderBy: [{ day_of_week: 'asc' }, { start_time: 'asc' }],
        },
        materials: {
          orderBy: { created_at: 'desc' },
        },
        grade_components: {
          orderBy: { sort_order: 'asc' },
        },
      },
    });

    if (!course || course.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    return {
      id: course.id.toString(),
      userId: course.user_id.toString(),
      semester: {
        id: course.semester.id.toString(),
        name: course.semester.name,
        academicYear: course.semester.academic_year,
        termOrder: course.semester.term_order,
        startDate: course.semester.start_date,
        endDate: course.semester.end_date,
        status: course.semester.status,
      },
      curriculumCourse: course.curriculum_course
        ? {
            id: course.curriculum_course.id.toString(),
            subjectCode: course.curriculum_course.subject_code,
            courseCode: course.curriculum_course.course_code,
            syllabusSummary: course.curriculum_course.syllabus_summary,
            prerequisiteExpression: formatPrerequisiteExpression(
              course.curriculum_course.prerequisites
            ),
            prerequisites: course.curriculum_course.prerequisites.map((p) => ({
              type: p.type,
              flag: formatPrereqFlag(p.type),
              requiredCourseId: p.required_course.id.toString(),
              requiredSubjectCode: p.required_course.subject_code,
              requiredCourseName: p.required_course.name,
            })),
          }
        : null,
      subjectCode: course.subject_code,
      classCode: course.class_code,
      name: course.name,
      credits: course.credits,
      theoryPeriods: course.theory_periods,
      practicePeriods: course.practice_periods,
      isConditional: course.is_conditional,
      instructorName: course.instructor_name,
      instructorEmail: course.instructor_email,
      roomDefault: course.room_default,
      syllabusUrl: course.syllabus_url,
      notes: course.notes,
      colorCode: course.color_code,
      status: course.status,
      isManualFinalScore: course.is_manual_final_score,
      finalScore10: course.final_score_10 !== null ? Number(course.final_score_10) : null,
      finalScore4: course.final_score_4 !== null ? Number(course.final_score_4) : null,
      letterGrade: course.letter_grade,
      isPass: course.is_pass,
      targetLetterGrade: course.target_letter_grade,
      schedules: course.schedules.map((s) => this.formatSchedule(s)),
      materials: course.materials.map((m) => ({
        id: m.id.toString(),
        title: m.title,
        materialType: m.material_type,
        category: m.category,
        originalFilename: m.original_filename,
        mimeType: m.mime_type,
        fileSize: m.file_size,
        externalUrl: m.material_type === 'LINK' ? m.file_path : null,
        downloadUrl:
          m.material_type === 'FILE'
            ? `/api/v1/academic/materials/${m.id.toString()}/download`
            : m.material_type === 'LINK'
              ? m.file_path
              : null,
        extractionStatus: m.extraction_status,
        hasExtractedText: Boolean(m.extracted_text),
        createdAt: m.created_at,
      })),
      gradeComponents: course.grade_components.map((g) => ({
        id: g.id.toString(),
        name: g.name,
        weightPercent: Number(g.weight_percent),
        score: g.score !== null ? Number(g.score) : null,
        isFinalExam: g.is_final_exam,
        sortOrder: g.sort_order,
        notes: g.notes,
      })),
      createdAt: course.created_at,
      updatedAt: course.updated_at,
    };
  }

  /**
   * Cập nhật thông tin chi tiết và Thời khóa biểu (schedules) của môn học
   * Hỗ trợ tự quy đổi Tiết bắt đầu -> Tiết kết thúc sang khung giờ HH:mm và cảnh báo trùng TKB trong kỳ
   */
  async updateCourse(userId: bigint, courseId: bigint, input: UpdateCourseInput) {
    const existing = await prisma.course.findUnique({
      where: { id: courseId },
      include: { semester: true },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    let targetSemester = existing.semester;
    if (input.semesterId !== undefined && input.semesterId !== null) {
      const targetSemesterId = BigInt(String(input.semesterId));
      if (targetSemesterId !== existing.semester_id) {
        const destSemester = await prisma.semester.findUnique({
          where: { id: targetSemesterId },
        });
        if (!destSemester || destSemester.user_id !== userId) {
          throw new AppError(404, 'ERR_ACAD_SEMESTER_NOT_FOUND', 'Không tìm thấy học kỳ đích.');
        }

        if (existing.curriculum_course_id !== null) {
          const duplicateInDest = await prisma.course.findFirst({
            where: {
              user_id: userId,
              semester_id: targetSemesterId,
              curriculum_course_id: existing.curriculum_course_id,
              status: { not: CourseStatus.WITHDRAWN },
              id: { not: courseId },
            },
          });
          if (duplicateInDest) {
            throw new AppError(
              409,
              'ERR_ACAD_ALREADY_ENROLLED_IN_SEMESTER',
              `Môn "${existing.name}" đã có trong học kỳ "${destSemester.name}".`
            );
          }
        }

        targetSemester = destSemester;
      }
    }

    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
    });

    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;
    const periodConfig =
      (curriculum?.period_config as unknown as PeriodTimeSlot[]) || IUH_PERIOD_CONFIG;

    // Chuẩn bị dữ liệu lịch học nếu người dùng gửi schedules
    const normalizedSchedules =
      input.schedules !== undefined
        ? input.schedules.map((slot) =>
            this.normalizeScheduleInput(slot, periodConfig, {
              defaultRoom:
                input.roomDefault !== undefined ? input.roomDefault : existing.room_default,
              defaultInstructor:
                input.instructorName !== undefined
                  ? input.instructorName
                  : existing.instructor_name,
              semesterStartDate: targetSemester.start_date,
              semesterEndDate: targetSemester.end_date,
            })
          )
        : undefined;

    // Chuẩn bị điểm tổng kết thủ công nếu có cập nhật finalScore10
    const gradeUpdateData: any = {};
    if (input.finalScore10 !== undefined) {
      if (input.finalScore10 === null) {
        gradeUpdateData.is_manual_final_score = false;
        gradeUpdateData.final_score_10 = null;
        gradeUpdateData.final_score_4 = null;
        gradeUpdateData.letter_grade = null;
        gradeUpdateData.is_pass = null;
      } else {
        const converted = convertScore10ToGrade(Number(input.finalScore10), gradingScale);
        gradeUpdateData.is_manual_final_score = true;
        gradeUpdateData.final_score_10 = converted.roundedScore10;
        gradeUpdateData.final_score_4 = converted.gpa4;
        gradeUpdateData.letter_grade = converted.letterGrade;
        gradeUpdateData.is_pass = converted.isPass;
        if (input.status === undefined) {
          gradeUpdateData.status = converted.isPass
            ? CourseStatus.PASSED
            : CourseStatus.FAILED;
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.course.update({
        where: { id: courseId },
        data: {
          semester_id: targetSemester.id !== existing.semester_id ? targetSemester.id : undefined,
          subject_code:
            input.subjectCode !== undefined
              ? input.subjectCode?.trim() || null
              : undefined,
          class_code:
            input.classCode !== undefined ? input.classCode?.trim() || null : undefined,
          name: input.name !== undefined ? input.name.trim() : undefined,
          credits: input.credits !== undefined ? input.credits : undefined,
          theory_periods:
            input.theoryPeriods !== undefined ? input.theoryPeriods : undefined,
          practice_periods:
            input.practicePeriods !== undefined ? input.practicePeriods : undefined,
          is_conditional:
            input.isConditional !== undefined ? input.isConditional : undefined,
          instructor_name:
            input.instructorName !== undefined
              ? input.instructorName?.trim() || null
              : undefined,
          instructor_email:
            input.instructorEmail !== undefined
              ? input.instructorEmail?.trim() || null
              : undefined,
          room_default:
            input.roomDefault !== undefined
              ? input.roomDefault?.trim() || null
              : undefined,
          syllabus_url:
            input.syllabusUrl !== undefined
              ? input.syllabusUrl?.trim() || null
              : undefined,
          notes: input.notes !== undefined ? input.notes : undefined,
          color_code: input.colorCode !== undefined ? input.colorCode : undefined,
          status: input.status !== undefined ? input.status : gradeUpdateData.status,
          target_letter_grade:
            input.targetLetterGrade !== undefined
              ? input.targetLetterGrade?.trim() || null
              : undefined,
          ...gradeUpdateData,
        },
      });

      if (normalizedSchedules !== undefined) {
        await tx.courseSchedule.deleteMany({
          where: { course_id: courseId },
        });

        if (normalizedSchedules.length > 0) {
          await tx.courseSchedule.createMany({
            data: normalizedSchedules.map((s) => ({
              course_id: courseId,
              ...s,
            })),
          });
        }
      }
    });

    const scheduleWarnings =
      normalizedSchedules !== undefined && normalizedSchedules.length > 0
        ? await this.detectSemesterScheduleConflicts(
            userId,
            targetSemester.id,
            courseId,
            normalizedSchedules
          )
        : [];

    const course = await this.getCourseDetail(userId, courseId);
    return {
      course,
      scheduleWarnings,
    };
  }

  /**
   * Xóa môn học khỏi học kỳ & dọn dẹp các tệp tài liệu vật lý thuộc môn học đó
   */
  async deleteCourse(userId: bigint, courseId: bigint) {
    const existing = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        materials: {
          select: { material_type: true, storage_provider: true, file_path: true },
        },
      },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    for (const mat of existing.materials) {
      if (mat.material_type === 'FILE' && mat.storage_provider === 'LOCAL' && mat.file_path) {
        await storageProvider.deleteFile(mat.file_path);
      }
    }

    await prisma.course.delete({
      where: { id: courseId },
    });
  }

  /**
   * Chuẩn hóa & kiểm tra tính hợp lệ của 1 buổi học trong tuần (quy đổi Tiết -> Giờ nếu cần)
   */
  public normalizeScheduleInput(
    slot: CourseScheduleInput,
    periodConfig: PeriodTimeSlot[],
    defaults: {
      defaultRoom: string | null;
      defaultInstructor: string | null;
      semesterStartDate: Date | null;
      semesterEndDate: Date | null;
    }
  ) {
    let startTime = slot.startTime?.trim();
    let endTime = slot.endTime?.trim();
    const startPeriod = slot.startPeriod ?? null;
    const endPeriod = slot.endPeriod ?? null;

    if (startPeriod !== null && endPeriod !== null && startPeriod > endPeriod) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_SCHEDULE_PERIOD',
        `Tiết bắt đầu (${startPeriod}) không được lớn hơn tiết kết thúc (${endPeriod}).`
      );
    }

    // Tự động suy ra khung giờ HH:mm từ Tiết học nếu không truyền startTime / endTime
    if ((!startTime || !endTime) && startPeriod !== null && endPeriod !== null) {
      const resolved = resolvePeriodsToTimeRange(startPeriod, endPeriod, periodConfig);
      if (!resolved) {
        throw new AppError(
          400,
          'ERR_ACAD_INVALID_SCHEDULE_PERIOD',
          `Không thể quy đổi khoảng Tiết ${startPeriod}-${endPeriod} sang giờ học.`
        );
      }
      startTime = startTime || resolved.startTime;
      endTime = endTime || resolved.endTime;
    }

    if (
      !startTime ||
      !endTime ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)
    ) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_SCHEDULE_TIME',
        'Vui lòng cung cấp startTime/endTime hợp lệ (HH:mm) hoặc cặp startPeriod/endPeriod (1..15).'
      );
    }

    if (startTime >= endTime) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_SCHEDULE_TIME',
        `Giờ bắt đầu (${startTime}) phải nhỏ hơn giờ kết thúc (${endTime}).`
      );
    }

    const startDate = slot.startDate
      ? new Date(slot.startDate)
      : defaults.semesterStartDate;
    const endDate = slot.endDate ? new Date(slot.endDate) : defaults.semesterEndDate;

    if (startDate && endDate && startDate > endDate) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_SCHEDULE_DATES',
        'Ngày bắt đầu lịch học của buổi không được lớn hơn ngày kết thúc.'
      );
    }

    const excludedDates = Array.isArray(slot.excludedDates)
      ? Array.from(
          new Set(
            slot.excludedDates
              .map((d) => String(d).trim().slice(0, 10))
              .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
          )
        ).sort()
      : [];

    let sessionType: ScheduleSessionType = ScheduleSessionType.THEORY;
    if (slot.sessionType === 'PRACTICE') sessionType = ScheduleSessionType.PRACTICE;
    else if (slot.sessionType === 'OTHER') sessionType = ScheduleSessionType.OTHER;

    return {
      session_type: sessionType,
      day_of_week: slot.dayOfWeek,
      start_time: startTime,
      end_time: endTime,
      start_period: startPeriod,
      end_period: endPeriod,
      room: slot.room !== undefined ? slot.room?.trim() || null : defaults.defaultRoom,
      instructor:
        slot.instructor !== undefined
          ? slot.instructor?.trim() || null
          : defaults.defaultInstructor,
      start_date: startDate,
      end_date: endDate,
      week_interval: slot.weekInterval ?? 1,
      excluded_dates: excludedDates as any,
    };
  }

  /**
   * Phát hiện cảnh báo trùng giờ học giữa môn vừa lưu với các môn khác trong cùng Học kỳ
   */
  private async detectSemesterScheduleConflicts(
    userId: bigint,
    semesterId: bigint,
    currentCourseId: bigint,
    newSlots: Array<{
      day_of_week: number;
      start_time: string;
      end_time: string;
      start_date: Date | null;
      end_date: Date | null;
    }>
  ): Promise<ScheduleConflictWarning[]> {
    const otherCourses = await prisma.course.findMany({
      where: {
        user_id: userId,
        semester_id: semesterId,
        id: { not: currentCourseId },
        status: { not: CourseStatus.WITHDRAWN },
      },
      include: {
        schedules: true,
      },
    });

    const warnings: ScheduleConflictWarning[] = [];

    for (const slot of newSlots) {
      for (const other of otherCourses) {
        for (const otherSlot of other.schedules) {
          if (slot.day_of_week !== otherSlot.day_of_week) continue;

          // Kiểm tra giao nhau khung giờ: [A_start, A_end) giao [B_start, B_end)
          const timeOverlap =
            slot.start_time < otherSlot.end_time && slot.end_time > otherSlot.start_time;
          if (!timeOverlap) continue;

          // Kiểm tra giao nhau khoảng ngày nếu cả 2 đều có ngày hiệu lực
          if (slot.start_date && slot.end_date && otherSlot.start_date && otherSlot.end_date) {
            if (slot.start_date > otherSlot.end_date || slot.end_date < otherSlot.start_date) {
              continue;
            }
          }

          const dayLabel = DAY_LABELS[slot.day_of_week] || `Thứ ${slot.day_of_week + 1}`;
          warnings.push({
            dayOfWeek: slot.day_of_week,
            dayLabel,
            timeRange: `${slot.start_time} - ${slot.end_time}`,
            conflictingCourseId: other.id.toString(),
            conflictingCourseName: other.name,
            conflictingRoom: otherSlot.room,
            message: `Trùng lịch vào ${dayLabel} (${slot.start_time}-${slot.end_time}) với môn "${other.name}" (${otherSlot.start_time}-${otherSlot.end_time}).`,
          });
        }
      }
    }

    return warnings;
  }

  private formatSchedule(s: any) {
    return {
      id: s.id.toString(),
      sessionType: s.session_type,
      dayOfWeek: s.day_of_week,
      dayLabel: DAY_LABELS[s.day_of_week] || `Ngày ${s.day_of_week}`,
      startTime: s.start_time,
      endTime: s.end_time,
      startPeriod: s.start_period,
      endPeriod: s.end_period,
      room: s.room,
      instructor: s.instructor,
      startDate: s.start_date,
      endDate: s.end_date,
      weekInterval: s.week_interval,
      excludedDates: Array.isArray(s.excluded_dates) ? s.excluded_dates : [],
    };
  }
}

export const courseService = new CourseService();
