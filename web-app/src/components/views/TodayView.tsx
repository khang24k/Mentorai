import React from 'react';
import { ClipboardList } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useEffect, useState } from 'react';
import { academicApi, AcademicCourse } from '../../api/academicApi';

export const TodayView: React.FC = () => {
  const { user } = useAuthStore();
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [scheduleError, setScheduleError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    academicApi.getCourses().then((response) => setCourses(response.data || []))
      .catch((error: any) => setScheduleError(error.response?.data?.error?.message || error.message || 'Không tải được lịch học.'))
      .finally(() => setLoading(false));
  }, []);
  const firstName = user?.fullName?.trim().split(/\s+/).pop() || 'bạn';
  const today = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  const weekday = (new Date().getDay() + 6) % 7 + 1;
  const localDate = new Date();
  const todayIso = `${localDate.getFullYear()}-${String(localDate.getMonth() + 1).padStart(2, '0')}-${String(localDate.getDate()).padStart(2, '0')}`;
  const todaySchedule = courses.flatMap((course) => (course.schedules || [])
    .filter((slot) => slot.dayOfWeek === weekday
      && (!slot.startDate || slot.startDate.slice(0, 10) <= todayIso)
      && (!slot.endDate || slot.endDate.slice(0, 10) >= todayIso)
      && !(slot.excludedDates || []).some((date) => date.slice(0, 10) === todayIso))
    .map((slot) => ({ course, slot })))
    .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <header className="space-y-1 pt-1">
        <p className="text-sm text-slate-500">{today}</p>
        <h1 className="text-3xl font-semibold text-slate-900">Chào {firstName}</h1>
      </header>

      <section className="rounded-xl border border-[#E2EDF7] bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-slate-800">Lịch học hôm nay</h2>
        {scheduleError ? <p role="alert" className="mt-3 text-sm text-red-700">{scheduleError}</p> : loading ? <p className="mt-3 text-sm text-slate-500">Đang tải lịch học…</p> : todaySchedule.length === 0 ? <p className="mt-3 text-sm text-slate-500">Hôm nay chưa có buổi học được ghi nhận.</p> : <div className="mt-3 divide-y">{todaySchedule.map(({course, slot}) => <div key={`${course.id}-${slot.id}`} className="flex flex-wrap justify-between gap-3 py-3"><div><p className="font-medium">{course.name}</p><p className="text-sm text-slate-500">{slot.room || course.roomDefault || 'Chưa có phòng'} · {course.semester?.name}</p></div><p className="text-sm font-medium text-blue-700">{slot.startTime}–{slot.endTime}</p></div>)}</div>}
      </section>

      <section className="rounded-xl border border-[#E2EDF7] bg-white p-8 text-center shadow-sm">
        <ClipboardList className="mx-auto h-8 w-8 text-slate-400" />
        <h2 className="mt-3 font-semibold text-slate-800">Chưa có dữ liệu nhiệm vụ hôm nay</h2>
        <p className="mt-1 text-sm text-slate-500">
          Backend hiện chưa triển khai Task Service/API nhiệm vụ.
        </p>
      </section>
    </div>
  );
};
