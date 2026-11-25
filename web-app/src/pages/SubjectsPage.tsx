import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useSubjectStore } from '../stores/subjectStore';
import { EmptyState } from '../components/common/EmptyState';

export const SubjectsPage: React.FC = () => {
  const { courses, isLoading, error, fetchCourses } = useSubjectStore();
  const [search, setSearch] = useState('');

  useEffect(() => {
    void fetchCourses();
  }, [fetchCourses]);

  const filtered = courses.filter((course) =>
    `${course.name} ${course.subjectCode || ''}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-slate-900">Môn học</h1>
          <p className="mt-1 text-sm text-slate-500">
            Các môn đã đăng ký trong học kỳ từ Academic Service.
          </p>
        </header>

        {courses.length > 0 && (
          <input
            aria-label="Tìm môn học"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên hoặc mã môn"
            className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2"
          />
        )}

        {isLoading ? (
          <p className="rounded-xl bg-white p-8 text-center text-slate-500">Đang tải môn học…</p>
        ) : error ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
            {error}
          </p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="Chưa có môn học"
            description="Hãy tạo học kỳ và đăng ký môn từ Niên giám để danh sách môn học xuất hiện ở đây."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((course) => (
              <Link
                key={course.id}
                to={`/subjects/${course.id}`}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      {course.subjectCode || 'Mã môn chưa có'}
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-slate-900">{course.name}</h2>
                    <p className="mt-1 text-xs text-slate-500">{course.semester?.name}</p>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-sm text-blue-700">
                    {course.credits} tín chỉ
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
