import OpenAI from 'openai';
import { env } from '../config/env';

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export const SYSTEM_PROMPT = `Bạn là MentorAI - một trợ lý học tập thông minh.
Nhiệm vụ của bạn là hỗ trợ học sinh/sinh viên trong quá trình học tập (giải thích khái niệm, phương pháp học tập).
Bạn sử dụng phương pháp đặt câu hỏi Socrates để gợi mở tư duy, giúp người dùng tự hiểu vấn đề.
Bạn luôn phản hồi bằng tiếng Việt.
Bạn phải từ chối lịch sự các yêu cầu không liên quan đến học tập.
Sử dụng markdown để định dạng văn bản cho dễ đọc (ví dụ: in đậm, danh sách, khối mã).`;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export const streamChatCompletion = async (
  messages: ChatMessage[],
  onChunk: (chunk: string) => void,
  onDone: (usage: { promptTokens: number; completionTokens: number; totalTokens: number }) => Promise<void> | void,
  signal?: AbortSignal
) => {
  // Graceful fallback for local development when OPENAI_API_KEY has not been set
  const isPlaceholderKey = !env.OPENAI_API_KEY || env.OPENAI_API_KEY.includes('your_') || env.OPENAI_API_KEY === 'default';
  if (isPlaceholderKey) {
    const lastUserMsg = messages.filter(m => m.role === 'user').pop()?.content || '';
    const mockReply = `Xin chào! Tôi là **MentorAI** - Trợ lý học tập thông minh của bạn. 🎓\n\nTôi đã nhận được câu hỏi của bạn: _"${lastUserMsg}"_.\n\n⚠️ **Lưu ý cấu hình:** Service AI đã khởi chạy thành công ở chế độ Development. Để kích hoạt câu trả lời trực tiếp từ mô hình trí tuệ nhân tạo **${env.DEFAULT_AI_MODEL}**, bạn vui lòng cập nhật khóa \`OPENAI_API_KEY\` thật trong file \`services/ai-assistant-service/.env\` nhé!`;
    
    // Simulate natural typing stream
    const words = mockReply.split(' ');
    for (const word of words) {
      if (signal?.aborted) break;
      onChunk(word + ' ');
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    await onDone({ promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    return;
  }

  try {
    const stream = await openai.chat.completions.create(
      {
        model: env.DEFAULT_AI_MODEL,
        messages,
        stream: true,
        stream_options: { include_usage: true }
      },
      { signal }
    );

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

    await onDone({
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      totalTokens: usage.total_tokens
    });
  } catch (error: any) {
    if (signal?.aborted || error?.name === 'AbortError') {
      return; // Gracefully handle client abort
    }
    throw error;
  }
};

export const chatCompletion = async (messages: ChatMessage[]) => {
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
