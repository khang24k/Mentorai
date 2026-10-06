import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../ui/Card';
import { BookOpen, Clock, CheckCircle, AlertTriangle, ChevronRight, TrendingUp, Plus, ArrowUpRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { useDashboardStore } from '../../stores/dashboardStore';
import { useSubjectStore } from '../../stores/subjectStore';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';

dayjs.extend(relativeTime);
dayjs.locale('vi');

export const DashboardView: React.FC = () => {
  const { stats, isLoading: isStatsLoading, fetchStats } = useDashboardStore();
  const { subjects, isLoading: isSubjectsLoading, fetchSubjects } = useSubjectStore();

  useEffect(() => {
    fetchStats();
    fetchSubjects();
  }, [fetchStats, fetchSubjects]);

  const totalCredits = subjects.reduce((sum, s) => sum + (Number(s.creditHours) || 0), 0);
  const completionPercent = Math.round(stats.completionPercentage || 0);
  const urgentDeadlines = stats.upcomingDeadlines || [];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* 4 Core Stat Cards - Dữ liệu lấy trực tiếp từ DB */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Tổng môn học */}
        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Môn học đang theo
            </span>
            <BookOpen className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              {stats.totalSubjects}
            </span>
            <span className="text-xs text-slate-400 font-mono ml-1">môn</span>
            <p className="text-[12px] text-sky-700 font-medium mt-0.5">
              {totalCredits} tổng tín chỉ
            </p>
          </div>
        </div>

        {/* Card 2: Tổng nhiệm vụ */}
        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Tổng đầu việc
            </span>
            <Clock className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              {stats.totalTasks}
            </span>
            <span className="text-xs text-slate-400 font-mono ml-1">task</span>
            <p className="text-[12px] text-slate-500 font-medium mt-0.5">
              {stats.completedTasks} task đã hoàn tất
            </p>
          </div>
        </div>

        {/* Card 3: Tỷ lệ hoàn thành */}
        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Tiến độ hoàn thành
            </span>
            <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              {completionPercent}%
            </span>
            <p className="text-[12px] text-slate-500 mt-0.5">
              {stats.completedTasks} / {stats.totalTasks} đầu việc đã xong
            </p>
          </div>
        </div>

        {/* Card 4: Deadline cận kề */}
        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Deadline sắp tới
            </span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              {urgentDeadlines.length}
            </span>
            <span className="text-xs text-slate-400 ml-1">nhiệm vụ</span>
            <p className="text-[12px] text-amber-600 font-medium mt-0.5">
              cần hoàn thành sớm
            </p>
          </div>
        </div>
      </div>

      {/* Main Section: Course Progress & Deadlines Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Danh sách Môn học thực tế từ PostgreSQL (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="border-[#E2EDF7]">
            <CardHeader
              action={
                <Link to="/subjects">
                  <Button variant="ghost" size="sm" rightIcon={<ChevronRight className="w-4 h-4" />}>
                    Quản lý môn học
                  </Button>
                </Link>
              }
            >
              <CardTitle>Danh sách môn học của bạn</CardTitle>
              <CardDescription>
                Dữ liệu môn học và mục tiêu điểm số được lưu an toàn trong cơ sở dữ liệu
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3.5">
              {isSubjectsLoading ? (
                <div className="py-8 text-center text-slate-400 text-sm">Đang tải danh sách môn học từ hệ thống...</div>
              ) : subjects.length === 0 ? (
                <div className="py-10 text-center space-y-3 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  <BookOpen className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm text-slate-600 font-medium">Bạn chưa đăng ký môn học nào trên hệ thống</p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Thêm các học phần của kỳ này để bắt đầu theo dõi bài tập và lập thời khóa biểu học tập.
                  </p>
                  <Link to="/subjects" className="inline-block pt-1">
                    <Button size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />}>
                      Thêm môn học mới
                    </Button>
                  </Link>
                </div>
              ) : (
                subjects.map((subject) => (
                  <Link
                    key={subject.id}
                    to={`/subjects/${subject.id}`}
                    className="block p-3.5 sm:p-4 rounded-xl border border-[#E2EDF7] bg-white hover:border-sky-300 transition-colors space-y-3 group"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs text-white shrink-0"
                          style={{ backgroundColor: subject.colorCode || '#0284c7' }}
                        >
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-sky-700 transition-colors">
                            {subject.name}
                          </h4>
                          <p className="text-[13px] text-slate-400 font-mono">
                            {subject.creditHours} Tín chỉ {subject.description ? `• ${subject.description}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs self-end sm:self-center">
                        <div className="border-l pl-3 border-slate-200">
                          <span className="text-slate-400">Mục tiêu: </span>
                          <span className="font-mono font-bold text-sky-800 text-xs sm:text-sm">
                            {subject.targetGrade || 'A'}
                          </span>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 transition-colors" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                      <span className="text-slate-500 font-medium">
                        Số lượng bài tập: <strong className="text-slate-800">{subject.taskCount || 0} tasks</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-500 font-mono">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: subject.colorCode || '#0284c7' }}
                        />
                        {subject.targetGrade ? `Mục tiêu điểm ${subject.targetGrade}` : 'Đang học'}
                      </span>
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Deadlines Radar (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="border-[#E2EDF7]">
            <CardHeader
              action={
                <Link to="/tasks">
                  <Button variant="ghost" size="sm">
                    Xem tất cả
                  </Button>
                </Link>
              }
            >
              <CardTitle>Deadline sắp tới</CardTitle>
              <CardDescription>
                Tự động lọc nhiệm vụ từ cơ sở dữ liệu
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {isStatsLoading ? (
                <div className="py-4 text-center text-slate-400 text-xs">Đang kiểm tra deadline...</div>
              ) : urgentDeadlines.length === 0 ? (
                <div className="py-6 text-center space-y-2 bg-slate-50/50 rounded-lg">
                  <CheckCircle className="w-6 h-6 text-emerald-500 mx-auto" />
                  <p className="text-xs text-slate-600 font-medium">Không có deadline nào gấp 🎉</p>
                  <p className="text-[12px] text-slate-400">Mọi công việc của bạn đều đang đúng tiến độ.</p>
                </div>
              ) : (
                urgentDeadlines.map((task) => (
                  <Link
                    key={task.id}
                    to="/tasks"
                    className="block p-3 rounded-xl border border-[#E2EDF7] bg-white hover:border-sky-300 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-800 font-medium truncate max-w-[180px]">
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                        {task.title}
                      </span>
                      <span className="text-[11px] font-mono text-rose-600 font-medium shrink-0">
                        {dayjs(task.dueDate).fromNow()}
                      </span>
                    </div>
                    <p className="text-[12px] text-slate-500 font-mono truncate">
                      {task.subjectName ? `Môn: ${task.subjectName}` : 'Hạn: ' + dayjs(task.dueDate).format('DD/MM/YYYY HH:mm')}
                    </p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          {/* Minimalist AI study tip */}
          <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
              <span>Gợi ý học tập MentorAI</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-normal">
              {urgentDeadlines.length > 0
                ? `Bạn đang có ${urgentDeadlines.length} nhiệm vụ sắp đến hạn. Hãy mở khung chat AI để nhờ trợ lý lên lịch phân bổ thời gian học hiệu quả nhé!`
                : 'Bạn đang duy trì tiến độ học rất tốt! Đừng quên kết hợp các buổi nghỉ giải lao để giữ vững phong độ tập trung.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
