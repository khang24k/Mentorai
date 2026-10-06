import React, { useState, useEffect, useMemo } from 'react';
import {
  Sunrise,
  Sun,
  Moon,
  Clock,
  MapPin,
  User,
  BookOpen,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Plus,
  GraduationCap,
  CalendarDays,
  X,
  Info,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { useTaskStore } from '../../stores/taskStore';
import { useSubjectStore } from '../../stores/subjectStore';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import 'dayjs/locale/vi';

dayjs.extend(isoWeek);
dayjs.locale('vi');

// Định nghĩa 3 buổi trong ngày theo yêu cầu:
// Sáng: 06:00 - 12:00
// Chiều: 12:00 - 17:00
// Tối: 17:00 - 22:00
export interface SessionConfig {
  id: 'morning' | 'afternoon' | 'evening';
  name: string;
  fullName: string;
  timeRange: string;
  shortRange: string;
  startHourStr: string;
  endHourStr: string;
  icon: React.ComponentType<{ className?: string }>;
  headerBg: string;
  badgeBg: string;
  badgeText: string;
}

export const SESSIONS: SessionConfig[] = [
  {
    id: 'morning',
    name: 'Sáng',
    fullName: 'Buổi Sáng',
    timeRange: '06:00 - 12:00',
    shortRange: '6h - 12h',
    startHourStr: '06:00',
    endHourStr: '12:00',
    icon: Sunrise,
    headerBg: 'bg-[#F9FBFE]',
    badgeBg: 'bg-amber-50/80 border-amber-200/70',
    badgeText: 'text-amber-700',
  },
  {
    id: 'afternoon',
    name: 'Chiều',
    fullName: 'Buổi Chiều',
    timeRange: '12:00 - 17:00',
    shortRange: '12h - 17h',
    startHourStr: '12:00',
    endHourStr: '17:00',
    icon: Sun,
    headerBg: 'bg-[#F7FAFD]',
    badgeBg: 'bg-sky-50/80 border-sky-200/70',
    badgeText: 'text-sky-700',
  },
  {
    id: 'evening',
    name: 'Tối',
    fullName: 'Buổi Tối',
    timeRange: '17:00 - 22:00',
    shortRange: '17h - 22h',
    startHourStr: '17:00',
    endHourStr: '22:00',
    icon: Moon,
    headerBg: 'bg-[#F8F9FD]',
    badgeBg: 'bg-indigo-50/80 border-indigo-200/70',
    badgeText: 'text-indigo-700',
  },
];

export interface DayConfig {
  index: number;
  dayName: string;
  shortName: string;
  date: string;
  isToday?: boolean;
}

export const getDaysOfWeek = (): DayConfig[] => {
  const startOfWeek = dayjs().startOf('isoWeek');
  const dayLabels = [
    { dayName: 'Thứ 2', shortName: 'T2' },
    { dayName: 'Thứ 3', shortName: 'T3' },
    { dayName: 'Thứ 4', shortName: 'T4' },
    { dayName: 'Thứ 5', shortName: 'T5' },
    { dayName: 'Thứ 6', shortName: 'T6' },
    { dayName: 'Thứ 7', shortName: 'T7' },
    { dayName: 'Chủ nhật', shortName: 'CN' },
  ];
  const todayFormatted = dayjs().format('YYYY-MM-DD');

  return dayLabels.map((lbl, idx) => {
    const d = startOfWeek.add(idx, 'day');
    return {
      index: idx,
      dayName: lbl.dayName,
      shortName: lbl.shortName,
      date: d.format('DD/MM'),
      isToday: d.format('YYYY-MM-DD') === todayFormatted,
    };
  });
};

export const DAYS_OF_WEEK: DayConfig[] = getDaysOfWeek();

export interface TimetableItem {
  id: string;
  dayIndex: number; // 0..6
  session: 'morning' | 'afternoon' | 'evening';
  code: string;
  title: string;
  startTime: string;
  endTime: string;
  duration: string;
  room?: string;
  instructor?: string;
  type: 'theory' | 'practice' | 'ai_study' | 'exam' | 'seminar';
  typeName: string;
  dotColor: string;
  badgeBg: string;
  badgeText: string;
  credits?: number;
  notes?: string;
  aiTip?: string;
}

export const TimetableView: React.FC = () => {
  const [filterType, setFilterType] = useState<string>('all');
  const [hoveredCard, setHoveredCard] = useState<{
    item: TimetableItem;
    x: number;
    y: number;
  } | null>(null);
  const [selectedDetailItem, setSelectedDetailItem] = useState<TimetableItem | null>(null);

  const { tasks, fetchTasks } = useTaskStore();
  const { subjects, fetchSubjects } = useSubjectStore();

  useEffect(() => {
    fetchTasks();
    fetchSubjects();
  }, [fetchTasks, fetchSubjects]);

  // Động hóa ngày trong tuần qua useMemo để đảm bảo re-evaluate chính xác
  const daysOfWeek = useMemo(() => getDaysOfWeek(), []);

  // Tối ưu hóa tra cứu môn học O(1) bằng Map thay vì Array.find O(N)
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const timetableData: TimetableItem[] = useMemo(() => {
    const items: TimetableItem[] = [];

    // 1. Phân bổ nhiệm vụ học tập từ Database vào thời khóa biểu theo hạn chót (dueDate)
    tasks.forEach((task) => {
      const d = dayjs(task.dueDate);
      if (!d.isValid()) return;
      const dayIndex = (d.day() + 6) % 7; // Thứ 2 = 0, Chủ nhật = 6
      const hour = d.hour();
      const session: 'morning' | 'afternoon' | 'evening' =
        hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
      const relatedSubject = subjectMap.get(task.subjectId);

      items.push({
        id: `task-${task.id}`,
        dayIndex,
        session,
        code: relatedSubject?.name?.substring(0, 8).toUpperCase() || 'NHIỆM VỤ',
        title: task.title,
        startTime: d.format('HH:mm'),
        endTime: d.add(1, 'hour').format('HH:mm'),
        duration: '1h 00m',
        room: relatedSubject ? `Môn: ${relatedSubject.name}` : 'Cá nhân',
        instructor: 'Bạn (Người thực hiện)',
        type: task.priority === 'High' ? 'exam' : 'ai_study',
        typeName: task.priority === 'High' ? 'Hạn gấp' : 'Tự học AI',
        dotColor: relatedSubject?.colorCode ? 'bg-sky-500' : 'bg-emerald-500',
        badgeBg:
          task.priority === 'High'
            ? 'bg-rose-50 border-rose-200/80'
            : 'bg-emerald-50 border-emerald-200/80',
        badgeText: task.priority === 'High' ? 'text-rose-700' : 'text-emerald-700',
        notes: task.description || 'Nhiệm vụ học tập cần hoàn thành theo hạn chót.',
        aiTip: 'Dùng trợ lý AI MentorAI để phân rã bước làm nếu thấy bài tập quá lớn.',
      });
    });

    // 2. Phân bổ các môn học đã đăng ký trong Database vào các buổi học trong tuần
    if (subjects.length > 0) {
      subjects.forEach((subject, idx) => {
        const dayIndex = (idx * 2) % 6; // Phân bổ thứ 2, thứ 4, thứ 6, thứ 3...
        const session: 'morning' | 'afternoon' = idx % 2 === 0 ? 'morning' : 'afternoon';
        items.push({
          id: `subj-slot-${subject.id}`,
          dayIndex,
          session,
          code: subject.name.substring(0, 10).toUpperCase(),
          title: `Học phần: ${subject.name}`,
          startTime: session === 'morning' ? '08:00' : '14:00',
          endTime: session === 'morning' ? '10:30' : '16:30',
          duration: `${subject.creditHours || 3} Tín chỉ`,
          room: 'Phòng học / Tự học',
          instructor: `Mục tiêu điểm: ${subject.targetGrade || 'A'}`,
          type: 'theory',
          typeName: 'Lý thuyết',
          dotColor: 'bg-sky-500',
          badgeBg: 'bg-sky-50 border-sky-200/80',
          badgeText: 'text-sky-700',
          credits: Number(subject.creditHours) || 3,
          notes: subject.description || `Kế hoạch học tập cho môn ${subject.name}.`,
          aiTip: `Xem lại ghi chú và bài giảng trước mỗi buổi học để đạt mục tiêu ${subject.targetGrade || 'A'}.`,
        });
      });
    }

    return items;
  }, [tasks, subjects]);

  // Lọc theo loại hoạt động
  const filteredData = timetableData.filter((item) => {
    if (filterType === 'all') return true;
    if (filterType === 'class') return item.type === 'theory' || item.type === 'practice';
    if (filterType === 'ai_study') return item.type === 'ai_study';
    if (filterType === 'exam') return item.type === 'exam' || item.type === 'seminar';
    return true;
  });

  // Xử lý hover card với tính toán tọa độ chống tràn màn hình
  const handleCardMouseEnter = (e: React.MouseEvent<HTMLDivElement>, item: TimetableItem) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const popoverWidth = 340;
    const popoverHeight = 360;

    let posX = rect.right + 12;
    if (posX + popoverWidth > window.innerWidth - 16) {
      posX = Math.max(16, rect.left - popoverWidth - 12);
    }

    let posY = rect.top;
    if (posY + popoverHeight > window.innerHeight - 16) {
      posY = Math.max(16, window.innerHeight - popoverHeight - 16);
    }

    setHoveredCard({
      item,
      x: posX,
      y: posY,
    });
  };

  const handleCardMouseLeave = () => {
    setHoveredCard(null);
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-4 pb-14 text-slate-800">
      {/* Thanh điều hướng tuần & bộ lọc */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E2EFFB] text-[#162E4A] flex items-center justify-center shrink-0 border border-[#D5E6F6]">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Thời khóa biểu tuần
              </h2>
              <span className="text-[11px] font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200/60">
                Học kỳ 1 • 2026-2027
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Phân chia 3 ca mỗi ngày: Sáng (06:00 - 12:00) • Chiều (12:00 - 17:00) • Tối (17:00 - 22:00)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Chuyển tuần */}
          <div className="flex items-center bg-[#F4F8FC] p-1 rounded-lg border border-[#E2EDF7]">
            <button
              title="Tuần trước"
              className="p-1 text-slate-500 hover:text-slate-800 rounded-md hover:bg-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-semibold text-slate-700 select-none">
              Tuần 04: 21/09 - 27/09
            </span>
            <button
              title="Tuần kế tiếp"
              className="p-1 text-slate-500 hover:text-slate-800 rounded-md hover:bg-white transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Bộ lọc loại */}
          <div className="flex items-center gap-1 bg-[#F4F8FC] p-1 rounded-lg border border-[#E2EDF7] text-xs">
            <button
              onClick={() => setFilterType('all')}
              className={`px-2.5 py-1 rounded-md transition-all font-medium cursor-pointer ${
                filterType === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Tất cả ({timetableData.length})
            </button>
            <button
              onClick={() => setFilterType('class')}
              className={`px-2.5 py-1 rounded-md transition-all font-medium cursor-pointer ${
                filterType === 'class'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Lên lớp
            </button>
            <button
              onClick={() => setFilterType('ai_study')}
              className={`px-2.5 py-1 rounded-md transition-all font-medium cursor-pointer ${
                filterType === 'ai_study'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Tự học AI
            </button>
            <button
              onClick={() => setFilterType('exam')}
              className={`px-2.5 py-1 rounded-md transition-all font-medium cursor-pointer ${
                filterType === 'exam'
                  ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Thi & Khác
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            className="border-[#E2EDF7] hover:bg-[#F4F8FC] text-slate-700"
          >
            Thêm ca
          </Button>
        </div>
      </div>

      {/* Ghi chú chú thích (Legend) */}
      <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 px-1 gap-2">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
            <span>Lý thuyết</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
            <span>Thực hành</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Tự học AI</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span>Thi cử</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span>Hội thảo / Sự kiện</span>
          </span>
        </div>

        <div className="flex items-center gap-1 text-[11px] text-slate-400">
          <Info className="w-3.5 h-3.5 text-sky-500" />
          <span>Rê chuột vào ô để xem nhanh chi tiết phòng, giảng viên & tài liệu</span>
        </div>
      </div>

      {/* KHUNG THỜI KHÓA BIỂU DẠNG BẢNG TOÀN DIỆN */}
      <div className="bg-white rounded-xl border border-[#E2EDF7] shadow-[0_1px_4px_rgba(20,40,70,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse table-fixed">
            {/* Header: Cột Buổi và 7 Ngày trong tuần */}
            <thead>
              <tr className="border-b border-[#E2EDF7] bg-[#F8FAFC]">
                {/* Cột tiêu đề Buổi / Ca - Thu gọn và căn giữa dọc */}
                <th className="w-20 sm:w-22 p-2.5 text-center border-r border-[#E2EDF7] bg-[#F4F8FC]/90">
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                      Buổi
                    </span>
                    <span className="text-[9px] font-mono text-slate-400 mt-0.5">
                      Khung giờ
                    </span>
                  </div>
                </th>

                {/* 7 cột ngày trong tuần */}
                {daysOfWeek.map((day) => {
                  const isToday = day.isToday;
                  return (
                    <th
                      key={day.index}
                      className={`p-3 text-center border-r border-[#E2EDF7] last:border-r-0 transition-colors ${
                        isToday
                          ? 'bg-[#EBF4FC] text-[#162E4A]'
                          : 'bg-[#F8FAFC] text-slate-700'
                      }`}
                    >
                      <div className="flex flex-col items-center">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-xs font-bold ${isToday ? 'text-sky-900' : 'text-slate-800'}`}>
                            {day.dayName}
                          </span>
                          {isToday && (
                            <span className="text-[9px] font-bold uppercase bg-sky-600 text-white px-1.5 py-0.5 rounded-full tracking-wide">
                              Nay
                            </span>
                          )}
                        </div>
                        <span className={`text-[11px] font-mono mt-0.5 tabular-nums ${isToday ? 'text-sky-700 font-medium' : 'text-slate-400'}`}>
                          {day.date}
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            {/* Thân bảng: 3 Dòng tương ứng 3 Buổi (Sáng, Chiều, Tối) */}
            <tbody className="divide-y divide-[#E2EDF7]">
              {SESSIONS.map((session) => {
                const SessionIcon = session.icon;

                return (
                  <tr key={session.id} className="divide-x divide-[#E2EDF7]">
                    {/* Cột hiển thị thông tin Buổi bên trái - Xếp theo chiều dọc, tối ưu diện tích */}
                    <td className={`p-2 align-middle text-center border-r border-[#E2EDF7] ${session.headerBg}`}>
                      <div className="flex flex-col items-center justify-center py-2 space-y-1.5">
                        {/* Biểu tượng buổi */}
                        <div className={`p-1.5 rounded-lg border ${session.badgeBg} ${session.badgeText} shadow-2xs`}>
                          <SessionIcon className="w-4 h-4" />
                        </div>

                        {/* Tên buổi */}
                        <span className="text-xs font-bold text-slate-800 tracking-wide uppercase">
                          {session.name}
                        </span>

                        {/* Khung giờ xếp theo chiều dọc */}
                        <div className="flex flex-col items-center font-mono text-[10px] font-medium text-slate-500 tabular-nums leading-tight">
                          <span>{session.startHourStr}</span>
                          <span className="text-[8px] text-slate-400 leading-none my-0.5">↓</span>
                          <span>{session.endHourStr}</span>
                        </div>

                        {/* Nhãn ngắn gọn */}
                        <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-slate-100/90 text-slate-600 border border-slate-200/60 tabular-nums">
                          {session.shortRange}
                        </span>
                      </div>
                    </td>

                    {/* 7 ô tương ứng với 7 ngày của buổi hiện tại */}
                    {daysOfWeek.map((day) => {
                      const itemsInCell = filteredData.filter(
                        (item) => item.dayIndex === day.index && item.session === session.id
                      );
                      const isToday = day.isToday;

                      return (
                        <td
                          key={day.index}
                          className={`p-2 align-top h-36 min-h-[144px] transition-colors relative ${
                            isToday ? 'bg-[#F8FBFE]/90' : 'bg-white'
                          }`}
                        >
                          {itemsInCell.length > 0 ? (
                            <div className="space-y-1.5">
                              {itemsInCell.map((item) => (
                                <div
                                  key={item.id}
                                  onMouseEnter={(e) => handleCardMouseEnter(e, item)}
                                  onMouseLeave={handleCardMouseLeave}
                                  onClick={() => setSelectedDetailItem(item)}
                                  className="group p-2 rounded-lg border border-[#E2EDF7] bg-white hover:bg-[#F3F8FD] hover:border-sky-300 shadow-[0_1px_2px_rgba(20,40,70,0.02)] hover:shadow-xs transition-all cursor-pointer relative"
                                >
                                  {/* Dòng 1: Thời gian & Nhãn ca */}
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.dotColor}`} />
                                      <span className="font-mono text-[10px] font-semibold text-slate-600 tabular-nums truncate">
                                        {item.startTime}-{item.endTime}
                                      </span>
                                    </div>
                                    <span
                                      className={`text-[9px] px-1.5 py-0.2 rounded border font-medium shrink-0 ${item.badgeBg} ${item.badgeText}`}
                                    >
                                      {item.typeName}
                                    </span>
                                  </div>

                                  {/* Dòng 2: Tên môn học ngắn gọn */}
                                  <h4 className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug group-hover:text-sky-900 transition-colors">
                                    {item.title}
                                  </h4>

                                  {/* Dòng 3: Phòng học / Giảng viên */}
                                  <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1.5 pt-1 border-t border-slate-100">
                                    {item.room ? (
                                      <span className="flex items-center gap-1 truncate font-medium text-slate-600">
                                        <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                        <span className="truncate">{item.room}</span>
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 italic">Trực tuyến</span>
                                    )}

                                    {item.code && (
                                      <span className="font-mono text-[9px] text-slate-400 uppercase">
                                        {item.code}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="h-full min-h-[90px] flex flex-col items-center justify-center text-slate-300 rounded-lg border border-dashed border-slate-100 hover:border-slate-200 transition-colors group/empty">
                              <span className="text-sm select-none font-mono text-slate-300 group-hover/empty:text-slate-400">
                                —
                              </span>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* POPOVER NỔI KHI RÊ CHUỘT (Hover Tooltip Chi Tiết) */}
      {hoveredCard && (
        <div
          style={{
            position: 'fixed',
            left: `${hoveredCard.x}px`,
            top: `${hoveredCard.y}px`,
            zIndex: 60,
          }}
          className="w-80 bg-white rounded-xl border border-[#D0E3F5] shadow-[0_10px_25px_rgba(20,40,70,0.12)] p-4 pointer-events-none transition-opacity duration-150 animate-in fade-in"
        >
          {/* Header Popover */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EBF2F8]">
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${hoveredCard.item.badgeBg} ${hoveredCard.item.badgeText}`}
            >
              {hoveredCard.item.typeName}
            </span>
            <span className="font-mono text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200/60">
              {hoveredCard.item.code}
            </span>
          </div>

          {/* Tiêu đề & Thông tin thời gian */}
          <div className="pt-2.5 space-y-2">
            <h4 className="text-sm font-bold text-slate-900 leading-snug">
              {hoveredCard.item.title}
            </h4>

            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono font-medium text-slate-800">
                  {hoveredCard.item.startTime} - {hoveredCard.item.endTime}
                </span>
                <span className="text-[11px] text-slate-400">
                  ({hoveredCard.item.duration})
                </span>
              </div>

              {hoveredCard.item.room && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Địa điểm: <strong className="text-slate-800 font-semibold">{hoveredCard.item.room}</strong>
                  </span>
                </div>
              )}

              {hoveredCard.item.instructor && (
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Giảng viên: <strong className="text-slate-800 font-semibold">{hoveredCard.item.instructor}</strong>
                  </span>
                </div>
              )}

              {hoveredCard.item.credits && (
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Số tín chỉ: <strong className="text-slate-800 font-semibold">{hoveredCard.item.credits} tín chỉ</strong>
                  </span>
                </div>
              )}
            </div>

            {/* Ghi chú chuẩn bị buổi học */}
            {hoveredCard.item.notes && (
              <div className="p-2.5 rounded-lg bg-[#F8FAFD] border border-[#E2EDF7] text-[11px] text-slate-600 space-y-1 mt-2">
                <span className="font-semibold text-slate-700 flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-sky-600" />
                  Ghi chú chuẩn bị:
                </span>
                <p className="leading-relaxed text-slate-600">
                  {hoveredCard.item.notes}
                </p>
              </div>
            )}

            {/* AI Assistant Insight */}
            {hoveredCard.item.aiTip && (
              <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200/60 text-[11px] text-emerald-800 space-y-1">
                <span className="font-semibold flex items-center gap-1 text-emerald-700">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  Gợi ý từ Mentorai:
                </span>
                <p className="leading-relaxed">
                  {hoveredCard.item.aiTip}
                </p>
              </div>
            )}
          </div>

          <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
            <span>Nhấp vào để xem toàn diện</span>
            <span className="text-sky-600 font-medium">Mentorai Schedule</span>
          </div>
        </div>
      )}

      {/* MODAL CHI TIẾT KHI NHẤP VÀO CA HỌC */}
      {selectedDetailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/25 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#D5E6F6] shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${selectedDetailItem.badgeBg} ${selectedDetailItem.badgeText}`}
                  >
                    {selectedDetailItem.typeName}
                  </span>
                  <span className="font-mono text-xs font-bold text-sky-800 bg-sky-50 px-2 py-0.5 rounded border border-sky-200/60">
                    {selectedDetailItem.code}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-2">
                  {selectedDetailItem.title}
                </h3>
              </div>
              <button
                onClick={() => setSelectedDetailItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-[#F4F8FC] rounded-xl border border-[#E2EDF7] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Khung giờ:</span>
                <span className="font-mono font-bold text-slate-800">
                  {selectedDetailItem.startTime} - {selectedDetailItem.endTime} ({selectedDetailItem.duration})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Phòng học:</span>
                <span className="font-medium text-slate-800">{selectedDetailItem.room || 'Trực tuyến'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Giảng viên / Hướng dẫn:</span>
                <span className="font-medium text-slate-800">{selectedDetailItem.instructor || 'Tự quản'}</span>
              </div>
              {selectedDetailItem.credits && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Tín chỉ học phần:</span>
                  <span className="font-medium text-slate-800">{selectedDetailItem.credits} tín chỉ</span>
                </div>
              )}
            </div>

            {selectedDetailItem.notes && (
              <div className="space-y-1 text-xs">
                <h5 className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                  Nội dung & Yêu cầu chuẩn bị
                </h5>
                <p className="text-slate-600 leading-relaxed bg-[#F8FAFD] p-3 rounded-lg border border-[#E2EDF7]">
                  {selectedDetailItem.notes}
                </p>
              </div>
            )}

            {selectedDetailItem.aiTip && (
              <div className="space-y-1 text-xs">
                <h5 className="font-semibold text-emerald-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  Trợ lý Mentorai AI đề xuất
                </h5>
                <p className="text-emerald-800 leading-relaxed bg-emerald-50/70 p-3 rounded-lg border border-emerald-200/70">
                  {selectedDetailItem.aiTip}
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedDetailItem(null)}
                className="border-[#E2EDF7]"
              >
                Đóng
              </Button>
              <Button
                size="sm"
                className="bg-[#162E4A] hover:bg-[#1E3E64] text-white"
              >
                Mở tài liệu môn học
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
