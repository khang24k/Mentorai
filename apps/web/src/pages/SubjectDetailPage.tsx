import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useSubjectStore } from '../stores/subjectStore';
import { useTaskStore } from '../stores/taskStore';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { CreateTaskInput, Task, Subject, GradeItem } from '../types';
import { gradeApi } from '../api/gradeApi';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';

interface GradeComponent {
  id?: string;
  name: string;
  weight: number; // percentage, e.g. 20 for 20%
  score: number | ''; // score out of 10
}

export const SubjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { subjects, fetchSubjects, updateSubject, deleteSubject } = useSubjectStore();
  const { tasks, fetchTasks, createTask, updateTask, updateTaskStatus, deleteTask, isLoading } = useTaskStore();

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isEditSubjectModalOpen, setIsEditSubjectModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskFilterStatus, setTaskFilterStatus] = useState<string>('All');

  // Find the current subject
  const subject: Subject | undefined = subjects.find((s) => s.id === id);

  // Subject Edit Form State
  const [subjectForm, setSubjectForm] = useState({
    name: '',
    description: '',
    creditHours: 3,
    targetGrade: 'A' as Subject['targetGrade'],
    colorCode: '#3B82F6',
  });

  // Task Form State
  const [taskForm, setTaskForm] = useState<CreateTaskInput>({
    title: '',
    description: '',
    subjectId: id || '',
    dueDate: dayjs().add(2, 'day').format('YYYY-MM-DDTHH:mm'),
    priority: 'Medium',
    status: 'Todo',
  });

  // GPA Calculator Component Grades State
  const defaultComponents: GradeComponent[] = [
    { id: '1', name: 'Điểm chuyên cần / Thái độ', weight: 10, score: 9 },
    { id: '2', name: 'Bài tập / Kiểm tra giữa kỳ', weight: 30, score: 8 },
    { id: '3', name: 'Thi cuối kỳ / Đồ án', weight: 60, score: '' },
  ];

  const [gradeComponents, setGradeComponents] = useState<GradeComponent[]>(defaultComponents);
  const [predictions, setPredictions] = useState<Record<string, number | string>>({});
  const [isSavingGrades, setIsSavingGrades] = useState(false);

  // Fetch grades from real database on mount
  useEffect(() => {
    if (!id) return;
    gradeApi.getSubjectGrades(id)
      .then((res) => {
        if (res.data && res.data.grades && res.data.grades.length > 0) {
          const comps: GradeComponent[] = res.data.grades.map((g) => ({
            id: String(g.id),
            name: g.component_name,
            weight: Number(g.weight),
            score: g.score !== null && g.score !== undefined && g.score !== '' ? Number(g.score) : '',
          }));
          setGradeComponents(comps);
          if (res.data.statistics?.predictions) {
            setPredictions(res.data.statistics.predictions);
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load grades from DB:', err);
      });
  }, [id]);

  useEffect(() => {
    fetchSubjects();
    fetchTasks();
  }, [fetchSubjects, fetchTasks]);

  useEffect(() => {
    if (subject) {
      setSubjectForm({
        name: subject.name,
        description: subject.description || '',
        creditHours: subject.creditHours,
        targetGrade: subject.targetGrade,
        colorCode: subject.colorCode,
      });
    }
  }, [subject]);

  // Save grade components to Cloud PostgreSQL Database
  const handleSaveGrades = async (newComponents: GradeComponent[]) => {
    if (!id) return;
    try {
      setIsSavingGrades(true);
      const payload: GradeItem[] = newComponents.map((c) => ({
        component_name: c.name,
        weight: c.weight,
        score: c.score === '' ? null : Number(c.score),
      }));
      const res = await gradeApi.updateSubjectGrades(id, payload);
      if (res.data?.statistics?.predictions) {
        setPredictions(res.data.statistics.predictions);
      }
      toast.success('Đã lưu bảng điểm và tính toán lại GPA thành công!');
    } catch (err: any) {
      console.error('Save grades error:', err);
      toast.error('Không thể lưu bảng điểm vào cơ sở dữ liệu');
    } finally {
      setIsSavingGrades(false);
    }
  };

  const handleComponentChange = (index: number, field: 'name' | 'weight' | 'score', value: any) => {
    const updated = [...gradeComponents];
    if (field === 'weight') {
      updated[index].weight = Number(value) || 0;
    } else if (field === 'score') {
      updated[index].score = value === '' ? '' : Math.min(10, Math.max(0, Number(value)));
    } else {
      updated[index].name = value;
    }
    setGradeComponents(updated);
  };

  const handleAddComponent = () => {
    const newComponent: GradeComponent = {
      id: Date.now().toString(),
      name: `Đầu điểm ${gradeComponents.length + 1}`,
      weight: 10,
      score: '',
    };
    setGradeComponents([...gradeComponents, newComponent]);
  };

  const handleRemoveComponent = (index: number) => {
    if (gradeComponents.length <= 1) {
      toast.error('Phải có ít nhất 1 đầu điểm');
      return;
    }
    const updated = gradeComponents.filter((_, i) => i !== index);
    setGradeComponents(updated);
  };

  // Calculate Weighted GPA
  const gpaCalculation = useMemo(() => {
    const totalWeight = gradeComponents.reduce((acc, c) => acc + c.weight, 0);
    let weightedScoreSum = 0;
    let weightWithScores = 0;

    gradeComponents.forEach((c) => {
      if (c.score !== '') {
        weightedScoreSum += Number(c.score) * (c.weight / 100);
        weightWithScores += c.weight;
      }
    });

    const currentScore10 = weightWithScores > 0 ? (weightedScoreSum / (weightWithScores / 100)) : 0;
    const finalProjectedScore10 = weightedScoreSum; // Assuming missing scores are 0

    // Grade conversion (Thang điểm 4 & Chữ)
    const scoreToLetter = (val: number): { letter: string; gpa4: number } => {
      if (val >= 8.5) return { letter: 'A', gpa4: 4.0 };
      if (val >= 8.0) return { letter: 'B+', gpa4: 3.5 };
      if (val >= 7.0) return { letter: 'B', gpa4: 3.0 };
      if (val >= 6.5) return { letter: 'C+', gpa4: 2.5 };
      if (val >= 5.5) return { letter: 'C', gpa4: 2.0 };
      if (val >= 5.0) return { letter: 'D+', gpa4: 1.5 };
      if (val >= 4.0) return { letter: 'D', gpa4: 1.0 };
      return { letter: 'F', gpa4: 0.0 };
    };

    const currentGrade = scoreToLetter(currentScore10);

    return {
      totalWeight,
      currentScore10: Number(currentScore10.toFixed(2)),
      finalProjectedScore10: Number(finalProjectedScore10.toFixed(2)),
      letter: currentGrade.letter,
      gpa4: currentGrade.gpa4,
      isWeightValid: totalWeight === 100,
    };
  }, [gradeComponents]);

  // Tasks for this subject
  const subjectTasks = useMemo(() => {
    return tasks.filter((t) => t.subjectId === id);
  }, [tasks, id]);

  const filteredTasks = useMemo(() => {
    if (taskFilterStatus === 'All') return subjectTasks;
    return subjectTasks.filter((t) => t.status === taskFilterStatus);
  }, [subjectTasks, taskFilterStatus]);

  const taskStats = useMemo(() => {
    const total = subjectTasks.length;
    const completed = subjectTasks.filter((t) => t.status === 'Completed').length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, percent };
  }, [subjectTasks]);

  // Handle task modal
  const handleOpenTaskModal = (task?: Task) => {
    if (task) {
      setTaskForm({
        title: task.title,
        description: task.description || '',
        subjectId: task.subjectId,
        dueDate: task.dueDate,
        priority: task.priority,
        status: task.status,
      });
      setEditingTask(task);
    } else {
      setTaskForm({
        title: '',
        description: '',
        subjectId: id || '',
        dueDate: dayjs().add(2, 'day').format('YYYY-MM-DDTHH:mm'),
        priority: 'Medium',
        status: 'Todo',
      });
      setEditingTask(null);
    }
    setIsTaskModalOpen(true);
  };

  const handleTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) {
      toast.error('Vui lòng nhập tên nhiệm vụ');
      return;
    }

    try {
      if (editingTask) {
        await updateTask(editingTask.id, taskForm);
        toast.success('Cập nhật nhiệm vụ thành công');
      } else {
        await createTask({ ...taskForm, subjectId: id || '' });
        toast.success('Thêm nhiệm vụ thành công');
      }
      setIsTaskModalOpen(false);
    } catch (error) {
      console.error('Task submit failed:', error);
    }
  };

  const handleToggleTaskStatus = async (task: Task) => {
    const newStatus = task.status === 'Completed' ? 'Todo' : 'Completed';
    try {
      await updateTaskStatus(task.id, newStatus);
    } catch (error) {
      console.error('Toggle status failed:', error);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (window.confirm('Bạn có chắc chắn muốn xóa nhiệm vụ này?')) {
      try {
        await deleteTask(taskId);
        toast.success('Đã xóa nhiệm vụ');
      } catch (error) {
        console.error('Delete task failed:', error);
      }
    }
  };

  // Handle subject update
  const handleSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await updateSubject(id, subjectForm);
      toast.success('Cập nhật thông tin môn học thành công');
      setIsEditSubjectModalOpen(false);
    } catch (error) {
      console.error('Update subject failed:', error);
    }
  };

  const handleDeleteSubject = async () => {
    if (!id) return;
    if (window.confirm(`Xác nhận xóa môn học "${subject?.name}"? Các nhiệm vụ liên quan có thể bị ảnh hưởng.`)) {
      try {
        await deleteSubject(id);
        toast.success('Đã xóa môn học');
        navigate('/subjects');
      } catch (error) {
        console.error('Delete subject failed:', error);
      }
    }
  };

  if (!subject) {
    return (
      <AppLayout>
        <div className="max-w-4xl mx-auto py-12 text-center">
          <p className="text-slate-500 mb-4">Không tìm thấy môn học hoặc đang tải dữ liệu...</p>
          <Link to="/subjects" className="text-blue-600 hover:underline text-sm font-medium">
            ← Quay lại danh sách môn học
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="max-w-6xl mx-auto">
        {/* Navigation Breadcrumb */}
        <div className="mb-6">
          <Link
            to="/subjects"
            className="inline-flex items-center text-sm font-medium text-slate-500 hover:text-blue-600 transition-colors"
          >
            <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Quay lại danh sách môn học
          </Link>
        </div>

        {/* Subject Header Banner */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-8">
          <div className="h-3 w-full" style={{ backgroundColor: subject.colorCode }}></div>
          <div className="p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-xl shadow-sm"
                  style={{ backgroundColor: subject.colorCode }}
                >
                  {subject.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-3">
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{subject.name}</h1>
                    <Badge variant="slate">{subject.creditHours} tín chỉ</Badge>
                    <Badge variant="blue">Mục tiêu: {subject.targetGrade}</Badge>
                  </div>
                  <p className="text-sm text-slate-500 mt-1 max-w-2xl">
                    {subject.description || 'Chưa có mô tả chi tiết cho môn học này.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => setIsEditSubjectModalOpen(true)}>
                  <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  Chỉnh sửa
                </Button>
                <Button variant="danger" onClick={handleDeleteSubject}>
                  <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Xóa
                </Button>
              </div>
            </div>

            {/* Quick Task Progress summary */}
            <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="bg-slate-50 rounded-xl p-4">
                <span className="text-slate-500 text-xs uppercase font-medium">Tổng nhiệm vụ</span>
                <p className="text-xl font-bold text-slate-900 mt-0.5">{taskStats.total}</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <span className="text-slate-500 text-xs uppercase font-medium">Đã hoàn thành</span>
                <p className="text-xl font-bold text-emerald-600 mt-0.5">
                  {taskStats.completed} ({taskStats.percent}%)
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <span className="text-slate-500 text-xs uppercase font-medium">Tiến độ công việc</span>
                <div className="w-full bg-slate-200 rounded-full h-2 mt-3">
                  <div
                    className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${taskStats.percent}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2-Column Grid: GPA Calculator & Tasks */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: GPA Calculator (5 columns) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="text-blue-600">🎯</span> Bảng điểm & Tính GPA
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Nhập trọng số (%) và điểm thành phần (thang 10)</p>
                </div>
                <button
                  type="button"
                  onClick={handleAddComponent}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
                >
                  + Thêm đầu điểm
                </button>
              </div>

              {/* Grade calculation summary card */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-100 rounded-xl p-4 mb-5">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-xs font-medium text-blue-700 uppercase">Điểm tổng kết hiện tại</span>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-3xl font-extrabold text-blue-950">
                        {gpaCalculation.currentScore10}
                      </span>
                      <span className="text-xs text-slate-500">/ 10</span>
                      <span className="text-lg font-bold text-indigo-600 ml-2">
                        ({gpaCalculation.letter} — {gpaCalculation.gpa4})
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500">Mục tiêu:</span>
                    <p className="text-lg font-bold text-slate-800">{subject.targetGrade}</p>
                  </div>
                </div>

                {!gpaCalculation.isWeightValid && (
                  <p className="text-xs text-amber-600 mt-2 font-medium">
                    ⚠️ Tổng trọng số hiện tại là {gpaCalculation.totalWeight}%. Vui lòng điều chỉnh để tròn 100%.
                  </p>
                )}

                {/* Target Goal Prediction Section */}
                {Object.keys(predictions).length > 0 && (
                  <div className="mt-3 pt-3 border-t border-blue-200/60">
                    <span className="text-[11px] font-bold text-indigo-900 uppercase tracking-wider block mb-1.5">
                      🔮 Dự báo điểm thi cần đạt ở các cột điểm còn lại:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {['A', 'B+', 'B', 'C'].map((g) => {
                        const needed = predictions[g];
                        if (needed === undefined) return null;
                        const isTarget = subject?.targetGrade === g;
                        return (
                          <div
                            key={g}
                            className={`p-2 rounded-lg text-xs border ${
                              isTarget
                                ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs font-semibold'
                                : 'bg-white/80 text-slate-700 border-blue-100'
                            }`}
                          >
                            <div className="flex justify-between items-center">
                              <span>Mục tiêu {g}:</span>
                              <span className="font-bold">
                                {typeof needed === 'number' ? `${needed} đ` : needed}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Components List */}
              <div className="space-y-3">
                {gradeComponents.map((comp, idx) => (
                  <div key={comp.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2">
                    <div className="flex justify-between items-center">
                      <input
                        type="text"
                        value={comp.name}
                        onChange={(e) => handleComponentChange(idx, 'name', e.target.value)}
                        className="text-xs font-medium text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none px-1 py-0.5"
                        placeholder="Tên đầu điểm"
                      />
                      <button
                        onClick={() => handleRemoveComponent(idx)}
                        className="text-slate-400 hover:text-red-500 text-xs transition-colors p-1"
                        title="Xóa đầu điểm này"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Trọng số (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={comp.weight}
                          onChange={(e) => handleComponentChange(idx, 'weight', e.target.value)}
                          className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Điểm (thang 10)</label>
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.1"
                          placeholder="Chưa có"
                          value={comp.score}
                          onChange={(e) => handleComponentChange(idx, 'score', e.target.value)}
                          className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none font-semibold text-slate-800"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 flex justify-end">
                <Button
                  size="sm"
                  disabled={isSavingGrades}
                  onClick={() => handleSaveGrades(gradeComponents)}
                >
                  {isSavingGrades ? 'Đang lưu...' : 'Lưu bảng điểm vào Cloud DB'}
                </Button>
              </div>
            </div>
          </div>

          {/* Right: Subject Tasks (7 columns) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span>📋</span> Nhiệm vụ của môn học
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Bài tập, đề cương và deadline cần hoàn thành</p>
                </div>
                <Button size="sm" onClick={() => handleOpenTaskModal()}>
                  <svg className="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Thêm nhiệm vụ
                </Button>
              </div>

              {/* Filter tabs */}
              <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
                {['All', 'Todo', 'In Progress', 'Completed'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setTaskFilterStatus(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      taskFilterStatus === st
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-slate-50 text-slate-600 border border-transparent hover:bg-slate-100'
                    }`}
                  >
                    {st === 'All' ? 'Tất cả' : st === 'Todo' ? 'Cần làm' : st === 'In Progress' ? 'Đang làm' : 'Đã xong'}
                  </button>
                ))}
              </div>

              {/* Tasks List */}
              {filteredTasks.length === 0 ? (
                <EmptyState
                  title="Chưa có nhiệm vụ nào cho môn này"
                  description="Thêm nhiệm vụ đầu tiên để theo dõi tiến độ học tập môn này."
                  action={<Button size="sm" onClick={() => handleOpenTaskModal()}>Thêm nhiệm vụ ngay</Button>}
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filteredTasks.map((t) => {
                    const isOverdue = t.status !== 'Completed' && dayjs().isAfter(dayjs(t.dueDate));
                    return (
                      <li key={t.id} className="py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors rounded-lg px-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            onClick={() => handleToggleTaskStatus(t)}
                            className={`w-5 h-5 rounded border flex items-center justify-center transition-colors flex-shrink-0 ${
                              t.status === 'Completed'
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'border-slate-300 hover:border-blue-500'
                            }`}
                          >
                            {t.status === 'Completed' && (
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </button>

                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium truncate ${
                                t.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {t.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                              <span className={isOverdue ? 'text-red-500 font-semibold' : ''}>
                                ⏰ {dayjs(t.dueDate).format('DD/MM/YYYY HH:mm')}
                                {isOverdue && ' (Quá hạn)'}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <Badge variant={t.priority === 'High' ? 'red' : t.priority === 'Medium' ? 'blue' : 'slate'}>
                            {t.priority === 'High' ? 'Cao' : t.priority === 'Medium' ? 'TB' : 'Thấp'}
                          </Badge>
                          <button
                            onClick={() => handleOpenTaskModal(t)}
                            className="text-slate-400 hover:text-blue-600 transition-colors p-1"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDeleteTask(t.id)}
                            className="text-slate-400 hover:text-red-500 transition-colors p-1"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Modal Task Create / Edit */}
        <Modal
          isOpen={isTaskModalOpen}
          onClose={() => setIsTaskModalOpen(false)}
          title={editingTask ? 'Cập nhật nhiệm vụ' : `Thêm nhiệm vụ mới cho ${subject.name}`}
        >
          <form onSubmit={handleTaskSubmit} className="space-y-4">
            <Input
              label="Tên nhiệm vụ *"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="Vd: Làm bài tập tuần 3"
              required
            />

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Mô tả chi tiết</label>
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white text-slate-900"
                rows={3}
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                placeholder="Ghi chú thêm về nhiệm vụ..."
              ></textarea>
            </div>

            <Input
              label="Hạn chót *"
              type="datetime-local"
              value={taskForm.dueDate}
              onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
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
                value={taskForm.priority}
                onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value as any })}
              />
              <Select
                label="Trạng thái"
                options={[
                  { value: 'Todo', label: 'Cần làm' },
                  { value: 'In Progress', label: 'Đang làm' },
                  { value: 'Completed', label: 'Đã xong' },
                ]}
                value={taskForm.status}
                onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value as any })}
              />
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 mt-6">
              <Button type="button" variant="outline" onClick={() => setIsTaskModalOpen(false)}>
                Hủy
              </Button>
              <Button type="submit" isLoading={isLoading}>
                {editingTask ? 'Lưu thay đổi' : 'Tạo nhiệm vụ'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal Edit Subject */}
        <Modal
          isOpen={isEditSubjectModalOpen}
          onClose={() => setIsEditSubjectModalOpen(false)}
          title="Chỉnh sửa thông tin môn học"
        >
          <form onSubmit={handleSubjectSubmit} className="space-y-4">
            <Input
              label="Tên môn học *"
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              required
            />

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Mô tả</label>
              <textarea
                className="w-full px-3 py-2 border border-slate-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-white text-slate-900"
                rows={3}
                value={subjectForm.description}
                onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })}
              ></textarea>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Số tín chỉ"
                type="number"
                min="1"
                max="10"
                value={subjectForm.creditHours}
                onChange={(e) => setSubjectForm({ ...subjectForm, creditHours: parseInt(e.target.value) || 0 })}
              />
              <Select
                label="Mục tiêu điểm"
                options={[
                  { value: 'A', label: 'A (Xuất sắc)' },
                  { value: 'B+', label: 'B+ (Giỏi)' },
                  { value: 'B', label: 'B (Khá)' },
                  { value: 'C+', label: 'C+ (Trung bình khá)' },
                  { value: 'C', label: 'C (Trung bình)' },
                  { value: 'D', label: 'D (Yếu)' },
                ]}
                value={subjectForm.targetGrade}
                onChange={(e) => setSubjectForm({ ...subjectForm, targetGrade: e.target.value as any })}
              />
            </div>

            <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100 mt-6">
              <Button type="button" variant="outline" onClick={() => setIsEditSubjectModalOpen(false)}>
                Hủy
              </Button>
              <Button type="submit">Lưu thay đổi</Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppLayout>
  );
};
