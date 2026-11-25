import React, { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { academicApi, AcademicCourse } from '../../api/academicApi';
import { getApiErrorMessage } from '../../utils/errorHandler';

export const TimetableView: React.FC = () => {
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    academicApi
      .getCourses()
      .then((res) => setCourses(res.data || []))
      .catch((err: unknown) => setError(getApiErrorMessage(err, 'Không tải được lịch học.')))
      .finally(() => setLoading(false));
  }, []);

  const sessions = courses
    .flatMap((course) => (course.schedules || []).map((slot) => ({ course, slot })))
    .sort((a, b) => a.slot.dayOfWeek - b.slot.dayOfWeek || a.slot.startTime.localeCompare(b.slot.startTime));

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Thời khóa biểu</h1>
        <p className="mt-1 text-sm text-slate-500">
          Lịch được lấy từ các lớp môn học trong Academic Service.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-5 text-red-700">
          {error}
        </p>
      ) : loading ? (
        <p className="rounded-xl bg-white p-8 text-center text-slate-500">
          Đang tải thời khóa biểu…
        </p>
      ) : sessions.length === 0 ? (
        <section className="rounded-xl border border-[#E2EDF7] bg-white p-8 text-center shadow-sm">
          <CalendarDays className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 font-semibold text-slate-800">Chưa có lịch học</h2>
          <p className="mt-1 text-sm text-slate-500">
            Các lớp chưa có buổi học nào được khai báo.
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {sessions.map(({ course, slot }) => (
            <article
              key={`${course.id}-${slot.id}`}
              className="flex flex-wrap items-center gap-4 rounded-xl border bg-white p-4"
            >
              <div className="min-w-28 font-semibold text-blue-700">
                {slot.dayLabel}
                <div className="text-sm text-slate-600">
                  {slot.startTime}–{slot.endTime}
                </div>
              </div>
              <div className="flex-1">
                <h2 className="font-medium text-slate-900">{course.name}</h2>
                <p className="text-sm text-slate-500">
                  {course.subjectCode || 'Mã môn chưa có'} · {course.semester?.name}
                </p>
              </div>
              <div className="text-right text-sm text-slate-600">
                {slot.room || course.roomDefault || 'Chưa có phòng'}
                <div>{slot.sessionType || ''}</div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
