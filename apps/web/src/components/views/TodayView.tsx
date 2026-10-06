import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useTaskStore } from '../../stores/taskStore';
import { useSubjectStore } from '../../stores/subjectStore';
import { Check, Clock, Zap, Plus, CheckCircle2 } from 'lucide-react';
import { Button } from '../ui/Button';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';

dayjs.locale('vi');

export const TodayView: React.FC = () => {
  const { user } = useAuthStore();
  const { tasks, fetchTasks, updateTaskStatus, isLoading: isTasksLoading } = useTaskStore();
  const { subjects, fetchSubjects, isLoading: isSubjectsLoading } = useSubjectStore();

  useEffect(() => {
    fetchTasks();
    fetchSubjects();
  }, [fetchTasks, fetchSubjects]);

  // Lọc nhiệm vụ của ngày hôm nay hoặc các nhiệm vụ chưa hoàn thành
  const todayStr = dayjs().format('YYYY-MM-DD');
  const todayTasks = tasks.filter((t) => {
    const taskDate = dayjs(t.dueDate).format('YYYY-MM-DD');
    return taskDate === todayStr || t.status !== 'Completed';
  });

  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const totalTasksCount = tasks.length;
  const remainingTasks = todayTasks.filter((t) => t.status !== 'Completed').length;

  const handleToggleTask = async (taskId: string, currentStatus: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newStatus = currentStatus === 'Completed' ? 'Todo' : 'Completed';
    await updateTaskStatus(taskId, newStatus);
  };

  const displayName = user?.fullName || user?.username || 'bạn';

  return (
    <div className="max-w-6xl mx-auto space-y-7 pb-10">
      {/* Greeting Section - Ngày tháng và tên hiển thị động */}
      <div className="space-y-1.5 pt-1">
        <p className="text-[13px] font-mono font-medium uppercase tracking-wider text-slate-400 capitalize">
          {dayjs().format('dddd · D [tháng] M, YYYY')}
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl text-slate-900 tracking-tight font-normal">
          Chào buổi sáng, {displayName}.
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 font-normal">
          Bạn còn <strong className="font-semibold text-slate-800">{remainingTasks} đầu việc</strong> cần hoàn thành hôm nay. Tập trung từng mục tiêu một.
        </p>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Lịch nhiệm vụ thực tế từ DB (Approx 65%) */}
        <div className="lg:col-span-8 space-y-3">
          {/* Section Header */}
          <div className="flex items-center justify-between py-1">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight">
              Nhiệm vụ trong ngày
            </h2>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50/80 border border-emerald-200/60 text-emerald-800 text-[13px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>
                {completedCount} / {totalTasksCount} hoàn thành
              </span>
            </div>
          </div>

          {/* Schedule Task Rows */}
          <div className="space-y-2.5">
            {isTasksLoading ? (
              <div className="p-8 text-center text-slate-400 text-sm">Đang tải nhiệm vụ từ cơ sở dữ liệu...</div>
            ) : todayTasks.length === 0 ? (
              <div className="p-10 text-center space-y-3 bg-white rounded-xl border border-[#E2EDF7]">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-800">Không có nhiệm vụ nào cần làm hôm nay</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Tuyệt vời! Bạn không có việc nào còn tồn đọng hôm nay. Bạn có thể thêm bài tập mới hoặc thư giãn.
                </p>
                <Link to="/tasks" className="inline-block pt-1">
                  <Button size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />}>
                    Tạo nhiệm vụ mới
                  </Button>
                </Link>
              </div>
            ) : (
              todayTasks.map((task) => {
                const isCompleted = task.status === 'Completed';
                const dueTime = dayjs(task.dueDate).isValid() ? dayjs(task.dueDate).format('HH:mm') : '--:--';
                const relatedSubject = subjects.find((s) => s.id === task.subjectId);

                return (
                  <div key={task.id} className="flex items-center gap-3">
                    {/* Time Column on the Left */}
                    <span className="w-12 text-xs font-mono text-slate-400 tabular-nums shrink-0">
                      {dueTime}
                    </span>

                    {/* Card Container */}
                    <div
                      onClick={(e) => handleToggleTask(task.id, task.status, e)}
                      className={`flex-1 bg-white border border-[#E2EDF7] rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-[0_1px_3px_rgba(20,40,70,0.02)] hover:border-sky-300 transition-all cursor-pointer select-none ${
                        isCompleted ? 'opacity-70 bg-slate-50/50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Minimalist Checkbox */}
                        <button
                          type="button"
                          aria-label="Toggle task"
                          className={`w-4 h-4 rounded border transition-all flex items-center justify-center shrink-0 ${
                            isCompleted
                              ? 'bg-[#162E4A] border-[#162E4A] text-white'
                              : 'border-slate-300 hover:border-slate-400 bg-white'
                          }`}
                        >
                          {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>

                        {/* Subject Color Dot */}
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: relatedSubject?.colorCode || '#3b82f6' }}
                        />

                        {/* Task Title */}
                        <span
                          className={`text-sm sm:text-[15px] text-slate-800 truncate ${
                            isCompleted ? 'line-through text-slate-400' : 'font-medium'
                          }`}
                        >
                          {task.title}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {/* Priority Badge */}
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-mono ${
                            task.priority === 'High'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : task.priority === 'Medium'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-50 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {task.priority || 'Medium'}
                        </span>

                        {/* Subject Name Tag */}
                        <span className="text-xs text-slate-500 font-mono hidden md:inline-block w-36 text-right truncate">
                          {task.subjectName || relatedSubject?.name || 'Chung'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Thống kê & Môn học thực tế (Approx 35%) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Top Two Compact Stat Cards Side-by-Side */}
          <div className="grid grid-cols-2 gap-3">
            {/* Stat Card 1: Nhiệm vụ xong */}
            <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-slate-400">
                  Đã làm xong
                </span>
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                  {completedCount}<span className="text-sm font-normal text-slate-500 ml-0.5">/{totalTasksCount}</span>
                </div>
                <p className="text-[12px] text-slate-400 mt-0.5">nhiệm vụ</p>
              </div>
            </div>

            {/* Stat Card 2: Streak */}
            <div className="p-4 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-mono font-semibold uppercase tracking-wider text-slate-400">
                  Kỷ luật
                </span>
                <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-bold font-mono tracking-tight text-slate-900 tabular-nums">
                  100<span className="text-sm font-normal text-slate-500 ml-0.5">%</span>
                </div>
                <p className="text-[12px] text-emerald-600 font-medium mt-0.5">
                  Đúng hạn
                </p>
              </div>
            </div>
          </div>

          {/* Active Subjects Card - Lấy từ DB thật */}
          <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#E2EDF7] shadow-[0_1px_3px_rgba(20,40,70,0.02)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                Môn học đang theo ({subjects.length})
              </h3>
              <Link to="/subjects" className="text-xs text-sky-700 hover:underline font-medium">
                Xem tất cả
              </Link>
            </div>

            <div className="space-y-3.5">
              {isSubjectsLoading ? (
                <div className="text-xs text-slate-400 py-3 text-center">Đang tải môn học...</div>
              ) : subjects.length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-400">
                  Chưa có môn học nào.{' '}
                  <Link to="/subjects" className="text-sky-600 underline">
                    Thêm ngay
                  </Link>
                </div>
              ) : (
                subjects.slice(0, 5).map((subject) => {
                  const subjectTasks = tasks.filter((t) => t.subjectId === subject.id);
                  const completedSubjectTasks = subjectTasks.filter((t) => t.status === 'Completed').length;
                  const percent = subjectTasks.length > 0 ? Math.round((completedSubjectTasks / subjectTasks.length) * 100) : 0;

                  return (
                    <div key={subject.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <div className="flex items-center gap-2 truncate max-w-[200px]">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: subject.colorCode || '#3b82f6' }}
                          />
                          <span className="text-slate-800 font-medium truncate">
                            {subject.name}
                          </span>
                        </div>
                        <span className="font-mono text-[13px] text-slate-400">{percent}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#EEF4FA] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${percent}%`,
                            backgroundColor: subject.colorCode || '#0284c7',
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
