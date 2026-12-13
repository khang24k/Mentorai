import React, { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Calculator,
  CheckCircle2,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { academicApi, AcademicCourse } from '../api/academicApi';
import { aiApi } from '../api/aiApi';
import { AiErrorBanner } from '../components/ai/AiErrorBanner';
import { Button } from '../components/common/Button';
import { AppLayout } from '../components/layout/AppLayout';
import type {
  AiMaterialQuizResponse,
  AiMaterialSummaryResponse,
  CourseGradesData,
  CourseMaterialItem,
  GradeComponent,
  GradeScaleRule,
} from '../types';
import { normalizeSearchText } from '../utils/academicHelpers';
import { getApiErrorMessage } from '../utils/errorHandler';

const COURSE_STATUS_META: Record<string, { label: string; className: string }> = {
  PLANNED: { label: 'Dự kiến', className: 'bg-slate-100 text-slate-700' },
  IN_PROGRESS: { label: 'Đang học', className: 'bg-sky-50 text-sky-800' },
  PASSED: { label: 'Đạt', className: 'bg-emerald-50 text-emerald-700' },
  FAILED: { label: 'Chưa đạt', className: 'bg-rose-50 text-rose-700' },
  WITHDRAWN: { label: 'Đã rút', className: 'bg-slate-100 text-slate-500' },
};

const DEFAULT_GRADING_SCALE: GradeScaleRule[] = [
  { minScore10: 9.0, maxScore10: 10.0, letterGrade: 'A+', gpa4: 4.0, isPass: true },
  { minScore10: 8.5, maxScore10: 8.9, letterGrade: 'A', gpa4: 3.8, isPass: true },
  { minScore10: 8.0, maxScore10: 8.4, letterGrade: 'B+', gpa4: 3.5, isPass: true },
  { minScore10: 7.0, maxScore10: 7.9, letterGrade: 'B', gpa4: 3.0, isPass: true },
  { minScore10: 6.0, maxScore10: 6.9, letterGrade: 'C+', gpa4: 2.5, isPass: true },
  { minScore10: 5.5, maxScore10: 5.9, letterGrade: 'C', gpa4: 2.0, isPass: true },
  { minScore10: 5.0, maxScore10: 5.4, letterGrade: 'D+', gpa4: 1.5, isPass: true },
  { minScore10: 4.0, maxScore10: 4.9, letterGrade: 'D', gpa4: 1.0, isPass: true },
  { minScore10: 0.0, maxScore10: 3.9, letterGrade: 'F', gpa4: 0.0, isPass: false },
];

interface EditableGradeRow {
  clientKey: string;
  name: string;
  scores: string[];
  isFinalExam: boolean;
}

interface CalculatedGradePreview {
  finalScore10: number;
  finalScore4: number;
  letterGrade: string;
  isPass: boolean;
  detail: string;
}

let rowKeyCounter = 0;
const nextRowKey = () => `grade-row-${++rowKeyCounter}`;

const isSingleScoreRow = (row: Pick<EditableGradeRow, 'name' | 'isFinalExam'>): boolean => {
  const normalized = normalizeSearchText(row.name);
  return Boolean(
    row.isFinalExam ||
      normalized.includes('giua ky') ||
      normalized.includes('giua ki') ||
      normalized === 'gk' ||
      normalized.includes('cuoi ky') ||
      normalized.includes('cuoi ki') ||
      normalized === 'ck'
  );
};

const buildDefaultRows = (): EditableGradeRow[] => [
  { clientKey: nextRowKey(), name: 'Thường kỳ', scores: [''], isFinalExam: false },
  { clientKey: nextRowKey(), name: 'Thực hành', scores: [''], isFinalExam: false },
  { clientKey: nextRowKey(), name: 'Giữa kỳ', scores: [''], isFinalExam: false },
  { clientKey: nextRowKey(), name: 'Cuối kỳ', scores: [''], isFinalExam: true },
];

const componentsToRows = (components: GradeComponent[] | undefined): EditableGradeRow[] => {
  if (components && components.length > 0) {
    return components.map((comp) => {
      const initialScores =
        comp.scores && comp.scores.length > 0
          ? comp.scores.map((s) => String(s))
          : comp.score != null
            ? [String(comp.score)]
            : [''];
      const isFinalExam = Boolean(comp.isFinalExam);
      const singleScoreOnly = isSingleScoreRow({ name: comp.name, isFinalExam });
      return {
        clientKey: nextRowKey(),
        name: comp.name,
        scores: singleScoreOnly ? [initialScores[0] ?? ''] : initialScores,
        isFinalExam,
      };
    });
  }
  return buildDefaultRows();
};

const roundTo1 = (value: number): number => Math.round(value * 10) / 10;

const average = (values: number[]): number =>
  values.reduce((sum, val) => sum + val, 0) / values.length;

const formatCreditNumber = (value: number): string => String(Number(value.toFixed(2)));

const convertScore10 = (score10: number, scale: GradeScaleRule[]) => {
  const clamped = Math.max(0, Math.min(10, score10));
  const roundedScore10 = roundTo1(clamped);
  const sortedScale = (scale.length > 0 ? scale : DEFAULT_GRADING_SCALE)
    .slice()
    .sort((a, b) => b.minScore10 - a.minScore10);

  for (const rule of sortedScale) {
    if (roundedScore10 >= rule.minScore10) {
      return {
        finalScore10: roundedScore10,
        finalScore4: rule.gpa4,
        letterGrade: rule.letterGrade,
        isPass: rule.isPass,
      };
    }
  }

  return {
    finalScore10: roundedScore10,
    finalScore4: 0,
    letterGrade: 'F',
    isPass: false,
  };
};

const getApiErrorCode = (err: unknown): string | undefined =>
  (err as { response?: { data?: { error?: { code?: string } } } } | null)?.response?.data?.error
    ?.code;

const fileKey = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;

export const SubjectDetailPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [course, setCourse] = useState<AcademicCourse | null>(null);
  const [gradingScale, setGradingScale] = useState<GradeScaleRule[]>(DEFAULT_GRADING_SCALE);
  const [gradeRows, setGradeRows] = useState<EditableGradeRow[]>([]);
  const [finalScoreInput, setFinalScoreInput] = useState('');
  const [calculatedPreview, setCalculatedPreview] = useState<CalculatedGradePreview | null>(null);
  const [materials, setMaterials] = useState<CourseMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Upload / Note state
  const [uploadMode, setUploadMode] = useState<'FILE' | 'NOTE'>('FILE');
  const [matTitle, setMatTitle] = useState('');
  const [matFiles, setMatFiles] = useState<File[]>([]);
  const [matNoteContent, setMatNoteContent] = useState('');
  const [uploadingMat, setUploadingMat] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // AI Summarize & Quiz state
  const [aiLoadingMatId, setAiLoadingMatId] = useState<string | null>(null);
  const [aiLoadingType, setAiLoadingType] = useState<'summary' | 'quiz' | null>(null);
  const [summaryResult, setSummaryResult] = useState<AiMaterialSummaryResponse | null>(null);
  const [quizResult, setQuizResult] = useState<AiMaterialQuizResponse | null>(null);
  const [aiError, setAiError] = useState<{
    action: 'summary' | 'quiz';
    materialId: string;
    code?: string;
    message: string;
  } | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  const syncGradesState = useCallback(
    (loadedCourse: AcademicCourse | null, gradesData: CourseGradesData | null) => {
      setCourse(loadedCourse);
      if (gradesData?.gradingScale && gradesData.gradingScale.length > 0) {
        setGradingScale(gradesData.gradingScale);
      }
      setGradeRows(componentsToRows(gradesData?.components));
      setFinalScoreInput(
        loadedCourse?.finalScore10 != null ? String(loadedCourse.finalScore10) : ''
      );
      setCalculatedPreview(null);
    },
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [courseRes, gradesRes, materialsRes] = await Promise.all([
        academicApi.getCourse(id),
        academicApi.getGrades(id).catch(() => ({ data: null as CourseGradesData | null })),
        academicApi.getCourseMaterials(id).catch(() => ({ data: [] as CourseMaterialItem[] })),
      ]);
      syncGradesState(courseRes.data || null, gradesRes.data || null);
      setMaterials(materialsRes.data || []);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không tải được dữ liệu môn học.'));
    } finally {
      setLoading(false);
    }
  }, [id, syncGradesState]);

  useEffect(() => {
    if (id) void load();
  }, [id, load]);

  const updateRowName = (clientKey: string, name: string) => {
    setError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey) return row;
        const singleScoreOnly = isSingleScoreRow({ name, isFinalExam: row.isFinalExam });
        return {
          ...row,
          name,
          scores: singleScoreOnly ? [row.scores[0] ?? ''] : row.scores,
        };
      })
    );
  };

  const updateScoreSlot = (clientKey: string, scoreIdx: number, value: string) => {
    setError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey) return row;
        const nextScores = row.scores.map((s, idx) => (idx === scoreIdx ? value : s));
        return { ...row, scores: nextScores };
      })
    );
  };

  const addScoreSlot = (clientKey: string) => {
    setError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey || isSingleScoreRow(row)) return row;
        return { ...row, scores: [...row.scores, ''] };
      })
    );
  };

  const removeScoreSlot = (clientKey: string, scoreIdx: number) => {
    setError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey || row.scores.length <= 1) return row;
        return { ...row, scores: row.scores.filter((_, idx) => idx !== scoreIdx) };
      })
    );
  };

  const addGradeRow = () => {
    setError('');
    setCalculatedPreview(null);
    setGradeRows((prev) => [
      ...prev,
      {
        clientKey: nextRowKey(),
        name: `Cột điểm ${prev.length + 1}`,
        scores: [''],
        isFinalExam: false,
      },
    ]);
  };

  const removeGradeRow = (clientKey: string) => {
    setError('');
    setCalculatedPreview(null);
    setGradeRows((prev) => (prev.length > 1 ? prev.filter((r) => r.clientKey !== clientKey) : prev));
  };

  const theoryPeriods = Math.max(0, Number(course?.theoryPeriods || 0));
  const practicePeriods = Math.max(0, Number(course?.practicePeriods || 0));
  const theoryCredits = theoryPeriods / 15;
  const practiceCredits = practicePeriods / 30;

  const handleCalculateGrades = () => {
    setError('');

    const tkScores: number[] = [];
    const thScores: number[] = [];
    const gkScores: number[] = [];
    const ckScores: number[] = [];

    for (let i = 0; i < gradeRows.length; i++) {
      const row = gradeRows[i];
      const name = row.name.trim() || `Cột điểm ${i + 1}`;
      const normalizedName = normalizeSearchText(name);

      const parsedScores: number[] = [];
      for (const rawScore of row.scores) {
        const trimmed = rawScore.trim();
        if (trimmed === '') continue;
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0 || num > 10) {
          setError(`Điểm trong cột "${name}" phải nằm trong khoảng từ 0 đến 10.`);
          return;
        }
        parsedScores.push(num);
      }

      if (parsedScores.length === 0) continue;

      if (
        normalizedName.includes('thuong ky') ||
        normalizedName.includes('thuong ki') ||
        normalizedName === 'tk'
      ) {
        tkScores.push(...parsedScores);
      } else if (normalizedName.includes('thuc hanh') || normalizedName === 'th') {
        thScores.push(...parsedScores);
      } else if (
        normalizedName.includes('giua ky') ||
        normalizedName.includes('giua ki') ||
        normalizedName === 'gk'
      ) {
        gkScores.push(...parsedScores);
      } else if (
        normalizedName.includes('cuoi ky') ||
        normalizedName.includes('cuoi ki') ||
        normalizedName === 'ck' ||
        row.isFinalExam
      ) {
        ckScores.push(...parsedScores);
      }
    }

    const isIntegrated = theoryCredits > 0 && practiceCredits > 0;
    const isPracticeOnly =
      (practiceCredits > 0 && theoryCredits === 0) ||
      (theoryCredits === 0 &&
        practiceCredits === 0 &&
        thScores.length > 0 &&
        tkScores.length === 0 &&
        gkScores.length === 0 &&
        ckScores.length === 0);

    let rawFinalScore10 = 0;
    let detail = '';

    if (isIntegrated) {
      const missing: string[] = [];
      if (tkScores.length === 0) missing.push('Thường kỳ');
      if (thScores.length === 0) missing.push('Thực hành');
      if (gkScores.length === 0) missing.push('Giữa kỳ');
      if (ckScores.length === 0) missing.push('Cuối kỳ');

      if (missing.length > 0) {
        setError(
          `Môn tích hợp cần nhập đủ điểm các cột: ${missing.join(', ')} để tính điểm.`
        );
        return;
      }

      const theoryScore = roundTo1(
        0.5 * average(ckScores) + 0.3 * average(gkScores) + 0.2 * average(tkScores)
      );
      const practiceScore = average(thScores);
      rawFinalScore10 = roundTo1(
        (practiceScore * practiceCredits + theoryScore * theoryCredits) /
          (practiceCredits + theoryCredits)
      );
      detail = `Môn tích hợp (${formatCreditNumber(theoryCredits)} TC LT + ${formatCreditNumber(practiceCredits)} TC TH): Điểm LT = ${theoryScore}, Điểm TH = ${Math.round(practiceScore * 100) / 100} → Tổng kết = ${rawFinalScore10}`;
    } else if (isPracticeOnly) {
      if (thScores.length === 0) {
        setError('Môn thực hành cần nhập ít nhất một đầu điểm trong cột Thực hành.');
        return;
      }

      rawFinalScore10 = roundTo1(average(thScores));
      detail = `Môn thực hành (trung bình ${thScores.length} đầu điểm TH) → Tổng kết = ${rawFinalScore10}`;
    } else {
      const missing: string[] = [];
      if (tkScores.length === 0) missing.push('Thường kỳ');
      if (gkScores.length === 0) missing.push('Giữa kỳ');
      if (ckScores.length === 0) missing.push('Cuối kỳ');

      if (missing.length > 0) {
        setError(
          `Môn lý thuyết cần nhập đủ điểm các cột: ${missing.join(', ')} để tính điểm.`
        );
        return;
      }

      rawFinalScore10 = roundTo1(
        0.5 * average(ckScores) + 0.3 * average(gkScores) + 0.2 * average(tkScores)
      );
      detail = `Môn lý thuyết (20% TB Thường kỳ + 30% Giữa kỳ + 50% Cuối kỳ) → Tổng kết = ${rawFinalScore10}`;
    }

    const converted = convertScore10(rawFinalScore10, gradingScale);
    setFinalScoreInput(String(converted.finalScore10));
    setCalculatedPreview({ ...converted, detail });
  };

  const handleSaveGrades = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    const normalizedComponents: Array<{
      name: string;
      weightPercent: number;
      scores: number[];
      isFinalExam: boolean;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < gradeRows.length; i++) {
      const row = gradeRows[i];
      const name = row.name.trim();
      if (!name) {
        setError(`Vui lòng nhập tên cho cột điểm thứ ${i + 1}.`);
        return;
      }

      const parsedScores: number[] = [];
      for (const rawScore of row.scores) {
        const trimmed = rawScore.trim();
        if (trimmed === '') continue;
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0 || num > 10) {
          setError(`Điểm trong cột "${name}" phải nằm trong khoảng từ 0 đến 10.`);
          return;
        }
        parsedScores.push(Math.round(num * 100) / 100);
      }

      normalizedComponents.push({
        name,
        weightPercent: 0,
        scores: parsedScores,
        isFinalExam: row.isFinalExam,
        sortOrder: i + 1,
      });
    }

    const trimmedFinal = finalScoreInput.trim();
    let manualFinalScore10: number | null = null;
    if (trimmedFinal !== '') {
      const parsedFinal = Number(trimmedFinal);
      if (!Number.isFinite(parsedFinal) || parsedFinal < 0 || parsedFinal > 10) {
        setError('Điểm tổng kết (hệ 10) phải nằm trong khoảng từ 0 đến 10.');
        return;
      }
      manualFinalScore10 = Math.round(parsedFinal * 100) / 100;
    }

    setSaving(true);
    try {
      await academicApi.updateGrades(id, {
        components: normalizedComponents,
        manualFinalScore10,
      });
      const [courseRes, gradesRes] = await Promise.all([
        academicApi.getCourse(id),
        academicApi.getGrades(id).catch(() => ({ data: null as CourseGradesData | null })),
      ]);
      syncGradesState(courseRes.data || null, gradesRes.data || null);
      toast.success('Đã lưu kết quả môn học.');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không lưu được kết quả môn học.'));
    } finally {
      setSaving(false);
    }
  };

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files || []);
    if (picked.length === 0) return;
    setMatFiles((prev) => {
      const existingKeys = new Set(prev.map(fileKey));
      const merged = [...prev];
      for (const file of picked) {
        const key = fileKey(file);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          merged.push(file);
        }
      }
      return merged;
    });
    event.target.value = '';
  };

  const removeSelectedFile = (key: string) => {
    setMatFiles((prev) => prev.filter((f) => fileKey(f) !== key));
  };

  const handleAddMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;

    setUploadingMat(true);
    try {
      if (uploadMode === 'FILE') {
        if (matFiles.length === 0) {
          toast.error('Vui lòng chọn ít nhất một tệp tài liệu (PDF, DOCX, TXT...).');
          return;
        }

        const results = await Promise.allSettled(
          matFiles.map((file) => {
            const form = new FormData();
            form.append('file', file);
            return academicApi.createCourseMaterialFile(id, form);
          })
        );

        const failedFiles: File[] = [];
        let firstErrorMessage = '';
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            failedFiles.push(matFiles[index]);
            if (!firstErrorMessage) {
              firstErrorMessage = getApiErrorMessage(result.reason, 'Không tải lên được tệp.');
            }
          }
        });

        const successCount = matFiles.length - failedFiles.length;
        if (successCount > 0) {
          toast.success(
            successCount === 1
              ? 'Đã tải lên 1 tài liệu môn học.'
              : `Đã tải lên ${successCount} tài liệu môn học.`
          );
        }
        if (failedFiles.length > 0) {
          toast.error(`${failedFiles.length} tệp tải lên thất bại: ${firstErrorMessage}`);
        }

        setMatFiles(failedFiles);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      } else {
        if (!matTitle.trim() || !matNoteContent.trim()) {
          toast.error('Vui lòng nhập đầy đủ tiêu đề và nội dung ghi chú.');
          return;
        }
        await academicApi.createCourseMaterialNoteOrLink(id, {
          title: matTitle.trim(),
          materialType: 'NOTE',
          category: 'NOTE',
          content: matNoteContent.trim(),
        });
        toast.success('Đã lưu ghi chú môn học.');
        setMatTitle('');
        setMatNoteContent('');
      }

      const refreshed = await academicApi.getCourseMaterials(id);
      setMaterials(refreshed.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thêm được tài liệu.'));
    } finally {
      setUploadingMat(false);
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    try {
      await academicApi.deleteMaterial(materialId);
      setMaterials((prev) => prev.filter((m) => m.id !== materialId));
      if (summaryResult?.materialId === materialId) setSummaryResult(null);
      if (quizResult?.materialId === materialId) setQuizResult(null);
      toast.success('Đã xóa tài liệu.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không xóa được tài liệu.'));
    }
  };

  const handleSummarizeMaterial = async (materialId: string) => {
    setAiLoadingMatId(materialId);
    setAiLoadingType('summary');
    setQuizResult(null);
    setAiError(null);
    try {
      const res = await aiApi.summarizeMaterial(materialId, { length: 'medium', language: 'vi' });
      setSummaryResult(res.data || null);
      toast.success('AI đã tóm tắt tài liệu xong.');
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể tóm tắt tài liệu này.');
      setAiError({
        action: 'summary',
        materialId,
        code: getApiErrorCode(err),
        message: errMsg,
      });
      toast.error(errMsg, { duration: 5000 });
    } finally {
      setAiLoadingMatId(null);
      setAiLoadingType(null);
    }
  };

  const handleGenerateQuiz = async (materialId: string) => {
    setAiLoadingMatId(materialId);
    setAiLoadingType('quiz');
    setSummaryResult(null);
    setAiError(null);
    setSelectedAnswers({});
    setFlippedCards({});
    try {
      const res = await aiApi.generateMaterialQuizzes(materialId, {
        questionCount: 5,
        quizType: 'MIXED',
        difficulty: 'MEDIUM',
      });
      setQuizResult(res.data || null);
      toast.success('AI đã tạo bộ câu hỏi ôn tập!');
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể tạo câu hỏi từ tài liệu này.');
      setAiError({
        action: 'quiz',
        materialId,
        code: getApiErrorCode(err),
        message: errMsg,
      });
      toast.error(errMsg, { duration: 5000 });
    } finally {
      setAiLoadingMatId(null);
      setAiLoadingType(null);
    }
  };

  const courseStatusMeta = course
    ? COURSE_STATUS_META[course.status] || {
        label: course.status,
        className: 'bg-slate-100 text-slate-700',
      }
    : null;

  const displayScore10 = calculatedPreview
    ? calculatedPreview.finalScore10
    : course?.finalScore10 ?? null;
  const displayScore4 = calculatedPreview
    ? calculatedPreview.finalScore4
    : course?.finalScore4 ?? null;
  const displayLetter = calculatedPreview
    ? calculatedPreview.letterGrade
    : course?.letterGrade ?? null;
  const displayPass = calculatedPreview ? calculatedPreview.isPass : course?.isPass ?? null;

  const courseCreditSplitLabel =
    theoryCredits > 0 && practiceCredits > 0
      ? `Tích hợp · ${formatCreditNumber(theoryCredits)} TC LT (${theoryPeriods} tiết) + ${formatCreditNumber(practiceCredits)} TC TH (${practicePeriods} tiết)`
      : practiceCredits > 0
        ? `Thực hành · ${formatCreditNumber(practiceCredits)} TC TH (${practicePeriods} tiết)`
        : theoryCredits > 0
          ? `Lý thuyết · ${formatCreditNumber(theoryCredits)} TC LT (${theoryPeriods} tiết)`
          : null;

  return (
    <AppLayout>
      <div className="mx-auto max-w-5xl space-y-6 pb-10">
        <Link to="/subjects" className="inline-block text-sm font-medium text-sky-800 hover:underline">
          ← Danh sách môn học
        </Link>

        {loading ? (
          <p className="rounded-xl bg-white p-8 text-center text-slate-500">Đang tải…</p>
        ) : error && !course ? (
          <p role="alert" className="rounded-xl bg-red-50 p-5 text-red-700">
            {error}
          </p>
        ) : (
          course && (
            <>
              <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xs">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {course.subjectCode || 'Mã môn chưa có'} · {course.semester?.name || 'Học kỳ'}
                  </p>
                  <h1 className="mt-1 text-2xl font-bold text-slate-900">{course.name}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                    <span>{course.credits} tín chỉ</span>
                    <span>·</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${courseStatusMeta?.className}`}
                    >
                      {courseStatusMeta?.label}
                    </span>
                    <span>·</span>
                    <span>
                      Điểm tổng kết: <strong className="text-slate-900">{course.finalScore10 ?? '—'}</strong> / 10{' '}
                      {course.letterGrade ? `(${course.letterGrade})` : ''}
                    </span>
                  </div>
                </div>

                <Link
                  to={`/ai-chat?tab=chat&courseId=${course.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-900"
                >
                  <Bot className="h-4 w-4" />
                  Đặt câu hỏi
                </Link>
              </header>

              {/* Kết quả môn học */}
              <section className="rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">Kết quả môn học</h2>
                  {courseCreditSplitLabel && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 tabular-nums">
                      {courseCreditSplitLabel}
                    </span>
                  )}
                </div>

                {error && (
                  <p role="alert" className="my-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                    {error}
                  </p>
                )}

                <form onSubmit={handleSaveGrades} className="mt-4 space-y-4">
                  <div className="overflow-x-auto rounded-xl border border-slate-200/90">
                    <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50 text-[11px] font-semibold text-slate-500">
                          <th className="w-56 px-3 py-2.5">Cột điểm</th>
                          <th className="px-3 py-2.5">Các đầu điểm (hệ 10)</th>
                          <th className="w-12 px-2 py-2.5"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {gradeRows.map((row) => {
                          const singleScoreOnly = isSingleScoreRow(row);
                          const visibleScores = singleScoreOnly ? [row.scores[0] ?? ''] : row.scores;
                          const canRemoveSlot = !singleScoreOnly && visibleScores.length > 1;

                          return (
                            <tr key={row.clientKey} className="align-top hover:bg-slate-50/50">
                              <td className="px-3 py-2.5">
                                <input
                                  aria-label="Tên cột điểm"
                                  value={row.name}
                                  onChange={(e) => updateRowName(row.clientKey, e.target.value)}
                                  placeholder="VD: Thường kỳ, Giữa kỳ..."
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {visibleScores.map((scoreVal, scoreIdx) => (
                                    <div
                                      key={`${row.clientKey}-s-${scoreIdx}`}
                                      className="inline-flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-sky-500"
                                    >
                                      <input
                                        aria-label={`Điểm ${row.name} #${scoreIdx + 1}`}
                                        type="number"
                                        min="0"
                                        max="10"
                                        step="0.01"
                                        value={scoreVal}
                                        onChange={(e) =>
                                          updateScoreSlot(row.clientKey, scoreIdx, e.target.value)
                                        }
                                        placeholder="—"
                                        className={`w-16 bg-transparent px-2 py-1.5 text-center text-xs font-semibold text-slate-900 tabular-nums focus:outline-none ${
                                          canRemoveSlot ? 'rounded-l-lg' : 'rounded-lg'
                                        }`}
                                      />
                                      {canRemoveSlot && (
                                        <button
                                          type="button"
                                          onClick={() => removeScoreSlot(row.clientKey, scoreIdx)}
                                          title="Xóa đầu điểm"
                                          aria-label={`Xóa đầu điểm ${scoreIdx + 1}`}
                                          className="rounded-r-lg px-1.5 py-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                        >
                                          <X className="h-3 w-3" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  {!singleScoreOnly && (
                                    <button
                                      type="button"
                                      onClick={() => addScoreSlot(row.clientKey)}
                                      title="Thêm đầu điểm"
                                      aria-label={`Thêm đầu điểm cho ${row.name}`}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-dashed border-sky-300 bg-sky-50/60 text-sky-800 transition hover:bg-sky-100"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="px-2 py-2.5 text-center">
                                <button
                                  type="button"
                                  disabled={gradeRows.length <= 1}
                                  onClick={() => removeGradeRow(row.clientKey)}
                                  title="Xóa cột điểm"
                                  className="rounded-md p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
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

                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <button
                      type="button"
                      onClick={addGradeRow}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-sky-300 bg-sky-50/50 px-2.5 py-1.5 text-xs font-semibold text-sky-900 transition hover:bg-sky-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Thêm cột điểm
                    </button>

                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-40">
                        <label
                          htmlFor="final-score-10"
                          className="mb-1 block text-[11px] font-medium text-slate-600"
                        >
                          Điểm tổng kết (hệ 10)
                        </label>
                        <input
                          id="final-score-10"
                          aria-label="Điểm tổng kết (hệ 10)"
                          type="number"
                          min="0"
                          max="10"
                          step="0.01"
                          value={finalScoreInput}
                          onChange={(e) => {
                            setError('');
                            setCalculatedPreview(null);
                            setFinalScoreInput(e.target.value);
                          }}
                          placeholder="VD: 8.5"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-sky-500 focus:outline-none"
                        />
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        onClick={handleCalculateGrades}
                        className="gap-1.5"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        Tính điểm
                      </Button>

                      <Button type="submit" size="sm" isLoading={saving} className="gap-1.5">
                        <Save className="h-3.5 w-3.5" />
                        Lưu
                      </Button>
                    </div>
                  </div>
                </form>

                {calculatedPreview && (
                  <p className="mt-3 text-xs font-medium text-sky-800">
                    {calculatedPreview.detail} (nhấn &ldquo;Lưu&rdquo; để cập nhật chính thức).
                  </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50/80 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-slate-500">Điểm hệ 10</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                      {displayScore10 ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-slate-500">Điểm hệ 4</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                      {displayScore4 ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-slate-500">Điểm chữ</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900">
                      {displayLetter || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-slate-500">Trạng thái</p>
                    <p className="mt-0.5 text-sm font-bold">
                      {displayScore10 == null ? (
                        <span className="text-slate-500">Chưa có điểm</span>
                      ) : displayPass ? (
                        <span className="text-emerald-700">Đạt</span>
                      ) : (
                        <span className="text-rose-700">Chưa đạt</span>
                      )}
                    </p>
                  </div>
                </div>
              </section>

              {/* Tài liệu môn học */}
              <section className="space-y-4 rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <BookOpen className="h-4 w-4 text-sky-700" />
                    Tài liệu môn học
                  </h2>
                </div>

                {/* Form thêm tài liệu */}
                <form
                  onSubmit={handleAddMaterial}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setUploadMode('FILE')}
                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                          uploadMode === 'FILE'
                            ? 'bg-sky-800 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tải tệp (PDF/DOCX/TXT)
                      </button>
                      <button
                        type="button"
                        onClick={() => setUploadMode('NOTE')}
                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                          uploadMode === 'NOTE'
                            ? 'bg-sky-800 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Ghi chú văn bản
                      </button>
                    </div>
                  </div>

                  {uploadMode === 'FILE' ? (
                    <div className="space-y-2.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.txt,.md"
                        onChange={handleFilesSelected}
                        className="w-full text-xs text-slate-600 file:mr-2.5 file:cursor-pointer file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sky-800 hover:file:bg-sky-100"
                      />

                      {matFiles.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {matFiles.map((file) => {
                            const key = fileKey(file);
                            return (
                              <span
                                key={key}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                              >
                                <FileText className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                                <span className="max-w-[220px] truncate">{file.name}</span>
                                <button
                                  type="button"
                                  onClick={() => removeSelectedFile(key)}
                                  aria-label={`Bỏ chọn ${file.name}`}
                                  className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <input
                        value={matTitle}
                        onChange={(e) => setMatTitle(e.target.value)}
                        placeholder="Tiêu đề"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                      />
                      <textarea
                        rows={4}
                        value={matNoteContent}
                        onChange={(e) => setMatNoteContent(e.target.value)}
                        placeholder="Nội dung"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <Button type="submit" size="sm" isLoading={uploadingMat} className="gap-1.5">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadMode === 'FILE'
                      ? matFiles.length > 1
                        ? `Tải lên ${matFiles.length} tài liệu`
                        : 'Tải lên tài liệu'
                      : 'Lưu ghi chú'}
                  </Button>
                </form>

                {/* Danh sách tài liệu */}
                {materials.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                    Môn học này chưa có tài liệu nào. Hãy tải tệp hoặc lưu ghi chú ở trên để sử dụng AI Tóm tắt &amp; Tạo Quiz.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {materials.map((mat) => {
                      const loadingThis = aiLoadingMatId === mat.id;
                      return (
                        <div
                          key={mat.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <FileText className="h-4 w-4 shrink-0 text-sky-700" />
                              <span className="truncate text-xs font-bold text-slate-900">
                                {mat.title}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                {mat.materialType}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  mat.hasExtractedText
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {mat.hasExtractedText ? 'Sẵn sàng cho AI' : 'Chưa có text'}
                              </span>
                            </div>
                            {mat.previewText && (
                              <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                                {mat.previewText}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!mat.hasExtractedText || loadingThis}
                              onClick={() => void handleSummarizeMaterial(mat.id)}
                              className="gap-1 text-xs"
                            >
                              {loadingThis && aiLoadingType === 'summary' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                              )}
                              Tóm tắt AI
                            </Button>

                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={!mat.hasExtractedText || loadingThis}
                              onClick={() => void handleGenerateQuiz(mat.id)}
                              className="gap-1 text-xs"
                            >
                              {loadingThis && aiLoadingType === 'quiz' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <HelpCircle className="h-3.5 w-3.5" />
                              )}
                              Tạo Quiz
                            </Button>

                            <button
                              type="button"
                              onClick={() => void handleDeleteMaterial(mat.id)}
                              title="Xóa tài liệu"
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Lỗi AI Tóm tắt / Tạo Quiz */}
                {aiError && (
                  <AiErrorBanner
                    title={
                      aiError.action === 'summary'
                        ? 'Không thể tóm tắt tài liệu bằng AI'
                        : 'Không thể tạo câu hỏi ôn tập bằng AI'
                    }
                    code={aiError.code}
                    message={aiError.message}
                    onRetry={() => {
                      if (aiError.action === 'summary') {
                        void handleSummarizeMaterial(aiError.materialId);
                      } else {
                        void handleGenerateQuiz(aiError.materialId);
                      }
                    }}
                    onDismiss={() => setAiError(null)}
                  />
                )}

                {/* Kết quả Tóm tắt AI */}
                {summaryResult && (
                  <div className="space-y-3 rounded-2xl border border-sky-200 bg-sky-50/40 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-sky-950">
                        <Sparkles className="h-4 w-4 text-sky-700" />
                        Tóm tắt AI: {summaryResult.title}
                      </h3>
                      {summaryResult.cached && (
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-sky-800 ring-1 ring-sky-200">
                          Từ bộ nhớ đệm
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-6 text-slate-700">
                      {summaryResult.summary.overview}
                    </p>

                    {summaryResult.summary.keyTakeaways.length > 0 && (
                      <div className="rounded-xl bg-white p-3.5 ring-1 ring-sky-100">
                        <h4 className="text-xs font-bold text-slate-900">Ý chính cần nhớ</h4>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700">
                          {summaryResult.summary.keyTakeaways.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {summaryResult.summary.sections.length > 0 && (
                      <div className="grid gap-3 md:grid-cols-2">
                        {summaryResult.summary.sections.map((sec, i) => (
                          <div key={i} className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200/80">
                            <h4 className="text-xs font-bold text-slate-900">{sec.heading}</h4>
                            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
                              {sec.bullets.map((b, bi) => (
                                <li key={bi}>{b}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                    {summaryResult.summary.keyTerms.length > 0 && (
                      <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200/80">
                        <h4 className="text-xs font-bold text-slate-900">Thuật ngữ trọng tâm</h4>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {summaryResult.summary.keyTerms.map((kt, i) => (
                            <div key={i} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                              <span className="font-bold text-sky-900">{kt.term}: </span>
                              <span className="text-slate-600">{kt.definition}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Kết quả Quiz & Flashcard */}
                {quizResult && (
                  <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-indigo-950">
                        <HelpCircle className="h-4 w-4 text-indigo-700" />
                        Bộ câu hỏi ôn tập: {quizResult.title}
                      </h3>
                      <span className="text-xs font-semibold text-indigo-900 tabular-nums">
                        Đã trả lời: {Object.keys(selectedAnswers).length}/
                        {quizResult.quiz.multipleChoice.length}
                      </span>
                    </div>

                    {quizResult.quiz.multipleChoice.length > 0 && (
                      <div className="space-y-3">
                        {quizResult.quiz.multipleChoice.map((q, qIdx) => {
                          const chosen = selectedAnswers[qIdx];
                          const answered = chosen !== undefined;
                          const isCorrect = chosen === q.correctOptionIndex;

                          return (
                            <div
                              key={qIdx}
                              className="space-y-2.5 rounded-xl bg-white p-4 ring-1 ring-indigo-100"
                            >
                              <p className="text-xs font-bold text-slate-900">
                                Câu {qIdx + 1}: {q.question}
                              </p>
                              <div className="grid gap-1.5 sm:grid-cols-2">
                                {q.options.map((opt, oIdx) => {
                                  const isPicked = chosen === oIdx;
                                  const isRightOption = oIdx === q.correctOptionIndex;
                                  let btnStyle =
                                    'border-slate-200 bg-slate-50 text-slate-700 hover:bg-indigo-50';
                                  if (answered) {
                                    if (isRightOption) {
                                      btnStyle =
                                        'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                                    } else if (isPicked) {
                                      btnStyle = 'border-rose-400 bg-rose-50 text-rose-900';
                                    }
                                  }

                                  return (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      onClick={() =>
                                        setSelectedAnswers((prev) => ({
                                          ...prev,
                                          [qIdx]: oIdx,
                                        }))
                                      }
                                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${btnStyle}`}
                                    >
                                      <span className="font-bold">
                                        {String.fromCharCode(65 + oIdx)}.
                                      </span>
                                      <span className="flex-1">{opt}</span>
                                      {answered && isRightOption && (
                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                      )}
                                      {answered && isPicked && !isRightOption && (
                                        <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                              {answered && (
                                <p
                                  className={`rounded-lg px-3 py-2 text-[11px] ${
                                    isCorrect
                                      ? 'bg-emerald-50 text-emerald-900'
                                      : 'bg-amber-50 text-amber-900'
                                  }`}
                                >
                                  <strong>Giải thích:</strong> {q.explanation}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {quizResult.quiz.flashcards.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-bold text-indigo-950">
                          Flashcards ôn tập (bấm để lật thẻ)
                        </h4>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {quizResult.quiz.flashcards.map((fc, idx) => {
                            const flipped = Boolean(flippedCards[idx]);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                }
                                className={`min-h-[88px] rounded-xl border p-3.5 text-left text-xs transition ${
                                  flipped
                                    ? 'border-indigo-400 bg-indigo-900 text-white'
                                    : 'border-indigo-200 bg-white text-slate-800 hover:border-indigo-300'
                                }`}
                              >
                                <p className="mb-1 text-[10px] font-bold uppercase opacity-70">
                                  {flipped ? 'Đáp án / Giải thích' : `Thẻ #${idx + 1} · Câu hỏi`}
                                </p>
                                <p className="font-medium leading-5">
                                  {flipped ? fc.back : fc.front}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )
        )}
      </div>
    </AppLayout>
  );
};
