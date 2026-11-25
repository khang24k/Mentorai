import React, { useState } from 'react';
import { BookTemplate, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { academicApi } from '../../api/academicApi';
import type { CurriculumDraft, CurriculumTemplateSummary } from '../../types';
import { importPreviewToDraft } from '../../utils/academicHelpers';
import { getApiErrorMessage } from '../../utils/errorHandler';
import { Button } from '../common/Button';

interface CurriculumImportModalProps {
  templates: CurriculumTemplateSummary[];
  onClose: () => void;
  onPreviewReady: (draft: CurriculumDraft, sourceLabel: string) => void;
}

export const CurriculumImportModal: React.FC<CurriculumImportModalProps> = ({
  templates,
  onClose,
  onPreviewReady,
}) => {
  const [activeTab, setActiveTab] = useState<'file' | 'template'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [university, setUniversity] = useState('');
  const [major, setMajor] = useState('');
  const [cohort, setCohort] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingTemplateCode, setLoadingTemplateCode] = useState<string | null>(null);
  const [error, setError] = useState('');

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 px-4 py-6 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading && !loadingTemplateCode) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-curriculum-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xl shadow-slate-950/15"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2EDF7] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-800">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 id="import-curriculum-title" className="text-base font-bold text-slate-900">
                Import Niên giám đào tạo
              </h2>
              <p className="text-xs text-slate-500">
                Dữ liệu sau khi import sẽ mở ở trình chỉnh sửa trực tiếp để bạn kiểm tra trước khi lưu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading || Boolean(loadingTemplateCode)}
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
            onClick={() => {
              setActiveTab('file');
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
          <button
            type="button"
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
            Chọn Template mẫu ({templates.length})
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
            <div className="space-y-3">
              {templates.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Chưa có Template Niên giám mẫu nào khả dụng.
                </p>
              ) : (
                templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2EDF7] bg-slate-50/40 p-4 transition hover:border-sky-300 hover:bg-sky-50/30"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-900">
                          {tpl.code}
                        </span>
                        {tpl.cohort && (
                          <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {tpl.cohort}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{tpl.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {tpl.university} · {tpl.major} · {tpl.totalCredits} tín chỉ
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      isLoading={loadingTemplateCode === tpl.code}
                      disabled={Boolean(loadingTemplateCode)}
                      onClick={() => void handleLoadTemplate(tpl)}
                    >
                      Tải để kiểm tra & chỉnh sửa
                    </Button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
