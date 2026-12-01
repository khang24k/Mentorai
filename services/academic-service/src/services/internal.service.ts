import prisma from '../config/database';
import { convertScore10ToGrade, IUH_GRADING_SCALE } from '../config/grading.config';
import { CourseStatus, MaterialType, SemesterStatus } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import { GradingScaleRule } from '../types';
import { storageProvider } from '../utils/storage.provider';
import {
  computeChronologicalGpaTrends,
  computeCourseGradeBreakdown,
  roundTo2,
} from './grade.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

/**
 * Chuyển chuỗi YYYY-MM-DD hoặc Date thành Date UTC 00:00:00 (kiểm tra tính hợp lệ lịch)
 */
export function parseIsoDateUtc(input: string | Date): Date {
  const raw = input instanceof Date ? input.toISOString().slice(0, 10) : String(input).trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    throw new AppError(
      400,
      'ERR_ACAD_INVALID_DATE_RANGE',
      `Định dạng ngày "${raw}" không hợp lệ (cần YYYY-MM-DD).`
    );
  }

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const utc = new Date(Date.UTC(year, month - 1, day));

  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new AppError(
      400,
      'ERR_ACAD_INVALID_DATE_RANGE',
      `Ngày "${raw}" không tồn tại trên lịch.`
    );
  }

  return utc;
}

export function formatIsoDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

/**
 * Thứ trong tuần chuẩn ISO: 1 = Thứ 2 .. 7 = Chủ nhật
 */
export function getIsoDayOfWeekUtc(d: Date): number {
  const day = d.getUTCDay();
  return day === 0 ? 7 : day;
}

export function getMondayOfWeekUtc(d: Date): Date {
  const isoDay = getIsoDayOfWeekUtc(d);
  return addDaysUtc(d, -(isoDay - 1));
}

export interface ScheduleOccurrenceItem {
  scheduleId: string;
  courseId: string;
  semesterId: string;
  semesterName: string;
  subjectCode: string | null;
  classCode: string | null;
  courseName: string;
  sessionType: string;
  date: string;
  dayOfWeek: number;
  dayLabel: string;
  startTime: string;
  endTime: string;
  startDateTime: string;
  endDateTime: string;
  startPeriod: number | null;
  endPeriod: number | null;
  room: string | null;
  instructor: string | null;
  colorCode: string | null;
  isConditional: boolean;
}

/**
 * Hàm thuần bung các buổi học lặp hàng tuần/cách tuần thành sự kiện lịch cụ thể trong [rangeStart, rangeEnd]
 */
export function expandScheduleOccurrences(
  slots: Array<{
    scheduleId: string;
    courseId: string;
    semesterId: string;
    semesterName: string;
    subjectCode: string | null;
    classCode: string | null;
    courseName: string;
    sessionType: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    startPeriod: number | null;
    endPeriod: number | null;
    room: string | null;
    instructor: string | null;
    colorCode: string | null;
    isConditional: boolean;
    effectiveStartDate: Date | null;
    effectiveEndDate: Date | null;
    weekInterval: number;
    excludedDates: string[];
  }>,
  rangeStart: Date,
  rangeEnd: Date
): ScheduleOccurrenceItem[] {
  const occurrences: ScheduleOccurrenceItem[] = [];

  for (const slot of slots) {
    if (slot.dayOfWeek < 1 || slot.dayOfWeek > 7) continue;

    if (slot.effectiveStartDate && slot.effectiveStartDate > rangeEnd) continue;
    if (slot.effectiveEndDate && slot.effectiveEndDate < rangeStart) continue;

    const effectiveMaxEnd =
      slot.effectiveEndDate && slot.effectiveEndDate < rangeEnd
        ? slot.effectiveEndDate
        : rangeEnd;

    const anchorDate = slot.effectiveStartDate || rangeStart;
    const deltaDays = (slot.dayOfWeek - getIsoDayOfWeekUtc(anchorDate) + 7) % 7;
    const firstMatch = addDaysUtc(anchorDate, deltaDays);

    if (firstMatch > effectiveMaxEnd) continue;

    const stepDays = 7 * Math.max(1, slot.weekInterval || 1);
    let current = firstMatch;

    if (current < rangeStart) {
      const diffDays = Math.floor((rangeStart.getTime() - current.getTime()) / DAY_MS);
      const stepsToSkip = Math.ceil(diffDays / stepDays);
      current = addDaysUtc(current, stepsToSkip * stepDays);
    }

    const excludedSet = new Set(slot.excludedDates || []);

    while (current <= effectiveMaxEnd) {
      const dateStr = formatIsoDateUtc(current);
      if (!excludedSet.has(dateStr)) {
        occurrences.push({
          scheduleId: slot.scheduleId,
          courseId: slot.courseId,
          semesterId: slot.semesterId,
          semesterName: slot.semesterName,
          subjectCode: slot.subjectCode,
          classCode: slot.classCode,
          courseName: slot.courseName,
          sessionType: slot.sessionType,
          date: dateStr,
          dayOfWeek: slot.dayOfWeek,
          dayLabel: DAY_LABELS[slot.dayOfWeek] || `Ngày ${slot.dayOfWeek}`,
          startTime: slot.startTime,
          endTime: slot.endTime,
          startDateTime: `${dateStr}T${slot.startTime}:00+07:00`,
          endDateTime: `${dateStr}T${slot.endTime}:00+07:00`,
          startPeriod: slot.startPeriod,
          endPeriod: slot.endPeriod,
          room: slot.room,
          instructor: slot.instructor,
          colorCode: slot.colorCode,
          isConditional: slot.isConditional,
        });
      }
      current = addDaysUtc(current, stepDays);
    }
  }

  occurrences.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.startTime !== b.startTime) return a.startTime.localeCompare(b.startTime);
    return a.courseName.localeCompare(b.courseName);
  });

  return occurrences;
}

export class InternalAcademicService {
  /**
   * GET /internal/academic/users/:userId/schedule
   * Phục vụ task-service (Calendar) & ai-assistant-service (Schedule Optimizer)
   */
  async getUserSchedule(
    userId: bigint,
    options: {
      startDate?: string;
      endDate?: string;
      semesterId?: bigint;
    }
  ) {
    let rangeStart: Date;
    let rangeEnd: Date;

    if (options.startDate && options.endDate) {
      rangeStart = parseIsoDateUtc(options.startDate);
      rangeEnd = parseIsoDateUtc(options.endDate);
    } else if (options.startDate) {
      rangeStart = parseIsoDateUtc(options.startDate);
      rangeEnd = addDaysUtc(rangeStart, 6);
    } else if (options.endDate) {
      rangeEnd = parseIsoDateUtc(options.endDate);
      rangeStart = addDaysUtc(rangeEnd, -6);
    } else {
      // Mặc định tuần hiện tại theo múi giờ Việt Nam (UTC+7)
      const vnTodayStr = new Date(Date.now() + 7 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const vnToday = parseIsoDateUtc(vnTodayStr);
      rangeStart = getMondayOfWeekUtc(vnToday);
      rangeEnd = addDaysUtc(rangeStart, 6);
    }

    if (rangeEnd < rangeStart) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_DATE_RANGE',
        'endDate phải lớn hơn hoặc bằng startDate.'
      );
    }

    const spanDays = Math.floor((rangeEnd.getTime() - rangeStart.getTime()) / DAY_MS) + 1;
    if (spanDays > 366) {
      throw new AppError(
        400,
        'ERR_ACAD_INVALID_DATE_RANGE',
        'Khoảng thời gian truy vấn lịch học tối đa 366 ngày mỗi lần.'
      );
    }

    const whereClause: any = {
      user_id: userId,
      status: { not: CourseStatus.WITHDRAWN },
    };

    if (options.semesterId !== undefined) {
      whereClause.semester_id = options.semesterId;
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
            start_date: true,
            end_date: true,
          },
        },
        schedules: {
          orderBy: [{ day_of_week: 'asc' }, { start_time: 'asc' }],
        },
      },
    });

    const expandCandidates: Parameters<typeof expandScheduleOccurrences>[0] = [];
    const weeklySlots: any[] = [];

    for (const course of courses) {
      for (const slot of course.schedules) {
        const effectiveStartDate = slot.start_date
          ? parseIsoDateUtc(slot.start_date)
          : course.semester.start_date
            ? parseIsoDateUtc(course.semester.start_date)
            : null;
        const effectiveEndDate = slot.end_date
          ? parseIsoDateUtc(slot.end_date)
          : course.semester.end_date
            ? parseIsoDateUtc(course.semester.end_date)
            : null;

        // Nếu không truyền semesterId và slot/học kỳ không có mốc ngày hiệu lực,
        // chỉ hiển thị các môn đang học hoặc dự kiến (loại bỏ môn đã hoàn tất không rõ ngày)
        if (options.semesterId === undefined && !effectiveStartDate && !effectiveEndDate) {
          const isCurrentOrPlannedCourse =
            course.status === CourseStatus.IN_PROGRESS ||
            course.status === CourseStatus.PLANNED;
          const isCurrentOrPlannedSemester =
            course.semester.status === SemesterStatus.ONGOING ||
            course.semester.status === SemesterStatus.PLANNED;
          if (!isCurrentOrPlannedCourse && !isCurrentOrPlannedSemester) {
            continue;
          }
        }

        // Nếu có khoảng ngày hiệu lực, kiểm tra có giao với [rangeStart, rangeEnd] không
        if (effectiveStartDate && effectiveStartDate > rangeEnd) continue;
        if (effectiveEndDate && effectiveEndDate < rangeStart) continue;

        const excludedDates = Array.isArray(slot.excluded_dates)
          ? (slot.excluded_dates as string[])
          : [];

        const resolvedRoom = slot.room || course.room_default;
        const resolvedInstructor = slot.instructor || course.instructor_name;

        weeklySlots.push({
          scheduleId: slot.id.toString(),
          courseId: course.id.toString(),
          semesterId: course.semester.id.toString(),
          semesterName: course.semester.name,
          subjectCode: course.subject_code,
          classCode: course.class_code,
          courseName: course.name,
          courseStatus: course.status,
          sessionType: slot.session_type,
          dayOfWeek: slot.day_of_week,
          dayLabel: DAY_LABELS[slot.day_of_week] || `Ngày ${slot.day_of_week}`,
          startTime: slot.start_time,
          endTime: slot.end_time,
          startPeriod: slot.start_period,
          endPeriod: slot.end_period,
          room: resolvedRoom,
          instructor: resolvedInstructor,
          startDate: effectiveStartDate ? formatIsoDateUtc(effectiveStartDate) : null,
          endDate: effectiveEndDate ? formatIsoDateUtc(effectiveEndDate) : null,
          weekInterval: slot.week_interval,
          excludedDates,
          colorCode: course.color_code,
          isConditional: course.is_conditional,
        });

        expandCandidates.push({
          scheduleId: slot.id.toString(),
          courseId: course.id.toString(),
          semesterId: course.semester.id.toString(),
          semesterName: course.semester.name,
          subjectCode: course.subject_code,
          classCode: course.class_code,
          courseName: course.name,
          sessionType: slot.session_type,
          dayOfWeek: slot.day_of_week,
          startTime: slot.start_time,
          endTime: slot.end_time,
          startPeriod: slot.start_period,
          endPeriod: slot.end_period,
          room: resolvedRoom,
          instructor: resolvedInstructor,
          colorCode: course.color_code,
          isConditional: course.is_conditional,
          effectiveStartDate,
          effectiveEndDate,
          weekInterval: slot.week_interval,
          excludedDates,
        });
      }
    }

    const occurrences = expandScheduleOccurrences(
      expandCandidates,
      rangeStart,
      rangeEnd
    );

    return {
      userId: userId.toString(),
      timezone: 'Asia/Ho_Chi_Minh',
      range: {
        startDate: formatIsoDateUtc(rangeStart),
        endDate: formatIsoDateUtc(rangeEnd),
        daysCount: spanDays,
      },
      totalOccurrences: occurrences.length,
      occurrences,
      weeklySlots,
    };
  }

  /**
   * GET /internal/academic/users/:userId/performance-summary
   * Phục vụ ai-assistant-service (Academic Advisor)
   */
  async getUserPerformanceSummary(userId: bigint) {
    const [curriculum, semesters] = await Promise.all([
      prisma.curriculum.findUnique({
        where: { user_id: userId },
        select: {
          id: true,
          name: true,
          university: true,
          major: true,
          cohort: true,
          total_required_credits: true,
          grading_scale: true,
        },
      }),
      prisma.semester.findMany({
        where: { user_id: userId },
        orderBy: [{ term_order: 'asc' }, { id: 'asc' }],
        include: {
          courses: {
            where: { status: { not: CourseStatus.WITHDRAWN } },
            orderBy: { id: 'asc' },
            include: {
              grade_components: {
                orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
              },
            },
          },
        },
      }),
    ]);

    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;

    const trends = computeChronologicalGpaTrends(semesters, gradingScale);

    // Thu thập danh sách môn đang học, môn dự kiến, môn nợ chưa qua & môn mạnh/yếu
    const passedSubjectKeys = new Set<string>();
    const allCoursesFlat: Array<{
      semesterName: string;
      termOrder: number;
      course: (typeof semesters)[0]['courses'][0];
    }> = [];

    for (const sem of semesters) {
      for (const c of sem.courses) {
        allCoursesFlat.push({
          semesterName: sem.name,
          termOrder: sem.term_order,
          course: c,
        });

        const key = c.curriculum_course_id
          ? `curr:${c.curriculum_course_id.toString()}`
          : c.subject_code
            ? `sub:${c.subject_code}`
            : `id:${c.id.toString()}`;

        if (c.is_pass === true || c.status === CourseStatus.PASSED) {
          passedSubjectKeys.add(key);
        }
      }
    }

    const activeCourses: any[] = [];
    const plannedCourses: any[] = [];
    const failedNotPassedMap = new Map<string, any>();
    const atRiskInProgress: any[] = [];
    const bestPassedByCourseKey = new Map<
      string,
      {
        courseId: string;
        subjectCode: string | null;
        name: string;
        credits: number;
        finalScore10: number;
        finalScore4: number;
        letterGrade: string;
        semesterName: string;
      }
    >();

    let inProgressCredits = 0;

    for (const item of allCoursesFlat) {
      const c = item.course;
      const key = c.curriculum_course_id
        ? `curr:${c.curriculum_course_id.toString()}`
        : c.subject_code
          ? `sub:${c.subject_code}`
          : `id:${c.id.toString()}`;

      if (c.status === CourseStatus.IN_PROGRESS) {
        if (!c.is_conditional) {
          inProgressCredits += c.credits;
        }

        const f10 = c.final_score_10 !== null ? Number(c.final_score_10) : null;
        const f4 = c.final_score_4 !== null ? Number(c.final_score_4) : null;

        const breakdown = computeCourseGradeBreakdown(c.grade_components, gradingScale, {
          isManualFinalScore: c.is_manual_final_score,
          finalScore10: f10,
          finalScore4: f4,
          letterGrade: c.letter_grade,
          isPass: c.is_pass,
          targetLetterGrade: c.target_letter_grade,
        });

        const riskReasons: string[] = [];
        if (
          breakdown.currentProgress.currentProvisionalAverage10 !== null &&
          breakdown.currentProgress.currentProvisionalAverage10 < 5.0
        ) {
          riskReasons.push(
            `Điểm trung bình tạm tính hiện tại thấp (${breakdown.currentProgress.currentProvisionalAverage10}/10).`
          );
        }
        if (
          breakdown.passProjection &&
          !breakdown.passProjection.isAchievable
        ) {
          riskReasons.push('Không còn khả năng đạt ngưỡng qua môn (D) trên phần điểm còn lại.');
        } else if (
          breakdown.passProjection?.requiredAverageRemainingScore !== null &&
          breakdown.passProjection?.requiredAverageRemainingScore !== undefined &&
          breakdown.passProjection.requiredAverageRemainingScore >= 7.5
        ) {
          riskReasons.push(
            `Cần đạt tối thiểu ${breakdown.passProjection.requiredAverageRemainingScore}/10 ở phần trọng số còn lại mới đủ điểm qua môn.`
          );
        }
        if (
          breakdown.targetProjection &&
          !breakdown.targetProjection.isAchievable
        ) {
          riskReasons.push(
            `Mục tiêu điểm "${c.target_letter_grade}" hiện không còn đạt được với số điểm đã có.`
          );
        }

        const activeItem = {
          courseId: c.id.toString(),
          semesterId: c.semester_id.toString(),
          semesterName: item.semesterName,
          subjectCode: c.subject_code,
          name: c.name,
          credits: c.credits,
          isConditional: c.is_conditional,
          targetLetterGrade: c.target_letter_grade,
          gradeComponents: breakdown.components,
          weightsSummary: breakdown.weightsSummary,
          currentProgress: breakdown.currentProgress,
          passProjection: breakdown.passProjection,
          targetProjection: breakdown.targetProjection,
        };

        activeCourses.push(activeItem);

        if (riskReasons.length > 0) {
          atRiskInProgress.push({
            courseId: c.id.toString(),
            subjectCode: c.subject_code,
            name: c.name,
            credits: c.credits,
            semesterName: item.semesterName,
            currentProvisionalAverage10:
              breakdown.currentProgress.currentProvisionalAverage10,
            reasons: riskReasons,
          });
        }
      } else if (c.status === CourseStatus.PLANNED) {
        plannedCourses.push({
          courseId: c.id.toString(),
          semesterId: c.semester_id.toString(),
          semesterName: item.semesterName,
          subjectCode: c.subject_code,
          name: c.name,
          credits: c.credits,
          isConditional: c.is_conditional,
        });
      }

      if (
        (c.status === CourseStatus.FAILED || c.is_pass === false) &&
        !passedSubjectKeys.has(key)
      ) {
        failedNotPassedMap.set(key, {
          courseId: c.id.toString(),
          subjectCode: c.subject_code,
          name: c.name,
          credits: c.credits,
          isConditional: c.is_conditional,
          semesterName: item.semesterName,
          finalScore10: c.final_score_10 !== null ? Number(c.final_score_10) : null,
          letterGrade: c.letter_grade,
        });
      }

      if (
        !c.is_conditional &&
        (c.status === CourseStatus.PASSED || c.is_pass === true) &&
        c.final_score_10 !== null
      ) {
        const s10 = Number(c.final_score_10);
        const converted = convertScore10ToGrade(s10, gradingScale);
        const existingBest = bestPassedByCourseKey.get(key);
        if (!existingBest || s10 > existingBest.finalScore10) {
          bestPassedByCourseKey.set(key, {
            courseId: c.id.toString(),
            subjectCode: c.subject_code,
            name: c.name,
            credits: c.credits,
            finalScore10: s10,
            finalScore4:
              c.final_score_4 !== null ? Number(c.final_score_4) : converted.gpa4,
            letterGrade: c.letter_grade || converted.letterGrade,
            semesterName: item.semesterName,
          });
        }
      }
    }

    const sortedPassed = Array.from(bestPassedByCourseKey.values()).sort(
      (a, b) => b.finalScore10 - a.finalScore10
    );

    const totalRequiredCredits = curriculum?.total_required_credits ?? 0;
    const accumulatedCredits = trends.summary.accumulatedCredits;
    const remainingCredits = Math.max(0, totalRequiredCredits - accumulatedCredits);
    const completionPercentage =
      totalRequiredCredits > 0
        ? Math.min(100, roundTo2((accumulatedCredits / totalRequiredCredits) * 100))
        : 0;

    return {
      userId: userId.toString(),
      curriculum: curriculum
        ? {
            id: curriculum.id.toString(),
            name: curriculum.name,
            university: curriculum.university,
            major: curriculum.major,
            cohort: curriculum.cohort,
            totalRequiredCredits: curriculum.total_required_credits,
          }
        : null,
      overall: {
        cpa4: trends.summary.currentCpa4,
        cpa10: trends.summary.currentCpa10,
        accumulatedCredits,
        totalRequiredCredits,
        remainingCredits,
        completionPercentage,
        inProgressCredits,
        academicStanding: trends.summary.academicStanding,
      },
      semesterGpaTrends: trends.semesters,
      gradeDistribution: trends.gradeDistribution,
      activeCourses,
      plannedCourses,
      coursesNeedingAttention: {
        failedNotPassed: Array.from(failedNotPassedMap.values()),
        atRiskInProgress,
      },
      highlights: {
        strongestSubjects: sortedPassed.slice(0, 5),
        weakestPassedSubjects: sortedPassed.slice(-5).reverse(),
      },
    };
  }

  /**
   * GET /internal/academic/materials/:materialId/content
   * Phục vụ ai-assistant-service (Summarize & Quiz Generation)
   */
  async getMaterialContent(materialId: bigint, ownerUserIdFilter?: bigint) {
    const material = await prisma.courseMaterial.findUnique({
      where: { id: materialId },
      include: {
        course: {
          select: {
            id: true,
            name: true,
            subject_code: true,
            semester_id: true,
          },
        },
      },
    });

    if (
      !material ||
      (ownerUserIdFilter !== undefined && material.user_id !== ownerUserIdFilter)
    ) {
      throw new AppError(
        404,
        'ERR_ACAD_MATERIAL_NOT_FOUND',
        'Không tìm thấy tài liệu môn học.'
      );
    }

    const extractedText = material.extracted_text ?? null;
    const absoluteFilePath =
      material.material_type === MaterialType.FILE &&
      material.storage_provider === 'LOCAL' &&
      material.file_path
        ? storageProvider.getAbsolutePath(material.file_path)
        : null;

    return {
      materialId: material.id.toString(),
      userId: material.user_id.toString(),
      courseId: material.course_id.toString(),
      course: {
        id: material.course.id.toString(),
        name: material.course.name,
        subjectCode: material.course.subject_code,
        semesterId: material.course.semester_id.toString(),
      },
      title: material.title,
      materialType: material.material_type,
      category: material.category,
      storageProvider: material.storage_provider,
      filePath: material.material_type === MaterialType.FILE ? material.file_path : null,
      absoluteFilePath,
      externalUrl: material.material_type === MaterialType.LINK ? material.file_path : null,
      originalFilename: material.original_filename,
      mimeType: material.mime_type,
      fileSize: material.file_size,
      extractionStatus: material.extraction_status,
      hasExtractedText: Boolean(extractedText && extractedText.trim().length > 0),
      extractedTextLength: extractedText ? extractedText.length : 0,
      extractedText,
      createdAt: material.created_at,
      updatedAt: material.updated_at,
    };
  }

  /**
   * GET /internal/academic/users/:userId/knowledge-snapshot
   * Tổng hợp toàn bộ Niên giám (khung chương trình, môn tiên quyết), Học kỳ và Môn học (điểm số, lịch học)
   * phục vụ Embedding & Hybrid RAG tại ai-assistant-service.
   */
  async getUserKnowledgeSnapshot(userId: bigint) {
    const [curriculum, semesters] = await Promise.all([
      prisma.curriculum.findUnique({
        where: { user_id: userId },
        include: {
          semesters: {
            orderBy: { semester_order: 'asc' },
            include: {
              groups: {
                orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
                include: {
                  courses: {
                    orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
                    include: {
                      prerequisites: {
                        include: {
                          required_course: {
                            select: {
                              id: true,
                              subject_code: true,
                              name: true,
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.semester.findMany({
        where: { user_id: userId },
        orderBy: [{ term_order: 'asc' }, { id: 'asc' }],
        include: {
          courses: {
            where: { status: { not: CourseStatus.WITHDRAWN } },
            orderBy: { id: 'asc' },
            include: {
              grade_components: {
                orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
              },
              schedules: {
                orderBy: [{ day_of_week: 'asc' }, { start_time: 'asc' }],
              },
            },
          },
        },
      }),
    ]);

    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;
    const trends = computeChronologicalGpaTrends(semesters, gradingScale);
    const trendBySemesterId = new Map<string, any>();
    for (const s of trends.semesters) {
      trendBySemesterId.set(String(s.semesterId), s);
    }

    const passedCurriculumCourseIds = new Set<string>();
    const passedSubjectCodes = new Set<string>();
    for (const sem of semesters) {
      for (const c of sem.courses) {
        if (c.is_pass === true || c.status === CourseStatus.PASSED) {
          if (c.curriculum_course_id) {
            passedCurriculumCourseIds.add(c.curriculum_course_id.toString());
          }
          if (c.subject_code) {
            passedSubjectCodes.add(c.subject_code.trim().toUpperCase());
          }
        }
      }
    }

    const formattedCurriculum = curriculum
      ? {
          id: curriculum.id.toString(),
          name: curriculum.name,
          university: curriculum.university,
          major: curriculum.major,
          cohort: curriculum.cohort,
          totalRequiredCredits: curriculum.total_required_credits,
          semesters: curriculum.semesters.map((cs) => ({
            id: cs.id.toString(),
            semesterOrder: cs.semester_order,
            name: cs.name,
            groups: cs.groups.map((g) => ({
              id: g.id.toString(),
              name: g.name,
              groupType: g.group_type,
              requiredCredits: g.required_credits,
              courses: g.courses.map((cc) => ({
                id: cc.id.toString(),
                subjectCode: cc.subject_code,
                courseCode: cc.course_code,
                name: cc.name,
                credits: cc.credits,
                theoryPeriods: cc.theory_periods,
                practicePeriods: cc.practice_periods,
                isConditional: cc.is_conditional,
                isPassed:
                  passedCurriculumCourseIds.has(cc.id.toString()) ||
                  passedSubjectCodes.has(cc.subject_code.trim().toUpperCase()),
                prerequisites: cc.prerequisites.map((pr) => ({
                  type: pr.type,
                  requiredSubjectCode: pr.required_course.subject_code,
                  requiredCourseName: pr.required_course.name,
                })),
              })),
            })),
          })),
        }
      : null;

    const formattedSemesters = semesters.map((sem) => {
      const semTrend = trendBySemesterId.get(sem.id.toString());
      return {
        id: sem.id.toString(),
        name: sem.name,
        academicYear: sem.academic_year,
        termOrder: sem.term_order,
        startDate: sem.start_date ? formatIsoDateUtc(parseIsoDateUtc(sem.start_date)) : null,
        endDate: sem.end_date ? formatIsoDateUtc(parseIsoDateUtc(sem.end_date)) : null,
        status: sem.status,
        targetGpa4: sem.target_gpa_4 !== null ? Number(sem.target_gpa_4) : null,
        semesterGpa4: semTrend?.gpa4 ?? null,
        semesterGpa10: semTrend?.gpa10 ?? null,
        earnedCredits: semTrend?.earnedCredits ?? null,
        courses: sem.courses.map((c) => {
          const f10 = c.final_score_10 !== null ? Number(c.final_score_10) : null;
          const f4 = c.final_score_4 !== null ? Number(c.final_score_4) : null;
          const breakdown = computeCourseGradeBreakdown(c.grade_components, gradingScale, {
            isManualFinalScore: c.is_manual_final_score,
            finalScore10: f10,
            finalScore4: f4,
            letterGrade: c.letter_grade,
            isPass: c.is_pass,
            targetLetterGrade: c.target_letter_grade,
          });

          return {
            id: c.id.toString(),
            semesterId: sem.id.toString(),
            semesterName: sem.name,
            subjectCode: c.subject_code,
            classCode: c.class_code,
            name: c.name,
            credits: c.credits,
            isConditional: c.is_conditional,
            status: c.status,
            instructorName: c.instructor_name,
            roomDefault: c.room_default,
            finalScore10: f10,
            finalScore4: f4,
            letterGrade: c.letter_grade,
            isPass: c.is_pass,
            targetLetterGrade: c.target_letter_grade,
            currentProvisionalAverage10: breakdown.currentProgress.currentProvisionalAverage10,
            gradeComponents: breakdown.components,
            schedules: c.schedules.map((s) => ({
              dayOfWeek: s.day_of_week,
              dayLabel: DAY_LABELS[s.day_of_week] || `Ngày ${s.day_of_week}`,
              startTime: s.start_time,
              endTime: s.end_time,
              room: s.room || c.room_default,
              sessionType: s.session_type,
            })),
          };
        }),
      };
    });

    return {
      userId: userId.toString(),
      generatedAt: new Date().toISOString(),
      overall: {
        cpa4: trends.summary.currentCpa4,
        cpa10: trends.summary.currentCpa10,
        accumulatedCredits: trends.summary.accumulatedCredits,
        totalRequiredCredits: curriculum?.total_required_credits ?? 0,
        academicStanding: trends.summary.academicStanding,
      },
      curriculum: formattedCurriculum,
      semesters: formattedSemesters,
    };
  }
}

export const internalAcademicService = new InternalAcademicService();

