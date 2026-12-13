import { Response } from 'express';
import prisma from '../config/database';
import { env } from '../config/env';
import { MessageRole } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import {
  CitationSource,
  OpenRouterMessage,
  OpenRouterToolCall,
  OpenRouterToolDefinition,
} from '../types';
import { logger } from '../utils/logger';
import { normalizeVietnamese } from '../utils/text-chunker.util';
import { internalClientService } from './internal-client.service';
import { openRouterService } from './openrouter.service';
import { ragService } from './rag.service';

const SLIDING_WINDOW_SIZE = 12;

const AGENT_TOOLS: OpenRouterToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'get_student_schedule',
      description:
        'Lấy thời khóa biểu các buổi học cố định trên trường của sinh viên trong khoảng ngày (YYYY-MM-DD). Dùng khi sinh viên hỏi lịch học, phòng học, tiết học hoặc giờ rảnh.',
      parameters: {
        type: 'object',
        properties: {
          startDate: { type: 'string', description: 'Ngày bắt đầu YYYY-MM-DD (tùy chọn)' },
          endDate: { type: 'string', description: 'Ngày kết thúc YYYY-MM-DD (tùy chọn)' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_academic_performance',
      description:
        'Lấy tổng quan GPA/CPA, tiến độ tín chỉ, danh sách môn đang học, môn có nguy cơ rớt và điểm thành phần từ academic-service.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_pending_workload',
      description:
        'Lấy danh sách task tồn đọng, deadline quá hạn, deadline sắp tới và lịch tự học từ task-service.',
      parameters: {
        type: 'object',
        properties: {
          days: {
            type: 'number',
            description: 'Số ngày tới cần xem deadline (mặc định 14)',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_course_materials',
      description:
        'Tìm kiếm kiến thức trong tài liệu môn học đã tải lên bằng Hybrid RAG (Vector + BM25). Luôn dùng khi sinh viên hỏi về nội dung bài giảng, khái niệm, công thức hoặc ôn tập môn học.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Nội dung/từ khóa cần tra cứu trong tài liệu' },
          courseId: { type: 'string', description: 'ID môn học nếu giới hạn theo môn (tùy chọn)' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_academic_knowledge',
      description:
        'Tra cứu ngữ nghĩa (Hybrid Vector + BM25 RAG) trên dữ liệu Niên giám (khung chương trình đào tạo, môn bắt buộc/tự chọn, môn tiên quyết/học trước), từng Học kỳ thực tế (GPA kỳ, năm học) và chi tiết từng Môn học (điểm thành phần, trọng số, điểm tổng kết, giảng viên). Luôn dùng khi sinh viên hỏi chi tiết về môn học, điểm số một môn cụ thể, môn tiên quyết hoặc khung chương trình.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Câu hỏi hoặc từ khóa cần tra cứu trong Niên giám, Học kỳ, Môn học và Điểm số',
          },
          scope: {
            type: 'string',
            enum: ['ALL', 'CURRICULUM', 'SEMESTER', 'COURSE'],
            description: 'Phạm vi tra cứu (mặc định ALL)',
          },
        },
        required: ['query'],
      },
    },
  },
];

function getVietnamTodayStr(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function writeSseEvent(res: Response, event: string, data: unknown) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export class ConversationService {
  private formatConversation(c: any) {
    return {
      id: c.id.toString(),
      userId: c.user_id.toString(),
      courseId: c.course_id ? c.course_id.toString() : null,
      courseName: c.course_name ?? null,
      title: c.title,
      rollingSummary: c.rolling_summary ?? null,
      lastMessageAt: c.last_message_at,
      createdAt: c.created_at,
      updatedAt: c.updated_at,
      ...(c._count ? { messageCount: c._count.messages } : {}),
    };
  }

  private formatMessage(m: any) {
    return {
      id: m.id.toString(),
      conversationId: m.conversation_id.toString(),
      userId: m.user_id.toString(),
      role: m.role,
      content: m.content,
      citations: m.citations ?? [],
      toolCalls: m.tool_calls ?? null,
      modelUsed: m.model_used ?? null,
      promptTokens: m.prompt_tokens ?? null,
      completionTokens: m.completion_tokens ?? null,
      createdAt: m.created_at,
    };
  }

  async listConversations(
    userId: bigint,
    options: { courseId?: bigint; limit?: number } = {}
  ) {
    const where: any = { user_id: userId };
    if (options.courseId !== undefined) {
      where.course_id = options.courseId;
    }

    const items = await prisma.aiConversation.findMany({
      where,
      orderBy: { last_message_at: 'desc' },
      take: options.limit ?? 30,
      include: {
        _count: {
          select: { messages: true },
        },
      },
    });

    return items.map((c) => this.formatConversation(c));
  }

  async createConversation(
    userId: bigint,
    input: { courseId?: bigint | null; courseName?: string | null; title?: string }
  ) {
    const title = input.title?.trim() || 'Cuộc hội thoại mới';
    const created = await prisma.aiConversation.create({
      data: {
        user_id: userId,
        course_id: input.courseId ?? null,
        course_name: input.courseName?.trim() || null,
        title,
      },
      include: {
        _count: { select: { messages: true } },
      },
    });

    return this.formatConversation(created);
  }

  async getConversationMessages(userId: bigint, conversationId: bigint) {
    const conversation = await prisma.aiConversation.findFirst({
      where: { id: conversationId, user_id: userId },
    });

    if (!conversation) {
      throw new AppError(404, 'ERR_AI_CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.');
    }

    const messages = await prisma.aiMessage.findMany({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        role: { in: [MessageRole.USER, MessageRole.ASSISTANT] },
      },
      orderBy: { created_at: 'asc' },
    });

    return {
      conversation: this.formatConversation(conversation),
      messages: messages.map((m) => this.formatMessage(m)),
    };
  }

  async deleteConversation(userId: bigint, conversationId: bigint) {
    const existing = await prisma.aiConversation.findFirst({
      where: { id: conversationId, user_id: userId },
    });

    if (!existing) {
      throw new AppError(404, 'ERR_AI_CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.');
    }

    await prisma.aiConversation.delete({
      where: { id: conversationId },
    });

    return { deletedId: conversationId.toString() };
  }

  private buildSystemPrompt(conversation: {
    course_id: bigint | null;
    course_name: string | null;
    rolling_summary: string | null;
  }): string {
    const todayVn = getVietnamTodayStr();
    const lines = [
      'Bạn là MentorAI — Trợ lý Học tập Thông minh dành cho sinh viên đại học tại Việt Nam.',
      `Hôm nay là ${todayVn} (múi giờ Asia/Ho_Chi_Minh, UTC+7).`,
      'Nguyên tắc trả lời:',
      '1. Trả lời bằng tiếng Việt rõ ràng, súc tích, thân thiện, có cấu trúc Markdown khi giải thích kiến thức hoặc lập kế hoạch.',
      '2. TUYỆT ĐỐI KHÔNG tự bịa đặt điểm số, CPA/GPA, lịch học, deadline hoặc nội dung tài liệu. Khi cần dữ liệu cá nhân của sinh viên hoặc kiến thức từ tài liệu môn học, hãy chủ động gọi các tool được cung cấp.',
      '3. Khi sinh viên hỏi tra cứu về khung chương trình đào tạo (Niên giám), môn học trước/tiên quyết, kết quả từng học kỳ, hoặc điểm thành phần/điểm tổng kết của môn học cụ thể, hãy chủ động gọi `search_academic_knowledge` (kết hợp `get_academic_performance` nếu cần tổng hợp toàn khóa).',
      '4. Khi sử dụng thông tin từ tool `search_course_materials` hoặc `search_academic_knowledge`, chỉ khẳng định dữ liệu đã truy xuất được và nêu rõ nếu thông tin chưa có trong hệ thống.',
    ];

    if (conversation.course_id) {
      lines.push(
        `Ngữ cảnh môn học hiện tại: courseId=${conversation.course_id.toString()}${
          conversation.course_name ? `, tên môn="${conversation.course_name}"` : ''
        }. Khi tra cứu tài liệu môn học, ưu tiên dùng courseId này.`
      );
    }

    if (conversation.rolling_summary) {
      lines.push(`Tóm tắt mạch hội thoại trước đó:\n${conversation.rolling_summary}`);
    }

    return lines.join('\n\n');
  }

  private async executeToolCall(
    userId: bigint,
    conversationCourseId: bigint | null,
    materialIds: bigint[],
    toolCall: OpenRouterToolCall,
    collectedCitations: CitationSource[]
  ): Promise<{ name: string; resultJson: string; statusLabel: string }> {
    const name = toolCall.function.name;
    let args: Record<string, any> = {};
    try {
      args = toolCall.function.arguments ? JSON.parse(toolCall.function.arguments) : {};
    } catch {
      args = {};
    }

    try {
      if (name === 'get_student_schedule') {
        const data = await internalClientService.getUserSchedule(userId, {
          startDate: typeof args.startDate === 'string' ? args.startDate : undefined,
          endDate: typeof args.endDate === 'string' ? args.endDate : undefined,
        });
        return {
          name,
          statusLabel: 'Đã kiểm tra thời khóa biểu từ academic-service.',
          resultJson: JSON.stringify({
            range: data.range,
            totalOccurrences: data.totalOccurrences,
            occurrences: data.occurrences.slice(0, 40),
          }),
        };
      }

      if (name === 'get_academic_performance') {
        const data = await internalClientService.getUserPerformanceSummary(userId);
        return {
          name,
          statusLabel: 'Đã lấy dữ liệu GPA/CPA và tiến độ môn học.',
          resultJson: JSON.stringify(data),
        };
      }

      if (name === 'get_pending_workload') {
        const days = Number(args.days) > 0 ? Math.min(90, Number(args.days)) : 14;
        const data = await internalClientService.getUserWorkload(userId, days);
        return {
          name,
          statusLabel: 'Đã kiểm tra danh sách công việc và deadline.',
          resultJson: JSON.stringify({
            summary: data.summary,
            overdueTasks: data.overdueTasks.slice(0, 20),
            upcomingDeadlines: data.upcomingDeadlines.slice(0, 25),
            pendingTasks: data.pendingTasks.slice(0, 25),
          }),
        };
      }

      if (name === 'search_course_materials') {
        const query = String(args.query || '').trim() || 'tổng quan nội dung tài liệu';
        let targetCourseId = conversationCourseId;
        if (typeof args.courseId === 'string' && /^\d+$/.test(args.courseId.trim())) {
          targetCourseId = BigInt(args.courseId.trim());
        }
        const ragResult = await ragService.hybridSearch({
          userId,
          query,
          courseId: targetCourseId,
          materialIds: materialIds.length > 0 ? materialIds : undefined,
          topK: env.RAG_TOP_K,
        });

        for (const cit of ragResult.citations) {
          if (
            !collectedCitations.some(
              (c) => c.materialId === cit.materialId && c.chunkIndex === cit.chunkIndex
            )
          ) {
            collectedCitations.push(cit);
          }
        }

        return {
          name,
          statusLabel: `Đã tra cứu tài liệu (${ragResult.chunks.length} đoạn liên quan, chế độ ${ragResult.mode}).`,
          resultJson: JSON.stringify({
            mode: ragResult.mode,
            totalMatches: ragResult.chunks.length,
            chunks: ragResult.chunks.map((c) => ({
              materialId: c.materialId,
              title: c.title,
              chunkIndex: c.chunkIndex,
              score: c.score,
              content: c.contextualText,
            })),
          }),
        };
      }

      if (name === 'search_academic_knowledge') {
        const query = String(args.query || '').trim() || 'tổng quan niên giám học kỳ điểm số';
        const scope = String(args.scope || 'ALL').toUpperCase();
        const sourceTypes =
          scope === 'CURRICULUM'
            ? (['CURRICULUM_OVERVIEW', 'CURRICULUM_SEMESTER'] as any[])
            : scope === 'SEMESTER'
              ? (['SEMESTER_SUMMARY'] as any[])
              : scope === 'COURSE'
                ? (['COURSE_DETAIL'] as any[])
                : undefined;

        const ragResult = await ragService.searchAcademicKnowledge({
          userId,
          query,
          sourceTypes,
          topK: env.RAG_TOP_K,
        });

        for (const cit of ragResult.citations) {
          if (
            !collectedCitations.some(
              (c) => c.materialId === cit.materialId && c.chunkIndex === cit.chunkIndex
            )
          ) {
            collectedCitations.push(cit);
          }
        }

        return {
          name,
          statusLabel: `Đã tra cứu Niên giám/Học kỳ/Điểm số (${ragResult.chunks.length} kết quả, ${ragResult.mode}).`,
          resultJson: JSON.stringify({
            mode: ragResult.mode,
            totalMatches: ragResult.chunks.length,
            chunks: ragResult.chunks.map((c) => ({
              sourceKey: c.sourceKey,
              sourceType: c.sourceType,
              title: c.title,
              score: c.score,
              content: c.chunkText,
            })),
          }),
        };
      }

      return {
        name,
        statusLabel: `Công cụ ${name} không được hỗ trợ.`,
        resultJson: JSON.stringify({ error: `Unknown tool: ${name}` }),
      };
    } catch (error: any) {
      return {
        name,
        statusLabel: `Không thể truy vấn ${name}.`,
        resultJson: JSON.stringify({ error: error?.message || 'Tool execution failed' }),
      };
    }
  }

  /**
   * Grounded Local Fallback khi chưa có OPENROUTER_API_KEY hoặc OpenRouter tạm gián đoạn
   */
  private async runGroundedFallback(options: {
    userId: bigint;
    conversationCourseId: bigint | null;
    materialIds: bigint[];
    userPrompt: string;
    collectedCitations: CitationSource[];
    emitStatus?: (step: string, message: string) => void;
  }): Promise<{ content: string; toolTrace: Array<{ name: string; status: string }> }> {
    const norm = normalizeVietnamese(options.userPrompt);
    const sections: string[] = [];
    const toolTrace: Array<{ name: string; status: string }> = [];

    const wantsSchedule =
      norm.includes('lich hoc') ||
      norm.includes('thoi khoa bieu') ||
      norm.includes('ranh') ||
      norm.includes('phong hoc') ||
      norm.includes('tiet');
    const wantsPerformance =
      norm.includes('gpa') ||
      norm.includes('cpa') ||
      norm.includes('diem') ||
      norm.includes('mon') ||
      norm.includes('rot') ||
      norm.includes('tin chi');
    const wantsTasks =
      norm.includes('task') ||
      norm.includes('deadline') ||
      norm.includes('cong viec') ||
      norm.includes('bai tap') ||
      norm.includes('viec can lam');

    if (wantsSchedule) {
      options.emitStatus?.('calling_tool', 'Đang tra cứu thời khóa biểu từ academic-service...');
      const res = await internalClientService
        .getUserSchedule(options.userId)
        .catch(() => null);
      if (res) {
        toolTrace.push({ name: 'get_student_schedule', status: 'ok' });
        const preview = res.occurrences
          .slice(0, 6)
          .map(
            (o) =>
              `- **${o.date} (${o.dayLabel}) ${o.startTime}–${o.endTime}**: ${o.courseName}${
                o.room ? ` — Phòng ${o.room}` : ''
              }`
          )
          .join('\n');
        sections.push(
          `### Lịch học tuần (${res.range.startDate} → ${res.range.endDate})\n` +
            (preview || '- Hiện chưa có buổi học cố định nào trong khoảng thời gian này.')
        );
      }
    }

    if (wantsPerformance) {
      options.emitStatus?.('calling_tool', 'Đang lấy kết quả học tập từ academic-service...');
      const perf = await internalClientService
        .getUserPerformanceSummary(options.userId)
        .catch(() => null);
      if (perf) {
        toolTrace.push({ name: 'get_academic_performance', status: 'ok' });
        sections.push(
          `### Tổng quan kết quả học tập\n` +
            `- **CPA tích lũy**: ${perf.overall.cpa4 ?? 'Chưa có'}/4.0 (${
              perf.overall.cpa10 ?? 'Chưa có'
            }/10) — Học lực: **${perf.overall.academicStanding || 'Chưa xếp loại'}**\n` +
            `- **Tín chỉ tích lũy**: ${perf.overall.accumulatedCredits}/${perf.overall.totalRequiredCredits} (${perf.overall.completionPercentage}%)\n` +
            `- **Môn đang học có rủi ro**: ${perf.coursesNeedingAttention.atRiskInProgress.length} môn`
        );
      }
    }

    if (wantsTasks) {
      options.emitStatus?.('calling_tool', 'Đang kiểm tra công việc tồn đọng từ task-service...');
      const workload = await internalClientService.getUserWorkload(options.userId, 14).catch(() => null);
      if (workload) {
        toolTrace.push({ name: 'get_pending_workload', status: 'ok' });
        const topTasks = workload.pendingTasks
          .slice(0, 5)
          .map(
            (t) =>
              `- **[${t.priority}]** ${t.title}${
                t.dueDate ? ` (Hạn: ${t.dueDate.slice(0, 10)})` : ''
              }`
          )
          .join('\n');
        sections.push(
          `### Công việc đang chờ xử lý (${workload.summary.pendingTasksCount} task, ${workload.summary.overdueCount} quá hạn)\n` +
            (topTasks || '- Hiện bạn không có task tồn đọng.')
        );
      }
    }

    const wantsAcademicKnowledge =
      norm.includes('nien giam') ||
      norm.includes('tien quyet') ||
      norm.includes('chuong trinh') ||
      norm.includes('hoc ky') ||
      norm.includes('hoc ki') ||
      norm.includes('diem') ||
      norm.includes('mon ');

    if (wantsAcademicKnowledge) {
      options.emitStatus?.('searching_materials', 'Đang tra cứu RAG Niên giám, Học kỳ & Điểm số...');
      const acadRag = await ragService
        .searchAcademicKnowledge({
          userId: options.userId,
          query: options.userPrompt,
          topK: 4,
        })
        .catch(() => null);
      if (acadRag && acadRag.chunks.length > 0) {
        toolTrace.push({ name: 'search_academic_knowledge', status: acadRag.mode });
        options.collectedCitations.push(...acadRag.citations);
        const snippets = acadRag.chunks
          .slice(0, 3)
          .map((c) => `- **${c.title}**:\n${c.chunkText.slice(0, 350).trim()}`)
          .join('\n\n');
        sections.push(`### Thông tin tra cứu từ Niên giám, Học kỳ & Môn học\n${snippets}`);
      }
    }

    if (
      options.materialIds.length > 0 ||
      options.conversationCourseId !== null ||
      sections.length === 0
    ) {
      options.emitStatus?.('searching_materials', 'Đang tìm kiếm trong kho tài liệu RAG...');
      const rag = await ragService
        .hybridSearch({
          userId: options.userId,
          query: options.userPrompt,
          courseId: options.conversationCourseId,
          materialIds: options.materialIds.length > 0 ? options.materialIds : undefined,
          topK: 4,
        })
        .catch(() => null);

      if (rag && rag.chunks.length > 0) {
        toolTrace.push({ name: 'search_course_materials', status: 'ok' });
        options.collectedCitations.push(...rag.citations);
        const snippets = rag.chunks
          .slice(0, 3)
          .map(
            (c) =>
              `- **${c.title} (Đoạn #${c.chunkIndex + 1})**: ${c.chunkText.slice(0, 260).trim()}${
                c.chunkText.length > 260 ? '...' : ''
              }`
          )
          .join('\n');
        sections.push(`### Trích đoạn liên quan từ tài liệu môn học\n${snippets}`);
      }
    }

    if (sections.length === 0) {
      sections.push(
        `Mình đã ghi nhận câu hỏi: **"${options.userPrompt}"**.\n` +
          `Hiện chưa có đoạn tài liệu khớp hoặc API OpenRouter chưa được cấu hình key thực tế trong \`.env\` (\`OPENROUTER_API_KEY\`).`
      );
    } else {
      sections.push(
        `> *Ghi chú: Phản hồi trên được tổng hợp trực tiếp từ dữ liệu hệ thống (Grounded Fallback Mode). Hãy thêm \`OPENROUTER_API_KEY\` vào \`.env\` để kích hoạt suy luận ngôn ngữ tự nhiên đầy đủ.*`
      );
    }

    return { content: sections.join('\n\n'), toolTrace };
  }

  private async maybeRefreshRollingSummary(conversationId: bigint, userId: bigint) {
    const totalCount = await prisma.aiMessage.count({
      where: {
        conversation_id: conversationId,
        role: { in: [MessageRole.USER, MessageRole.ASSISTANT] },
      },
    });

    if (totalCount < 16 || totalCount % 6 !== 0) {
      return;
    }

    const olderMessages = await prisma.aiMessage.findMany({
      where: {
        conversation_id: conversationId,
        user_id: userId,
        role: { in: [MessageRole.USER, MessageRole.ASSISTANT] },
      },
      orderBy: { created_at: 'asc' },
      take: Math.max(0, totalCount - SLIDING_WINDOW_SIZE),
    });

    if (olderMessages.length === 0) return;

    const transcript = olderMessages
      .map((m) => `${m.role === MessageRole.USER ? 'Sinh viên' : 'AI'}: ${m.content.slice(0, 400)}`)
      .join('\n');

    if (openRouterService.isConfigured()) {
      try {
        const res = await openRouterService.createChatCompletion({
          taskType: 'chat',
          messages: [
            {
              role: 'system',
              content:
                'Hãy tóm tắt ngắn gọn (tối đa 180 từ) các chủ đề, mục tiêu và thông tin quan trọng trong đoạn hội thoại học tập sau bằng tiếng Việt.',
            },
            { role: 'user', content: transcript },
          ],
          temperature: 0.2,
          maxTokens: 350,
        });
        if (res.content.trim()) {
          await prisma.aiConversation.update({
            where: { id: conversationId },
            data: { rolling_summary: res.content.trim() },
          });
        }
      } catch (err) {
        logger.warn('Failed updating rolling_summary:', err);
      }
    }
  }

  /**
   * Gửi tin nhắn vào cuộc hội thoại (hỗ trợ cả Streaming SSE & JSON Response)
   */
  async sendMessage(options: {
    userId: bigint;
    conversationId: bigint;
    content: string;
    materialIds?: bigint[];
    stream?: boolean;
    res?: Response;
  }) {
    const conversation = await prisma.aiConversation.findFirst({
      where: { id: options.conversationId, user_id: options.userId },
    });

    if (!conversation) {
      throw new AppError(404, 'ERR_AI_CONVERSATION_NOT_FOUND', 'Không tìm thấy cuộc hội thoại.');
    }

    const materialIds = options.materialIds || [];
    const sseMode = Boolean(options.stream && options.res);
    const res = options.res;

    if (sseMode && res) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    }

    const emitStatus = (step: string, message: string) => {
      if (sseMode && res) {
        writeSseEvent(res, 'status', { step, message });
      }
    };

    try {
      if (materialIds.length > 0) {
        emitStatus('indexing_materials', 'Đang chuẩn bị chỉ mục RAG cho tài liệu đính kèm...');
        for (const mId of materialIds) {
          await ragService.indexMaterial(options.userId, mId).catch((err) => {
            logger.warn(`Failed indexing material ${mId}: ${err?.message || err}`);
          });
        }
      }

      const userMessage = await prisma.aiMessage.create({
        data: {
          conversation_id: options.conversationId,
          user_id: options.userId,
          role: MessageRole.USER,
          content: options.content.trim(),
        },
      });

      const recentMessages = await prisma.aiMessage.findMany({
        where: {
          conversation_id: options.conversationId,
          user_id: options.userId,
          role: { in: [MessageRole.USER, MessageRole.ASSISTANT] },
        },
        orderBy: { created_at: 'desc' },
        take: SLIDING_WINDOW_SIZE,
      });

      const historyMessages: OpenRouterMessage[] = recentMessages
        .reverse()
        .map((m) => ({
          role: m.role === MessageRole.USER ? 'user' : 'assistant',
          content: m.content,
        }));

      const baseMessages: OpenRouterMessage[] = [
        { role: 'system', content: this.buildSystemPrompt(conversation) },
        ...historyMessages,
      ];
      const llmMessages: OpenRouterMessage[] = [...baseMessages];

      const collectedCitations: CitationSource[] = [];
      const toolTrace: Array<{ name: string; status: string }> = [];
      let finalContent = '';
      let modelUsed = 'grounded-fallback';
      let totalPromptTokens = 0;
      let totalCompletionTokens = 0;

      if (!openRouterService.isConfigured()) {
        const fallback = await this.runGroundedFallback({
          userId: options.userId,
          conversationCourseId: conversation.course_id,
          materialIds,
          userPrompt: options.content,
          collectedCitations,
          emitStatus,
        });
        finalContent = fallback.content;
        toolTrace.push(...fallback.toolTrace);
        if (sseMode && res) {
          for (const chunk of finalContent.match(/.{1,40}(\s|$)/g) || [finalContent]) {
            writeSseEvent(res, 'token', { delta: chunk });
          }
        }
      } else {
        try {
          emitStatus('thinking', 'Đang phân tích câu hỏi...');
          let iteration = 0;

          while (iteration < env.AI_MAX_TOOL_ITERATIONS) {
            iteration++;

            if (sseMode && res) {
              // Ở bước đầu tiên vẫn check tool_calls qua streamChatCompletion
              let streamedAnyToken = false;
              const stepResult = await openRouterService.streamChatCompletion({
                taskType: 'chat',
                messages: llmMessages,
                tools: AGENT_TOOLS,
                onToken: (delta) => {
                  streamedAnyToken = true;
                  writeSseEvent(res, 'token', { delta });
                },
                onFailover: (info) => emitStatus('failover', info.message),
              });

              modelUsed = stepResult.modelUsed;
              totalPromptTokens += stepResult.promptTokens;
              totalCompletionTokens += stepResult.completionTokens;

              if (stepResult.toolCalls.length > 0 && !streamedAnyToken) {
                llmMessages.push({
                  role: 'assistant',
                  content: stepResult.content || null,
                  tool_calls: stepResult.toolCalls,
                  ...(stepResult.extraContent ? { extra_content: stepResult.extraContent } : {}),
                });

                for (const tc of stepResult.toolCalls) {
                  emitStatus('calling_tool', `Đang thực thi công cụ ${tc.function.name}...`);
                  const exec = await this.executeToolCall(
                    options.userId,
                    conversation.course_id,
                    materialIds,
                    tc,
                    collectedCitations
                  );
                  toolTrace.push({ name: exec.name, status: exec.statusLabel });
                  llmMessages.push({
                    role: 'tool',
                    tool_call_id: tc.id,
                    name: exec.name,
                    content: exec.resultJson,
                  });
                }
                continue;
              }

              finalContent = stepResult.content;
              break;
            } else {
              const stepResult = await openRouterService.createChatCompletion({
                taskType: 'chat',
                messages: llmMessages,
                tools: AGENT_TOOLS,
                onFailover: (info) => emitStatus('failover', info.message),
              });

              modelUsed = stepResult.modelUsed;
              totalPromptTokens += stepResult.promptTokens;
              totalCompletionTokens += stepResult.completionTokens;

              if (stepResult.toolCalls.length > 0) {
                llmMessages.push({
                  role: 'assistant',
                  content: stepResult.content || null,
                  tool_calls: stepResult.toolCalls,
                  ...(stepResult.extraContent ? { extra_content: stepResult.extraContent } : {}),
                });

                for (const tc of stepResult.toolCalls) {
                  const exec = await this.executeToolCall(
                    options.userId,
                    conversation.course_id,
                    materialIds,
                    tc,
                    collectedCitations
                  );
                  toolTrace.push({ name: exec.name, status: exec.statusLabel });
                  llmMessages.push({
                    role: 'tool',
                    tool_call_id: tc.id,
                    name: exec.name,
                    content: exec.resultJson,
                  });
                }
                continue;
              }

              finalContent = stepResult.content;
              break;
            }
          }

          if (!finalContent.trim()) {
            const finalStep = await openRouterService.createChatCompletion({
              taskType: 'chat',
              messages: llmMessages,
              toolChoice: 'none',
              onFailover: (info) => emitStatus('failover', info.message),
            });
            finalContent = finalStep.content;
            modelUsed = finalStep.modelUsed;
            totalPromptTokens += finalStep.promptTokens;
            totalCompletionTokens += finalStep.completionTokens;
            if (sseMode && res && finalContent) {
              writeSseEvent(res, 'token', { delta: finalContent });
            }
          }
        } catch (err: any) {
          const msg = String(err?.message || err);
          logger.warn(`OpenRouter tool/stream error: ${msg}`);

          // Chỉ thử gọi lại chat thuần (không kèm tools) nếu model không hỗ trợ tool calling / lỗi 400
          const isToolCallingCompatError =
            err?.statusCode === 400 ||
            /\b(tool|tools|function_call|tool_calls|stream_options)\b/i.test(msg);

          if (isToolCallingCompatError) {
            const fallback = await this.runGroundedFallback({
              userId: options.userId,
              conversationCourseId: conversation.course_id,
              materialIds,
              userPrompt: options.content,
              collectedCitations,
              emitStatus,
            });

            const plainMessages: OpenRouterMessage[] = [
              ...baseMessages,
              {
                role: 'system',
                content: `Ngữ cảnh dữ liệu thực đã thu thập từ hệ thống:\n${fallback.content}`,
              },
            ];

            try {
              if (sseMode && res) {
                const plainStream = await openRouterService.streamChatCompletion({
                  taskType: 'chat',
                  messages: plainMessages,
                  onToken: (delta) => writeSseEvent(res, 'token', { delta }),
                  onFailover: (info) => emitStatus('failover', info.message),
                });
                finalContent = plainStream.content;
                modelUsed = plainStream.modelUsed;
                totalPromptTokens += plainStream.promptTokens;
                totalCompletionTokens += plainStream.completionTokens;
              } else {
                const plainRes = await openRouterService.createChatCompletion({
                  taskType: 'chat',
                  messages: plainMessages,
                  onFailover: (info) => emitStatus('failover', info.message),
                });
                finalContent = plainRes.content;
                modelUsed = plainRes.modelUsed;
                totalPromptTokens += plainRes.promptTokens;
                totalCompletionTokens += plainRes.completionTokens;
              }
              toolTrace.push(...fallback.toolTrace);
            } catch (retryErr: any) {
              await prisma.aiMessage.delete({ where: { id: userMessage.id } }).catch(() => {});
              if (retryErr instanceof AppError) {
                throw retryErr;
              }
              throw new AppError(
                502,
                'ERR_AI_STREAM_FAILED',
                String(retryErr?.message || retryErr || 'Lỗi kết nối AI.')
              );
            }
          } else {
            await prisma.aiMessage.delete({ where: { id: userMessage.id } }).catch(() => {});
            if (err instanceof AppError) {
              throw err;
            }
            throw new AppError(502, 'ERR_AI_STREAM_FAILED', msg || 'Lỗi xử lý hội thoại AI.');
          }
        }
      }

      const assistantMessage = await prisma.aiMessage.create({
        data: {
          conversation_id: options.conversationId,
          user_id: options.userId,
          role: MessageRole.ASSISTANT,
          content: finalContent.trim() || 'Mình chưa thể tạo phản hồi lúc này, bạn thử lại nhé.',
          citations: collectedCitations as any,
          tool_calls: toolTrace.length > 0 ? (toolTrace as any) : undefined,
          model_used: modelUsed,
          prompt_tokens: totalPromptTokens || null,
          completion_tokens: totalCompletionTokens || null,
        },
      });

      const autoTitle =
        conversation.title === 'Cuộc hội thoại mới'
          ? options.content.trim().slice(0, 72)
          : conversation.title;

      await prisma.aiConversation.update({
        where: { id: options.conversationId },
        data: {
          title: autoTitle,
          last_message_at: new Date(),
        },
      });

      await this.maybeRefreshRollingSummary(options.conversationId, options.userId);

      const formattedUser = this.formatMessage(userMessage);
      const formattedAssistant = this.formatMessage(assistantMessage);

      if (sseMode && res) {
        if (collectedCitations.length > 0) {
          writeSseEvent(res, 'citations', { sources: collectedCitations });
        }
        writeSseEvent(res, 'done', {
          conversationId: options.conversationId.toString(),
          userMessage: formattedUser,
          assistantMessage: formattedAssistant,
          usage: {
            modelUsed,
            promptTokens: totalPromptTokens,
            completionTokens: totalCompletionTokens,
          },
        });
        res.end();
        return null;
      }

      return {
        conversationId: options.conversationId.toString(),
        userMessage: formattedUser,
        assistantMessage: formattedAssistant,
        citations: collectedCitations,
        usage: {
          modelUsed,
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
        },
      };
    } catch (error: any) {
      if (sseMode && res) {
        writeSseEvent(res, 'error', {
          code: error?.code || 'ERR_AI_STREAM_FAILED',
          message: error?.message || 'Lỗi xử lý hội thoại AI.',
          ...(error?.details ? { details: error.details } : {}),
        });
        res.end();
        return null;
      }
      throw error;
    }
  }
}

export const conversationService = new ConversationService();
