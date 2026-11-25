import prisma from '../config/database';
import { CalendarEventItem } from '../types';
import { formatVietnamDate, resolveDateRange } from '../utils/date.util';
import { academicClientService } from './academic-client.service';

export class CalendarService {
  /**
   * Tổng hợp Lịch biểu: Thời khóa biểu môn học (từ academic-service) + Deadline task + Lịch tự học
   */
  async getCalendarEvents(
    userId: bigint,
    options: {
      startDate?: string;
      endDate?: string;
      semesterId?: bigint;
      courseId?: bigint;
      includeClassSchedules?: boolean;
      includeDeadlines?: boolean;
      includeSelfStudy?: boolean;
    }
  ) {
    const { startDateStr, endDateStr, startUtc, endUtc, spanDays } = resolveDateRange({
      startDate: options.startDate,
      endDate: options.endDate,
    });

    const includeClasses = options.includeClassSchedules !== false;
    const includeDeadlines = options.includeDeadlines !== false;
    const includeSelfStudy = options.includeSelfStudy !== false;

    const courseFilter = options.courseId !== undefined ? { course_id: options.courseId } : {};

    const [academicResult, deadlineTasks, selfStudyTasks] = await Promise.all([
      includeClasses
        ? academicClientService.getUserSchedule(userId, {
            startDate: startDateStr,
            endDate: endDateStr,
            semesterId: options.semesterId,
          })
        : Promise.resolve({ available: true, data: null, warning: undefined }),
      includeDeadlines
        ? prisma.task.findMany({
            where: {
              user_id: userId,
              ...courseFilter,
              due_date: { gte: startUtc, lte: endUtc },
            },
            orderBy: { due_date: 'asc' },
          })
        : Promise.resolve([]),
      includeSelfStudy
        ? prisma.task.findMany({
            where: {
              user_id: userId,
              ...courseFilter,
              scheduled_start: { gte: startUtc, lte: endUtc },
            },
            orderBy: { scheduled_start: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    const events: CalendarEventItem[] = [];
    const warnings: string[] = [];

    if (academicResult.warning) {
      warnings.push(academicResult.warning);
    }

    if (academicResult.data?.occurrences) {
      const courseIdFilterStr = options.courseId?.toString();
      for (const occ of academicResult.data.occurrences) {
        if (courseIdFilterStr && occ.courseId !== courseIdFilterStr) {
          continue;
        }
        events.push({
          id: `class-${occ.scheduleId}-${occ.date}`,
          type: 'CLASS_SCHEDULE',
          title: occ.courseName,
          date: occ.date,
          startDateTime: occ.startDateTime,
          endDateTime: occ.endDateTime,
          allDay: false,
          courseId: occ.courseId,
          courseName: occ.courseName,
          taskId: null,
          status: null,
          priority: null,
          room: occ.room,
          instructor: occ.instructor,
          sessionType: occ.sessionType,
          colorCode: occ.colorCode,
          metadata: {
            scheduleId: occ.scheduleId,
            semesterId: occ.semesterId,
            semesterName: occ.semesterName,
            subjectCode: occ.subjectCode,
            classCode: occ.classCode,
            dayOfWeek: occ.dayOfWeek,
            dayLabel: occ.dayLabel,
            startTime: occ.startTime,
            endTime: occ.endTime,
            startPeriod: occ.startPeriod,
            endPeriod: occ.endPeriod,
            isConditional: occ.isConditional,
          },
        });
      }
    }

    for (const task of deadlineTasks) {
      if (!task.due_date) continue;
      events.push({
        id: `deadline-${task.id.toString()}`,
        type: 'TASK_DEADLINE',
        title: task.title,
        date: formatVietnamDate(task.due_date),
        startDateTime: task.due_date.toISOString(),
        endDateTime: null,
        allDay: false,
        courseId: task.course_id ? task.course_id.toString() : null,
        courseName: task.course_name,
        taskId: task.id.toString(),
        status: task.status,
        priority: task.priority,
        room: null,
        instructor: null,
        sessionType: null,
        colorCode:
          task.priority === 'HIGH'
            ? '#EF4444'
            : task.priority === 'MEDIUM'
              ? '#F59E0B'
              : '#10B981',
        metadata: {
          description: task.description,
          source: task.source,
          estimatedMinutes: task.estimated_minutes,
        },
      });
    }

    for (const task of selfStudyTasks) {
      if (!task.scheduled_start) continue;
      events.push({
        id: `study-${task.id.toString()}`,
        type: 'SELF_STUDY',
        title: task.title,
        date: formatVietnamDate(task.scheduled_start),
        startDateTime: task.scheduled_start.toISOString(),
        endDateTime: task.scheduled_end ? task.scheduled_end.toISOString() : null,
        allDay: false,
        courseId: task.course_id ? task.course_id.toString() : null,
        courseName: task.course_name,
        taskId: task.id.toString(),
        status: task.status,
        priority: task.priority,
        room: null,
        instructor: null,
        sessionType: 'SELF_STUDY',
        colorCode: '#6366F1',
        metadata: {
          description: task.description,
          source: task.source,
          estimatedMinutes: task.estimated_minutes,
          dueDate: task.due_date,
        },
      });
    }

    events.sort((a, b) => a.startDateTime.localeCompare(b.startDateTime));

    const classCount = events.filter((e) => e.type === 'CLASS_SCHEDULE').length;
    const deadlineCount = events.filter((e) => e.type === 'TASK_DEADLINE').length;
    const selfStudyCount = events.filter((e) => e.type === 'SELF_STUDY').length;

    return {
      userId: userId.toString(),
      timezone: 'Asia/Ho_Chi_Minh',
      range: {
        startDate: startDateStr,
        endDate: endDateStr,
        daysCount: spanDays,
      },
      academicServiceAvailable: academicResult.available,
      warnings,
      summary: {
        totalEvents: events.length,
        classScheduleCount: classCount,
        deadlineCount,
        selfStudyCount,
      },
      events,
    };
  }
}

export const calendarService = new CalendarService();
