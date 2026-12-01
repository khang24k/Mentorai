import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import api, { errorMessage } from '../../src/api/client';
import { useSession } from '../../src/session/SessionContext';
import { formatVietnamDate } from '../../src/utils/dates';
import { Button, Card, Page, Title, colors, styles } from '../../src/ui';

type Task = { id: string; title: string; dueDate?: string | null; status: string; priority?: string; courseName?: string | null; scheduledStart?: string | null };
type Progress = { totalEarnedCredits?: number | null; totalRequiredCredits?: number | null };
type StudyEvent = { id: string; title: string; type: string; startDateTime: string; endDateTime?: string | null; room?: string | null };
type Curriculum = { name?: string; semesters?: unknown[] } | null;

const shortcuts = [
  { href: '/(tabs)/calendar' as const, icon: '◷', title: 'Lịch học', detail: 'Lớp và deadline', tone: '#4CC8C0' },
  { href: '/(tabs)/tasks' as const, icon: '✓', title: 'Công việc', detail: 'Việc cần hoàn thành', tone: '#F0B861' },
  { href: '/(tabs)/academic' as const, icon: '▤', title: 'Học tập', detail: 'Môn và tín chỉ', tone: '#9B8CFF' },
  { href: '/(tabs)/ai' as const, icon: '✦', title: 'Trợ lý AI', detail: 'Hỏi và lên kế hoạch', tone: '#F28AA2' },
];

export default function TodayScreen() {
  const { user } = useSession();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<StudyEvent[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [taskCount, setTaskCount] = useState(0);
  const [hasCurriculum, setHasCurriculum] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const start = new Date();
      const end = new Date();
      end.setDate(end.getDate() + 7);
      const [taskResult, progressResult, calendarResult, curriculumResult] = await Promise.allSettled([
        api.get<Task[]>('/tasks', { params: { sortBy: 'dueDate' } }),
        api.get<{ overview?: Progress }>('/academic/curriculum/progress'),
        api.get<{ events?: StudyEvent[] }>('/calendar/events', {
          params: { startDate: formatVietnamDate(start), endDate: formatVietnamDate(end) },
        }),
        api.get<Curriculum>('/academic/curriculum'),
      ]);
      if (taskResult.status === 'fulfilled') {
        const items = Array.isArray(taskResult.value?.data) ? taskResult.value.data : [];
        setTaskCount(items.length);
        setTasks(items.filter((task) => task.status !== 'DONE').slice(0, 4));
      } else setError(errorMessage(taskResult.reason));
      if (progressResult.status === 'fulfilled') setProgress(progressResult.value?.data?.overview || null);
      if (calendarResult.status === 'fulfilled') setEvents(Array.isArray(calendarResult.value?.data?.events) ? calendarResult.value.data.events.slice(0, 3) : []);
      if (curriculumResult.status === 'fulfilled') setHasCurriculum(Boolean(curriculumResult.value?.data));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const credits = Number(progress?.totalEarnedCredits || 0);
  const required = Number(progress?.totalRequiredCredits || 0);
  const progressPercent = required > 0 ? Math.min(100, Math.round((credits / required) * 100)) : 0;
  const firstName = user?.fullName?.trim().split(/\s+/).slice(-1)[0];
  const todayLabel = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Page>
      <View style={styles.row}>
        <View style={{ gap: 3 }}>
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '900', letterSpacing: 2 }}>MENTORAI</Text>
          <Text style={styles.small}>{todayLabel}</Text>
        </View>
        <Link href="/profile" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Mở hồ sơ" style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: colors.pale, borderWidth: 1, borderColor: '#403A72', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 18 }}>{(user?.fullName || user?.email || 'M').charAt(0).toUpperCase()}</Text>
          </Pressable>
        </Link>
      </View>

      <View style={{ gap: 5, marginTop: 2 }}>
        <Title>{firstName ? `Chào ${firstName},` : 'Chào bạn,'}</Title>
        <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>Hôm nay mình cùng tiến thêm một chút nhé.</Text>
      </View>

      {required > 0 ? <Card style={{ backgroundColor: '#1B1C38', borderColor: '#38345F', padding: 20, overflow: 'hidden' }}>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={{ color: '#B9B1FF', fontSize: 11, fontWeight: '900', letterSpacing: 1.1 }}>HÀNH TRÌNH HỌC TẬP</Text>
            <Text style={{ color: colors.ink, fontSize: 31, lineHeight: 36, fontWeight: '900' }}>
              {loading ? '—' : credits}
              <Text style={{ color: colors.muted, fontSize: 15, fontWeight: '600' }}> / {required} tín chỉ</Text>
            </Text>
            <Text style={{ color: '#C1C4D5', fontSize: 12 }}>Đã tích lũy trong chương trình</Text>
          </View>
          <View style={{ width: 56, height: 56, borderRadius: 19, backgroundColor: '#302A61', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#49417E' }}>
            <Text style={{ color: '#B8AEFF', fontSize: 25, fontWeight: '700' }}>✦</Text>
          </View>
        </View>
        <View style={{ height: 7, borderRadius: 8, backgroundColor: '#34334F', overflow: 'hidden', marginTop: 8 }}>
          <View style={{ height: '100%', width: `${progressPercent}%`, borderRadius: 8, backgroundColor: colors.primary }} />
        </View>
        <Text style={{ color: '#B9B8CC', fontSize: 11 }}>{progressPercent}% chặng đường đã hoàn thành</Text>
      </Card> : null}

      {!loading && (taskCount === 0 || events.length === 0) ? <Card style={{ backgroundColor: '#191D31', borderColor: '#39365F', gap: 12 }}>
        <Text style={{ color: '#B9B1FF', fontSize: 11, fontWeight: '900', letterSpacing: 1 }}>BẮT ĐẦU TỪ ĐÂY</Text>
        <Text style={styles.heading}>Bạn không cần thiết lập mọi thứ ngay</Text>
        <Text style={styles.small}>Tạo một việc cần làm trước. Sau đó thêm môn học hoặc xếp thời gian tự học khi bạn sẵn sàng.</Text>
        {taskCount === 0 ? <Link href="/(tabs)/tasks" asChild><Pressable accessibilityRole="button" style={{ minHeight: 49, borderRadius: 15, backgroundColor: colors.primaryStrong, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#FFFFFF', fontWeight: '900' }}>＋ Tạo việc đầu tiên</Text></Pressable></Link> : null}
        {events.length === 0 ? <Link href="/(tabs)/calendar" asChild><Pressable accessibilityRole="button" style={{ minHeight: 46, borderRadius: 14, backgroundColor: colors.pale, borderWidth: 1, borderColor: '#49417E', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.primary, fontWeight: '800' }}>Xem lịch và xếp giờ tự học →</Text></Pressable></Link> : null}
        {!hasCurriculum ? <Link href="/(tabs)/academic" asChild><Pressable accessibilityRole="button" style={{ minHeight: 42, justifyContent: 'center' }}><Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Tùy chọn: thiết lập chương trình học để theo dõi tín chỉ</Text></Pressable></Link> : null}
      </Card> : null}

      <View style={[styles.row, { marginTop: 2 }]}>
        <Text style={styles.heading}>Đi tới</Text>
        <Text style={styles.small}>Không gian học tập của bạn</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {shortcuts.map((item) => (
          <Link key={item.title} href={item.href} asChild>
            <Pressable style={{ width: '48%', flexGrow: 1 }}>
              <View style={{ minHeight: 112, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, padding: 14, justifyContent: 'space-between' }}>
                <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: `${item.tone}22`, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: item.tone, fontSize: 21, fontWeight: '800' }}>{item.icon}</Text>
                </View>
                <View style={{ gap: 3 }}>
                  <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '800' }}>{item.title}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }}>{item.detail}</Text>
                </View>
              </View>
            </Pressable>
          </Link>
        ))}
      </View>

      <View style={[styles.row, { marginTop: 4 }]}>
        <Text style={styles.heading}>Việc tiếp theo</Text>
        <Link href="/(tabs)/tasks" style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>Tất cả →</Link>
      </View>
      {loading ? <ActivityIndicator color={colors.primary} /> : error ? (
        <Card><Text style={styles.error}>{error}</Text><Button title="Tải lại" secondary onPress={() => void load()} /></Card>
      ) : tasks.length ? tasks.map((task) => (
        <Card key={task.id} style={{ padding: 15 }}>
          <View style={styles.row}>
            <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
              <Text style={styles.heading} numberOfLines={2}>{task.title}</Text>
              <Text style={styles.small} numberOfLines={1}>{task.courseName || 'Cá nhân'} · {task.dueDate ? new Date(task.dueDate).toLocaleString('vi-VN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Chưa đặt hạn'}</Text>
            </View>
            <View style={{ borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: task.priority === 'HIGH' ? '#492631' : colors.cardRaised }}>
              <Text style={{ color: task.priority === 'HIGH' ? colors.red : colors.muted, fontSize: 9, fontWeight: '900' }}>{task.priority || 'TASK'}</Text>
            </View>
          </View>
        </Card>
      )) : <Card><Text style={styles.small}>Bạn đã hoàn thành các việc đang mở. Tận hưởng một khoảng nghỉ nhé.</Text></Card>}

      <View style={[styles.row, { marginTop: 4 }]}>
        <Text style={styles.heading}>Lịch sắp tới</Text>
        <Link href="/(tabs)/calendar" style={{ color: colors.primary, fontWeight: '800', fontSize: 13 }}>Mở lịch →</Link>
      </View>
      {events.length ? events.map((event) => (
        <View key={event.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <View style={{ width: 43, height: 43, borderRadius: 14, backgroundColor: colors.pale, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.primary, fontWeight: '900', fontSize: 12 }}>{new Date(event.startDateTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</Text>
          </View>
          <View style={{ flex: 1, justifyContent: 'center', gap: 3 }}>
            <Text style={styles.heading} numberOfLines={1}>{event.title}</Text>
            <Text style={styles.small}>{event.type === 'CLASS_SCHEDULE' ? 'Lịch học' : event.type === 'TASK_DEADLINE' ? 'Deadline' : 'Tự học'}{event.room ? ` · ${event.room}` : ''}</Text>
          </View>
        </View>
      )) : !loading ? <Text style={styles.small}>Chưa có sự kiện trong tuần tới.</Text> : null}
    </Page>
  );
}
