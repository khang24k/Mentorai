import React, { useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { Check, Clock, Zap } from 'lucide-react';

interface ScheduleTask {
  id: string;
  time: string;
  title: string;
  dotColor: string;
  weight: number;
  category: string;
  completed: boolean;
}

export const TodayView: React.FC = () => {
  const { user } = useAuthStore();
  const [tasks, setTasks] = useState<ScheduleTask[]>([
    {
      id: 'task-1',
      time: '07:00',
      title: 'Tempo run — 6 miles (Rèn luyện thể lực sáng)',
      dotColor: 'bg-emerald-500',
      weight: 4,
      category: 'Run a half marathon',
      completed: false,
    },
    {
      id: 'task-2',
      time: '10:00',
      title: 'Design the work page (Thiết kế Kiến trúc Web & API)',
      dotColor: 'bg-sky-500',
      weight: 4,
      category: 'Portfolio site',
      completed: false,
    },
    {
      id: 'task-3',
      time: '17:30',
      title: 'Speaking session w/ tutor (Luyện phản xạ Ngoại ngữ)',
      dotColor: 'bg-amber-500',
      weight: 5,
      category: 'Portuguese',
      completed: false,
    },
    {
      id: 'task-4',
      time: '20:00',
      title: 'Route cables & label (Cài đặt môi trường Lab Hệ điều hành)',
      dotColor: 'bg-purple-500',
      weight: 1,
      category: 'Home office',
      completed: true,
    },
  ]);

  const toggleTask = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const completedCount = tasks.filter((t) => t.completed).length;
  const totalTasks = tasks.length;
  const remainingFocusBlocks = tasks.filter((t) => !t.completed).length;

  const firstName = user?.fullName
    ? user.fullName.split(' ').slice(-1)[0]
    : 'Mara';

  return (
    <div className="max-w-6xl mx-auto space-y-7 pb-10">
      {/* Greeting Section */}
      <div className="space-y-1.5 pt-1">
        <p className="text-[13px] font-mono font-medium uppercase tracking-wider text-slate-400">
          Thursday · March 6
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl text-slate-900 tracking-tight font-normal">
          Good morning, {firstName}.
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 font-normal">
          You have <strong className="font-semibold text-slate-800">{remainingFocusBlocks} of {totalTasks} focus blocks</strong> left today. One goal at a time.
        </p>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Today's Schedule (Approx 65%) */}
        <div className="lg:col-span-8 space-y-3">
          {/* Section Header */}
          <div className="flex items-center justify-between py-1">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight">
              Today's schedule
            </h2>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50/80 border border-emerald-200/60 text-emerald-800 text-[13px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>
                {completedCount} / {totalTasks} done
              </span>
            </div>
          </div>

          {/* Schedule Task Rows */}
          <div className="space-y-2.5">
            {tasks.map((task) => (
              <div key={task.id} className="flex items-center gap-3">
                {/* Time Column on the Left */}
                <span className="w-12 text-xs font-mono text-slate-400 tabular-nums shrink-0">
                  {task.time}
                </span>

                {/* Card Container */}
                <div
                  onClick={() => toggleTask(task.id)}
                  className={`flex-1 bg-white border border-[#E2EDF7] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-[0_1px_3px_rgba(20,40,70,0.02)] hover:border-sky-300 transition-all cursor-pointer select-none ${
                    task.completed ? 'opacity-70 bg-slate-50/40' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Minimalist Checkbox */}
                    <button
                      type="button"
                      aria-label="Toggle task"
                      className={`w-4 h-4 rounded border transition-all flex items-center justify-center shrink-0 ${
                        task.completed
                          ? 'bg-[#162E4A] border-[#162E4A] text-white'
                          : 'border-slate-300 hover:border-slate-400 bg-white'
                      }`}
                    >
                      {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>

                    {/* Category Dot */}
                    <span className={`w-2 h-2 rounded-full shrink-0 ${task.dotColor}`} />

                    {/* Task Title */}
                    <span
                      className={`text-sm sm:text-[15px] text-slate-800 truncate ${
                        task.completed
                          ? 'line-through text-slate-400'
                          : 'font-medium'
                      }`}
                    >
                      {task.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {/* Weight / Pomodoro Pill */}
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-50 border border-slate-200/60 text-[12px] font-mono text-slate-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      {task.weight}
                    </span>

                    {/* Category / Goal Title */}
                    <span className="text-xs text-slate-400 font-mono hidden md:inline-block w-36 text-right truncate">
                      {task.category}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Stats, Up Next & Active Goals (Approx 35%) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Top Two Compact Stat Cards Side-by-Side */}
          <div className="grid grid-cols-2 gap-3">
            {/* Stat Card 1: Focus Today */}
            <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-slate-400">
                  Focus today
                </span>
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                  4.5<span className="text-sm font-normal text-slate-500 ml-0.5">h</span>
                </div>
                <p className="text-[12px] text-slate-400 mt-0.5">across 4 blocks</p>
              </div>
            </div>

            {/* Stat Card 2: Streak */}
            <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-slate-400">
                  Streak
                </span>
                <Zap className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                  12<span className="text-sm font-normal text-slate-500 ml-0.5">d</span>
                </div>
                <p className="text-[12px] text-emerald-600 font-medium mt-0.5">
                  ↑ best yet
                </p>
              </div>
            </div>
          </div>

          {/* Up Next Card */}
          <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] space-y-3">
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 uppercase tracking-wider">
                Up next
              </h3>
              <p className="text-[13px] font-mono text-slate-400 mt-0.5">
                10:00 — Portfolio site
              </p>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-normal">
              Design the work page. Blocked out for two hours of deep work.
            </p>

            <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[13px]">
              <span className="px-2 py-0.5 rounded bg-slate-100/70 border border-slate-200/60 text-slate-600 font-medium text-[12px]">
                Craft
              </span>
              <span className="text-slate-400 font-mono text-[12px] flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                weight 4
              </span>
            </div>
          </div>

          {/* Active Subjects Card with Slim Minimal Progress Bars */}
          <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] space-y-4">
            <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              Active subjects
            </h3>

            <div className="space-y-3.5">
              {/* Subject 1 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span className="text-slate-700 font-medium">
                      Kỹ thuật phần mềm & Web
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-slate-400">62%</span>
                </div>
                <div className="h-1.5 w-full bg-[#EEF4FA] rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: '62%' }} />
                </div>
              </div>

              {/* Subject 2 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    <span className="text-slate-700 font-medium">
                      Cơ sở dữ liệu nâng cao
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-slate-400">40%</span>
                </div>
                <div className="h-1.5 w-full bg-[#EEF4FA] rounded-full overflow-hidden">
                  <div className="h-full bg-sky-500 rounded-full" style={{ width: '40%' }} />
                </div>
              </div>

              {/* Subject 3 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    <span className="text-slate-700 font-medium">
                      Hệ thống phân tán & Cloud
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-slate-400">28%</span>
                </div>
                <div className="h-1.5 w-full bg-[#EEF4FA] rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: '28%' }} />
                </div>
              </div>

              {/* Subject 4 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                    <span className="text-slate-700 font-medium">
                      Đồ án chuyên ngành
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-slate-400">85%</span>
                </div>
                <div className="h-1.5 w-full bg-[#EEF4FA] rounded-full overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full" style={{ width: '85%' }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
