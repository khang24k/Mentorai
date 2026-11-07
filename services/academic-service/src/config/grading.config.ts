import { GradingScaleRule, PeriodTimeSlot } from '../types';

/**
 * Thang điểm quy đổi 9 bậc chuẩn Đại học Công nghiệp TP.HCM (IUH)
 * Ngưỡng qua môn (Đạt): từ 4.0 trở lên (Điểm chữ D, thang 4 = 1.0)
 */
export const IUH_GRADING_SCALE: GradingScaleRule[] = [
  { minScore10: 9.0, maxScore10: 10.0, letterGrade: 'A+', gpa4: 4.0, isPass: true },
  { minScore10: 8.5, maxScore10: 8.9, letterGrade: 'A', gpa4: 3.8, isPass: true },
  { minScore10: 8.0, maxScore10: 8.4, letterGrade: 'B+', gpa4: 3.5, isPass: true },
  { minScore10: 7.0, maxScore10: 7.9, letterGrade: 'B', gpa4: 3.0, isPass: true },
  { minScore10: 6.0, maxScore10: 6.9, letterGrade: 'C+', gpa4: 2.5, isPass: true },
  { minScore10: 5.5, maxScore10: 5.9, letterGrade: 'C', gpa4: 2.0, isPass: true },
  { minScore10: 5.0, maxScore10: 5.4, letterGrade: 'D+', gpa4: 1.5, isPass: true },
  { minScore10: 4.0, maxScore10: 4.9, letterGrade: 'D', gpa4: 1.0, isPass: true },
  { minScore10: 0.0, maxScore10: 3.9, letterGrade: 'F', gpa4: 0.0, isPass: false },
];

/**
 * Khung giờ 15 tiết học mặc định theo chuẩn IUH
 */
export const IUH_PERIOD_CONFIG: PeriodTimeSlot[] = [
  { period: 1, startTime: '06:30', endTime: '07:20' },
  { period: 2, startTime: '07:20', endTime: '08:10' },
  { period: 3, startTime: '08:10', endTime: '09:00' },
  { period: 4, startTime: '09:10', endTime: '10:00' },
  { period: 5, startTime: '10:00', endTime: '10:50' },
  { period: 6, startTime: '10:50', endTime: '11:40' },
  { period: 7, startTime: '12:30', endTime: '13:20' },
  { period: 8, startTime: '13:20', endTime: '14:10' },
  { period: 9, startTime: '14:10', endTime: '15:00' },
  { period: 10, startTime: '15:10', endTime: '16:00' },
  { period: 11, startTime: '16:00', endTime: '16:50' },
  { period: 12, startTime: '16:50', endTime: '17:40' },
  { period: 13, startTime: '18:00', endTime: '18:50' },
  { period: 14, startTime: '18:50', endTime: '19:40' },
  { period: 15, startTime: '19:40', endTime: '20:30' },
];

export interface ConvertedGrade {
  roundedScore10: number;
  gpa4: number;
  letterGrade: string;
  isPass: boolean;
}

/**
 * Quy đổi điểm tổng kết hệ 10 sang hệ 4, điểm chữ và trạng thái Đạt
 * Làm tròn hệ 10 đến 1 chữ số thập phân trước khi đối chiếu bậc điểm
 */
export function convertScore10ToGrade(
  score10: number,
  customScale?: GradingScaleRule[] | null
): ConvertedGrade {
  const clamped = Math.max(0, Math.min(10, score10));
  const roundedScore10 = Math.round(clamped * 10) / 10;
  const scale = (Array.isArray(customScale) && customScale.length > 0 ? customScale : IUH_GRADING_SCALE)
    .slice()
    .sort((a, b) => b.minScore10 - a.minScore10);

  for (const rule of scale) {
    if (roundedScore10 >= rule.minScore10) {
      return {
        roundedScore10,
        gpa4: rule.gpa4,
        letterGrade: rule.letterGrade,
        isPass: rule.isPass,
      };
    }
  }

  return {
    roundedScore10,
    gpa4: 0.0,
    letterGrade: 'F',
    isPass: false,
  };
}

/**
 * Quy đổi khoảng tiết học (startPeriod -> endPeriod) sang khung giờ HH:mm
 */
export function resolvePeriodsToTimeRange(
  startPeriod: number,
  endPeriod: number,
  customPeriods?: PeriodTimeSlot[] | null
): { startTime: string; endTime: string } | null {
  const periods = Array.isArray(customPeriods) && customPeriods.length > 0 ? customPeriods : IUH_PERIOD_CONFIG;
  const startSlot = periods.find((p) => p.period === startPeriod);
  const endSlot = periods.find((p) => p.period === endPeriod);
  if (!startSlot || !endSlot) {
    return null;
  }
  return {
    startTime: startSlot.startTime,
    endTime: endSlot.endTime,
  };
}

