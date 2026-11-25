import { Request } from 'express';

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface AuthRequest extends Request {
  user?: {
    userId: bigint;
    email?: string;
  };
}

export interface AcademicScheduleOccurrence {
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

export interface AcademicScheduleResponse {
  userId: string;
  timezone: string;
  range: {
    startDate: string;
    endDate: string;
    daysCount: number;
  };
  totalOccurrences: number;
  occurrences: AcademicScheduleOccurrence[];
  weeklySlots?: any[];
}

export type CalendarEventType = 'CLASS_SCHEDULE' | 'TASK_DEADLINE' | 'SELF_STUDY';

export interface CalendarEventItem {
  id: string;
  type: CalendarEventType;
  title: string;
  date: string;
  startDateTime: string;
  endDateTime: string | null;
  allDay: boolean;
  courseId: string | null;
  courseName: string | null;
  taskId: string | null;
  status: string | null;
  priority: string | null;
  room: string | null;
  instructor: string | null;
  sessionType: string | null;
  colorCode: string | null;
  metadata?: Record<string, any>;
}
