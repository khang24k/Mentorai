import React from 'react';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../ui/Card';
import { Award, Clock, CheckCircle, AlertTriangle, BookOpen, ChevronRight, TrendingUp } from 'lucide-react';
import { Button } from '../ui/Button';

export const DashboardView: React.FC = () => {
  const courses = [
    {
      code: 'CSDL301',
      name: 'Cơ sở Dữ liệu Nâng cao',
      credits: 3,
      currentGrade: 8.6,
      targetGrade: 9.0,
      completionRate: 80,
      nextDeadline: 'Lab 3 (Hạn hôm nay 23:59)',
      dotColor: 'bg-rose-500',
      timeframe: 'Hôm nay',
    },
    {
      code: 'DISTSYS402',
      name: 'Hệ thống Phân tán',
      credits: 4,
      currentGrade: 8.2,
      targetGrade: 8.5,
      completionRate: 65,
      nextDeadline: 'Đọc Chapter 4 (Mai 18:00)',
      dotColor: 'bg-amber-500',
      timeframe: 'Mai',
    },
    {
      code: 'CAPSTONE499',
      name: 'Đồ án Chuyên ngành',
      credits: 3,
      currentGrade: 9.0,
      targetGrade: 9.5,
      completionRate: 45,
      nextDeadline: 'Báo cáo Sprint 2 (3 ngày tới)',
      dotColor: 'bg-sky-500',
      timeframe: '3 ngày',
    },
    {
      code: 'AISEC303',
      name: 'An toàn Thông tin & Mật mã',
      credits: 3,
      currentGrade: 8.8,
      targetGrade: 8.5,
      completionRate: 90,
      nextDeadline: 'Bài tập RSA (6 ngày tới)',
      dotColor: 'bg-emerald-500',
      timeframe: '6 ngày',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* 4 Core Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              GPA kỳ này
            </span>
            <Award className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              3.68
            </span>
            <span className="text-xs text-slate-400 font-mono ml-1">/ 4.0</span>
            <p className="text-[12px] text-emerald-600 font-medium mt-0.5">
              +0.12 so với kỳ trước
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Giờ học tập trung
            </span>
            <Clock className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              18.5
            </span>
            <span className="text-xs text-slate-400 font-mono ml-1">/ 24h</span>
            <p className="text-[12px] text-slate-400 font-medium mt-0.5">
              77% kế hoạch tuần
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Hoàn thành bài tập
            </span>
            <CheckCircle className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              88%
            </span>
            <p className="text-[12px] text-slate-400 mt-0.5">
              22 / 25 đầu việc đã xong
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-slate-400">
              Deadline cận kề
            </span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
              2
            </span>
            <span className="text-xs text-slate-400 ml-1">bài tập</span>
            <p className="text-[12px] text-amber-600 font-medium mt-0.5">
              trong 48 giờ tới
            </p>
          </div>
        </div>
      </div>

      {/* Main Section: Course Progress & Deadlines Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Course Progress & Grade Components (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="border-[#E2EDF7]">
            <CardHeader
              action={
                <Button variant="ghost" size="sm" rightIcon={<ChevronRight className="w-4 h-4" />}>
                  Xem chi tiết
                </Button>
              }
            >
              <CardTitle>Tiến độ & Điểm số môn học (Học kỳ 1 - 2026)</CardTitle>
              <CardDescription>
                Theo dõi sát sao cấu phần điểm để chủ động phân bổ thời gian ôn tập trước kỳ thi
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3.5">
              {courses.map((course) => (
                <div
                  key={course.code}
                  className="p-3.5 sm:p-4 rounded-xl border border-[#E2EDF7] bg-white hover:border-sky-300 transition-colors space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-[#E2EFFB] text-[#162E4A] flex items-center justify-center font-bold text-xs shrink-0">
                        <BookOpen className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-semibold text-slate-900">
                          {course.name}
                        </h4>
                        <p className="text-[13px] text-slate-400 font-mono">
                          {course.code} • {course.credits} Tín chỉ
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs self-end sm:self-center">
                      <div>
                        <span className="text-slate-400">Hiện tại: </span>
                        <span className="font-mono font-bold text-slate-800 text-xs sm:text-sm">
                          {course.currentGrade}
                        </span>
                      </div>
                      <div className="border-l pl-3 border-slate-200">
                        <span className="text-slate-400">Mục tiêu: </span>
                        <span className="font-mono font-bold text-sky-800 text-xs sm:text-sm">
                          {course.targetGrade}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Minimal slim progress bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[13px] text-slate-400">
                      <span>Tiến độ học phần</span>
                      <span className="font-mono">{course.completionRate}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#EEF4FA] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-600 rounded-full"
                        style={{ width: `${course.completionRate}%` }}
                      />
                    </div>
                  </div>

                  {/* Deadline notice */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-500 truncate max-w-[280px]">
                      Hạn kế tiếp: <strong className="text-slate-700 font-medium">{course.nextDeadline}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-600 font-mono">
                      <span className={`w-1.5 h-1.5 rounded-full ${course.dotColor}`} />
                      {course.timeframe}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Deadlines Radar (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="border-[#E2EDF7]">
            <CardHeader>
              <CardTitle>Deadline sắp tới</CardTitle>
              <CardDescription>
                Tự động xếp thứ tự ưu tiên theo thời gian thực
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {courses.map((c, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl border border-[#E2EDF7] bg-white hover:border-sky-300 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                      <span className={`w-2 h-2 rounded-full ${c.dotColor}`} />
                      {c.name}
                    </span>
                    <span className="text-[12px] font-mono text-slate-400">
                      {c.timeframe}
                    </span>
                  </div>
                  <p className="text-[13px] text-slate-500 font-mono">
                    {c.nextDeadline}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Minimalist AI study tip */}
          <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
              <span>Gợi ý học tập Mentorai</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-normal">
              Bạn có 3 giờ trống vào chiều mai. Nếu hoàn thành trước bài đọc lúc 14:00, bạn sẽ có trọn vẹn cuối tuần thư giãn mà không lo áp lực bài vở.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
