import axiosClient, { API_BASE_URL } from './axiosClient';
import type {
  AiAcademicAdvisorResponse,
  AiApplyTasksResponse,
  AiCitationSource,
  AiConversation,
  AiKnowledgeStatus,
  AiKnowledgeSyncResult,
  AiMaterialQuizResponse,
  AiMaterialSummaryResponse,
  AiMessage,
  AiProposedTaskItem,
  AiScheduleOptimizerResponse,
  AiSendMessageResponse,
  AiTaskBreakdownResponse,
  ApiResponse,
} from '../types';

export interface AiStreamHandlers {
  onStatus?: (data: { step: string; message: string }) => void;
  onToken?: (delta: string) => void;
  onCitations?: (sources: AiCitationSource[]) => void;
  onDone?: (payload: {
    conversationId: string;
    userMessage: AiMessage;
    assistantMessage: AiMessage;
    usage: {
      modelUsed: string;
      promptTokens: number;
      completionTokens: number;
    };
  }) => void;
  onError?: (error: { code?: string; message: string }) => void;
}

export const aiApi = {
  getConversations: (params?: { courseId?: string; limit?: number }) =>
    axiosClient.get<unknown, ApiResponse<AiConversation[]>>('/ai/conversations', { params }),

  createConversation: (payload: {
    courseId?: string | null;
    courseName?: string | null;
    title?: string;
  }) => axiosClient.post<unknown, ApiResponse<AiConversation>>('/ai/conversations', payload),

  getConversationMessages: (conversationId: string) =>
    axiosClient.get<
      unknown,
      ApiResponse<{ conversation: AiConversation; messages: AiMessage[] }>
    >(`/ai/conversations/${conversationId}/messages`),

  sendMessage: (
    conversationId: string,
    payload: { content: string; materialIds?: string[]; stream?: boolean }
  ) =>
    axiosClient.post<unknown, ApiResponse<AiSendMessageResponse>>(
      `/ai/conversations/${conversationId}/messages`,
      payload
    ),

  deleteConversation: (conversationId: string) =>
    axiosClient.delete<unknown, ApiResponse<{ deletedId: string }>>(
      `/ai/conversations/${conversationId}`
    ),

  /**
   * Gửi tin nhắn qua Server-Sent Events (SSE) đọc token realtime
   */
  async streamMessage(
    conversationId: string,
    payload: { content: string; materialIds?: string[] },
    handlers: AiStreamHandlers,
    signal?: AbortSignal
  ): Promise<void> {
    const accessToken = localStorage.getItem('accessToken');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const response = await fetch(`${API_BASE_URL}/ai/conversations/${conversationId}/messages`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        content: payload.content,
        ...(payload.materialIds && payload.materialIds.length > 0
          ? { materialIds: payload.materialIds }
          : {}),
        stream: true,
      }),
      signal,
    });

    if (!response.ok || !response.body) {
      const errText = await response.text().catch(() => '');
      let message = `Không thể kết nối AI Streaming (HTTP ${response.status}).`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.error?.message) message = parsed.error.message;
      } catch {
        // ignore JSON parse error
      }
      throw new Error(message);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream')) {
      const json = (await response.json()) as ApiResponse<AiSendMessageResponse>;
      if (!json.success || !json.data) {
        throw new Error(json.error?.message || 'Phản hồi AI không hợp lệ.');
      }
      handlers.onToken?.(json.data.assistantMessage.content);
      if (json.data.citations?.length) {
        handlers.onCitations?.(json.data.citations);
      }
      handlers.onDone?.({
        conversationId: json.data.conversationId,
        userMessage: json.data.userMessage,
        assistantMessage: json.data.assistantMessage,
        usage: json.data.usage,
      });
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    const processEventBlock = (block: string) => {
      const lines = block.split('\n');
      let eventName = 'message';
      const dataLines: string[] = [];

      for (const rawLine of lines) {
        const line = rawLine.replace(/\r$/, '');
        if (!line || line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length === 0) return;
      const rawData = dataLines.join('\n');
      let parsed: unknown = rawData;
      try {
        parsed = JSON.parse(rawData);
      } catch {
        // leave as string
      }

      const payload = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as Record<
        string,
        unknown
      >;

      if (eventName === 'status') {
        handlers.onStatus?.(payload as { step: string; message: string });
      } else if (eventName === 'token') {
        if (typeof payload.delta === 'string') {
          handlers.onToken?.(payload.delta);
        }
      } else if (eventName === 'citations') {
        if (Array.isArray(payload.sources)) {
          handlers.onCitations?.(payload.sources as AiCitationSource[]);
        }
      } else if (eventName === 'done') {
        handlers.onDone?.(
          payload as {
            conversationId: string;
            userMessage: AiMessage;
            assistantMessage: AiMessage;
            usage: {
              modelUsed: string;
              promptTokens: number;
              completionTokens: number;
            };
          }
        );
      } else if (eventName === 'error') {
        handlers.onError?.(
          typeof payload.message === 'string'
            ? { code: typeof payload.code === 'string' ? payload.code : undefined, message: payload.message }
            : { message: 'Lỗi xử lý AI streaming.' }
        );
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        processEventBlock(block);
      }
    }

    if (buffer.trim()) {
      processEventBlock(buffer);
    }
  },

  taskBreakdown: (payload: {
    goal: string;
    courseId?: string | null;
    courseName?: string | null;
    startDate?: string;
    targetDate?: string;
    dailyHoursBudget?: number;
    contextNotes?: string;
  }) => axiosClient.post<unknown, ApiResponse<AiTaskBreakdownResponse>>('/ai/task-breakdown', payload),

  applyTaskBreakdown: (payload: {
    proposalId?: string;
    source?: 'AI_BREAKDOWN' | 'AI_SCHEDULE';
    tasks?: AiProposedTaskItem[];
  }) =>
    axiosClient.post<unknown, ApiResponse<AiApplyTasksResponse>>('/ai/task-breakdown/apply', payload),

  optimizeSchedule: (payload?: {
    startDate?: string;
    endDate?: string;
    dailyStartTime?: string;
    dailyEndTime?: string;
    preferredSessionMinutes?: number;
    breakMinutes?: number;
    maxSessionsPerDay?: number;
    autoApply?: boolean;
  }) =>
    axiosClient.post<unknown, ApiResponse<AiScheduleOptimizerResponse>>(
      '/ai/schedule-optimizer',
      payload || {}
    ),

  academicAdvisor: (payload?: { focusQuestion?: string; targetCpa4?: number }) =>
    axiosClient.post<unknown, ApiResponse<AiAcademicAdvisorResponse>>(
      '/ai/academic-advisor',
      payload || {}
    ),

  summarizeMaterial: (
    materialId: string,
    payload?: { length?: 'short' | 'medium' | 'detailed'; language?: 'vi' | 'en'; forceRefresh?: boolean }
  ) =>
    axiosClient.post<unknown, ApiResponse<AiMaterialSummaryResponse>>(
      `/ai/materials/${materialId}/summarize`,
      payload || {}
    ),

  generateMaterialQuizzes: (
    materialId: string,
    payload?: {
      questionCount?: number;
      quizType?: 'MULTIPLE_CHOICE' | 'FLASHCARD' | 'MIXED';
      difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
      forceRefresh?: boolean;
    }
  ) =>
    axiosClient.post<unknown, ApiResponse<AiMaterialQuizResponse>>(
      `/ai/materials/${materialId}/quizzes`,
      payload || {}
    ),

  getKnowledgeStatus: () =>
    axiosClient.get<unknown, ApiResponse<AiKnowledgeStatus>>('/ai/knowledge/status'),

  syncKnowledge: (force = false) =>
    axiosClient.post<unknown, ApiResponse<AiKnowledgeSyncResult>>('/ai/knowledge/sync', {
      force,
    }),
};
