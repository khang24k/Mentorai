const vietnamDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const WEEKDAYS_VI = [
  'Chủ nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

export function formatVietnamDate(date: Date): string {
  const parts = vietnamDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day) throw new Error('Không thể định dạng ngày theo múi giờ Việt Nam.');
  return `${year}-${month}-${day}`;
}

export function dateOnly(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(date: Date, amount: number): Date {
  const result = dateOnly(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function getMonday(date: Date): Date {
  const result = dateOnly(date);
  const day = result.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + diff);
  return result;
}

export function formatIsoDate(date: Date): string {
  return formatVietnamDate(date);
}

export function formatDisplayDate(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? parseIsoDate(isoOrDate) : isoOrDate;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

export function formatShortDate(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === 'string' ? parseIsoDate(isoOrDate) : isoOrDate;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

export function formatTimeHHmm(isoString: string): string {
  return new Date(isoString).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatVietnameseFullDate(date: Date = new Date()): string {
  return `${WEEKDAYS_VI[date.getDay()]}, ${formatDisplayDate(date)}`;
}

export function getIsoDayOfWeek(isoOrDate: string | Date): number {
  const date = typeof isoOrDate === 'string' ? parseIsoDate(isoOrDate) : isoOrDate;
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

export function normalizeSearchText(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
