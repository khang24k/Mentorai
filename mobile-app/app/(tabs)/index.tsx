import { useCallback, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Href, Link, router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import api, { errorMessage } from '../../src/api/client';
import { StudyOverviewCharts } from '../../src/components/academic/StudyOverviewCharts';
import { TaskFormModal } from '../../src/components/tasks/TaskFormModal';
import { TaskRemindersModal } from '../../src/components/tasks/TaskRemindersModal';
import { useSession } from '../../src/session/SessionContext';
import type {
  AcademicCourse,
  AcademicSemester,
  CalendarEventsData,
  CurriculumProgressData,
  TaskItem,
} from '../../src/types';
import {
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
  formatTimeHHmm,
  formatVietnameseFullDate,
  getIsoDayOfWeek,
  getMonday,
  parseIsoDate,
} from '../../src/utils/dates';
import { WEEKDAY_OPTIONS } from '../../src/utils/scheduleHelpers';

type CalendarMode = 'week' | 'month';

type DisplayCalendarItem =
  | {
      kind: 'CLASS';
      id: string;
      date: string;
      title: string;
      courseId: string | null;
      room: string | null;
      startTime: string;
      endTime: string | null;
      sortTime: string;
    }
  | {
      kind: 'TASK';
      id: string;
      taskId: string | null;
      date: string;
      title: string;
      status: string | null;
      courseName: string | null;
      hasScheduled: boolean;
      deadlineTime: string | null;
      sortTime: string;
    };

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function TodayScreen() {
  const { user } = useSession();
  const [mode, setMode] = useState<CalendarMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => dateOnly(new Date()));
  const [selectedDate, setSelectedDate] = useState<string>(() => formatIsoDate(new Date()));

  const [calendarData, setCalendarData] = useState<CalendarEventsData | null>(null);
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [curriculumProgress, setCurriculumProgress] = useState<CurriculumProgressData | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [showClasses, setShowClasses] = useState(true);
  const [showTasks, setShowTasks] = useState(true);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [reminderTaskId, setReminderTaskId] = useState<string | null>(null);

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

  const loadTodayData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const [eventsRes, coursesRes, tasksRes, semestersRes, progressRes] = await Promise.allSettled([
          api.get<CalendarEventsData>('/calendar/events', {
            params: { startDate: range.startDate, endDate: range.endDate },
          }),
          api.get<AcademicCourse[]>('/academic/courses'),
          api.get<TaskItem[]>('/tasks'),
          api.get<AcademicSemester[]>('/academic/semesters'),
          api.get<CurriculumProgressData>('/academic/curriculum/progress'),
        ]);

        if (eventsRes.status === 'fulfilled') {
          setCalendarData(eventsRes.value?.data ?? null);
        } else {
          setError(errorMessage(eventsRes.reason));
        }

        if (coursesRes.status === 'fulfilled') {
          setCourses(Array.isArray(coursesRes.value?.data) ? coursesRes.value.data : []);
        }

        if (tasksRes.status === 'fulfilled') {
          setTasks(Array.isArray(tasksRes.value?.data) ? tasksRes.value.data : []);
        }

        if (semestersRes.status === 'fulfilled') {
          setSemesters(Array.isArray(semestersRes.value?.data) ? semestersRes.value.data : []);
        }

        if (progressRes.status === 'fulfilled') {
          setCurriculumProgress(progressRes.value?.data ?? null);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range.startDate, range.endDate]
  );

  useFocusEffect(
    useCallback(() => {
      void loadTodayData(false);
    }, [loadTodayData])
  );

  const { allItemsByDate, classCount, taskCount } = useMemo(() => {
    const classItemsByDate = new Map<string, Extract<DisplayCalendarItem, { kind: 'CLASS' }>[]>();
    const taskMapByDate = new Map<string, Map<string, Extract<DisplayCalendarItem, { kind: 'TASK' }>>>();
    let classesTotal = 0;
    let tasksTotal = 0;

    for (const ev of calendarData?.events || []) {
      const evDate = ev.date || formatIsoDate(new Date(ev.startDateTime));

      if (ev.type === 'CLASS_SCHEDULE') {
        const list = classItemsByDate.get(evDate) || [];
        list.push({
          kind: 'CLASS',
          id: ev.id,
          date: evDate,
          title: ev.title,
          courseId: ev.courseId ?? null,
          room: ev.room ?? null,
          startTime: formatTimeHHmm(ev.startDateTime),
          endTime: ev.endDateTime ? formatTimeHHmm(ev.endDateTime) : null,
          sortTime: ev.startDateTime,
        });
        classItemsByDate.set(evDate, list);
        classesTotal += 1;
        continue;
      }

      const taskKey = ev.taskId || ev.id;
      let dateTasks = taskMapByDate.get(evDate);
      if (!dateTasks) {
        dateTasks = new Map();
        taskMapByDate.set(evDate, dateTasks);
      }

      const existing = dateTasks.get(taskKey);
      const isDeadline = ev.type === 'TASK_DEADLINE';
      const timeStr = formatTimeHHmm(ev.startDateTime);

      if (existing) {
        if (isDeadline) {
          existing.deadlineTime = timeStr;
          existing.sortTime = ev.startDateTime;
        } else {
          existing.hasScheduled = true;
        }
        if (!existing.courseName && ev.courseName) existing.courseName = ev.courseName;
        if (!existing.status && ev.status) existing.status = ev.status;
      } else {
        tasksTotal += 1;
        dateTasks.set(taskKey, {
          kind: 'TASK',
          id: `task-${evDate}-${taskKey}`,
          taskId: ev.taskId ?? null,
          date: evDate,
          title: ev.title,
          status: ev.status ?? null,
          courseName: ev.courseName ?? null,
          hasScheduled: !isDeadline,
          deadlineTime: isDeadline ? timeStr : null,
          sortTime: ev.startDateTime,
        });
      }
    }

    const merged = new Map<string, DisplayCalendarItem[]>();
    const allDates = new Set<string>([...classItemsByDate.keys(), ...taskMapByDate.keys()]);

    for (const date of allDates) {
      const classes = (classItemsByDate.get(date) || [])
        .slice()
        .sort((a, b) => a.sortTime.localeCompare(b.sortTime));
      const tasks = Array.from(taskMapByDate.get(date)?.values() || []).sort((a, b) => {
        if (a.hasScheduled !== b.hasScheduled) return a.hasScheduled ? -1 : 1;
        const timeCmp = a.sortTime.localeCompare(b.sortTime);
        return timeCmp !== 0 ? timeCmp : a.title.localeCompare(b.title, 'vi');
      });
      merged.set(date, [...classes, ...tasks]);
    }

    return {
      allItemsByDate: merged,
      classCount: classesTotal,
      taskCount: tasksTotal,
    };
  }, [calendarData]);

  const eventsByDate = useMemo(() => {
    const filtered = new Map<string, DisplayCalendarItem[]>();
    for (const [date, items] of allItemsByDate.entries()) {
      const visible = items.filter((item) => (item.kind === 'CLASS' ? showClasses : showTasks));
      if (visible.length > 0) filtered.set(date, visible);
    }
    return filtered;
  }, [allItemsByDate, showClasses, showTasks]);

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

  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const reminderTask = reminderTaskId ? tasksById.get(reminderTaskId) ?? null : null;

  const handleToggleTaskDone = async (item: Extract<DisplayCalendarItem, { kind: 'TASK' }>) => {
    if (!item.taskId) return;
    const nextStatus = item.status === 'DONE' ? 'TODO' : 'DONE';
    try {
      await api.patch(`/tasks/${item.taskId}/status`, { status: nextStatus });
      await loadTodayData(true);
    } catch (err) {
      Alert.alert('Không cập nhật được', errorMessage(err));
    }
  };

  const handleOpenReminderModal = async (taskId: string) => {
    if (tasksById.has(taskId)) {
      setReminderTaskId(taskId);
      return;
    }

    try {
      const response = await api.get<TaskItem>(`/tasks/${taskId}`);
      const fetched = response.data;
      if (fetched) {
        setTasks((prev) => {
          const exists = prev.some((t) => t.id === fetched.id);
          return exists ? prev.map((t) => (t.id === fetched.id ? fetched : t)) : [...prev, fetched];
        });
        setReminderTaskId(fetched.id);
      }
    } catch (err) {
      Alert.alert('Không tải được nhắc nhở', errorMessage(err));
    }
  };

  const firstName = user?.fullName?.trim().split(/\s+/).pop() || 'bạn';
  const initials = (user?.fullName || user?.email || 'M').trim().charAt(0).toUpperCase();
  const todayStr = formatIsoDate(new Date());
  const selectedDayItems = eventsByDate.get(selectedDate) || [];
  const selectedWeekdayLabel =
    WEEKDAY_OPTIONS.find((opt) => opt.value === getIsoDayOfWeek(selectedDate))?.label || 'Thứ 2';

  const renderEventCard = (item: DisplayCalendarItem) => {
    if (item.kind === 'CLASS') {
      return (
        <Pressable
          key={item.id}
          onPress={() => {
            if (item.courseId) {
              router.push(`/subject/${item.courseId}` as Href);
            }
          }}
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.skyBorder,
            backgroundColor: colors.skySoft,
            padding: 13,
            gap: 5,
          }}
        >
          <View style={styles.row}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Feather name="clock" size={12} color={colors.primary} />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: colors.primaryDeep,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {item.endTime ? `${item.startTime}–${item.endTime}` : item.startTime}
              </Text>
            </View>
            {item.courseId ? (
              <Feather name="chevron-right" size={15} color={colors.primary} />
            ) : null}
          </View>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>{item.title}</Text>
          {item.room ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Feather name="map-pin" size={12} color={colors.inkSub} />
              <Text style={{ fontSize: 12, color: colors.inkSub }}>{item.room}</Text>
            </View>
          ) : null}
        </Pressable>
      );
    }

    const isDone = item.status === 'DONE';
    const hasDeadlineOnly = !item.hasScheduled && item.deadlineTime !== null;
    const fullTask = item.taskId ? tasksById.get(item.taskId) : undefined;
    const enabledRemindersCount = (fullTask?.reminders || []).filter((r) => r.isEnabled).length;
    const cardBg = isDone ? colors.greenSoft : hasDeadlineOnly ? colors.redSoft : colors.indigoSoft;
    const cardBorder = isDone
      ? colors.greenBorder
      : hasDeadlineOnly
        ? colors.redBorder
        : colors.indigoBorder;
    const accentColor = isDone ? colors.green : hasDeadlineOnly ? colors.red : colors.indigoText;

    return (
      <View
        key={item.id}
        style={{
          borderRadius: 14,
          borderWidth: 1,
          borderColor: cardBorder,
          backgroundColor: cardBg,
          padding: 13,
          gap: 5,
          opacity: isDone ? 0.8 : 1,
        }}
      >
        <View style={styles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Feather
              name={item.hasScheduled ? 'clipboard' : 'clock'}
              size={12}
              color={accentColor}
            />
            <Text style={{ fontSize: 11, fontWeight: '700', color: accentColor, fontVariant: ['tabular-nums'] }}>
              {item.hasScheduled ? 'Nhiệm vụ' : `Hạn ${item.deadlineTime}`}
            </Text>
          </View>
          {item.taskId ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable
                onPress={() => {
                  if (item.taskId) {
                    void handleOpenReminderModal(item.taskId);
                  }
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Tạo nhanh nhắc nhở"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
              >
                <Feather
                  name="bell"
                  size={16}
                  color={enabledRemindersCount > 0 ? colors.primary : colors.muted}
                />
                {enabledRemindersCount > 0 ? (
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: colors.primary,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {enabledRemindersCount}
                  </Text>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => void handleToggleTaskDone(item)}
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isDone }}
              >
                <Feather
                  name={isDone ? 'check-circle' : 'circle'}
                  size={18}
                  color={isDone ? colors.green : colors.muted}
                />
              </Pressable>
            </View>
          ) : null}
        </View>

        <Text
          style={{
            fontSize: 14,
            fontWeight: '700',
            color: colors.ink,
            textDecorationLine: isDone ? 'line-through' : 'none',
          }}
        >
          {item.title}
        </Text>

        {(item.hasScheduled && item.deadlineTime) || item.courseName ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {item.hasScheduled && item.deadlineTime ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name="clock" size={12} color={isDone ? colors.green : colors.red} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: isDone ? colors.green : colors.red,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  Hạn {item.deadlineTime}
                </Text>
              </View>
            ) : null}
            {item.courseName ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name="book-open" size={12} color={colors.inkSub} />
                <Text style={{ fontSize: 12, color: colors.inkSub }}>{item.courseName}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadTodayData(true)}>
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Title subtitle={formatVietnameseFullDate()}>{`Chào ${firstName}`}</Title>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Button
            title="Nhiệm vụ"
            icon="plus"
            size="sm"
            onPress={() => setIsTaskModalOpen(true)}
          />
          <Link href="/profile" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mở hồ sơ"
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: colors.primaryLight,
                borderWidth: 1,
                borderColor: colors.skyBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.primaryDeep, fontWeight: '700', fontSize: 15 }}>
                {initials}
              </Text>
            </Pressable>
          </Link>
        </View>
      </View>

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
            accessibilityLabel="Khoảng trước"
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
            accessibilityLabel="Khoảng tiếp"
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

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <FilterChip
            label={`Lịch trên trường (${classCount})`}
            selected={showClasses}
            onPress={() => setShowClasses((v) => !v)}
            dotColor="#0284C7"
            tone="sky"
          />
          <FilterChip
            label={`Nhiệm vụ (${taskCount})`}
            selected={showTasks}
            onPress={() => setShowTasks((v) => !v)}
            dotColor="#4F46E5"
            tone="indigo"
          />
        </View>
      </Card>

      {calendarData?.warnings && calendarData.warnings.length > 0 ? (
        <Card style={{ backgroundColor: colors.amberSoft, borderColor: colors.amberBorder }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <Feather name="alert-triangle" size={16} color={colors.amber} />
            <Text style={{ flex: 1, fontSize: 12, color: colors.amber, lineHeight: 18 }}>
              {calendarData.warnings.join(' ')}
            </Text>
          </View>
        </Card>
      ) : null}

      {error ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Tải lại" size="sm" variant="secondary" onPress={() => void loadTodayData(false)} />
        </Card>
      ) : null}

      {loading ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.small}>Đang tải lịch tổng quan...</Text>
        </Card>
      ) : mode === 'week' ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {range.days.map((dayObj, idx) => {
            const iso = formatIsoDate(dayObj);
            const isToday = iso === todayStr;
            const isSelected = iso === selectedDate;
            const dayItems = eventsByDate.get(iso) || [];
            const hasClass = dayItems.some((item) => item.kind === 'CLASS');
            const hasTask = dayItems.some((item) => item.kind === 'TASK');

            return (
              <Pressable
                key={iso}
                onPress={() => setSelectedDate(iso)}
                style={{
                  flex: 1,
                  minHeight: 68,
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
                <View style={{ flexDirection: 'row', gap: 3, height: 6, alignItems: 'center' }}>
                  {hasClass ? (
                    <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#0284C7' }} />
                  ) : null}
                  {hasTask ? (
                    <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: '#4F46E5' }} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Card style={{ padding: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.lineSubtle }}>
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
          {Array.from({ length: Math.ceil(range.days.length / 7) }, (_, weekIndex) => (
            <View key={weekIndex} style={{ flexDirection: 'row' }}>
              {range.days.slice(weekIndex * 7, weekIndex * 7 + 7).map((dayObj) => {
                const iso = formatIsoDate(dayObj);
                const inMonth = dayObj.getMonth() === anchorDate.getMonth();
                const isToday = iso === todayStr;
                const isSelected = iso === selectedDate;
                const dayItems = eventsByDate.get(iso) || [];
                const hasClass = dayItems.some((item) => item.kind === 'CLASS');
                const hasTask = dayItems.some((item) => item.kind === 'TASK');

                return (
                  <Pressable
                    key={iso}
                    onPress={() => setSelectedDate(iso)}
                    style={{
                      flex: 1,
                      height: 46,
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
                    <View style={{ flexDirection: 'row', gap: 2, height: 5 }}>
                      {hasClass ? (
                        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#0284C7' }} />
                      ) : null}
                      {hasTask ? (
                        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: '#4F46E5' }} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Card>
      )}

      {!loading ? (
        <Card style={{ gap: 10 }}>
          <View style={styles.row}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
              <Feather name="calendar" size={16} color={colors.primary} />
              <Text style={[styles.heading, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
                {selectedWeekdayLabel}, {formatDisplayDate(parseIsoDate(selectedDate))}
              </Text>
            </View>
            <Button
              title="Thêm"
              icon="plus"
              size="sm"
              variant="secondary"
              onPress={() => setIsTaskModalOpen(true)}
            />
          </View>

          {selectedDayItems.length === 0 ? (
            <EmptyBox
              icon="calendar"
              title="Ngày này chưa có lịch"
              description="Không có buổi học hay nhiệm vụ nào được xếp trong ngày đã chọn."
            />
          ) : (
            <View style={{ gap: 9 }}>{selectedDayItems.map(renderEventCard)}</View>
          )}
        </Card>
      ) : null}

      {!loading ? (
        <StudyOverviewCharts
          semesters={semesters}
          courses={courses}
          progress={curriculumProgress}
        />
      ) : null}

      <TaskFormModal
        visible={isTaskModalOpen}
        courses={courses}
        defaultScheduledDate={selectedDate}
        onClose={() => setIsTaskModalOpen(false)}
        onSaved={() => loadTodayData(true)}
      />

      <TaskRemindersModal
        visible={Boolean(reminderTask)}
        task={reminderTask}
        onClose={() => setReminderTaskId(null)}
        onChanged={() => loadTodayData(true)}
      />
    </Page>
  );
}
