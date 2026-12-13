import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpDown, CalendarRange, RotateCcw, Search } from 'lucide-react';
import { academicApi } from '../api/academicApi';
import { EmptyState } from '../components/common/EmptyState';
import { AppLayout } from '../components/layout/AppLayout';
import { useSubjectStore } from '../stores/subjectStore';
import type { AcademicCourse, AcademicSemester } from '../types';
import { normalizeSearchText } from '../utils/academicHelpers';

type SubjectSortOption =
  | 'semester_desc'
  | 'semester_asc'
  | 'name_asc'
  | 'name_desc'
  | 'credits_desc'
  | 'credits_asc'
  | 'score_desc'
  | 'code_asc';

const COURSE_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PLANNED: { label: 'Dự kiến', className: 'bg-slate-100 text-slate-700' },
  IN_PROGRESS: { label: 'Đang học', className: 'bg-sky-50 text-sky-800' },
  PASSED: { label: 'Đạt', className: 'bg-emerald-50 text-emerald-700' },
  FAILED: { label: 'Chưa đạt', className: 'bg-rose-50 text-rose-700' },
  WITHDRAWN: { label: 'Đã rút', className: 'bg-slate-100 text-slate-500' },
};

const compareCourses = (a: AcademicCourse, b: AcademicCourse, sortBy: SubjectSortOption): number => {
  const orderA = a.semester?.termOrder ?? 0;
  const orderB = b.semester?.termOrder ?? 0;

  switch (sortBy) {
    case 'semester_desc':
      if (orderB !== orderA) return orderB - orderA;
      return a.name.localeCompare(b.name, 'vi');
    case 'semester_asc':
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name, 'vi');
    case 'name_asc':
      return a.name.localeCompare(b.name, 'vi');
    case 'name_desc':
      return b.name.localeCompare(a.name, 'vi');
    case 'credits_desc':
      if (b.credits !== a.credits) return b.credits - a.credits;
      return a.name.localeCompare(b.name, 'vi');
    case 'credits_asc':
      if (a.credits !== b.credits) return a.credits - b.credits;
      return a.name.localeCompare(b.name, 'vi');
    case 'score_desc': {
      const scoreA = a.finalScore10;
      const scoreB = b.finalScore10;
      if (scoreA == null && scoreB == null) return a.name.localeCompare(b.name, 'vi');
      if (scoreA == null) return 1;
      if (scoreB == null) return -1;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.name.localeCompare(b.name, 'vi');
    }
    case 'code_asc': {
      const codeA = a.subjectCode?.trim() || '';
      const codeB = b.subjectCode?.trim() || '';
      if (!codeA && !codeB) return a.name.localeCompare(b.name, 'vi');
      if (!codeA) return 1;
      if (!codeB) return -1;
      const cmp = codeA.localeCompare(codeB, 'vi');
      return cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'vi');
    }
  }
};

export const SubjectsPage: React.FC = () => {
  const { courses, isLoading, error, fetchCourses } = useSubjectStore();
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [search, setSearch] = useState('');
  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [sortBy, setSortBy] = useState<SubjectSortOption>('semester_desc');
  const hasInitializedSemesterRef = useRef(false);

  useEffect(() => {
    void fetchCourses();
    let mounted = true;
    void academicApi
      .getSemesters()
      .then((res) => {
        if (mounted) {
          setSemesters(res.data ?? []);
        }
      })
      .catch(() => {
        // Fallback: danh sách học kỳ vẫn được tổng hợp từ courses
      });
    return () => {
      mounted = false;
    };
  }, [fetchCourses]);

  const semesterOptions = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; termOrder: number; courseCount: number }
    >();

    for (const sem of semesters) {
      map.set(sem.id, {
        id: sem.id,
        name: sem.name,
        termOrder: sem.termOrder,
        courseCount: 0,
      });
    }

    for (const course of courses) {
      const semId = course.semesterId || course.semester?.id;
      if (!semId) continue;
      const existing = map.get(semId);
      if (existing) {
        existing.courseCount += 1;
      } else {
        map.set(semId, {
          id: semId,
          name: course.semester?.name || 'Học kỳ',
          termOrder: course.semester?.termOrder ?? 0,
          courseCount: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.termOrder - b.termOrder);
  }, [semesters, courses]);

  const defaultSemesterId = useMemo(
    () => semesterOptions.find((s) => s.termOrder === 1)?.id ?? semesterOptions[0]?.id ?? '',
    [semesterOptions]
  );

  useEffect(() => {
    if (!hasInitializedSemesterRef.current && defaultSemesterId) {
      hasInitializedSemesterRef.current = true;
      setSelectedSemesterId(defaultSemesterId);
    }
  }, [defaultSemesterId]);

  const normalizedQuery = normalizeSearchText(search);

  const filteredCourses = useMemo(() => {
    const matched = courses.filter((course) => {
      const courseSemId = course.semesterId || course.semester?.id || '';
      if (selectedSemesterId && courseSemId !== selectedSemesterId) {
        return false;
      }
      if (normalizedQuery) {
        const target = normalizeSearchText(
          `${course.name} ${course.subjectCode || ''} ${course.classCode || ''} ${course.semester?.name || ''} ${course.instructorName || ''}`
        );
        if (!target.includes(normalizedQuery)) return false;
      }
      return true;
    });

    return [...matched].sort((a, b) => compareCourses(a, b, sortBy));
  }, [courses, selectedSemesterId, normalizedQuery, sortBy]);

  const filteredCredits = useMemo(
    () => filteredCourses.reduce((sum, course) => sum + course.credits, 0),
    [filteredCourses]
  );

  const hasActiveFilter =
    Boolean(search.trim()) ||
    selectedSemesterId !== defaultSemesterId ||
    sortBy !== 'semester_desc';

  const resetFilters = () => {
    setSearch('');
    setSelectedSemesterId(defaultSemesterId);
    setSortBy('semester_desc');
  };

  const showAllCourses = () => {
    setSearch('');
    setSelectedSemesterId('');
    setSortBy('semester_desc');
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        <header>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Môn học
          </h1>
        </header>

        {(courses.length > 0 || semesterOptions.length > 0) && (
          <section className="space-y-3 rounded-2xl border border-[#E2EDF7] bg-white p-3.5 shadow-2xs">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label="Tìm môn học"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo tên môn, mã môn hoặc giảng viên..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="relative">
                <CalendarRange className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <select
                  aria-label="Lọc theo học kỳ"
                  value={selectedSemesterId}
                  onChange={(e) => setSelectedSemesterId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
                >
                  <option value="">Tất cả học kỳ ({courses.length} môn)</option>
                  {semesterOptions.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      Kỳ {sem.termOrder} · {sem.name} ({sem.courseCount} môn)
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <select
                  aria-label="Sắp xếp môn học"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SubjectSortOption)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-700 focus:border-sky-500 focus:outline-none"
                >
                  <option value="semester_desc">Học kỳ mới nhất</option>
                  <option value="semester_asc">Học kỳ cũ nhất</option>
                  <option value="name_asc">Tên môn (A → Z)</option>
                  <option value="name_desc">Tên môn (Z → A)</option>
                  <option value="credits_desc">Tín chỉ (Cao → Thấp)</option>
                  <option value="credits_asc">Tín chỉ (Thấp → Cao)</option>
                  <option value="score_desc">Điểm tổng kết (Cao → Thấp)</option>
                  <option value="code_asc">Mã môn (A → Z)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
              <span>
                Đang hiển thị <strong className="text-slate-800">{filteredCourses.length}</strong> /{' '}
                {courses.length} môn ·{' '}
                <strong className="text-slate-800">{filteredCredits}</strong> tín chỉ
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-sky-800 transition hover:bg-sky-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          </section>
        )}

        {isLoading ? (
          <div className="rounded-2xl border border-[#E2EDF7] bg-white p-10 text-center text-xs text-slate-500">
            Đang tải môn học…
          </div>
        ) : error ? (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
          >
            {error}
          </p>
        ) : courses.length === 0 ? (
          <EmptyState
            title="Chưa có môn học"
            description="Hãy tạo học kỳ và đăng ký môn từ Niên giám để danh sách môn học xuất hiện ở đây."
          />
        ) : filteredCourses.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <h2 className="text-sm font-bold text-slate-900">Không có môn học phù hợp</h2>
            <p className="mt-1 text-xs text-slate-500">
              Không tìm thấy môn học nào khớp với học kỳ hoặc từ khóa đang chọn.
            </p>
            <button
              type="button"
              onClick={showAllCourses}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Xem tất cả học kỳ
            </button>
          </section>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredCourses.map((course) => {
              const statusMeta =
                COURSE_STATUS_BADGE[course.status] || COURSE_STATUS_BADGE.PLANNED;

              return (
                <Link
                  key={course.id}
                  to={`/subjects/${course.id}`}
                  className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs transition hover:border-sky-300 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {course.subjectCode || 'Chưa có mã'}
                        </span>
                        {course.semester?.termOrder != null && (
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900 tabular-nums">
                            Kỳ {course.semester.termOrder}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <h2 className="mt-2 text-base font-bold text-slate-900">{course.name}</h2>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {course.semester?.name && <span>{course.semester.name}</span>}
                        {course.finalScore10 != null && (
                          <span className="tabular-nums">
                            Điểm: <strong className="text-slate-800">{course.finalScore10}</strong>
                            {course.letterGrade ? ` (${course.letterGrade})` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900 tabular-nums">
                      {course.credits} tín chỉ
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
