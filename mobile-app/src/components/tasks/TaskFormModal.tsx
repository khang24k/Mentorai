import React, { useEffect, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type { AcademicCourse, TaskItem, TaskPriority, TaskStatus } from '../../types';
import { Button, Field, FilterChip, ModalSheet, colors, styles } from '../../ui';

type Props = {
  visible: boolean;
  task?: TaskItem | null;
  courses: AcademicCourse[];
  defaultStatus?: TaskStatus;
  defaultScheduledDate?: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
};

type PickerTarget = 'dueDate' | 'dueTime' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | null;

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'TODO', label: 'Cần làm' },
  { value: 'IN_PROGRESS', label: 'Đang làm' },
  { value: 'DONE', label: 'Hoàn thành' },
];

const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'LOW', label: 'Thấp' },
  { value: 'MEDIUM', label: 'Trung bình' },
  { value: 'HIGH', label: 'Cao' },
];

const REMINDER_OPTIONS = [
  { value: 0, label: 'Không nhắc' },
  { value: 30, label: 'Trước 30 phút' },
  { value: 120, label: 'Trước 2 giờ' },
  { value: 1440, label: 'Trước 1 ngày' },
] as const;

const defaultFutureDate = () => {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d;
};

export function TaskFormModal({
  visible,
  task,
  courses,
  defaultStatus = 'TODO',
  defaultScheduledDate,
  onClose,
  onSaved,
}: Props) {
  const isEditing = Boolean(task);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [courseId, setCourseId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [studyStart, setStudyStart] = useState<Date | null>(null);
  const [studyEnd, setStudyEnd] = useState<Date | null>(null);
  const [minutes, setMinutes] = useState('60');
  const [reminderOffset, setReminderOffset] = useState<number>(0);
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    setPicker(null);

    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setStatus(task.status);
      setPriority(task.priority || 'MEDIUM');
      setCourseId(task.courseId || null);
      setDueDate(task.dueDate ? new Date(task.dueDate) : null);
      setStudyStart(task.scheduledStart ? new Date(task.scheduledStart) : null);
      setStudyEnd(task.scheduledEnd ? new Date(task.scheduledEnd) : null);
      setMinutes(String(task.estimatedMinutes || 60));
      setReminderOffset(task.reminders?.find((r) => r.isEnabled !== false)?.offsetMinutes || 0);
    } else {
      setTitle('');
      setDescription('');
      setStatus(defaultStatus);
      setPriority('MEDIUM');
      setCourseId(null);
      setDueDate(null);
      setMinutes('60');
      setReminderOffset(0);

      if (defaultScheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultScheduledDate)) {
        const [year, month, day] = defaultScheduledDate.split('-').map(Number);
        const start = new Date(year, month - 1, day, 19, 0, 0, 0);
        if (start < new Date()) start.setTime(Date.now() + 60 * 60 * 1000);
        setStudyStart(start);
        setStudyEnd(new Date(start.getTime() + 60 * 60 * 1000));
      } else {
        setStudyStart(null);
        setStudyEnd(null);
      }
    }
  }, [visible, task, defaultStatus, defaultScheduledDate]);

  const handlePickerChange = (event: DateTimePickerEvent, value?: Date) => {
    const target = picker;
    setPicker(null);
    if (event.type !== 'set' || !value || !target) return;

    const current = target.startsWith('due')
      ? dueDate
      : target.startsWith('start')
        ? studyStart
        : studyEnd;
    const next = new Date(current || defaultFutureDate());

    if (target.endsWith('Date')) {
      next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
    } else {
      next.setHours(value.getHours(), value.getMinutes(), 0, 0);
    }

    if (target.startsWith('due')) setDueDate(next);
    if (target.startsWith('start')) {
      setStudyStart(next);
      if (studyEnd && studyEnd <= next) {
        setStudyEnd(new Date(next.getTime() + 60 * 60 * 1000));
      }
    }
    if (target.startsWith('end')) setStudyEnd(next);
  };

  const handleSave = async () => {
    setError('');
    if (!title.trim()) {
      setError('Vui lòng nhập tên nhiệm vụ.');
      return;
    }
    if (studyEnd && (!studyStart || studyEnd <= studyStart)) {
      setError('Giờ kết thúc tự học phải sau giờ bắt đầu.');
      return;
    }
    if (!isEditing && reminderOffset > 0 && !dueDate) {
      setError('Cần chọn hạn hoàn thành trước khi đặt nhắc trước hạn.');
      return;
    }

    const selectedCourse = courses.find((c) => c.id === courseId);
    const parsedMinutes = Math.max(1, Math.min(14400, Number(minutes) || 60));

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      status,
      priority,
      courseId,
      courseName: selectedCourse?.name || null,
      dueDate: dueDate ? dueDate.toISOString() : null,
      scheduledStart: studyStart ? studyStart.toISOString() : null,
      scheduledEnd: studyEnd ? studyEnd.toISOString() : null,
      estimatedMinutes: parsedMinutes,
      ...(isEditing
        ? {}
        : {
            source: 'MANUAL',
            reminders: reminderOffset
              ? [{ offsetMinutes: reminderOffset, channel: 'IN_APP', isEnabled: true }]
              : [],
          }),
    };

    setSaving(true);
    try {
      if (task) {
        await api.put(`/tasks/${task.id}`, payload);
      } else {
        await api.post('/tasks', payload);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const renderDateControl = (
    label: string,
    value: Date | null,
    prefix: 'due' | 'start' | 'end',
    onClear: () => void
  ) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable
          onPress={() => setPicker(`${prefix}Date`)}
          style={{
            flex: 1.15,
            minHeight: 42,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: colors.lineInput,
            backgroundColor: colors.card,
            paddingHorizontal: 9,
            justifyContent: 'center',
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: value ? colors.ink : colors.placeholder,
              fontVariant: ['tabular-nums'],
            }}
          >
            {value ? value.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : 'Ngày'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setPicker(`${prefix}Time`)}
          style={{
            flex: 1,
            minHeight: 42,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: colors.lineInput,
            backgroundColor: colors.card,
            paddingHorizontal: 9,
            justifyContent: 'center',
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: 12,
              fontWeight: '600',
              color: value ? colors.ink : colors.placeholder,
              fontVariant: ['tabular-nums'],
            }}
          >
            {value
              ? value.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })
              : 'Giờ'}
          </Text>
        </Pressable>
        {value ? (
          <Pressable onPress={onClear} hitSlop={8} accessibilityLabel={`Xóa ${label}`}>
            <Feather name="x-circle" size={17} color={colors.red} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const pickerValue = picker
    ? picker.startsWith('due')
      ? dueDate || defaultFutureDate()
      : picker.startsWith('start')
        ? studyStart || defaultFutureDate()
        : studyEnd || (studyStart ? new Date(studyStart.getTime() + 60 * 60000) : defaultFutureDate())
    : defaultFutureDate();

  return (
    <ModalSheet
      visible={visible}
      title={isEditing ? 'Cập nhật nhiệm vụ' : 'Thêm nhiệm vụ mới'}
      subtitle="Quản lý việc cần làm, hạn chót và khung giờ tự học."
      onClose={onClose}
    >
      <Field
        label="Tên nhiệm vụ *"
        value={title}
        onChangeText={setTitle}
        placeholder="Ví dụ: Ôn tập chương 3"
        autoCapitalize="sentences"
      />
      <Field
        label="Ghi chú"
        value={description}
        onChangeText={setDescription}
        placeholder="Nội dung chi tiết hoặc đầu việc nhỏ..."
        multiline
        autoCapitalize="sentences"
      />

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Môn học</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7 }}
        >
          <FilterChip label="Cá nhân" selected={!courseId} onPress={() => setCourseId(null)} />
          {courses.map((course) => (
            <FilterChip
              key={course.id}
              label={course.subjectCode ? `${course.subjectCode} · ${course.name}` : course.name}
              selected={courseId === course.id}
              onPress={() => setCourseId(course.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Trạng thái</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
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

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Độ ưu tiên</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {PRIORITY_OPTIONS.map((item) => (
            <FilterChip
              key={item.value}
              label={item.label}
              selected={priority === item.value}
              onPress={() => setPriority(item.value)}
            />
          ))}
        </View>
      </View>

      <View style={[styles.row, { alignItems: 'flex-start' }]}>
        {renderDateControl('Hạn hoàn thành', dueDate, 'due', () => setDueDate(null))}
        {renderDateControl('Bắt đầu tự học', studyStart, 'start', () => {
          setStudyStart(null);
          setStudyEnd(null);
        })}
      </View>

      <View style={[styles.row, { alignItems: 'flex-start' }]}>
        {renderDateControl('Kết thúc tự học', studyEnd, 'end', () => setStudyEnd(null))}
        <View style={{ flex: 1 }}>
          <Field
            label="Dự kiến (phút)"
            value={minutes}
            onChangeText={setMinutes}
            keyboardType="number-pad"
            placeholder="60"
          />
        </View>
      </View>

      {picker ? (
        <DateTimePicker
          value={pickerValue}
          mode={picker.endsWith('Date') ? 'date' : 'time'}
          display="default"
          onChange={handlePickerChange}
        />
      ) : null}

      {!isEditing ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.label}>Nhắc hạn (cần có hạn hoàn thành)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {REMINDER_OPTIONS.map((item) => (
              <FilterChip
                key={item.value}
                label={item.label}
                selected={reminderOffset === item.value}
                onPress={() => {
                  if (item.value > 0 && !dueDate) {
                    Alert.alert('Chưa đặt hạn', 'Hãy chọn hạn hoàn thành trước khi đặt nhắc hạn.');
                    return;
                  }
                  setReminderOffset(item.value);
                }}
              />
            ))}
          </View>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
        <View style={{ flex: 1 }}>
          <Button title="Hủy" variant="outline" onPress={onClose} disabled={saving} />
        </View>
        <View style={{ flex: 1.5 }}>
          <Button
            title={isEditing ? 'Lưu thay đổi' : 'Tạo nhiệm vụ'}
            onPress={() => void handleSave()}
            loading={saving}
          />
        </View>
      </View>
    </ModalSheet>
  );
}
