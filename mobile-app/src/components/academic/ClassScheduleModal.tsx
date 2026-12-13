import React, { useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api, { errorMessage } from '../../api/client';
import type {
  AcademicCourse,
  AcademicSchedule,
  CourseScheduleInput,
  ScheduleConflictWarning,
  ScheduleSessionType,
} from '../../types';
import {
  Badge,
  Button,
  EmptyBox,
  Field,
  ModalSheet,
  SegmentedControl,
  colors,
  styles,
} from '../../ui';
import {
  formatDisplayDate,
  formatIsoDate,
  normalizeSearchText,
  parseIsoDate,
} from '../../utils/dates';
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

type PickerSheetType = 'course' | 'startPeriod' | 'endPeriod' | 'weekInterval' | null;
type NativePickerType = 'startTime' | 'endTime' | 'startDate' | 'endDate' | null;

const WEEK_INTERVAL_OPTIONS = [
  { value: '1', label: 'Hàng tuần (1 tuần/lần)' },
  { value: '2', label: 'Cách tuần (2 tuần/lần)' },
  { value: '3', label: '3 tuần/lần' },
  { value: '4', label: '4 tuần/lần' },
];

function formatHHmm(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function timeStringToDate(hhmm: string): Date {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Math.min(23, Math.max(0, Number(hRaw) || 7));
  const m = Math.min(59, Math.max(0, Number(mRaw) || 0));
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function SelectBox({
  label,
  valueText,
  placeholder,
  disabled = false,
  icon = 'chevron-down',
  onClear,
  onPress,
}: {
  label: string;
  valueText?: string;
  placeholder: string;
  disabled?: boolean;
  icon?: React.ComponentProps<typeof Feather>['name'];
  onClear?: () => void;
  onPress: () => void;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => {
          if (!disabled) onPress();
        }}
        style={{
          minHeight: 42,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          borderRadius: 11,
          borderWidth: 1,
          borderColor: colors.lineInput,
          backgroundColor: disabled ? colors.lineSubtle : colors.surface,
          paddingHorizontal: 12,
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 13.5,
            fontWeight: valueText ? '600' : '400',
            color: valueText ? (disabled ? colors.muted : colors.ink) : colors.placeholder,
            fontVariant: ['tabular-nums'],
          }}
        >
          {valueText || placeholder}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onClear && valueText && !disabled ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onClear();
              }}
              hitSlop={8}
            >
              <Feather name="x" size={14} color={colors.muted} />
            </Pressable>
          ) : null}
          <Feather name={icon} size={15} color={colors.muted} />
        </View>
      </Pressable>
    </View>
  );
}

export function ClassScheduleModal({
  visible,
  courses,
  editingTarget = null,
  defaultCourseId = '',
  defaultDayOfWeek = 1,
  onClose,
  onSaved,
}: Props) {
  const insets = useSafeAreaInsets();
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

  const [pickerSheet, setPickerSheet] = useState<PickerSheetType>(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [nativePicker, setNativePicker] = useState<NativePickerType>(null);

  useEffect(() => {
    if (!visible) return;
    setError('');
    setPickerSheet(null);
    setCourseSearch('');
    setNativePicker(null);

    if (editingTarget) {
      setCourseId(editingTarget.course.id);
      setSessionType(normalizeSessionType(editingTarget.slot.sessionType));
      setDayOfWeek(editingTarget.slot.dayOfWeek);
      setStartPeriod(
        editingTarget.slot.startPeriod != null ? String(editingTarget.slot.startPeriod) : ''
      );
      setEndPeriod(
        editingTarget.slot.endPeriod != null ? String(editingTarget.slot.endPeriod) : ''
      );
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

  const selectedCourse = useMemo(
    () => selectableCourses.find((c) => c.id === courseId) || null,
    [selectableCourses, courseId]
  );

  const selectedDayLabel =
    WEEKDAY_OPTIONS.find((opt) => opt.value === dayOfWeek)?.label || 'Thứ 2';

  const filteredCourseOptions = useMemo(() => {
    const q = normalizeSearchText(courseSearch);
    if (!q) return selectableCourses;
    return selectableCourses.filter((c) =>
      normalizeSearchText(`${c.name} ${c.subjectCode || ''} Kỳ ${c.semester?.termOrder ?? ''}`).includes(
        q
      )
    );
  }, [selectableCourses, courseSearch]);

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

  const handleNativePickerChange = (event: DateTimePickerEvent, value?: Date) => {
    const target = nativePicker;
    setNativePicker(null);
    if (event.type !== 'set' || !value || !target) return;

    if (target === 'startTime') {
      setStartTime(formatHHmm(value));
    } else if (target === 'endTime') {
      setEndTime(formatHHmm(value));
    } else if (target === 'startDate') {
      setStartDate(formatIsoDate(value));
    } else if (target === 'endDate') {
      setEndDate(formatIsoDate(value));
    }
  };

  const handleSave = async () => {
    setError('');
    if (!selectedCourse) {
      setError('Vui lòng chọn môn học.');
      return;
    }

    const parsedStartPeriod = startPeriod ? Number(startPeriod) : null;
    const parsedEndPeriod = endPeriod ? Number(endPeriod) : null;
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
    if (!cleanStart || !cleanEnd) {
      setError('Vui lòng chọn đầy đủ giờ bắt đầu và giờ kết thúc.');
      return;
    }
    if (cleanStart >= cleanEnd) {
      setError('Giờ bắt đầu phải nhỏ hơn giờ kết thúc.');
      return;
    }
    if (startDate && endDate && startDate > endDate) {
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
      startDate: startDate || null,
      endDate: endDate || null,
      weekInterval: Math.min(4, Math.max(1, Number(weekInterval || 1))),
      excludedDates: editingTarget?.slot.excludedDates || [],
    };

    const existing = (selectedCourse.schedules || []).map(scheduleToInput);
    const nextSchedules = editingTarget
      ? (selectedCourse.schedules || []).map((slot) =>
          slot.id === editingTarget.slot.id ? newSlot : scheduleToInput(slot)
        )
      : [...existing, newSlot];

    setSubmitting(true);
    try {
      const response = await api.put<{ scheduleWarnings?: ScheduleConflictWarning[] }>(
        `/academic/courses/${selectedCourse.id}`,
        { schedules: nextSchedules }
      );
      const warnings = response.data?.scheduleWarnings || [];
      await onSaved();
      onClose();
      if (warnings.length > 0) {
        Alert.alert('Lưu ý trùng lịch', warnings.map((w) => w.message).join('\n'));
      }
    } catch (err) {
      setError(errorMessage(err, 'Không lưu được lịch học trên trường.'));
    } finally {
      setSubmitting(false);
    }
  };

  const courseLabel = selectedCourse
    ? `[Kỳ ${selectedCourse.semester?.termOrder ?? '?'}] ${selectedCourse.name}${
        selectedCourse.subjectCode ? ` (${selectedCourse.subjectCode})` : ''
      }`
    : '';

  const startPeriodSlot = IUH_PERIOD_SLOTS.find((p) => String(p.period) === startPeriod);
  const endPeriodSlot = IUH_PERIOD_SLOTS.find((p) => String(p.period) === endPeriod);
  const weekIntervalLabel =
    WEEK_INTERVAL_OPTIONS.find((w) => w.value === weekInterval)?.label ||
    'Hàng tuần (1 tuần/lần)';

  const modalFooter =
    selectableCourses.length > 0 ? (
      <View style={{ flexDirection: 'row', gap: 10 }}>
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
    ) : undefined;

  return (
    <ModalSheet
      visible={visible}
      title={isEditing ? 'Chỉnh sửa buổi học trên trường' : 'Thêm buổi học trên trường'}
      subtitle={`${isEditing ? 'Đang chỉnh sửa buổi học vào' : 'Đang xếp lịch cho'} ${selectedDayLabel}`}
      onClose={onClose}
      footer={modalFooter}
    >
      {selectableCourses.length === 0 ? (
        <EmptyBox
          icon="calendar"
          title="Chưa có môn học nào trong học kỳ"
          description="Hãy tạo học kỳ và thêm môn học ở tab Học tập trước khi xếp thời khóa biểu."
        />
      ) : (
        <View style={{ gap: 14 }}>
          {error ? (
            <View
              style={{
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.redBorder,
                backgroundColor: colors.redSoft,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            >
              <Text style={{ fontSize: 12.5, color: colors.red }}>{error}</Text>
            </View>
          ) : null}

          <SelectBox
            label="Môn học *"
            valueText={courseLabel}
            placeholder="Chọn môn học..."
            disabled={isEditing}
            onPress={() => {
              setCourseSearch('');
              setPickerSheet('course');
            }}
          />

          <View style={{ gap: 7 }}>
            <View style={styles.row}>
              <Text style={styles.label}>Thứ trong tuần *</Text>
              <Badge label={`Đang chọn: ${selectedDayLabel}`} tone="sky" />
            </View>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {WEEKDAY_OPTIONS.map((opt) => {
                const active = dayOfWeek === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setDayOfWeek(opt.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: 11,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.lineInput,
                      backgroundColor: active ? colors.primary : colors.card,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: active ? '#FFFFFF' : colors.inkBody,
                      }}
                    >
                      {opt.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Loại buổi học</Text>
            <SegmentedControl
              items={[
                { id: 'THEORY', label: 'Lý thuyết' },
                { id: 'PRACTICE', label: 'Thực hành' },
                { id: 'OTHER', label: 'Khác' },
              ]}
              value={sessionType}
              onChange={setSessionType}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <SelectBox
                label="Tiết bắt đầu (tùy chọn)"
                valueText={
                  startPeriodSlot
                    ? `Tiết ${startPeriodSlot.period} (${startPeriodSlot.startTime})`
                    : undefined
                }
                placeholder="Chọn tiết..."
                onPress={() => setPickerSheet('startPeriod')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectBox
                label="Tiết kết thúc (tùy chọn)"
                valueText={
                  endPeriodSlot
                    ? `Tiết ${endPeriodSlot.period} (${endPeriodSlot.endTime})`
                    : undefined
                }
                placeholder="Chọn tiết..."
                onPress={() => setPickerSheet('endPeriod')}
              />
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <SelectBox
                label="Giờ bắt đầu *"
                valueText={startTime}
                placeholder="07:00"
                icon="clock"
                onPress={() => setNativePicker('startTime')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectBox
                label="Giờ kết thúc *"
                valueText={endTime}
                placeholder="09:30"
                icon="clock"
                onPress={() => setNativePicker('endTime')}
              />
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Phòng học"
                value={room}
                onChangeText={setRoom}
                placeholder="VD: A4.02"
                autoCapitalize="characters"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Giảng viên (tùy chọn)"
                value={instructor}
                onChangeText={setInstructor}
                placeholder="Tên giảng viên"
                autoCapitalize="words"
              />
            </View>
          </View>

          <SelectBox
            label="Chu kỳ lặp (tuần/lần)"
            valueText={weekIntervalLabel}
            placeholder="Hàng tuần (1 tuần/lần)"
            onPress={() => setPickerSheet('weekInterval')}
          />

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <SelectBox
                  label="Từ ngày (tùy chọn)"
                  valueText={startDate ? formatDisplayDate(startDate) : undefined}
                  placeholder="Chọn ngày"
                  icon="calendar"
                  onClear={() => setStartDate('')}
                  onPress={() => setNativePicker('startDate')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <SelectBox
                  label="Đến ngày (tùy chọn)"
                  valueText={endDate ? formatDisplayDate(endDate) : undefined}
                  placeholder="Chọn ngày"
                  icon="calendar"
                  onClear={() => setEndDate('')}
                  onPress={() => setNativePicker('endDate')}
                />
              </View>
            </View>
            <Text style={styles.small}>
              Nếu để trống Từ ngày / Đến ngày, hệ thống tự dùng mốc thời gian của học kỳ tương ứng.
            </Text>
          </View>
        </View>
      )}

      {nativePicker ? (
        <DateTimePicker
          value={
            nativePicker === 'startTime'
              ? timeStringToDate(startTime)
              : nativePicker === 'endTime'
                ? timeStringToDate(endTime)
                : nativePicker === 'startDate'
                  ? startDate
                    ? parseIsoDate(startDate)
                    : new Date()
                  : endDate
                    ? parseIsoDate(endDate)
                    : startDate
                      ? parseIsoDate(startDate)
                      : new Date()
          }
          mode={nativePicker === 'startTime' || nativePicker === 'endTime' ? 'time' : 'date'}
          is24Hour
          display="default"
          onChange={handleNativePickerChange}
        />
      ) : null}

      <Modal
        visible={Boolean(pickerSheet)}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerSheet(null)}
      >
        <Pressable
          onPress={() => setPickerSheet(null)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            justifyContent: 'flex-end',
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              maxHeight: '72%',
              backgroundColor: colors.card,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
                paddingHorizontal: 18,
                paddingVertical: 14,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>
                {pickerSheet === 'course'
                  ? 'Chọn môn học'
                  : pickerSheet === 'startPeriod'
                    ? 'Chọn tiết bắt đầu'
                    : pickerSheet === 'endPeriod'
                      ? 'Chọn tiết kết thúc'
                      : 'Chọn chu kỳ lặp'}
              </Text>
              <Pressable onPress={() => setPickerSheet(null)} hitSlop={8}>
                <Feather name="x" size={18} color={colors.muted} />
              </Pressable>
            </View>

            {pickerSheet === 'course' && selectableCourses.length > 6 ? (
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingTop: 12,
                  paddingBottom: 4,
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    borderRadius: 11,
                    borderWidth: 1,
                    borderColor: colors.lineInput,
                    backgroundColor: colors.surface,
                    paddingHorizontal: 11,
                    minHeight: 40,
                  }}
                >
                  <Feather name="search" size={15} color={colors.placeholder} />
                  <TextInput
                    value={courseSearch}
                    onChangeText={setCourseSearch}
                    placeholder="Tìm theo tên hoặc mã môn..."
                    placeholderTextColor={colors.placeholder}
                    style={{ flex: 1, fontSize: 13, color: colors.ink }}
                  />
                </View>
              </View>
            ) : null}

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                padding: 14,
                paddingBottom: Math.max(20, insets.bottom + 12),
                gap: 6,
              }}
            >
              {pickerSheet === 'course' ? (
                filteredCourseOptions.length === 0 ? (
                  <Text style={[styles.small, { textAlign: 'center', paddingVertical: 16 }]}>
                    Không tìm thấy môn học phù hợp.
                  </Text>
                ) : (
                  filteredCourseOptions.map((c) => {
                    const active = c.id === courseId;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => {
                          setCourseId(c.id);
                          setPickerSheet(null);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: active ? colors.skyBorder : colors.line,
                          backgroundColor: active ? colors.skySoft : colors.surface,
                          paddingHorizontal: 13,
                          paddingVertical: 11,
                        }}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={{
                              fontSize: 13.5,
                              fontWeight: active ? '700' : '600',
                              color: colors.ink,
                            }}
                          >
                            {c.name}
                          </Text>
                          <Text style={styles.small}>
                            Kỳ {c.semester?.termOrder ?? '?'}
                            {c.subjectCode ? ` · ${c.subjectCode}` : ''}
                          </Text>
                        </View>
                        {active ? <Feather name="check" size={16} color={colors.primary} /> : null}
                      </Pressable>
                    );
                  })
                )
              ) : pickerSheet === 'startPeriod' || pickerSheet === 'endPeriod' ? (
                <>
                  <Pressable
                    onPress={() => {
                      if (pickerSheet === 'startPeriod') {
                        applyPeriodRange('', endPeriod);
                      } else {
                        applyPeriodRange(startPeriod, '');
                      }
                      setPickerSheet(null);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor:
                        (pickerSheet === 'startPeriod' ? !startPeriod : !endPeriod)
                          ? colors.skyBorder
                          : colors.line,
                      backgroundColor:
                        (pickerSheet === 'startPeriod' ? !startPeriod : !endPeriod)
                          ? colors.skySoft
                          : colors.surface,
                      paddingHorizontal: 13,
                      paddingVertical: 11,
                    }}
                  >
                    <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.inkSub }}>
                      Không chọn tiết
                    </Text>
                    {(pickerSheet === 'startPeriod' ? !startPeriod : !endPeriod) ? (
                      <Feather name="check" size={16} color={colors.primary} />
                    ) : null}
                  </Pressable>
                  {IUH_PERIOD_SLOTS.map((p) => {
                    const pStr = String(p.period);
                    const active =
                      pickerSheet === 'startPeriod' ? startPeriod === pStr : endPeriod === pStr;
                    const timeLabel = pickerSheet === 'startPeriod' ? p.startTime : p.endTime;
                    return (
                      <Pressable
                        key={p.period}
                        onPress={() => {
                          if (pickerSheet === 'startPeriod') {
                            applyPeriodRange(pStr, endPeriod);
                          } else {
                            applyPeriodRange(startPeriod, pStr);
                          }
                          setPickerSheet(null);
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: active ? colors.skyBorder : colors.line,
                          backgroundColor: active ? colors.skySoft : colors.surface,
                          paddingHorizontal: 13,
                          paddingVertical: 11,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 13.5,
                            fontWeight: active ? '700' : '600',
                            color: colors.ink,
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          Tiết {p.period} ({timeLabel})
                        </Text>
                        {active ? <Feather name="check" size={16} color={colors.primary} /> : null}
                      </Pressable>
                    );
                  })}
                </>
              ) : (
                WEEK_INTERVAL_OPTIONS.map((opt) => {
                  const active = weekInterval === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        setWeekInterval(opt.value);
                        setPickerSheet(null);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: active ? colors.skyBorder : colors.line,
                        backgroundColor: active ? colors.skySoft : colors.surface,
                        paddingHorizontal: 13,
                        paddingVertical: 11,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13.5,
                          fontWeight: active ? '700' : '600',
                          color: colors.ink,
                        }}
                      >
                        {opt.label}
                      </Text>
                      {active ? <Feather name="check" size={16} color={colors.primary} /> : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </ModalSheet>
  );
}
