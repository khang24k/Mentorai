import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightLeft,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { academicApi } from '../../api/academicApi';
import type {
  AcademicSemester,
  AcademicSemesterCourseSummary,
  CurriculumData,
  CurriculumGroupType,
} from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';
import { CoursePickerModal } from './CoursePickerModal';

interface SemesterFormState {
  name: string;
  academicYear: string;
  termOrder: string;
  status: AcademicSemester['status'];
  startDate: string;
  endDate: string;
  targetGpa4: string;
  notes: string;
}

const STATUS_BADGE: Record<AcademicSemester['status'], { label: string; className: string }> = {
  PLANNED: { label: 'Dự kiến', className: 'bg-indigo-50 text-indigo-700' },
  ONGOING: { label: 'Đang học', className: 'bg-sky-100 text-sky-900' },
  COMPLETED: { label: 'Hoàn thành', className: 'bg-emerald-50 text-emerald-700' },
};

const COURSE_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PLANNED: { label: 'Dự kiến', className: 'bg-slate-100 text-slate-700' },
  IN_PROGRESS: { label: 'Đang học', className: 'bg-sky-50 text-sky-800' },
  PASSED: { label: 'Đạt', className: 'bg-emerald-50 text-emerald-700' },
  FAILED: { label: 'Chưa đạt', className: 'bg-rose-50 text-rose-700' },
  WITHDRAWN: { label: 'Đã rút', className: 'bg-slate-100 text-slate-500' },
};

type SemesterCourseBucketKey = CurriculumGroupType | 'OTHER';

const COURSE_GROUP_META: Record<
  SemesterCourseBucketKey,
  { badgeLabel: string; title: string; badgeClassName: string }
> = {
  COMPULSORY: {
    badgeLabel: 'Bắt buộc',
    title: 'Học phần bắt buộc',
    badgeClassName: 'bg-sky-50 text-sky-800',
  },
  ELECTIVE: {
    badgeLabel: 'Tự chọn',
    title: 'Học phần tự chọn',
    badgeClassName: 'bg-violet-50 text-violet-800',
  },
  OTHER: {
    badgeLabel: 'Ngoài niên giám',
    title: 'Học phần ngoài niên giám',
    badgeClassName: 'bg-slate-100 text-slate-700',
  },
};

interface SemesterPlannerWorkspaceProps {
  semesters: AcademicSemester[];
  curriculum: CurriculumData | null;
  onChanged: () => Promise<void>;
}

export const SemesterPlannerWorkspace: React.FC<SemesterPlannerWorkspaceProps> = ({
  semesters,
  curriculum,
  onChanged,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState<SemesterFormState>(() => ({
    name: `Học kỳ ${semesters.length + 1}`,
    academicYear: '',
    termOrder: String(semesters.length + 1),
    status: 'PLANNED',
    startDate: '',
    endDate: '',
    targetGpa4: '',
    notes: '',
  }));
  const [creating, setCreating] = useState(false);

  const [editingSemesterId, setEditingSemesterId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<SemesterFormState | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [pickerSemester, setPickerSemester] = useState<AcademicSemester | null>(null);
  const [confirmDeleteSemester, setConfirmDeleteSemester] = useState<AcademicSemester | null>(null);
  const [deletingSemester, setDeletingSemester] = useState(false);
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  const [expandedSemesterIds, setExpandedSemesterIds] = useState<Set<string>>(() => new Set());

  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => a.termOrder - b.termOrder),
    [semesters]
  );

  const toggleSemester = (semesterId: string) => {
    setExpandedSemesterIds((prev) => {
      const next = new Set(prev);
      if (next.has(semesterId)) next.delete(semesterId);
      else next.add(semesterId);
      return next;
    });
  };

  const allExpanded =
    sortedSemesters.length > 0 && sortedSemesters.every((s) => expandedSemesterIds.has(s.id));

  const toggleAllSemesters = () => {
    if (allExpanded) {
      setExpandedSemesterIds(new Set());
    } else {
      setExpandedSemesterIds(new Set(sortedSemesters.map((s) => s.id)));
    }
  };

  const curriculumGroupLookup = useMemo(() => {
    const byId = new Map<string, CurriculumGroupType>();
    const byCode = new Map<string, CurriculumGroupType>();
    if (!curriculum) return { byId, byCode };

    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        for (const course of grp.courses) {
          byId.set(course.id, grp.groupType);
          const normalizedCode = course.subjectCode?.trim().toLowerCase();
          if (normalizedCode) {
            byCode.set(normalizedCode, grp.groupType);
          }
        }
      }
    }
    return { byId, byCode };
  }, [curriculum]);

  const resolveCourseGroupType = (
    course: AcademicSemesterCourseSummary
  ): SemesterCourseBucketKey => {
    if (course.curriculumCourseId) {
      const byIdType = curriculumGroupLookup.byId.get(course.curriculumCourseId);
      if (byIdType) return byIdType;
    }
    const normalizedCode = course.subjectCode?.trim().toLowerCase();
    if (normalizedCode) {
      const byCodeType = curriculumGroupLookup.byCode.get(normalizedCode);
      if (byCodeType) return byCodeType;
    }
    return 'OTHER';
  };

  const nextOrder = useMemo(
    () => sortedSemesters.reduce((max, s) => Math.max(max, s.termOrder), 0) + 1,
    [sortedSemesters]
  );

  const stats = useMemo(() => {
    let totalCourses = 0;
    let totalCredits = 0;
    for (const sem of sortedSemesters) {
      totalCourses += sem.summary?.totalCourses ?? sem.courses?.length ?? 0;
      totalCredits += sem.summary?.displayCredits ?? 0;
    }
    return { totalSemesters: sortedSemesters.length, totalCourses, totalCredits };
  }, [sortedSemesters]);

  const openCreateForm = () => {
    setCreateForm({
      name: `Học kỳ ${nextOrder}`,
      academicYear: '',
      termOrder: String(nextOrder),
      status: 'PLANNED',
      startDate: '',
      endDate: '',
      targetGpa4: '',
      notes: '',
    });
    setShowCreateForm(true);
  };

  const handleCreateSemester = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!createForm.name.trim()) return;
    setCreating(true);
    try {
      await academicApi.createSemester({
        name: createForm.name.trim(),
        academicYear: createForm.academicYear.trim() || null,
        termOrder: Math.max(1, Number(createForm.termOrder || nextOrder)),
        status: createForm.status,
        startDate: createForm.startDate || null,
        endDate: createForm.endDate || null,
        targetGpa4: createForm.targetGpa4 === '' ? null : Number(createForm.targetGpa4),
        notes: createForm.notes.trim() || null,
      });
      toast.success('Đã tạo học kỳ mới.');
      setShowCreateForm(false);
      await onChanged();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không tạo được học kỳ.'));
    } finally {
      setCreating(false);
    }
  };

  const startEditSemester = (semester: AcademicSemester) => {
    setEditingSemesterId(semester.id);
    setEditForm({
      name: semester.name,
      academicYear: semester.academicYear || '',
      termOrder: String(semester.termOrder),
      status: semester.status,
      startDate: semester.startDate?.slice(0, 10) || '',
      endDate: semester.endDate?.slice(0, 10) || '',
      targetGpa4: semester.targetGpa4 == null ? '' : String(semester.targetGpa4),
      notes: semester.notes || '',
    });
  };

  const handleSaveEditSemester = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingSemesterId || !editForm || !editForm.name.trim()) return;
    setSavingEdit(true);
    try {
      await academicApi.updateSemester(editingSemesterId, {
        name: editForm.name.trim(),
        academicYear: editForm.academicYear.trim() || null,
        termOrder: Math.max(1, Number(editForm.termOrder || 1)),
        status: editForm.status,
        startDate: editForm.startDate || null,
        endDate: editForm.endDate || null,
        targetGpa4: editForm.targetGpa4 === '' ? null : Number(editForm.targetGpa4),
        notes: editForm.notes.trim() || null,
      });
      toast.success('Đã cập nhật thông tin học kỳ.');
      setEditingSemesterId(null);
      setEditForm(null);
      await onChanged();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không cập nhật được học kỳ.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteSemester = async () => {
    if (!confirmDeleteSemester) return;
    setDeletingSemester(true);
    try {
      await academicApi.deleteSemester(confirmDeleteSemester.id);
      toast.success(`Đã xóa học kỳ "${confirmDeleteSemester.name}".`);
      setConfirmDeleteSemester(null);
      await onChanged();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không xóa được học kỳ.'));
    } finally {
      setDeletingSemester(false);
    }
  };

  const handleMoveCourse = async (courseId: string, targetSemesterId: string) => {
    if (!targetSemesterId) return;
    setBusyCourseId(courseId);
    try {
      await academicApi.updateCourse(courseId, { semesterId: targetSemesterId });
      const targetSem = sortedSemesters.find((s) => s.id === targetSemesterId);
      toast.success(`Đã chuyển môn học sang ${targetSem?.name || 'học kỳ mới'}.`);
      await onChanged();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không chuyển được môn học sang học kỳ khác.'));
    } finally {
      setBusyCourseId(null);
    }
  };

  const handleDeleteCourse = async (courseId: string, courseName: string) => {
    setBusyCourseId(courseId);
    try {
      await academicApi.deleteCourse(courseId);
      toast.success(`Đã xóa "${courseName}" khỏi học kỳ.`);
      await onChanged();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không xóa được môn học.'));
    } finally {
      setBusyCourseId(null);
    }
  };

  return (
    <div className="space-y-4">
      {pickerSemester && (
        <CoursePickerModal
          semester={pickerSemester}
          curriculum={curriculum}
          allSemesters={sortedSemesters}
          onClose={() => setPickerSemester(null)}
          onEnrolled={async () => {
            const enrolledSemesterId = pickerSemester.id;
            setExpandedSemesterIds((prev) => {
              const next = new Set(prev);
              next.add(enrolledSemesterId);
              return next;
            });
            await onChanged();
          }}
        />
      )}

      {confirmDeleteSemester && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !deletingSemester) setConfirmDeleteSemester(null);
          }}
        >
          <section className="w-full max-w-sm rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              Xóa học kỳ &ldquo;{confirmDeleteSemester.name}&rdquo;?
            </h3>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Toàn bộ môn học và lịch học đã xếp trong học kỳ này sẽ bị xóa khỏi danh sách học kỳ. Dữ liệu Niên giám gốc vẫn được giữ nguyên.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deletingSemester}
                onClick={() => setConfirmDeleteSemester(null)}
              >
                Ở lại
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={deletingSemester}
                onClick={() => void handleDeleteSemester()}
              >
                Xóa học kỳ
              </Button>
            </div>
          </section>
        </div>
      )}

      {/* Top Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <span className="rounded-lg bg-slate-50 px-3 py-1.5 font-medium text-slate-700 ring-1 ring-slate-200/70">
            <strong className="text-slate-900">{stats.totalSemesters}</strong> học kỳ
          </span>
          <span className="rounded-lg bg-slate-50 px-3 py-1.5 font-medium text-slate-700 ring-1 ring-slate-200/70">
            <strong className="text-slate-900">{stats.totalCourses}</strong> môn đã xếp
          </span>
          <span className="rounded-lg bg-sky-50 px-3 py-1.5 font-medium text-sky-900 ring-1 ring-sky-200/70">
            <strong className="text-sky-950">{stats.totalCredits}</strong> tổng tín chỉ
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sortedSemesters.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleAllSemesters}
              className="gap-1.5"
            >
              {allExpanded ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  Thu gọn tất cả
                </>
              ) : (
                <>
                  <ChevronRight className="h-3.5 w-3.5" />
                  Mở rộng tất cả
                </>
              )}
            </Button>
          )}
          <Button type="button" size="sm" onClick={openCreateForm} className="gap-1.5">
            <Plus className="h-4 w-4" />
            Tạo học kỳ mới
          </Button>
        </div>
      </section>

      {/* Inline Create Semester Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSemester}
          className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Tạo học kỳ mới</h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên học kỳ <span className="text-rose-500">*</span>
              </label>
              <input
                required
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                placeholder="VD: Học kỳ 1 (2025 - 2026)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Năm học</label>
              <input
                value={createForm.academicYear}
                onChange={(e) => setCreateForm({ ...createForm, academicYear: e.target.value })}
                placeholder="VD: 2025-2026"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Thứ tự kỳ (khớp Niên giám)
              </label>
              <input
                required
                type="number"
                min="1"
                max="50"
                value={createForm.termOrder}
                onChange={(e) => setCreateForm({ ...createForm, termOrder: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Trạng thái</label>
              <select
                value={createForm.status}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    status: e.target.value as AcademicSemester['status'],
                  })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              >
                <option value="PLANNED">Dự kiến</option>
                <option value="ONGOING">Đang học</option>
                <option value="COMPLETED">Hoàn thành</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Ngày bắt đầu</label>
              <input
                type="date"
                value={createForm.startDate}
                onChange={(e) => setCreateForm({ ...createForm, startDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Ngày kết thúc</label>
              <input
                type="date"
                value={createForm.endDate}
                onChange={(e) => setCreateForm({ ...createForm, endDate: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                GPA mục tiêu (hệ 4)
              </label>
              <input
                type="number"
                min="0"
                max="4"
                step="0.01"
                value={createForm.targetGpa4}
                onChange={(e) => setCreateForm({ ...createForm, targetGpa4: e.target.value })}
                placeholder="VD: 3.20"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creating}
              onClick={() => setShowCreateForm(false)}
            >
              Hủy
            </Button>
            <Button type="submit" size="sm" isLoading={creating}>
              Tạo học kỳ
            </Button>
          </div>
        </form>
      )}

      {/* Semester List */}
      {sortedSemesters.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-800">
            <CalendarRange className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900">Chưa có học kỳ nào</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Hãy tạo học kỳ đầu tiên để bắt đầu sắp xếp môn học từ Niên giám và theo dõi tín chỉ từng kỳ.
          </p>
          <div className="mt-5 flex justify-center">
            <Button type="button" size="sm" onClick={openCreateForm} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Tạo học kỳ đầu tiên
            </Button>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {sortedSemesters.map((semester) => {
            const isEditingThis = editingSemesterId === semester.id && editForm !== null;
            const isCollapsed = !expandedSemesterIds.has(semester.id);
            const statusMeta = STATUS_BADGE[semester.status] || STATUS_BADGE.PLANNED;
            const courses = semester.courses || [];
            const otherSemesters = sortedSemesters.filter((s) => s.id !== semester.id);

            const groupedBuckets: Array<{
              key: SemesterCourseBucketKey;
              courses: AcademicSemesterCourseSummary[];
              credits: number;
            }> = (['COMPULSORY', 'ELECTIVE', 'OTHER'] as const)
              .map((bucketKey) => {
                const bucketCourses = courses.filter(
                  (course) => resolveCourseGroupType(course) === bucketKey
                );
                const credits = bucketCourses.reduce((sum, c) => sum + c.credits, 0);
                return { key: bucketKey, courses: bucketCourses, credits };
              })
              .filter((bucket) => bucket.courses.length > 0);

            return (
              <article
                key={semester.id}
                className="overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xs"
              >
                {/* Header or Inline Edit Form */}
                {isEditingThis && editForm ? (
                  <form
                    onSubmit={handleSaveEditSemester}
                    className="border-b border-[#E2EDF7] bg-sky-50/40 p-4"
                  >
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Tên học kỳ <span className="text-rose-500">*</span>
                        </label>
                        <input
                          required
                          value={editForm.name}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Năm học
                        </label>
                        <input
                          value={editForm.academicYear}
                          onChange={(e) =>
                            setEditForm({ ...editForm, academicYear: e.target.value })
                          }
                          placeholder="2025-2026"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Thứ tự kỳ
                        </label>
                        <input
                          required
                          type="number"
                          min="1"
                          max="50"
                          value={editForm.termOrder}
                          onChange={(e) =>
                            setEditForm({ ...editForm, termOrder: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Trạng thái
                        </label>
                        <select
                          value={editForm.status}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              status: e.target.value as AcademicSemester['status'],
                            })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                        >
                          <option value="PLANNED">Dự kiến</option>
                          <option value="ONGOING">Đang học</option>
                          <option value="COMPLETED">Hoàn thành</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Bắt đầu
                        </label>
                        <input
                          type="date"
                          value={editForm.startDate}
                          onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Kết thúc
                        </label>
                        <input
                          type="date"
                          value={editForm.endDate}
                          onChange={(e) => setEditForm({ ...editForm, endDate: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          GPA mục tiêu
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="4"
                          step="0.01"
                          value={editForm.targetGpa4}
                          onChange={(e) =>
                            setEditForm({ ...editForm, targetGpa4: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingEdit}
                        onClick={() => {
                          setEditingSemesterId(null);
                          setEditForm(null);
                        }}
                      >
                        Hủy
                      </Button>
                      <Button type="submit" size="sm" isLoading={savingEdit} className="gap-1">
                        <Check className="h-3.5 w-3.5" />
                        Lưu học kỳ
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 px-5 py-3.5 ${
                      !isCollapsed ? 'border-b border-[#E2EDF7]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSemester(semester.id)}
                      aria-expanded={!isCollapsed}
                      title={isCollapsed ? 'Mở rộng học kỳ' : 'Thu gọn học kỳ'}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition hover:opacity-85"
                    >
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200/80">
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900 tabular-nums">
                            Kỳ {semester.termOrder}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900">{semester.name}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          {semester.academicYear && (
                            <span className="text-xs text-slate-500">{semester.academicYear}</span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          {semester.summary?.totalCourses ?? courses.length} môn ·{' '}
                          {semester.summary?.displayCredits ?? 0} tín chỉ
                          {semester.summary?.accumulatedCredits !== undefined &&
                          semester.summary.accumulatedCredits !== semester.summary.displayCredits
                            ? ` (${semester.summary.accumulatedCredits} TC tích lũy)`
                            : ''}
                          {' · '}GPA: {semester.summary?.semesterGpa4 ?? '—'}
                          {semester.targetGpa4 != null ? ` (Mục tiêu ${semester.targetGpa4})` : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPickerSemester(semester)}
                        title="Thêm môn học vào học kỳ (đề xuất từ Niên giám & tìm kiếm)"
                        className="inline-flex h-8 items-center gap-1 rounded-xl bg-sky-800 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-900"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Thêm môn</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditSemester(semester)}
                        title="Chỉnh sửa thông tin học kỳ"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSemester(semester)}
                        title="Xóa học kỳ"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Enrolled Courses List */}
                {!isCollapsed && (
                  <div className="p-4">
                    {courses.length === 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-4">
                        <p className="text-xs text-slate-500">
                          Chưa có môn học nào được xếp vào học kỳ này.
                        </p>
                        <button
                          type="button"
                          onClick={() => setPickerSemester(semester)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Chọn môn đề xuất / Tìm môn
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {groupedBuckets.map((bucket) => {
                          const groupMeta = COURSE_GROUP_META[bucket.key];

                          return (
                            <div
                              key={bucket.key}
                              className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-3"
                            >
                              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${groupMeta.badgeClassName}`}
                                  >
                                    {groupMeta.badgeLabel}
                                  </span>
                                  <h4 className="text-xs font-bold text-slate-800">
                                    {groupMeta.title}
                                  </h4>
                                </div>
                                <span className="text-xs font-medium text-slate-500 tabular-nums">
                                  {bucket.courses.length} môn · {bucket.credits} TC
                                </span>
                              </div>

                              <div className="space-y-2">
                                {bucket.courses.map((course) => {
                                  const cStatus =
                                    COURSE_STATUS_BADGE[course.status] || COURSE_STATUS_BADGE.PLANNED;
                                  const isBusy = busyCourseId === course.id;

                                  return (
                                    <div
                                      key={course.id}
                                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 transition hover:border-sky-200"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          {course.subjectCode && (
                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                              {course.subjectCode}
                                            </span>
                                          )}
                                          <Link
                                            to={`/subjects/${course.id}`}
                                            className="text-xs font-semibold text-slate-900 hover:text-sky-800 hover:underline"
                                          >
                                            {course.name}
                                          </Link>
                                          {course.isConditional && (
                                            <span
                                              className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                                              title="Học phần điều kiện (*)"
                                            >
                                              * ĐK
                                            </span>
                                          )}
                                          <span
                                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${cStatus.className}`}
                                          >
                                            {cStatus.label}
                                          </span>
                                        </div>
                                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                                          <span className="font-semibold text-slate-700">
                                            {course.credits} tín chỉ
                                          </span>
                                          {course.finalScore10 != null && (
                                            <span>
                                              Điểm:{' '}
                                              <strong className="text-slate-800">
                                                {course.finalScore10}
                                              </strong>
                                              {course.letterGrade ? ` (${course.letterGrade})` : ''}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {otherSemesters.length > 0 && (
                                          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
                                            <ArrowRightLeft className="h-3 w-3 text-slate-400" />
                                            <select
                                              aria-label={`Chuyển ${course.name} sang học kỳ khác`}
                                              disabled={isBusy}
                                              value=""
                                              onChange={(e) =>
                                                void handleMoveCourse(course.id, e.target.value)
                                              }
                                              className="bg-transparent text-[11px] font-medium text-slate-700 focus:outline-none disabled:opacity-50"
                                            >
                                              <option value="">Chuyển kỳ...</option>
                                              {otherSemesters.map((target) => (
                                                <option key={target.id} value={target.id}>
                                                  {target.name} (Kỳ {target.termOrder})
                                                </option>
                                              ))}
                                            </select>
                                          </div>
                                        )}

                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handleDeleteCourse(course.id, course.name)}
                                          title="Xóa môn khỏi học kỳ"
                                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}

                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setPickerSemester(semester)}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Thêm môn vào {semester.name}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
