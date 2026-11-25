import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { academicApi } from '../../api/academicApi';
import type {
  AcademicSemester,
  CurriculumCourseItem,
  CurriculumData,
  CurriculumGroupType,
  PrerequisiteViolation,
} from '../../types';
import { normalizeSearchText } from '../../utils/academicHelpers';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';

interface FlattenedCurriculumCourse {
  course: CurriculumCourseItem;
  semesterOrder: number;
  semesterName: string;
  groupName: string;
  groupType: CurriculumGroupType;
}

interface CoursePickerModalProps {
  semester: AcademicSemester;
  curriculum: CurriculumData | null;
  allSemesters: AcademicSemester[];
  onClose: () => void;
  onEnrolled: () => Promise<void>;
}

export const CoursePickerModal: React.FC<CoursePickerModalProps> = ({
  semester,
  curriculum,
  allSemesters,
  onClose,
  onEnrolled,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showCustomForm, setShowCustomForm] = useState(!curriculum);
  const [customForm, setCustomForm] = useState({
    subjectCode: '',
    name: '',
    credits: '3',
    theoryPeriods: '30',
    practicePeriods: '0',
    isConditional: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [prereqViolations, setPrereqViolations] = useState<PrerequisiteViolation[]>([]);
  const [pendingPayloadCourses, setPendingPayloadCourses] = useState<Array<Record<string, unknown>>>(
    []
  );

  // Map trạng thái môn đã xếp trong các học kỳ thực tế
  const enrollmentStatusMap = useMemo(() => {
    const map = new Map<
      string,
      {
        inCurrentSemester: boolean;
        otherSemesters: string[];
        isPassed: boolean;
      }
    >();

    for (const sem of allSemesters) {
      for (const c of sem.courses || []) {
        if (!c.curriculumCourseId) continue;
        const entry = map.get(c.curriculumCourseId) || {
          inCurrentSemester: false,
          otherSemesters: [],
          isPassed: false,
        };
        if (sem.id === semester.id) {
          entry.inCurrentSemester = true;
        } else {
          entry.otherSemesters.push(sem.name);
        }
        if (c.isPass || c.status === 'PASSED') {
          entry.isPassed = true;
        }
        map.set(c.curriculumCourseId, entry);
      }
    }

    return map;
  }, [allSemesters, semester.id]);

  // Flatten toàn bộ môn trong Niên giám
  const allCurriculumCourses = useMemo<FlattenedCurriculumCourse[]>(() => {
    if (!curriculum) return [];
    const list: FlattenedCurriculumCourse[] = [];
    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        for (const course of grp.courses) {
          list.push({
            course,
            semesterOrder: sem.semesterOrder,
            semesterName: sem.name,
            groupName: grp.name,
            groupType: grp.groupType,
          });
        }
      }
    }
    return list;
  }, [curriculum]);

  const normalizedQuery = normalizeSearchText(searchQuery);

  const matchesSearch = (item: FlattenedCurriculumCourse): boolean => {
    if (!normalizedQuery) return true;
    const haystack = normalizeSearchText(
      `${item.course.subjectCode} ${item.course.courseCode || ''} ${item.course.name} ${item.groupName}`
    );
    return haystack.includes(normalizedQuery);
  };

  // Môn đề xuất đúng kỳ theo Niên giám (semesterOrder === semester.termOrder)
  const recommendedCourses = useMemo(
    () =>
      allCurriculumCourses.filter(
        (item) => item.semesterOrder === semester.termOrder && matchesSearch(item)
      ),
    [allCurriculumCourses, semester.termOrder, normalizedQuery]
  );

  // Các môn ở kỳ khác trong Niên giám
  const otherCurriculumCourses = useMemo(
    () =>
      allCurriculumCourses.filter(
        (item) => item.semesterOrder !== semester.termOrder && matchesSearch(item)
      ),
    [allCurriculumCourses, semester.termOrder, normalizedQuery]
  );

  const selectableRecommendedIds = useMemo(
    () =>
      recommendedCourses
        .filter((item) => !enrollmentStatusMap.get(item.course.id)?.inCurrentSemester)
        .map((item) => item.course.id),
    [recommendedCourses, enrollmentStatusMap]
  );

  const toggleSelect = (courseId: string) => {
    setPrereqViolations([]);
    setPendingPayloadCourses([]);
    setError('');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  };

  const selectAllRecommended = () => {
    setPrereqViolations([]);
    setPendingPayloadCourses([]);
    setError('');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      selectableRecommendedIds.forEach((id) => {
        const status = enrollmentStatusMap.get(id);
        if (!status?.isPassed && !itemInOtherSem(status)) {
          next.add(id);
        }
      });
      // Nếu tất cả đã được xếp ở kỳ khác hoặc không có môn mới tinh, chọn toàn bộ chưa có trong kỳ này
      if (next.size === prev.size) {
        selectableRecommendedIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const itemInOtherSem = (status?: { otherSemesters: string[] }) =>
    Boolean(status && status.otherSemesters.length > 0);

  const selectedCoursesCredits = useMemo(() => {
    let total = 0;
    for (const item of allCurriculumCourses) {
      if (selectedIds.has(item.course.id)) {
        total += item.course.credits;
      }
    }
    return total;
  }, [allCurriculumCourses, selectedIds]);

  const executeEnroll = async (
    coursesPayload: Array<Record<string, unknown>>,
    ignorePrerequisites = false
  ) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await academicApi.enrollCourses(semester.id, {
        courses: coursesPayload,
        ignorePrerequisites,
      });
      toast.success(
        `Đã thêm ${res.data?.enrolledCourses?.length || coursesPayload.length} môn vào ${semester.name}.`
      );
      await onEnrolled();
      onClose();
    } catch (err: unknown) {
      const apiErr = err as {
        response?: {
          data?: {
            error?: {
              code?: string;
              details?: { violations?: PrerequisiteViolation[] };
            };
          };
        };
      };
      const code = apiErr?.response?.data?.error?.code;
      const violations = apiErr?.response?.data?.error?.details?.violations;

      if (code === 'ERR_ACAD_PREREQ_FAILED' && Array.isArray(violations) && violations.length > 0) {
        setPrereqViolations(violations);
        setPendingPayloadCourses(coursesPayload);
        return;
      }

      setError(getApiErrorMessage(err, 'Không thêm được môn học vào học kỳ.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnrollSelected = async () => {
    if (selectedIds.size === 0) return;
    const payload = Array.from(selectedIds).map((id) => ({ curriculumCourseId: id }));
    await executeEnroll(payload, false);
  };

  const handleEnrollCustom = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!customForm.name.trim()) {
      setError('Vui lòng nhập tên môn học.');
      return;
    }
    const payload = [
      {
        subjectCode: customForm.subjectCode.trim() || undefined,
        name: customForm.name.trim(),
        credits: Math.max(0, Number(customForm.credits || 0)),
        theoryPeriods: Math.max(0, Number(customForm.theoryPeriods || 0)),
        practicePeriods: Math.max(0, Number(customForm.practicePeriods || 0)),
        isConditional: customForm.isConditional,
      },
    ];
    await executeEnroll(payload, false);
  };

  const renderCourseRow = (item: FlattenedCurriculumCourse, showSemesterTag: boolean) => {
    const { course } = item;
    const status = enrollmentStatusMap.get(course.id);
    const inCurrent = Boolean(status?.inCurrentSemester);
    const isChecked = selectedIds.has(course.id);

    return (
      <label
        key={course.id}
        className={`flex items-start gap-3 rounded-xl border p-3 transition ${
          inCurrent
            ? 'cursor-not-allowed border-slate-100 bg-slate-50/70 opacity-65'
            : isChecked
              ? 'cursor-pointer border-sky-400 bg-sky-50/60'
              : 'cursor-pointer border-[#E2EDF7] bg-white hover:border-sky-300 hover:bg-slate-50/60'
        }`}
      >
        <input
          type="checkbox"
          disabled={inCurrent}
          checked={isChecked}
          onChange={() => toggleSelect(course.id)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-500"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
              {course.subjectCode}
            </span>
            <span className="text-xs font-semibold text-slate-900">
              {course.name}
              {course.isConditional && (
                <span className="ml-1 text-amber-600" title="Học phần điều kiện (*)">
                  *
                </span>
              )}
            </span>
            {showSemesterTag && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                HK {item.semesterOrder}
              </span>
            )}
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                item.groupType === 'ELECTIVE'
                  ? 'bg-violet-50 text-violet-700'
                  : 'bg-sky-50 text-sky-800'
              }`}
            >
              {item.groupType === 'ELECTIVE' ? 'Tự chọn' : 'Bắt buộc'}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="font-medium text-slate-700 tabular-nums">{course.credits} TC</span>
            <span>
              LT {course.theoryPeriods} · TH {course.practicePeriods}
            </span>
            {course.prerequisiteExpression && (
              <span className="text-amber-700">ĐK: {course.prerequisiteExpression}</span>
            )}
            {inCurrent && (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <Check className="h-3 w-3" /> Đã có trong kỳ này
              </span>
            )}
            {!inCurrent && status?.isPassed && (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Đã đạt (có thể học cải thiện)
              </span>
            )}
            {!inCurrent && !status?.isPassed && status && status.otherSemesters.length > 0 && (
              <span className="text-slate-600">
                Đã xếp ở: {status.otherSemesters.join(', ')}
              </span>
            )}
          </div>
        </div>
      </label>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-picker-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xl shadow-slate-950/15"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2EDF7] px-6 py-4">
          <div>
            <h2 id="course-picker-title" className="text-base font-bold text-slate-900">
              Thêm môn học vào {semester.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Chọn từ danh sách đề xuất theo Niên giám (Kỳ {semester.termOrder}) hoặc nhập tên/mã môn để tìm kiếm.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Quick Toggle */}
        <div className="border-b border-[#E2EDF7] bg-slate-50/70 px-6 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (showCustomForm && !customForm.name) {
                    setCustomForm((prev) => ({ ...prev, name: val }));
                  }
                }}
                placeholder="Nhập tên môn học hoặc mã môn để tìm kiếm..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setShowCustomForm((prev) => !prev);
                if (!showCustomForm && searchQuery.trim() && !customForm.name) {
                  setCustomForm((prev) => ({ ...prev, name: searchQuery.trim() }));
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                showCustomForm
                  ? 'border-sky-300 bg-sky-50 text-sky-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              {showCustomForm ? 'Chọn từ Niên giám' : 'Thêm môn ngoài Niên giám'}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {prereqViolations.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="flex-1">
                  <p className="text-xs font-bold text-amber-900">
                    Cảnh báo điều kiện học phần chưa thỏa
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-800">
                    {prereqViolations.map((v, idx) => (
                      <li key={idx}>{v.reason}</li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      isLoading={submitting}
                      onClick={() => void executeEnroll(pendingPayloadCourses, true)}
                    >
                      Bỏ qua điều kiện & Vẫn thêm
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={submitting}
                      onClick={() => {
                        setPrereqViolations([]);
                        setPendingPayloadCourses([]);
                      }}
                    >
                      Chọn lại
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {showCustomForm ? (
            <form onSubmit={handleEnrollCustom} className="space-y-4 rounded-xl border border-[#E2EDF7] bg-slate-50/50 p-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Thêm môn học ngoài Niên giám</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Dùng khi bạn muốn đăng ký môn tự do hoặc chưa khởi tạo Niên giám.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Mã môn (tùy chọn)
                  </label>
                  <input
                    value={customForm.subjectCode}
                    onChange={(e) => setCustomForm({ ...customForm, subjectCode: e.target.value })}
                    placeholder="VD: 003848"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tên môn học <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    value={customForm.name}
                    onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
                    placeholder="VD: Nhập môn Lập trình"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Số tín chỉ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    max="30"
                    value={customForm.credits}
                    onChange={(e) => setCustomForm({ ...customForm, credits: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Tiết LT</label>
                    <input
                      type="number"
                      min="0"
                      value={customForm.theoryPeriods}
                      onChange={(e) =>
                        setCustomForm({ ...customForm, theoryPeriods: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Tiết TH</label>
                    <input
                      type="number"
                      min="0"
                      value={customForm.practicePeriods}
                      onChange={(e) =>
                        setCustomForm({ ...customForm, practicePeriods: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={customForm.isConditional}
                  onChange={(e) => setCustomForm({ ...customForm, isConditional: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-sky-700"
                />
                Học phần điều kiện (*) — không tính vào GPA/CPA và tín chỉ tích lũy
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
                  Hủy
                </Button>
                <Button type="submit" size="sm" isLoading={submitting}>
                  Thêm vào {semester.name}
                </Button>
              </div>
            </form>
          ) : !curriculum ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Bạn chưa khởi tạo Niên giám đào tạo
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Hãy tạo hoặc import Niên giám ở tab Niên giám đào tạo để hệ thống đề xuất môn học tự động theo từng học kỳ, hoặc bấm &ldquo;Thêm môn ngoài Niên giám&rdquo; ở trên.
              </p>
            </div>
          ) : (
            <>
              {/* Recommended for current semester order */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-sky-700" />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-sky-900">
                      Đề xuất theo Niên giám — Học kỳ {semester.termOrder} ({recommendedCourses.length})
                    </h3>
                  </div>
                  {selectableRecommendedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={selectAllRecommended}
                      className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline"
                    >
                      Chọn tất cả môn đề xuất
                    </button>
                  )}
                </div>

                {recommendedCourses.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500">
                    {normalizedQuery
                      ? `Không có môn đề xuất nào cho Học kỳ ${semester.termOrder} khớp "${searchQuery}".`
                      : `Niên giám chưa có môn nào được xếp ở Học kỳ ${semester.termOrder}.`}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {recommendedCourses.map((item) => renderCourseRow(item, false))}
                  </div>
                )}
              </div>

              {/* Other semesters in Curriculum */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {normalizedQuery
                    ? `Kết quả tìm kiếm ở các kỳ khác (${otherCurriculumCourses.length})`
                    : `Các môn học khác trong Niên giám (${otherCurriculumCourses.length})`}
                </h3>
                {otherCurriculumCourses.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500">
                    Không tìm thấy môn học nào phù hợp. Bạn có thể bấm &ldquo;Thêm môn ngoài Niên giám&rdquo; ở trên.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {otherCurriculumCourses.map((item) => renderCourseRow(item, true))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer for curriculum selection mode */}
        {!showCustomForm && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2EDF7] bg-slate-50/70 px-6 py-3.5">
            <p className="text-xs text-slate-600 tabular-nums">
              Đã chọn <strong className="text-slate-900">{selectedIds.size}</strong> môn (
              <strong className="text-slate-900">{selectedCoursesCredits}</strong> tín chỉ)
            </p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
                Hủy
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={selectedIds.size === 0}
                isLoading={submitting}
                onClick={() => void handleEnrollSelected()}
              >
                Thêm {selectedIds.size > 0 ? `${selectedIds.size} ` : ''}môn vào kỳ
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
