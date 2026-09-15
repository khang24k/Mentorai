import React, { useState, useEffect, useMemo } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { useTaskStore } from '../stores/taskStore';
import { useSubjectStore } from '../stores/subjectStore';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { Task, CreateTaskInput } from '../types';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';

export const CalendarPage: React.FC = () => {
  const { tasks, fetchTasks, createTask, updateTaskStatus } = useTaskStore();
  const { subjects, fetchSubjects } = useSubjectStore();

  const [currentDate, setCurrentDate] = useState(dayjs());
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [selectedDateTasks, setSelectedDateTasks] = useState<{ date: string; tasks: Task[] } | null>(null);

  // Quick Add Task Modal for a selected date
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddDate, setQuickAddDate] = useState<string>('');
  const [quickTaskForm, setQuickTaskForm] = useState<CreateTaskInput>({
    title: '',
    description: '',
    subjectId: '',
    dueDate: '',
    priority: 'Medium',
    status: 'Todo',
  });

  useEffect(() => {
    fetchTasks();
    fetchSubjects();
  }, [fetchTasks, fetchSubjects]);

  // Filter tasks by subject
  const filteredTasks = useMemo(() => {
    if (selectedSubjectId === 'all') return tasks;
    return tasks.filter((t) => t.subjectId === selectedSubjectId);
  }, [tasks, selectedSubjectId]);

  // Group tasks by date string 'YYYY-MM-DD'
  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    filteredTasks.forEach((task) => {
      const dateKey = dayjs(task.dueDate).format('YYYY-MM-DD');
      if (!map[dateKey]) map[dateKey] = [];
      map[dateKey].push(task);
    });
    return map;
  }, [filteredTasks]);

  // Month navigation
  const prevMonth = () => setCurrentDate((prev) => prev.subtract(1, 'month'));
  const nextMonth = () => setCurrentDate((prev) => prev.add(1, 'month'));
  const goToToday = () => setCurrentDate(dayjs());

  // Build calendar matrix (42 cells: 6 weeks x 7 days)
  const calendarDays = useMemo(() => {
    const startOfMonth = currentDate.startOf('month');
    const endOfMonth = currentDate.endOf('month');
    
    // Day of week: 0 = Sun, 1 = Mon... We want Mon as first day (0 = Mon, 6 = Sun)
    const firstDayOfWeek = (startOfMonth.day() + 6) % 7; 
    
    const days = [];
    
    // Days from previous month
    const prevMonthDaysCount = startOfMonth.subtract(1, 'month').daysInMonth();
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const d = startOfMonth.subtract(1, 'month').date(prevMonthDaysCount - i);
      days.push({
        date: d,
        isCurrentMonth: false,
        key: d.format('YYYY-MM-DD'),
      });
    }

    // Days in current month
    const currentMonthDaysCount = endOfMonth.date();
    for (let i = 1; i <= currentMonthDaysCount; i++) {
      const d = startOfMonth.date(i);
      days.push({
        date: d,
        isCurrentMonth: true,
        key: d.format('YYYY-MM-DD'),
      });
    }

    // Fill remaining cells to complete 6 weeks (42 days)
    const remainingDays = 42 - days.length;
    for (let i = 1; i <= remainingDays; i++) {
      const d = endOfMonth.add(i, 'day');
      days.push({
        date: d,
        isCurrentMonth: false,
        key: d.format('YYYY-MM-DD'),
      });
    }

    return days;
  }, [currentDate]);

  const handleOpenDayTasks = (dateKey: string) => {
    const dayTasks = tasksByDate[dateKey] || [];
    setSelectedDateTasks({ date: dateKey, tasks: dayTasks });
  };

  const handleOpenQuickAdd = (dateKey: string) => {
    setQuickAddDate(dateKey);
    setQuickTaskForm({
      title: '',
      description: '',
      subjectId: subjects.length > 0 ? subjects[0].id : '',
      dueDate: `${dateKey}T23:59`,
      priority: 'Medium',
      status: 'Todo',
    });
    setIsQuickAddOpen(true);
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskForm.title.trim()) {
      toast.error('Vui lòng nhập tên nhiệm vụ');
      return;
    }
    if (!quickTaskForm.subjectId) {
      toast.error('Vui lòng chọn môn học');
      return;
    }

    try {
      await createTask(quickTaskForm);
      toast.success('Thêm nhiệm vụ thành công');
      setIsQuickAddOpen(false);
      // Refresh current selected day if viewing
      if (selectedDateTasks && selectedDateTasks.date === quickAddDate) {
        handleOpenDayTasks(quickAddDate);
      }
    } catch (error) {
      console.error('Quick add task failed:', error);
    }
  };

  const handleToggleStatus = async (task: Task) => {
    const newStatus = task.status === 'Completed' ? 'Todo' : 'Completed';
    try {
      await updateTaskStatus(task.id, newStatus);
      toast.success('Đã cập nhật trạng thái');
      // update modal if open
      if (selectedDateTasks) {
        setSelectedDateTasks((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)),
          };
        });
      }
    } catch (error) {
      console.error('Toggle status failed:', error);
    }
  };

  const weekHeaders = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <span>📅</span> Lịch học & Hạn chót
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Theo dõi trực quan thời khóa biểu và deadline trong tháng
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Filter by Subject */}
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
            >
              <option value="all">Tất cả môn học</option>
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>

            <Button
              onClick={() => handleOpenQuickAdd(dayjs().format('YYYY-MM-DD'))}
              className="flex items-center"
            >
              <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Thêm nhiệm vụ
            </Button>
          </div>
        </div>

        {/* Calendar Navigation Bar */}
        <div className="bg-white rounded-t-2xl shadow-sm border border-slate-200 p-4 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-extrabold text-slate-900 capitalize">
              Tháng {currentDate.format('M, YYYY')}
            </h2>
            <button
              onClick={goToToday}
              className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
            >
              Hôm nay
            </button>
          </div>

          <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200">
            <button
              onClick={prevMonth}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
              title="Tháng trước"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              onClick={nextMonth}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
              title="Tháng sau"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        {/* Days of Week Header */}
        <div className="grid grid-cols-7 bg-slate-50 border-x border-slate-200 text-center text-xs font-semibold text-slate-600 py-2.5">
          {weekHeaders.map((header, idx) => (
            <div key={idx} className={idx >= 5 ? 'text-blue-600' : ''}>
              {header}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 bg-slate-200 gap-px border border-slate-200 rounded-b-2xl overflow-hidden shadow-sm">
          {calendarDays.map((cell) => {
            const dayTasks = tasksByDate[cell.key] || [];
            const isToday = cell.date.isSame(dayjs(), 'day');

            return (
              <div
                key={cell.key}
                onClick={() => handleOpenDayTasks(cell.key)}
                className={`min-h-[110px] p-2 flex flex-col justify-between transition-colors cursor-pointer ${
                  cell.isCurrentMonth
                    ? isToday
                      ? 'bg-blue-50/40 hover:bg-blue-50/80'
                      : 'bg-white hover:bg-slate-50/80'
                    : 'bg-slate-50/60 text-slate-400 hover:bg-slate-100/50'
                }`}
              >
                {/* Date number header */}
                <div className="flex justify-between items-start">
                  <span
                    className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                      isToday
                        ? 'bg-blue-600 text-white shadow-sm'
                        : cell.isCurrentMonth
                        ? 'text-slate-800'
                        : 'text-slate-400'
                    }`}
                  >
                    {cell.date.date()}
                  </span>

                  {dayTasks.length > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 font-bold rounded-full bg-slate-100 text-slate-600">
                      {dayTasks.length}
                    </span>
                  )}
                </div>

                {/* Tasks preview pills */}
                <div className="space-y-1 my-1 overflow-hidden max-h-[64px]">
                  {dayTasks.slice(0, 2).map((t) => {
                    const isDone = t.status === 'Completed';
                    const isOverdue = !isDone && dayjs().isAfter(dayjs(t.dueDate));

                    return (
                      <div
                        key={t.id}
                        className={`text-[11px] px-1.5 py-0.5 rounded truncate flex items-center gap-1 font-medium border ${
                          isDone
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-100 line-through opacity-70'
                            : isOverdue
                            ? 'bg-red-50 text-red-700 border-red-200 font-semibold'
                            : 'bg-blue-50 text-blue-800 border-blue-100'
                        }`}
                        title={`${t.title} (${t.subjectName || 'Chung'})`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                            isDone ? 'bg-emerald-500' : isOverdue ? 'bg-red-500' : 'bg-blue-500'
                          }`}
                        ></span>
                        <span className="truncate">{t.title}</span>
                      </div>
                    );
                  })}

                  {dayTasks.length > 2 && (
                    <p className="text-[10px] text-slate-500 font-medium pl-1">
                      +{dayTasks.length - 2} nhiệm vụ khác...
                    </p>
                  )}
                </div>

                {/* Quick Add Button on Hover */}
                <div className="text-right opacity-0 hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenQuickAdd(cell.key);
                    }}
                    className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold"
                  >
                    + Thêm
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal: View Tasks for Selected Day */}
        <Modal
          isOpen={selectedDateTasks !== null}
          onClose={() => setSelectedDateTasks(null)}
          title={
            selectedDateTasks
              ? `Nhiệm vụ ngày ${dayjs(selectedDateTasks.date).format('DD/MM/YYYY')}`
              : 'Chi tiết ngày'
          }
        >
          <div className="space-y-4">
            {selectedDateTasks && selectedDateTasks.tasks.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-slate-500 text-sm mb-4">Không có hạn chót nào trong ngày này.</p>
                <Button
                  size="sm"
                  onClick={() => {
                    const date = selectedDateTasks.date;
                    setSelectedDateTasks(null);
                    handleOpenQuickAdd(date);
                  }}
                >
                  + Thêm nhiệm vụ vào ngày này
                </Button>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                  {selectedDateTasks?.tasks.map((task) => {
                    const isDone = task.status === 'Completed';
                    const isOverdue = !isDone && dayjs().isAfter(dayjs(task.dueDate));

                    return (
                      <li key={task.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            onClick={() => handleToggleStatus(task)}
                            className={`w-5 h-5 rounded border flex items-center justify-center transition-colors flex-shrink-0 ${
                              isDone
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-slate-300 hover:border-blue-500'
                            }`}
                          >
                            {isDone && (
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </button>

                          <div className="min-w-0">
                            <p className={`text-sm font-medium truncate ${isDone ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                              {task.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                              <span>Môn: {task.subjectName || 'Chung'}</span>
                              <span>•</span>
                              <span className={isOverdue ? 'text-red-500 font-semibold' : ''}>
                                Hạn: {dayjs(task.dueDate).format('HH:mm')}
                                {isOverdue && ' (Quá hạn)'}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <Badge variant={task.priority === 'High' ? 'red' : task.priority === 'Medium' ? 'blue' : 'slate'}>
                            {task.priority === 'High' ? 'Cao' : task.priority === 'Medium' ? 'TB' : 'Thấp'}
                          </Badge>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="pt-4 border-t border-slate-100 flex justify-between items-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const date = selectedDateTasks?.date || '';
                      setSelectedDateTasks(null);
                      handleOpenQuickAdd(date);
                    }}
                  >
                    + Thêm nhiệm vụ khác
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setSelectedDateTasks(null)}>
                    Đóng
                  </Button>
                </div>
              </>
            )}
          </div>
        </Modal>

        {/* Modal: Quick Add Task */}
        <Modal
          isOpen={isQuickAddOpen}
          onClose={() => setIsQuickAddOpen(false)}
          title={`Thêm nhiệm vụ cho ngày ${dayjs(quickAddDate).format('DD/MM/YYYY')}`}
        >
          <form onSubmit={handleQuickAddSubmit} className="space-y-4">
            <Input
              label="Tên nhiệm vụ *"
              value={quickTaskForm.title}
              onChange={(e) => setQuickTaskForm({ ...quickTaskForm, title: e.target.value })}
              placeholder="Vd: Nộp bài tập tuần 4"
              required
            />

            <Select
              label="Môn học *"
              options={[
                { value: '', label: '-- Chọn môn học --' },
                ...subjects.map((s) => ({ value: s.id, label: s.name })),
              ]}
              value={quickTaskForm.subjectId}
              onChange={(e) => setQuickTaskForm({ ...quickTaskForm, subjectId: e.target.value })}
              required
            />

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Mô tả</label>
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm bg-white text-slate-900"
                rows={2}
                value={quickTaskForm.description}
                onChange={(e) => setQuickTaskForm({ ...quickTaskForm, description: e.target.value })}
                placeholder="Ghi chú thêm..."
              ></textarea>
            </div>

            <Input
              label="Hạn chót *"
              type="datetime-local"
              value={quickTaskForm.dueDate}
              onChange={(e) => setQuickTaskForm({ ...quickTaskForm, dueDate: e.target.value })}
              required
            />

            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Độ ưu tiên"
                options={[
                  { value: 'Low', label: 'Thấp' },
                  { value: 'Medium', label: 'Trung bình' },
                  { value: 'High', label: 'Cao' },
                ]}
                value={quickTaskForm.priority}
                onChange={(e) => setQuickTaskForm({ ...quickTaskForm, priority: e.target.value as any })}
              />
              <Select
                label="Trạng thái"
                options={[
                  { value: 'Todo', label: 'Cần làm' },
                  { value: 'In Progress', label: 'Đang làm' },
                  { value: 'Completed', label: 'Đã xong' },
                ]}
                value={quickTaskForm.status}
                onChange={(e) => setQuickTaskForm({ ...quickTaskForm, status: e.target.value as any })}
              />
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 mt-6">
              <Button type="button" variant="outline" onClick={() => setIsQuickAddOpen(false)}>
                Hủy
              </Button>
              <Button type="submit">Tạo nhiệm vụ</Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppLayout>
  );
};
