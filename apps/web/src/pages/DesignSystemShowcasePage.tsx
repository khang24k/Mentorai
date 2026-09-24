import React, { useState } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { UrgencyBadge } from '../components/ui/UrgencyBadge';
import { Badge } from '../components/ui/Badge';
import { StatCard } from '../components/ui/StatCard';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ViewSwitcher } from '../components/ui/ViewSwitcher';
import { TaskItemCard } from '../components/ui/TaskItemCard';
import { TimeSlotCard } from '../components/ui/TimeSlotCard';
import { EmptyState } from '../components/ui/EmptyState';
import { Logo, LogoIcon } from '../components/ui/Logo';
import {
  URGENCY_CONFIGS,
  COURSE_COLORS,
  SYSTEM_META,
  UrgencyLevel,
  ViewMode,
} from '../design-system/tokens';
import {
  Sparkles,
  BookOpen,
  Clock,
  Award,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { TodayView } from '../components/views/TodayView';
import { DashboardView } from '../components/views/DashboardView';
import { TimetableView } from '../components/views/TimetableView';

export const DesignSystemShowcasePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ViewMode>('today');
  const [sampleUrgency, setSampleUrgency] = useState<UrgencyLevel>('urgent');

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto space-y-10 pb-16">
        {/* Hero Section */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 text-white p-6 sm:p-10 shadow-sm border border-indigo-700/50">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 bg-indigo-500/20 backdrop-blur-md px-3 py-1 rounded-full text-xs font-semibold text-indigo-200 border border-indigo-400/30">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Hệ Thống Thiết Kế Chuẩn (Design System Specification)</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                {SYSTEM_META.appName} Design System
              </h1>
              <p className="text-base sm:text-lg text-indigo-100 font-medium italic">
                "{SYSTEM_META.tagline}"
              </p>
              <p className="text-xs sm:text-sm text-indigo-200/90 leading-relaxed max-w-2xl">
                Nền tảng thiết kế tối giản, tinh gọn, mang lại cảm giác bình tĩnh và giảm áp lực bài vở cho sinh viên.
                Phân cấp thị giác rõ ràng bằng màu sắc theo mức độ cấp thiết của deadline; kiên quyết loại bỏ bảng biểu cứng nhắc của phần mềm doanh nghiệp và các hiệu ứng neon AI sáo rỗng.
              </p>
            </div>
            <div className="shrink-0 flex items-center justify-center p-4 bg-white/10 backdrop-blur-md rounded-2xl border border-white/15 shadow-inner">
              <LogoIcon className="w-20 h-20 sm:w-24 sm:h-24 shadow-md" />
            </div>
          </div>
        </div>

        {/* Section 1: Design Principles */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <h2 className="text-xl font-bold text-slate-900">1. Nguyên Lý Thiết Kế Cốt Lõi</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardContent className="p-5 space-y-2">
                <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold">
                  🧘
                </div>
                <h3 className="text-sm font-semibold text-slate-900">Bình Tĩnh & Giảm Áp Lực</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Giao diện thanh sạch, sử dụng bảng màu Slate và Deep Indigo làm nền tảng. Loại bỏ các báo động đỏ nhấp nháy liên tục gây stress cho sinh viên.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 space-y-2">
                <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center font-bold">
                  🎯
                </div>
                <h3 className="text-sm font-semibold text-slate-900">Phân Cấp Cấp Thiết Chuẩn Xác</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Màu sắc được chuẩn hóa theo 5 cấp độ thời gian (&gt;5 ngày, 3-5 ngày, 1-2 ngày, &lt;24h, trễ hạn) giúp quét nhanh việc cần ưu tiên trong nháy mắt.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 space-y-2">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  💎
                </div>
                <h3 className="text-sm font-semibold text-slate-900">Không Cồng Kềnh, Không Đại Trà</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Nói không với các bảng tính Excel/Notion rối rắm hay các vệt màu tím neon lấp lánh vô nghĩa. Tập trung tối đa vào luồng học tập và tự do cá nhân.
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Section 2: Visual Urgency Hierarchy Spectrum */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-indigo-600" />
              <h2 className="text-xl font-bold text-slate-900">2. Hệ Thống Cảnh Báo Deadline Chủ Động (Urgency Spectrum)</h2>
            </div>
            <span className="text-xs text-slate-500">5 cấp độ phân cấp thị giác</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {(Object.keys(URGENCY_CONFIGS) as UrgencyLevel[]).map((level) => {
              const cfg = URGENCY_CONFIGS[level];
              return (
                <div
                  key={level}
                  onClick={() => setSampleUrgency(level)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${
                    sampleUrgency === level
                      ? 'ring-2 ring-indigo-500 shadow-sm bg-white'
                      : 'bg-white hover:border-slate-300'
                  } ${cfg.borderClasses} border-l-4`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <UrgencyBadge level={level} size="sm" />
                    <span className="font-mono text-[10px] text-slate-400 font-semibold">
                      {cfg.timeframe}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 mt-2">{cfg.label}</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">{cfg.sublabel}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 3: Course Subject Color System */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-600" />
            <h2 className="text-xl font-bold text-slate-900">3. Bảng Màu Môn Học Nhã Nhặn (Course Hues)</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {COURSE_COLORS.map((c) => (
              <div
                key={c.id}
                className={`p-3.5 rounded-xl border ${c.border} ${c.bg} flex items-center justify-between`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`w-3 h-3 rounded-full ${c.bar}`} />
                  <span className={`text-xs font-semibold ${c.text}`}>{c.name}</span>
                </div>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${c.badge}`}>
                  Tag {c.id}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Section 4: Typography & Numeric Scales */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">4. Typography & Tabular Numerics</h2>
          <Card>
            <CardContent className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider font-mono">
                    Font Chính: Plus Jakarta Sans
                  </span>
                  <p className="text-2xl font-bold text-slate-900">
                    Chủ động việc học, bứt phá không áp lực.
                  </p>
                  <p className="text-sm text-slate-600">
                    Bộ phông mang lại sự hiện đại, sắc nét, dễ quét thông tin nhanh giữa các chế độ xem mà không gây mỏi mắt cho sinh viên.
                  </p>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold text-teal-600 uppercase tracking-wider font-mono">
                    Font Số Liệu: JetBrains Mono
                  </span>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-slate-800">
                    <span className="text-2xl font-bold bg-slate-100 px-3 py-1 rounded-lg">GPA: 3.82</span>
                    <span className="text-2xl font-bold bg-slate-100 px-3 py-1 rounded-lg">07:30 - 10:00</span>
                    <span className="text-2xl font-bold bg-slate-100 px-3 py-1 rounded-lg">23:59</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Căn chỉnh chuẩn theo chiều ngang (tabular-nums), thích hợp tuyệt đối cho đồng hồ đếm ngược, điểm số và thời khóa biểu.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Section 5: Component Gallery */}
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">5. Thư Viện Thành Phần Cốt Lõi (UI Components)</h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Buttons */}
            <Card>
              <CardHeader>
                <CardTitle>Nút Bấm (Button Variants)</CardTitle>
                <CardDescription>Các trạng thái tương tác từ ưu tiên cao đến thứ yếu</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="primary">Primary Button</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="outline">Outline</Button>
                  <Button variant="subtle">Subtle</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="danger">Danger</Button>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <Button size="sm">Small</Button>
                  <Button size="md">Medium</Button>
                  <Button size="lg">Large</Button>
                  <Button isLoading size="sm">Đang lưu...</Button>
                </div>
              </CardContent>
            </Card>

            {/* Stat Cards */}
            <Card>
              <CardHeader>
                <CardTitle>Thẻ Chỉ Số Học Tập (StatCard)</CardTitle>
                <CardDescription>Trình bày GPA và giờ học sắc nét</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <StatCard
                    label="Điểm tích lũy"
                    value="3.85"
                    subValue="/ 4.0"
                    variant="brand"
                    icon={<Award className="w-4 h-4" />}
                    trend={{ text: '+0.15', positive: true }}
                  />
                  <StatCard
                    label="Giờ học sâu"
                    value="14.2h"
                    subValue="/ 20h"
                    variant="success"
                    icon={<Clock className="w-4 h-4" />}
                    trend={{ text: '71%', positive: true }}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Badges & Tags */}
          <Card>
            <CardHeader>
              <CardTitle>Huy Hiệu & Nhãn Trạng Thái (Badges & Tags)</CardTitle>
              <CardDescription>Nhãn phân loại môn học, mức độ và trạng thái học phần</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Badge variant="default">Mặc định</Badge>
              <Badge variant="course">Môn học</Badge>
              <Badge variant="success">Hoàn thành</Badge>
              <Badge variant="warning">Đang xử lý</Badge>
              <Badge variant="danger">Trễ hạn</Badge>
              <Badge variant="info">Thông tin</Badge>
              <Badge variant="neutral">Trung tính</Badge>
            </CardContent>
          </Card>

          {/* Logo & Brand Identity */}
          <Card>
            <CardHeader>
              <CardTitle>Biểu Tượng & Nhận Diện Thương Hiệu (Brand Identity & Logo)</CardTitle>
              <CardDescription>Logo vector Mentorai tích hợp biểu tượng nón tốt nghiệp, đồng hồ tập trung và các tầng học liệu</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-wrap items-center gap-6 p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="space-y-1 text-center">
                  <LogoIcon className="w-8 h-8 mx-auto" />
                  <span className="text-[10px] text-slate-400 font-mono">sm (32px)</span>
                </div>
                <div className="space-y-1 text-center">
                  <LogoIcon className="w-10 h-10 mx-auto" />
                  <span className="text-[10px] text-slate-400 font-mono">md (40px)</span>
                </div>
                <div className="space-y-1 text-center">
                  <LogoIcon className="w-14 h-14 mx-auto" />
                  <span className="text-[10px] text-slate-400 font-mono">lg (56px)</span>
                </div>
                <div className="space-y-1 text-center">
                  <LogoIcon className="w-18 h-18 mx-auto" />
                  <span className="text-[10px] text-slate-400 font-mono">xl (72px)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200/80 bg-white">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-3">Biến thể Header / Sidebar (md)</span>
                  <Logo size="md" showTagline />
                </div>
                <div className="p-4 rounded-xl border border-slate-200/80 bg-white">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-3">Biến thể Trang Chủ / Landing (lg)</span>
                  <Logo size="lg" showTagline />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Progress Bars */}
          <Card>
            <CardHeader>
              <CardTitle>Thước Đo Tiến Độ & Thành Phần Điểm (ProgressBar)</CardTitle>
              <CardDescription>Hiển thị tỷ lệ hoàn thành cùng mốc mục tiêu</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ProgressBar value={85} targetValue={90} label="Đồ án Chuyên ngành (Mục tiêu 90%)" variant="brand" />
              <ProgressBar value={62} targetValue={80} label="Cơ sở Dữ liệu Nâng cao (Mục tiêu 80%)" variant="teal" />
              <ProgressBar value={95} label="Chuyên cần & Bài tập trên lớp" variant="success" />
            </CardContent>
          </Card>

          {/* Cards & Empty States */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Thẻ Bài Tập Mẫu (TaskItemCard)</h4>
              <TaskItemCard
                id="showcase-task"
                title="Báo cáo đồ án: Thiết kế Kiến trúc Microservices và RabbitMQ"
                courseName="Kỹ thuật Phần mềm"
                dueDateFormatted="23:59 Hôm nay"
                urgency="critical"
                estimatedMinutes={90}
                smartFocusBlockSuggested
                subtaskCount={{ completed: 3, total: 4 }}
              />
              <TimeSlotCard
                id="showcase-slot"
                type="smart_study"
                title="Khung tự học thông minh: Hoàn thiện báo cáo đồ án"
                courseName="Được AI xếp tự động vào khoảng trống chiều"
                startTime="15:00"
                endTime="16:30"
                smartNotes="Không bị trùng với bất kỳ lịch học nào trên lớp."
              />
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Trạng Thái Thư Giãn (EmptyState)</h4>
              <EmptyState
                title="Tất cả bài tập hôm nay đã hoàn thành!"
                description="Bạn đã hoàn thành mọi mục tiêu học tập đặt ra. Hãy dành buổi tối để nghỉ ngơi hoặc đi dạo nhé."
              />
            </div>
          </div>
        </section>

        {/* Section 6: Interactive Trinity Views Showcase */}
        <section className="space-y-4 pt-4 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                6. Trực Quan Hóa Bộ Ba Chế Độ Xem (The Core Trinity Views)
              </h2>
              <p className="text-xs text-slate-500">
                Chuyển đổi tức thì giữa Today, Dashboard và Timetable để đánh giá trải nghiệm thực tế
              </p>
            </div>

            <ViewSwitcher
              currentView={activeTab}
              onViewChange={(v) => setActiveTab(v)}
              todayCount={2}
              urgentCount={2}
            />
          </div>

          {/* Render Active View Container */}
          <div className="p-4 sm:p-6 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
            {activeTab === 'today' && <TodayView />}
            {activeTab === 'dashboard' && <DashboardView />}
            {activeTab === 'timetable' && <TimetableView />}
          </div>
        </section>
      </div>
    </AppLayout>
  );
};
