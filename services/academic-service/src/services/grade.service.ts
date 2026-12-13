import prisma from '../config/database';
import { convertScore10ToGrade, IUH_GRADING_SCALE } from '../config/grading.config';
import { CourseStatus } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import { GradingScaleRule } from '../types';

export type GradePresetType = 'THEORY_ONLY' | 'THEORY_PRACTICE';

export interface GradeComponentInput {
  name: string;
  weightPercent?: number;
  score?: number | null;
  scores?: number[];
  isFinalExam?: boolean;
  sortOrder?: number;
  notes?: string | null;
}

export interface GradeScorePatchInput {
  componentId?: string | number;
  id?: string | number;
  name?: string;
  score: number | null;
}

export interface UpdateCourseGradesInput {
  components?: GradeComponentInput[];
  preset?: GradePresetType;
  scores?: GradeScorePatchInput[];
  manualFinalScore10?: number | null;
  targetLetterGrade?: string | null;
}

export const GRADE_COMPONENT_PRESETS: Record<GradePresetType, GradeComponentInput[]> = {
  THEORY_ONLY: [
    { name: 'Thường kỳ', weightPercent: 20, score: null, isFinalExam: false, sortOrder: 1 },
    { name: 'Giữa kỳ', weightPercent: 30, score: null, isFinalExam: false, sortOrder: 2 },
    { name: 'Cuối kỳ', weightPercent: 50, score: null, isFinalExam: true, sortOrder: 3 },
  ],
  THEORY_PRACTICE: [
    { name: 'Thường kỳ', weightPercent: 15, score: null, isFinalExam: false, sortOrder: 1 },
    { name: 'Thực hành', weightPercent: 20, score: null, isFinalExam: false, sortOrder: 2 },
    { name: 'Giữa kỳ', weightPercent: 25, score: null, isFinalExam: false, sortOrder: 3 },
    { name: 'Cuối kỳ', weightPercent: 40, score: null, isFinalExam: true, sortOrder: 4 },
  ],
};

export function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function serializeComponentScoresToNotes(
  scores: number[],
  plainNotes?: string | null
): string | null {
  const cleanNote = plainNotes?.trim() || null;
  if (scores.length === 0) {
    return cleanNote;
  }

  const roundedScores = scores.map(roundTo2);
  if (cleanNote) {
    const withNote = JSON.stringify({ scores: roundedScores, note: cleanNote });
    if (withNote.length <= 255) {
      return withNote;
    }
  }

  const scoresOnly = JSON.stringify({ scores: roundedScores });
  return scoresOnly.length <= 255 ? scoresOnly : null;
}

export function parseComponentScores(comp: {
  score: any;
  notes?: string | null;
}): { scores: number[]; note: string | null } {
  const rawNotes = typeof comp.notes === 'string' ? comp.notes.trim() : '';
  if (rawNotes.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawNotes) as { scores?: unknown; note?: unknown };
      if (Array.isArray(parsed.scores)) {
        const validScores = parsed.scores
          .map((item) => Number(item))
          .filter((n) => Number.isFinite(n) && n >= 0 && n <= 10)
          .map(roundTo2);
        return {
          scores: validScores,
          note: typeof parsed.note === 'string' && parsed.note.trim() ? parsed.note.trim() : null,
        };
      }
    } catch {
      // Fallback sang định dạng ghi chú văn bản thường
    }
  }

  const singleScore =
    comp.score !== null && comp.score !== undefined ? [roundTo2(Number(comp.score))] : [];
  return {
    scores: singleScore,
    note: rawNotes || null,
  };
}

export function getAcademicStandingLabel(gpa4: number | null): string | null {
  if (gpa4 === null) return null;
  if (gpa4 >= 3.6) return 'Xuất sắc';
  if (gpa4 >= 3.2) return 'Giỏi';
  if (gpa4 >= 2.5) return 'Khá';
  if (gpa4 >= 2.0) return 'Trung bình';
  if (gpa4 >= 1.0) return 'Yếu';
  return 'Kém';
}

export interface GradeProjectionItem {
  letterGrade: string;
  minScore10: number;
  gpa4: number;
  isPassTier: boolean;
  requiredAverageRemainingScore: number | null;
  isAlreadySecured: boolean;
  isAchievable: boolean;
}

/**
 * Tính toán điểm hiện tại và bảng dự phóng điểm cần đạt trên phần trọng số còn lại
 */
export function computeCourseGradeBreakdown(
  components: Array<{
    id?: bigint | string;
    name: string;
    weight_percent: any;
    score: any;
    is_final_exam: boolean;
    sort_order: number;
    notes?: string | null;
  }>,
  gradingScale: GradingScaleRule[],
  courseMeta: {
    isManualFinalScore: boolean;
    finalScore10: number | null;
    finalScore4: number | null;
    letterGrade: string | null;
    isPass: boolean | null;
    targetLetterGrade: string | null;
  }
) {
  let totalWeight = 0;
  let gradedWeight = 0;
  let accumulatedExact = 0;

  const formattedComponents = components.map((c, idx) => {
    const weight = Number(c.weight_percent);
    const score = c.score !== null && c.score !== undefined ? Number(c.score) : null;
    const parsed = parseComponentScores(c);
    const weightedContribution = score !== null ? roundTo2((score * weight) / 100) : null;

    totalWeight += weight;
    if (score !== null) {
      gradedWeight += weight;
      accumulatedExact += (score * weight) / 100;
    }

    return {
      id: c.id !== undefined ? c.id.toString() : `temp-${idx + 1}`,
      name: c.name,
      weightPercent: roundTo2(weight),
      score,
      scores: parsed.scores,
      weightedContribution,
      isFinalExam: Boolean(c.is_final_exam),
      sortOrder: c.sort_order,
      notes: parsed.note,
    };
  });

  const roundedTotalWeight = roundTo2(totalWeight);
  const roundedGradedWeight = roundTo2(gradedWeight);
  const remainingWeight = roundTo2(Math.max(0, roundedTotalWeight - roundedGradedWeight));
  const isWeightComplete =
    components.length > 0 && Math.abs(roundedTotalWeight - 100) <= 0.01;
  const isAllComponentsGraded =
    isWeightComplete && components.every((c) => c.score !== null && c.score !== undefined);

  const currentAccumulatedScore10 =
    gradedWeight > 0 ? roundTo2(accumulatedExact) : components.length > 0 ? 0 : null;
  const currentProvisionalAverage10 =
    gradedWeight > 0 ? roundTo2((accumulatedExact / gradedWeight) * 100) : null;

  const passingRules = (Array.isArray(gradingScale) && gradingScale.length > 0
    ? gradingScale
    : IUH_GRADING_SCALE
  )
    .filter((r) => r.isPass)
    .slice()
    .sort((a, b) => b.minScore10 - a.minScore10);

  // Tính dự phóng cho từng mức điểm đạt (A+, A, ..., D)
  const projections: GradeProjectionItem[] = [];

  if (components.length > 0 && isWeightComplete) {
    for (const rule of passingRules) {
      if (remainingWeight > 0) {
        const needed = (rule.minScore10 - accumulatedExact) / (remainingWeight / 100);
        const clampedNeeded = needed <= 0 ? 0 : roundTo2(needed);
        projections.push({
          letterGrade: rule.letterGrade,
          minScore10: rule.minScore10,
          gpa4: rule.gpa4,
          isPassTier: true,
          requiredAverageRemainingScore: clampedNeeded,
          isAlreadySecured: needed <= 0,
          isAchievable: needed <= 10.0001,
        });
      } else {
        const effectiveFinal10 =
          courseMeta.finalScore10 !== null
            ? courseMeta.finalScore10
            : Math.round(Math.max(0, Math.min(10, accumulatedExact)) * 10) / 10;
        const achieved = effectiveFinal10 >= rule.minScore10;
        projections.push({
          letterGrade: rule.letterGrade,
          minScore10: rule.minScore10,
          gpa4: rule.gpa4,
          isPassTier: true,
          requiredAverageRemainingScore: null,
          isAlreadySecured: achieved,
          isAchievable: achieved,
        });
      }
    }
  } else if (courseMeta.finalScore10 !== null) {
    for (const rule of passingRules) {
      const achieved = courseMeta.finalScore10 >= rule.minScore10;
      projections.push({
        letterGrade: rule.letterGrade,
        minScore10: rule.minScore10,
        gpa4: rule.gpa4,
        isPassTier: true,
        requiredAverageRemainingScore: null,
        isAlreadySecured: achieved,
        isAchievable: achieved,
      });
    }
  }

  const lowestPassRule =
    passingRules.length > 0 ? passingRules[passingRules.length - 1] : null;
  const passProjection = lowestPassRule
    ? projections.find((p) => p.letterGrade === lowestPassRule.letterGrade) || null
    : null;

  const normalizedTarget = courseMeta.targetLetterGrade?.trim().toUpperCase() || null;
  const targetProjection = normalizedTarget
    ? projections.find((p) => p.letterGrade.toUpperCase() === normalizedTarget) || null
    : null;

  return {
    components: formattedComponents,
    weightsSummary: {
      totalWeightPercent: roundedTotalWeight,
      isWeightComplete,
      gradedWeightPercent: roundedGradedWeight,
      remainingWeightPercent: remainingWeight,
      isAllComponentsGraded,
    },
    currentProgress: {
      currentAccumulatedScore10,
      currentProvisionalAverage10,
    },
    projections,
    passProjection,
    targetProjection,
  };
}

/**
 * Thống kê GPA một học kỳ (luôn loại trừ học phần điều kiện is_conditional = true và WITHDRAWN)
 */
export function computeSemesterGpaMetrics(
  courses: Array<{
    credits: number;
    is_conditional: boolean;
    status: CourseStatus;
    final_score_10: any;
    final_score_4: any;
    is_pass: boolean | null;
  }>,
  gradingScale: GradingScaleRule[]
) {
  const active = courses.filter((c) => c.status !== CourseStatus.WITHDRAWN);

  let registeredCredits = 0;
  let displayCredits = 0;
  let earnedCredits = 0;
  let failedCredits = 0;
  let remainingUngradedCredits = 0;
  let gradedCredits = 0;
  let weighted10 = 0;
  let weighted4 = 0;

  for (const c of active) {
    displayCredits += c.credits;
    if (c.is_conditional) continue;

    registeredCredits += c.credits;

    if (c.final_score_10 !== null && c.credits > 0) {
      const score10 = Number(c.final_score_10);
      const converted = convertScore10ToGrade(score10, gradingScale);
      const score4 = c.final_score_4 !== null ? Number(c.final_score_4) : converted.gpa4;
      const isPass = c.is_pass !== null ? c.is_pass : converted.isPass;

      gradedCredits += c.credits;
      weighted10 += score10 * c.credits;
      weighted4 += score4 * c.credits;

      if (isPass) {
        earnedCredits += c.credits;
      } else {
        failedCredits += c.credits;
      }
    } else if (c.credits > 0) {
      remainingUngradedCredits += c.credits;
    }
  }

  const semesterGpa4 = gradedCredits > 0 ? roundTo2(weighted4 / gradedCredits) : null;
  const semesterGpa10 = gradedCredits > 0 ? roundTo2(weighted10 / gradedCredits) : null;

  return {
    totalCourses: active.length,
    registeredCredits,
    displayCredits,
    earnedCredits,
    failedCredits,
    gradedCredits,
    remainingUngradedCredits,
    weighted4Exact: weighted4,
    weighted10Exact: weighted10,
    semesterGpa4,
    semesterGpa10,
    classification: getAcademicStandingLabel(semesterGpa4),
  };
}

/**
 * Tính GPA từng kỳ & CPA tích lũy theo thứ tự thời gian (học lại lấy điểm cao nhất, loại môn điều kiện *)
 */
export function computeChronologicalGpaTrends(
  semesters: Array<{
    id: bigint;
    name: string;
    academic_year: string | null;
    term_order: number;
    status: string;
    target_gpa_4: any;
    courses: Array<{
      id: bigint;
      curriculum_course_id: bigint | null;
      subject_code: string | null;
      name: string;
      credits: number;
      is_conditional: boolean;
      status: CourseStatus;
      final_score_10: any;
      final_score_4: any;
      letter_grade: string | null;
      is_pass: boolean | null;
    }>;
  }>,
  gradingScale: GradingScaleRule[]
) {
  // Map lưu lần học có điểm cao nhất đến thời điểm mỗi kỳ
  const bestByCourseKey = new Map<
    string,
    {
      credits: number;
      score10: number;
      score4: number;
      letterGrade: string;
      isPass: boolean;
    }
  >();

  const semesterPoints = semesters.map((sem) => {
    const semStats = computeSemesterGpaMetrics(sem.courses, gradingScale);

    for (const c of sem.courses) {
      if (
        c.status === CourseStatus.WITHDRAWN ||
        c.is_conditional ||
        c.credits <= 0 ||
        c.final_score_10 === null
      ) {
        continue;
      }

      const key = c.curriculum_course_id
        ? `curr:${c.curriculum_course_id.toString()}`
        : c.subject_code
          ? `sub:${c.subject_code}`
          : `id:${c.id.toString()}`;

      const score10 = Number(c.final_score_10);
      const converted = convertScore10ToGrade(score10, gradingScale);
      const score4 = c.final_score_4 !== null ? Number(c.final_score_4) : converted.gpa4;
      const letterGrade = c.letter_grade || converted.letterGrade;
      const isPass = c.is_pass !== null ? c.is_pass : converted.isPass;

      const currentBest = bestByCourseKey.get(key);
      if (!currentBest || score10 > currentBest.score10) {
        bestByCourseKey.set(key, {
          credits: c.credits,
          score10,
          score4,
          letterGrade,
          isPass,
        });
      }
    }

    let cumWeighted10 = 0;
    let cumWeighted4 = 0;
    let cumPassedCredits = 0;

    for (const best of bestByCourseKey.values()) {
      if (!best.isPass) continue;
      cumWeighted10 += best.score10 * best.credits;
      cumWeighted4 += best.score4 * best.credits;
      cumPassedCredits += best.credits;
    }

    return {
      semesterId: sem.id.toString(),
      semesterName: sem.name,
      academicYear: sem.academic_year,
      termOrder: sem.term_order,
      status: sem.status,
      targetGpa4: sem.target_gpa_4 !== null ? Number(sem.target_gpa_4) : null,
      hasGrades: semStats.gradedCredits > 0,
      registeredCredits: semStats.registeredCredits,
      displayCredits: semStats.displayCredits,
      gradedCredits: semStats.gradedCredits,
      earnedCredits: semStats.earnedCredits,
      semesterGpa4: semStats.semesterGpa4,
      semesterGpa10: semStats.semesterGpa10,
      classification: semStats.classification,
      cumulativeCpa4:
        cumPassedCredits > 0 ? roundTo2(cumWeighted4 / cumPassedCredits) : 0,
      cumulativeCpa10:
        cumPassedCredits > 0 ? roundTo2(cumWeighted10 / cumPassedCredits) : 0,
      cumulativeCredits: cumPassedCredits,
    };
  });

  // Phân bố điểm chữ theo kết quả tốt nhất hiện tại
  const gradeCounts = new Map<string, number>();
  for (const rule of gradingScale) {
    gradeCounts.set(rule.letterGrade, 0);
  }
  for (const best of bestByCourseKey.values()) {
    gradeCounts.set(best.letterGrade, (gradeCounts.get(best.letterGrade) || 0) + 1);
  }

  const latestPoint =
    semesterPoints.length > 0 ? semesterPoints[semesterPoints.length - 1] : null;

  const gradedSemesters = semesterPoints.filter((s) => s.semesterGpa4 !== null);
  let highestSemester: { semesterId: string; semesterName: string; gpa4: number } | null =
    null;
  let lowestSemester: { semesterId: string; semesterName: string; gpa4: number } | null =
    null;

  for (const s of gradedSemesters) {
    const g = s.semesterGpa4!;
    if (!highestSemester || g > highestSemester.gpa4) {
      highestSemester = {
        semesterId: s.semesterId,
        semesterName: s.semesterName,
        gpa4: g,
      };
    }
    if (!lowestSemester || g < lowestSemester.gpa4) {
      lowestSemester = {
        semesterId: s.semesterId,
        semesterName: s.semesterName,
        gpa4: g,
      };
    }
  }

  const currentCpa4 = latestPoint ? latestPoint.cumulativeCpa4 : 0;

  return {
    summary: {
      currentCpa4,
      currentCpa10: latestPoint ? latestPoint.cumulativeCpa10 : 0,
      accumulatedCredits: latestPoint ? latestPoint.cumulativeCredits : 0,
      academicStanding:
        latestPoint && latestPoint.cumulativeCredits > 0
          ? getAcademicStandingLabel(currentCpa4)
          : null,
      totalSemesters: semesterPoints.length,
      gradedSemestersCount: gradedSemesters.length,
      highestSemester,
      lowestSemester,
    },
    gradeDistribution: Array.from(gradeCounts.entries()).map(([letterGrade, count]) => ({
      letterGrade,
      count,
    })),
    semesters: semesterPoints,
  };
}

export class GradeService {
  /**
   * Lấy bảng điểm thành phần, trọng số và dự phóng điểm mục tiêu cho 1 môn học
   */
  async getCourseGrades(userId: bigint, courseId: bigint) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        semester: {
          select: { id: true, name: true, academic_year: true, term_order: true },
        },
        grade_components: {
          orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
        },
      },
    });

    if (!course || course.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
      select: { grading_scale: true },
    });
    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;

    const finalScore10 = course.final_score_10 !== null ? Number(course.final_score_10) : null;
    const finalScore4 = course.final_score_4 !== null ? Number(course.final_score_4) : null;

    const breakdown = computeCourseGradeBreakdown(course.grade_components, gradingScale, {
      isManualFinalScore: course.is_manual_final_score,
      finalScore10,
      finalScore4,
      letterGrade: course.letter_grade,
      isPass: course.is_pass,
      targetLetterGrade: course.target_letter_grade,
    });

    return {
      courseId: course.id.toString(),
      subjectCode: course.subject_code,
      courseName: course.name,
      credits: course.credits,
      isConditional: course.is_conditional,
      semester: {
        id: course.semester.id.toString(),
        name: course.semester.name,
        academicYear: course.semester.academic_year,
        termOrder: course.semester.term_order,
      },
      status: course.status,
      targetLetterGrade: course.target_letter_grade,
      isManualFinalScore: course.is_manual_final_score,
      finalScore10,
      finalScore4,
      letterGrade: course.letter_grade,
      isPass: course.is_pass,
      gradingScale,
      ...breakdown,
    };
  }

  /**
   * Thiết lập trọng số cột điểm & cập nhật điểm thành phần (hoặc nhập điểm tổng kết thủ công)
   * Tự động quy đổi điểm 10 -> 4, điểm chữ và cập nhật trạng thái PASSED / FAILED khi đủ 100% điểm
   */
  async updateCourseGrades(
    userId: bigint,
    courseId: bigint,
    input: UpdateCourseGradesInput
  ) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        grade_components: {
          orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
        },
      },
    });

    if (!course || course.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
      select: { grading_scale: true },
    });
    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;

    // Kiểm tra tính hợp lệ của targetLetterGrade nếu được truyền vào
    let nextTargetLetterGrade: string | null | undefined = undefined;
    if (input.targetLetterGrade !== undefined) {
      if (input.targetLetterGrade === null || input.targetLetterGrade.trim() === '') {
        nextTargetLetterGrade = null;
      } else {
        const normalizedTarget = input.targetLetterGrade.trim().toUpperCase();
        const matchedRule = gradingScale.find(
          (r) => r.letterGrade.toUpperCase() === normalizedTarget
        );
        if (!matchedRule) {
          throw new AppError(
            400,
            'ERR_ACAD_INVALID_TARGET_GRADE',
            `Điểm chữ mục tiêu "${input.targetLetterGrade}" không có trong thang điểm hiện tại (${gradingScale.map((r) => r.letterGrade).join(', ')}).`
          );
        }
        nextTargetLetterGrade = matchedRule.letterGrade;
      }
    }

    // Xác định danh sách cột điểm cần thay thế (nếu truyền `components` hoặc `preset`)
    let replacementComponents:
      | Array<{
          name: string;
          weightPercent: number;
          score: number | null;
          isFinalExam: boolean;
          sortOrder: number;
          notes: string | null;
        }>
      | undefined;
    let isStorageOnlyComponentsUpdate = false;

    if (input.components !== undefined) {
      const hasWeights = input.components.some((c) => Number(c.weightPercent ?? 0) > 0);
      isStorageOnlyComponentsUpdate = !hasWeights;

      if (hasWeights && input.components.length === 0) {
        throw new AppError(
          400,
          'ERR_ACAD_INVALID_WEIGHT_SUM',
          'Danh sách cột điểm phải có ít nhất 1 thành phần với tổng trọng số bằng 100%.'
        );
      }

      let weightSum = 0;
      for (const comp of input.components) {
        const weight = Number(comp.weightPercent ?? 0);
        if (hasWeights) {
          if (weight <= 0 || weight > 100) {
            throw new AppError(
              400,
              'ERR_ACAD_INVALID_WEIGHT',
              `Trọng số cột điểm "${comp.name}" phải lớn hơn 0 và nhỏ hơn hoặc bằng 100.`
            );
          }
        } else if (weight < 0 || weight > 100) {
          throw new AppError(
            400,
            'ERR_ACAD_INVALID_WEIGHT',
            `Trọng số cột điểm "${comp.name}" phải nằm trong khoảng 0 đến 100.`
          );
        }

        if (comp.score !== undefined && comp.score !== null && (comp.score < 0 || comp.score > 10)) {
          throw new AppError(
            400,
            'ERR_ACAD_INVALID_SCORE',
            `Điểm của "${comp.name}" phải nằm trong khoảng 0 đến 10.`
          );
        }

        if (Array.isArray(comp.scores)) {
          for (const s of comp.scores) {
            if (!Number.isFinite(s) || s < 0 || s > 10) {
              throw new AppError(
                400,
                'ERR_ACAD_INVALID_SCORE',
                `Điểm của "${comp.name}" phải nằm trong khoảng 0 đến 10.`
              );
            }
          }
        }

        weightSum += weight;
      }

      if (hasWeights && Math.abs(weightSum - 100) > 0.01) {
        throw new AppError(
          400,
          'ERR_ACAD_INVALID_WEIGHT_SUM',
          `Tổng trọng số các cột điểm phải bằng 100% (hiện tại là ${roundTo2(weightSum)}%).`
        );
      }

      replacementComponents = input.components.map((c, idx) => {
        const normalizedScores = Array.isArray(c.scores)
          ? c.scores.map((s) => roundTo2(Number(s)))
          : c.score !== undefined && c.score !== null
            ? [roundTo2(Number(c.score))]
            : [];
        const representativeScore =
          normalizedScores.length > 0
            ? roundTo2(normalizedScores.reduce((sum, val) => sum + val, 0) / normalizedScores.length)
            : null;

        return {
          name: c.name.trim(),
          weightPercent: roundTo2(Number(c.weightPercent ?? 0)),
          score: representativeScore,
          isFinalExam: Boolean(c.isFinalExam),
          sortOrder: c.sortOrder ?? idx + 1,
          notes: serializeComponentScoresToNotes(normalizedScores, c.notes),
        };
      });
    } else if (input.preset) {
      const presetTemplate = GRADE_COMPONENT_PRESETS[input.preset];
      replacementComponents = presetTemplate.map((p, idx) => ({
        name: p.name,
        weightPercent: Number(p.weightPercent ?? 0),
        score: p.score ?? null,
        isFinalExam: Boolean(p.isFinalExam),
        sortOrder: p.sortOrder ?? idx + 1,
        notes: p.notes ?? null,
      }));
    }

    await prisma.$transaction(async (tx) => {
      if (replacementComponents) {
        await tx.gradeComponent.deleteMany({
          where: { course_id: courseId },
        });
        await tx.gradeComponent.createMany({
          data: replacementComponents.map((c) => ({
            course_id: courseId,
            name: c.name,
            weight_percent: c.weightPercent,
            score: c.score ?? null,
            is_final_exam: Boolean(c.isFinalExam),
            sort_order: c.sortOrder ?? 1,
            notes: c.notes ?? null,
          })),
        });
      }

      // Cập nhật từng điểm số riêng lẻ nếu truyền `scores`
      if (input.scores && input.scores.length > 0) {
        const currentComps = await tx.gradeComponent.findMany({
          where: { course_id: courseId },
          orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
        });

        for (const patch of input.scores) {
          if (patch.score !== null && (patch.score < 0 || patch.score > 10)) {
            throw new AppError(
              400,
              'ERR_ACAD_INVALID_SCORE',
              'Điểm thành phần phải nằm trong khoảng 0 đến 10.'
            );
          }

          let targetComp = undefined;
          const rawId = patch.componentId ?? patch.id;
          if (rawId !== undefined && rawId !== null && String(rawId).trim() !== '') {
            const targetIdStr = String(rawId).trim();
            targetComp = currentComps.find((c) => c.id.toString() === targetIdStr);
          } else if (patch.name) {
            const normalizedName = patch.name.trim().toLowerCase();
            targetComp = currentComps.find(
              (c) => c.name.trim().toLowerCase() === normalizedName
            );
          }

          if (!targetComp) {
            throw new AppError(
              404,
              'ERR_ACAD_GRADE_COMPONENT_NOT_FOUND',
              `Không tìm thấy cột điểm cần cập nhật (${rawId ?? patch.name ?? 'unknown'}).`
            );
          }

          await tx.gradeComponent.update({
            where: { id: targetComp.id },
            data: {
              score: patch.score !== null ? roundTo2(patch.score) : null,
            },
          });
        }
      }

      // Xác định điểm tổng kết của môn học
      const courseUpdateData: any = {};
      if (nextTargetLetterGrade !== undefined) {
        courseUpdateData.target_letter_grade = nextTargetLetterGrade;
      }

      if (input.manualFinalScore10 !== undefined && input.manualFinalScore10 !== null) {
        if (input.manualFinalScore10 < 0 || input.manualFinalScore10 > 10) {
          throw new AppError(
            400,
            'ERR_ACAD_INVALID_SCORE',
            'Điểm tổng kết hệ 10 phải nằm trong khoảng 0 đến 10.'
          );
        }
        const converted = convertScore10ToGrade(input.manualFinalScore10, gradingScale);
        courseUpdateData.is_manual_final_score = true;
        courseUpdateData.final_score_10 = converted.roundedScore10;
        courseUpdateData.final_score_4 = converted.gpa4;
        courseUpdateData.letter_grade = converted.letterGrade;
        courseUpdateData.is_pass = converted.isPass;
        if (course.status !== CourseStatus.WITHDRAWN) {
          courseUpdateData.status = converted.isPass
            ? CourseStatus.PASSED
            : CourseStatus.FAILED;
        }
      } else {
        const finalComps = await tx.gradeComponent.findMany({
          where: { course_id: courseId },
          orderBy: [{ sort_order: 'asc' }, { id: 'asc' }],
        });

        const totalWeight = finalComps.reduce(
          (s, c) => s + Number(c.weight_percent),
          0
        );
        const isWeight100 = finalComps.length > 0 && Math.abs(totalWeight - 100) <= 0.01;
        const allGraded =
          isWeight100 && finalComps.every((c) => c.score !== null);

        const touchedWeightedGrades =
          (!isStorageOnlyComponentsUpdate && replacementComponents !== undefined) ||
          (input.scores && input.scores.length > 0) ||
          input.manualFinalScore10 === null;

        if (allGraded) {
          const rawWeighted10 = finalComps.reduce(
            (s, c) => s + (Number(c.score) * Number(c.weight_percent)) / 100,
            0
          );
          const converted = convertScore10ToGrade(rawWeighted10, gradingScale);
          courseUpdateData.is_manual_final_score = false;
          courseUpdateData.final_score_10 = converted.roundedScore10;
          courseUpdateData.final_score_4 = converted.gpa4;
          courseUpdateData.letter_grade = converted.letterGrade;
          courseUpdateData.is_pass = converted.isPass;
          if (course.status !== CourseStatus.WITHDRAWN) {
            courseUpdateData.status = converted.isPass
              ? CourseStatus.PASSED
              : CourseStatus.FAILED;
          }
        } else if (touchedWeightedGrades && (!isStorageOnlyComponentsUpdate || input.manualFinalScore10 === null)) {
          // Chưa có đủ 100% điểm thành phần (hoặc người dùng xóa điểm tổng kết thủ công) -> đặt lại điểm tổng kết về null
          courseUpdateData.is_manual_final_score = false;
          courseUpdateData.final_score_10 = null;
          courseUpdateData.final_score_4 = null;
          courseUpdateData.letter_grade = null;
          courseUpdateData.is_pass = null;
          if (
            course.status === CourseStatus.PASSED ||
            course.status === CourseStatus.FAILED
          ) {
            courseUpdateData.status = CourseStatus.IN_PROGRESS;
          }
        }
      }

      if (Object.keys(courseUpdateData).length > 0) {
        await tx.course.update({
          where: { id: courseId },
          data: courseUpdateData,
        });
      }
    });

    return this.getCourseGrades(userId, courseId);
  }

  /**
   * Xem tổng kết điểm số, GPA học kỳ và dự phóng điểm cần đạt để đạt mục tiêu GPA kỳ
   */
  async getSemesterGpa(
    userId: bigint,
    semesterId: bigint,
    targetGpa4Override?: number | null
  ) {
    const semester = await prisma.semester.findUnique({
      where: { id: semesterId },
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
    });

    if (!semester || semester.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_SEMESTER_NOT_FOUND', 'Không tìm thấy học kỳ.');
    }

    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
      select: { grading_scale: true },
    });
    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;

    const metrics = computeSemesterGpaMetrics(semester.courses, gradingScale);

    const effectiveTargetGpa4 =
      targetGpa4Override !== undefined
        ? targetGpa4Override
        : semester.target_gpa_4 !== null
          ? Number(semester.target_gpa_4)
          : null;

    let targetProjection: {
      targetGpa4: number;
      remainingCredits: number;
      requiredAverageGpa4: number | null;
      suggestedMinLetterGrade: string | null;
      isAlreadySecured: boolean;
      isAchievable: boolean;
      message: string;
    } | null = null;

    if (effectiveTargetGpa4 !== null) {
      const totalCreditPool = metrics.gradedCredits + metrics.remainingUngradedCredits;

      if (totalCreditPool === 0) {
        targetProjection = {
          targetGpa4: effectiveTargetGpa4,
          remainingCredits: 0,
          requiredAverageGpa4: null,
          suggestedMinLetterGrade: null,
          isAlreadySecured: false,
          isAchievable: false,
          message: 'Học kỳ chưa có môn học tính GPA nào.',
        };
      } else if (metrics.remainingUngradedCredits > 0) {
        const neededAvg4 =
          (effectiveTargetGpa4 * totalCreditPool - metrics.weighted4Exact) /
          metrics.remainingUngradedCredits;
        const clampedNeeded4 = neededAvg4 <= 0 ? 0 : roundTo2(neededAvg4);
        const isAlreadySecured = neededAvg4 <= 0;
        const isAchievable = neededAvg4 <= 4.0001;

        let suggestedLetter: string | null = null;
        if (isAchievable) {
          const sortedAscending = gradingScale
            .slice()
            .sort((a, b) => a.gpa4 - b.gpa4);
          const match = sortedAscending.find((r) => r.gpa4 >= clampedNeeded4);
          suggestedLetter = match ? match.letterGrade : null;
        }

        targetProjection = {
          targetGpa4: effectiveTargetGpa4,
          remainingCredits: metrics.remainingUngradedCredits,
          requiredAverageGpa4: clampedNeeded4,
          suggestedMinLetterGrade: suggestedLetter,
          isAlreadySecured,
          isAchievable,
          message: isAlreadySecured
            ? `Bạn đã chắc chắn đạt mục tiêu GPA ${effectiveTargetGpa4.toFixed(2)} trong học kỳ này.`
            : isAchievable
              ? `Cần đạt trung bình tối thiểu ${clampedNeeded4.toFixed(2)}/4.0 (tương đương mức ${suggestedLetter || 'A+'}) cho ${metrics.remainingUngradedCredits} tín chỉ còn lại.`
              : `Không thể đạt mục tiêu GPA ${effectiveTargetGpa4.toFixed(2)} trong học kỳ này (yêu cầu trung bình ${clampedNeeded4.toFixed(2)} > 4.00 cho ${metrics.remainingUngradedCredits} TC còn lại).`,
        };
      } else {
        const achieved =
          metrics.semesterGpa4 !== null && metrics.semesterGpa4 >= effectiveTargetGpa4;
        targetProjection = {
          targetGpa4: effectiveTargetGpa4,
          remainingCredits: 0,
          requiredAverageGpa4: null,
          suggestedMinLetterGrade: null,
          isAlreadySecured: achieved,
          isAchievable: achieved,
          message: achieved
            ? `Học kỳ đã hoàn tất với GPA ${metrics.semesterGpa4?.toFixed(2)} (đạt mục tiêu ${effectiveTargetGpa4.toFixed(2)}).`
            : `Học kỳ đã hoàn tất với GPA ${metrics.semesterGpa4?.toFixed(2)} (chưa đạt mục tiêu ${effectiveTargetGpa4.toFixed(2)}).`,
        };
      }
    }

    const courses = semester.courses.map((c) => {
      const gradedWeight = c.grade_components.reduce(
        (s, gc) => (gc.score !== null ? s + Number(gc.weight_percent) : s),
        0
      );
      const currentAccumulated10 =
        gradedWeight > 0
          ? roundTo2(
              c.grade_components.reduce(
                (s, gc) =>
                  gc.score !== null
                    ? s + (Number(gc.score) * Number(gc.weight_percent)) / 100
                    : s,
                0
              )
            )
          : null;

      return {
        courseId: c.id.toString(),
        subjectCode: c.subject_code,
        classCode: c.class_code,
        name: c.name,
        credits: c.credits,
        isConditional: c.is_conditional,
        status: c.status,
        isManualFinalScore: c.is_manual_final_score,
        finalScore10: c.final_score_10 !== null ? Number(c.final_score_10) : null,
        finalScore4: c.final_score_4 !== null ? Number(c.final_score_4) : null,
        letterGrade: c.letter_grade,
        isPass: c.is_pass,
        targetLetterGrade: c.target_letter_grade,
        gradedWeightPercent: roundTo2(gradedWeight),
        currentAccumulatedScore10: currentAccumulated10,
        componentsCount: c.grade_components.length,
      };
    });

    return {
      semester: {
        id: semester.id.toString(),
        name: semester.name,
        academicYear: semester.academic_year,
        termOrder: semester.term_order,
        status: semester.status,
        targetGpa4:
          semester.target_gpa_4 !== null ? Number(semester.target_gpa_4) : null,
      },
      summary: {
        totalCourses: metrics.totalCourses,
        registeredCredits: metrics.registeredCredits,
        displayCredits: metrics.displayCredits,
        earnedCredits: metrics.earnedCredits,
        failedCredits: metrics.failedCredits,
        gradedCredits: metrics.gradedCredits,
        remainingUngradedCredits: metrics.remainingUngradedCredits,
        semesterGpa4: metrics.semesterGpa4,
        semesterGpa10: metrics.semesterGpa10,
        classification: metrics.classification,
      },
      targetProjection,
      courses,
    };
  }

  /**
   * Trả về chuỗi thời gian GPA từng kỳ và CPA tích lũy phục vụ biểu đồ Dashboard
   */
  async getGpaTrends(userId: bigint) {
    const [curriculum, semesters] = await Promise.all([
      prisma.curriculum.findUnique({
        where: { user_id: userId },
        select: { grading_scale: true, total_required_credits: true },
      }),
      prisma.semester.findMany({
        where: { user_id: userId },
        orderBy: [{ term_order: 'asc' }, { id: 'asc' }],
        include: {
          courses: {
            where: { status: { not: CourseStatus.WITHDRAWN } },
            orderBy: { id: 'asc' },
          },
        },
      }),
    ]);

    const gradingScale =
      (curriculum?.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE;

    const trends = computeChronologicalGpaTrends(semesters, gradingScale);

    return {
      ...trends,
      summary: {
        ...trends.summary,
        totalRequiredCredits: curriculum?.total_required_credits ?? 0,
      },
    };
  }
}

export const gradeService = new GradeService();

