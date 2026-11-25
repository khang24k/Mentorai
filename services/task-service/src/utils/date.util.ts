import { AppError } from '../middlewares/error.middleware';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function parseIsoDateUtc(input: string | Date): Date {
  const raw =
    input instanceof Date ? input.toISOString().slice(0, 10) : String(input).trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    throw new AppError(
      400,
      'ERR_TASK_INVALID_DATE',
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
    throw new AppError(400, 'ERR_TASK_INVALID_DATE', `Ngày "${raw}" không tồn tại trên lịch.`);
  }

  return utc;
}

export function formatIsoDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

export function getIsoDayOfWeekUtc(d: Date): number {
  const day = d.getUTCDay();
  return day === 0 ? 7 : day;
}

export function getMondayOfWeekUtc(d: Date): Date {
  const isoDay = getIsoDayOfWeekUtc(d);
  return addDaysUtc(d, -(isoDay - 1));
}

/**
 * Chuyển mốc thời gian thực (UTC) sang chuỗi ngày YYYY-MM-DD theo múi giờ Việt Nam (UTC+7)
 */
export function formatVietnamDate(d: Date): string {
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Thời điểm 00:00:00.000+07:00 của một ngày YYYY-MM-DD quy đổi sang UTC Date
 */
export function startOfVietnamDayUtc(dateStr: string): Date {
  const dayUtc = parseIsoDateUtc(dateStr);
  return new Date(dayUtc.getTime() - VN_OFFSET_MS);
}

/**
 * Thời điểm 23:59:59.999+07:00 của một ngày YYYY-MM-DD quy đổi sang UTC Date
 */
export function endOfVietnamDayUtc(dateStr: string): Date {
  const dayUtc = parseIsoDateUtc(dateStr);
  return new Date(dayUtc.getTime() + DAY_MS - 1 - VN_OFFSET_MS);
}

export function getVietnamTodayIso(): string {
  return formatVietnamDate(new Date());
}

export function getVietnamTodayRangeUtc(): { dateStr: string; startUtc: Date; endUtc: Date } {
  const dateStr = getVietnamTodayIso();
  return {
    dateStr,
    startUtc: startOfVietnamDayUtc(dateStr),
    endUtc: endOfVietnamDayUtc(dateStr),
  };
}

export function getCurrentVietnamWeekRange(): { startDate: string; endDate: string } {
  const vnToday = parseIsoDateUtc(getVietnamTodayIso());
  const monday = getMondayOfWeekUtc(vnToday);
  const sunday = addDaysUtc(monday, 6);
  return {
    startDate: formatIsoDateUtc(monday),
    endDate: formatIsoDateUtc(sunday),
  };
}

export function resolveDateRange(options: {
  startDate?: string;
  endDate?: string;
  defaultDaysBack?: number;
  maxSpanDays?: number;
}): {
  startDateStr: string;
  endDateStr: string;
  startUtc: Date;
  endUtc: Date;
  spanDays: number;
} {
  const maxSpan = options.maxSpanDays ?? 366;
  let startDateStr: string;
  let endDateStr: string;

  if (options.startDate && options.endDate) {
    startDateStr = formatIsoDateUtc(parseIsoDateUtc(options.startDate));
    endDateStr = formatIsoDateUtc(parseIsoDateUtc(options.endDate));
  } else if (options.startDate) {
    const start = parseIsoDateUtc(options.startDate);
    startDateStr = formatIsoDateUtc(start);
    endDateStr = formatIsoDateUtc(addDaysUtc(start, 6));
  } else if (options.endDate) {
    const end = parseIsoDateUtc(options.endDate);
    endDateStr = formatIsoDateUtc(end);
    startDateStr = formatIsoDateUtc(addDaysUtc(end, -(options.defaultDaysBack ?? 6)));
  } else if (options.defaultDaysBack !== undefined) {
    const todayStr = getVietnamTodayIso();
    const today = parseIsoDateUtc(todayStr);
    endDateStr = todayStr;
    startDateStr = formatIsoDateUtc(addDaysUtc(today, -options.defaultDaysBack));
  } else {
    const week = getCurrentVietnamWeekRange();
    startDateStr = week.startDate;
    endDateStr = week.endDate;
  }

  const startDayUtc = parseIsoDateUtc(startDateStr);
  const endDayUtc = parseIsoDateUtc(endDateStr);
  if (endDayUtc < startDayUtc) {
    throw new AppError(
      400,
      'ERR_TASK_INVALID_DATE_RANGE',
      'endDate phải lớn hơn hoặc bằng startDate.'
    );
  }

  const spanDays = Math.floor((endDayUtc.getTime() - startDayUtc.getTime()) / DAY_MS) + 1;
  if (spanDays > maxSpan) {
    throw new AppError(
      400,
      'ERR_TASK_INVALID_DATE_RANGE',
      `Khoảng thời gian truy vấn tối đa ${maxSpan} ngày mỗi lần.`
    );
  }

  return {
    startDateStr,
    endDateStr,
    startUtc: startOfVietnamDayUtc(startDateStr),
    endUtc: endOfVietnamDayUtc(endDateStr),
    spanDays,
  };
}
