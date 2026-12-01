import type {
  AcademicCourse,
  AcademicSchedule,
  AcademicSemester,
  CourseScheduleInput,
  ScheduleSessionType,
} from '../types';
import { addDays, formatIsoDate, getIsoDayOfWeek, parseIsoDate } from './dates';

export interface PeriodSlotConfig {
  period: number;
  startTime: string;
  endTime: string;
}

export const IUH_PERIOD_SLOTS: PeriodSlotConfig[] = [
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

export const WEEKDAY_OPTIONS: Array<{ value: number; label: string; shortLabel: string }> = [
  { value: 1, label: 'Thứ 2', shortLabel: 'T2' },
  { value: 2, label: 'Thứ 3', shortLabel: 'T3' },
  { value: 3, label: 'Thứ 4', shortLabel: 'T4' },
  { value: 4, label: 'Thứ 5', shortLabel: 'T5' },
  { value: 5, label: 'Thứ 6', shortLabel: 'T6' },
  { value: 6, label: 'Thứ 7', shortLabel: 'T7' },
  { value: 7, label: 'Chủ nhật', shortLabel: 'CN' },
];

export const SESSION_TYPE_META: Record<
  ScheduleSessionType,
  { label: string; shortLabel: string; tone: 'sky' | 'violet' | 'slate' }
> = {
  THEORY: { label: 'Lý thuyết', shortLabel: 'LT', tone: 'sky' },
  PRACTICE: { label: 'Thực hành', shortLabel: 'TH', tone: 'violet' },
  OTHER: { label: 'Khác', shortLabel: 'Khác', tone: 'slate' },
};

export function normalizeSessionType(value?: string | null): ScheduleSessionType {
  if (value === 'PRACTICE') return 'PRACTICE';
  if (value === 'OTHER') return 'OTHER';
  return 'THEORY';
}

export function resolvePeriodTimeRange(
  startPeriod: number | null,
  endPeriod: number | null
): { startTime: string; endTime: string } | null {
  if (startPeriod == null || endPeriod == null || startPeriod > endPeriod) return null;
  const startSlot = IUH_PERIOD_SLOTS.find((p) => p.period === startPeriod);
  const endSlot = IUH_PERIOD_SLOTS.find((p) => p.period === endPeriod);
  if (!startSlot || !endSlot) return null;
  return { startTime: startSlot.startTime, endTime: endSlot.endTime };
}

export function scheduleToInput(slot: AcademicSchedule): CourseScheduleInput {
  return {
    sessionType: normalizeSessionType(slot.sessionType),
    dayOfWeek: slot.dayOfWeek,
    startTime: slot.startTime.slice(0, 5),
    endTime: slot.endTime.slice(0, 5),
    startPeriod: slot.startPeriod ?? null,
    endPeriod: slot.endPeriod ?? null,
    room: slot.room ?? null,
    instructor: slot.instructor ?? null,
    startDate: slot.startDate ? slot.startDate.slice(0, 10) : null,
    endDate: slot.endDate ? slot.endDate.slice(0, 10) : null,
    weekInterval: slot.weekInterval ?? 1,
    excludedDates: Array.isArray(slot.excludedDates) ? slot.excludedDates : [],
  };
}

export interface ClassOccurrence {
  occurrenceKey: string;
  date: string;
  course: AcademicCourse;
  slot: AcademicSchedule;
  room: string | null;
  instructor: string | null;
  sessionType: ScheduleSessionType;
}

export function expandClassOccurrences(
  courses: AcademicCourse[],
  semesterMap: Map<string, AcademicSemester>,
  rangeStartIso: string,
  rangeEndIso: string
): ClassOccurrence[] {
  const rangeStart = parseIsoDate(rangeStartIso);
  const rangeEnd = parseIsoDate(rangeEndIso);
  const occurrences: ClassOccurrence[] = [];

  for (const course of courses) {
    if (course.status === 'WITHDRAWN') continue;
    const sem = semesterMap.get(course.semesterId || course.semester?.id || '');

    for (const slot of course.schedules || []) {
      if (slot.dayOfWeek < 1 || slot.dayOfWeek > 7) continue;

      const rawStart = slot.startDate?.slice(0, 10) || sem?.startDate?.slice(0, 10) || null;
      const rawEnd = slot.endDate?.slice(0, 10) || sem?.endDate?.slice(0, 10) || null;

      const effectiveStart = rawStart ? parseIsoDate(rawStart) : null;
      const effectiveEnd = rawEnd ? parseIsoDate(rawEnd) : null;

      if (effectiveStart && effectiveStart > rangeEnd) continue;
      if (effectiveEnd && effectiveEnd < rangeStart) continue;

      const effectiveMaxEnd =
        effectiveEnd && effectiveEnd < rangeEnd ? effectiveEnd : rangeEnd;

      const anchorDate = effectiveStart || rangeStart;
      const deltaDays = (slot.dayOfWeek - getIsoDayOfWeek(anchorDate) + 7) % 7;
      let current = addDays(anchorDate, deltaDays);

      if (current > effectiveMaxEnd) continue;

      const stepDays = 7 * Math.max(1, slot.weekInterval || 1);
      if (current < rangeStart) {
        const diffDays = Math.ceil((rangeStart.getTime() - current.getTime()) / (24 * 60 * 60 * 1000));
        const stepsToSkip = Math.ceil(diffDays / stepDays);
        current = addDays(current, stepsToSkip * stepDays);
      }

      const excludedSet = new Set(slot.excludedDates || []);
      const resolvedRoom = slot.room || course.roomDefault || null;
      const resolvedInstructor = slot.instructor || course.instructorName || null;
      const sessionType = normalizeSessionType(slot.sessionType);

      while (current <= effectiveMaxEnd) {
        const dateStr = formatIsoDate(current);
        if (!excludedSet.has(dateStr)) {
          occurrences.push({
            occurrenceKey: `${course.id}-${slot.id}-${dateStr}`,
            date: dateStr,
            course,
            slot,
            room: resolvedRoom,
            instructor: resolvedInstructor,
            sessionType,
          });
        }
        current = addDays(current, stepDays);
      }
    }
  }

  occurrences.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const timeCmp = a.slot.startTime.localeCompare(b.slot.startTime);
    if (timeCmp !== 0) return timeCmp;
    return a.course.name.localeCompare(b.course.name, 'vi');
  });

  return occurrences;
}
