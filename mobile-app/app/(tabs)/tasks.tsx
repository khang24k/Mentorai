import { useCallback, useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import api, { errorMessage } from '../../src/api/client';
import { TaskFormModal } from '../../src/components/tasks/TaskFormModal';
import { TaskRemindersModal } from '../../src/components/tasks/TaskRemindersModal';
import type { AcademicCourse, TaskItem, TaskPriority, TaskStatus } from '../../src/types';
import {
  Badge,
  Button,
  Card,
  EmptyBox,
  FilterChip,
  ModalSheet,
  Page,
  SegmentedControl,
  Title,
  colors,
  styles,
} from '../../src/ui';
import { normalizeSearchText } from '../../src/utils/dates';
import { syncTaskReminderNotifications } from '../../src/notifications/taskNotifications';

type ViewTab = 'kanban' | 'list';
type SortOption = 'default' | 'dueDate' | 'priority';
type FilterSheet = 'priority' | 'course' | null;

const STATUS_META: Record<TaskStatus, { label: string; tone: 'slate' | 'sky' | 'green' }> = {
  TODO: { label: 'Cần làm', tone: 'slate' },
  IN_PROGRESS: { label: 'Đang làm', tone: 'sky' },
  DONE: { label: 'Hoàn thành', tone: 'green' },
};

const PRIORITY_META: Record<TaskPriority, { label: string; tone: 'slate' | 'amber' | 'red' }> = {
  LOW: { label: 'Thấp', tone: 'slate' },
  MEDIUM: { label: 'Trung bình', tone: 'amber' },
  HIGH: { label: 'Cao', tone: 'red' },
};

const PRIORITY_RANK: Record<TaskPriority, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };

const getClosestTaskTimeMeta = (
  task: Pick<TaskItem, 'scheduledStart' | 'dueDate'>,
  nowMs: number
): { distance: number; isUpcoming: boolean; timestamp: number } => {
  const candidates: number[] = [];
  if (task.scheduledStart) {
    const ms = new Date(task.scheduledStart).getTime();
    if (Number.isFinite(ms)) candidates.push(ms);
  }
  if (task.dueDate) {
    const ms = new Date(task.dueDate).getTime();
    if (Number.isFinite(ms)) candidates.push(ms);
  }

  if (candidates.length === 0) {
    return {
      distance: Number.POSITIVE_INFINITY,
      isUpcoming: false,
      timestamp: Number.POSITIVE_INFINITY,
    };
  }

  let bestTimestamp = candidates[0];
  let bestDistance = Math.abs(bestTimestamp - nowMs);
  let bestUpcoming = bestTimestamp >= nowMs;

  for (let i = 1; i < candidates.length; i++) {
    const ts = candidates[i];
    const dist = Math.abs(ts - nowMs);
    const upcoming = ts >= nowMs;
    if (dist < bestDistance || (dist === bestDistance && upcoming && !bestUpcoming)) {
      bestTimestamp = ts;
      bestDistance = dist;
      bestUpcoming = upcoming;
    }
  }

  return {
    distance: bestDistance,
    isUpcoming: bestUpcoming,
    timestamp: bestTimestamp,
  };
};

const compareTasksByClosestTime = (a: TaskItem, b: TaskItem, nowMs: number): number => {
  const metaA = getClosestTaskTimeMeta(a, nowMs);
  const metaB = getClosestTaskTimeMeta(b, nowMs);

  if (metaA.distance !== metaB.distance) {
    return metaA.distance - metaB.distance;
  }
  if (metaA.isUpcoming !== metaB.isUpcoming) {
    return metaA.isUpcoming ? -1 : 1;
  }
  if (metaA.timestamp !== metaB.timestamp) {
    return metaA.timestamp - metaB.timestamp;
  }

  const priorityDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
  if (priorityDiff !== 0) return priorityDiff;

  const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
  const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
  return createdB - createdA;
};

const formatDateTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '';

const filterButtonStyle = (selected: boolean) => ({
  flex: 1 as const,
  minWidth: 0,
  minHeight: 42,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 7,
  paddingHorizontal: 11,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: selected ? colors.skyBorder : colors.line,
  backgroundColor: selected ? colors.primaryLight : colors.card,
});

const filterButtonTextStyle = (selected: boolean) => ({
  flex: 1,
  minWidth: 0,
  fontSize: 12,
  fontWeight: '600' as const,
  color: selected ? colors.primaryDeep : colors.inkSub,
});

const filterOptionStyle = (selected: boolean) => ({
  minHeight: 44,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  justifyContent: 'space-between' as const,
  gap: 12,
  paddingHorizontal: 12,
  paddingVertical: 9,
  borderRadius: 11,
  borderWidth: 1,
  borderColor: selected ? colors.skyBorder : colors.line,
  backgroundColor: selected ? colors.primaryLight : colors.card,
});

const filterOptionTextStyle = (selected: boolean) => ({
  fontSize: 13,
  fontWeight: selected ? '700' as const : '500' as const,
  color: selected ? colors.primaryDeep : colors.inkSub,
});

export default function TasksScreen() {
  const { scheduleDate, taskId: notificationTaskId } = useLocalSearchParams<{
    scheduleDate?: string;
    taskId?: string;
  }>();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState<ViewTab>('kanban');
  const [kanbanStatus, setKanbanStatus] = useState<TaskStatus>('TODO');
  const [listStatusFilter, setListStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [filterPriority, setFilterPriority] = useState<'ALL' | TaskPriority>('ALL');
  const [filterCourseId, setFilterCourseId] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [query, setQuery] = useState('');
  const [filterSheet, setFilterSheet] = useState<FilterSheet>(null);
  const [courseQuery, setCourseQuery] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [reminderTaskId, setReminderTaskId] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [taskResult, courseResult] = await Promise.allSettled([
        api.get<TaskItem[]>('/tasks'),
        api.get<AcademicCourse[]>('/academic/courses'),
      ]);
      if (taskResult.status === 'fulfilled') {
        const nextTasks = Array.isArray(taskResult.value?.data) ? taskResult.value.data : [];
        setTasks(nextTasks);
        void syncTaskReminderNotifications(nextTasks);
      } else {
        setError(errorMessage(taskResult.reason));
      }
      if (courseResult.status === 'fulfilled') {
        setCourses(Array.isArray(courseResult.value?.data) ? courseResult.value.data : []);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  useEffect(() => {
    if (typeof notificationTaskId !== 'string' || loading) return;
    if (tasks.some((task) => task.id === notificationTaskId)) {
      setReminderTaskId(notificationTaskId);
      router.setParams({ taskId: undefined });
    }
  }, [notificationTaskId, loading, tasks]);

  const normalizedQuery = normalizeSearchText(query);

  const filteredTasks = useMemo(() => {
    const nowMs = Date.now();
    const matched = tasks.filter((task) => {
      if (filterCourseId && task.courseId !== filterCourseId) return false;
      if (filterPriority !== 'ALL' && task.priority !== filterPriority) return false;
      if (activeTab === 'list' && listStatusFilter !== 'ALL' && task.status !== listStatusFilter) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = normalizeSearchText(
          `${task.title} ${task.description || ''} ${task.courseName || ''}`
        );
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });

    if (sortBy === 'dueDate') {
      return [...matched].sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return compareTasksByClosestTime(a, b, nowMs);
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        const diff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        return diff !== 0 ? diff : compareTasksByClosestTime(a, b, nowMs);
      });
    }
    if (sortBy === 'priority') {
      return [...matched].sort((a, b) => {
        const diff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        return diff !== 0 ? diff : compareTasksByClosestTime(a, b, nowMs);
      });
    }
    return [...matched].sort((a, b) => compareTasksByClosestTime(a, b, nowMs));
  }, [tasks, filterCourseId, filterPriority, activeTab, listStatusFilter, normalizedQuery, sortBy]);

  const counts = useMemo(
    () => ({
      TODO: filteredTasks.filter((t) => t.status === 'TODO').length,
      IN_PROGRESS: filteredTasks.filter((t) => t.status === 'IN_PROGRESS').length,
      DONE: filteredTasks.filter((t) => t.status === 'DONE').length,
    }),
    [filteredTasks]
  );

  const visibleTasks = useMemo(() => {
    if (activeTab === 'kanban') {
      return filteredTasks.filter((t) => t.status === kanbanStatus);
    }
    return filteredTasks;
  }, [activeTab, filteredTasks, kanbanStatus]);

  const reminderTask = useMemo(
    () => tasks.find((t) => t.id === reminderTaskId) || null,
    [tasks, reminderTaskId]
  );
  const selectedCourseName = courses.find((course) => course.id === filterCourseId)?.name;
  const filteredCourses = useMemo(() => {
    const normalized = normalizeSearchText(courseQuery);
    return normalized
      ? courses.filter((course) => normalizeSearchText(course.name).includes(normalized))
      : courses;
  }, [courses, courseQuery]);

  const changeStatus = async (task: TaskItem, nextStatus: TaskStatus) => {
    if (task.status === nextStatus) return;
    setTasks((prev) => prev.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)));
    try {
      await api.patch(`/tasks/${task.id}/status`, { status: nextStatus });
      await load(true);
    } catch (err) {
      Alert.alert('Không cập nhật được trạng thái', errorMessage(err));
      await load(true);
    }
  };

  const confirmDelete = (task: TaskItem) => {
    Alert.alert('Xóa nhiệm vụ này?', `${task.title} và các nhắc nhở đi kèm sẽ bị xóa.`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/tasks/${task.id}`);
            const remainingTasks = tasks.filter((item) => item.id !== task.id);
            setTasks(remainingTasks);
            void syncTaskReminderNotifications(remainingTasks);
          } catch (err) {
            Alert.alert('Không xóa được nhiệm vụ', errorMessage(err));
          }
        },
      },
    ]);
  };

  const openCreate = () => {
    setEditingTask(null);
    setFormOpen(true);
  };

  const openEdit = (task: TaskItem) => {
    setEditingTask(task);
    setFormOpen(true);
  };

  return (
    <Page refreshing={refreshing} onRefresh={() => void load(true)}>
      <View style={styles.row}>
        <Title
          style={{ flex: 1 }}
          subtitle={`${tasks.filter((t) => t.status !== 'DONE').length} việc chưa hoàn thành.`}
        >
          Nhiệm vụ
        </Title>
        <Button title="Tạo" icon="plus" size="sm" onPress={openCreate} />
      </View>

      <SegmentedControl
        items={[
          { id: 'kanban', label: 'Bảng tiến độ', icon: 'columns' },
          { id: 'list', label: 'Danh sách', icon: 'list' },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 12,
          paddingHorizontal: 12,
          minHeight: 44,
        }}
      >
        <Feather name="search" size={16} color={colors.placeholder} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Tìm theo tên nhiệm vụ hoặc môn học..."
          placeholderTextColor={colors.placeholder}
          returnKeyType="search"
          style={{ flex: 1, fontSize: 13, color: colors.ink }}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Feather name="x" size={16} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Lọc theo ưu tiên: ${filterPriority === 'ALL' ? 'Mọi ưu tiên' : PRIORITY_META[filterPriority].label}`}
          onPress={() => setFilterSheet('priority')}
          style={filterButtonStyle(filterPriority !== 'ALL')}
        >
          <Feather name="flag" size={15} color={filterPriority !== 'ALL' ? colors.primary : colors.muted} />
          <Text numberOfLines={1} style={filterButtonTextStyle(filterPriority !== 'ALL')}>
            {filterPriority === 'ALL' ? 'Mọi ưu tiên' : PRIORITY_META[filterPriority].label}
          </Text>
          <Feather name="chevron-down" size={15} color={colors.muted} />
        </Pressable>
        {courses.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Lọc theo môn học: ${selectedCourseName || 'Tất cả môn'}`}
            onPress={() => {
              setCourseQuery('');
              setFilterSheet('course');
            }}
            style={filterButtonStyle(Boolean(filterCourseId))}
          >
            <Feather name="book-open" size={15} color={filterCourseId ? colors.primary : colors.muted} />
            <Text numberOfLines={1} style={filterButtonTextStyle(Boolean(filterCourseId))}>
              {selectedCourseName || 'Tất cả môn'}
            </Text>
            <Feather name="chevron-down" size={15} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ModalSheet
        visible={filterSheet === 'priority'}
        title="Lọc theo ưu tiên"
        subtitle="Áp dụng cho danh sách nhiệm vụ bên dưới"
        onClose={() => setFilterSheet(null)}
      >
        {([
          { value: 'ALL' as const, label: 'Mọi ưu tiên' },
          ...(['HIGH', 'MEDIUM', 'LOW'] as const).map((value) => ({
            value,
            label: `Ưu tiên ${PRIORITY_META[value].label.toLowerCase()}`,
          })),
        ]).map((option) => {
          const selected = filterPriority === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => {
                setFilterPriority(option.value);
                setFilterSheet(null);
              }}
              style={filterOptionStyle(selected)}
            >
              <Text style={filterOptionTextStyle(selected)}>{option.label}</Text>
              {selected ? <Feather name="check" size={17} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSub, marginTop: 6 }}>
          Sắp xếp nhiệm vụ
        </Text>
        {([
          { value: 'default' as const, label: 'Gần hiện tại nhất' },
          { value: 'dueDate' as const, label: 'Hạn chót gần nhất' },
          { value: 'priority' as const, label: 'Ưu tiên cao trước' },
        ]).map((option) => {
          const selected = sortBy === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setSortBy(option.value)}
              style={filterOptionStyle(selected)}
            >
              <Text style={filterOptionTextStyle(selected)}>{option.label}</Text>
              {selected ? <Feather name="check" size={17} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
      </ModalSheet>

      <ModalSheet
        visible={filterSheet === 'course'}
        title="Lọc theo môn học"
        subtitle={`${courses.length} môn học · chọn một môn để lọc nhiệm vụ`}
        onClose={() => setFilterSheet(null)}
      >
        <View style={{
          flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card,
          borderWidth: 1, borderColor: colors.lineInput, borderRadius: 12, minHeight: 42, paddingHorizontal: 12,
        }}>
          <Feather name="search" size={15} color={colors.placeholder} />
          <TextInput
            value={courseQuery}
            onChangeText={setCourseQuery}
            placeholder="Tìm môn học..."
            placeholderTextColor={colors.placeholder}
            returnKeyType="search"
            style={{ flex: 1, fontSize: 13, color: colors.ink, paddingVertical: 9 }}
          />
          {courseQuery ? (
            <Pressable onPress={() => setCourseQuery('')} hitSlop={8} accessibilityLabel="Xóa tìm kiếm môn học">
              <Feather name="x" size={15} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {[
          { id: '', name: 'Tất cả môn' },
          ...filteredCourses.map((course) => ({ id: course.id, name: course.name })),
        ].map((option) => {
          const selected = filterCourseId === option.id;
          return (
            <Pressable
              key={option.id || 'all-courses'}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => {
                setFilterCourseId(option.id);
                setFilterSheet(null);
              }}
              style={filterOptionStyle(selected)}
            >
              <Text numberOfLines={2} style={[filterOptionTextStyle(selected), { flex: 1 }]}>{option.name}</Text>
              {selected ? <Feather name="check" size={17} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
        {filteredCourses.length === 0 ? (
          <Text style={styles.small}>Không tìm thấy môn học phù hợp.</Text>
        ) : null}
      </ModalSheet>

      {activeTab === 'kanban' ? (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {(['TODO', 'IN_PROGRESS', 'DONE'] as const).map((st) => {
            const active = kanbanStatus === st;
            return (
              <Pressable
                key={st}
                onPress={() => setKanbanStatus(st)}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  paddingHorizontal: 8,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: active ? colors.skyBorder : colors.line,
                  backgroundColor: active ? colors.primaryLight : colors.card,
                  alignItems: 'center',
                }}
              >
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 12,
                    fontWeight: active ? '700' : '600',
                    color: active ? colors.primaryDeep : colors.inkSub,
                  }}
                >
                  {STATUS_META[st].label} ({counts[st]})
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
          <FilterChip
            label={`Tất cả (${filteredTasks.length})`}
            selected={listStatusFilter === 'ALL'}
            onPress={() => setListStatusFilter('ALL')}
          />
          {(['TODO', 'IN_PROGRESS', 'DONE'] as const).map((st) => (
            <FilterChip
              key={st}
              label={`${STATUS_META[st].label} (${counts[st]})`}
              selected={listStatusFilter === st}
              onPress={() => setListStatusFilter(st)}
            />
          ))}
        </ScrollView>
      )}

      {loading ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.small}>Đang tải nhiệm vụ...</Text>
        </Card>
      ) : error ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Thử lại" size="sm" variant="secondary" onPress={() => void load(false)} />
        </Card>
      ) : visibleTasks.length === 0 ? (
        <EmptyBox
          icon="check-square"
          title={query ? 'Không tìm thấy nhiệm vụ' : 'Chưa có nhiệm vụ nào'}
          description={
            query
              ? 'Thử từ khóa khác hoặc đặt lại bộ lọc.'
              : 'Tạo nhiệm vụ mới, gắn môn học và đặt nhắc nhở khi cần.'
          }
          actionTitle="Tạo nhiệm vụ"
          onAction={openCreate}
        />
      ) : (
        visibleTasks.map((task) => {
          const isDone = task.status === 'DONE';
          const isOverdue = Boolean(task.dueDate && new Date(task.dueDate) < new Date() && !isDone);
          const priorityMeta = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
          const activeReminders = (task.reminders || []).filter((r) => r.isEnabled !== false).length;

          return (
            <Card key={task.id} style={{ gap: 9 }}>
              <View style={styles.row}>
                <Pressable
                  onPress={() => void changeStatus(task, isDone ? 'TODO' : 'DONE')}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isDone }}
                  hitSlop={6}
                >
                  <Feather
                    name={isDone ? 'check-square' : 'square'}
                    size={20}
                    color={isDone ? colors.green : colors.muted}
                  />
                </Pressable>

                <Text
                  style={[
                    styles.heading,
                    {
                      flex: 1,
                      textDecorationLine: isDone ? 'line-through' : 'none',
                      color: isDone ? colors.muted : colors.ink,
                    },
                  ]}
                >
                  {task.title}
                </Text>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => setReminderTaskId(task.id)} hitSlop={6} accessibilityLabel="Nhắc nhở">
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <Feather
                        name="bell"
                        size={16}
                        color={activeReminders > 0 ? colors.amber : colors.muted}
                      />
                      {activeReminders > 0 ? (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.amber }}>
                          {activeReminders}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable onPress={() => openEdit(task)} hitSlop={6} accessibilityLabel="Sửa">
                    <Feather name="edit-2" size={16} color={colors.primary} />
                  </Pressable>
                  <Pressable onPress={() => confirmDelete(task)} hitSlop={6} accessibilityLabel="Xóa">
                    <Feather name="trash-2" size={16} color={colors.red} />
                  </Pressable>
                </View>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Badge label={priorityMeta.label} tone={priorityMeta.tone} />
                {task.courseName ? <Badge label={task.courseName} tone="sky" /> : null}
                {activeTab === 'list' ? (
                  <Badge label={STATUS_META[task.status].label} tone={STATUS_META[task.status].tone} />
                ) : null}
              </View>

              {task.description ? (
                <Text style={styles.small} numberOfLines={2}>
                  {task.description}
                </Text>
              ) : null}

              {(task.dueDate || task.scheduledStart) ? (
                <View style={{ gap: 3 }}>
                  {task.dueDate ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Feather
                        name="clock"
                        size={12}
                        color={isOverdue ? colors.red : colors.muted}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: isOverdue ? colors.red : colors.inkSub,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        Hạn: {formatDateTime(task.dueDate)}
                      </Text>
                    </View>
                  ) : null}
                  {task.scheduledStart ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <Feather name="calendar" size={12} color={colors.indigoText} />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: colors.indigoText,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        Tự học: {formatDateTime(task.scheduledStart)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View
                style={{
                  flexDirection: 'row',
                  gap: 6,
                  paddingTop: 6,
                  borderTopWidth: 1,
                  borderTopColor: colors.lineSubtle,
                }}
              >
                {(['TODO', 'IN_PROGRESS', 'DONE'] as const).map((nextSt) => {
                  const current = task.status === nextSt;
                  return (
                    <Pressable
                      key={nextSt}
                      onPress={() => void changeStatus(task, nextSt)}
                      style={{
                        flex: 1,
                        paddingVertical: 6,
                        borderRadius: 8,
                        alignItems: 'center',
                        backgroundColor: current ? colors.primaryLight : colors.surface,
                        borderWidth: 1,
                        borderColor: current ? colors.skyBorder : colors.lineSubtle,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: current ? '700' : '500',
                          color: current ? colors.primaryDeep : colors.muted,
                        }}
                      >
                        {STATUS_META[nextSt].label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          );
        })
      )}

      <TaskFormModal
        visible={formOpen}
        task={editingTask}
        courses={courses}
        defaultStatus={activeTab === 'kanban' ? kanbanStatus : 'TODO'}
        defaultScheduledDate={typeof scheduleDate === 'string' ? scheduleDate : undefined}
        onClose={() => setFormOpen(false)}
        onSaved={() => load(true)}
      />

      <TaskRemindersModal
        visible={Boolean(reminderTask)}
        task={reminderTask}
        onClose={() => setReminderTaskId(null)}
        onChanged={() => load(true)}
      />
    </Page>
  );
}
