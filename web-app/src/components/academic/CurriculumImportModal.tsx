import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookTemplate,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { academicApi } from '../../api/academicApi';
import type { CurriculumDraft, CurriculumTemplateSummary } from '../../types';
import { importPreviewToDraft, normalizeSearchText } from '../../utils/academicHelpers';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';
import { CurriculumResetConfirmModal } from './CurriculumResetConfirmModal';

interface CurriculumImportModalProps {
  templates: CurriculumTemplateSummary[];
  initialTab?: 'file' | 'template';
  hasExistingCurriculum?: boolean;
  semesterCount?: number;
  onClose: () => void;
  onPreviewReady: (draft: CurriculumDraft, sourceLabel: string) => void;
  onTemplateApplied?: (
    template: CurriculumTemplateSummary,
    resetPerformed?: boolean
  ) => Promise<void>;
}

const getApiErrorCode = (err: unknown): string | undefined =>
  (err as { response?: { data?: { error?: { code?: string } } } } | null)?.response?.data?.error
    ?.code;

export const CurriculumImportModal: React.FC<CurriculumImportModalProps> = ({
  templates,
  initialTab = 'file',
  hasExistingCurriculum = false,
  semesterCount = 0,
  onClose,
  onPreviewReady,
  onTemplateApplied,
}) => {
  const [activeTab, setActiveTab] = useState<'file' | 'template'>(initialTab);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [university, setUniversity] = useState('');
  const [major, setMajor] = useState('');
  const [cohort, setCohort] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingTemplateCode, setLoadingTemplateCode] = useState<string | null>(null);
  const [applyingTemplateCode, setApplyingTemplateCode] = useState<string | null>(null);
  const [confirmReplaceCode, setConfirmReplaceCode] = useState<string | null>(null);
  const [resetTargetTemplate, setResetTargetTemplate] = useState<CurriculumTemplateSummary | null>(
    null
  );
  const [resetError, setResetError] = useState('');
  const [templateSearch, setTemplateSearch] = useState('');
  const [selectedUniversity, setSelectedUniversity] = useState<string>('ALL');
  const [error, setError] = useState('');

  const requiresDataReset = hasExistingCurriculum && semesterCount > 0;

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const universityOptions = useMemo(() => {
    const unique = Array.from(
      new Set(templates.map((t) => t.university.trim()).filter(Boolean))
    );
    return unique;
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = normalizeSearchText(templateSearch);
    return templates.filter((tpl) => {
      if (selectedUniversity !== 'ALL' && tpl.university.trim() !== selectedUniversity) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchText(
        [
          tpl.code,
          tpl.name,
          tpl.university,
          tpl.major,
          tpl.cohort || '',
          tpl.description || '',
          ...(tpl.tags || []),
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [templates, templateSearch, selectedUniversity]);

  const isBusy = loading || Boolean(loadingTemplateCode) || Boolean(applyingTemplateCode);

  const handlePreviewFile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) return;

    setLoading(true);
    setError('');
    try {
      const res = await academicApi.previewImportCurriculumFile(file, {
        name,
        university,
        major,
        cohort,
      });
      if (!res.data) {
        throw new Error('Không đọc được dữ liệu Niên giám từ tệp.');
      }
      const draft = importPreviewToDraft(res.data);
      onPreviewReady(draft, `tệp "${file.name}"`);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không thể đọc tệp Niên giám. Vui lòng kiểm tra định dạng tệp.'));
    } finally {
      setLoading(false);
    }
  };

  const handleLoadTemplate = async (template: CurriculumTemplateSummary) => {
    setLoadingTemplateCode(template.code);
    setConfirmReplaceCode(null);
    setError('');
    try {
      const res = await academicApi.previewCurriculumTemplate(template.code);
      if (!res.data) {
        throw new Error('Không tải được Template mẫu.');
      }
      const draft = importPreviewToDraft(res.data);
      onPreviewReady(draft, `mẫu "${template.name}"`);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không thể tải Template mẫu.'));
    } finally {
      setLoadingTemplateCode(null);
    }
  };

  const executeApplyTemplate = async (
    template: CurriculumTemplateSummary,
    password?: string
  ) => {
    setApplyingTemplateCode(template.code);
    setConfirmReplaceCode(null);
    setError('');
    setResetError('');
    try {
      const res = await academicApi.applyCurriculumTemplate(
        template.code,
        password !== undefined ? { confirmReset: true, password } : undefined
      );
      const resetPerformed = Boolean(res.data?.resetPerformed || password !== undefined);
      setResetTargetTemplate(null);
      if (onTemplateApplied) {
        await onTemplateApplied(template, resetPerformed);
      } else {
        onClose();
      }
    } catch (err: unknown) {
      if (getApiErrorCode(err) === 'ERR_ACAD_CURRICULUM_RESET_CONFIRMATION_REQUIRED') {
        setResetTargetTemplate(template);
        setResetError('');
        return;
      }
      const message = getApiErrorMessage(err, 'Không thể áp dụng Niên giám mẫu.');
      if (resetTargetTemplate || password !== undefined) {
        setResetError(message);
      } else {
        setError(message);
      }
    } finally {
      setApplyingTemplateCode(null);
    }
  };

  const handleApplyClick = (template: CurriculumTemplateSummary) => {
    if (requiresDataReset) {
      setResetTargetTemplate(template);
      setResetError('');
      return;
    }
    if (hasExistingCurriculum && confirmReplaceCode !== template.code) {
      setConfirmReplaceCode(template.code);
      return;
    }
    void executeApplyTemplate(template);
  };

  return (
    <>
      <CurriculumResetConfirmModal
        open={Boolean(resetTargetTemplate)}
        semesterCount={semesterCount}
        actionSummary={
          resetTargetTemplate
            ? `Áp dụng niên giám mẫu "${resetTargetTemplate.name}"`
            : undefined
        }
        submitting={Boolean(applyingTemplateCode)}
        error={resetError}
        onCancel={() => {
          if (applyingTemplateCode) return;
          setResetTargetTemplate(null);
          setResetError('');
        }}
        onConfirm={(password) => {
          if (!resetTargetTemplate) return;
          return executeApplyTemplate(resetTargetTemplate, password);
        }}
      />

      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-xs"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isBusy && !resetTargetTemplate) {
            onClose();
          }
        }}
      >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-curriculum-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xl shadow-slate-950/15"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2EDF7] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-800">
              {activeTab === 'template' ? (
                <BookTemplate className="h-5 w-5" />
              ) : (
                <FileSpreadsheet className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 id="import-curriculum-title" className="text-base font-bold text-slate-900">
                {activeTab === 'template'
                  ? 'Thư viện Niên giám mẫu có sẵn'
                  : 'Import Niên giám đào tạo'}
              </h2>
              <p className="text-xs text-slate-500">
                {activeTab === 'template'
                  ? 'Chọn một khung chương trình mẫu để áp dụng ngay hoặc xem trước và tùy chỉnh theo ý muốn.'
                  : 'Dữ liệu sau khi import sẽ mở ở trình chỉnh sửa trực tiếp để bạn kiểm tra trước khi lưu.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-2 border-b border-[#E2EDF7] bg-slate-50/70 px-6 py-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setActiveTab('template');
              setError('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'template'
                ? 'bg-white text-sky-900 shadow-2xs ring-1 ring-[#D5E6F6]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookTemplate className="h-3.5 w-3.5" />
            Chọn Niên giám mẫu ({templates.length})
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setActiveTab('file');
              setConfirmReplaceCode(null);
              setError('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'file'
                ? 'bg-white text-sky-900 shadow-2xs ring-1 ring-[#D5E6F6]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Tải lên tệp (.xlsx, .csv, .json)
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {activeTab === 'file' ? (
            <form onSubmit={handlePreviewFile} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/70 px-4 py-3">
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-sky-950">Chưa có tệp đúng cấu trúc?</p>
                  <p className="mt-0.5 text-slate-500">
                    Tải file Excel mẫu gồm bảng dữ liệu chuẩn và hướng dẫn nhập điều kiện (a)/(b)/(c).
                  </p>
                </div>
                <a
                  href="/templates/curriculum-template.xlsx"
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 transition hover:bg-sky-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải file mẫu (.xlsx)
                </a>
              </div>

              <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-6 text-center transition hover:border-sky-400 hover:bg-sky-50/30">
                <Upload className="mx-auto h-7 w-7 text-sky-700" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  {file ? file.name : 'Chọn tệp Niên giám từ máy tính'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Hỗ trợ .xlsx, .xls, .csv, .json (tối đa 10MB)
                </p>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv,.json"
                  className="sr-only"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Tên niên giám (tùy chọn)
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="VD: Chương trình đào tạo KTPM"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Trường đại học (tùy chọn)
                  </label>
                  <input
                    value={university}
                    onChange={(e) => setUniversity(e.target.value)}
                    placeholder="VD: ĐH Công nghiệp TP.HCM"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Ngành học (tùy chọn)
                  </label>
                  <input
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    placeholder="VD: Kỹ thuật phần mềm"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Khóa (tùy chọn)
                  </label>
                  <input
                    value={cohort}
                    onChange={(e) => setCohort(e.target.value)}
                    placeholder="VD: K19"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2EDF7] pt-4">
                <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
                  Hủy
                </Button>
                <Button type="submit" size="sm" disabled={!file} isLoading={loading}>
                  Đọc tệp & Chuyển sang chỉnh sửa
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {templates.length > 0 && (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={templateSearch}
                      onChange={(e) => setTemplateSearch(e.target.value)}
                      placeholder="Tìm mẫu niên giám theo tên trường, ngành học, mã mẫu hoặc từ khóa..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  {universityOptions.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedUniversity('ALL')}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                          selectedUniversity === 'ALL'
                            ? 'bg-sky-800 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        Tất cả ({templates.length})
                      </button>
                      {universityOptions.map((uni) => (
                        <button
                          key={uni}
                          type="button"
                          onClick={() => setSelectedUniversity(uni)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                            selectedUniversity === uni
                              ? 'bg-sky-800 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                          }`}
                        >
                          {uni}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {templates.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Chưa có Template Niên giám mẫu nào khả dụng.
                </p>
              ) : filteredTemplates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  <p>Không tìm thấy mẫu niên giám nào phù hợp với bộ lọc hiện tại.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateSearch('');
                      setSelectedUniversity('ALL');
                    }}
                    className="mt-2 font-semibold text-sky-700 hover:underline"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] font-medium text-slate-500">
                    Hiển thị {filteredTemplates.length} / {templates.length} niên giám mẫu
                  </p>
                  {filteredTemplates.map((tpl) => {
                    const isConfirming = confirmReplaceCode === tpl.code;
                    const isPreviewLoading = loadingTemplateCode === tpl.code;
                    const isApplying = applyingTemplateCode === tpl.code;
                    const statsParts = [
                      tpl.semesterCount ? `${tpl.semesterCount} học kỳ` : null,
                      tpl.courseCount ? `${tpl.courseCount} môn học` : null,
                      `${tpl.totalCredits} tín chỉ`,
                    ].filter(Boolean);

                    return (
                      <div
                        key={tpl.id}
                        className="rounded-xl border border-[#E2EDF7] bg-slate-50/40 p-4 transition hover:border-sky-300 hover:bg-sky-50/25"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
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
                            <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{tpl.name}</h3>
                            <p className="mt-0.5 text-xs font-medium text-slate-600">
                              {tpl.university} · {tpl.major}
                            </p>
                            {tpl.description && (
                              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                {tpl.description}
                              </p>
                            )}
                            <p className="mt-2 text-[11px] font-semibold text-sky-900 tabular-nums">
                              {statsParts.join(' · ')}
                            </p>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              isLoading={isPreviewLoading}
                              disabled={isBusy}
                              onClick={() => void handleLoadTemplate(tpl)}
                              className="gap-1.5"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Xem trước & chỉnh sửa
                            </Button>
                            {!isConfirming && (
                              <Button
                                type="button"
                                size="sm"
                                isLoading={isApplying}
                                disabled={isBusy}
                                onClick={() => handleApplyClick(tpl)}
                                className="gap-1.5"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Áp dụng ngay
                              </Button>
                            )}
                          </div>
                        </div>

                        {isConfirming && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                              Thao tác này sẽ thay thế niên giám hiện tại của bạn.
                            </span>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => setConfirmReplaceCode(null)}
                              >
                                Hủy
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                isLoading={isApplying}
                                disabled={isBusy}
                                onClick={() => void executeApplyTemplate(tpl)}
                              >
                                Xác nhận áp dụng
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      </div>
    </>
  );
};
