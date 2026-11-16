import React, { FormEvent, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { academicApi, AcademicCourse } from '../api/academicApi';

interface GradeRow { id?: string; name: string; weightPercent: number; score: number | null; isFinalExam: boolean; sortOrder?: number; notes?: string | null; }

export const SubjectDetailPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [course, setCourse] = useState<AcademicCourse | null>(null);
  const [grades, setGrades] = useState<any>(null);
  const [rows, setRows] = useState<GradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const [courseRes, gradeRes] = await Promise.all([academicApi.getCourse(id), academicApi.getGrades(id)]);
      setCourse(courseRes.data || null);
      let gradeData = gradeRes.data || null;
      let initialRows: GradeRow[] | undefined = gradeData?.components;
      const legacyKey = `mentorai_grades_${id}`;
      const savedLegacyGrades = localStorage.getItem(legacyKey);
      if (!(gradeData?.components?.length) && savedLegacyGrades) {
        try {
          const previousRows = JSON.parse(savedLegacyGrades) as Array<{ name: string; weight: number; score: number | '' }>;
          if (previousRows.length) {
            const migrated = await academicApi.updateGrades(id, { components: previousRows.map((row, index) => ({
              name: row.name, weightPercent: Number(row.weight), score: row.score === '' ? null : Number(row.score), isFinalExam: false, sortOrder: index + 1,
            })) });
            gradeData = migrated.data || gradeData;
            initialRows = gradeData?.components;
            localStorage.removeItem(legacyKey);
          }
        } catch (migrationError: any) {
          try {
            const previousRows = JSON.parse(savedLegacyGrades) as Array<{ name: string; weight: number; score: number | '' }>;
            initialRows = previousRows.map((row, index) => ({ id: `local-${index}`, name: row.name, weightPercent: Number(row.weight), score: row.score === '' ? null : Number(row.score), isFinalExam: false, sortOrder: index + 1 }));
            setError(migrationError.response?.data?.error?.message || 'Bảng điểm đã lưu trên máy chưa chuyển được lên máy chủ. Dữ liệu cũ vẫn còn trên trình duyệt; hãy kiểm tra và lưu lại.');
          } catch {
            setError('Không đọc được dữ liệu bảng điểm cũ trên trình duyệt.');
          }
        }
      }
      setGrades(gradeData);
      setRows((initialRows || []).map((component: GradeRow) => ({ ...component })));
    } catch (e: any) { setError(e.response?.data?.error?.message || e.message || 'Không tải được dữ liệu môn học.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (id) void load(); }, [id]);

  const addRow = () => setRows(old => [...old, { name: '', weightPercent: 0, score: null, isFinalExam: false, sortOrder: old.length + 1 }]);
  const updateRow = (index: number, key: keyof GradeRow, value: string | number | boolean | null) => setRows(old => old.map((row, i) => i === index ? { ...row, [key]: value } : row));

  const saveGrades = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const data = await academicApi.updateGrades(id, { components: rows.map((row, index) => ({ name: row.name.trim(), weightPercent: Number(row.weightPercent), score: row.score == null ? null : Number(row.score), isFinalExam: row.isFinalExam, sortOrder: index + 1, notes: row.notes || null })) });
      setGrades(data.data || null); setRows((data.data?.components || []).map((component: GradeRow) => ({ ...component })));
    } catch (e: any) { setError(e.response?.data?.error?.message || e.message || 'Không lưu được bảng điểm.'); }
    finally { setSaving(false); }
  };

  return <AppLayout><div className="mx-auto max-w-5xl space-y-6">
    <Link to="/subjects" className="text-sm text-blue-700">← Danh sách môn học</Link>
    {loading ? <p className="rounded-xl bg-white p-8 text-center text-slate-500">Đang tải…</p> : error && !course ? <p role="alert" className="rounded-xl bg-red-50 p-5 text-red-700">{error}</p> : course && <>
      <header className="rounded-xl border bg-white p-6"><p className="text-sm text-slate-500">{course.subjectCode || 'Mã môn chưa có'} · {course.semester?.name || 'Học kỳ'}</p><h1 className="mt-1 text-2xl font-bold">{course.name}</h1><p className="mt-2 text-sm text-slate-600">{course.credits} tín chỉ · {course.status} · Điểm tổng kết: {course.finalScore10 ?? '—'} / 10 {course.letterGrade ? `(${course.letterGrade})` : ''}</p></header>
      <section className="rounded-xl border bg-white p-6"><h2 className="text-lg font-semibold">Bảng điểm thành phần</h2><p className="mt-1 text-sm text-slate-500">Dữ liệu được đọc và lưu qua Academic Service.</p>
        {error && <p role="alert" className="my-3 rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <form onSubmit={saveGrades} className="mt-4 space-y-3">{rows.map((row, index) => <div key={row.id || index} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[2fr_1fr_1fr_auto]">
          <input required value={row.name} onChange={e => updateRow(index, 'name', e.target.value)} placeholder="Tên đầu điểm" className="rounded border px-3 py-2" />
          <label className="text-xs text-slate-500">Trọng số %<input required type="number" min="0.01" max="100" step="0.01" value={row.weightPercent} onChange={e => updateRow(index, 'weightPercent', Number(e.target.value))} className="mt-1 w-full rounded border px-3 py-2 text-sm" /></label>
          <label className="text-xs text-slate-500">Điểm / 10<input type="number" min="0" max="10" step="0.01" value={row.score ?? ''} onChange={e => updateRow(index, 'score', e.target.value === '' ? null : Number(e.target.value))} className="mt-1 w-full rounded border px-3 py-2 text-sm" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={row.isFinalExam} onChange={e => updateRow(index, 'isFinalExam', e.target.checked)} />Cuối kỳ</label>
        </div>)}
          {rows.length === 0 && <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Chưa thiết lập đầu điểm cho môn này.</p>}
          <div className="flex gap-2"><button type="button" onClick={addRow} className="rounded-lg border px-4 py-2">Thêm đầu điểm</button><button disabled={saving || rows.length === 0} className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{saving ? 'Đang lưu…' : 'Lưu bảng điểm'}</button></div>
        </form>
        <div className="mt-5 border-t pt-4 text-sm text-slate-600">Tổng trọng số: {grades?.totalWeight ?? '—'}% · Điểm hiện tại: {grades?.currentProvisionalAverage10 ?? '—'} / 10 · Điểm cuối: {grades?.finalScore10 ?? '—'} / 10</div>
      </section>
    </>}
  </div></AppLayout>;
};
