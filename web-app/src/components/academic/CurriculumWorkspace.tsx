import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  BookTemplate,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  FileUp,
  Info,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { academicApi } from '../../api/academicApi';
import { useSubjectStore } from '../../stores/subjectStore';
import type {
  CurriculumData,
  CurriculumDraft,
  CurriculumDraftCourse,
  CurriculumDraftGroup,
  CurriculumDraftSemester,
  CurriculumGroupType,
  CurriculumPrerequisiteItem,
  CurriculumTemplateSummary,
} from '../../types';
import {
  computeDraftGroupRequiredCredits,
  computeDraftRequiredCredits,
  createEmptyCurriculumDraft,
  createEmptyDraftCourse,
  createEmptyDraftGroup,
  createEmptyDraftSemester,
  curriculumToDraft,
  draftToSavePayload,
  importPreviewToDraft,
  normalizeSearchText,
  validateCurriculumDraft,
} from '../../utils/academicHelpers';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';
import { CurriculumImportModal } from './CurriculumImportModal';
import { CurriculumResetConfirmModal } from './CurriculumResetConfirmModal';

interface CurriculumWorkspaceProps {
  curriculum: CurriculumData | null;
  semesterCount: number;
  templates: CurriculumTemplateSummary[];
  onSaved: () => Promise<void>;
}

const getApiErrorCode = (err: unknown): string | undefined =>
  (err as { response?: { data?: { error?: { code?: string } } } } | null)?.response?.data?.error
    ?.code;

const PREREQ_TYPE_LABELS: Record<string, string> = {
  PREVIOUS: 'Học trước (a)',
  PREREQUISITE: 'Tiên quyết (b)',
  COREQUISITE: 'Song hành (c)',
};

const resolvePrereqFlag = (prereq: CurriculumPrerequisiteItem): 'a' | 'b' | 'c' =>
  prereq.flag ||
  (prereq.type === 'PREREQUISITE' ? 'b' : prereq.type === 'COREQUISITE' ? 'c' : 'a');

export const CurriculumWorkspace: React.FC<CurriculumWorkspaceProps> = ({
  curriculum,
  semesterCount,
  templates,
  onSaved,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<CurriculumDraft | null>(null);
  const [importedSourceLabel, setImportedSourceLabel] = useState<string | null>(null);
  const [importModalTab, setImportModalTab] = useState<'file' | 'template' | null>(null);
  const [quickLoadingCode, setQuickLoadingCode] = useState<string | null>(null);
  const [quickApplyingCode, setQuickApplyingCode] = useState<string | null>(null);
  const [templateGallerySearch, setTemplateGallerySearch] = useState('');
  const [collapsedSemesters, setCollapsedSemesters] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [duplicateCodes, setDuplicateCodes] = useState<Set<string>>(new Set());
  const [duplicateOrders, setDuplicateOrders] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [pendingResetPayload, setPendingResetPayload] = useState<Record<string, unknown> | null>(
    null
  );
  const [resetModalError, setResetModalError] = useState('');
  const [highlightedCourseId, setHighlightedCourseId] = useState<string | null>(null);
  const [pendingJumpCourseId, setPendingJumpCourseId] = useState<string | null>(null);
  const [hoveredPrereq, setHoveredPrereq] = useState<{
    code: string;
    name: string;
    meta: string;
    x: number;
    y: number;
    placement: 'top' | 'bottom';
  } | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const requiresDataReset = Boolean(curriculum) && semesterCount > 0;

  const toggleCollapse = (key: string) => {
    setCollapsedSemesters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startCreateDirect = () => {
    setDraft(createEmptyCurriculumDraft());
    setImportedSourceLabel(null);
    setValidationErrors([]);
    setDuplicateCodes(new Set());
    setDuplicateOrders(new Set());
    setSaveError('');
    setCollapsedSemesters(new Set());
    setIsEditing(true);
  };

  const startEditExisting = () => {
    if (!curriculum) return;
    setDraft(curriculumToDraft(curriculum));
    setImportedSourceLabel(null);
    setValidationErrors([]);
    setDuplicateCodes(new Set());
    setDuplicateOrders(new Set());
    setSaveError('');
    setCollapsedSemesters(new Set());
    setIsEditing(true);
  };

  const handleImportPreviewReady = (previewDraft: CurriculumDraft, sourceLabel: string) => {
    setDraft(previewDraft);
    setImportedSourceLabel(sourceLabel);
    setValidationErrors([]);
    setDuplicateCodes(new Set());
    setDuplicateOrders(new Set());
    setSaveError('');
    setCollapsedSemesters(new Set());
    setImportModalTab(null);
    setIsEditing(true);
    toast.success(`Đã đọc dữ liệu từ ${sourceLabel}. Hãy kiểm tra và nhấn "Lưu niên giám" để xác nhận.`);
  };

  const handleTemplateApplied = async (
    template: CurriculumTemplateSummary,
    resetPerformed?: boolean
  ) => {
    setImportModalTab(null);
    setIsEditing(false);
    setDraft(null);
    setImportedSourceLabel(null);
    if (resetPerformed) {
      toast.success(
        `Đã áp dụng niên giám mẫu "${template.name}" và xóa toàn bộ dữ liệu trước đó.`
      );
      void useSubjectStore.getState().fetchCourses();
    } else {
      toast.success(`Đã áp dụng niên giám mẫu "${template.name}".`);
    }
    await onSaved();
  };

  const handleQuickPreviewTemplate = async (template: CurriculumTemplateSummary) => {
    setQuickLoadingCode(template.code);
    try {
      const res = await academicApi.previewCurriculumTemplate(template.code);
      if (!res.data) {
        throw new Error('Không tải được Template mẫu.');
      }
      handleImportPreviewReady(importPreviewToDraft(res.data), `mẫu "${template.name}"`);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không thể tải Niên giám mẫu.'));
    } finally {
      setQuickLoadingCode(null);
    }
  };

  const handleQuickApplyTemplate = async (template: CurriculumTemplateSummary) => {
    setQuickApplyingCode(template.code);
    try {
      await academicApi.applyCurriculumTemplate(template.code);
      await handleTemplateApplied(template);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Không thể áp dụng Niên giám mẫu.'));
    } finally {
      setQuickApplyingCode(null);
    }
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setDraft(null);
    setImportedSourceLabel(null);
    setValidationErrors([]);
    setDuplicateCodes(new Set());
    setDuplicateOrders(new Set());
    setSaveError('');
    setConfirmCancelOpen(false);
  };

  // Draft mutation helpers
  const updateDraftField = <K extends keyof CurriculumDraft>(key: K, value: CurriculumDraft[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const addSemester = () => {
    setDraft((prev) => {
      if (!prev) return prev;
      const maxOrder = prev.semesters.reduce(
        (max, sem) => Math.max(max, Number(sem.semesterOrder || 0)),
        0
      );
      return {
        ...prev,
        semesters: [...prev.semesters, createEmptyDraftSemester(maxOrder + 1)],
      };
    });
  };

  const removeSemester = (semKey: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.filter((s) => s.clientKey !== semKey),
      };
    });
  };

  const updateSemesterField = <K extends keyof CurriculumDraftSemester>(
    semKey: string,
    key: K,
    value: CurriculumDraftSemester[K]
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) => (s.clientKey === semKey ? { ...s, [key]: value } : s)),
      };
    });
  };

  const addGroup = (semKey: string, groupType: CurriculumGroupType) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.clientKey === semKey
            ? { ...s, groups: [...s.groups, createEmptyDraftGroup(groupType)] }
            : s
        ),
      };
    });
  };

  const removeGroup = (semKey: string, groupKey: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.clientKey === semKey
            ? { ...s, groups: s.groups.filter((g) => g.clientKey !== groupKey) }
            : s
        ),
      };
    });
  };

  const updateGroupField = <K extends keyof CurriculumDraftGroup>(
    semKey: string,
    groupKey: string,
    key: K,
    value: CurriculumDraftGroup[K]
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.clientKey === semKey
            ? {
                ...s,
                groups: s.groups.map((g) =>
                  g.clientKey === groupKey ? { ...g, [key]: value } : g
                ),
              }
            : s
        ),
      };
    });
  };

  const addCourseRow = (semKey: string, groupKey: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.clientKey === semKey
            ? {
                ...s,
                groups: s.groups.map((g) =>
                  g.clientKey === groupKey
                    ? { ...g, courses: [...g.courses, createEmptyDraftCourse()] }
                    : g
                ),
              }
            : s
        ),
      };
    });
  };

  const removeCourseRow = (semKey: string, groupKey: string, courseKey: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.clientKey === semKey
            ? {
                ...s,
                groups: s.groups.map((g) =>
                  g.clientKey === groupKey
                    ? { ...g, courses: g.courses.filter((c) => c.clientKey !== courseKey) }
                    : g
                ),
              }
            : s
        ),
      };
    });
  };

  const updateCourseField = <K extends keyof CurriculumDraftCourse>(
    semKey: string,
    groupKey: string,
    courseKey: string,
    key: K,
    value: CurriculumDraftCourse[K]
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        semesters: prev.semesters.map((s) =>
          s.clientKey === semKey
            ? {
                ...s,
                groups: s.groups.map((g) =>
                  g.clientKey === groupKey
                    ? {
                        ...g,
                        courses: g.courses.map((c) =>
                          c.clientKey === courseKey ? { ...c, [key]: value } : c
                        ),
                      }
                    : g
                ),
              }
            : s
        ),
      };
    });
  };

  const executeSaveCurriculum = async (
    payload: Record<string, unknown>,
    password?: string
  ) => {
    setSaving(true);
    setResetModalError('');
    try {
      const res = await academicApi.saveCurriculum(
        payload,
        password !== undefined ? { confirmReset: true, password } : undefined
      );
      const resetPerformed = Boolean(res.data?.resetPerformed || password !== undefined);
      toast.success(
        resetPerformed
          ? 'Đã thay đổi niên giám và xóa toàn bộ dữ liệu trước đó.'
          : 'Đã lưu Niên giám đào tạo thành công.'
      );
      if (res.data?.warnings && res.data.warnings.length > 0) {
        toast(res.data.warnings[0], { icon: '⚠️' });
      }
      setPendingResetPayload(null);
      setIsEditing(false);
      setDraft(null);
      setImportedSourceLabel(null);
      if (resetPerformed) {
        void useSubjectStore.getState().fetchCourses();
      }
      await onSaved();
    } catch (err: unknown) {
      if (getApiErrorCode(err) === 'ERR_ACAD_CURRICULUM_RESET_CONFIRMATION_REQUIRED') {
        setPendingResetPayload(payload);
        setResetModalError('');
        return;
      }
      const message = getApiErrorMessage(err, 'Không lưu được Niên giám.');
      if (pendingResetPayload || password !== undefined) {
        setResetModalError(message);
      } else {
        setSaveError(message);
        toast.error(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCurriculum = async () => {
    if (!draft) return;
    setSaveError('');

    const validation = validateCurriculumDraft(draft);
    setValidationErrors(validation.errors);
    setDuplicateCodes(validation.duplicateSubjectCodes);
    setDuplicateOrders(validation.duplicateSemesterOrders);

    if (validation.errors.length > 0) {
      toast.error('Vui lòng kiểm tra lại các trường còn thiếu hoặc bị trùng trước khi lưu.');
      return;
    }

    const payload = draftToSavePayload(draft);
    if (requiresDataReset) {
      setPendingResetPayload(payload);
      setResetModalError('');
      return;
    }

    await executeSaveCurriculum(payload);
  };

  const draftStats = useMemo(() => {
    if (!draft) return { semesterCount: 0, courseCount: 0, requiredCredits: 0 };
    const courseCount = draft.semesters.reduce(
      (sum, sem) => sum + sem.groups.reduce((gSum, grp) => gSum + grp.courses.length, 0),
      0
    );
    const requiredCredits = computeDraftRequiredCredits(draft.semesters);
    return {
      semesterCount: draft.semesters.length,
      courseCount,
      requiredCredits,
    };
  }, [draft]);

  const viewStats = useMemo(() => {
    if (!curriculum) return { totalCourses: 0, earnedCredits: 0, passedCount: 0 };
    let totalCourses = 0;
    let passedCount = 0;
    let earnedCredits = 0;
    for (const sem of curriculum.semesters) {
      earnedCredits += sem.earnedCredits;
      for (const grp of sem.groups) {
        totalCourses += grp.courses.length;
        passedCount += grp.courses.filter((c) => c.isPassed).length;
      }
    }
    return { totalCourses, earnedCredits, passedCount };
  }, [curriculum]);

  const normalizedQuery = normalizeSearchText(searchQuery);

  const courseLocationMap = useMemo(() => {
    const byId = new Map<
      string,
      {
        courseId: string;
        semesterId: string;
        semesterOrder: number;
        semesterName: string;
        name: string;
        subjectCode: string;
      }
    >();
    const byCode = new Map<
      string,
      {
        courseId: string;
        semesterId: string;
        semesterOrder: number;
        semesterName: string;
        name: string;
        subjectCode: string;
      }
    >();

    if (!curriculum) return { byId, byCode };

    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        for (const course of grp.courses) {
          const info = {
            courseId: course.id,
            semesterId: sem.id,
            semesterOrder: sem.semesterOrder,
            semesterName: sem.name,
            name: course.name,
            subjectCode: course.subjectCode,
          };
          byId.set(course.id, info);
          byCode.set(course.subjectCode.trim().toLowerCase(), info);
        }
      }
    }

    return { byId, byCode };
  }, [curriculum]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hoveredPrereq) return;
    const hideTooltip = () => setHoveredPrereq(null);
    window.addEventListener('scroll', hideTooltip, true);
    return () => window.removeEventListener('scroll', hideTooltip, true);
  }, [hoveredPrereq]);

  useEffect(() => {
    if (!pendingJumpCourseId) return;
    const targetEl = document.getElementById(`curriculum-course-${pendingJumpCourseId}`);
    if (!targetEl) return;

    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedCourseId(pendingJumpCourseId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedCourseId((current) =>
        current === pendingJumpCourseId ? null : current
      );
      highlightTimerRef.current = null;
    }, 2200);
    setPendingJumpCourseId(null);
  }, [pendingJumpCourseId, collapsedSemesters, searchQuery]);

  const showPrereqTooltip = (
    event: React.MouseEvent<HTMLButtonElement> | React.FocusEvent<HTMLButtonElement>,
    prereq: CurriculumPrerequisiteItem
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const target =
      (prereq.requiredCourseId && courseLocationMap.byId.get(prereq.requiredCourseId)) ||
      courseLocationMap.byCode.get(prereq.requiredSubjectCode.trim().toLowerCase());
    const flag = resolvePrereqFlag(prereq);
    const typeLabel = PREREQ_TYPE_LABELS[prereq.type] || 'Điều kiện';
    const name = target?.name || prereq.requiredCourseName || prereq.requiredSubjectCode;
    const placement: 'top' | 'bottom' = rect.top < 84 ? 'bottom' : 'top';

    setHoveredPrereq({
      code: `${prereq.requiredSubjectCode}(${flag})`,
      name,
      meta: `${typeLabel}${target ? ` · Kỳ ${target.semesterOrder}` : ''} · Nhấn để đi tới`,
      x: rect.left + rect.width / 2,
      y: placement === 'top' ? rect.top - 8 : rect.bottom + 8,
      placement,
    });
  };

  const handleJumpToPrerequisite = (prereq: CurriculumPrerequisiteItem) => {
    setHoveredPrereq(null);
    const target =
      (prereq.requiredCourseId && courseLocationMap.byId.get(prereq.requiredCourseId)) ||
      courseLocationMap.byCode.get(prereq.requiredSubjectCode.trim().toLowerCase());

    if (!target) {
      toast.error('Không tìm thấy môn học điều kiện trong niên giám.');
      return;
    }

    setCollapsedSemesters((prev) => {
      if (!prev.has(target.semesterId)) return prev;
      const next = new Set(prev);
      next.delete(target.semesterId);
      return next;
    });

    if (
      normalizedQuery &&
      !normalizeSearchText(`${target.subjectCode} ${target.name}`).includes(normalizedQuery)
    ) {
      setSearchQuery('');
    }

    setPendingJumpCourseId(target.courseId);
  };

  const filteredQuickTemplates = useMemo(() => {
    const q = normalizeSearchText(templateGallerySearch);
    if (!q) return templates;
    return templates.filter((tpl) =>
      normalizeSearchText(
        [
          tpl.code,
          tpl.name,
          tpl.university,
          tpl.major,
          tpl.cohort || '',
          tpl.description || '',
          ...(tpl.tags || []),
        ].join(' ')
      ).includes(q)
    );
  }, [templates, templateGallerySearch]);

  const isQuickBusy = Boolean(quickLoadingCode) || Boolean(quickApplyingCode);

  return (
    <div className="space-y-5">
      {importModalTab && (
        <CurriculumImportModal
          templates={templates}
          initialTab={importModalTab}
          hasExistingCurriculum={Boolean(curriculum)}
          semesterCount={semesterCount}
          onClose={() => setImportModalTab(null)}
          onPreviewReady={handleImportPreviewReady}
          onTemplateApplied={handleTemplateApplied}
        />
      )}

      <CurriculumResetConfirmModal
        open={Boolean(pendingResetPayload)}
        semesterCount={semesterCount}
        actionSummary={
          importedSourceLabel
            ? `Thay thế niên giám từ ${importedSourceLabel}`
            : 'Lưu thay đổi niên giám đào tạo'
        }
        submitting={saving}
        error={resetModalError}
        onCancel={() => {
          if (saving) return;
          setPendingResetPayload(null);
          setResetModalError('');
        }}
        onConfirm={(password) => {
          if (!pendingResetPayload) return;
          return executeSaveCurriculum(pendingResetPayload, password);
        }}
      />

      {confirmCancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmCancelOpen(false);
          }}
        >
          <section className="w-full max-w-sm rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Hủy các thay đổi chưa lưu?</h3>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Toàn bộ chỉnh sửa trực tiếp hoặc dữ liệu vừa import sẽ không được lưu lại.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setConfirmCancelOpen(false)}>
                Tiếp tục chỉnh sửa
              </Button>
              <Button type="button" variant="danger" size="sm" onClick={cancelEditing}>
                Hủy bỏ
              </Button>
            </div>
          </section>
        </div>
      )}

      {/* MODE 1: DIRECT EDIT / CREATE / IMPORT PREVIEW */}
      {isEditing && draft ? (
        <div className="space-y-4">
          {/* Sticky Action Bar */}
          <div className="sticky top-0 z-20 rounded-2xl border border-[#D5E6F6] bg-white/95 p-4 shadow-sm backdrop-blur-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {importedSourceLabel
                      ? 'Kiểm tra & chỉnh sửa Niên giám vừa Import'
                      : curriculum
                        ? 'Chỉnh sửa Niên giám trực tiếp'
                        : 'Tạo mới Niên giám trực tiếp'}
                  </h2>
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900 tabular-nums">
                    {draftStats.semesterCount} kỳ · {draftStats.courseCount} môn ·{' '}
                    {draft.autoComputeCredits
                      ? draftStats.requiredCredits
                      : Number(draft.totalRequiredCredits || 0)}{' '}
                    TC
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chỉnh sửa trực tiếp thông tin bên dưới và nhấn &ldquo;Lưu niên giám&rdquo; để xác nhận.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setImportModalTab('template')}
                  className="gap-1.5"
                >
                  <BookTemplate className="h-3.5 w-3.5" />
                  Chọn niên giám mẫu
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => setImportModalTab('file')}
                  className="gap-1.5"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Import từ tệp
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setConfirmCancelOpen(true)}
                  className="gap-1.5"
                >
                  <X className="h-3.5 w-3.5" />
                  Hủy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  isLoading={saving}
                  onClick={() => void handleSaveCurriculum()}
                  className="gap-1.5"
                >
                  <Save className="h-3.5 w-3.5" />
                  Lưu niên giám
                </Button>
              </div>
            </div>

            {importedSourceLabel && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  Dữ liệu từ <strong>{importedSourceLabel}</strong> hiện chỉ mới ở chế độ xem trước và{' '}
                  <strong>chưa được lưu</strong>. Bạn có thể kiểm tra, chỉnh sửa trực tiếp các môn học và nhấn{' '}
                  <strong>Lưu niên giám</strong> để lưu chính thức.
                </div>
              </div>
            )}

            {requiresDataReset && (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-2.5 text-xs text-rose-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <div>
                  <strong>Cảnh báo:</strong> Bạn đã thiết lập {semesterCount} học kỳ. Khi lưu thay đổi niên giám,{' '}
                  <strong>toàn bộ dữ liệu học kỳ, môn học, thời khóa biểu, điểm số, tài liệu, nhiệm vụ và lịch sử AI trước đó sẽ bị xóa</strong>{' '}
                  và hệ thống sẽ yêu cầu bạn nhập mật khẩu để xác nhận.
                </div>
              </div>
            )}
          </div>

          {(saveError || validationErrors.length > 0) && (
            <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div className="space-y-1">
                  {saveError && <p className="font-semibold">{saveError}</p>}
                  {validationErrors.length > 0 && (
                    <ul className="list-disc space-y-0.5 pl-4">
                      {validationErrors.map((errMsg, idx) => (
                        <li key={idx}>{errMsg}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Curriculum Metadata Card */}
          <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Thông tin chung</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tên niên giám / chương trình đào tạo <span className="text-rose-500">*</span>
                </label>
                <input
                  value={draft.name}
                  onChange={(e) => updateDraftField('name', e.target.value)}
                  placeholder="VD: Chương trình đào tạo Kỹ thuật phần mềm"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Trường đại học</label>
                <input
                  value={draft.university}
                  onChange={(e) => updateDraftField('university', e.target.value)}
                  placeholder="VD: ĐH Công nghiệp TP.HCM"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Ngành học</label>
                <input
                  value={draft.major}
                  onChange={(e) => updateDraftField('major', e.target.value)}
                  placeholder="VD: Kỹ thuật phần mềm"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Khóa / Niên khóa</label>
                <input
                  value={draft.cohort}
                  onChange={(e) => updateDraftField('cohort', e.target.value)}
                  placeholder="VD: K19 (2023-2027)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tổng tín chỉ yêu cầu toàn khóa
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    min="0"
                    disabled={draft.autoComputeCredits}
                    value={
                      draft.autoComputeCredits
                        ? draftStats.requiredCredits
                        : draft.totalRequiredCredits
                    }
                    onChange={(e) =>
                      updateDraftField(
                        'totalRequiredCredits',
                        e.target.value === '' ? '' : Number(e.target.value)
                      )
                    }
                    className="w-36 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 disabled:bg-slate-50 disabled:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={draft.autoComputeCredits}
                      onChange={(e) => updateDraftField('autoComputeCredits', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-sky-700"
                    />
                    Tự động cộng tổng từ các nhóm học phần
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* Editable Semesters */}
          <div className="space-y-4">
            {draft.semesters.map((sem) => {
              const isCollapsed = collapsedSemesters.has(sem.clientKey);
              const isDupOrder = duplicateOrders.has(Number(sem.semesterOrder));
              const semCourseCount = sem.groups.reduce((acc, g) => acc + g.courses.length, 0);
              const semCredits = sem.groups.reduce(
                (acc, g) => acc + computeDraftGroupRequiredCredits(g),
                0
              );

              return (
                <section
                  key={sem.clientKey}
                  className="overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xs"
                >
                  {/* Semester Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2EDF7] bg-slate-50/80 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(sem.clientKey)}
                        className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                        aria-label={isCollapsed ? 'Mở rộng kỳ' : 'Thu gọn kỳ'}
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-slate-500">Kỳ số</span>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={sem.semesterOrder}
                          onChange={(e) =>
                            updateSemesterField(
                              sem.clientKey,
                              'semesterOrder',
                              Math.max(1, Number(e.target.value || 1))
                            )
                          }
                          className={`w-14 rounded-lg border bg-white px-2 py-1 text-center text-xs font-semibold tabular-nums focus:outline-none ${
                            isDupOrder ? 'border-rose-400 text-rose-700' : 'border-slate-200 text-slate-800'
                          }`}
                        />
                      </div>

                      <input
                        value={sem.name}
                        onChange={(e) => updateSemesterField(sem.clientKey, 'name', e.target.value)}
                        placeholder={`Học kỳ ${sem.semesterOrder}`}
                        className="min-w-[180px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                      />

                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 tabular-nums">
                        {semCourseCount} môn · {semCredits} TC
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={draft.semesters.length <= 1}
                      onClick={() => removeSemester(sem.clientKey)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa kỳ
                    </button>
                  </div>

                  {/* Groups & Courses */}
                  {!isCollapsed && (
                    <div className="space-y-4 p-4">
                      {sem.groups.map((grp) => {
                        const computedGroupCredits = computeDraftGroupRequiredCredits(grp);
                        return (
                          <div
                            key={grp.clientKey}
                            className="overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/40"
                          >
                            {/* Group Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  value={grp.name}
                                  onChange={(e) =>
                                    updateGroupField(sem.clientKey, grp.clientKey, 'name', e.target.value)
                                  }
                                  placeholder="Tên nhóm học phần"
                                  className="min-w-[180px] rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-sky-500 focus:outline-none"
                                />
                                <select
                                  value={grp.groupType}
                                  onChange={(e) =>
                                    updateGroupField(
                                      sem.clientKey,
                                      grp.clientKey,
                                      'groupType',
                                      e.target.value as CurriculumGroupType
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none"
                                >
                                  <option value="COMPULSORY">Bắt buộc</option>
                                  <option value="ELECTIVE">Tự chọn</option>
                                </select>
                                <div className="flex items-center gap-1.5 text-xs text-slate-600">
                                  <span>Định mức TC:</span>
                                  {grp.groupType === 'ELECTIVE' ? (
                                    <input
                                      type="number"
                                      min="0"
                                      value={grp.requiredCredits}
                                      onChange={(e) =>
                                        updateGroupField(
                                          sem.clientKey,
                                          grp.clientKey,
                                          'requiredCredits',
                                          Math.max(0, Number(e.target.value || 0))
                                        )
                                      }
                                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-xs font-semibold tabular-nums focus:border-sky-500 focus:outline-none"
                                    />
                                  ) : (
                                    <span className="rounded-md bg-sky-50 px-2 py-0.5 font-semibold text-sky-900 tabular-nums">
                                      {computedGroupCredits} TC
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={sem.groups.length <= 1}
                                onClick={() => removeGroup(sem.clientKey, grp.clientKey)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Xóa nhóm
                              </button>
                            </div>

                            {/* Inline Course Table */}
                            <div className="overflow-x-auto">
                              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                                <thead>
                                  <tr className="border-b border-slate-200/80 bg-slate-50 text-[11px] font-semibold text-slate-500">
                                    <th className="w-28 px-3 py-2">Mã môn *</th>
                                    <th className="min-w-[210px] px-3 py-2">Tên môn học *</th>
                                    <th className="w-28 px-3 py-2">Mã học phần</th>
                                    <th className="w-16 px-2 py-2 text-center">TC</th>
                                    <th className="w-16 px-2 py-2 text-center">LT</th>
                                    <th className="w-16 px-2 py-2 text-center">TH</th>
                                    <th className="w-44 px-3 py-2">Điều kiện (a/b/c)</th>
                                    <th className="w-16 px-2 py-2 text-center" title="Học phần điều kiện (*)">
                                      ĐK (*)
                                    </th>
                                    <th className="w-10 px-2 py-2"></th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200/60 bg-white">
                                  {grp.courses.map((course) => {
                                    const normalizedCode = course.subjectCode.trim().toLowerCase();
                                    const codeInvalid =
                                      !normalizedCode || duplicateCodes.has(normalizedCode);
                                    const nameInvalid = !course.name.trim();

                                    return (
                                      <tr key={course.clientKey} className="hover:bg-sky-50/20">
                                        <td className="px-2.5 py-2">
                                          <input
                                            value={course.subjectCode}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'subjectCode',
                                                e.target.value
                                              )
                                            }
                                            placeholder="VD: 003848"
                                            className={`w-full rounded-lg border px-2 py-1 font-mono text-xs focus:outline-none ${
                                              codeInvalid
                                                ? 'border-rose-300 bg-rose-50/40'
                                                : 'border-slate-200 focus:border-sky-500'
                                            }`}
                                          />
                                        </td>
                                        <td className="px-2.5 py-2">
                                          <input
                                            value={course.name}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'name',
                                                e.target.value
                                              )
                                            }
                                            placeholder="Tên môn học"
                                            className={`w-full rounded-lg border px-2.5 py-1 text-xs focus:outline-none ${
                                              nameInvalid
                                                ? 'border-rose-300 bg-rose-50/40'
                                                : 'border-slate-200 focus:border-sky-500'
                                            }`}
                                          />
                                        </td>
                                        <td className="px-2.5 py-2">
                                          <input
                                            value={course.courseCode || ''}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'courseCode',
                                                e.target.value
                                              )
                                            }
                                            placeholder="Tùy chọn"
                                            className="w-full rounded-lg border border-slate-200 px-2 py-1 font-mono text-xs focus:border-sky-500 focus:outline-none"
                                          />
                                        </td>
                                        <td className="px-1.5 py-2">
                                          <input
                                            type="number"
                                            min="0"
                                            max="30"
                                            value={course.credits}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'credits',
                                                Math.max(0, Number(e.target.value || 0))
                                              )
                                            }
                                            className="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-center text-xs tabular-nums focus:border-sky-500 focus:outline-none"
                                          />
                                        </td>
                                        <td className="px-1.5 py-2">
                                          <input
                                            type="number"
                                            min="0"
                                            value={course.theoryPeriods}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'theoryPeriods',
                                                Math.max(0, Number(e.target.value || 0))
                                              )
                                            }
                                            className="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-center text-xs tabular-nums focus:border-sky-500 focus:outline-none"
                                          />
                                        </td>
                                        <td className="px-1.5 py-2">
                                          <input
                                            type="number"
                                            min="0"
                                            value={course.practicePeriods}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'practicePeriods',
                                                Math.max(0, Number(e.target.value || 0))
                                              )
                                            }
                                            className="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-center text-xs tabular-nums focus:border-sky-500 focus:outline-none"
                                          />
                                        </td>
                                        <td className="px-2.5 py-2">
                                          <input
                                            value={course.prerequisitesText}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'prerequisitesText',
                                                e.target.value
                                              )
                                            }
                                            placeholder="VD: 003848(a), 002137(b)"
                                            className="w-full rounded-lg border border-slate-200 px-2 py-1 font-mono text-[11px] focus:border-sky-500 focus:outline-none"
                                          />
                                        </td>
                                        <td className="px-2 py-2 text-center">
                                          <input
                                            type="checkbox"
                                            checked={course.isConditional}
                                            onChange={(e) =>
                                              updateCourseField(
                                                sem.clientKey,
                                                grp.clientKey,
                                                course.clientKey,
                                                'isConditional',
                                                e.target.checked
                                              )
                                            }
                                            className="h-4 w-4 rounded border-slate-300 text-sky-700"
                                            title="Học phần điều kiện (*)"
                                          />
                                        </td>
                                        <td className="px-2 py-2 text-center">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeCourseRow(sem.clientKey, grp.clientKey, course.clientKey)
                                            }
                                            className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                            title="Xóa môn học"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div className="border-t border-slate-200/70 bg-white px-3.5 py-2">
                              <button
                                type="button"
                                onClick={() => addCourseRow(sem.clientKey, grp.clientKey)}
                                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Thêm môn học
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => addGroup(sem.clientKey, 'COMPULSORY')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-sky-300 bg-sky-50/50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Thêm nhóm bắt buộc
                        </button>
                        <button
                          type="button"
                          onClick={() => addGroup(sem.clientKey, 'ELECTIVE')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-violet-300 bg-violet-50/50 px-3 py-1.5 text-xs font-semibold text-violet-900 hover:bg-violet-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Thêm nhóm tự chọn
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            <button
              type="button"
              onClick={addSemester}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-200 bg-white/80 py-3.5 text-xs font-bold text-sky-900 transition hover:border-sky-400 hover:bg-sky-50/50"
            >
              <Plus className="h-4 w-4" />
              Thêm học kỳ mới vào Niên giám
            </button>
          </div>
        </div>
      ) : !curriculum ? (
        /* MODE 2: EMPTY STATE */
        <div className="space-y-5">
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center shadow-2xs">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-800">
              <BookOpen className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Chưa có Niên giám đào tạo</h2>
            <p className="mx-auto mt-1.5 max-w-lg text-xs leading-5 text-slate-500">
              Bạn có thể chọn nhanh một trong các mẫu Niên giám có sẵn bên dưới, tải lên tệp Excel/JSON, hoặc tạo mới trực tiếp trên giao diện.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setImportModalTab('template')}
                className="gap-2"
              >
                <BookTemplate className="h-4 w-4" />
                Chọn niên giám mẫu ({templates.length})
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportModalTab('file')}
                className="gap-2"
              >
                <FileUp className="h-4 w-4" />
                Import từ tệp
              </Button>
              <Button type="button" onClick={startCreateDirect} className="gap-2">
                <Plus className="h-4 w-4" />
                Tạo niên giám trực tiếp
              </Button>
            </div>
          </section>

          {templates.length > 0 && (
            <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Khởi tạo nhanh từ Niên giám mẫu có sẵn ({templates.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Áp dụng trực tiếp hoặc mở trình chỉnh sửa để tùy biến môn học theo lớp của bạn.
                  </p>
                </div>
                {templates.length > 4 && (
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      value={templateGallerySearch}
                      onChange={(e) => setTemplateGallerySearch(e.target.value)}
                      placeholder="Tìm trường, ngành hoặc mã mẫu..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {filteredQuickTemplates.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Không tìm thấy mẫu niên giám phù hợp.
                </p>
              ) : (
                <div className="mt-4 grid gap-3.5 md:grid-cols-2">
                  {filteredQuickTemplates.map((tpl) => {
                    const statsParts = [
                      tpl.semesterCount ? `${tpl.semesterCount} học kỳ` : null,
                      tpl.courseCount ? `${tpl.courseCount} môn học` : null,
                      `${tpl.totalCredits} tín chỉ`,
                    ].filter(Boolean);

                    return (
                      <article
                        key={tpl.id}
                        className="flex flex-col justify-between rounded-xl border border-[#E2EDF7] bg-slate-50/40 p-4 transition hover:border-sky-300 hover:bg-sky-50/20"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-900">
                              {tpl.code}
                            </span>
                            {tpl.cohort && (
                              <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                {tpl.cohort}
                              </span>
                            )}
                            {tpl.tags?.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200/80"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>

                          <h4 className="mt-2 text-sm font-bold text-slate-900">{tpl.name}</h4>
                          <p className="mt-0.5 text-xs font-medium text-slate-600">
                            {tpl.university} · {tpl.major}
                          </p>
                          {tpl.description && (
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                              {tpl.description}
                            </p>
                          )}
                          <p className="mt-2 text-[11px] font-semibold text-sky-900 tabular-nums">
                            {statsParts.join(' · ')}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            isLoading={quickLoadingCode === tpl.code}
                            disabled={isQuickBusy}
                            onClick={() => void handleQuickPreviewTemplate(tpl)}
                            className="gap-1.5"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Xem trước & chỉnh sửa
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            isLoading={quickApplyingCode === tpl.code}
                            disabled={isQuickBusy}
                            onClick={() => void handleQuickApplyTemplate(tpl)}
                            className="gap-1.5"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Áp dụng ngay
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* MODE 3: VIEW EXISTING CURRICULUM */
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{curriculum.name}</h2>
                  {curriculum.sourceTemplateCode && (
                    <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
                      {curriculum.sourceTemplateCode}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {[curriculum.university, curriculum.major, curriculum.cohort]
                    .filter(Boolean)
                    .join(' · ') || 'Khung chương trình đào tạo cá nhân'}
                </p>

                <div className="mt-3 flex flex-wrap gap-3 text-xs tabular-nums">
                  <span className="rounded-lg bg-slate-50 px-3 py-1.5 font-medium text-slate-700 ring-1 ring-slate-200/70">
                    <strong className="text-slate-900">{curriculum.semesters.length}</strong> học kỳ
                  </span>
                  <span className="rounded-lg bg-slate-50 px-3 py-1.5 font-medium text-slate-700 ring-1 ring-slate-200/70">
                    <strong className="text-slate-900">{viewStats.passedCount}</strong> /{' '}
                    {viewStats.totalCourses} môn đã đạt
                  </span>
                  <span className="rounded-lg bg-sky-50 px-3 py-1.5 font-medium text-sky-900 ring-1 ring-sky-200/70">
                    <strong>{viewStats.earnedCredits}</strong> / {curriculum.totalRequiredCredits} tín
                    chỉ tích lũy
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setImportModalTab('template')}
                  className="gap-1.5"
                >
                  <BookTemplate className="h-3.5 w-3.5" />
                  Chọn niên giám mẫu
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setImportModalTab('file')}
                  className="gap-1.5"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  Import từ tệp
                </Button>
                <Button type="button" size="sm" onClick={startEditExisting} className="gap-1.5">
                  <Pencil className="h-3.5 w-3.5" />
                  Chỉnh sửa trực tiếp
                </Button>
              </div>
            </div>

            <div className="relative mt-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh môn học trong niên giám theo mã môn hoặc tên..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>
          </section>

          <div className="space-y-4">
            {curriculum.semesters.map((sem) => {
              const filteredGroups = sem.groups
                .map((grp) => ({
                  ...grp,
                  courses: grp.courses.filter((course) => {
                    if (!normalizedQuery) return true;
                    const target = normalizeSearchText(
                      `${course.subjectCode} ${course.courseCode || ''} ${course.name}`
                    );
                    return target.includes(normalizedQuery);
                  }),
                }))
                .filter((grp) => !normalizedQuery || grp.courses.length > 0);

              if (normalizedQuery && filteredGroups.length === 0) return null;

              const isCollapsed = collapsedSemesters.has(sem.id);

              return (
                <section
                  key={sem.id}
                  className="overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleCollapse(sem.id)}
                    className="flex w-full items-center justify-between gap-3 border-b border-[#E2EDF7] bg-slate-50/70 px-5 py-3.5 text-left transition hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2.5">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-500" />
                      )}
                      <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900 tabular-nums">
                        Kỳ {sem.semesterOrder}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">{sem.name}</h3>
                    </div>
                    <span className="text-xs font-medium text-slate-600 tabular-nums">
                      Đạt {sem.earnedCredits} / {sem.requiredCredits} TC
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-slate-100">
                      {filteredGroups.map((grp) => (
                        <div key={grp.id} className="p-4">
                          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                  grp.groupType === 'ELECTIVE'
                                    ? 'bg-violet-50 text-violet-800'
                                    : 'bg-sky-50 text-sky-800'
                                }`}
                              >
                                {grp.groupType === 'ELECTIVE' ? 'Tự chọn' : 'Bắt buộc'}
                              </span>
                              <h4 className="text-xs font-bold text-slate-800">{grp.name}</h4>
                            </div>
                            <span className="text-xs text-slate-500 tabular-nums">
                              Đạt {grp.effectiveEarnedCredits} / {grp.requiredCredits} TC
                            </span>
                          </div>

                          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-slate-200/80 bg-slate-50 text-[11px] font-semibold text-slate-500">
                                  <th className="w-24 px-3 py-2">Mã môn</th>
                                  <th className="px-3 py-2">Tên môn học</th>
                                  <th className="w-16 px-2 py-2 text-center">TC</th>
                                  <th className="w-20 px-2 py-2 text-center">LT / TH</th>
                                  <th className="w-36 px-3 py-2">Điều kiện</th>
                                  <th className="w-36 px-3 py-2">Trạng thái</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 bg-white">
                                {grp.courses.map((course) => (
                                  <tr
                                    key={course.id}
                                    id={`curriculum-course-${course.id}`}
                                    className={
                                      highlightedCourseId === course.id
                                        ? 'bg-sky-100/90 ring-2 ring-inset ring-sky-400 transition-colors duration-300'
                                        : 'transition-colors duration-300 hover:bg-slate-50/70'
                                    }
                                  >
                                    <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-700">
                                      {course.subjectCode}
                                    </td>
                                    <td className="px-3 py-2.5 font-medium text-slate-900">
                                      {course.name}
                                      {course.isConditional && (
                                        <span
                                          className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                                          title="Học phần điều kiện (*)"
                                        >
                                          * ĐK
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2 py-2.5 text-center font-semibold text-slate-800 tabular-nums">
                                      {course.credits}
                                    </td>
                                    <td className="px-2 py-2.5 text-center text-slate-500 tabular-nums">
                                      {course.theoryPeriods}/{course.practicePeriods}
                                    </td>
                                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                                      {course.prerequisites && course.prerequisites.length > 0 ? (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          {course.prerequisites.map((prereq, idx) => {
                                            const flag = resolvePrereqFlag(prereq);
                                            const typeLabel =
                                              PREREQ_TYPE_LABELS[prereq.type] || 'Điều kiện';
                                            const target =
                                              (prereq.requiredCourseId &&
                                                courseLocationMap.byId.get(
                                                  prereq.requiredCourseId
                                                )) ||
                                              courseLocationMap.byCode.get(
                                                prereq.requiredSubjectCode.trim().toLowerCase()
                                              );
                                            const courseName =
                                              target?.name ||
                                              prereq.requiredCourseName ||
                                              prereq.requiredSubjectCode;

                                            return (
                                              <button
                                                key={
                                                  prereq.id ||
                                                  `${prereq.requiredSubjectCode}-${idx}`
                                                }
                                                type="button"
                                                title={`${courseName} (${typeLabel}) — Nhấn để đi tới`}
                                                onMouseEnter={(e) => showPrereqTooltip(e, prereq)}
                                                onFocus={(e) => showPrereqTooltip(e, prereq)}
                                                onMouseLeave={() => setHoveredPrereq(null)}
                                                onBlur={() => setHoveredPrereq(null)}
                                                onClick={() => handleJumpToPrerequisite(prereq)}
                                                className="inline-flex cursor-pointer items-center rounded-md border border-sky-200/80 bg-sky-50/70 px-1.5 py-0.5 font-mono text-[11px] font-medium text-sky-800 transition hover:border-sky-400 hover:bg-sky-100 hover:text-sky-950 focus:outline-none focus:ring-2 focus:ring-sky-400"
                                              >
                                                {prereq.requiredSubjectCode}({flag})
                                              </button>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        course.prerequisiteExpression || '—'
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5">
                                      {course.isPassed ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                          <CheckCircle2 className="h-3 w-3" />
                                          Đạt
                                          {course.bestResult?.finalScore10 != null
                                            ? ` (${course.bestResult.finalScore10})`
                                            : ''}
                                        </span>
                                      ) : course.currentStatus === 'IN_PROGRESS' ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                                          <Clock className="h-3 w-3" />
                                          Đang học
                                        </span>
                                      ) : course.currentStatus === 'PLANNED' ? (
                                        <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                          Đã xếp kỳ
                                        </span>
                                      ) : course.currentStatus === 'FAILED' ? (
                                        <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                          Chưa đạt
                                        </span>
                                      ) : (
                                        <span className="text-[11px] text-slate-400">Chưa học</span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
      {hoveredPrereq && (
        <div
          role="tooltip"
          style={{ left: hoveredPrereq.x, top: hoveredPrereq.y }}
          className={`pointer-events-none fixed z-50 max-w-xs -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-left text-white shadow-lg ring-1 ring-white/10 ${
            hoveredPrereq.placement === 'top' ? '-translate-y-full' : ''
          }`}
        >
          <p className="text-xs font-semibold leading-snug text-white">
            {hoveredPrereq.name}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">
            {hoveredPrereq.code} · {hoveredPrereq.meta}
          </p>
        </div>
      )}
    </div>
  );
};
