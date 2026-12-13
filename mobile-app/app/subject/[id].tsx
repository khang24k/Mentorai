import { useCallback, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import api, { aiClient, errorCode, errorMessage, uploadForm } from '../../src/api/client';
import { ClassScheduleModal } from '../../src/components/academic/ClassScheduleModal';
import { AiErrorBanner } from '../../src/components/ai/AiErrorBanner';
import type {
  AcademicCourse,
  AiMaterialQuizResponse,
  AiMaterialSummaryResponse,
  CourseGradesData,
  CourseMaterialItem,
  GradeComponent,
  GradeScaleRule,
} from '../../src/types';
import {
  Badge,
  Button,
  Card,
  EmptyBox,
  Field,
  Page,
  SegmentedControl,
  colors,
  styles,
} from '../../src/ui';
import { normalizeSearchText } from '../../src/utils/dates';
import {
  SESSION_TYPE_META,
  WEEKDAY_OPTIONS,
  normalizeSessionType,
} from '../../src/utils/scheduleHelpers';

const COURSE_STATUS_META: Record<
  string,
  { label: string; tone: 'slate' | 'sky' | 'green' | 'red' }
> = {
  PLANNED: { label: 'Dự kiến', tone: 'slate' },
  IN_PROGRESS: { label: 'Đang học', tone: 'sky' },
  PASSED: { label: 'Đạt', tone: 'green' },
  FAILED: { label: 'Chưa đạt', tone: 'red' },
  WITHDRAWN: { label: 'Đã rút', tone: 'slate' },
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

const pickedFileKey = (asset: DocumentPicker.DocumentPickerAsset) =>
  `${asset.name}-${asset.size ?? 0}-${asset.uri}`;

export default function SubjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const courseId = typeof id === 'string' ? id : '';

  const [course, setCourse] = useState<AcademicCourse | null>(null);
  const [gradingScale, setGradingScale] = useState<GradeScaleRule[]>(DEFAULT_GRADING_SCALE);
  const [gradeRows, setGradeRows] = useState<EditableGradeRow[]>(() => buildDefaultRows());
  const [finalScoreInput, setFinalScoreInput] = useState('');
  const [calculatedPreview, setCalculatedPreview] = useState<CalculatedGradePreview | null>(null);
  const [gradeError, setGradeError] = useState('');
  const [materials, setMaterials] = useState<CourseMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingScore, setSavingScore] = useState(false);
  const [error, setError] = useState('');

  // Materials upload / note
  const [uploadMode, setUploadMode] = useState<'FILE' | 'NOTE'>('FILE');
  const [matTitle, setMatTitle] = useState('');
  const [matNoteContent, setMatNoteContent] = useState('');
  const [pickedFiles, setPickedFiles] = useState<DocumentPicker.DocumentPickerAsset[]>([]);
  const [uploadingMat, setUploadingMat] = useState(false);

  // Schedule modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  // Summary & Quiz
  const [busyMatId, setBusyMatId] = useState<string | null>(null);
  const [busyType, setBusyType] = useState<'summary' | 'quiz' | null>(null);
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
      setGradeError('');
    },
    []
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (!courseId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const [courseRes, gradesRes, materialsRes] = await Promise.all([
          api.get<AcademicCourse>(`/academic/courses/${courseId}`),
          api
            .get<CourseGradesData>(`/academic/courses/${courseId}/grades`)
            .catch(() => ({ data: null as CourseGradesData | null })),
          api
            .get<CourseMaterialItem[]>(`/academic/courses/${courseId}/materials`)
            .catch(() => ({ data: [] as CourseMaterialItem[] })),
        ]);
        syncGradesState(courseRes?.data || null, gradesRes?.data || null);
        setMaterials(Array.isArray(materialsRes?.data) ? materialsRes.data : []);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [courseId, syncGradesState]
  );

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  const updateRowName = (clientKey: string, name: string) => {
    setGradeError('');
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
    setGradeError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey) return row;
        return {
          ...row,
          scores: row.scores.map((s, idx) => (idx === scoreIdx ? value : s)),
        };
      })
    );
  };

  const addScoreSlot = (clientKey: string) => {
    setGradeError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey || isSingleScoreRow(row)) return row;
        return { ...row, scores: [...row.scores, ''] };
      })
    );
  };

  const removeScoreSlot = (clientKey: string, scoreIdx: number) => {
    setGradeError('');
    setCalculatedPreview(null);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.clientKey !== clientKey || row.scores.length <= 1) return row;
        return { ...row, scores: row.scores.filter((_, idx) => idx !== scoreIdx) };
      })
    );
  };

  const addGradeRow = () => {
    setGradeError('');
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
    setGradeError('');
    setCalculatedPreview(null);
    setGradeRows((prev) => (prev.length > 1 ? prev.filter((r) => r.clientKey !== clientKey) : prev));
  };

  const theoryPeriods = Math.max(0, Number(course?.theoryPeriods || 0));
  const practicePeriods = Math.max(0, Number(course?.practicePeriods || 0));
  const theoryCredits = theoryPeriods / 15;
  const practiceCredits = practicePeriods / 30;

  const handleCalculateGrades = () => {
    setGradeError('');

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
        const trimmed = rawScore.trim().replace(',', '.');
        if (trimmed === '') continue;
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0 || num > 10) {
          setGradeError(`Điểm trong cột "${name}" phải nằm trong khoảng từ 0 đến 10.`);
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
        setGradeError(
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
        setGradeError('Môn thực hành cần nhập ít nhất một đầu điểm trong cột Thực hành.');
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
        setGradeError(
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

  const handleSaveScore = async () => {
    if (!course) return;
    setGradeError('');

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
        setGradeError(`Vui lòng nhập tên cho cột điểm thứ ${i + 1}.`);
        return;
      }

      const parsedScores: number[] = [];
      for (const rawScore of row.scores) {
        const trimmed = rawScore.trim().replace(',', '.');
        if (trimmed === '') continue;
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0 || num > 10) {
          setGradeError(`Điểm trong cột "${name}" phải nằm trong khoảng từ 0 đến 10.`);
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

    const trimmedFinal = finalScoreInput.trim().replace(',', '.');
    let manualFinalScore10: number | null = null;
    if (trimmedFinal !== '') {
      const parsedFinal = Number(trimmedFinal);
      if (!Number.isFinite(parsedFinal) || parsedFinal < 0 || parsedFinal > 10) {
        setGradeError('Điểm tổng kết (hệ 10) phải nằm trong khoảng từ 0 đến 10.');
        return;
      }
      manualFinalScore10 = Math.round(parsedFinal * 100) / 100;
    }

    setSavingScore(true);
    try {
      await api.put(`/academic/courses/${course.id}/grades`, {
        components: normalizedComponents,
        manualFinalScore10,
      });
      const [courseRes, gradesRes] = await Promise.all([
        api.get<AcademicCourse>(`/academic/courses/${course.id}`),
        api
          .get<CourseGradesData>(`/academic/courses/${course.id}/grades`)
          .catch(() => ({ data: null as CourseGradesData | null })),
      ]);
      syncGradesState(courseRes?.data || null, gradesRes?.data || null);
      Alert.alert('Đã lưu', 'Đã lưu kết quả môn học.');
    } catch (err) {
      setGradeError(errorMessage(err, 'Không lưu được kết quả môn học.'));
    } finally {
      setSavingScore(false);
    }
  };

  const pickDocuments = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: [
        'application/pdf',
        'text/plain',
        'text/markdown',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        '*/*',
      ],
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets.length > 0) {
      setPickedFiles((prev) => {
        const existingKeys = new Set(prev.map(pickedFileKey));
        const merged = [...prev];
        for (const asset of result.assets) {
          const key = pickedFileKey(asset);
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            merged.push(asset);
          }
        }
        return merged;
      });
    }
  };

  const removePickedFile = (key: string) => {
    setPickedFiles((prev) => prev.filter((item) => pickedFileKey(item) !== key));
  };

  const handleAddMaterial = async () => {
    if (!course) return;
    setUploadingMat(true);
    try {
      if (uploadMode === 'FILE') {
        if (pickedFiles.length === 0) {
          Alert.alert(
            'Chưa chọn tệp',
            'Vui lòng chọn ít nhất một tệp tài liệu (PDF, DOCX, TXT...).'
          );
          return;
        }

        const results = await Promise.allSettled(
          pickedFiles.map((asset) => {
            const form = new FormData();
            form.append('file', {
              uri: asset.uri,
              name: asset.name,
              type: asset.mimeType || 'application/octet-stream',
            } as unknown as Blob);
            return uploadForm(`/academic/courses/${course.id}/materials`, form);
          })
        );

        const failedAssets: DocumentPicker.DocumentPickerAsset[] = [];
        let firstErrorMessage = '';
        results.forEach((result, index) => {
          if (result.status === 'rejected') {
            failedAssets.push(pickedFiles[index]);
            if (!firstErrorMessage) {
              firstErrorMessage = errorMessage(result.reason, 'Không tải lên được tệp.');
            }
          }
        });

        const successCount = pickedFiles.length - failedAssets.length;
        setPickedFiles(failedAssets);
        await load(true);

        if (successCount > 0 && failedAssets.length === 0) {
          Alert.alert(
            'Thành công',
            successCount === 1
              ? 'Đã tải lên 1 tài liệu môn học.'
              : `Đã tải lên ${successCount} tài liệu môn học.`
          );
        } else if (successCount > 0 && failedAssets.length > 0) {
          Alert.alert(
            'Tải lên một phần',
            `Đã tải lên ${successCount} tệp. ${failedAssets.length} tệp thất bại: ${firstErrorMessage}`
          );
        } else {
          Alert.alert('Không tải lên được tệp', firstErrorMessage);
        }
      } else {
        if (!matTitle.trim() || !matNoteContent.trim()) {
          Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ tiêu đề và nội dung ghi chú.');
          return;
        }
        await api.post(`/academic/courses/${course.id}/materials`, {
          title: matTitle.trim(),
          materialType: 'NOTE',
          category: 'NOTE',
          content: matNoteContent.trim(),
        });
        setMatTitle('');
        setMatNoteContent('');
        await load(true);
        Alert.alert('Thành công', 'Đã lưu ghi chú môn học.');
      }
    } catch (err) {
      Alert.alert('Không thêm được tài liệu', errorMessage(err));
    } finally {
      setUploadingMat(false);
    }
  };

  const confirmDeleteMaterial = (mat: CourseMaterialItem) => {
    Alert.alert('Xóa tài liệu?', mat.title, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/academic/materials/${mat.id}`);
            setMaterials((prev) => prev.filter((item) => item.id !== mat.id));
            if (summaryResult?.materialId === mat.id) setSummaryResult(null);
            if (quizResult?.materialId === mat.id) setQuizResult(null);
          } catch (err) {
            Alert.alert('Không xóa được tài liệu', errorMessage(err));
          }
        },
      },
    ]);
  };

  const handleSummarize = async (materialId: string) => {
    setBusyMatId(materialId);
    setBusyType('summary');
    setQuizResult(null);
    setAiError(null);
    try {
      const res = await aiClient.post<AiMaterialSummaryResponse>(
        `/ai/materials/${materialId}/summarize`,
        { length: 'medium', language: 'vi' }
      );
      setSummaryResult(res?.data || null);
    } catch (err) {
      const errMsg = errorMessage(err, 'Không thể tóm tắt tài liệu này.');
      setAiError({
        action: 'summary',
        materialId,
        code: errorCode(err),
        message: errMsg,
      });
    } finally {
      setBusyMatId(null);
      setBusyType(null);
    }
  };

  const handleGenerateQuiz = async (materialId: string) => {
    setBusyMatId(materialId);
    setBusyType('quiz');
    setSummaryResult(null);
    setAiError(null);
    setSelectedAnswers({});
    setFlippedCards({});
    try {
      const res = await aiClient.post<AiMaterialQuizResponse>(
        `/ai/materials/${materialId}/quizzes`,
        { questionCount: 5, quizType: 'MIXED', difficulty: 'MEDIUM' }
      );
      setQuizResult(res?.data || null);
    } catch (err) {
      const errMsg = errorMessage(err, 'Không thể tạo câu hỏi từ tài liệu này.');
      setAiError({
        action: 'quiz',
        materialId,
        code: errorCode(err),
        message: errMsg,
      });
    } finally {
      setBusyMatId(null);
      setBusyType(null);
    }
  };

  const statusMeta = course
    ? COURSE_STATUS_META[course.status] || { label: course.status, tone: 'slate' as const }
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
    <Page refreshing={refreshing} onRefresh={() => void load(true)}>
      <View style={styles.row}>
        <Pressable
          onPress={() => router.back()}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
        >
          <Feather name="arrow-left" size={18} color={colors.primary} />
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.primary }}>Môn học</Text>
        </Pressable>

        {course ? (
          <Button
            title="Đặt câu hỏi"
            icon="message-square"
            size="sm"
            onPress={() =>
              router.push({ pathname: '/(tabs)/ai', params: { courseId: course.id } })
            }
          />
        ) : null}
      </View>

      {loading ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.small}>Đang tải thông tin môn học...</Text>
        </Card>
      ) : error && !course ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Thử lại" size="sm" variant="secondary" onPress={() => void load(false)} />
        </Card>
      ) : course ? (
        <>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Badge label={course.subjectCode || 'Chưa có mã'} tone="slate" mono />
              {course.semester?.name ? <Badge label={course.semester.name} tone="sky" /> : null}
              {statusMeta ? <Badge label={statusMeta.label} tone={statusMeta.tone} /> : null}
              <Badge label={`${course.credits} TC`} tone="indigo" mono />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink }}>{course.name}</Text>
          </Card>

          <Card style={{ gap: 12 }}>
            <View style={{ gap: 6 }}>
              <Text style={styles.heading}>Kết quả môn học</Text>
              {courseCreditSplitLabel ? (
                <View style={{ alignSelf: 'flex-start' }}>
                  <Badge label={courseCreditSplitLabel} tone="slate" />
                </View>
              ) : null}
            </View>

            {gradeError ? (
              <View
                style={{
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.redBorder,
                  backgroundColor: colors.redSoft,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                }}
              >
                <Text style={{ fontSize: 12.5, color: colors.red }}>{gradeError}</Text>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              {gradeRows.map((row, rowIdx) => {
                const singleScoreOnly = isSingleScoreRow(row);
                const visibleScores = singleScoreOnly ? [row.scores[0] ?? ''] : row.scores;
                const canRemoveSlot = !singleScoreOnly && visibleScores.length > 1;

                return (
                  <View
                    key={row.clientKey}
                    style={{
                      borderRadius: 13,
                      borderWidth: 1,
                      borderColor: colors.line,
                      backgroundColor: colors.surface,
                      padding: 11,
                      gap: 9,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        value={row.name}
                        onChangeText={(val) => updateRowName(row.clientKey, val)}
                        placeholder={`Cột điểm ${rowIdx + 1}`}
                        placeholderTextColor={colors.placeholder}
                        style={{
                          flex: 1,
                          minHeight: 38,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: colors.lineInput,
                          backgroundColor: colors.card,
                          paddingHorizontal: 10,
                          fontSize: 13,
                          fontWeight: '600',
                          color: colors.ink,
                        }}
                      />
                      <Pressable
                        disabled={gradeRows.length <= 1}
                        onPress={() => removeGradeRow(row.clientKey)}
                        hitSlop={8}
                        style={{
                          padding: 6,
                          opacity: gradeRows.length <= 1 ? 0.35 : 1,
                        }}
                      >
                        <Feather name="trash-2" size={16} color={colors.red} />
                      </Pressable>
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 }}>
                      {visibleScores.map((scoreVal, scoreIdx) => (
                        <View
                          key={`${row.clientKey}-s-${scoreIdx}`}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: colors.lineInput,
                            backgroundColor: colors.card,
                          }}
                        >
                          <TextInput
                            value={scoreVal}
                            onChangeText={(val) => updateScoreSlot(row.clientKey, scoreIdx, val)}
                            placeholder="—"
                            placeholderTextColor={colors.placeholder}
                            keyboardType="decimal-pad"
                            style={{
                              width: 58,
                              height: 36,
                              textAlign: 'center',
                              fontSize: 13,
                              fontWeight: '700',
                              color: colors.ink,
                              fontVariant: ['tabular-nums'],
                            }}
                          />
                          {canRemoveSlot ? (
                            <Pressable
                              onPress={() => removeScoreSlot(row.clientKey, scoreIdx)}
                              hitSlop={6}
                              style={{ paddingRight: 8, paddingVertical: 8 }}
                            >
                              <Feather name="x" size={13} color={colors.muted} />
                            </Pressable>
                          ) : null}
                        </View>
                      ))}

                      {!singleScoreOnly ? (
                        <Pressable
                          onPress={() => addScoreSlot(row.clientKey)}
                          accessibilityLabel={`Thêm đầu điểm cho ${row.name}`}
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderStyle: 'dashed',
                            borderColor: colors.skyBorder,
                            backgroundColor: colors.skySoft,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Feather name="plus" size={16} color={colors.primary} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>

            <Pressable
              onPress={addGradeRow}
              style={{
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                borderRadius: 10,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.skyBorder,
                backgroundColor: colors.skySoft,
                paddingHorizontal: 11,
                paddingVertical: 7,
              }}
            >
              <Feather name="plus" size={14} color={colors.primary} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.primary }}>
                Thêm cột điểm
              </Text>
            </Pressable>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Điểm tổng kết (hệ 10)"
                  value={finalScoreInput}
                  onChangeText={(val) => {
                    setGradeError('');
                    setCalculatedPreview(null);
                    setFinalScoreInput(val);
                  }}
                  placeholder="VD: 8.5"
                  keyboardType="decimal-pad"
                />
              </View>
              <Button
                title="Tính điểm"
                size="sm"
                variant="secondary"
                disabled={savingScore}
                onPress={handleCalculateGrades}
              />
              <Button
                title="Lưu"
                size="sm"
                loading={savingScore}
                onPress={() => void handleSaveScore()}
              />
            </View>

            {calculatedPreview ? (
              <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary, lineHeight: 17 }}>
                {calculatedPreview.detail} (nhấn &ldquo;Lưu&rdquo; để cập nhật chính thức).
              </Text>
            ) : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[
                { label: 'Điểm hệ 10', value: displayScore10 ?? '—', tone: colors.ink },
                { label: 'Điểm hệ 4', value: displayScore4 ?? '—', tone: colors.ink },
                { label: 'Điểm chữ', value: displayLetter ?? '—', tone: colors.ink },
                {
                  label: 'Trạng thái',
                  value:
                    displayScore10 == null
                      ? 'Chưa có điểm'
                      : displayPass
                        ? 'Đạt'
                        : 'Chưa đạt',
                  tone:
                    displayScore10 == null
                      ? colors.muted
                      : displayPass
                        ? colors.green
                        : colors.red,
                },
              ].map((stat) => (
                <View
                  key={stat.label}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    backgroundColor: colors.surface,
                    borderRadius: 12,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: colors.lineSubtle,
                  }}
                >
                  <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '500' }}>
                    {stat.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: '700',
                      color: stat.tone,
                      marginTop: 2,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {String(stat.value)}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <Card style={{ gap: 10 }}>
            <View style={styles.row}>
              <Text style={styles.heading}>Lịch học trên trường</Text>
              <Button
                title="Thêm buổi"
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={() => setScheduleModalOpen(true)}
              />
            </View>

            {!course.schedules || course.schedules.length === 0 ? (
              <Text style={styles.small}>Chưa thiết lập buổi học nào cho môn này.</Text>
            ) : (
              course.schedules.map((slot) => {
                const dayLabel =
                  WEEKDAY_OPTIONS.find((d) => d.value === slot.dayOfWeek)?.label || '';
                const sMeta = SESSION_TYPE_META[normalizeSessionType(slot.sessionType)];
                return (
                  <View
                    key={slot.id}
                    style={{
                      padding: 11,
                      borderRadius: 12,
                      backgroundColor: colors.skySoft,
                      borderWidth: 1,
                      borderColor: colors.skyBorder,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Badge label={dayLabel} tone="sky" />
                      <Badge label={sMeta.label} tone={sMeta.tone} />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryDeep, fontVariant: ['tabular-nums'] }}>
                        {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)}
                      </Text>
                    </View>
                    {slot.room || slot.instructor ? (
                      <Text style={styles.small}>
                        {slot.room ? `Phòng ${slot.room}` : ''}
                        {slot.room && slot.instructor ? ' · ' : ''}
                        {slot.instructor || ''}
                      </Text>
                    ) : null}
                  </View>
                );
              })
            )}
          </Card>

          <Card style={{ gap: 12 }}>
            <Text style={styles.heading}>Tài liệu môn học ({materials.length})</Text>

            <SegmentedControl
              items={[
                { id: 'FILE', label: 'Tải tệp', icon: 'upload' },
                { id: 'NOTE', label: 'Ghi chú', icon: 'file-text' },
              ]}
              value={uploadMode}
              onChange={setUploadMode}
            />

            {uploadMode === 'FILE' ? (
              <View style={{ gap: 8 }}>
                <Button
                  title={
                    pickedFiles.length > 0
                      ? `Chọn thêm tệp (${pickedFiles.length} đã chọn)`
                      : 'Chọn tệp (PDF, DOCX, TXT...)'
                  }
                  icon="paperclip"
                  variant="outline"
                  onPress={() => void pickDocuments()}
                />

                {pickedFiles.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                    {pickedFiles.map((asset) => {
                      const key = pickedFileKey(asset);
                      return (
                        <View
                          key={key}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: colors.skyBorder,
                            backgroundColor: colors.card,
                            paddingHorizontal: 9,
                            paddingVertical: 6,
                            maxWidth: '100%',
                          }}
                        >
                          <Feather name="file-text" size={13} color={colors.primary} />
                          <Text
                            numberOfLines={1}
                            style={{ fontSize: 12, fontWeight: '600', color: colors.ink, maxWidth: 210 }}
                          >
                            {asset.name}
                          </Text>
                          <Pressable onPress={() => removePickedFile(key)} hitSlop={6}>
                            <Feather name="x" size={14} color={colors.muted} />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Field
                  value={matTitle}
                  onChangeText={setMatTitle}
                  placeholder="Tiêu đề"
                  autoCapitalize="sentences"
                />
                <Field
                  value={matNoteContent}
                  onChangeText={setMatNoteContent}
                  placeholder="Nội dung"
                  multiline
                  autoCapitalize="sentences"
                />
              </View>
            )}

            <Button
              title={
                uploadMode === 'FILE'
                  ? pickedFiles.length > 1
                    ? `Tải lên ${pickedFiles.length} tài liệu`
                    : 'Tải lên tài liệu'
                  : 'Lưu ghi chú'
              }
              icon={uploadMode === 'FILE' ? 'upload' : 'save'}
              loading={uploadingMat}
              onPress={() => void handleAddMaterial()}
            />

            {materials.length === 0 ? (
              <EmptyBox
                icon="file-text"
                title="Chưa có tài liệu"
                description="Môn học này chưa có tài liệu nào. Hãy tải tệp hoặc lưu ghi chú ở trên để sử dụng AI Tóm tắt & Tạo Quiz."
              />
            ) : (
              <View style={{ gap: 10, marginTop: 4 }}>
                {materials.map((mat) => {
                  const isBusySummary = busyMatId === mat.id && busyType === 'summary';
                  const isBusyQuiz = busyMatId === mat.id && busyType === 'quiz';
                  const canAnalyze = mat.hasExtractedText || mat.materialType === 'NOTE';

                  return (
                    <View
                      key={mat.id}
                      style={{
                        padding: 12,
                        borderRadius: 13,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.line,
                        gap: 8,
                      }}
                    >
                      <View style={styles.row}>
                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                            <Badge label={mat.materialType} tone="sky" />
                            <Badge
                              label={mat.hasExtractedText ? 'Sẵn sàng cho AI' : 'Chưa có text'}
                              tone={mat.hasExtractedText ? 'green' : 'amber'}
                            />
                          </View>
                          <Text style={styles.heading}>{mat.title}</Text>
                          {mat.previewText ? (
                            <Text style={styles.small} numberOfLines={2}>
                              {mat.previewText}
                            </Text>
                          ) : null}
                        </View>
                        <Pressable onPress={() => confirmDeleteMaterial(mat)} hitSlop={8}>
                          <Feather name="trash-2" size={16} color={colors.red} />
                        </Pressable>
                      </View>

                      {canAnalyze ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Tóm tắt AI"
                              icon="file-text"
                              size="sm"
                              variant="secondary"
                              loading={isBusySummary}
                              disabled={Boolean(busyMatId)}
                              onPress={() => void handleSummarize(mat.id)}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Tạo Quiz"
                              icon="help-circle"
                              size="sm"
                              variant="outline"
                              loading={isBusyQuiz}
                              disabled={Boolean(busyMatId)}
                              onPress={() => void handleGenerateQuiz(mat.id)}
                            />
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}

            {aiError ? (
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
                    void handleSummarize(aiError.materialId);
                  } else {
                    void handleGenerateQuiz(aiError.materialId);
                  }
                }}
                onDismiss={() => setAiError(null)}
              />
            ) : null}
          </Card>

          {summaryResult ? (
            <Card style={{ gap: 10 }}>
              <View style={styles.row}>
                <Text style={[styles.heading, { flex: 1 }]}>
                  Tóm tắt: {summaryResult.title}
                </Text>
                <Pressable onPress={() => setSummaryResult(null)} hitSlop={8}>
                  <Feather name="x" size={18} color={colors.muted} />
                </Pressable>
              </View>
              <Text style={{ fontSize: 13, color: colors.inkBody, lineHeight: 20 }}>
                {summaryResult.summary.overview}
              </Text>
              {summaryResult.summary.keyTakeaways?.length ? (
                <View style={{ gap: 4 }}>
                  <Text style={styles.label}>Điểm chính</Text>
                  {summaryResult.summary.keyTakeaways.map((point, idx) => (
                    <Text key={idx} style={styles.small}>
                      • {point}
                    </Text>
                  ))}
                </View>
              ) : null}
              {summaryResult.summary.sections?.map((sec, idx) => (
                <View key={idx} style={{ gap: 4 }}>
                  <Text style={styles.label}>{sec.heading}</Text>
                  {sec.bullets.map((b, bIdx) => (
                    <Text key={bIdx} style={styles.small}>
                      • {b}
                    </Text>
                  ))}
                </View>
              ))}
              {summaryResult.summary.keyTerms?.length ? (
                <View style={{ gap: 4 }}>
                  <Text style={styles.label}>Thuật ngữ quan trọng</Text>
                  {summaryResult.summary.keyTerms.map((term, idx) => (
                    <Text key={idx} style={styles.small}>
                      <Text style={{ fontWeight: '700', color: colors.ink }}>{term.term}: </Text>
                      {term.definition}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Card>
          ) : null}

          {quizResult ? (
            <Card style={{ gap: 12 }}>
              <View style={styles.row}>
                <Text style={[styles.heading, { flex: 1 }]}>
                  Ôn tập: {quizResult.title}
                </Text>
                <Pressable onPress={() => setQuizResult(null)} hitSlop={8}>
                  <Feather name="x" size={18} color={colors.muted} />
                </Pressable>
              </View>

              {quizResult.quiz.multipleChoice.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                return (
                  <View
                    key={qIdx}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.line,
                      gap: 7,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>
                      Câu {qIdx + 1}: {q.question}
                    </Text>
                    {q.options.map((opt, optIdx) => {
                      const isChosen = chosen === optIdx;
                      const isCorrect = optIdx === q.correctOptionIndex;
                      const answered = chosen !== undefined;
                      const bg = !answered
                        ? colors.card
                        : isCorrect
                          ? colors.greenSoft
                          : isChosen
                            ? colors.redSoft
                            : colors.card;
                      const border = !answered
                        ? colors.lineInput
                        : isCorrect
                          ? colors.greenBorder
                          : isChosen
                            ? colors.redBorder
                            : colors.lineInput;
                      return (
                        <Pressable
                          key={optIdx}
                          onPress={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                          }
                          style={{
                            padding: 10,
                            borderRadius: 10,
                            backgroundColor: bg,
                            borderWidth: 1,
                            borderColor: border,
                          }}
                        >
                          <Text style={{ fontSize: 13, color: colors.inkBody }}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                    {chosen !== undefined && q.explanation ? (
                      <Text style={[styles.small, { color: colors.primaryDeep }]}>
                        Giải thích: {q.explanation}
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              {quizResult.quiz.flashcards.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.label}>Thẻ ghi nhớ (chạm để lật)</Text>
                  {quizResult.quiz.flashcards.map((card, cIdx) => {
                    const flipped = Boolean(flippedCards[cIdx]);
                    return (
                      <Pressable
                        key={cIdx}
                        onPress={() =>
                          setFlippedCards((prev) => ({ ...prev, [cIdx]: !prev[cIdx] }))
                        }
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          backgroundColor: flipped ? colors.skySoft : colors.card,
                          borderWidth: 1,
                          borderColor: flipped ? colors.skyBorder : colors.line,
                          gap: 4,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                          {flipped ? 'ĐÁP ÁN' : 'CÂU HỎI'}
                        </Text>
                        <Text style={{ fontSize: 13, color: colors.ink, lineHeight: 19 }}>
                          {flipped ? card.back : card.front}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          ) : null}

          <ClassScheduleModal
            visible={scheduleModalOpen}
            courses={[course]}
            defaultCourseId={course.id}
            onClose={() => setScheduleModalOpen(false)}
            onSaved={() => load(true)}
          />
        </>
      ) : null}
    </Page>
  );
}
