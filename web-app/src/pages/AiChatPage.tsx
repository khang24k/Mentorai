import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  FileText,
  GraduationCap,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Link, useSearchParams } from 'react-router-dom';
import { academicApi } from '../api/academicApi';
import { aiApi } from '../api/aiApi';
import { Button } from '../components/common/Button';
import { AiErrorBanner } from '../components/ai/AiErrorBanner';
import { MarkdownMessage } from '../components/ai/MarkdownMessage';
import { AppLayout } from '../components/layout/AppLayout';
import { PRIORITY_META } from '../components/tasks/TaskCard';
import type {
  AcademicCourse,
  AiAcademicAdvisorResponse,
  AiCitationSource,
  AiConversation,
  AiMessage,
  AiProposedTaskItem,
  AiTaskBreakdownResponse,
  CourseMaterialItem,
  TaskPriority,
} from '../types';
import { getApiErrorMessage } from '../utils/errorHandler';

type AiTab = 'chat' | 'breakdown' | 'advisor';

interface BreakdownDraftTask {
  title: string;
  description: string;
  priority: TaskPriority;
  courseId: string | null;
  courseName: string | null;
  scheduledDate: string;
}

const CHAT_SUGGESTIONS = [
  'Tuần này mình có những buổi học trên trường nào?',
  'Phân tích giúp mình kết quả học tập và các môn cần lưu ý',
  'Mình còn những nhiệm vụ hoặc deadline nào sắp tới?',
  'Tóm tắt các khái niệm trọng tâm trong tài liệu môn học này',
];

const URGENCY_LABELS: Record<'HIGH' | 'MEDIUM' | 'LOW', string> = {
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};

const TOOL_LABELS: Record<string, string> = {
  get_student_schedule: 'Thời khóa biểu',
  get_academic_performance: 'Điểm số & Tiến độ',
  get_pending_workload: 'Nhiệm vụ & Deadline',
  search_course_materials: 'Tài liệu môn học',
  search_academic_knowledge: 'Niên giám & Điểm chi tiết',
};

export const AiChatPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as AiTab) || 'chat';
  const initialCourseId = searchParams.get('courseId') || '';

  const [activeTab, setActiveTab] = useState<AiTab>(
    ['chat', 'breakdown', 'advisor'].includes(initialTab) ? initialTab : 'chat'
  );
  const [courses, setCourses] = useState<AcademicCourse[]>([]);

  // Chat & RAG state
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [newConvCourseId, setNewConvCourseId] = useState<string>(initialCourseId);
  const [courseMaterials, setCourseMaterials] = useState<CourseMaterialItem[]>([]);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState('');
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingCitations, setStreamingCitations] = useState<AiCitationSource[]>([]);
  const [chatError, setChatError] = useState<{
    code?: string;
    message: string;
    retryPrompt?: string;
  } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Task Breakdown state
  const [goal, setGoal] = useState('');
  const [bdCourseId, setBdCourseId] = useState(initialCourseId);
  const [bdStartDate, setBdStartDate] = useState(() => dayjs().format('YYYY-MM-DD'));
  const [bdTargetDate, setBdTargetDate] = useState(() =>
    dayjs().add(7, 'day').format('YYYY-MM-DD')
  );
  const [bdContextNotes, setBdContextNotes] = useState('');
  const [bdLoading, setBdLoading] = useState(false);
  const [bdApplying, setBdApplying] = useState(false);
  const [bdAppliedDone, setBdAppliedDone] = useState(false);
  const [bdResult, setBdResult] = useState<AiTaskBreakdownResponse | null>(null);
  const [bdDraftTasks, setBdDraftTasks] = useState<BreakdownDraftTask[]>([]);
  const [bdIncludeDeadline, setBdIncludeDeadline] = useState(false);
  const [bdError, setBdError] = useState<{ code?: string; message: string } | null>(null);

  // Academic Advisor state
  const [advQuestion, setAdvQuestion] = useState('');
  const [advTargetCpa, setAdvTargetCpa] = useState('');
  const [advLoading, setAdvLoading] = useState(false);
  const [advResult, setAdvResult] = useState<AiAcademicAdvisorResponse | null>(null);
  const [advError, setAdvError] = useState<{ code?: string; message: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId]
  );

  const activeCourseIdForRag = activeConversation?.courseId || newConvCourseId || '';

  const switchTab = (tab: AiTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const res = await aiApi.getConversations();
      const list = res.data || [];
      setConversations(list);
      if (initialCourseId) {
        const match = list.find((c) => c.courseId === initialCourseId);
        if (match) {
          setSelectedConvId(match.id);
          return;
        }
      }
      setSelectedConvId((prev) => prev || list[0]?.id || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không tải được danh sách hội thoại AI.'));
    } finally {
      setLoadingConvs(false);
    }
  }, [initialCourseId]);

  useEffect(() => {
    void academicApi
      .getCourses()
      .then((res) =>
        setCourses(
          [...(res.data || [])].sort((a, b) =>
            a.name.localeCompare(b.name, 'vi', { sensitivity: 'base', numeric: true })
          )
        )
      )
      .catch(() => {});
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    setChatError(null);
    if (!selectedConvId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    void aiApi
      .getConversationMessages(selectedConvId)
      .then((res) => setMessages(res.data?.messages || []))
      .catch((err) => {
        toast.error(getApiErrorMessage(err, 'Không tải được nội dung hội thoại.'));
      })
      .finally(() => setLoadingMsgs(false));
  }, [selectedConvId]);

  useEffect(() => {
    if (!activeCourseIdForRag) {
      setCourseMaterials([]);
      setSelectedMaterialIds([]);
      return;
    }
    void academicApi
      .getCourseMaterials(activeCourseIdForRag)
      .then((res) => setCourseMaterials(res.data || []))
      .catch(() => setCourseMaterials([]));
  }, [activeCourseIdForRag]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent, isStreaming]);

  const handleCreateConversation = async (courseIdOverride?: string) => {
    const cid = courseIdOverride !== undefined ? courseIdOverride : newConvCourseId;
    const matchedCourse = courses.find((c) => c.id === cid);
    try {
      const res = await aiApi.createConversation({
        courseId: cid || null,
        courseName: matchedCourse?.name || null,
        title: matchedCourse ? `Hỏi đáp: ${matchedCourse.name}` : 'Cuộc hội thoại mới',
      });
      if (res.data) {
        setConversations((prev) => [res.data!, ...prev]);
        setSelectedConvId(res.data.id);
        setMessages([]);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không tạo được cuộc hội thoại mới.'));
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      await aiApi.deleteConversation(convId);
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== convId);
        if (selectedConvId === convId) {
          setSelectedConvId(next[0]?.id || null);
        }
        return next;
      });
      toast.success('Đã xóa cuộc hội thoại.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không xóa được cuộc hội thoại.'));
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStreamStatus('');
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1800);
    } catch {
      toast.error('Không thể sao chép vào bộ nhớ tạm.');
    }
  };

  const handleSendMessage = async (promptOverride?: string) => {
    const text = (promptOverride ?? chatInput).trim();
    if (!text || isStreaming) return;

    let convId = selectedConvId;
    if (!convId) {
      const matchedCourse = courses.find((c) => c.id === newConvCourseId);
      try {
        const created = await aiApi.createConversation({
          courseId: newConvCourseId || null,
          courseName: matchedCourse?.name || null,
          title: text.slice(0, 72),
        });
        if (!created.data) return;
        convId = created.data.id;
        setConversations((prev) => [created.data!, ...prev]);
        setSelectedConvId(convId);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Không khởi tạo được phiên hội thoại.'));
        return;
      }
    }

    if (!promptOverride) setChatInput('');

    const optimisticUserMsg: AiMessage = {
      id: `temp-user-${Date.now()}`,
      conversationId: convId,
      userId: 'me',
      role: 'USER',
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setChatError(null);
    setIsStreaming(true);
    setStreamStatus('Đang gửi yêu cầu tới trợ lý AI...');
    setStreamingContent('');
    setStreamingCitations([]);

    const controller = new AbortController();
    abortRef.current = controller;

    let accText = '';
    let accCitations: AiCitationSource[] = [];

    try {
      await aiApi.streamMessage(
        convId,
        {
          content: text,
          materialIds: selectedMaterialIds,
        },
        {
          onStatus: (s) => setStreamStatus(s.message),
          onToken: (delta) => {
            accText += delta;
            setStreamingContent(accText);
          },
          onCitations: (sources) => {
            accCitations = sources;
            setStreamingCitations(sources);
          },
          onDone: (payload) => {
            setMessages((prev) => {
              const withoutTemp = prev.filter((m) => m.id !== optimisticUserMsg.id);
              return [...withoutTemp, payload.userMessage, payload.assistantMessage];
            });
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      title:
                        c.title === 'Cuộc hội thoại mới' ? text.slice(0, 72) : c.title,
                      lastMessageAt: new Date().toISOString(),
                    }
                  : c
              )
            );
            setStreamingContent('');
            setStreamingCitations([]);
            setStreamStatus('');
          },
          onError: (err) => {
            const errMsg = err.message || 'Lỗi phản hồi từ AI.';
            setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
            setChatError({
              code: err.code,
              message: errMsg,
              retryPrompt: text,
            });
            toast.error(errMsg, { duration: 5000 });
          },
        },
        controller.signal
      );
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (accText.trim()) {
          setMessages((prev) => [
            ...prev,
            {
              id: `aborted-${Date.now()}`,
              conversationId: convId!,
              userId: 'me',
              role: 'ASSISTANT',
              content: accText,
              citations: accCitations,
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      } else {
        const errMsg = getApiErrorMessage(err, 'Không gửi được tin nhắn tới AI.');
        const errCode = (err as any)?.response?.data?.error?.code || (err as any)?.code;
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
        setChatError({
          code: typeof errCode === 'string' ? errCode : undefined,
          message: errMsg,
          retryPrompt: text,
        });
        toast.error(errMsg, { duration: 5000 });
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
      setStreamStatus('');
      setStreamingContent('');
      setStreamingCitations([]);
    }
  };

  const executeTaskBreakdown = async () => {
    if (!goal.trim()) return;
    setBdLoading(true);
    setBdAppliedDone(false);
    setBdError(null);
    try {
      const course = courses.find((c) => c.id === bdCourseId);
      const res = await aiApi.taskBreakdown({
        goal: goal.trim(),
        courseId: bdCourseId || null,
        courseName: course?.name || null,
        startDate: bdStartDate,
        targetDate: bdTargetDate,
        contextNotes: bdContextNotes.trim() || undefined,
      });
      const data = res.data || null;
      setBdResult(data);
      setBdDraftTasks(
        (data?.tasks || []).map((t) => {
          const rawDate = t.scheduledStart || t.dueDate || bdStartDate;
          const dateStr = rawDate ? dayjs(rawDate).format('YYYY-MM-DD') : bdStartDate;
          return {
            title: t.title,
            description: t.description || '',
            priority: (t.priority || 'MEDIUM') as TaskPriority,
            courseId: t.courseId || bdCourseId || null,
            courseName: t.courseName || course?.name || null,
            scheduledDate: dateStr,
          };
        })
      );
      toast.success('AI đã chia nhỏ mục tiêu thành các nhiệm vụ theo ngày.');
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể chia nhỏ mục tiêu.');
      const errCode = (err as any)?.response?.data?.error?.code;
      setBdError({
        code: typeof errCode === 'string' ? errCode : undefined,
        message: errMsg,
      });
      toast.error(errMsg, { duration: 5000 });
    } finally {
      setBdLoading(false);
    }
  };

  const handleRunTaskBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeTaskBreakdown();
  };

  const updateDraftTaskDate = (index: number, nextDate: string) => {
    setBdDraftTasks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, scheduledDate: nextDate } : item))
    );
  };

  const handleApplyBreakdown = async () => {
    if (!bdResult || bdDraftTasks.length === 0) return;
    setBdApplying(true);
    setBdError(null);
    try {
      const tasksPayload: AiProposedTaskItem[] = bdDraftTasks.map((item, idx) => {
        const cleanDate = item.scheduledDate.trim();
        return {
          courseId: item.courseId,
          courseName: item.courseName,
          title: item.title,
          description: item.description || null,
          status: 'TODO',
          priority: item.priority,
          scheduledStart: cleanDate ? `${cleanDate}T12:00:00+07:00` : null,
          scheduledEnd: null,
          dueDate: bdIncludeDeadline && cleanDate ? `${cleanDate}T23:59:00+07:00` : null,
          estimatedMinutes: null,
          source: 'AI_BREAKDOWN',
          sortOrder: idx,
        };
      });

      const res = await aiApi.applyTaskBreakdown({
        proposalId: bdResult.proposalId,
        source: 'AI_BREAKDOWN',
        tasks: tasksPayload,
      });
      setBdAppliedDone(true);
      toast.success(`Đã lưu ${res.data?.createdCount ?? 0} nhiệm vụ vào danh sách và Lịch tổng quan!`);
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể lưu nhiệm vụ vào Task Service.');
      const errCode = (err as any)?.response?.data?.error?.code;
      setBdError({
        code: typeof errCode === 'string' ? errCode : undefined,
        message: errMsg,
      });
      toast.error(errMsg, { duration: 5000 });
    } finally {
      setBdApplying(false);
    }
  };

  const executeAdvisor = async () => {
    setAdvLoading(true);
    setAdvError(null);
    try {
      const res = await aiApi.academicAdvisor({
        focusQuestion: advQuestion.trim() || undefined,
        targetCpa4: advTargetCpa.trim() ? Number(advTargetCpa) : undefined,
      });
      setAdvResult(res.data || null);
    } catch (err) {
      const errMsg = getApiErrorMessage(err, 'Không thể phân tích kết quả học tập.');
      const errCode = (err as any)?.response?.data?.error?.code;
      setAdvError({
        code: typeof errCode === 'string' ? errCode : undefined,
        message: errMsg,
      });
      toast.error(errMsg, { duration: 5000 });
    } finally {
      setAdvLoading(false);
    }
  };

  const handleRunAdvisor = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeAdvisor();
  };

  const toggleMaterialAttach = (id: string) => {
    setSelectedMaterialIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        {/* Header & Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              <Sparkles className="h-5 w-5 text-sky-700" />
              Trợ lý AI
            </h1>
          </div>

          <div className="inline-flex flex-wrap rounded-xl border border-[#D5E6F6] bg-white p-1 shadow-2xs">
            {[
              { id: 'chat' as const, label: 'Hỏi đáp & RAG', icon: Bot },
              { id: 'breakdown' as const, label: 'Chia nhỏ mục tiêu', icon: ListChecks },
              { id: 'advisor' as const, label: 'Cố vấn học tập', icon: GraduationCap },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#E2EFFB] text-[#162E4A]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: AGENTIC CHAT & HYBRID RAG */}
        {activeTab === 'chat' && (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            {/* Conversations Sidebar */}
            <aside className="flex h-[calc(100vh-170px)] min-h-[560px] max-h-[820px] flex-col rounded-2xl border border-[#E2EDF7] bg-white p-3.5 shadow-2xs">
              <div className="space-y-2 border-b border-slate-100 pb-3">
                <label className="block text-[11px] font-semibold text-slate-500">
                  Ngữ cảnh môn học (tùy chọn)
                  <select
                    value={newConvCourseId}
                    onChange={(e) => setNewConvCourseId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                  >
                    <option value="">Hỏi đáp tổng quát (Tất cả)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleCreateConversation()}
                  className="w-full gap-1.5"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Cuộc hội thoại mới
                </Button>
              </div>

              <div className="mt-3 flex-1 space-y-1.5 overflow-y-auto pr-1">
                {loadingConvs ? (
                  <p className="py-6 text-center text-xs text-slate-400">Đang tải…</p>
                ) : conversations.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Chưa có cuộc hội thoại nào. Hãy bắt đầu đặt câu hỏi!
                  </p>
                ) : (
                  conversations.map((conv) => {
                    const selected = conv.id === selectedConvId;
                    return (
                      <div
                        key={conv.id}
                        className={`group flex items-start justify-between gap-2 rounded-xl border p-2.5 transition cursor-pointer ${
                          selected
                            ? 'border-sky-300 bg-sky-50/70'
                            : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                        }`}
                        onClick={() => setSelectedConvId(conv.id)}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            {conv.title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {conv.courseName && (
                              <span className="max-w-[150px] truncate rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-sky-800 ring-1 ring-sky-200">
                                {conv.courseName}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {dayjs(conv.lastMessageAt).format('DD/MM HH:mm')}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteConversation(conv.id);
                          }}
                          title="Xóa hội thoại"
                          className="rounded-lg p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Chat Workspace */}
            <section className="flex h-[calc(100vh-170px)] min-h-[560px] max-h-[820px] flex-col overflow-hidden rounded-2xl border border-[#E2EDF7] bg-white shadow-2xs">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2EDF7] bg-[#F8FAFC] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-900 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-xs font-bold text-slate-900">
                      {activeConversation?.title || 'Trợ lý AI Học tập'}
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      {activeConversation?.courseName
                        ? `Ngữ cảnh môn: ${activeConversation.courseName}`
                        : 'Kết nối lịch học trên trường, nhiệm vụ, điểm số & tài liệu RAG'}
                    </p>
                  </div>
                </div>

                {courseMaterials.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500">
                      Tài liệu RAG:
                    </span>
                    {courseMaterials.slice(0, 4).map((mat) => {
                      const active = selectedMaterialIds.includes(mat.id);
                      return (
                        <button
                          key={mat.id}
                          type="button"
                          onClick={() => toggleMaterialAttach(mat.id)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                            active
                              ? 'border-sky-600 bg-sky-800 text-white'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300'
                          }`}
                        >
                          <FileText className="h-3 w-3" />
                          <span className="max-w-[120px] truncate">{mat.title}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </header>

              {/* Messages Feed */}
              <div className="flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] p-4">
                {loadingMsgs ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Đang tải lịch sử tin nhắn…
                  </p>
                ) : messages.length === 0 && !isStreaming ? (
                  <div className="mx-auto max-w-xl space-y-4 py-8 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-800">
                      <Sparkles className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Mình có thể hỗ trợ gì cho việc học của bạn hôm nay?
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Bạn có thể hỏi về lịch học trên trường, nhiệm vụ, điểm GPA/CPA hoặc kiến thức từ tài liệu môn học.
                      </p>
                    </div>
                    <div className="grid gap-2 text-left sm:grid-cols-2">
                      {CHAT_SUGGESTIONS.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void handleSendMessage(q)}
                          className="rounded-xl border border-[#D5E6F6] bg-white p-3 text-xs font-medium text-slate-700 transition hover:border-sky-400 hover:bg-sky-50/60"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg) => {
                      if (msg.role === 'USER') {
                        return (
                          <div key={msg.id} className="flex justify-end">
                            <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-sky-800 px-4 py-2.5 text-[0.78rem] leading-relaxed text-white whitespace-pre-wrap break-words shadow-2xs">
                              {msg.content}
                            </div>
                          </div>
                        );
                      }

                      const isCopied = copiedMsgId === msg.id;

                      return (
                        <div key={msg.id} className="flex items-start justify-start gap-2.5">
                          <div className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-800 sm:flex">
                            <Bot className="h-4 w-4" />
                          </div>

                          <div className="min-w-0 max-w-[88%] space-y-2.5 rounded-2xl rounded-bl-sm border border-[#E2EDF7] bg-white px-4 py-3.5 text-slate-800 shadow-2xs">
                            <MarkdownMessage content={msg.content} />

                            {msg.toolCalls && msg.toolCalls.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                                  <Database className="h-3 w-3 text-sky-600" />
                                  Đã tra cứu:
                                </span>
                                {msg.toolCalls.map((tc, i) => (
                                  <span
                                    key={`${tc.name}-${i}`}
                                    className="rounded-md bg-sky-50/80 px-2 py-0.5 text-[10px] font-medium text-sky-900 ring-1 ring-sky-200/60"
                                  >
                                    {TOOL_LABELS[tc.name] || tc.name}
                                  </span>
                                ))}
                              </div>
                            )}

                            {msg.citations && msg.citations.length > 0 && (
                              <div className="space-y-1.5 border-t border-slate-100 pt-2">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-sky-800">
                                  Nguồn trích dẫn tài liệu ({msg.citations.length})
                                </p>
                                <div className="space-y-1">
                                  {msg.citations.slice(0, 3).map((cit, idx) => (
                                    <div
                                      key={`${cit.materialId}-${cit.chunkIndex}-${idx}`}
                                      className="rounded-lg border border-sky-100 bg-sky-50/50 p-2 text-[11px] leading-relaxed text-slate-600"
                                    >
                                      <span className="font-semibold text-sky-900">
                                        [{cit.title} · Đoạn #{cit.chunkIndex + 1}]
                                      </span>{' '}
                                      {cit.excerpt}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-3 border-t border-slate-100/80 pt-1.5 text-[10px] text-slate-400">
                              <span className="tabular-nums">
                                {dayjs(msg.createdAt).format('HH:mm')}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    <span className="text-emerald-700">Đã chép</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Sao chép</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {isStreaming && (
                      <div className="flex items-start justify-start gap-2.5">
                        <div className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-800 sm:flex">
                          <Bot className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 max-w-[88%] space-y-2.5 rounded-2xl rounded-bl-sm border border-[#E2EDF7] bg-white px-4 py-3.5 text-slate-800 shadow-2xs">
                          {streamStatus && (
                            <p className="flex items-center gap-1.5 text-[11px] font-medium text-sky-700">
                              <Loader2 className="h-3 w-3 animate-spin" />
                              {streamStatus}
                            </p>
                          )}
                          {streamingContent ? (
                            <div className="space-y-1.5">
                              <MarkdownMessage content={streamingContent} />
                              <span className="inline-flex items-center gap-1 text-[10px] text-sky-600">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-600" />
                                Đang phản hồi...
                              </span>
                            </div>
                          ) : (
                            !streamStatus && (
                              <p className="flex items-center gap-1.5 text-xs text-slate-400">
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-700" />
                                Đang suy nghĩ...
                              </p>
                            )
                          )}
                          {streamingCitations.length > 0 && (
                            <div className="border-t border-slate-100 pt-2 text-[11px] text-sky-800">
                              Đã trích dẫn {streamingCitations.length} đoạn tài liệu.
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
                {chatError && (
                  <AiErrorBanner
                    title="Trợ lý AI gặp sự cố"
                    code={chatError.code}
                    message={chatError.message}
                    onRetry={
                      chatError.retryPrompt
                        ? () => {
                            const prompt = chatError.retryPrompt;
                            setChatError(null);
                            if (prompt) void handleSendMessage(prompt);
                          }
                        : undefined
                    }
                    onDismiss={() => setChatError(null)}
                  />
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="flex items-center gap-2 border-t border-[#E2EDF7] bg-white p-3"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Nhập câu hỏi về môn học, lịch học, điểm số hoặc nhiệm vụ..."
                  disabled={isStreaming}
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none disabled:opacity-60"
                />
                {isStreaming ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleStopStream}
                    className="gap-1.5"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Dừng
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!chatInput.trim()}
                    className="gap-1.5"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Gửi
                  </Button>
                )}
              </form>
            </section>
          </div>
        )}

        {/* TAB 2: AI TASK BREAKDOWN */}
        {activeTab === 'breakdown' && (
          <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
            <form
              onSubmit={handleRunTaskBreakdown}
              className="space-y-3.5 rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs"
            >
              <h2 className="text-sm font-bold text-slate-900">
                Chia nhỏ mục tiêu thành Nhiệm vụ theo ngày
              </h2>
              <p className="text-xs text-slate-500">
                Nhập đồ án, kỳ thi hoặc bài tập lớn. AI sẽ đề xuất các nhiệm vụ theo từng ngày để bạn lưu vào Kanban và Lịch tổng quan.
              </p>

              <label className="block text-xs font-semibold text-slate-700">
                Mục tiêu học tập *
                <textarea
                  required
                  rows={3}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="VD: Ôn thi cuối kỳ môn Cơ sở dữ liệu hoặc Hoàn thành đồ án Web Microservices"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-700">
                Môn học liên quan
                <select
                  value={bdCourseId}
                  onChange={(e) => setBdCourseId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                >
                  <option value="">Không gắn môn cụ thể</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Từ ngày
                  <input
                    type="date"
                    value={bdStartDate}
                    onChange={(e) => setBdStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Đến ngày
                  <input
                    type="date"
                    value={bdTargetDate}
                    onChange={(e) => setBdTargetDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Ghi chú thêm (nếu có)
                <input
                  value={bdContextNotes}
                  onChange={(e) => setBdContextNotes(e.target.value)}
                  placeholder="VD: Tập trung vào SQL tối ưu truy vấn và chuẩn hóa BCNF"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <Button type="submit" isLoading={bdLoading} className="w-full gap-1.5">
                <Sparkles className="h-4 w-4" />
                Tạo lộ trình nhiệm vụ
              </Button>
            </form>

            <section className="space-y-4 rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
              {bdError && (
                <AiErrorBanner
                  title="Không thể xử lý Chia nhỏ mục tiêu"
                  code={bdError.code}
                  message={bdError.message}
                  onRetry={goal.trim() ? () => void executeTaskBreakdown() : undefined}
                  onDismiss={() => setBdError(null)}
                />
              )}
              {!bdResult ? (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center text-xs text-slate-400">
                  <ListChecks className="mb-2 h-8 w-8 text-slate-300" />
                  <p>Điền mục tiêu bên trái và bấm tạo lộ trình để xem các nhiệm vụ đề xuất.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Đề xuất {bdDraftTasks.length} nhiệm vụ
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">{bdResult.strategySummary}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {bdAppliedDone ? (
                        <>
                          <Link
                            to="/dashboard"
                            className="inline-flex items-center gap-1 rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900 ring-1 ring-sky-200 hover:bg-sky-100"
                          >
                            <CheckCircle2 className="h-4 w-4 text-sky-700" />
                            Xem Lịch tổng quan
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            to="/tasks"
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                          >
                            Mở trang Nhiệm vụ
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          isLoading={bdApplying}
                          onClick={() => void handleApplyBreakdown()}
                          className="gap-1.5"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Áp dụng vào Nhiệm vụ
                        </Button>
                      )}
                    </div>
                  </div>

                  {!bdAppliedDone && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={bdIncludeDeadline}
                        onChange={(e) => setBdIncludeDeadline(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700"
                      />
                      Kèm hạn chót (23:59) cho các nhiệm vụ
                    </label>
                  )}

                  <div className="space-y-2.5">
                    {bdDraftTasks.map((task, idx) => {
                      const pMeta = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
                      return (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {idx + 1}. {task.title}
                            </span>
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span
                                className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${pMeta.badgeClass}`}
                              >
                                {pMeta.label}
                              </span>
                              <label className="inline-flex items-center gap-1.5 text-slate-600">
                                <span className="font-medium">Ngày thực hiện:</span>
                                <input
                                  type="date"
                                  disabled={bdAppliedDone}
                                  value={task.scheduledDate}
                                  onChange={(e) => updateDraftTaskDate(idx, e.target.value)}
                                  className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 disabled:opacity-60 focus:border-sky-500 focus:outline-none"
                                />
                              </label>
                              {bdIncludeDeadline && task.scheduledDate && (
                                <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700 tabular-nums">
                                  Hạn: {dayjs(task.scheduledDate).format('DD/MM')} 23:59
                                </span>
                              )}
                            </div>
                          </div>
                          {task.description && (
                            <p className="mt-1.5 text-xs text-slate-600">{task.description}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: ACADEMIC ADVISOR */}
        {activeTab === 'advisor' && (
          <div className="space-y-5">
            <form
              onSubmit={handleRunAdvisor}
              className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs"
            >
              <label className="min-w-[240px] flex-1 text-xs font-semibold text-slate-700">
                Câu hỏi trọng tâm cho Cố vấn AI (tùy chọn)
                <input
                  value={advQuestion}
                  onChange={(e) => setAdvQuestion(e.target.value)}
                  placeholder="VD: Làm sao để kéo CPA lên mức Giỏi trong 2 kỳ tới?"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="w-40 text-xs font-semibold text-slate-700">
                CPA mục tiêu (/4.0)
                <input
                  type="number"
                  min={0}
                  max={4}
                  step={0.05}
                  value={advTargetCpa}
                  onChange={(e) => setAdvTargetCpa(e.target.value)}
                  placeholder="VD: 3.2"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <Button type="submit" isLoading={advLoading} className="gap-1.5">
                <GraduationCap className="h-4 w-4" />
                Phân tích kết quả học tập
              </Button>
            </form>

            {advError && (
              <AiErrorBanner
                title="Không thể phân tích kết quả học tập"
                code={advError.code}
                message={advError.message}
                onRetry={() => void executeAdvisor()}
                onDismiss={() => setAdvError(null)}
              />
            )}

            {advResult && (
              <div className="space-y-4">
                {/* Snapshot Cards */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
                    <p className="text-xs text-slate-500">CPA tích lũy</p>
                    <p className="mt-1 text-2xl font-bold text-sky-900 tabular-nums">
                      {advResult.snapshot.overall.cpa4 ?? '—'}
                      <span className="text-xs font-normal text-slate-400"> / 4.0</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {advResult.snapshot.overall.academicStanding || 'Chưa xếp loại'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
                    <p className="text-xs text-slate-500">Tiến độ tín chỉ</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                      {advResult.snapshot.overall.accumulatedCredits}/
                      {advResult.snapshot.overall.totalRequiredCredits}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Hoàn thành {advResult.snapshot.overall.completionPercentage}%
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
                    <p className="text-xs text-slate-500">Môn cần chú ý</p>
                    <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
                      {advResult.snapshot.coursesNeedingAttention.atRiskInProgress.length +
                        advResult.snapshot.coursesNeedingAttention.failedNotPassed.length}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Nguy cơ &amp; môn nợ chưa qua
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E2EDF7] bg-white p-4 shadow-2xs">
                    <p className="text-xs text-slate-500">Nhiệm vụ tồn đọng</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                      {advResult.snapshot.workloadSummary?.pendingTasksCount ?? 0}
                    </p>
                    <p className="mt-0.5 text-[11px] text-rose-600">
                      Quá hạn: {advResult.snapshot.workloadSummary?.overdueCount ?? 0}
                    </p>
                  </div>
                </div>

                {/* AI Assessment */}
                <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
                  <h3 className="text-sm font-bold text-slate-900">Đánh giá tổng quan</h3>
                  <p className="mt-2 text-xs leading-6 text-slate-700">
                    {advResult.advice.overallAssessment}
                  </p>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Điểm mạnh
                      </h4>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-emerald-950">
                        {advResult.advice.strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        Rủi ro &amp; Cần lưu ý
                      </h4>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-950">
                        {advResult.advice.risks.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>

                {/* Prioritized Actions */}
                <section className="rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
                  <h3 className="text-sm font-bold text-slate-900">
                    Kế hoạch hành động ưu tiên
                  </h3>
                  <div className="mt-3 space-y-2.5">
                    {advResult.advice.prioritizedActions.map((act, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{act.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              act.urgency === 'HIGH'
                                ? 'bg-rose-100 text-rose-800'
                                : act.urgency === 'MEDIUM'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-sky-100 text-sky-900'
                            }`}
                          >
                            {URGENCY_LABELS[act.urgency] || act.urgency}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{act.detail}</p>
                      </div>
                    ))}
                  </div>

                  {advResult.advice.studyRecommendations.length > 0 && (
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                        <BookOpen className="h-3.5 w-3.5 text-sky-700" />
                        Gợi ý phương pháp học
                      </h4>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
                        {advResult.advice.studyRecommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
