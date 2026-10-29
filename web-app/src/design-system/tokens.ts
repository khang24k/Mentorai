/**
 * PLMS-AI (Mentorai) Design System Tokens
 * Tagline: "Chủ động việc học, bứt phá không áp lực."
 * 
 * Design Principles:
 * 1. Calm & Focused: Tối giản, tinh gọn, tạo cảm giác thư thái, giảm thiểu tối đa lo âu bài vở.
 * 2. Visual Urgency Hierarchy: Phân cấp rõ rệt theo mức độ cấp thiết của deadline qua màu sắc chuẩn xác.
 * 3. Human-centered Academic: Tránh bảng tính doanh nghiệp khô khan, tránh AI đại trà hoa mỹ vô bổ.
 * 4. Trinity Views: Đồng bộ nhịp nhàng giữa Today (Tập trung), Dashboard (Toàn cảnh), Timetable (Thời khóa biểu).
 */

export type UrgencyLevel = 'calm' | 'moderate' | 'urgent' | 'critical' | 'overdue';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';
export type ViewMode = 'today' | 'dashboard' | 'timetable';

export interface UrgencyConfig {
  key: UrgencyLevel;
  label: string;
  sublabel: string;
  timeframe: string;
  badgeClasses: string;
  borderClasses: string;
  dotColor: string;
  bgSubtle: string;
}

export const URGENCY_CONFIGS: Record<UrgencyLevel, UrgencyConfig> = {
  calm: {
    key: 'calm',
    label: 'Thong thả',
    sublabel: 'Trên 5 ngày tới',
    timeframe: '> 5 ngày',
    badgeClasses: 'bg-slate-50 text-slate-600 border-slate-200/80',
    borderClasses: 'border-slate-200/80',
    dotColor: 'bg-emerald-400',
    bgSubtle: 'bg-white',
  },
  moderate: {
    key: 'moderate',
    label: 'Cần lưu ý',
    sublabel: '3 - 5 ngày tới',
    timeframe: '3 - 5 ngày',
    badgeClasses: 'bg-sky-50 text-sky-700 border-sky-200/60',
    borderClasses: 'border-sky-200/60',
    dotColor: 'bg-sky-400',
    bgSubtle: 'bg-white',
  },
  urgent: {
    key: 'urgent',
    label: 'Sắp đến hạn',
    sublabel: '1 - 2 ngày tới',
    timeframe: '1 - 2 ngày',
    badgeClasses: 'bg-amber-50 text-amber-800 border-amber-200/60',
    borderClasses: 'border-amber-200/60',
    dotColor: 'bg-amber-500',
    bgSubtle: 'bg-white',
  },
  critical: {
    key: 'critical',
    label: 'Hạn hôm nay',
    sublabel: 'Dưới 24 giờ',
    timeframe: '< 24h',
    badgeClasses: 'bg-rose-50 text-rose-700 border-rose-200/60',
    borderClasses: 'border-rose-200/60',
    dotColor: 'bg-rose-500',
    bgSubtle: 'bg-white',
  },
  overdue: {
    key: 'overdue',
    label: 'Quá hạn',
    sublabel: 'Cần xử lý',
    timeframe: 'Trễ hạn',
    badgeClasses: 'bg-slate-100 text-slate-800 border-slate-200 font-medium',
    borderClasses: 'border-slate-300',
    dotColor: 'bg-slate-500',
    bgSubtle: 'bg-white',
  },
};

/**
 * Course accent tags for visual distinction without visual noise.
 * Muted, elegant academic pastel hues.
 */
export interface CourseColorConfig {
  id: string;
  name: string;
  bg: string;
  text: string;
  border: string;
  badge: string;
  bar: string;
}

export const COURSE_COLORS: CourseColorConfig[] = [
  {
    id: 'blue',
    name: 'Toán & Khoa học máy tính',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    badge: 'bg-sky-100 text-sky-800',
    bar: 'bg-sky-500',
  },
  {
    id: 'indigo',
    name: 'Lập trình & Kỹ thuật phần mềm',
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    badge: 'bg-indigo-100 text-indigo-800',
    bar: 'bg-indigo-500',
  },
  {
    id: 'emerald',
    name: 'Kinh tế & Quản trị',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-800',
    bar: 'bg-emerald-500',
  },
  {
    id: 'violet',
    name: 'Ngoại ngữ & Triết học',
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    badge: 'bg-purple-100 text-purple-800',
    bar: 'bg-purple-500',
  },
  {
    id: 'amber',
    name: 'Đồ án tốt nghiệp / Thực tập',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-800',
    bar: 'bg-amber-500',
  },
  {
    id: 'teal',
    name: 'Tự học thông minh (AI Block)',
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    badge: 'bg-teal-100 text-teal-800',
    bar: 'bg-teal-500',
  }
];

export const SYSTEM_META = {
  appName: 'Mentorai',
  fullName: 'PLMS-AI (Personal Learning Management System)',
  tagline: 'Chủ động việc học, bứt phá không áp lực.',
  version: '1.0.0',
};
