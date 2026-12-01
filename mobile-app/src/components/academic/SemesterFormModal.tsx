import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type { AcademicSemester } from '../../types';
import { Button, Field, FilterChip, ModalSheet, styles } from '../../ui';

type Props = {
  visible: boolean;
  semester?: AcademicSemester | null;
  nextTermOrder: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
};

const STATUS_OPTIONS: Array<{ value: AcademicSemester['status']; label: string }> = [
  { value: 'PLANNED', label: 'Dự kiến' },
  { value: 'ONGOING', label: 'Đang học' },
  { value: 'COMPLETED', label: 'Hoàn thành' },
];

export function SemesterFormModal({
  visible,
  semester,
  nextTermOrder,
  onClose,
  onSaved,
}: Props) {
  const isEditing = Boolean(semester);
  const [name, setName] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [termOrder, setTermOrder] = useState('1');
  const [status, setStatus] = useState<AcademicSemester['status']>('PLANNED');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [targetGpa4, setTargetGpa4] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    if (semester) {
      setName(semester.name);
      setAcademicYear(semester.academicYear || '');
      setTermOrder(String(semester.termOrder));
      setStatus(semester.status);
      setStartDate(semester.startDate ? semester.startDate.slice(0, 10) : '');
      setEndDate(semester.endDate ? semester.endDate.slice(0, 10) : '');
      setTargetGpa4(semester.targetGpa4 != null ? String(semester.targetGpa4) : '');
      setNotes(semester.notes || '');
    } else {
      setName(`Học kỳ ${nextTermOrder}`);
      setAcademicYear('');
      setTermOrder(String(nextTermOrder));
      setStatus('PLANNED');
      setStartDate('');
      setEndDate('');
      setTargetGpa4('');
      setNotes('');
    }
  }, [visible, semester, nextTermOrder]);

  const handleSave = async () => {
    setError('');
    if (!name.trim()) {
      setError('Vui lòng nhập tên học kỳ.');
      return;
    }
    if (startDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
      setError('Ngày bắt đầu phải theo định dạng YYYY-MM-DD.');
      return;
    }
    if (endDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())) {
      setError('Ngày kết thúc phải theo định dạng YYYY-MM-DD.');
      return;
    }
    if (targetGpa4.trim()) {
      const parsed = Number(targetGpa4.trim());
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 4) {
        setError('Mục tiêu GPA (hệ 4) phải nằm trong khoảng 0 đến 4.');
        return;
      }
    }

    const payload = {
      name: name.trim(),
      academicYear: academicYear.trim() || null,
      termOrder: Math.max(1, Number(termOrder || nextTermOrder)),
      status,
      startDate: startDate.trim() || null,
      endDate: endDate.trim() || null,
      targetGpa4: targetGpa4.trim() === '' ? null : Number(targetGpa4.trim()),
      notes: notes.trim() || null,
    };

    setSaving(true);
    try {
      if (semester) {
        await api.put(`/academic/semesters/${semester.id}`, payload);
      } else {
        await api.post('/academic/semesters', payload);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      title={isEditing ? 'Sửa thông tin học kỳ' : 'Tạo học kỳ mới'}
      subtitle="Thiết lập thứ tự kỳ, năm học và trạng thái theo dõi."
      onClose={onClose}
    >
      <Field
        label="Tên học kỳ *"
        value={name}
        onChangeText={setName}
        placeholder="VD: Học kỳ 1"
        autoCapitalize="sentences"
      />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Field
            label="Năm học"
            value={academicYear}
            onChangeText={setAcademicYear}
            placeholder="2025-2026"
          />
        </View>
        <View style={{ flex: 0.7 }}>
          <Field
            label="Thứ tự kỳ"
            value={termOrder}
            onChangeText={setTermOrder}
            keyboardType="number-pad"
            placeholder="1"
          />
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Trạng thái</Text>
        <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
          {STATUS_OPTIONS.map((item) => (
            <FilterChip
              key={item.value}
              label={item.label}
              selected={status === item.value}
              onPress={() => setStatus(item.value)}
            />
          ))}
        </View>
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Field
            label="Ngày bắt đầu"
            value={startDate}
            onChangeText={setStartDate}
            placeholder="YYYY-MM-DD"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Ngày kết thúc"
            value={endDate}
            onChangeText={setEndDate}
            placeholder="YYYY-MM-DD"
          />
        </View>
      </View>

      <Field
        label="Mục tiêu GPA (hệ 4)"
        value={targetGpa4}
        onChangeText={setTargetGpa4}
        placeholder="VD: 3.2"
        keyboardType="decimal-pad"
      />
      <Field
        label="Ghi chú"
        value={notes}
        onChangeText={setNotes}
        placeholder="Ghi chú thêm cho học kỳ..."
        multiline
        autoCapitalize="sentences"
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Button title="Hủy" variant="outline" onPress={onClose} disabled={saving} />
        </View>
        <View style={{ flex: 1.5 }}>
          <Button
            title={isEditing ? 'Lưu thay đổi' : 'Tạo học kỳ'}
            onPress={() => void handleSave()}
            loading={saving}
          />
        </View>
      </View>
    </ModalSheet>
  );
}
