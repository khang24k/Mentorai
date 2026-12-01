import { useCallback, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Href, router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import api, { errorMessage } from '../../src/api/client';
import { ClassScheduleModal } from '../../src/components/academic/ClassScheduleModal';
import type { AcademicCourse, AcademicSchedule, AcademicSemester } from '../../src/types';
import {
  Badge,
  Button,
  Card,
  EmptyBox,
  FilterChip,
  Page,
  SegmentedControl,
  Title,
  colors,
  styles,
} from '../../src/ui';
import {
  addDays,
  dateOnly,
  formatDisplayDate,
  formatIsoDate,
  formatShortDate,
  getIsoDayOfWeek,
  getMonday,
  parseIsoDate,
} from '../../src/utils/dates';
import {
  ClassOccurrence,
  SESSION_TYPE_META,
  WEEKDAY_OPTIONS,
  expandClassOccurrences,
  normalizeSessionType,
  scheduleToInput,
} from '../../src/utils/scheduleHelpers';

type CalendarMode = 'week' | 'month';
const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function CalendarScreen() {
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => dateOnly(new Date()));
  const [selectedDate, setSelectedDate] = useState<string>(() => formatIsoDate(new Date()));

  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [showRecurringList, setShowRecurringList] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{
    course: AcademicCourse;
    slot: AcademicSchedule;
  } | null>(null);

  const range = useMemo(() => {
    if (mode === 'week') {
      const start = getMonday(anchorDate);
      const end = addDays(start, 6);
      return {
        startDate: formatIsoDate(start),
        endDate: formatIsoDate(end),
        days: Array.from({ length: 7 }, (_, i) => addDays(start, i)),
      };
    }

    const monthStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const monthEnd = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0);
    const gridStart = getMonday(monthStart);
    const endDay = monthEnd.getDay();
    const gridEnd = endDay === 0 ? monthEnd : addDays(monthEnd, 7 - endDay);
    const totalDays = Math.round((gridEnd.getTime() - gridStart.getTime()) / (24 * 60 * 60 * 1000)) + 1;

    return {
      startDate: formatIsoDate(gridStart),
      endDate: formatIsoDate(gridEnd),
      days: Array.from({ length: totalDays }, (_, i) => addDays(gridStart, i)),
    };
  }, [mode, anchorDate]);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [coursesRes, semestersRes] = await Promise.allSettled([
        api.get<AcademicCourse[]>('/academic/courses'),
        api.get<AcademicSemester[]>('/academic/semesters'),
      ]);

      const errs: string[] = [];
      if (coursesRes.status === 'fulfilled') {
        setCourses(Array.isArray(coursesRes.value?.data) ? coursesRes.value.data : []);
      } else {
        errs.push(errorMessage(coursesRes.reason));
      }

      if (semestersRes.status === 'fulfilled') {
        setSemesters(Array.isArray(semestersRes.value?.data) ? semestersRes.value.data : []);
      } else {
        errs.push(errorMessage(semestersRes.reason));
      }

      if (errs.length > 0) setError(errs.join(' '));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData(false);
    }, [loadData])
  );

  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => a.termOrder - b.termOrder),
    [semesters]
  );

  const semesterMap = useMemo(() => {
    const map = new Map<string, AcademicSemester>();
    for (const sem of semesters) map.set(sem.id, sem);
    return map;
  }, [semesters]);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.status !== 'WITHDRAWN'),
    [courses]
  );

  const filteredCourses = useMemo(() => {
    if (!selectedSemesterId) return activeCourses;
    return activeCourses.filter((c) => (c.semesterId || c.semester?.id) === selectedSemesterId);
  }, [activeCourses, selectedSemesterId]);

  const allSlots = useMemo(() => {
    const list: Array<{ course: AcademicCourse; slot: AcademicSchedule }> = [];
    for (const course of filteredCourses) {
      for (const slot of course.schedules || []) list.push({ course, slot });
    }
    list.sort((a, b) => {
      if (a.slot.dayOfWeek !== b.slot.dayOfWeek) return a.slot.dayOfWeek - b.slot.dayOfWeek;
      const cmp = a.slot.startTime.localeCompare(b.slot.startTime);
      return cmp !== 0 ? cmp : a.course.name.localeCompare(b.course.name, 'vi');
    });
    return list;
  }, [filteredCourses]);

  const occurrencesByDate = useMemo(() => {
    const expanded = expandClassOccurrences(
      filteredCourses,
      semesterMap,
      range.startDate,
      range.endDate
    );
    const map = new Map<string, ClassOccurrence[]>();
    for (const item of expanded) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return map;
  }, [filteredCourses, semesterMap, range.startDate, range.endDate]);

  const movePeriod = (direction: number) => {
    setAnchorDate((d) => {
      if (mode === 'week') return addDays(d, direction * 7);
      return new Date(d.getFullYear(), d.getMonth() + direction, 1);
    });
  };

  const goToday = () => {
    const today = dateOnly(new Date());
    setAnchorDate(today);
    setSelectedDate(formatIsoDate(today));
  };

  const openAddModal = () => {
    setEditingTarget(null);
    setModalVisible(true);
  };

  const openEditModal = (course: AcademicCourse, slot: AcademicSchedule) => {
    setEditingTarget({ course, slot });
    setModalVisible(true);
  };

  const confirmDeleteSlot = (course: AcademicCourse, slot: AcademicSchedule) => {
    const dayLabel = WEEKDAY_OPTIONS.find((d) => d.value === slot.dayOfWeek)?.label || '';
    Alert.alert(
      'Xóa buổi học?',
      `${course.name} · ${dayLabel} (${slot.startTime.slice(0, 5)}–${slot.endTime.slice(0, 5)})`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              const remaining = (course.schedules || [])
                .filter((s) => s.id !== slot.id)
                .map(scheduleToInput);
              await api.put(`/academic/courses/${course.id}`, { schedules: remaining });
              await loadData(true);
            } catch (err) {
              Alert.alert('Không xóa được buổi học', errorMessage(err));
            }
          },
        },
      ]
    );
  };

  const todayStr = formatIsoDate(new Date());
  const selectedOccurrences = occurrencesByDate.get(selectedDate) || [];
  const selectedWeekdayLabel =
    WEEKDAY_OPTIONS.find((opt) => opt.value === getIsoDayOfWeek(selectedDate))?.label || 'Thứ 2';

  const renderOccurrenceCard = (item: ClassOccurrence) => {
    const sessionMeta = SESSION_TYPE_META[item.sessionType];
    const startText = item.slot.startTime.slice(0, 5);
    const endText = item.slot.endTime.slice(0, 5);
    const periodText =
      item.slot.startPeriod != null && item.slot.endPeriod != null
        ? `Tiết ${item.slot.startPeriod}–${item.slot.endPeriod}`
        : null;

    return (
      <View
        key={item.occurrenceKey}
        style={{
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.skyBorder,
          backgroundColor: colors.skySoft,
          padding: 13,
          gap: 6,
        }}
      >
        <View style={styles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
            <Feather name="clock" size={12} color={colors.primary} />
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: colors.primaryDeep,
                fontVariant: ['tabular-nums'],
              }}
            >
              {startText}–{endText}
            </Text>
            <Badge label={sessionMeta.shortLabel} tone={sessionMeta.tone} />
            {periodText ? <Badge label={periodText} tone="slate" mono /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable
              onPress={() => openEditModal(item.course, item.slot)}
              hitSlop={6}
              accessibilityLabel="Sửa buổi học"
              style={{ padding: 4 }}
            >
              <Feather name="edit-2" size={14} color={colors.primary} />
            </Pressable>
            <Pressable
              onPress={() => confirmDeleteSlot(item.course, item.slot)}
              hitSlop={6}
              accessibilityLabel="Xóa buổi học"
              style={{ padding: 4 }}
            >
              <Feather name="trash-2" size={14} color={colors.red} />
            </Pressable>
          </View>
        </View>

        <Pressable onPress={() => router.push(`/subject/${item.course.id}` as Href)}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>
            {item.course.name}
          </Text>
        </Pressable>

        {item.room || item.instructor ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {item.room ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name="map-pin" size={12} color={colors.inkSub} />
                <Text style={{ fontSize: 12, color: colors.inkSub }}>{item.room}</Text>
              </View>
            ) : null}
            {item.instructor ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name="user" size={12} color={colors.inkSub} />
                <Text style={{ fontSize: 12, color: colors.inkSub }}>{item.instructor}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadData(true)}>
      <View style={styles.row}>
        <Title style={{ flex: 1 }} subtitle="Thời khóa biểu cố định các môn học.">
          Lịch trên trường
        </Title>
        <Button title="Thêm buổi" icon="plus" size="sm" onPress={openAddModal} />
      </View>

      {sortedSemesters.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 7 }}
        >
          <FilterChip
            label="Tất cả học kỳ"
            selected={!selectedSemesterId}
            onPress={() => setSelectedSemesterId('')}
          />
          {sortedSemesters.map((sem) => (
            <FilterChip
              key={sem.id}
              label={`Kỳ ${sem.termOrder} · ${sem.name}`}
              selected={selectedSemesterId === sem.id}
              onPress={() => setSelectedSemesterId(sem.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      <Card style={{ gap: 12, padding: 13 }}>
        <SegmentedControl
          items={[
            { id: 'week', label: 'Tuần' },
            { id: 'month', label: 'Tháng' },
          ]}
          value={mode}
          onChange={setMode}
        />

        <View style={styles.row}>
          <Pressable
            onPress={() => movePeriod(-1)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.lineInput,
              backgroundColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="chevron-left" size={18} color={colors.inkSub} />
          </Pressable>
          <Text
            style={{
              flex: 1,
              textAlign: 'center',
              fontSize: 13,
              fontWeight: '700',
              color: colors.ink,
              fontVariant: ['tabular-nums'],
            }}
          >
            {mode === 'week'
              ? `${formatShortDate(range.startDate)} – ${formatDisplayDate(range.endDate)}`
              : `Tháng ${anchorDate.getMonth() + 1}, ${anchorDate.getFullYear()}`}
          </Text>
          <Pressable
            onPress={goToday}
            style={{
              paddingHorizontal: 11,
              height: 36,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.lineInput,
              backgroundColor: colors.card,
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.inkSub }}>Hôm nay</Text>
          </Pressable>
          <Pressable
            onPress={() => movePeriod(1)}
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.lineInput,
              backgroundColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="chevron-right" size={18} color={colors.inkSub} />
          </Pressable>
        </View>
      </Card>

      {error ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Tải lại" size="sm" variant="secondary" onPress={() => void loadData(false)} />
        </Card>
      ) : loading ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.small}>Đang tải thời khóa biểu...</Text>
        </Card>
      ) : (
        <>
          {mode === 'week' ? (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {range.days.map((dayObj, idx) => {
                const iso = formatIsoDate(dayObj);
                const isToday = iso === todayStr;
                const isSelected = iso === selectedDate;
                const count = (occurrencesByDate.get(iso) || []).length;

                return (
                  <Pressable
                    key={iso}
                    onPress={() => setSelectedDate(iso)}
                    style={{
                      flex: 1,
                      minHeight: 66,
                      borderRadius: 13,
                      borderWidth: 1,
                      borderColor: isSelected
                        ? '#0284C7'
                        : isToday
                          ? colors.skyBorder
                          : colors.line,
                      backgroundColor: isSelected ? colors.skySoft : colors.card,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      paddingVertical: 6,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '600',
                        color: isSelected || isToday ? colors.primary : colors.muted,
                      }}
                    >
                      {WEEKDAY_SHORT[idx]}
                    </Text>
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: '700',
                        color: isSelected || isToday ? colors.primaryDeep : colors.ink,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {dayObj.getDate()}
                    </Text>
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: count > 0 ? '#0284C7' : 'transparent',
                      }}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Card style={{ padding: 12, gap: 6 }}>
              <View
                style={{
                  flexDirection: 'row',
                  paddingBottom: 6,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.lineSubtle,
                }}
              >
                {WEEKDAY_SHORT.map((label) => (
                  <Text
                    key={label}
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      fontSize: 11,
                      fontWeight: '700',
                      color: colors.muted,
                    }}
                  >
                    {label}
                  </Text>
                ))}
              </View>
              {Array.from({ length: Math.ceil(range.days.length / 7) }, (_, weekIdx) => (
                <View key={weekIdx} style={{ flexDirection: 'row' }}>
                  {range.days.slice(weekIdx * 7, weekIdx * 7 + 7).map((dayObj) => {
                    const iso = formatIsoDate(dayObj);
                    const inMonth = dayObj.getMonth() === anchorDate.getMonth();
                    const isToday = iso === todayStr;
                    const isSelected = iso === selectedDate;
                    const count = (occurrencesByDate.get(iso) || []).length;

                    return (
                      <Pressable
                        key={iso}
                        onPress={() => setSelectedDate(iso)}
                        style={{
                          flex: 1,
                          height: 45,
                          borderRadius: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 3,
                          backgroundColor: isSelected ? colors.skySoft : 'transparent',
                          borderWidth: isSelected ? 1 : 0,
                          borderColor: '#38BDF8',
                        }}
                      >
                        <View
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 13,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: isToday ? colors.primary : 'transparent',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: isToday || isSelected ? '700' : '500',
                              color: isToday
                                ? '#FFFFFF'
                                : inMonth
                                  ? colors.ink
                                  : colors.placeholder,
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {dayObj.getDate()}
                          </Text>
                        </View>
                        <View
                          style={{
                            width: 5,
                            height: 5,
                            borderRadius: 3,
                            backgroundColor: count > 0 ? '#0284C7' : 'transparent',
                          }}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </Card>
          )}

          <Card style={{ gap: 10 }}>
            <View style={styles.row}>
              <Text style={[styles.heading, { fontVariant: ['tabular-nums'] }]}>
                {selectedWeekdayLabel}, {formatDisplayDate(parseIsoDate(selectedDate))}
              </Text>
              <Text style={styles.small}>{selectedOccurrences.length} buổi học</Text>
            </View>
            {selectedOccurrences.length === 0 ? (
              <EmptyBox
                icon="calendar"
                title="Không có lịch học"
                description="Ngày này chưa có buổi học nào trên trường."
                actionTitle="Thêm buổi học"
                onAction={openAddModal}
              />
            ) : (
              <View style={{ gap: 9 }}>{selectedOccurrences.map(renderOccurrenceCard)}</View>
            )}
          </Card>

          <Card style={{ gap: 10 }}>
            <Pressable
              onPress={() => setShowRecurringList((v) => !v)}
              style={styles.row}
            >
              <Text style={styles.heading}>
                Tất cả buổi học định kỳ ({allSlots.length})
              </Text>
              <Feather
                name={showRecurringList ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={colors.muted}
              />
            </Pressable>
            {showRecurringList ? (
              allSlots.length === 0 ? (
                <Text style={styles.small}>Chưa có buổi học cố định nào được thiết lập.</Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {allSlots.map(({ course, slot }) => {
                    const dayLabel =
                      WEEKDAY_OPTIONS.find((d) => d.value === slot.dayOfWeek)?.label || '';
                    const sessionMeta =
                      SESSION_TYPE_META[normalizeSessionType(slot.sessionType)];
                    return (
                      <View
                        key={slot.id}
                        style={{
                          paddingTop: 10,
                          borderTopWidth: 1,
                          borderTopColor: colors.lineSubtle,
                          gap: 4,
                        }}
                      >
                        <View style={styles.row}>
                          <View style={{ flex: 1, gap: 3 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Badge label={dayLabel} tone="sky" />
                              <Badge label={sessionMeta.shortLabel} tone={sessionMeta.tone} />
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '700',
                                  color: colors.ink,
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)}
                              </Text>
                            </View>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>
                              {course.name}
                            </Text>
                            {slot.room ? (
                              <Text style={styles.small}>Phòng {slot.room}</Text>
                            ) : null}
                          </View>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable onPress={() => openEditModal(course, slot)} hitSlop={8}>
                              <Feather name="edit-2" size={16} color={colors.primary} />
                            </Pressable>
                            <Pressable onPress={() => confirmDeleteSlot(course, slot)} hitSlop={8}>
                              <Feather name="trash-2" size={16} color={colors.red} />
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )
            ) : null}
          </Card>
        </>
      )}

      <ClassScheduleModal
        visible={modalVisible}
        courses={courses}
        editingTarget={editingTarget}
        defaultDayOfWeek={getIsoDayOfWeek(selectedDate)}
        onClose={() => setModalVisible(false)}
        onSaved={() => loadData(true)}
      />
    </Page>
  );
}
