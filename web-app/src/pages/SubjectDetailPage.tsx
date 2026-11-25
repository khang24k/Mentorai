import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link, useParams } from 'react-router-dom';
import { academicApi, AcademicCourse } from '../api/academicApi';
import { aiApi } from '../api/aiApi';
import { Button } from '../components/common/Button';
import { AppLayout } from '../components/layout/AppLayout';
import type {
  AiMaterialQuizResponse,
  AiMaterialSummaryResponse,
  CourseGradesData,
  CourseMaterialItem,
} from '../types';
import { getApiErrorMessage } from '../utils/errorHandler';

interface GradeRow {
  id?: string;
  name: string;
  weightPercent: number;
  score: number | null;
  isFinalExam: boolean;
  sortOrder?: number;
  notes?: string | null;
}

export const SubjectDetailPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [course, setCourse] = useState<AcademicCourse | null>(null);
  const [grades, setGrades] = useState<CourseGradesData | null>(null);
  const [rows, setRows] = useState<GradeRow[]>([]);
  const [materials, setMaterials] = useState<CourseMaterialItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Upload / Note state
  const [uploadMode, setUploadMode] = useState<'FILE' | 'NOTE'>('FILE');
  const [matTitle, setMatTitle] = useState('');
  const [matCategory, setMatCategory] = useState('SLIDE');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [matNoteContent, setMatNoteContent] = useState('');
  const [uploadingMat, setUploadingMat] = useState(false);

  // AI Summarize & Quiz state
  const [aiLoadingMatId, setAiLoadingMatId] = useState<string | null>(null);
  const [aiLoadingType, setAiLoadingType] = useState<'summary' | 'quiz' | null>(null);
  const [summaryResult, setSummaryResult] = useState<AiMaterialSummaryResponse | null>(null);
  const [quizResult, setQuizResult] = useState<AiMaterialQuizResponse | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [courseRes, gradeRes, materialsRes] = await Promise.all([
        academicApi.getCourse(id),
        academicApi.getGrades(id),
        academicApi.getCourseMaterials(id).catch(() => ({ data: [] as CourseMaterialItem[] })),
      ]);
      setCourse(courseRes.data || null);
      setMaterials(materialsRes.data || []);
      let gradeData: CourseGradesData | null = gradeRes.data || null;
      let initialRows: GradeRow[] | undefined = gradeData?.components;
      const legacyKey = `course_grades_${id}`;
      const savedLegacyGrades = localStorage.getItem(legacyKey);

      if (!gradeData?.components?.length && savedLegacyGrades) {
        try {
          const previousRows = JSON.parse(savedLegacyGrades) as Array<{
            name: string;
            weight: number;
            score: number | '';
          }>;
          if (previousRows.length) {
            const migrated = await academicApi.updateGrades(id, {
              components: previousRows.map((row, index) => ({
                name: row.name,
                weightPercent: Number(row.weight),
                score: row.score === '' ? null : Number(row.score),
                isFinalExam: false,
                sortOrder: index + 1,
              })),
            });
            gradeData = migrated.data || gradeData;
            initialRows = gradeData?.components;
            localStorage.removeItem(legacyKey);
          }
        } catch (migrationError: unknown) {
          try {
            const previousRows = JSON.parse(savedLegacyGrades) as Array<{
              name: string;
              weight: number;
              score: number | '';
            }>;
            initialRows = previousRows.map((row, index) => ({
              id: `local-${index}`,
              name: row.name,
              weightPercent: Number(row.weight),
              score: row.score === '' ? null : Number(row.score),
              isFinalExam: false,
              sortOrder: index + 1,
            }));
            setError(
              getApiErrorMessage(
                migrationError,
                'Bảng điểm đã lưu trên máy chưa chuyển được lên máy chủ. Dữ liệu cũ vẫn còn trên trình duyệt; hãy kiểm tra và lưu lại.'
              )
            );
          } catch {
            setError('Không đọc được dữ liệu bảng điểm cũ trên trình duyệt.');
          }
        }
      }

      setGrades(gradeData);
      setRows((initialRows || []).map((component) => ({ ...component })));
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không tải được dữ liệu môn học.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) void load();
  }, [id, load]);

  const addRow = () =>
    setRows((old) => [
      ...old,
      { name: '', weightPercent: 0, score: null, isFinalExam: false, sortOrder: old.length + 1 },
    ]);

  const updateRow = (index: number, key: keyof GradeRow, value: string | number | boolean | null) =>
    setRows((old) => old.map((row, i) => (i === index ? { ...row, [key]: value } : row)));

  const saveGrades = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const data = await academicApi.updateGrades(id, {
        components: rows.map((row, index) => ({
          name: row.name.trim(),
          weightPercent: Number(row.weightPercent),
          score: row.score == null ? null : Number(row.score),
          isFinalExam: row.isFinalExam,
          sortOrder: index + 1,
          notes: row.notes || null,
        })),
      });
      setGrades(data.data || null);
      setRows((data.data?.components || []).map((component) => ({ ...component })));
      toast.success('Đã lưu bảng điểm.');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không lưu được bảng điểm.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;

    setUploadingMat(true);
    try {
      if (uploadMode === 'FILE') {
        if (!matFile) {
          toast.error('Vui lòng chọn tệp tài liệu (PDF, DOCX, TXT...).');
          return;
        }
        const form = new FormData();
        form.append('file', matFile);
        if (matTitle.trim()) form.append('title', matTitle.trim());
        form.append('category', matCategory);
        await academicApi.createCourseMaterialFile(id, form);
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
      }

      toast.success('Đã thêm tài liệu môn học.');
      setMatTitle('');
      setMatFile(null);
      setMatNoteContent('');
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
    try {
      const res = await aiApi.summarizeMaterial(materialId, { length: 'medium', language: 'vi' });
      setSummaryResult(res.data || null);
      toast.success('AI đã tóm tắt tài liệu xong.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tóm tắt tài liệu này.'));
    } finally {
      setAiLoadingMatId(null);
      setAiLoadingType(null);
    }
  };

  const handleGenerateQuiz = async (materialId: string) => {
    setAiLoadingMatId(materialId);
    setAiLoadingType('quiz');
    setSummaryResult(null);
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
      toast.error(getApiErrorMessage(err, 'Không thể tạo câu hỏi từ tài liệu này.'));
    } finally {
      setAiLoadingMatId(null);
      setAiLoadingType(null);
    }
  };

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
                  <p className="mt-2 text-xs text-slate-600">
                    {course.credits} tín chỉ · {course.status} · Điểm tổng kết:{' '}
                    {course.finalScore10 ?? '—'} / 10{' '}
                    {course.letterGrade ? `(${course.letterGrade})` : ''}
                  </p>
                </div>

                <Link
                  to={`/ai-chat?tab=chat&courseId=${course.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-800 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-900"
                >
                  <Bot className="h-4 w-4" />
                  Hỏi đáp RAG môn này
                </Link>
              </header>

              {/* Bảng điểm thành phần */}
              <section className="rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xs">
                <h2 className="text-base font-bold text-slate-900">Bảng điểm thành phần</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Dữ liệu được đọc và lưu qua Academic Service.
                </p>

                {error && (
                  <p role="alert" className="my-3 rounded bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <form onSubmit={saveGrades} className="mt-4 space-y-3">
                  {rows.map((row, index) => (
                    <div
                      key={row.id || index}
                      className="grid gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[2fr_1fr_1fr_auto]"
                    >
                      <input
                        required
                        value={row.name}
                        onChange={(e) => updateRow(index, 'name', e.target.value)}
                        placeholder="Tên đầu điểm"
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      />
                      <label className="text-xs text-slate-500">
                        Trọng số %
                        <input
                          required
                          type="number"
                          min="0.01"
                          max="100"
                          step="0.01"
                          value={row.weightPercent}
                          onChange={(e) => updateRow(index, 'weightPercent', Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                        />
                      </label>
                      <label className="text-xs text-slate-500">
                        Điểm / 10
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.01"
                          value={row.score ?? ''}
                          onChange={(e) =>
                            updateRow(
                              index,
                              'score',
                              e.target.value === '' ? null : Number(e.target.value)
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={row.isFinalExam}
                          onChange={(e) => updateRow(index, 'isFinalExam', e.target.checked)}
                        />
                        Cuối kỳ
                      </label>
                    </div>
                  ))}

                  {rows.length === 0 && (
                    <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                      Chưa thiết lập đầu điểm cho môn này.
                    </p>
                  )}

                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={addRow} className="gap-1">
                      <Plus className="h-3.5 w-3.5" />
                      Thêm đầu điểm
                    </Button>
                    <Button type="submit" size="sm" isLoading={saving} disabled={rows.length === 0}>
                      Lưu bảng điểm
                    </Button>
                  </div>
                </form>

                <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-600 tabular-nums">
                  Tổng trọng số: <strong>{grades?.totalWeight ?? '—'}%</strong> · Điểm hiện tại:{' '}
                  <strong>{grades?.currentProvisionalAverage10 ?? '—'} / 10</strong> · Điểm cuối:{' '}
                  <strong>{grades?.finalScore10 ?? '—'} / 10</strong>
                </div>
              </section>

              {/* Tài liệu môn học & Ôn tập AI */}
              <section className="space-y-4 rounded-2xl border border-[#E2EDF7] bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                      <BookOpen className="h-4 w-4 text-sky-700" />
                      Tài liệu môn học &amp; Ôn tập với AI
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Tải slide/tài liệu hoặc tạo ghi chú bài giảng để AI tóm tắt, tạo câu hỏi trắc nghiệm và trả lời hỏi đáp RAG.
                    </p>
                  </div>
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

                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      value={matTitle}
                      onChange={(e) => setMatTitle(e.target.value)}
                      placeholder="Tiêu đề tài liệu (VD: Chương 3 - Chuẩn hóa CSDL)"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                    {uploadMode === 'FILE' ? (
                      <div className="flex items-center gap-2">
                        <select
                          value={matCategory}
                          onChange={(e) => setMatCategory(e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
                        >
                          <option value="SLIDE">Slide bài giảng</option>
                          <option value="SYLLABUS">Đề cương</option>
                          <option value="EXERCISE">Bài tập</option>
                          <option value="REFERENCE">Tham khảo</option>
                        </select>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.txt,.md"
                          onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                          className="min-w-0 flex-1 text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-sky-800"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center text-xs text-slate-500">
                        Văn bản ghi chú sẽ được lập chỉ mục RAG ngay lập tức.
                      </div>
                    )}
                  </div>

                  {uploadMode === 'NOTE' && (
                    <textarea
                      rows={4}
                      value={matNoteContent}
                      onChange={(e) => setMatNoteContent(e.target.value)}
                      placeholder="Dán hoặc nhập nội dung bài giảng, tóm tắt chương học..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                    />
                  )}

                  <Button type="submit" size="sm" isLoading={uploadingMat} className="gap-1.5">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadMode === 'FILE' ? 'Tải lên tài liệu' : 'Lưu ghi chú'}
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
