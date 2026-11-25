import { Response } from 'express';
import { asyncHandler } from '../middlewares/error.middleware';
import { parseBigIntParam } from '../middlewares/validation.middleware';
import { calendarService } from '../services/calendar.service';
import { ApiResponse, AuthRequest } from '../types';

export class CalendarController {
  /**
   * GET /api/v1/calendar/events
   * Query: ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&semesterId=...&courseId=...
   */
  getEvents = asyncHandler(async (req: AuthRequest, res: Response<ApiResponse>) => {
    const userId = req.user!.userId;

    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;

    const semesterId =
      req.query.semesterId !== undefined && String(req.query.semesterId).trim() !== ''
        ? parseBigIntParam(String(req.query.semesterId), 'semesterId')
        : undefined;
    const courseId =
      req.query.courseId !== undefined && String(req.query.courseId).trim() !== ''
        ? parseBigIntParam(String(req.query.courseId), 'courseId')
        : undefined;

    const parseBool = (val: unknown, defaultValue: boolean) => {
      if (val === undefined) return defaultValue;
      return String(val).trim().toLowerCase() !== 'false';
    };

    const data = await calendarService.getCalendarEvents(userId, {
      startDate,
      endDate,
      semesterId,
      courseId,
      includeClassSchedules: parseBool(req.query.includeClassSchedules, true),
      includeDeadlines: parseBool(req.query.includeDeadlines, true),
      includeSelfStudy: parseBool(req.query.includeSelfStudy, true),
    });

    return res.status(200).json({
      success: true,
      data,
    });
  });
}

export const calendarController = new CalendarController();
