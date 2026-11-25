import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, CalendarRange } from 'lucide-react';
import { academicApi } from '../api/academicApi';
import { CurriculumWorkspace } from '../components/academic/CurriculumWorkspace';
import { SemesterPlannerWorkspace } from '../components/academic/SemesterPlannerWorkspace';
import { AppLayout } from '../components/layout/AppLayout';
import type {
  AcademicSemester,
  CurriculumData,
  CurriculumTemplateSummary,
} from '../types';
import { getApiErrorMessage } from '../utils/errorHandler';

type ProgramTab = 'curriculum' | 'semesters';

export const AcademicProgramPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: ProgramTab =
    searchParams.get('tab') === 'semesters' ? 'semesters' : 'curriculum';

  const [curriculum, setCurriculum] = useState<CurriculumData | null>(null);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [templates, setTemplates] = useState<CurriculumTemplateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setError('');
    const [currRes, semRes, tplRes] = await Promise.allSettled([
      academicApi.getCurriculum(),
      academicApi.getSemesters(),
      academicApi.getCurriculumTemplates(),
    ]);

    const errors: string[] = [];

    if (currRes.status === 'fulfilled') {
      setCurriculum(currRes.value.data ?? null);
    } else {
      errors.push(getApiErrorMessage(currRes.reason, 'Không tải được Niên giám đào tạo.'));
    }

    if (semRes.status === 'fulfilled') {
      setSemesters(semRes.value.data ?? []);
    } else {
      errors.push(getApiErrorMessage(semRes.reason, 'Không tải được danh sách học kỳ.'));
    }

    if (tplRes.status === 'fulfilled') {
      setTemplates(tplRes.value.data ?? []);
    }

    if (errors.length > 0) {
      setError(errors.join(' '));
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadAll().finally(() => setLoading(false));
  }, [loadAll]);

  const setTab = (tab: ProgramTab) => {
    setSearchParams({ tab }, { replace: true });
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        {/* Header & Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Chương trình học
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Quản lý Niên giám đào tạo, tạo học kỳ và sắp xếp môn học theo từng học kỳ.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#D5E6F6] bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setTab('curriculum')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'curriculum'
                  ? 'bg-[#E2EFFB] text-[#162E4A] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Niên giám đào tạo
            </button>
            <button
              type="button"
              onClick={() => setTab('semesters')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === 'semesters'
                  ? 'bg-[#E2EFFB] text-[#162E4A] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              Học kỳ & Sắp xếp môn ({semesters.length})
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-10 text-center text-xs text-slate-500">
            Đang tải dữ liệu Chương trình học…
          </div>
        ) : activeTab === 'curriculum' ? (
          <CurriculumWorkspace
            curriculum={curriculum}
            templates={templates}
            onSaved={loadAll}
          />
        ) : (
          <SemesterPlannerWorkspace
            semesters={semesters}
            curriculum={curriculum}
            onChanged={loadAll}
          />
        )}
      </div>
    </AppLayout>
  );
};
