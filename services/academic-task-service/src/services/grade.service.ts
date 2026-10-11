import { prisma } from '../config/database';
import { AppError } from '../types';

export interface GradeInput {
  component_name: string;
  weight: number;
  score?: number | null;
}

// Map grade letter to GPA on 4.0 scale (Bộ GD&ĐT)
export const calculateGpaConversion = (score10: number) => {
  if (score10 >= 8.5) return { letter: 'A', gpa4: 4.0, text: 'Xuất sắc' };
  if (score10 >= 8.0) return { letter: 'B+', gpa4: 3.5, text: 'Giỏi' };
  if (score10 >= 7.0) return { letter: 'B', gpa4: 3.0, text: 'Khá' };
  if (score10 >= 6.5) return { letter: 'C+', gpa4: 2.5, text: 'Trung bình khá' };
  if (score10 >= 5.5) return { letter: 'C', gpa4: 2.0, text: 'Trung bình' };
  if (score10 >= 5.0) return { letter: 'D+', gpa4: 1.5, text: 'Trung bình yếu' };
  if (score10 >= 4.0) return { letter: 'D', gpa4: 1.0, text: 'Yếu - Đạt' };
  return { letter: 'F', gpa4: 0.0, text: 'Kém - Rớt môn' };
};

export const getSubjectGrades = async (userId: bigint, subjectId: bigint) => {
  // Validate ownership
  const subject = await prisma.subject.findFirst({
    where: { id: subjectId, user_id: userId, deleted_at: null },
  });
  if (!subject) throw new AppError(404, 'NOT_FOUND', 'Môn học không tồn tại');

  const grades = await prisma.subjectGrade.findMany({
    where: { subject_id: subjectId },
    orderBy: { id: 'asc' },
  });

  // Calculate current score & target prediction
  let totalEnteredWeight = 0;
  let currentWeightedSum = 0;
  let remainingWeight = 0;

  grades.forEach((g) => {
    const w = Number(g.weight);
    if (g.score !== null && g.score !== undefined) {
      totalEnteredWeight += w;
      currentWeightedSum += (Number(g.score) * w) / 100;
    } else {
      remainingWeight += w;
    }
  });

  const currentScore10 = totalEnteredWeight > 0 ? (currentWeightedSum / totalEnteredWeight) * 100 : null;
  const currentConversion = currentScore10 !== null ? calculateGpaConversion(currentScore10) : null;

  // Predict required score on remaining weight to reach target
  // Targets: A (8.5), B+ (8.0), B (7.0), C (5.5), D (4.0)
  const targetThresholds: Record<string, number> = {
    A: 8.5,
    'B+': 8.0,
    B: 7.0,
    'C+': 6.5,
    C: 5.5,
    'D+': 5.0,
    D: 4.0,
  };

  const predictions: Record<string, number | string> = {};
  if (remainingWeight > 0) {
    Object.entries(targetThresholds).forEach(([grade, minScore]) => {
      // (currentWeightedSum + (neededScore * remainingWeight / 100)) >= minScore
      const neededScore = ((minScore - currentWeightedSum) / (remainingWeight / 100));
      if (neededScore <= 0) {
        predictions[grade] = 0; // Already secured
      } else if (neededScore > 10) {
        predictions[grade] = 'Không khả thi (> 10)';
      } else {
        predictions[grade] = Number(neededScore.toFixed(2));
      }
    });
  }

  return {
    subjectId: subject.id.toString(),
    subjectName: subject.name,
    creditHours: subject.credit_hours,
    targetGrade: subject.target_grade,
    grades,
    statistics: {
      totalEnteredWeight,
      remainingWeight,
      currentWeightedSum: Number(currentWeightedSum.toFixed(2)),
      currentScore10: currentScore10 !== null ? Number(currentScore10.toFixed(2)) : null,
      currentConversion,
      predictions,
    },
  };
};

export const updateSubjectGrades = async (
  userId: bigint,
  subjectId: bigint,
  gradeComponents: GradeInput[]
) => {
  const subject = await prisma.subject.findFirst({
    where: { id: subjectId, user_id: userId, deleted_at: null },
  });
  if (!subject) throw new AppError(404, 'NOT_FOUND', 'Môn học không tồn tại');

  // Replace old grades with new ones atomically
  await prisma.$transaction(async (tx) => {
    await tx.subjectGrade.deleteMany({
      where: { subject_id: subjectId },
    });

    if (gradeComponents && gradeComponents.length > 0) {
      await tx.subjectGrade.createMany({
        data: gradeComponents.map((g) => ({
          subject_id: subjectId,
          component_name: g.component_name,
          weight: g.weight,
          score: g.score !== undefined && g.score !== null ? g.score : null,
        })),
      });
    }
  });

  return getSubjectGrades(userId, subjectId);
};

export const getSemesterGpaSummary = async (userId: bigint) => {
  const subjects = await prisma.subject.findMany({
    where: { user_id: userId, deleted_at: null },
    include: {
      grades: true,
    },
  });

  let totalCredits = 0;
  let totalWeightedGpa4 = 0;
  let totalWeightedScore10 = 0;
  let completedSubjectsCount = 0;

  const subjectSummaries = subjects.map((sub) => {
    let weightedSum = 0;
    let totalWeight = 0;

    sub.grades.forEach((g) => {
      const w = Number(g.weight);
      if (g.score !== null && g.score !== undefined) {
        totalWeight += w;
        weightedSum += (Number(g.score) * w) / 100;
      }
    });

    const isFullyGraded = totalWeight >= 100;
    const finalScore10 = isFullyGraded ? Number(weightedSum.toFixed(2)) : null;
    const conversion = finalScore10 !== null ? calculateGpaConversion(finalScore10) : null;

    if (conversion && sub.credit_hours > 0) {
      totalCredits += sub.credit_hours;
      totalWeightedGpa4 += conversion.gpa4 * sub.credit_hours;
      totalWeightedScore10 += finalScore10! * sub.credit_hours;
      completedSubjectsCount++;
    }

    return {
      id: sub.id.toString(),
      name: sub.name,
      creditHours: sub.credit_hours,
      colorCode: sub.color_code,
      targetGrade: sub.target_grade,
      finalScore10,
      letterGrade: conversion ? conversion.letter : null,
      gpa4: conversion ? conversion.gpa4 : null,
      isFullyGraded,
    };
  });

  const cumulativeGpa4 = totalCredits > 0 ? Number((totalWeightedGpa4 / totalCredits).toFixed(2)) : 0;
  const cumulativeScore10 = totalCredits > 0 ? Number((totalWeightedScore10 / totalCredits).toFixed(2)) : 0;

  return {
    totalSubjects: subjects.length,
    completedSubjectsCount,
    totalCredits,
    cumulativeGpa4,
    cumulativeScore10,
    cumulativeConversion: calculateGpaConversion(cumulativeScore10),
    subjects: subjectSummaries,
  };
};

export default {
  getSubjectGrades,
  updateSubjectGrades,
  getSemesterGpaSummary,
  calculateGpaConversion,
};
