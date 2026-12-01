import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type {
  AcademicCourse,
  AcademicSchedule,
  CourseScheduleInput,
  ScheduleConflictWarning,
  ScheduleSessionType,
} from '../../types';
import { Button, Field, FilterChip, ModalSheet, colors, styles } from '../../ui';
import {
  IUH_PERIOD_SLOTS,
  WEEKDAY_OPTIONS,
  normalizeSessionType,
  resolvePeriodTimeRange,
  scheduleToInput,
} from '../../utils/scheduleHelpers';

type Props = {
  visible: boolean;
  courses: AcademicCourse[];
  editingTarget?: { course: AcademicCourse; slot: AcademicSchedule } | null;
  defaultCourseId?: string;
  defaultDayOfWeek?: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
};

const SESSION_TYPES: Array<{ value: ScheduleSessionType; label: string }> = [
  { value: 'THEORY', label: 'Lý thuyết' },
  { value: 'PRACTICE', label: 'Thực hành' },
  { value: 'OTHER', label: 'Khác' },
];

export function ClassScheduleModal({
  visible,
  courses,
  editingTarget = null,
  defaultCourseId = '',
  defaultDayOfWeek = 1,
  onClose,
  onSaved,
}: Props) {
  const isEditing = Boolean(editingTarget);
  const selectableCourses = useMemo(
    () =>
      courses
        .filter((c) => c.status !== 'WITHDRAWN')
        .slice()
        .sort(
          (a, b) =>
            (b.semester?.termOrder ?? 0) - (a.semester?.termOrder ?? 0) ||
            a.name.localeCompare(b.name, 'vi')
        ),
    [courses]
  );

  const [courseId, setCourseId] = useState('');
  const [sessionType, setSessionType] = useState<ScheduleSessionType>('THEORY');
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [startPeriod, setStartPeriod] = useState('');
  const [endPeriod, setEndPeriod] = useState('');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('09:30');
  const [room, setRoom] = useState('');
  const [instructor, setInstructor] = useState('');
  const [weekInterval, setWeekInterval] = useState('1');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    if (editingTarget) {
      setCourseId(editingTarget.course.id);
      setSessionType(normalizeSessionType(editingTarget.slot.sessionType));
      setDayOfWeek(editingTarget.slot.dayOfWeek);
      setStartPeriod(editingTarget.slot.startPeriod != null ? String(editingTarget.slot.startPeriod) : '');
      setEndPeriod(editingTarget.slot.endPeriod != null ? String(editingTarget.slot.endPeriod) : '');
      setStartTime(editingTarget.slot.startTime.slice(0, 5));
      setEndTime(editingTarget.slot.endTime.slice(0, 5));
      setRoom(editingTarget.slot.room || '');
      setInstructor(editingTarget.slot.instructor || '');
      setWeekInterval(String(editingTarget.slot.weekInterval ?? 1));
      setStartDate(editingTarget.slot.startDate ? editingTarget.slot.startDate.slice(0, 10) : '');
      setEndDate(editingTarget.slot.endDate ? editingTarget.slot.endDate.slice(0, 10) : '');
    } else {
      setCourseId(defaultCourseId || selectableCourses[0]?.id || '');
      setSessionType('THEORY');
      setDayOfWeek(defaultDayOfWeek);
      setStartPeriod('');
      setEndPeriod('');
      setStartTime('07:00');
      setEndTime('09:30');
      setRoom('');
      setInstructor('');
      setWeekInterval('1');
      setStartDate('');
      setEndDate('');
    }
  }, [visible, editingTarget, defaultCourseId, defaultDayOfWeek, selectableCourses]);

  const applyPeriodRange = (nextStart: string, nextEnd: string) => {
    setStartPeriod(nextStart);
    setEndPeriod(nextEnd);
    if (nextStart && nextEnd) {
      const resolved = resolvePeriodTimeRange(Number(nextStart), Number(nextEnd));
      if (resolved) {
        setStartTime(resolved.startTime);
        setEndTime(resolved.endTime);
      }
    }
  };

  const handleSave = async () => {
    setError('');
    const targetCourse = selectableCourses.find((c) => c.id === courseId);
    if (!targetCourse) {
      setError('Vui lòng chọn môn học.');
      return;
    }

    const parsedStartPeriod = startPeriod.trim() ? Number(startPeriod.trim()) : null;
    const parsedEndPeriod = endPeriod.trim() ? Number(endPeriod.trim()) : null;
    if (
      parsedStartPeriod != null &&
      parsedEndPeriod != null &&
      parsedStartPeriod > parsedEndPeriod
    ) {
      setError('Tiết bắt đầu không được lớn hơn tiết kết thúc.');
      return;
    }

    const cleanStart = startTime.trim().slice(0, 5);
    const cleanEnd = endTime.trim().slice(0, 5);
    if (!/^\d{2}:\d{2}$/.test(cleanStart) || !/^\d{2}:\d{2}$/.test(cleanEnd)) {
      setError('Giờ học phải theo định dạng HH:mm (ví dụ: 07:00).');
      return;
    }
    if (cleanStart >= cleanEnd) {
      setError('Giờ bắt đầu phải nhỏ hơn giờ kết thúc.');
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
    if (startDate.trim() && endDate.trim() && startDate.trim() > endDate.trim()) {
      setError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }

    const newSlot: CourseScheduleInput = {
      sessionType,
      dayOfWeek,
      startTime: cleanStart,
      endTime: cleanEnd,
      startPeriod: parsedStartPeriod,
      endPeriod: parsedEndPeriod,
      room: room.trim() || null,
      instructor: instructor.trim() || null,
      startDate: startDate.trim() || null,
      endDate: endDate.trim() || null,
      weekInterval: Math.min(4, Math.max(1, Number(weekInterval || 1))),
      excludedDates: editingTarget?.slot.excludedDates || [],
    };

    const existing = (targetCourse.schedules || []).map(scheduleToInput);
    const nextSchedules = editingTarget
      ? (targetCourse.schedules || []).map((slot) =>
          slot.id === editingTarget.slot.id ? newSlot : scheduleToInput(slot)
        )
      : [...existing, newSlot];

    setSubmitting(true);
    try {
      const response = await api.put<{ scheduleWarnings?: ScheduleConflictWarning[] }>(
        `/academic/courses/${targetCourse.id}`,
        { schedules: nextSchedules }
      );
      const warnings = response.data?.scheduleWarnings || [];
      await onSaved();
      onClose();
      if (warnings.length > 0) {
        Alert.alert('Lưu ý trùng lịch', warnings.map((w) => w.message).join('\n'));
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      title={isEditing ? 'Sửa buổi học trên trường' : 'Thêm buổi học trên trường'}
      subtitle="Thiết lập thứ, tiết học, phòng học và giảng viên."
      onClose={onClose}
    >
      {selectableCourses.length === 0 ? (
        <Text style={styles.error}>
          Chưa có môn học nào trong học kỳ. Hãy thêm môn học trong tab Học tập trước.
        </Text>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Môn học *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              {selectableCourses.map((course) => (
                <FilterChip
                  key={course.id}
                  label={course.subjectCode ? `${course.subjectCode} · ${course.name}` : course.name}
                  selected={courseId === course.id}
                  onPress={() => {
                    if (!isEditing) setCourseId(course.id);
                  }}
                />
              ))}
            </ScrollView>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Loại buổi học</Text>
            <View style={{ flexDirection: 'row', gap: 7 }}>
              {SESSION_TYPES.map((item) => (
                <FilterChip
                  key={item.value}
                  label={item.label}
                  selected={sessionType === item.value}
                  onPress={() => setSessionType(item.value)}
                />
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Thứ trong tuần *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              {WEEKDAY_OPTIONS.map((item) => (
                <FilterChip
                  key={item.value}
                  label={item.label}
                  selected={dayOfWeek === item.value}
                  onPress={() => setDayOfWeek(item.value)}
                />
              ))}
            </ScrollView>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Chọn nhanh tiết bắt đầu (1–15)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {IUH_PERIOD_SLOTS.map((slot) => (
                <FilterChip
                  key={`sp-${slot.period}`}
                  label={`Tiết ${slot.period}`}
                  selected={startPeriod === String(slot.period)}
                  onPress={() => {
                    const nextStart = String(slot.period);
                    const nextEnd =
                      endPeriod && Number(endPeriod) >= slot.period
                        ? endPeriod
                        : String(Math.min(15, slot.period + 2));
                    applyPeriodRange(nextStart, nextEnd);
                  }}
                />
              ))}
            </ScrollView>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Tiết bắt đầu"
                value={startPeriod}
                onChangeText={(v) => applyPeriodRange(v, endPeriod)}
                placeholder="1"
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Tiết kết thúc"
                value={endPeriod}
                onChangeText={(v) => applyPeriodRange(startPeriod, v)}
                placeholder="3"
                keyboardType="number-pad"
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Giờ bắt đầu *"
                value={startTime}
                onChangeText={setStartTime}
                placeholder="07:00"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Giờ kết thúc *"
                value={endTime}
                onChangeText={setEndTime}
                placeholder="09:30"
              />
            </View>
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Phòng học"
                value={room}
                onChangeText={setRoom}
                placeholder="VD: H3.2"
                autoCapitalize="characters"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Chu kỳ lặp (tuần)"
                value={weekInterval}
                onChangeText={setWeekInterval}
                placeholder="1"
                keyboardType="number-pad"
              />
            </View>
          </View>

          <Field
            label="Giảng viên"
            value={instructor}
            onChangeText={setInstructor}
            placeholder="Tên giảng viên (không bắt buộc)"
            autoCapitalize="words"
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Từ ngày (tùy chọn)"
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Đến ngày (tùy chọn)"
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
              />
            </View>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <View style={{ flex: 1 }}>
              <Button title="Hủy" variant="outline" onPress={onClose} disabled={submitting} />
            </View>
            <View style={{ flex: 1.5 }}>
              <Button
                title={isEditing ? 'Lưu thay đổi' : 'Thêm buổi học'}
                onPress={() => void handleSave()}
                loading={submitting}
              />
            </View>
          </View>
        </>
      )}
    </ModalSheet>
  );
}
