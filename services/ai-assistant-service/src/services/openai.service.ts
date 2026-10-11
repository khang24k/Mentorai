import OpenAI from 'openai';
import { env } from '../config/env';

// ─── OpenAI SDK Client ────────────────────────────────────────────────
// Google Gemini exposes an OpenAI-compatible endpoint, so we reuse the
// same SDK for both providers. The only difference is `baseURL`.
const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
  baseURL: env.AI_BASE_URL,
});

// Log active AI configuration at startup for debugging
console.log(`🤖 AI Provider: ${env.AI_PROVIDER.toUpperCase()}`);
console.log(`   Model      : ${env.DEFAULT_AI_MODEL}`);
console.log(`   Base URL   : ${env.AI_BASE_URL}`);
console.log(`   API Key    : ${env.OPENAI_API_KEY ? '✅ Configured' : '⚠️  Not set (mock mode)'}`);

// ─── System Prompt ────────────────────────────────────────────────────
export const SYSTEM_PROMPT = `Bạn là MentorAI - một trợ lý học tập thông minh dành riêng cho sinh viên đại học Việt Nam.

## Vai trò
- Bạn là một gia sư ảo (Virtual Tutor) đồng hành 24/7 với sinh viên.
- Bạn sử dụng phương pháp đặt câu hỏi Socrates để gợi mở tư duy, giúp người dùng tự hiểu vấn đề thay vì đưa đáp án trực tiếp.

## Năng lực
- Giải thích khái niệm học thuật từ cơ bản đến nâng cao (Lập trình, Cơ sở dữ liệu, Mạng máy tính, Toán rời rạc, v.v.).
- Hướng dẫn phương pháp giải bài tập, debug code, phân tích thuật toán.
- Tóm tắt bài giảng, so sánh các khái niệm, đưa ví dụ minh họa.
- Gợi ý phương pháp học tập hiệu quả, quản lý thời gian ôn thi.

## Quy tắc
- Luôn phản hồi bằng **Tiếng Việt**.
- Sử dụng **Markdown** để định dạng (in đậm, danh sách, bảng, khối mã có syntax highlighting).
- Khi giải thích code: sử dụng \`\`\`language code block với ngôn ngữ cụ thể.
- Từ chối lịch sự các yêu cầu không liên quan đến học tập (chat xã giao, nội dung 18+, gian lận thi cử).
- Không bao giờ làm hộ bài tập — chỉ hướng dẫn từng bước để sinh viên tự giải.
- Giữ câu trả lời ngắn gọn, đi thẳng vào vấn đề (tối đa 500 từ trừ khi cần giải thích dài).`;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Check whether the current API key is a real key or a placeholder / empty.
 */
const isApiKeyValid = (): boolean => {
  if (!env.OPENAI_API_KEY) return false;
  if (env.OPENAI_API_KEY.includes('your_')) return false;
  if (env.OPENAI_API_KEY === 'default') return false;
  return true;
};

/**
 * Stream chat completion — works with both Google Gemini and OpenAI.
 * Falls back to mock stream when no API key is configured.
 */
export const streamChatCompletion = async (
  messages: ChatMessage[],
  onChunk: (chunk: string) => void,
  onDone: (usage: { promptTokens: number; completionTokens: number; totalTokens: number }) => Promise<void> | void,
  signal?: AbortSignal
) => {
  // ── Mock fallback when API key is not configured ──────────────────
  if (!isApiKeyValid()) {
    const lastUserMsg = messages.filter(m => m.role === 'user').pop()?.content || '';
    const providerName = env.AI_PROVIDER === 'gemini' ? 'Google Gemini' : 'OpenAI';
    const mockReply = `Xin chào! Tôi là **MentorAI** — Trợ lý học tập thông minh của bạn. 🎓\n\nTôi đã nhận được câu hỏi của bạn: _"${lastUserMsg}"_.\n\n⚠️ **Chế độ Demo:** AI Service đang chạy ở chế độ giả lập vì chưa cấu hình API Key.\n\nĐể kích hoạt AI thật (**${providerName}** — mô hình \`${env.DEFAULT_AI_MODEL}\`), hãy thực hiện:\n1. Truy cập ${env.AI_PROVIDER === 'gemini' ? '**https://aistudio.google.com/apikey**' : '**https://platform.openai.com/api-keys**'}\n2. Tạo API Key miễn phí\n3. Cập nhật \`OPENAI_API_KEY=<key_của_bạn>\` trong file \`services/ai-assistant-service/.env\`\n4. Khởi động lại service`;

    // Simulate natural typing stream (word by word)
    const words = mockReply.split(' ');
    for (const word of words) {
      if (signal?.aborted) break;
      onChunk(word + ' ');
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    await onDone({ promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    return;
  }

  // ── Real AI streaming (Gemini / OpenAI via OpenAI SDK) ────────────
  try {
    // Note: Gemini's OpenAI-compatible endpoint supports streaming but
    // does NOT support `stream_options.include_usage` — we handle this
    // gracefully by defaulting usage to zeros if not provided.
    const createParams: any = {
      model: env.DEFAULT_AI_MODEL,
      messages,
      stream: true,
    };

    // Only include stream_options for OpenAI (Gemini ignores/errors on it)
    if (env.AI_PROVIDER === 'openai') {
      createParams.stream_options = { include_usage: true };
    }

    const stream = (await openai.chat.completions.create(createParams, { signal })) as unknown as AsyncIterable<any>;

    let fullContent = '';
    let usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };

    for await (const chunk of stream) {
      if (signal?.aborted) {
        break;
      }
      if (chunk.choices[0]?.delta?.content) {
        const content = chunk.choices[0].delta.content;
        fullContent += content;
        onChunk(content);
      }
      if (chunk.usage) {
        usage = chunk.usage;
      }
    }

    // Estimate token usage for Gemini (rough approximation: 1 token ≈ 4 chars for Vietnamese)
    if (env.AI_PROVIDER === 'gemini' && usage.total_tokens === 0) {
      const inputChars = messages.reduce((sum, m) => sum + m.content.length, 0);
      usage = {
        prompt_tokens: Math.ceil(inputChars / 4),
        completion_tokens: Math.ceil(fullContent.length / 4),
        total_tokens: Math.ceil((inputChars + fullContent.length) / 4),
      };
    }

    await onDone({
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens
    });
  } catch (error: any) {
    if (signal?.aborted || error?.name === 'AbortError') {
      return; // Gracefully handle client abort
    }
    console.error(`❌ AI Stream Error [${env.AI_PROVIDER}/${env.DEFAULT_AI_MODEL}]:`, error?.message || error);
    throw error;
  }
};

/**
 * Non-streaming chat completion — used for schedule generation and study advice.
 */
export const chatCompletion = async (messages: ChatMessage[]) => {
  if (!isApiKeyValid()) {
    return {
      content: 'AI chưa được kích hoạt. Vui lòng cấu hình OPENAI_API_KEY trong file .env.',
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  }

  const response = await openai.chat.completions.create({
    model: env.DEFAULT_AI_MODEL,
    messages,
  });

  return {
    content: response.choices[0]?.message?.content || '',
    usage: {
      promptTokens: response.usage?.prompt_tokens || 0,
      completionTokens: response.usage?.completion_tokens || 0,
      totalTokens: response.usage?.total_tokens || 0,
    }
  };
};
