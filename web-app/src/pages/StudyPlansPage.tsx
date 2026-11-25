import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { academicApi, AcademicSemester } from '../api/academicApi';
import { getApiErrorMessage } from '../utils/errorHandler';

const initialForm = {
  name: '',
  academicYear: '',
  termOrder: '',
  startDate: '',
  endDate: '',
  status: 'PLANNED' as AcademicSemester['status'],
  targetGpa4: '',
};

const initialCourseForm = {
  semesterId: '',
  subjectCode: '',
  name: '',
  credits: '',
};

export const StudyPlansPage: React.FC = () => {
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState(initialCourseForm);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await academicApi.getSemesters();
      const items = res.data || [];
      setSemesters(items);
      setCourseForm((current) => ({
        ...current,
        semesterId: current.semesterId || items[0]?.id || '',
      }));
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không tải được học kỳ.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const payload = {
      name: form.name.trim(),
      academicYear: form.academicYear || null,
      termOrder: Number(form.termOrder),
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      status: form.status,
      targetGpa4: form.targetGpa4 === '' ? null : Number(form.targetGpa4),
    };
    try {
      if (editingId) {
        await academicApi.updateSemester(editingId, payload);
      } else {
        await academicApi.createSemester(payload);
      }
      setForm(initialForm);
      setEditingId(null);
      await load();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không lưu được học kỳ.'));
    }
  };

  const edit = (semester: AcademicSemester) => {
    setEditingId(semester.id);
    setForm({
      name: semester.name,
      academicYear: semester.academicYear || '',
      termOrder: String(semester.termOrder),
      startDate: semester.startDate?.slice(0, 10) || '',
      endDate: semester.endDate?.slice(0, 10) || '',
      status: semester.status,
      targetGpa4: semester.targetGpa4 == null ? '' : String(semester.targetGpa4),
    });
  };

  const remove = async (semester: AcademicSemester) => {
    if (!window.confirm(`Xóa học kỳ “${semester.name}”?`)) return;
    try {
      await academicApi.deleteSemester(semester.id);
      await load();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không xóa được học kỳ.'));
    }
  };

  const enrollCourse = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await academicApi.enrollCourse(courseForm.semesterId, {
        subjectCode: courseForm.subjectCode.trim() || undefined,
        name: courseForm.name.trim(),
        credits: Number(courseForm.credits),
      });
      setCourseForm((current) => ({ ...initialCourseForm, semesterId: current.semesterId }));
      await load();
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Không đăng ký được môn vào học kỳ.'));
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-slate-900">Học kỳ</h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý học kỳ theo Academic Service. Chức năng kế hoạch cũ không có endpoint tương ứng trong backend.
          </p>
        </header>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <form onSubmit={submit} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
          <h2 className="md:col-span-2 font-semibold">
            {editingId ? 'Cập nhật học kỳ' : 'Tạo học kỳ'}
          </h2>
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Tên học kỳ"
            className="rounded-lg border p-2"
          />
          <input
            value={form.academicYear}
            onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
            placeholder="Năm học"
            className="rounded-lg border p-2"
          />
          <input
            required
            type="number"
            min="1"
            value={form.termOrder}
            onChange={(e) => setForm({ ...form, termOrder: e.target.value })}
            placeholder="Thứ tự học kỳ"
            className="rounded-lg border p-2"
          />
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value as AcademicSemester['status'] })}
            className="rounded-lg border p-2"
          >
            <option value="PLANNED">Dự kiến</option>
            <option value="ONGOING">Đang học</option>
            <option value="COMPLETED">Hoàn thành</option>
          </select>
          <label className="text-sm text-slate-600">
            Bắt đầu
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="mt-1 block w-full rounded-lg border p-2"
            />
          </label>
          <label className="text-sm text-slate-600">
            Kết thúc
            <input
              type="date"
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              className="mt-1 block w-full rounded-lg border p-2"
            />
          </label>
          <label className="text-sm text-slate-600">
            GPA mục tiêu (thang 4)
            <input
              type="number"
              min="0"
              max="4"
              step="0.01"
              value={form.targetGpa4}
              onChange={(e) => setForm({ ...form, targetGpa4: e.target.value })}
              className="mt-1 block w-full rounded-lg border p-2"
            />
          </label>
          <div className="flex items-end gap-2">
            <button className="rounded-lg bg-blue-600 px-4 py-2 text-white">
              {editingId ? 'Lưu' : 'Tạo học kỳ'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(initialForm);
                }}
                className="rounded-lg border px-4 py-2"
              >
                Hủy
              </button>
            )}
          </div>
        </form>

        <form onSubmit={enrollCourse} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-4">
          <h2 className="font-semibold md:col-span-4">Đăng ký môn học vào học kỳ</h2>
          <select
            required
            value={courseForm.semesterId}
            onChange={(e) => setCourseForm({ ...courseForm, semesterId: e.target.value })}
            className="rounded-lg border p-2"
          >
            <option value="">Chọn học kỳ</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            value={courseForm.subjectCode}
            onChange={(e) => setCourseForm({ ...courseForm, subjectCode: e.target.value })}
            placeholder="Mã môn (nếu có)"
            className="rounded-lg border p-2"
          />
          <input
            required
            value={courseForm.name}
            onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
            placeholder="Tên môn"
            className="rounded-lg border p-2"
          />
          <div className="flex gap-2">
            <input
              required
              type="number"
              min="0"
              max="30"
              value={courseForm.credits}
              onChange={(e) => setCourseForm({ ...courseForm, credits: e.target.value })}
              placeholder="Tín chỉ"
              className="min-w-0 flex-1 rounded-lg border p-2"
            />
            <button
              disabled={!courseForm.semesterId}
              className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
            >
              Đăng ký
            </button>
          </div>
        </form>

        {loading ? (
          <p className="rounded-xl bg-white p-6 text-slate-500">Đang tải học kỳ…</p>
        ) : semesters.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-slate-500">
            Tài khoản chưa có học kỳ nào.
          </p>
        ) : (
          <div className="space-y-3">
            {semesters.map((s) => (
              <article
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-5"
              >
                <div>
                  <h2 className="font-semibold">{s.name}</h2>
                  <p className="text-sm text-slate-500">
                    {s.academicYear || 'Chưa có năm học'} ·{' '}
                    {s.summary?.totalCourses ?? s.courses?.length ?? 0} môn ·{' '}
                    {s.summary?.displayCredits ?? 0} tín chỉ · GPA{' '}
                    {s.summary?.semesterGpa4 ?? '—'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => edit(s)}
                    className="rounded border px-3 py-1.5 text-sm"
                  >
                    Sửa
                  </button>
                  <button
                    onClick={() => void remove(s)}
                    className="rounded border border-red-200 px-3 py-1.5 text-sm text-red-700"
                  >
                    Xóa
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
