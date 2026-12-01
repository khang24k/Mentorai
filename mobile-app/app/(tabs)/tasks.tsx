import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import api, { errorMessage } from '../../src/api/client';
import { Button, Card, Field, Page, Title, colors, styles } from '../../src/ui';

type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
type Task = { id: string; title: string; description?: string | null; status: TaskStatus; priority?: 'LOW' | 'MEDIUM' | 'HIGH'; dueDate?: string | null; scheduledStart?: string | null; scheduledEnd?: string | null; estimatedMinutes?: number | null; courseId?: string | null; courseName?: string | null; reminders?: Array<{ id: string; offsetMinutes?: number | null; isEnabled?: boolean }> };
type Course = { id: string; name: string; subjectCode?: string };
type Filter = 'OPEN' | TaskStatus | 'ALL';

const statusLabels: Record<TaskStatus, string> = { TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', DONE: 'Hoàn tất' };
const priorities = [{ value: 'LOW', label: 'Thấp' }, { value: 'MEDIUM', label: 'Vừa' }, { value: 'HIGH', label: 'Cao' }] as const;
const reminderOptions = [{ value: 0, label: 'Không nhắc' }, { value: 120, label: 'Trước 2 giờ' }, { value: 1440, label: 'Trước 1 ngày' }] as const;
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleString('vi-VN', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const initialDate = () => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d; };

export default function TasksScreen() {
  const insets = useSafeAreaInsets();
  const { scheduleDate } = useLocalSearchParams<{ scheduleDate?: string }>();
  const [tasks, setTasks] = useState<Task[]>([]); const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [query, setQuery] = useState(''); const [filter, setFilter] = useState<Filter>('OPEN');
  const [modal, setModal] = useState(false); const [editing, setEditing] = useState<Task | null>(null); const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [priority, setPriority] = useState<Task['priority']>('MEDIUM');
  const [courseId, setCourseId] = useState<string | null>(null); const [dueDate, setDueDate] = useState<Date | null>(null); const [studyStart, setStudyStart] = useState<Date | null>(null); const [studyEnd, setStudyEnd] = useState<Date | null>(null);
  const [minutes, setMinutes] = useState('60'); const [reminder, setReminder] = useState<number>(0); const [picker, setPicker] = useState<'dueDate' | 'dueTime' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | null>(null);

  const load = useCallback(async () => { setLoading(true); setError('');
    const [taskResult, courseResult] = await Promise.allSettled([api.get<Task[]>('/tasks', { params: { sortBy: 'dueDate' } }), api.get<Course[]>('/academic/courses')]);
    if (taskResult.status === 'fulfilled') setTasks(Array.isArray(taskResult.value?.data) ? taskResult.value.data : []);
    else setError(errorMessage(taskResult.reason));
    setCourses(courseResult.status === 'fulfilled' && Array.isArray(courseResult.value?.data) ? courseResult.value.data : []);
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const visibleTasks = useMemo(() => tasks.filter((task) => {
    const matchesQuery = `${task.title} ${task.description || ''} ${task.courseName || ''}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'));
    return matchesQuery && (filter === 'ALL' || (filter === 'OPEN' ? task.status !== 'DONE' : task.status === filter));
  }).sort((a, b) => Number(a.status === 'DONE') - Number(b.status === 'DONE') || (a.dueDate ? Date.parse(a.dueDate) : Infinity) - (b.dueDate ? Date.parse(b.dueDate) : Infinity)), [tasks, filter, query]);

  const resetForm = () => { setEditing(null); setTitle(''); setDescription(''); setPriority('MEDIUM'); setCourseId(null); setDueDate(null); setStudyStart(null); setStudyEnd(null); setMinutes('60'); setReminder(0); setPicker(null); };
  const openCreate = () => { resetForm(); if (typeof scheduleDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(scheduleDate)) { const [year, month, day] = scheduleDate.split('-').map(Number); const start = new Date(year, month - 1, day, 19); if (start < new Date()) start.setTime(Date.now() + 60 * 60 * 1000); setStudyStart(start); setStudyEnd(new Date(start.getTime() + 60 * 60 * 1000)); } setModal(true); };
  const openEdit = (task: Task) => { setEditing(task); setTitle(task.title); setDescription(task.description || ''); setPriority(task.priority || 'MEDIUM'); setCourseId(task.courseId || null); setDueDate(task.dueDate ? new Date(task.dueDate) : null); setStudyStart(task.scheduledStart ? new Date(task.scheduledStart) : null); setStudyEnd(task.scheduledEnd ? new Date(task.scheduledEnd) : null); setMinutes(String(task.estimatedMinutes || 60)); setReminder(task.reminders?.find((r) => r.isEnabled !== false)?.offsetMinutes || 0); setPicker(null); setModal(true); };

  const save = async () => {
    if (!title.trim()) return Alert.alert('Thiếu tên công việc', 'Nhập tên để dễ tìm lại sau này.');
    if (studyEnd && (!studyStart || studyEnd <= studyStart)) return Alert.alert('Khung giờ chưa hợp lệ', 'Giờ kết thúc phải sau giờ bắt đầu.');
    if (reminder && !dueDate) return Alert.alert('Cần có hạn hoàn thành', 'Chọn hạn trước khi đặt nhắc trước 2 giờ hoặc 1 ngày.');
    if (dueDate && Number.isNaN(dueDate.getTime())) return Alert.alert('Ngày không hợp lệ', 'Hãy chọn lại hạn hoàn thành.');
    const selectedCourse = courses.find((course) => course.id === courseId);
    const body = { title: title.trim(), description: description.trim() || null, courseId, courseName: selectedCourse?.name || null, priority, dueDate: dueDate?.toISOString() || null, scheduledStart: studyStart?.toISOString() || null, scheduledEnd: studyEnd?.toISOString() || null, estimatedMinutes: Math.max(1, Math.min(14400, Number(minutes) || 60)), ...(editing ? {} : { status: 'TODO', source: 'MANUAL', reminders: reminder ? [{ offsetMinutes: reminder, channel: 'IN_APP', isEnabled: true }] : [] }) };
    setSaving(true); try {
      if (editing) {
        await api.put(`/tasks/${editing.id}`, body);
        const existingReminder = editing.reminders?.find((item) => item.isEnabled !== false) || editing.reminders?.[0];
        if (existingReminder && reminder) await api.put(`/tasks/reminders/${existingReminder.id}`, { offsetMinutes: reminder, channel: 'IN_APP', isEnabled: true });
        else if (existingReminder) await api.delete(`/tasks/reminders/${existingReminder.id}`);
        else if (reminder) await api.post(`/tasks/${editing.id}/reminders`, { offsetMinutes: reminder, channel: 'IN_APP', isEnabled: true });
      } else await api.post('/tasks', body);
      setModal(false); resetForm(); await load();
    }
    catch (e) { Alert.alert(editing ? 'Không lưu được thay đổi' : 'Không tạo được công việc', errorMessage(e)); } finally { setSaving(false); }
  };
  const toggle = async (task: Task) => { const next = task.status === 'DONE' ? 'TODO' : 'DONE'; try { await api.patch(`/tasks/${task.id}/status`, { status: next }); setTasks((items) => items.map((item) => item.id === task.id ? { ...item, status: next } : item)); } catch (e) { Alert.alert('Không cập nhật được', errorMessage(e)); } };
  const remove = (task: Task) => Alert.alert('Xóa công việc?', task.title, [{ text: 'Hủy', style: 'cancel' }, { text: 'Xóa', style: 'destructive', onPress: async () => { try { await api.delete(`/tasks/${task.id}`); setTasks((items) => items.filter((item) => item.id !== task.id)); } catch (e) { Alert.alert('Không xóa được', errorMessage(e)); } } }]);

  const choice = (label: string, selected: boolean, onPress: () => void) => <Pressable key={label} onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: selected ? colors.pale : colors.cardRaised, borderWidth: 1, borderColor: selected ? colors.primary : colors.line }}><Text style={{ color: selected ? colors.primary : colors.muted, fontWeight: '800', fontSize: 12 }}>{label}</Text></Pressable>;
  const dateControl = (label: string, value: Date | null, key: 'due' | 'start' | 'end', onClear: () => void) => <View style={{ flex: 1, gap: 6 }}><Text style={styles.label}>{label}</Text><View style={[styles.row, { gap: 5 }]}><Pressable onPress={() => setPicker(`${key}Date`)} style={{ flex: 1.15, minHeight: 46, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cardRaised }}><Text numberOfLines={1} style={{ color: value ? colors.ink : colors.muted, fontSize: 11, fontWeight: '700' }}>{value ? value.toLocaleDateString('vi-VN', { day: 'numeric', month: 'short' }) : 'Ngày'}</Text></Pressable><Pressable onPress={() => setPicker(`${key}Time`)} style={{ flex: 1, minHeight: 46, paddingHorizontal: 8, justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cardRaised }}><Text style={{ color: value ? colors.ink : colors.muted, fontSize: 11, fontWeight: '700' }}>{value ? value.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Giờ'}</Text></Pressable>{value ? <Pressable accessibilityLabel={`Xóa ${label}`} onPress={onClear} style={{ padding: 5 }}><Text style={{ color: colors.red, fontSize: 18 }}>×</Text></Pressable> : null}</View></View>;

  return <Page>
    <View style={styles.row}><Title style={{ flex: 1 }} subtitle={`${tasks.filter((task) => task.status !== 'DONE').length} việc đang mở · gom deadline và giờ tự học.`}>Công việc</Title><Pressable onPress={openCreate} style={{ backgroundColor: colors.primaryStrong, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 }}><Text style={{ color: '#fff', fontWeight: '900' }}>+ Tạo</Text></Pressable></View>
    <TextInput value={query} onChangeText={setQuery} placeholder="Tìm task, môn học…" placeholderTextColor={colors.muted} returnKeyType="search" style={{ minHeight: 48, borderRadius: 15, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, color: colors.ink, paddingHorizontal: 15 }} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>{([{ id: 'OPEN', title: 'Đang mở' }, { id: 'TODO', title: 'Cần làm' }, { id: 'IN_PROGRESS', title: 'Đang làm' }, { id: 'DONE', title: 'Hoàn tất' }, { id: 'ALL', title: 'Tất cả' }] as const).map((item) => choice(item.title, filter === item.id, () => setFilter(item.id)))}</ScrollView>
    {loading ? <ActivityIndicator color={colors.primary} /> : error ? <Card><Text style={styles.error}>{error}</Text><Button title="Thử lại" secondary onPress={() => void load()} /></Card> : visibleTasks.length === 0 ? <Card style={{ alignItems: 'center' }}><Text style={styles.heading}>{query ? 'Không tìm thấy việc phù hợp' : 'Danh sách đang trống'}</Text><Text style={[styles.small, { textAlign: 'center' }]}>{query ? 'Thử từ khóa khác hoặc chọn bộ lọc khác.' : 'Tạo task, gắn môn học và xếp một khung tự học nếu cần.'}</Text><Button title="Tạo công việc" onPress={openCreate} /></Card> : visibleTasks.map((task) => <Card key={task.id} style={{ gap: 9 }}>
      <View style={styles.row}><Pressable onPress={() => void toggle(task)} accessibilityRole="checkbox" accessibilityState={{ checked: task.status === 'DONE' }} style={{ width: 27, height: 27, borderWidth: 1, borderColor: task.status === 'DONE' ? colors.green : colors.line, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: task.status === 'DONE' ? '#183B34' : colors.cardRaised }}><Text style={{ color: colors.green, fontWeight: '900' }}>{task.status === 'DONE' ? '✓' : ''}</Text></Pressable><Text style={[styles.heading, { flex: 1, textDecorationLine: task.status === 'DONE' ? 'line-through' : 'none' }]}>{task.title}</Text><Pressable onPress={() => openEdit(task)} accessibilityLabel="Sửa công việc" style={{ padding: 5 }}><Text style={{ color: colors.primary, fontWeight: '900' }}>Sửa</Text></Pressable><Pressable onPress={() => remove(task)} accessibilityLabel="Xóa công việc" style={{ paddingLeft: 3 }}><Text style={{ color: colors.red, fontSize: 19 }}>×</Text></Pressable></View>
      <Text style={styles.small}>{task.courseName || 'Cá nhân'} · {statusLabels[task.status]} · Ưu tiên {task.priority === 'HIGH' ? 'cao' : task.priority === 'LOW' ? 'thấp' : 'vừa'}</Text>
      {task.description ? <Text style={styles.small} numberOfLines={2}>{task.description}</Text> : null}
      {task.dueDate ? <Text style={{ color: new Date(task.dueDate) < new Date() && task.status !== 'DONE' ? colors.red : colors.muted, fontSize: 12, fontWeight: '700' }}>Hạn · {dateLabel(task.dueDate)}</Text> : null}
      {task.scheduledStart ? <Text style={{ color: '#B4A8FF', fontSize: 12, fontWeight: '700' }}>Tự học · {dateLabel(task.scheduledStart)}{task.scheduledEnd ? ` – ${new Date(task.scheduledEnd).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}</Text> : null}
      {task.reminders?.some((r) => r.isEnabled !== false) ? <Text style={{ color: colors.amber, fontSize: 11 }}>◷ Có nhắc trong ứng dụng</Text> : null}
    </Card>)}

    <Modal visible={modal} transparent animationType="slide" onRequestClose={() => { setModal(false); setPicker(null); }}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#060912AA' }}><View style={{ maxHeight: '92%', backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 18, paddingBottom: Math.max(18, insets.bottom + 12), borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <View style={[styles.row, { marginBottom: 14 }]}><View style={{ flex: 1 }}><Text style={styles.heading}>{editing ? 'Cập nhật công việc' : 'Lên kế hoạch học'}</Text><Text style={styles.small}>Một nơi để theo dõi việc và thời gian dành cho nó.</Text></View><Pressable onPress={() => { setModal(false); setPicker(null); }}><Text style={{ color: colors.muted, fontSize: 25 }}>×</Text></Pressable></View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 13, paddingBottom: 8 }}>
        <Field label="Tên công việc" value={title} onChangeText={setTitle} placeholder="Ví dụ: Ôn chương 2" />
        <Field label="Ghi chú (không bắt buộc)" value={description} onChangeText={setDescription} placeholder="Việc nhỏ cần hoàn thành…" multiline />
        <Text style={styles.label}>Môn học</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}><>{choice('Cá nhân', !courseId, () => setCourseId(null))}{courses.map((course) => choice(`${course.subjectCode ? `${course.subjectCode} · ` : ''}${course.name}`, courseId === course.id, () => setCourseId(course.id)))}</></ScrollView>
        <Text style={styles.label}>Ưu tiên</Text><View style={[styles.row, { justifyContent: 'flex-start' }]}>{priorities.map((item) => choice(item.label, priority === item.value, () => setPriority(item.value)))}</View>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>{dateControl('Hạn hoàn thành', dueDate, 'due', () => setDueDate(null))}{dateControl('Bắt đầu tự học', studyStart, 'start', () => { setStudyStart(null); setStudyEnd(null); })}</View>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>{dateControl('Kết thúc tự học', studyEnd, 'end', () => setStudyEnd(null))}<View style={{ flex: 1, gap: 6 }}><Text style={styles.label}>Thời lượng dự kiến (phút)</Text><TextInput value={minutes} onChangeText={setMinutes} keyboardType="number-pad" style={{ minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.cardRaised, color: colors.ink, paddingHorizontal: 12 }} /></View></View>
        {picker ? <DateTimePicker value={picker.startsWith('due') ? dueDate || initialDate() : picker.startsWith('start') ? studyStart || initialDate() : studyEnd || (studyStart ? new Date(studyStart.getTime() + 60 * 60000) : initialDate())} mode={picker.endsWith('Date') ? 'date' : 'time'} display="default" onChange={(event, value) => { const target = picker; setPicker(null); if (event.type !== 'set' || !value) return; const current = target.startsWith('due') ? dueDate : target.startsWith('start') ? studyStart : studyEnd; const next = new Date(current || initialDate()); if (target.endsWith('Date')) next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate()); else next.setHours(value.getHours(), value.getMinutes(), 0, 0); if (target.startsWith('due')) setDueDate(next); if (target.startsWith('start')) { setStudyStart(next); if (studyEnd && studyEnd <= next) setStudyEnd(new Date(next.getTime() + 60 * 60000)); } if (target.startsWith('end')) setStudyEnd(next); }} /> : null}
        <Text style={styles.label}>Nhắc hạn</Text><View style={[styles.row, { justifyContent: 'flex-start', flexWrap: 'wrap' }]}>{reminderOptions.map((item) => choice(item.label, reminder === item.value, () => setReminder(item.value)))}</View>{reminder ? <Text style={styles.small}>Lưu nhắc trong hệ thống ({reminder === 120 ? '2 giờ' : '1 ngày'} trước hạn). Thông báo đẩy khi đóng app phụ thuộc dịch vụ gửi thông báo.</Text> : null}
        <Button title={editing ? 'Lưu thay đổi' : 'Tạo kế hoạch'} onPress={() => void save()} loading={saving} />
      </ScrollView>
    </View></View></Modal>
  </Page>;
}
