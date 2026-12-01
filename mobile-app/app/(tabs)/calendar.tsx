import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Link, useFocusEffect } from 'expo-router';
import api, { errorMessage } from '../../src/api/client';
import { Button, Card, Page, Title, colors, styles } from '../../src/ui';
import { formatVietnamDate } from '../../src/utils/dates';

type ViewMode = 'day' | 'week' | 'month';
type EventFilter = 'ALL' | 'TASKS' | 'CLASSES';
type EventItem = {
  id: string;
  title: string;
  type: string;
  date?: string;
  startDateTime: string;
  endDateTime?: string | null;
  room?: string | null;
  courseName?: string | null;
  status?: string | null;
  priority?: string | null;
};

const eventStyles: Record<string, { label: string; color: string; surface: string }> = {
  CLASS_SCHEDULE: { label: 'LỚP HỌC', color: '#5ED5C4', surface: '#183A3B' },
  TASK_DEADLINE: { label: 'TASK', color: colors.amber, surface: '#453821' },
  SELF_STUDY: { label: 'TỰ HỌC', color: '#B4A8FF', surface: '#29264D' },
};
const weekLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function dateOnly(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, amount: number) {
  const result = dateOnly(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function weekStart(date: Date) {
  const result = dateOnly(date);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

function dateKey(date: Date) {
  return formatVietnamDate(date);
}

function getEventDate(event: EventItem) {
  return event.date || formatVietnamDate(new Date(event.startDateTime));
}

function getRange(mode: ViewMode, selected: Date) {
  if (mode === 'day') return { start: dateOnly(selected), end: dateOnly(selected) };
  if (mode === 'week') {
    const start = weekStart(selected);
    return { start, end: addDays(start, 6) };
  }
  const start = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const end = new Date(selected.getFullYear(), selected.getMonth() + 1, 0);
  return { start, end };
}

function getRangeLabel(mode: ViewMode, selected: Date) {
  if (mode === 'day') return selected.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (mode === 'week') {
    const { start, end } = getRange(mode, selected);
    const sameMonth = start.getMonth() === end.getMonth();
    const startLabel = start.toLocaleDateString('vi-VN', { day: 'numeric', month: sameMonth ? undefined : 'short' });
    const endLabel = end.toLocaleDateString('vi-VN', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${startLabel} – ${endLabel}`;
  }
  return selected.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function EventCard({ event, compact = false }: { event: EventItem; compact?: boolean }) {
  const kind = eventStyles[event.type] || { label: 'SỰ KIỆN', color: colors.primary, surface: colors.pale };
  return (
    <View style={{ flexDirection: 'row', gap: 11, paddingVertical: compact ? 8 : 12, borderTopWidth: compact ? 0 : 1, borderTopColor: colors.line }}>
      <View style={{ width: 51, minHeight: 55, borderRadius: 15, backgroundColor: kind.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
        <Text style={{ color: kind.color, fontSize: 15, fontWeight: '900' }}>{formatTime(event.startDateTime)}</Text>
        {event.endDateTime ? <Text style={{ color: kind.color, fontSize: 10, opacity: 0.82 }}>{formatTime(event.endDateTime)}</Text> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 6, height: 6, borderRadius: 4, backgroundColor: kind.color }} />
          <Text style={{ color: kind.color, fontSize: 9, fontWeight: '900', letterSpacing: 0.7 }}>{kind.label}</Text>
          {event.priority === 'HIGH' ? <Text style={{ color: colors.red, fontSize: 9, fontWeight: '900' }}>· ƯU TIÊN CAO</Text> : null}
          {event.status === 'DONE' ? <Text style={{ color: colors.green, fontSize: 9, fontWeight: '800' }}>· HOÀN TẤT</Text> : null}
        </View>
        <Text style={[styles.heading, compact && { fontSize: 14 }]} numberOfLines={2}>{event.title}</Text>
        <Text style={styles.small} numberOfLines={1}>{event.room || event.courseName || (event.type === 'TASK_DEADLINE' ? 'Hạn hoàn thành' : '')}</Text>
      </View>
    </View>
  );
}

export default function CalendarScreen() {
  const [mode, setMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState(() => dateOnly(new Date()));
  const [selectedWeekDay, setSelectedWeekDay] = useState<string | null>(null);
  const [filter, setFilter] = useState<EventFilter>('ALL');
  const [events, setEvents] = useState<EventItem[]>([]);
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const range = useMemo(() => getRange(mode, selectedDate), [mode, selectedDate]);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get<{ events: EventItem[]; warnings?: string[] }>('/calendar/events', {
        params: { startDate: dateKey(range.start), endDate: dateKey(range.end) },
      });
      setEvents(Array.isArray(response?.data?.events) ? response.data.events : []);
      setWarning([...(response?.data?.warnings || [])].join('\n'));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const filteredEvents = useMemo(() => events.filter((event) => {
    if (filter === 'TASKS') return event.type !== 'CLASS_SCHEDULE';
    if (filter === 'CLASSES') return event.type === 'CLASS_SCHEDULE';
    return true;
  }), [events, filter]);
  const selectedEvents = useMemo(() => filteredEvents.filter((event) => getEventDate(event) === dateKey(selectedDate)), [filteredEvents, selectedDate]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart(selectedDate), index)), [selectedDate]);
  const monthCells = useMemo(() => {
    const first = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
    const daysInMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0).getDate();
    const leading = (first.getDay() + 6) % 7;
    const count = Math.ceil((leading + daysInMonth) / 7) * 7;
    return Array.from({ length: count }, (_, index) => {
      const dayNumber = index - leading + 1;
      return dayNumber < 1 || dayNumber > daysInMonth ? null : new Date(selectedDate.getFullYear(), selectedDate.getMonth(), dayNumber);
    });
  }, [selectedDate]);

  const goToToday = () => {
    setSelectedDate(dateOnly(new Date()));
    setSelectedWeekDay(null);
  };

  const movePeriod = (direction: number) => {
    const next = dateOnly(selectedDate);
    if (mode === 'day') next.setDate(next.getDate() + direction);
    else if (mode === 'week') next.setDate(next.getDate() + direction * 7);
    else next.setMonth(next.getMonth() + direction, 1);
    setSelectedDate(next);
    setSelectedWeekDay(null);
  };

  const onDateChange = (_event: DateTimePickerEvent, date?: Date) => {
    setDatePickerOpen(false);
    if (date) {
      setSelectedDate(dateOnly(date));
      setSelectedWeekDay(null);
    }
  };

  const pickWeekDay = (date: Date) => {
    const key = dateKey(date);
    setSelectedWeekDay((current) => current === key ? null : key);
    setSelectedDate(date);
  };

  const renderEmpty = (message: string) => (
    <Card style={{ alignItems: 'center', paddingVertical: 25 }}>
      <View style={{ width: 54, height: 54, borderRadius: 19, backgroundColor: colors.pale, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.primary, fontSize: 25 }}>◷</Text>
      </View>
      <Text style={[styles.heading, { textAlign: 'center', marginTop: 4 }]}>Chưa có task hoặc lịch</Text>
      <Text style={[styles.small, { textAlign: 'center' }]}>{message}</Text>
      <Link href="/(tabs)/tasks" style={{ color: colors.primary, fontWeight: '800', marginTop: 5 }}>Thêm công việc →</Link>
    </Card>
  );

  const renderDayEvents = (dayEvents: EventItem[], emptyMessage: string) => dayEvents.length
    ? <Card style={{ paddingHorizontal: 14, paddingVertical: 5 }}>{dayEvents.map((event) => <EventCard key={event.id} event={event} />)}</Card>
    : renderEmpty(emptyMessage);

  const weekGroups = weekDays
    .map((date) => ({ date, events: filteredEvents.filter((event) => getEventDate(event) === dateKey(date)) }))
    .filter((group) => group.events.length > 0)
    .filter((group) => !selectedWeekDay || dateKey(group.date) === selectedWeekDay);

  const filters: Array<{ id: EventFilter; title: string }> = [
    { id: 'ALL', title: 'Tất cả' }, { id: 'TASKS', title: 'Task' }, { id: 'CLASSES', title: 'Lịch học' },
  ];

  return (
    <Page>
      <View style={[styles.row, { alignItems: 'flex-start' }]}>
        <Title style={{ flex: 1 }} subtitle="Xem việc cần làm theo ngày, tuần hoặc tháng.">Lịch & kế hoạch</Title>
        <Pressable onPress={() => setDatePickerOpen(true)} accessibilityRole="button" accessibilityLabel="Chọn ngày" style={{ width: 43, height: 43, borderRadius: 14, backgroundColor: colors.cardRaised, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.primary, fontSize: 19 }}>▦</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', gap: 6, padding: 5, borderRadius: 17, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
        {([{ id: 'day', title: 'Ngày' }, { id: 'week', title: 'Tuần' }, { id: 'month', title: 'Tháng' }] as const).map((item) => {
          const active = mode === item.id;
          return <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { setMode(item.id); setSelectedWeekDay(null); }} style={{ flex: 1, minHeight: 42, borderRadius: 13, backgroundColor: active ? colors.primaryStrong : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: active ? '#FFFFFF' : colors.muted, fontSize: 14, fontWeight: active ? '800' : '600' }}>{item.title}</Text>
          </Pressable>;
        })}
      </View>

      <View style={[styles.row, { gap: 7 }]}>
        <Pressable onPress={() => movePeriod(-1)} accessibilityRole="button" accessibilityLabel="Khoảng thời gian trước" style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.ink, fontSize: 20 }}>‹</Text></Pressable>
        <Pressable onPress={() => setDatePickerOpen(true)} style={{ flex: 1, alignItems: 'center', paddingHorizontal: 4 }}>
          <Text style={{ color: colors.ink, fontSize: mode === 'day' ? 14 : 15, fontWeight: '800', textAlign: 'center' }} numberOfLines={1}>{getRangeLabel(mode, selectedDate)}</Text>
        </Pressable>
        <Pressable onPress={goToToday} style={{ paddingHorizontal: 11, height: 36, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.pale }}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: '900' }}>Hôm nay</Text></Pressable>
        <Pressable onPress={() => movePeriod(1)} accessibilityRole="button" accessibilityLabel="Khoảng thời gian tiếp" style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.ink, fontSize: 20 }}>›</Text></Pressable>
      </View>

      {mode === 'week' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
          {weekDays.map((date, index) => {
            const key = dateKey(date);
            const count = filteredEvents.filter((event) => getEventDate(event) === key).length;
            const active = selectedWeekDay === key;
            const today = key === dateKey(new Date());
            return <Pressable key={key} onPress={() => pickWeekDay(date)} accessibilityRole="button" accessibilityState={{ selected: active }} style={{ width: 42, minHeight: 63, borderRadius: 15, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: active ? colors.primaryStrong : colors.card, borderWidth: 1, borderColor: active ? colors.primary : today ? colors.primary : colors.line }}>
              <Text style={{ color: active ? '#E5E1FF' : colors.muted, fontSize: 9, fontWeight: '800' }}>{weekLabels[index]}</Text>
              <Text style={{ color: active ? '#FFFFFF' : colors.ink, fontSize: 15, fontWeight: '900' }}>{date.getDate()}</Text>
              <View style={{ height: 4, width: 4, borderRadius: 3, backgroundColor: count ? (active ? '#FFFFFF' : colors.primary) : 'transparent' }} />
            </Pressable>;
          })}
          {selectedWeekDay ? <Pressable onPress={() => setSelectedWeekDay(null)} style={{ alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 8 }}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>Cả tuần</Text></Pressable> : null}
        </ScrollView>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {filters.map((item) => {
          const active = filter === item.id;
          return <Pressable key={item.id} onPress={() => setFilter(item.id)} style={{ borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: active ? colors.pale : colors.card, borderWidth: 1, borderColor: active ? '#49417E' : colors.line }}>
            <Text style={{ color: active ? colors.primary : colors.muted, fontSize: 11, fontWeight: '800' }}>{item.title}</Text>
          </Pressable>;
        })}
        <Text style={{ color: colors.muted, fontSize: 11, alignSelf: 'center', marginLeft: 'auto' }}>{filteredEvents.length} mục</Text>
      </ScrollView>

      <Link href={{ pathname: '/(tabs)/tasks', params: { scheduleDate: dateKey(selectedDate) } }} asChild>
        <Pressable accessibilityRole="button" style={{ minHeight: 45, borderRadius: 14, borderWidth: 1, borderColor: '#49417E', backgroundColor: colors.pale, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Text style={{ color: colors.primary, fontSize: 17, fontWeight: '900' }}>＋</Text>
          <Text style={{ color: colors.primary, fontWeight: '800' }}>Tạo task hoặc xếp giờ tự học</Text>
        </Pressable>
      </Link>

      {warning ? <Card><Text style={{ color: colors.amber, fontSize: 12, lineHeight: 18 }}>{warning}</Text></Card> : null}
      {datePickerOpen ? <DateTimePicker value={selectedDate} mode="date" display="default" onChange={onDateChange} /> : null}
      {loading ? <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 18 }} /> : error ? (
        <Card><Text style={styles.error}>{error}</Text><Button title="Tải lại lịch" secondary onPress={() => void load()} /></Card>
      ) : mode === 'day' ? (
        <View style={{ gap: 10 }}>
          <Text style={styles.heading}>{selectedEvents.length ? 'Trong ngày' : 'Kế hoạch trong ngày'}</Text>
          {renderDayEvents(selectedEvents, 'Ngày này đang trống. Bạn có thể thêm task hoặc chọn ngày khác.')}
        </View>
      ) : mode === 'week' ? (
        <View style={{ gap: 10 }}>
          <View style={[styles.row, { flexWrap: 'wrap' }]}>
            <Text style={styles.heading}>{selectedWeekDay ? 'Các mục trong ngày' : 'Tổng quan tuần'}</Text>
            <Text style={styles.small}>{weekGroups.reduce((sum, group) => sum + group.events.length, 0)} mục có lịch</Text>
          </View>
          {weekGroups.length ? weekGroups.map((group) => (
            <Card key={dateKey(group.date)} style={{ paddingHorizontal: 14, paddingVertical: 11 }}>
              <View style={[styles.row, { justifyContent: 'flex-start', marginBottom: 3 }]}>
                <View style={{ minWidth: 43, height: 38, borderRadius: 12, backgroundColor: colors.pale, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '900' }}>{group.date.getDate()}</Text>
                </View>
                <View>
                  <Text style={styles.heading}>{group.date.toLocaleDateString('vi-VN', { weekday: 'long' })}</Text>
                  <Text style={styles.small}>{group.events.length} mục · {group.date.toLocaleDateString('vi-VN', { day: 'numeric', month: 'short' })}</Text>
                </View>
              </View>
              {group.events.map((event) => <EventCard key={event.id} event={event} compact />)}
            </Card>
          )) : renderEmpty(selectedWeekDay ? 'Ngày này không có mục nào. Chạm “Cả tuần” để xem các ngày khác.' : 'Tuần này chưa có task hoặc lịch học.')}
        </View>
      ) : (
        <>
          <Card style={{ padding: 12 }}>
            <View style={{ flexDirection: 'row', marginBottom: 7 }}>
              {weekLabels.map((label) => <Text key={label} style={{ flex: 1, textAlign: 'center', color: colors.muted, fontSize: 10, fontWeight: '900', paddingVertical: 5 }}>{label}</Text>)}
            </View>
            {Array.from({ length: Math.ceil(monthCells.length / 7) }, (_, weekIndex) => (
              <View key={weekIndex} style={{ flexDirection: 'row' }}>
                {monthCells.slice(weekIndex * 7, weekIndex * 7 + 7).map((date, dayIndex) => {
                  if (!date) return <View key={`empty-${weekIndex}-${dayIndex}`} style={{ flex: 1, height: 47 }} />;
                  const key = dateKey(date);
                  const count = filteredEvents.filter((event) => getEventDate(event) === key).length;
                  const active = key === dateKey(selectedDate);
                  const today = key === dateKey(new Date());
                  return <Pressable key={key} onPress={() => setSelectedDate(date)} accessibilityRole="button" accessibilityLabel={`${date.getDate()} ${date.toLocaleDateString('vi-VN', { month: 'long' })}, ${count} mục`} accessibilityState={{ selected: active }} style={{ flex: 1, height: 47, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                    <View style={{ width: 31, height: 31, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.primaryStrong : 'transparent', borderWidth: today && !active ? 1 : 0, borderColor: colors.primary }}>
                      <Text style={{ color: active ? '#FFFFFF' : today ? colors.primary : colors.ink, fontSize: 12, fontWeight: active || today ? '900' : '600' }}>{date.getDate()}</Text>
                    </View>
                    <View style={{ position: 'absolute', bottom: 1, flexDirection: 'row', gap: 2 }}>
                      {Array.from({ length: Math.min(count, 3) }, (_, dot) => <View key={dot} style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: active ? '#FFFFFF' : colors.primary }} />)}
                    </View>
                  </Pressable>;
                })}
              </View>
            ))}
          </Card>
          <View style={[styles.row, { marginTop: 1 }]}>
            <Text style={styles.heading}>{selectedDate.toLocaleDateString('vi-VN', { day: 'numeric', month: 'long' })}</Text>
            <Text style={styles.small}>{selectedEvents.length} mục</Text>
          </View>
          {renderDayEvents(selectedEvents, 'Không có task hoặc lịch học trong ngày đã chọn.')}
        </>
      )}
    </Page>
  );
}
