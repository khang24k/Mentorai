import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { BarChart3, FileUp } from 'lucide-react';
import { academicApi } from '../../api/academicApi';
import { CurriculumProgressData, GpaTrendsData } from '../../types';
import { getApiErrorMessage } from '../../utils/errorHandler';

interface CurriculumMetadata {
  name: string;
  university: string;
  major: string;
  cohort: string;
}

const emptyMetadata: CurriculumMetadata = { name: '', university: '', major: '', cohort: '' };

const Stat = ({ label, value, suffix = '' }: { label: string; value: string | number; suffix?: string }) => (
  <div className="rounded-xl border bg-white p-5">
    <p className="text-sm text-slate-500">{label}</p>
    <p className="mt-2 text-2xl font-semibold text-slate-900">
      {value}
      {suffix}
    </p>
  </div>
);

export const DashboardView: React.FC = () => {
  const [trends, setTrends] = useState<GpaTrendsData | null>(null);
  const [progress, setProgress] = useState<CurriculumProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [curriculumFile, setCurriculumFile] = useState<File | null>(null);
  const [metadata, setMetadata] = useState(emptyMetadata);
  const [importMessage, setImportMessage] = useState('');
  const [importError, setImportError] = useState('');

  const loadDashboard = useCallback(async () => {
    const [gpa, curriculum] = await Promise.allSettled([
      academicApi.getGpaTrends(),
      academicApi.getCurriculumProgress(),
    ]);
    const nextErrors: string[] = [];

    if (gpa.status === 'fulfilled') {
      setTrends(gpa.value.data || null);
    } else {
      nextErrors.push(getApiErrorMessage(gpa.reason, 'Không tải được thống kê GPA.'));
    }

    if (curriculum.status === 'fulfilled') {
      setProgress(curriculum.value.data || null);
    } else {
      nextErrors.push(getApiErrorMessage(curriculum.reason, 'Không tải được tiến độ Niên giám.'));
    }

    setErrors(nextErrors);
  }, []);

  useEffect(() => {
    loadDashboard().finally(() => setLoading(false));
  }, [loadDashboard]);

  const importCurriculum = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!curriculumFile) return;
    setImporting(true);
    setImportError('');
    setImportMessage('');

    try {
      await academicApi.importCurriculum(curriculumFile, metadata);
      setCurriculumFile(null);
      setMetadata(emptyMetadata);
      event.currentTarget.reset();
      await loadDashboard();
      setImportMessage('Đã nhập Niên giám. Tiến độ học tập sẽ được tính từ dữ liệu này.');
    } catch (err: unknown) {
      setImportError(getApiErrorMessage(err, 'Không nhập được Niên giám.'));
    } finally {
      setImporting(false);
    }
  };

  const summary = trends?.summary;
  const creditProgress = progress?.overview || {};

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Tổng quan học tập</h1>
        <p className="mt-1 text-sm text-slate-500">
          Số liệu được tổng hợp từ học kỳ, bảng điểm và Niên giám của bạn.
        </p>
      </header>

      {loading ? (
        <p className="rounded-xl bg-white p-8 text-center text-slate-500">Đang tải thống kê…</p>
      ) : (
        <>
          {errors.map((message, i) => (
            <p key={i} role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {message}
            </p>
          ))}

          {!summary && !progress ? (
            <section className="rounded-xl border bg-white p-8 text-center">
              <BarChart3 className="mx-auto h-8 w-8 text-slate-400" />
              <h2 className="mt-3 font-semibold">Chưa có dữ liệu thống kê</h2>
              <p className="mt-1 text-sm text-slate-500">
                Thêm học kỳ, môn học hoặc Niên giám để bắt đầu.
              </p>
            </section>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="CPA tích lũy" value={summary?.currentCpa4 ?? '—'} suffix="/ 4" />
                <Stat
                  label="Tín chỉ tích lũy"
                  value={summary?.accumulatedCredits ?? creditProgress.totalEarnedCredits ?? '—'}
                />
                <Stat
                  label="Tổng tín chỉ yêu cầu"
                  value={summary?.totalRequiredCredits ?? creditProgress.totalRequiredCredits ?? '—'}
                />
                <Stat label="Số học kỳ có dữ liệu" value={summary?.totalSemesters ?? '—'} />
              </div>

              {Array.isArray(trends?.semesters) && trends.semesters.length > 0 && (
                <section className="rounded-xl border bg-white p-5">
                  <h2 className="font-semibold">GPA theo học kỳ</h2>
                  <div className="mt-4 space-y-3">
                    {trends.semesters.map((semester) => (
                      <div
                        key={semester.semesterId || semester.semesterName}
                        className="flex items-center gap-3 text-sm"
                      >
                        <span className="w-40 truncate text-slate-600">{semester.semesterName}</span>
                        <div className="h-2 flex-1 rounded-full bg-slate-100">
                          <div
                            className="h-2 rounded-full bg-blue-500"
                            style={{
                              width: `${Math.max(0, Math.min(100, Number(semester.gpa4 || 0) * 25))}%`,
                            }}
                          />
                        </div>
                        <span className="w-12 text-right font-medium">{semester.gpa4 ?? '—'}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {!progress && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <span className="rounded-lg bg-blue-50 p-2 text-blue-700">
                  <FileUp className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-semibold text-slate-900">Bạn chưa thêm Niên giám</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Điều này bình thường. Bạn vẫn có thể dùng các chức năng khác; thêm chương trình đào tạo của trường khi bạn sẵn sàng để xem tiến độ tín chỉ.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <a
                  href="/templates/curriculum-template.xlsx"
                  download
                  className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100"
                >
                  Tải template Niên giám (.xlsx)
                </a>
                <span className="text-sm text-slate-500">
                  Có sheet dữ liệu trống và sheet hướng dẫn điền.
                </span>
              </div>

              <details className="mt-3 rounded-lg bg-slate-50 px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-slate-700">
                  Xem nhanh cách điền
                </summary>
                <div className="mt-3 space-y-2 text-sm text-slate-600">
                  <p>
                    Mỗi dòng trong sheet <strong>Du lieu</strong> là một môn. Giữ nguyên hàng tiêu đề và điền số học kỳ, nhóm Bắt buộc/Tự chọn, mã môn, tên môn, tín chỉ và số tiết theo Niên giám chính thức của ngành bạn.
                  </p>
                  <p>
                    Môn tiên quyết dùng mã và hậu tố: <code>000001(a)</code> = học trước,{' '}
                    <code>000002(b)</code> = tiên quyết, <code>000003(c)</code> = song hành. Môn có dấu * có thể đánh dấu X ở cột cuối.
                  </p>
                  <p>
                    Ví dụ minh họa: học kỳ <code>1</code>, nhóm <code>Bắt buộc</code>, mã{' '}
                    <code>000001</code>, tên <code>Môn ví dụ</code>, 3 tín chỉ, 30 tiết LT, 15 tiết TH. Đây chỉ là ví dụ định dạng, hãy thay bằng môn thật trong chương trình của bạn.
                  </p>
                </div>
              </details>

              <form onSubmit={importCurriculum} className="mt-5 space-y-3">
                <label className="block text-sm font-medium text-slate-700">
                  Tệp Niên giám (.xlsx, .xls, .csv hoặc .json)
                  <input
                    required
                    type="file"
                    accept=".xlsx,.xls,.csv,.json"
                    onChange={(event) => setCurriculumFile(event.target.files?.[0] || null)}
                    className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm"
                  />
                </label>

                <details className="rounded-lg bg-slate-50 px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-slate-700">
                    Thông tin chương trình (không bắt buộc)
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input
                      aria-label="Tên Niên giám"
                      value={metadata.name}
                      onChange={(event) =>
                        setMetadata((current) => ({ ...current, name: event.target.value }))
                      }
                      placeholder="Tên chương trình"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      aria-label="Trường đại học"
                      value={metadata.university}
                      onChange={(event) =>
                        setMetadata((current) => ({ ...current, university: event.target.value }))
                      }
                      placeholder="Trường đại học"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      aria-label="Ngành học"
                      value={metadata.major}
                      onChange={(event) =>
                        setMetadata((current) => ({ ...current, major: event.target.value }))
                      }
                      placeholder="Ngành học"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      aria-label="Khóa học"
                      value={metadata.cohort}
                      onChange={(event) =>
                        setMetadata((current) => ({ ...current, cohort: event.target.value }))
                      }
                      placeholder="Khóa học, ví dụ 2024"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </details>

                {importError && (
                  <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {importError}
                  </p>
                )}
                {importMessage && (
                  <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                    {importMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!curriculumFile || importing}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {importing ? 'Đang nhập…' : 'Thêm Niên giám'}
                </button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
};
