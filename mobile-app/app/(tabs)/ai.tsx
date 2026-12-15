import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Feather } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import api, { aiClient, errorCode, errorMessage } from '../../src/api/client';
import { AiErrorBanner } from '../../src/components/ai/AiErrorBanner';
import { MarkdownMessage } from '../../src/components/ai/MarkdownMessage';
import type {
  AcademicCourse,
  AiAcademicAdvisorResponse,
  AiConversation,
  AiMessage,
  AiProposedTaskItem,
  AiTaskBreakdownResponse,
  CourseMaterialItem,
  TaskPriority,
} from '../../src/types';
import {
  Badge,
  Button,
  Card,
  EmptyBox,
  Field,
  FilterChip,
  SegmentedControl,
  Title,
  colors,
  styles,
} from '../../src/ui';
import { addDays, formatDisplayDate, formatIsoDate, formatTimeHHmm } from '../../src/utils/dates';

type AssistantTab = 'chat' | 'breakdown' | 'advisor';

type BreakdownDraftTask = {
  title: string;
  description: string;
  priority: TaskPriority;
  courseId: string | null;
  courseName: string | null;
  scheduledDate: string;
};

const SUGGESTIONS = [
  'Tuần này mình có những buổi học trên trường nào?',
  'Phân tích kết quả học tập và các môn cần chú ý',
  'Mình còn những nhiệm vụ hoặc hạn chót nào sắp tới?',
  'Tóm tắt các khái niệm trọng tâm trong tài liệu môn học này',
];

const URGENCY_META: Record<'HIGH' | 'MEDIUM' | 'LOW', { label: string; tone: 'red' | 'amber' | 'slate' }> = {
  HIGH: { label: 'Cao', tone: 'red' },
  MEDIUM: { label: 'Trung bình', tone: 'amber' },
  LOW: { label: 'Thấp', tone: 'slate' },
};

const TOOL_LABELS: Record<string, string> = {
  get_student_schedule: 'Thời khóa biểu',
  get_academic_performance: 'Điểm số & Tiến độ',
  get_pending_workload: 'Nhiệm vụ & Deadline',
  search_course_materials: 'Tài liệu môn học',
  search_academic_knowledge: 'Niên giám & Điểm chi tiết',
};

export default function AssistantScreen() {
  const insets = useSafeAreaInsets();
  const { courseId: initialCourseParam } = useLocalSearchParams<{ courseId?: string }>();
  const initialCourseId = typeof initialCourseParam === 'string' ? initialCourseParam : '';

  const [activeTab, setActiveTab] = useState<AssistantTab>('chat');
  const [courses, setCourses] = useState<AcademicCourse[]>([]);

  // Chat state
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState('');
  const [newConvCourseId, setNewConvCourseId] = useState(initialCourseId);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [courseMaterials, setCourseMaterials] = useState<CourseMaterialItem[]>([]);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [loadingChat, setLoadingChat] = useState(true);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatSendError, setChatSendError] = useState<{
    message: string;
    code?: string;
    retryPrompt: string;
  } | null>(null);

  // Breakdown state
  const [goal, setGoal] = useState('');
  const [bdCourseId, setBdCourseId] = useState(initialCourseId);
  const [bdStartDate, setBdStartDate] = useState(() => formatIsoDate(new Date()));
  const [bdTargetDate, setBdTargetDate] = useState(() => formatIsoDate(addDays(new Date(), 7)));
  const [bdContextNotes, setBdContextNotes] = useState('');
  const [bdLoading, setBdLoading] = useState(false);
  const [bdError, setBdError] = useState<{ message: string; code?: string } | null>(null);
  const [bdApplying, setBdApplying] = useState(false);
  const [bdApplied, setBdApplied] = useState(false);
  const [bdResult, setBdResult] = useState<AiTaskBreakdownResponse | null>(null);
  const [bdDraftTasks, setBdDraftTasks] = useState<BreakdownDraftTask[]>([]);
  const [bdIncludeDeadline, setBdIncludeDeadline] = useState(false);
  const [bdDatePickerTarget, setBdDatePickerTarget] = useState<
    { kind: 'start' } | { kind: 'target' } | { kind: 'task'; index: number } | null
  >(null);

  // Advisor state
  const [advQuestion, setAdvQuestion] = useState('');
  const [advTargetCpa, setAdvTargetCpa] = useState('');
  const [advLoading, setAdvLoading] = useState(false);
  const [advError, setAdvError] = useState<{ message: string; code?: string } | null>(null);
  const [advResult, setAdvResult] = useState<AiAcademicAdvisorResponse | null>(null);

  const chatScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );
  const activeCourseIdForDocs = activeConversation?.courseId || newConvCourseId || '';

  const loadInitial = useCallback(async () => {
    setLoadingChat(true);
    setChatError('');
    try {
      const [coursesRes, convRes] = await Promise.allSettled([
        api.get<AcademicCourse[]>('/academic/courses'),
        aiClient.get<AiConversation[]>('/ai/conversations', { params: { limit: 20 } }),
      ]);
      if (coursesRes.status === 'fulfilled') {
        const list = Array.isArray(coursesRes.value?.data) ? coursesRes.value.data : [];
        setCourses(list.slice().sort((a, b) => a.name.localeCompare(b.name, 'vi')));
      }
      if (convRes.status === 'fulfilled') {
        const list = Array.isArray(convRes.value?.data) ? convRes.value.data : [];
        setConversations(list);
        const preferred =
          (initialCourseId ? list.find((c) => c.courseId === initialCourseId) : null) || list[0];
        if (preferred?.id) {
          setSelectedConvId(preferred.id);
          const history = await aiClient.get<{ messages?: AiMessage[] }>(
            `/ai/conversations/${preferred.id}/messages`
          );
          setMessages(Array.isArray(history?.data?.messages) ? history.data.messages : []);
        } else {
          setSelectedConvId('');
          setMessages([]);
        }
      } else {
        setChatError(errorMessage(convRes.reason));
      }
    } finally {
      setLoadingChat(false);
    }
  }, [initialCourseId]);

  useFocusEffect(
    useCallback(() => {
      void loadInitial();
    }, [loadInitial])
  );

  useEffect(() => {
    if (initialCourseId) {
      setNewConvCourseId(initialCourseId);
      setBdCourseId(initialCourseId);
    }
  }, [initialCourseId]);

  useEffect(() => {
    if (!activeCourseIdForDocs) {
      setCourseMaterials([]);
      setSelectedMaterialIds([]);
      return;
    }
    void api
      .get<CourseMaterialItem[]>(`/academic/courses/${activeCourseIdForDocs}/materials`)
      .then((res) => setCourseMaterials(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setCourseMaterials([]));
  }, [activeCourseIdForDocs]);

  useEffect(() => {
    if (activeTab !== 'chat') return;
    const timer = setTimeout(() => {
      chatScrollRef.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [activeTab, messages.length, sending]);

  const selectConversation = async (item: AiConversation) => {
    setSelectedConvId(item.id);
    setLoadingChat(true);
    try {
      const res = await aiClient.get<{ messages?: AiMessage[] }>(
        `/ai/conversations/${item.id}/messages`
      );
      setMessages(Array.isArray(res?.data?.messages) ? res.data.messages : []);
    } catch (err) {
      Alert.alert('Không tải được hội thoại', errorMessage(err));
    } finally {
      setLoadingChat(false);
    }
  };

  const createConversation = async () => {
    const matched = courses.find((c) => c.id === newConvCourseId);
    try {
      const res = await aiClient.post<AiConversation>('/ai/conversations', {
        courseId: newConvCourseId || null,
        courseName: matched?.name || null,
        title: matched ? `Hỏi đáp: ${matched.name}` : 'Cuộc hội thoại mới',
      });
      if (!res?.data?.id) throw new Error('Không tạo được cuộc hội thoại mới.');
      setConversations((prev) => [res.data!, ...prev]);
      setSelectedConvId(res.data.id);
      setMessages([]);
    } catch (err) {
      Alert.alert('Không tạo được hội thoại', errorMessage(err));
    }
  };

  const confirmDeleteConversation = (conv: AiConversation) => {
    Alert.alert('Xóa cuộc hội thoại?', conv.title || 'Cuộc hội thoại', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await aiClient.delete(`/ai/conversations/${conv.id}`);
            setConversations((prev) => {
              const next = prev.filter((c) => c.id !== conv.id);
              if (selectedConvId === conv.id) {
                setSelectedConvId(next[0]?.id || '');
                setMessages([]);
              }
              return next;
            });
          } catch (err) {
            Alert.alert('Không xóa được hội thoại', errorMessage(err));
          }
        },
      },
    ]);
  };

  const sendMessage = async (overrideText?: string) => {
    const content = (overrideText ?? input).trim();
    if (!content || sending) return;
    if (!overrideText) setInput('');
    setSending(true);
    setChatSendError(null);

    try {
      let id = selectedConvId;
      if (!id) {
        const matched = courses.find((c) => c.id === newConvCourseId);
        const created = await aiClient.post<AiConversation>('/ai/conversations', {
          courseId: newConvCourseId || null,
          courseName: matched?.name || null,
          title: content.slice(0, 60),
        });
        if (!created?.data?.id) throw new Error('Không tạo được hội thoại mới.');
        id = created.data.id;
        setSelectedConvId(id);
        setConversations((prev) => [created.data!, ...prev]);
      }

      const res = await aiClient.post<{ userMessage?: AiMessage; assistantMessage?: AiMessage }>(
        `/ai/conversations/${id}/messages`,
        {
          content,
          ...(selectedMaterialIds.length > 0 ? { materialIds: selectedMaterialIds } : {}),
          stream: false,
        }
      );

      const data = res?.data;
      if (data?.assistantMessage) {
        setMessages((prev) => [
          ...prev,
          data.userMessage || { id: `local-${Date.now()}`, role: 'USER', content },
          data.assistantMessage!,
        ]);
      } else {
        const history = await aiClient.get<{ messages?: AiMessage[] }>(
          `/ai/conversations/${id}/messages`
        );
        setMessages(Array.isArray(history?.data?.messages) ? history.data.messages : []);
      }
    } catch (err) {
      const errStatus = (err as { response?: { status?: number } } | null)?.response?.status;
      const errCode = errorCode(err);
      const errMsg = errorMessage(err, 'Không thể xử lý câu hỏi lúc này.');
      const isConvNotFound =
        errStatus === 404 ||
        errCode === 'ERR_AI_CONVERSATION_NOT_FOUND' ||
        /không tìm thấy cuộc hội thoại/i.test(errMsg);
      if (isConvNotFound) {
        setSelectedConvId('');
      }
      setChatSendError({ message: errMsg, code: errCode, retryPrompt: content });
    } finally {
      setSending(false);
    }
  };

  const runTaskBreakdown = async () => {
    if (!goal.trim()) {
      Alert.alert('Thiếu mục tiêu', 'Hãy nhập mục tiêu học tập cần chia nhỏ.');
      return;
    }
    setBdLoading(true);
    setBdApplied(false);
    setBdError(null);
    try {
      const course = courses.find((c) => c.id === bdCourseId);
      const res = await aiClient.post<AiTaskBreakdownResponse>('/ai/task-breakdown', {
        goal: goal.trim(),
        courseId: bdCourseId || null,
        courseName: course?.name || null,
        startDate: bdStartDate,
        targetDate: bdTargetDate,
        contextNotes: bdContextNotes.trim() || undefined,
      });
      const data = res?.data || null;
      setBdResult(data);
      setBdDraftTasks(
        (data?.tasks || []).map((t) => {
          const rawDate = (t.scheduledStart || t.dueDate || bdStartDate).slice(0, 10);
          return {
            title: t.title,
            description: t.description || '',
            priority: (t.priority || 'MEDIUM') as TaskPriority,
            courseId: t.courseId || bdCourseId || null,
            courseName: t.courseName || course?.name || null,
            scheduledDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : bdStartDate,
          };
        })
      );
    } catch (err) {
      setBdError({
        message: errorMessage(err, 'Không thể chia nhỏ mục tiêu học tập lúc này.'),
        code: errorCode(err),
      });
    } finally {
      setBdLoading(false);
    }
  };

  const applyBreakdownTasks = async () => {
    if (!bdResult || bdDraftTasks.length === 0) return;
    setBdApplying(true);
    try {
      const payloadTasks: AiProposedTaskItem[] = bdDraftTasks.map((item, idx) => ({
        courseId: item.courseId,
        courseName: item.courseName,
        title: item.title,
        description: item.description || null,
        status: 'TODO',
        priority: item.priority,
        scheduledStart: item.scheduledDate ? `${item.scheduledDate}T12:00:00+07:00` : null,
        scheduledEnd: null,
        dueDate:
          bdIncludeDeadline && item.scheduledDate ? `${item.scheduledDate}T23:59:00+07:00` : null,
        estimatedMinutes: null,
        source: 'AI_BREAKDOWN',
        sortOrder: idx,
      }));

      const res = await aiClient.post<{ createdCount?: number }>('/ai/task-breakdown/apply', {
        proposalId: bdResult.proposalId,
        source: 'AI_BREAKDOWN',
        tasks: payloadTasks,
      });
      setBdApplied(true);
      Alert.alert(
        'Đã lưu kế hoạch',
        `Đã thêm ${res?.data?.createdCount ?? payloadTasks.length} nhiệm vụ vào danh sách và lịch tổng quan.`
      );
    } catch (err) {
      Alert.alert('Không lưu được nhiệm vụ', errorMessage(err));
    } finally {
      setBdApplying(false);
    }
  };

  const runAdvisor = async () => {
    setAdvLoading(true);
    setAdvError(null);
    try {
      const res = await aiClient.post<AiAcademicAdvisorResponse>('/ai/academic-advisor', {
        focusQuestion: advQuestion.trim() || undefined,
        targetCpa4: advTargetCpa.trim() ? Number(advTargetCpa.trim()) : undefined,
      });
      setAdvResult(res?.data || null);
    } catch (err) {
      setAdvError({
        message: errorMessage(err, 'Không thể phân tích cố vấn học tập lúc này.'),
        code: errorCode(err),
      });
    } finally {
      setAdvLoading(false);
    }
  };

  const handleBreakdownDateChange = (event: DateTimePickerEvent, value?: Date) => {
    const target = bdDatePickerTarget;
    setBdDatePickerTarget(null);
    if (event.type !== 'set' || !value || !target) return;
    const iso = formatIsoDate(value);
    if (target.kind === 'start') setBdStartDate(iso);
    else if (target.kind === 'target') setBdTargetDate(iso);
    else if (target.kind === 'task') {
      const taskIndex = target.index;
      setBdDraftTasks((prev) =>
        prev.map((item, i) => (i === taskIndex ? { ...item, scheduledDate: iso } : item))
      );
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
      >
        <View style={{ paddingHorizontal: 18, paddingTop: 12, gap: 10 }}>
          <View style={styles.row}>
            <Title style={{ flex: 1 }} subtitle="Hỏi đáp môn học, lập kế hoạch và cố vấn tiến độ.">
              Hỏi đáp & Hỗ trợ
            </Title>
            {activeTab === 'chat' ? (
              <Button title="Mới" icon="plus" size="sm" onPress={() => void createConversation()} />
            ) : null}
          </View>

          <SegmentedControl
            items={[
              { id: 'chat', label: 'Hỏi đáp', icon: 'message-square' },
              { id: 'breakdown', label: 'Chia mục tiêu', icon: 'list' },
              { id: 'advisor', label: 'Cố vấn', icon: 'award' },
            ]}
            value={activeTab}
            onChange={setActiveTab}
          />
        </View>

        {activeTab === 'chat' ? (
          <View style={{ flex: 1, paddingHorizontal: 18, paddingTop: 10 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginBottom: 8 }}
              contentContainerStyle={{ gap: 7 }}
            >
              <FilterChip
                label="Tất cả môn"
                selected={!newConvCourseId}
                onPress={() => setNewConvCourseId('')}
              />
              {courses.map((c) => (
                <FilterChip
                  key={c.id}
                  label={c.name}
                  selected={newConvCourseId === c.id}
                  onPress={() => setNewConvCourseId(c.id)}
                />
              ))}
            </ScrollView>

            {conversations.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, marginBottom: 8 }}
                contentContainerStyle={{ gap: 7 }}
              >
                {conversations.map((conv) => {
                  const active = conv.id === selectedConvId;
                  return (
                    <View
                      key={conv.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingLeft: 12,
                        paddingRight: 8,
                        paddingVertical: 7,
                        borderRadius: 11,
                        borderWidth: 1,
                        borderColor: active ? colors.skyBorder : colors.lineInput,
                        backgroundColor: active ? colors.primaryLight : colors.card,
                      }}
                    >
                      <Pressable onPress={() => void selectConversation(conv)}>
                        <Text
                          numberOfLines={1}
                          style={{
                            maxWidth: 150,
                            fontSize: 12,
                            fontWeight: active ? '700' : '600',
                            color: active ? colors.primaryDeep : colors.inkSub,
                          }}
                        >
                          {conv.title || conv.courseName || 'Hội thoại'}
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => confirmDeleteConversation(conv)} hitSlop={6}>
                        <Feather name="x" size={14} color={colors.muted} />
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>
            ) : null}

            {courseMaterials.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, marginBottom: 8 }}
                contentContainerStyle={{ gap: 7 }}
              >
                {courseMaterials.map((mat) => (
                  <FilterChip
                    key={mat.id}
                    label={`Tài liệu: ${mat.title}`}
                    selected={selectedMaterialIds.includes(mat.id)}
                    onPress={() =>
                      setSelectedMaterialIds((prev) =>
                        prev.includes(mat.id)
                          ? prev.filter((item) => item !== mat.id)
                          : [...prev, mat.id]
                      )
                    }
                  />
                ))}
              </ScrollView>
            ) : null}

            <ScrollView
              ref={chatScrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 10, paddingBottom: 14 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {loadingChat ? (
                <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.small}>Đang tải hội thoại...</Text>
                </Card>
              ) : chatError ? (
                <Card>
                  <Text style={styles.error}>{chatError}</Text>
                  <Button
                    title="Thử lại"
                    size="sm"
                    variant="secondary"
                    onPress={() => void loadInitial()}
                  />
                </Card>
              ) : messages.length === 0 ? (
                <Card style={{ gap: 10 }}>
                  <Text style={styles.heading}>Gợi ý câu hỏi nhanh</Text>
                  <View style={{ gap: 7 }}>
                    {SUGGESTIONS.map((item) => (
                      <Pressable
                        key={item}
                        onPress={() => void sendMessage(item)}
                        style={{
                          padding: 11,
                          borderRadius: 11,
                          backgroundColor: colors.skySoft,
                          borderWidth: 1,
                          borderColor: colors.skyBorder,
                        }}
                      >
                        <Text style={{ fontSize: 13, color: colors.primaryDeep, fontWeight: '500' }}>
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </Card>
              ) : (
                messages.map((m) => {
                  const isUser = m.role === 'USER';

                  if (isUser) {
                    return (
                      <View
                        key={m.id}
                        style={{
                          alignSelf: 'flex-end',
                          maxWidth: '86%',
                          backgroundColor: colors.primary,
                          borderColor: colors.primary,
                          borderWidth: 1,
                          borderRadius: 16,
                          borderBottomRightRadius: 6,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                        }}
                      >
                        <Text
                          selectable
                          style={{
                            color: '#FFFFFF',
                            fontSize: 14,
                            lineHeight: 20,
                          }}
                        >
                          {m.content}
                        </Text>
                      </View>
                    );
                  }

                  return (
                    <View
                      key={m.id}
                      style={{
                        alignSelf: 'stretch',
                        backgroundColor: colors.card,
                        borderColor: colors.line,
                        borderWidth: 1,
                        borderRadius: 16,
                        borderBottomLeftRadius: 6,
                        padding: 14,
                        gap: 10,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                          <View
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 8,
                              backgroundColor: colors.skySoft,
                              borderWidth: 1,
                              borderColor: colors.skyBorder,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Feather name="cpu" size={13} color={colors.primary} />
                          </View>
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: colors.primaryDeep,
                            }}
                          >
                            Trợ lý AI
                          </Text>
                        </View>
                        {m.createdAt ? (
                          <Text
                            style={{
                              fontSize: 11,
                              color: colors.muted,
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {formatTimeHHmm(m.createdAt)}
                          </Text>
                        ) : null}
                      </View>

                      <MarkdownMessage content={m.content} />

                      {m.toolCalls && m.toolCalls.length > 0 ? (
                        <View
                          style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 5,
                            paddingTop: 8,
                            borderTopWidth: 1,
                            borderTopColor: colors.lineSubtle,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '600',
                              color: colors.muted,
                              marginRight: 2,
                            }}
                          >
                            Đã tra cứu:
                          </Text>
                          {m.toolCalls.map((tc, idx) => (
                            <Badge
                              key={`${tc.name}-${idx}`}
                              label={TOOL_LABELS[tc.name] || tc.name}
                              tone="slate"
                            />
                          ))}
                        </View>
                      ) : null}

                      {m.citations && m.citations.length > 0 ? (
                        <View
                          style={{
                            gap: 6,
                            paddingTop: 8,
                            borderTopWidth: 1,
                            borderTopColor: colors.lineSubtle,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '700',
                              color: colors.primaryDeep,
                            }}
                          >
                            Nguồn trích dẫn
                          </Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                            {m.citations.map((c, idx) => (
                              <Badge
                                key={`${c.materialId}-${idx}`}
                                label={c.title}
                                tone="sky"
                              />
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}

              {sending ? (
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.small}>Đang xử lý câu trả lời...</Text>
                </Card>
              ) : null}

              {chatSendError && !sending ? (
                <AiErrorBanner
                  title="Không nhận được phản hồi từ AI"
                  code={chatSendError.code}
                  message={chatSendError.message}
                  onRetry={() => void sendMessage(chatSendError.retryPrompt)}
                  onDismiss={() => setChatSendError(null)}
                />
              ) : null}
            </ScrollView>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 8,
                paddingTop: 8,
                paddingBottom: Math.max(10, insets.bottom + 6),
              }}
            >
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder="Nhập câu hỏi về lịch học, môn học..."
                placeholderTextColor={colors.placeholder}
                multiline
                style={{
                  flex: 1,
                  minHeight: 44,
                  maxHeight: 110,
                  borderWidth: 1,
                  borderColor: colors.lineInput,
                  borderRadius: 14,
                  backgroundColor: colors.card,
                  paddingHorizontal: 13,
                  paddingVertical: 10,
                  fontSize: 14,
                  color: colors.ink,
                }}
              />
              <Pressable
                disabled={sending || !input.trim()}
                onPress={() => void sendMessage()}
                accessibilityRole="button"
                accessibilityLabel="Gửi"
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  backgroundColor: colors.primary,
                  opacity: sending || !input.trim() ? 0.5 : 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name="send" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        ) : activeTab === 'breakdown' ? (
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 18,
              paddingTop: 12,
              paddingBottom: Math.max(28, insets.bottom + 20),
              gap: 14,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Card>
              <Text style={styles.heading}>Chia nhỏ mục tiêu thành nhiệm vụ</Text>
              <Field
                label="Mục tiêu học tập *"
                value={goal}
                onChangeText={setGoal}
                placeholder="Ví dụ: Ôn thi cuối kỳ môn Cơ sở dữ liệu"
                autoCapitalize="sentences"
              />

              <View style={{ gap: 6 }}>
                <Text style={styles.label}>Gắn môn học (tùy chọn)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
                  <FilterChip
                    label="Tổng quát"
                    selected={!bdCourseId}
                    onPress={() => setBdCourseId('')}
                  />
                  {courses.map((c) => (
                    <FilterChip
                      key={c.id}
                      label={c.name}
                      selected={bdCourseId === c.id}
                      onPress={() => setBdCourseId(c.id)}
                    />
                  ))}
                </ScrollView>
              </View>

              <View style={styles.row}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.label}>Ngày bắt đầu</Text>
                  <Pressable
                    onPress={() => setBdDatePickerTarget({ kind: 'start' })}
                    style={{
                      minHeight: 42,
                      borderRadius: 11,
                      borderWidth: 1,
                      borderColor: colors.lineInput,
                      backgroundColor: colors.surface,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] }}>
                      {formatDisplayDate(bdStartDate)}
                    </Text>
                  </Pressable>
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.label}>Ngày mục tiêu</Text>
                  <Pressable
                    onPress={() => setBdDatePickerTarget({ kind: 'target' })}
                    style={{
                      minHeight: 42,
                      borderRadius: 11,
                      borderWidth: 1,
                      borderColor: colors.lineInput,
                      backgroundColor: colors.surface,
                      paddingHorizontal: 12,
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] }}>
                      {formatDisplayDate(bdTargetDate)}
                    </Text>
                  </Pressable>
                </View>
              </View>

              <Field
                label="Ghi chú thêm (tùy chọn)"
                value={bdContextNotes}
                onChangeText={setBdContextNotes}
                placeholder="Số giờ rảnh mỗi ngày, nội dung trọng tâm..."
                multiline
                autoCapitalize="sentences"
              />

              <Button
                title="Tạo kế hoạch"
                icon="sliders"
                loading={bdLoading}
                onPress={() => void runTaskBreakdown()}
              />
            </Card>

            {bdError ? (
              <AiErrorBanner
                title="Không thể tạo kế hoạch từ AI"
                code={bdError.code}
                message={bdError.message}
                onRetry={() => void runTaskBreakdown()}
                onDismiss={() => setBdError(null)}
              />
            ) : null}

            {bdDatePickerTarget ? (
              <DateTimePicker
                value={
                  new Date(
                    bdDatePickerTarget.kind === 'start'
                      ? bdStartDate
                      : bdDatePickerTarget.kind === 'target'
                        ? bdTargetDate
                        : bdDatePickerTarget.kind === 'task'
                          ? bdDraftTasks[bdDatePickerTarget.index]?.scheduledDate || bdStartDate
                          : bdStartDate
                  )
                }
                mode="date"
                display="default"
                onChange={handleBreakdownDateChange}
              />
            ) : null}

            {bdResult ? (
              <Card style={{ gap: 10 }}>
                <Text style={styles.heading}>Đề xuất kế hoạch ({bdDraftTasks.length} nhiệm vụ)</Text>
                <Text style={styles.small}>{bdResult.strategySummary}</Text>

                {bdDraftTasks.map((item, idx) => (
                  <View
                    key={`${item.title}-${idx}`}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.line,
                      gap: 6,
                    }}
                  >
                    <View style={styles.row}>
                      <Text style={[styles.heading, { flex: 1 }]}>{item.title}</Text>
                      <Pressable
                        onPress={() =>
                          setBdDraftTasks((prev) => prev.filter((_, i) => i !== idx))
                        }
                        hitSlop={8}
                      >
                        <Feather name="trash-2" size={15} color={colors.red} />
                      </Pressable>
                    </View>
                    {item.description ? <Text style={styles.small}>{item.description}</Text> : null}
                    <View style={styles.row}>
                      <Badge label={item.priority} tone={item.priority === 'HIGH' ? 'red' : item.priority === 'LOW' ? 'slate' : 'amber'} />
                      <Pressable
                        onPress={() => setBdDatePickerTarget({ kind: 'task', index: idx })}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 8,
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.lineInput,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary, fontVariant: ['tabular-nums'] }}>
                          Ngày: {formatDisplayDate(item.scheduledDate)}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

                <Pressable
                  onPress={() => setBdIncludeDeadline((v) => !v)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                >
                  <Feather
                    name={bdIncludeDeadline ? 'check-square' : 'square'}
                    size={18}
                    color={bdIncludeDeadline ? colors.primary : colors.muted}
                  />
                  <Text style={styles.small}>Đặt hạn chót cuối ngày (23:59) cho từng nhiệm vụ</Text>
                </Pressable>

                <Button
                  title={bdApplied ? 'Đã lưu vào Nhiệm vụ' : 'Lưu vào danh sách nhiệm vụ'}
                  icon="check"
                  loading={bdApplying}
                  disabled={bdApplied || bdDraftTasks.length === 0}
                  onPress={() => void applyBreakdownTasks()}
                />
              </Card>
            ) : null}
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: 18,
              paddingTop: 12,
              paddingBottom: Math.max(28, insets.bottom + 20),
              gap: 14,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Card>
              <Text style={styles.heading}>Phân tích & Cố vấn học tập</Text>
              <Field
                label="Câu hỏi trọng tâm (tùy chọn)"
                value={advQuestion}
                onChangeText={setAdvQuestion}
                placeholder="VD: Mình cần cải thiện những môn nào để đạt bằng giỏi?"
                multiline
                autoCapitalize="sentences"
              />
              <Field
                label="Mục tiêu CPA hệ 4 (tùy chọn)"
                value={advTargetCpa}
                onChangeText={setAdvTargetCpa}
                placeholder="VD: 3.2"
                keyboardType="decimal-pad"
              />
              <Button
                title="Phân tích kết quả học tập"
                icon="bar-chart-2"
                loading={advLoading}
                onPress={() => void runAdvisor()}
              />
            </Card>

            {advError ? (
              <AiErrorBanner
                title="Không thể phân tích cố vấn học tập"
                code={advError.code}
                message={advError.message}
                onRetry={() => void runAdvisor()}
                onDismiss={() => setAdvError(null)}
              />
            ) : null}

            {!advResult ? (
              <EmptyBox
                icon="award"
                title="Chưa có báo cáo phân tích"
                description="Nhấn phân tích để xem tổng quan CPA, tín chỉ, rủi ro học phần và đề xuất hành động."
              />
            ) : (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    {
                      label: 'CPA hệ 4',
                      value: advResult.snapshot.overall.cpa4?.toFixed(2) ?? '—',
                    },
                    {
                      label: 'Tín chỉ tích lũy',
                      value: `${advResult.snapshot.overall.accumulatedCredits}/${advResult.snapshot.overall.totalRequiredCredits}`,
                    },
                    {
                      label: 'Hoàn thành',
                      value: `${advResult.snapshot.overall.completionPercentage}%`,
                    },
                    {
                      label: 'Việc quá hạn',
                      value: advResult.snapshot.workloadSummary?.overdueCount ?? 0,
                    },
                  ].map((metric) => (
                    <Card
                      key={metric.label}
                      style={{ width: '48%', flexGrow: 1, padding: 12, gap: 3 }}
                    >
                      <Text style={styles.small}>{metric.label}</Text>
                      <Text
                        style={{
                          fontSize: 18,
                          fontWeight: '700',
                          color: colors.ink,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {String(metric.value)}
                      </Text>
                    </Card>
                  ))}
                </View>

                <Card style={{ gap: 8 }}>
                  <Text style={styles.heading}>Đánh giá tổng quan</Text>
                  <Text style={{ fontSize: 13, color: colors.inkBody, lineHeight: 20 }}>
                    {advResult.advice.overallAssessment}
                  </Text>
                </Card>

                {advResult.advice.strengths.length > 0 ? (
                  <Card style={{ backgroundColor: colors.greenSoft, borderColor: colors.greenBorder, gap: 6 }}>
                    <Text style={[styles.heading, { color: colors.green }]}>Điểm mạnh</Text>
                    {advResult.advice.strengths.map((s, idx) => (
                      <Text key={idx} style={{ fontSize: 13, color: colors.inkBody, lineHeight: 19 }}>
                        • {s}
                      </Text>
                    ))}
                  </Card>
                ) : null}

                {advResult.advice.risks.length > 0 ? (
                  <Card style={{ backgroundColor: colors.amberSoft, borderColor: colors.amberBorder, gap: 6 }}>
                    <Text style={[styles.heading, { color: colors.amber }]}>Lưu ý & Rủi ro</Text>
                    {advResult.advice.risks.map((r, idx) => (
                      <Text key={idx} style={{ fontSize: 13, color: colors.inkBody, lineHeight: 19 }}>
                        • {r}
                      </Text>
                    ))}
                  </Card>
                ) : null}

                {advResult.advice.prioritizedActions.length > 0 ? (
                  <Card style={{ gap: 8 }}>
                    <Text style={styles.heading}>Hành động ưu tiên</Text>
                    {advResult.advice.prioritizedActions.map((act, idx) => {
                      const meta = URGENCY_META[act.urgency] || URGENCY_META.MEDIUM;
                      return (
                        <View
                          key={idx}
                          style={{
                            padding: 11,
                            borderRadius: 12,
                            backgroundColor: colors.surface,
                            borderWidth: 1,
                            borderColor: colors.line,
                            gap: 4,
                          }}
                        >
                          <View style={styles.row}>
                            <Text style={[styles.heading, { flex: 1, fontSize: 14 }]}>
                              {act.title}
                            </Text>
                            <Badge label={meta.label} tone={meta.tone} />
                          </View>
                          <Text style={styles.small}>{act.detail}</Text>
                        </View>
                      );
                    })}
                  </Card>
                ) : null}

                {advResult.advice.studyRecommendations.length > 0 ? (
                  <Card style={{ gap: 6 }}>
                    <Text style={styles.heading}>Khuyến nghị học tập</Text>
                    {advResult.advice.studyRecommendations.map((rec, idx) => (
                      <Text key={idx} style={{ fontSize: 13, color: colors.inkBody, lineHeight: 19 }}>
                        • {rec}
                      </Text>
                    ))}
                  </Card>
                ) : null}
              </>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
