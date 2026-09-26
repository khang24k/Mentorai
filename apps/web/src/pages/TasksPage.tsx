import React, { useState, useEffect, useMemo } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { useTaskStore } from '../stores/taskStore';
import { useSubjectStore } from '../stores/subjectStore';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { CreateTaskInput, Task } from '../types';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';

interface SubtaskItem {
  id: string;
  text: string;
  done: boolean;
}

export const TasksPage: React.FC = () => {
  const {
    tasks,
    isLoading,
    fetchTasks,
    createTask,
    updateTask,
    updateTaskStatus,
    deleteTask,
    bulkCompleteTasks,
    bulkDeleteTasks,
  } = useTaskStore();
  const { subjects, fetchSubjects } = useSubjectStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // View Mode: List vs Kanban
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');

  // Bulk Selection
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  // Filtering & Sorting States
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'due_asc' | 'due_desc' | 'priority'>('due_asc');

  // Subtasks in Form
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtaskInput, setNewSubtaskInput] = useState<string>('');

  const [formData, setFormData] = useState<CreateTaskInput>({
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

  const resetForm = (defaultStatus: 'Todo' | 'In Progress' | 'Completed' = 'Todo') => {
    setFormData({
      title: '',
      description: '',
      subjectId: subjects.length > 0 ? subjects[0].id : '',
      dueDate: dayjs().add(1, 'day').format('YYYY-MM-DDTHH:mm'),
      priority: 'Medium',
      status: defaultStatus,
    });
    setSubtasks([]);
    setNewSubtaskInput('');
    setEditingId(null);
  };

  const handleOpenModal = (task?: Task, defaultStatus?: 'Todo' | 'In Progress' | 'Completed') => {
    if (task) {
      // Parse subtasks from description if format: \n--- Checklist ---\n- [x] text
      const desc = task.description || '';
      const parts = desc.split('\n--- Checklist ---\n');
      const mainDesc = parts[0];
      const checkPart = parts[1] || '';

      const parsedSubtasks: SubtaskItem[] = [];
      if (checkPart) {
        checkPart.split('\n').forEach((line, idx) => {
          const match = line.match(/^-\s*\[(x| )\]\s*(.*)$/i);
          if (match) {
            parsedSubtasks.push({
              id: `${task.id}_${idx}`,
              done: match[1].toLowerCase() === 'x',
              text: match[2],
            });
          }
        });
      }

      setFormData({
        title: task.title,
        description: mainDesc,
        subjectId: task.subjectId,
        dueDate: task.dueDate,
        priority: task.priority,
        status: task.status,
      });
      setSubtasks(parsedSubtasks);
      setEditingId(task.id);
    } else {
      resetForm(defaultStatus || 'Todo');
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  // Subtask management in form
  const handleAddSubtask = () => {
    if (!newSubtaskInput.trim()) return;
    setSubtasks([
      ...subtasks,
      { id: Date.now().toString(), text: newSubtaskInput.trim(), done: false },
    ]);
    setNewSubtaskInput('');
  };

  const handleToggleSubtask = (id: string) => {
    setSubtasks(subtasks.map((s) => (s.id === id ? { ...s, done: !s.done } : s)));
  };

  const handleRemoveSubtask = (id: string) => {
    setSubtasks(subtasks.filter((s) => s.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Vui lòng nhập tên nhiệm vụ');
      return;
    }
    if (!formData.subjectId) {
      toast.error('Vui lòng chọn môn học');
      return;
    }

    // Pack subtasks into description
    let finalDescription = formData.description ? formData.description.trim() : '';
    if (subtasks.length > 0) {
      const checklistStr = subtasks.map((s) => `- [${s.done ? 'x' : ' '}] ${s.text}`).join('\n');
      finalDescription = finalDescription
        ? `${finalDescription}\n\n--- Checklist ---\n${checklistStr}`
        : `--- Checklist ---\n${checklistStr}`;
    }

    const payload = {
      ...formData,
      description: finalDescription,
    };

    try {
      if (editingId) {
        await updateTask(editingId, payload);
        toast.success('Cập nhật nhiệm vụ thành công');
      } else {
        await createTask(payload);
        toast.success('Thêm nhiệm vụ thành công');
      }
      handleCloseModal();
    } catch (error) {
      console.error('Operation failed:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa nhiệm vụ này?')) {
      try {
        await deleteTask(id);
        toast.success('Đã xóa nhiệm vụ');
        setSelectedTaskIds((prev) => prev.filter((item) => item !== id));
      } catch (error) {
        console.error('Operation failed:', error);
      }
    }
  };

  const toggleTaskStatus = async (task: Task) => {
    const newStatus = task.status === 'Completed' ? 'Todo' : 'Completed';
    try {
      await updateTaskStatus(task.id, newStatus);
    } catch (error) {
      console.error('Toggle status failed:', error);
    }
  };

  const handleMoveStatus = async (taskId: string, targetStatus: string) => {
    try {
      await updateTaskStatus(taskId, targetStatus);
      toast.success(`Đã chuyển sang ${targetStatus === 'In Progress' ? 'Đang làm' : targetStatus === 'Completed' ? 'Đã xong' : 'Cần làm'}`);
    } catch (error) {
      console.error('Move status failed:', error);
    }
  };

  // Bulk Operations
  const handleToggleSelect = (id: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedTaskIds.length === filteredTasks.length) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(filteredTasks.map((t) => t.id));
    }
  };

  const handleBulkComplete = async () => {
    if (selectedTaskIds.length === 0) return;
    try {
      await bulkCompleteTasks(selectedTaskIds);
      toast.success(`Đã hoàn thành ${selectedTaskIds.length} nhiệm vụ`);
      setSelectedTaskIds([]);
    } catch (err) {
      console.error('Bulk complete failed:', err);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedTaskIds.length === 0) return;
    if (window.confirm(`Bạn có chắc chắn muốn xóa ${selectedTaskIds.length} nhiệm vụ đã chọn?`)) {
      try {
        await bulkDeleteTasks(selectedTaskIds);
        toast.success(`Đã xóa ${selectedTaskIds.length} nhiệm vụ`);
        setSelectedTaskIds([]);
      } catch (err) {
        console.error('Bulk delete failed:', err);
      }
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'High': return <Badge variant="red">Cao</Badge>;
      case 'Medium': return <Badge variant="blue">Trung bình</Badge>;
      case 'Low': return <Badge variant="slate">Thấp</Badge>;
      default: return <Badge variant="slate">{priority}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Completed': return <Badge variant="emerald">Đã xong</Badge>;
      case 'In Progress': return <Badge variant="blue">Đang làm</Badge>;
      case 'Todo': return <Badge variant="slate">Cần làm</Badge>;
      default: return <Badge variant="slate">{status}</Badge>;
    }
  };

  const isOverdue = (dateString: string, status: string) => {
    if (status === 'Completed') return false;
    return dayjs().isAfter(dayjs(dateString));
  };

  const overdueCount = useMemo(() => {
    return tasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const list = tasks.filter((task) => {
      // Status filter
      if (filterStatus === 'Overdue') {
        if (!isOverdue(task.dueDate, task.status)) return false;
      } else if (filterStatus !== 'All') {
        if (task.status !== filterStatus) return false;
      }

      // Subject filter
      if (selectedSubjectId !== 'all' && task.subjectId !== selectedSubjectId) {
        return false;
      }

      // Search filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesTitle = task.title.toLowerCase().includes(term);
        const matchesDesc = task.description?.toLowerCase().includes(term);
        if (!matchesTitle && !matchesDesc) return false;
      }

      return true;
    });

    // Sort
    return list.sort((a, b) => {
      if (sortBy === 'due_asc') {
        return dayjs(a.dueDate).diff(dayjs(b.dueDate));
      } else if (sortBy === 'due_desc') {
        return dayjs(b.dueDate).diff(dayjs(a.dueDate));
      } else if (sortBy === 'priority') {
        const prioMap: Record<string, number> = { High: 3, Medium: 2, Low: 1 };
        return (prioMap[b.priority] || 0) - (prioMap[a.priority] || 0);
      }
      return 0;
    });
  }, [tasks, filterStatus, selectedSubjectId, searchTerm, sortBy]);

  // Tasks grouped for Kanban
  const kanbanColumns = useMemo(() => {
    const baseList = tasks.filter((task) => {
      if (selectedSubjectId !== 'all' && task.subjectId !== selectedSubjectId) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesTitle = task.title.toLowerCase().includes(term);
        const matchesDesc = task.description?.toLowerCase().includes(term);
        if (!matchesTitle && !matchesDesc) return false;
      }
      return true;
    });

    return {
      todo: baseList.filter((t) => t.status === 'Todo'),
      inProgress: baseList.filter((t) => t.status === 'In Progress'),
      completed: baseList.filter((t) => t.status === 'Completed'),
    };
  }, [tasks, selectedSubjectId, searchTerm]);

  const subjectOptions = subjects.map((s) => ({ value: s.id, label: s.name }));

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Nhiệm vụ & Deadline</h1>
            <p className="text-sm text-slate-500 mt-1">Quản lý bài tập, đề cương và công việc cần làm</p>
          </div>

          <div className="flex items-center gap-3">
            {/* View Mode Switcher */}
            <div className="bg-slate-100 p-1 rounded-xl flex items-center border border-slate-200 text-xs font-semibold">
              <button
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                  viewMode === 'list'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                Danh sách
              </button>
              <button
                onClick={() => setViewMode('kanban')}
                className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                  viewMode === 'kanban'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
                </svg>
                Bảng Kanban
              </button>
            </div>

            <Button onClick={() => handleOpenModal()} className="flex items-center whitespace-nowrap">
              <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Thêm nhiệm vụ
            </Button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-6 space-y-4">
          {/* Status Tabs (for List mode) */}
          {viewMode === 'list' && (
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'All', label: 'Tất cả' },
                { key: 'Todo', label: 'Cần làm' },
                { key: 'In Progress', label: 'Đang làm' },
                { key: 'Completed', label: 'Đã xong' },
                {
                  key: 'Overdue',
                  label: `Quá hạn${overdueCount > 0 ? ` (${overdueCount})` : ''}`,
                  highlight: overdueCount > 0,
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFilterStatus(tab.key)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    filterStatus === tab.key
                      ? tab.key === 'Overdue'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                      : tab.highlight
                      ? 'bg-red-50/50 text-red-600 border border-transparent hover:bg-red-50'
                      : 'bg-slate-50 text-slate-600 border border-transparent hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Search, Subject Filter & Sort */}
          <div className={`grid grid-cols-1 sm:grid-cols-12 gap-3 ${viewMode === 'list' ? 'pt-3 border-t border-slate-100' : ''}`}>
            <div className="sm:col-span-6 relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Tìm nhiệm vụ theo tên hoặc ghi chú..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
              >
                <option value="all">Tất cả môn học</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
              >
                <option value="due_asc">Hạn chót (Gần nhất)</option>
                <option value="due_desc">Hạn chót (Xa nhất)</option>
                <option value="priority">Độ ưu tiên cao trước</option>
              </select>
            </div>
          </div>
        </div>

        {/* Bulk Actions Floating Bar */}
        {selectedTaskIds.length > 0 && (
          <div className="bg-slate-900 text-white px-5 py-3 rounded-xl shadow-lg mb-6 flex flex-col sm:flex-row justify-between items-center gap-3 animate-fade-in">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold">
                Đã chọn <strong className="text-blue-400">{selectedTaskIds.length}</strong> nhiệm vụ
              </span>
              <button
                onClick={() => setSelectedTaskIds([])}
                className="text-xs text-slate-400 hover:text-white underline ml-2"
              >
                Bỏ chọn
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={handleBulkComplete}>
                ✓ Đánh dấu hoàn thành
              </Button>
              <Button size="sm" variant="danger" onClick={handleBulkDelete}>
                🗑️ Xóa đã chọn
              </Button>
            </div>
          </div>
        )}

        {/* VIEW 1: LIST VIEW */}
        {viewMode === 'list' && (
          <>
            {tasks.length === 0 ? (
              <EmptyState
                title="Chưa có nhiệm vụ nào"
                description="Tạo nhiệm vụ đầu tiên để bắt đầu theo dõi tiến độ học tập của bạn."
                action={<Button onClick={() => handleOpenModal()}>Tạo nhiệm vụ</Button>}
              />
            ) : filteredTasks.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
                <p className="text-slate-500">Không tìm thấy nhiệm vụ nào phù hợp với bộ lọc.</p>
              </div>
            ) : (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {/* Select all header */}
                <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.length === filteredTasks.length && filteredTasks.length > 0}
                      onChange={handleSelectAll}
                      className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 border-slate-300"
                    />
                    <span>Chọn tất cả ({filteredTasks.length} nhiệm vụ)</span>
                  </label>
                </div>

                <ul className="divide-y divide-slate-100">
                  {filteredTasks.map((task) => {
                    const overdue = isOverdue(task.dueDate, task.status);
                    const isSelected = selectedTaskIds.includes(task.id);

                    return (
                      <li
                        key={task.id}
                        className={`p-4 hover:bg-slate-50 transition-colors ${
                          task.status === 'Completed' ? 'opacity-75' : ''
                        } ${isSelected ? 'bg-blue-50/40' : ''}`}
                      >
                        <div className="flex items-center gap-4">
                          {/* Bulk checkbox */}
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(task.id)}
                            className="rounded text-blue-600 focus:ring-blue-500 h-4 w-4 border-slate-300 flex-shrink-0"
                          />

                          {/* Quick Complete Status Button */}
                          <div className="flex-shrink-0 pt-0.5">
                            <button
                              onClick={() => toggleTaskStatus(task)}
                              className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                                task.status === 'Completed'
                                  ? 'bg-emerald-500 border-emerald-500 text-white'
                                  : 'border-slate-300 hover:border-blue-500'
                              }`}
                              title={task.status === 'Completed' ? 'Đánh dấu chưa xong' : 'Đánh dấu đã xong'}
                            >
                              {task.status === 'Completed' && (
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </button>
                          </div>

                          {/* Task Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-4">
                              <p
                                className={`text-sm font-medium truncate ${
                                  task.status === 'Completed' ? 'text-slate-500 line-through' : 'text-slate-900'
                                }`}
                              >
                                {task.title}
                              </p>
                              <div className="flex flex-shrink-0 gap-2 items-center">
                                {getStatusBadge(task.status)}
                                <div className="hidden sm:block">{getPriorityBadge(task.priority)}</div>
                                <div className="flex space-x-1 ml-2">
                                  <button
                                    onClick={() => handleOpenModal(task)}
                                    className="text-slate-400 hover:text-blue-600 p-1"
                                    title="Sửa"
                                  >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                    </svg>
                                  </button>
                                  <button
                                    onClick={() => handleDelete(task.id)}
                                    className="text-slate-400 hover:text-red-500 p-1"
                                    title="Xóa"
                                  >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                              <span className="flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded text-slate-600 font-medium">
                                {task.subjectName}
                              </span>
                              <span className={`flex items-center gap-1 ${overdue ? 'text-red-600 font-medium' : ''}`}>
                                ⏰ {dayjs(task.dueDate).format('DD/MM/YYYY HH:mm')}
                                {overdue && ' (Quá hạn)'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}

        {/* VIEW 2: KANBAN BOARD VIEW */}
        {viewMode === 'kanban' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
            {/* Column 1: Cần làm (Todo) */}
            <div className="bg-slate-100/70 rounded-2xl p-4 border border-slate-200">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span>
                  <h3 className="font-bold text-slate-800 text-sm">Cần làm</h3>
                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-semibold text-slate-600 border border-slate-200">
                    {kanbanColumns.todo.length}
                  </span>
                </div>
                <button
                  onClick={() => handleOpenModal(undefined, 'Todo')}
                  className="text-slate-500 hover:text-blue-600 p-1"
                  title="Thêm nhiệm vụ cần làm"
                >
                  +
                </button>
              </div>

              <div className="space-y-3">
                {kanbanColumns.todo.map((task) => {
                  const overdue = isOverdue(task.dueDate, task.status);
                  return (
                    <div
                      key={task.id}
                      className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow space-y-2"
                    >
                      <div className="flex justify-between items-start">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {task.subjectName || 'Chung'}
                        </span>
                        {getPriorityBadge(task.priority)}
                      </div>

                      <h4 className="text-sm font-semibold text-slate-900 line-clamp-2">{task.title}</h4>

                      <div className="flex justify-between items-center text-xs text-slate-500 pt-2 border-t border-slate-100">
                        <span className={overdue ? 'text-red-500 font-semibold' : ''}>
                          ⏰ {dayjs(task.dueDate).format('DD/MM')}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleMoveStatus(task.id, 'In Progress')}
                            className="text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1 rounded hover:bg-blue-50"
                          >
                            Bắt đầu →
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {kanbanColumns.todo.length === 0 && (
                  <p className="text-center py-6 text-xs text-slate-400">Không có nhiệm vụ cần làm</p>
                )}
              </div>
            </div>

            {/* Column 2: Đang làm (In Progress) */}
            <div className="bg-blue-50/50 rounded-2xl p-4 border border-blue-200/60">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                  <h3 className="font-bold text-slate-800 text-sm">Đang làm</h3>
                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-semibold text-blue-700 border border-blue-200">
                    {kanbanColumns.inProgress.length}
                  </span>
                </div>
                <button
                  onClick={() => handleOpenModal(undefined, 'In Progress')}
                  className="text-slate-500 hover:text-blue-600 p-1"
                  title="Thêm nhiệm vụ đang làm"
                >
                  +
                </button>
              </div>

              <div className="space-y-3">
                {kanbanColumns.inProgress.map((task) => {
                  const overdue = isOverdue(task.dueDate, task.status);
                  return (
                    <div
                      key={task.id}
                      className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow space-y-2"
                    >
                      <div className="flex justify-between items-start">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100">
                          {task.subjectName || 'Chung'}
                        </span>
                        {getPriorityBadge(task.priority)}
                      </div>

                      <h4 className="text-sm font-semibold text-slate-900 line-clamp-2">{task.title}</h4>

                      <div className="flex justify-between items-center text-xs text-slate-500 pt-2 border-t border-slate-100">
                        <span className={overdue ? 'text-red-500 font-semibold' : ''}>
                          ⏰ {dayjs(task.dueDate).format('DD/MM')}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleMoveStatus(task.id, 'Todo')}
                            className="text-xs text-slate-500 hover:text-slate-700 px-1.5 py-1 rounded hover:bg-slate-100"
                            title="Chuyển về Cần làm"
                          >
                            ←
                          </button>
                          <button
                            onClick={() => handleMoveStatus(task.id, 'Completed')}
                            className="text-xs text-emerald-600 hover:text-emerald-800 font-semibold px-2 py-1 rounded hover:bg-emerald-50"
                          >
                            ✓ Xong
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {kanbanColumns.inProgress.length === 0 && (
                  <p className="text-center py-6 text-xs text-slate-400">Không có nhiệm vụ đang làm</p>
                )}
              </div>
            </div>

            {/* Column 3: Đã xong (Completed) */}
            <div className="bg-emerald-50/50 rounded-2xl p-4 border border-emerald-200/60">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  <h3 className="font-bold text-slate-800 text-sm">Đã xong</h3>
                  <span className="bg-white px-2 py-0.5 rounded-full text-xs font-semibold text-emerald-700 border border-emerald-200">
                    {kanbanColumns.completed.length}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {kanbanColumns.completed.map((task) => (
                  <div
                    key={task.id}
                    className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 opacity-80 hover:opacity-100 transition-opacity space-y-2"
                  >
                    <div className="flex justify-between items-start">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {task.subjectName || 'Chung'}
                      </span>
                      <span className="text-[11px] text-emerald-600 font-semibold">✓ Đã hoàn thành</span>
                    </div>

                    <h4 className="text-sm font-medium text-slate-600 line-through line-clamp-2">
                      {task.title}
                    </h4>

                    <div className="flex justify-between items-center text-xs text-slate-400 pt-2 border-t border-slate-100">
                      <span>{dayjs(task.dueDate).format('DD/MM')}</span>
                      <button
                        onClick={() => handleMoveStatus(task.id, 'In Progress')}
                        className="text-xs text-slate-500 hover:text-blue-600 px-2 py-1 rounded hover:bg-slate-100"
                        title="Mở lại làm tiếp"
                      >
                        ↩ Mở lại
                      </button>
                    </div>
                  </div>
                ))}

                {kanbanColumns.completed.length === 0 && (
                  <p className="text-center py-6 text-xs text-slate-400">Chưa có nhiệm vụ hoàn thành</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal: Task Create / Edit with Subtasks / Checklist */}
        <Modal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          title={editingId ? 'Cập nhật nhiệm vụ' : 'Thêm nhiệm vụ mới'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Tên nhiệm vụ *"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Vd: Làm bài tập tuần 1"
              required
            />

            <Select
              label="Môn học *"
              options={[{ value: '', label: '-- Chọn môn học --' }, ...subjectOptions]}
              value={formData.subjectId}
              onChange={(e) => setFormData({ ...formData, subjectId: e.target.value })}
              required
            />

            <div className="mb-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Mô tả chi tiết</label>
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white text-slate-900"
                rows={2}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Ghi chú thêm về nhiệm vụ..."
              ></textarea>
            </div>

            {/* Checklist / Subtasks Section */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                ✅ Việc con cần làm (Subtasks Checklist)
              </label>

              {subtasks.length > 0 && (
                <ul className="space-y-1.5 max-h-32 overflow-y-auto">
                  {subtasks.map((st) => (
                    <li key={st.id} className="flex items-center justify-between gap-2 text-xs bg-white p-1.5 rounded border border-slate-200">
                      <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={st.done}
                          onChange={() => handleToggleSubtask(st.id)}
                          className="rounded text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 border-slate-300"
                        />
                        <span className={`truncate ${st.done ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                          {st.text}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRemoveSubtask(st.id)}
                        className="text-slate-400 hover:text-red-500 p-0.5"
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Thêm bước nhỏ... (Vd: Tìm tài liệu)"
                  value={newSubtaskInput}
                  onChange={(e) => setNewSubtaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSubtask();
                    }
                  }}
                  className="flex-1 text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  className="px-2.5 py-1 text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg transition-colors"
                >
                  + Thêm
                </button>
              </div>
            </div>

            <Input
              label="Hạn chót *"
              type="datetime-local"
              value={formData.dueDate}
              onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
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
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
              />
              <Select
                label="Trạng thái"
                options={[
                  { value: 'Todo', label: 'Cần làm' },
                  { value: 'In Progress', label: 'Đang làm' },
                  { value: 'Completed', label: 'Đã xong' },
                ]}
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
              />
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 mt-6">
              <Button type="button" variant="outline" onClick={handleCloseModal}>
                Hủy
              </Button>
              <Button type="submit" isLoading={isLoading}>
                {editingId ? 'Lưu thay đổi' : 'Tạo nhiệm vụ'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppLayout>
  );
};
