import { env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';
import {
  OpenRouterMessage,
  OpenRouterToolCall,
  OpenRouterToolDefinition,
} from '../types';
import { logger } from '../utils/logger';

export type AiTaskType = 'chat' | 'reasoning';

export interface ChatCompletionResult {
  content: string;
  toolCalls: OpenRouterToolCall[];
  extraContent?: Record<string, any>;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  finishReason: string | null;
}

export class OpenRouterService {
  isConfigured(): boolean {
    const key = env.OPENROUTER_API_KEY;
    return Boolean(key && key.length > 10 && !key.includes('xxxxxxxx'));
  }

  private isOpenRouterGateway(): boolean {
    return env.OPENROUTER_BASE_URL.toLowerCase().includes('openrouter.ai');
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    };
    if (this.isOpenRouterGateway()) {
      headers['HTTP-Referer'] = env.OPENROUTER_SITE_URL;
      headers['X-Title'] = env.OPENROUTER_APP_NAME;
    }
    return headers;
  }

  private resolveModels(taskType: AiTaskType): { primary: string; fallbacks: string[] } {
    const primary = taskType === 'reasoning' ? env.AI_MODEL_REASONING : env.AI_MODEL_CHAT;
    const candidates = [primary, env.AI_MODEL_FALLBACK, env.AI_MODEL_CHAT].filter(Boolean);
    const unique = Array.from(new Set(candidates));
    return {
      primary: unique[0],
      fallbacks: unique.slice(1),
    };
  }

  async createChatCompletion(options: {
    taskType?: AiTaskType;
    messages: OpenRouterMessage[];
    tools?: OpenRouterToolDefinition[];
    toolChoice?: 'auto' | 'none';
    temperature?: number;
    maxTokens?: number;
    responseFormat?: Record<string, any>;
  }): Promise<ChatCompletionResult> {
    if (!this.isConfigured()) {
      throw new AppError(
        503,
        'ERR_AI_NOT_CONFIGURED',
        'OPENROUTER_API_KEY chưa được cấu hình.'
      );
    }

    const { primary, fallbacks } = this.resolveModels(options.taskType || 'chat');
    const modelsToTry = this.isOpenRouterGateway() ? [primary] : [primary, ...fallbacks];
    let lastError: AppError | null = null;

    for (let idx = 0; idx < modelsToTry.length; idx++) {
      const currentModel = modelsToTry[idx];
      const body: Record<string, any> = {
        model: currentModel,
        messages: options.messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens ?? 2500,
      };

      if (this.isOpenRouterGateway() && fallbacks.length > 0) {
        body.models = [primary, ...fallbacks];
        body.route = 'fallback';
      }
      if (options.tools && options.tools.length > 0) {
        body.tools = options.tools;
        body.tool_choice = options.toolChoice || 'auto';
      }
      if (options.responseFormat) {
        body.response_format = options.responseFormat;
      }

      const response = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(env.OPENROUTER_TIMEOUT_MS),
      });

      const text = await response.text().catch(() => '');
      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data?.choices?.[0]) {
        const errMsg =
          data?.error?.message ||
          (Array.isArray(data) ? data[0]?.error?.message : null) ||
          `AI API lỗi (HTTP ${response.status}).`;
        logger.warn(`Chat completion failed on ${currentModel} (HTTP ${response.status}): ${errMsg}`);
        lastError = new AppError(
          response.status === 429 ? 429 : 502,
          'ERR_OPENROUTER_FAILED',
          errMsg
        );
        if (idx < modelsToTry.length - 1 && [404, 429, 500, 502, 503, 504].includes(response.status)) {
          continue;
        }
        throw lastError;
      }

      const choice = data.choices[0];
      const message = choice.message || {};

      return {
        content: typeof message.content === 'string' ? message.content : '',
        toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
        ...(message.extra_content ? { extraContent: message.extra_content } : {}),
        modelUsed: data.model || currentModel,
        promptTokens: Number(data.usage?.prompt_tokens || 0),
        completionTokens: Number(data.usage?.completion_tokens || 0),
        finishReason: choice.finish_reason || null,
      };
    }

    throw lastError || new AppError(502, 'ERR_OPENROUTER_FAILED', 'AI API không phản hồi.');
  }

  /**
   * Stream chat completion từ OpenRouter SSE (trả token realtime + thu thập tool_calls nếu có)
   */
  async streamChatCompletion(options: {
    taskType?: AiTaskType;
    messages: OpenRouterMessage[];
    tools?: OpenRouterToolDefinition[];
    temperature?: number;
    maxTokens?: number;
    onToken: (delta: string) => void;
    signal?: AbortSignal;
  }): Promise<ChatCompletionResult> {
    if (!this.isConfigured()) {
      throw new AppError(
        503,
        'ERR_AI_NOT_CONFIGURED',
        'OPENROUTER_API_KEY chưa được cấu hình.'
      );
    }

    const { primary, fallbacks } = this.resolveModels(options.taskType || 'chat');
    const modelsToTry = this.isOpenRouterGateway() ? [primary] : [primary, ...fallbacks];
    let response: Response | null = null;
    let activeModel = primary;
    let lastStreamErr = '';

    for (let idx = 0; idx < modelsToTry.length; idx++) {
      const currentModel = modelsToTry[idx];
      const body: Record<string, any> = {
        model: currentModel,
        messages: options.messages,
        temperature: options.temperature ?? 0.35,
        max_tokens: options.maxTokens ?? 2500,
        stream: true,
      };

      if (this.isOpenRouterGateway() && fallbacks.length > 0) {
        body.models = [primary, ...fallbacks];
        body.route = 'fallback';
      }
      if (options.tools && options.tools.length > 0) {
        body.tools = options.tools;
        body.tool_choice = 'auto';
      }

      const timeoutSignal = AbortSignal.timeout(env.OPENROUTER_TIMEOUT_MS);
      const combinedSignal = options.signal
        ? AbortSignal.any([options.signal, timeoutSignal])
        : timeoutSignal;

      const candidate = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(body),
        signal: combinedSignal,
      });

      if (candidate.ok && candidate.body) {
        response = candidate;
        activeModel = currentModel;
        break;
      }

      const errText = await candidate.text().catch(() => '');
      lastStreamErr = `AI streaming lỗi trên ${currentModel} (HTTP ${candidate.status}): ${errText.slice(0, 200)}`;
      logger.warn(lastStreamErr);

      if (
        idx < modelsToTry.length - 1 &&
        [404, 429, 500, 502, 503, 504].includes(candidate.status)
      ) {
        continue;
      }

      throw new AppError(
        candidate.status === 429 ? 429 : 502,
        'ERR_OPENROUTER_STREAM_FAILED',
        lastStreamErr
      );
    }

    if (!response || !response.body) {
      throw new AppError(
        502,
        'ERR_OPENROUTER_STREAM_FAILED',
        lastStreamErr || 'AI streaming không phản hồi.'
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let content = '';
    let modelUsed = activeModel;
    let promptTokens = 0;
    let completionTokens = 0;
    let finishReason: string | null = null;
    let messageExtraContent: Record<string, any> | undefined;
    const toolCallsMap = new Map<number, OpenRouterToolCall>();

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(':') || !line.startsWith('data:')) continue;

        const payloadStr = line.slice(5).trim();
        if (payloadStr === '[DONE]') continue;

        let parsed: any;
        try {
          parsed = JSON.parse(payloadStr);
        } catch {
          continue;
        }

        if (parsed.model) modelUsed = parsed.model;
        if (parsed.usage) {
          promptTokens = Number(parsed.usage.prompt_tokens || promptTokens);
          completionTokens = Number(parsed.usage.completion_tokens || completionTokens);
        }

        const choice = parsed.choices?.[0];
        if (!choice) continue;
        if (choice.finish_reason) finishReason = choice.finish_reason;

        const delta = choice.delta || {};
        if (delta.extra_content) {
          messageExtraContent = delta.extra_content;
        }
        if (typeof delta.content === 'string' && delta.content.length > 0) {
          content += delta.content;
          options.onToken(delta.content);
        }

        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = Number(tc.index ?? 0);
            const existing: OpenRouterToolCall = toolCallsMap.get(idx) || {
              id: tc.id || `call_${idx}`,
              type: 'function',
              function: { name: '', arguments: '' },
            };
            if (tc.id) existing.id = tc.id;
            if (tc.function?.name) existing.function.name += tc.function.name;
            if (tc.function?.arguments) existing.function.arguments += tc.function.arguments;
            if (tc.extra_content) {
              existing.extra_content = tc.extra_content;
            }
            toolCallsMap.set(idx, existing);
          }
        }
      }
    }

    return {
      content,
      toolCalls: Array.from(toolCallsMap.values()),
      ...(messageExtraContent ? { extraContent: messageExtraContent } : {}),
      modelUsed,
      promptTokens,
      completionTokens,
      finishReason,
    };
  }

  /**
   * Bóc tách JSON an toàn từ phản hồi LLM + Self-Healing Retry theo validator
   */
  async createStructuredJson<T>(options: {
    taskType?: AiTaskType;
    messages: OpenRouterMessage[];
    schemaName: string;
    jsonSchema?: Record<string, any>;
    validateFn: (raw: unknown) => { ok: true; value: T } | { ok: false; error: string };
    temperature?: number;
    maxTokens?: number;
    maxRetries?: number;
  }): Promise<{
    data: T;
    modelUsed: string;
    promptTokens: number;
    completionTokens: number;
  }> {
    const workingMessages: OpenRouterMessage[] = [...options.messages];
    const maxRetries = options.maxRetries ?? 1;
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let lastError = 'Output JSON không hợp lệ.';

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      let responseFormat: Record<string, any> = { type: 'json_object' };
      if (options.jsonSchema && attempt === 0) {
        responseFormat = {
          type: 'json_schema',
          json_schema: {
            name: options.schemaName,
            strict: true,
            schema: options.jsonSchema,
          },
        };
      }

      let completion: ChatCompletionResult;
      try {
        completion = await this.createChatCompletion({
          taskType: options.taskType || 'reasoning',
          messages: workingMessages,
          temperature: options.temperature ?? 0.2,
          maxTokens: options.maxTokens ?? 3000,
          responseFormat,
        });
      } catch (err: any) {
        // Một số model trên OpenRouter không hỗ trợ json_schema -> fallback sang json_object
        if (options.jsonSchema && attempt === 0) {
          completion = await this.createChatCompletion({
            taskType: options.taskType || 'reasoning',
            messages: workingMessages,
            temperature: options.temperature ?? 0.2,
            maxTokens: options.maxTokens ?? 3000,
            responseFormat: { type: 'json_object' },
          });
        } else {
          throw err;
        }
      }

      totalPromptTokens += completion.promptTokens;
      totalCompletionTokens += completion.completionTokens;

      const parsedJson = this.extractJsonFromText(completion.content);
      if (parsedJson.ok) {
        const validated = options.validateFn(parsedJson.value);
        if (validated.ok) {
          return {
            data: validated.value,
            modelUsed: completion.modelUsed,
            promptTokens: totalPromptTokens,
            completionTokens: totalCompletionTokens,
          };
        }
        lastError = validated.error;
      } else {
        lastError = parsedJson.error;
      }

      if (attempt < maxRetries) {
        workingMessages.push({ role: 'assistant', content: completion.content });
        workingMessages.push({
          role: 'user',
          content: `JSON bạn vừa trả về chưa đúng cấu trúc yêu cầu (${lastError}). Hãy trả lại DUY NHẤT một JSON object hợp lệ đúng schema đã mô tả, không kèm markdown hay giải thích thêm.`,
        });
      }
    }

    throw new AppError(502, 'ERR_AI_INVALID_OUTPUT', `AI trả về dữ liệu không hợp lệ: ${lastError}`);
  }

  private extractJsonFromText(
    raw: string
  ): { ok: true; value: unknown } | { ok: false; error: string } {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { ok: false, error: 'Phản hồi rỗng.' };
    }

    const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
    const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

    try {
      return { ok: true, value: JSON.parse(candidate) };
    } catch {
      const startObj = candidate.indexOf('{');
      const endObj = candidate.lastIndexOf('}');
      if (startObj !== -1 && endObj > startObj) {
        try {
          return { ok: true, value: JSON.parse(candidate.slice(startObj, endObj + 1)) };
        } catch {
          // ignore
        }
      }
      return { ok: false, error: 'Không thể parse JSON từ output.' };
    }
  }

  /**
   * Tạo vector embeddings cho danh sách đoạn văn bản qua OpenRouter
   */
  async createEmbeddings(texts: string[]): Promise<number[][] | null> {
    if (!this.isConfigured() || texts.length === 0) {
      return null;
    }

    const embModel = env.AI_MODEL_EMBEDDING.trim();
    if (
      !embModel ||
      embModel.toLowerCase() === 'none' ||
      embModel.endsWith(':free') ||
      embModel === env.AI_MODEL_CHAT
    ) {
      return null;
    }

    const batchSize = 32;
    const allVectors: number[][] = [];

    try {
      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize);
        const response = await fetch(`${env.OPENROUTER_BASE_URL}/embeddings`, {
          method: 'POST',
          headers: this.getHeaders(),
          body: JSON.stringify({
            model: env.AI_MODEL_EMBEDDING,
            input: batch,
          }),
          signal: AbortSignal.timeout(env.OPENROUTER_TIMEOUT_MS),
        });

        if (!response.ok) {
          logger.warn(`OpenRouter embeddings HTTP ${response.status}; falling back to lexical RAG.`);
          return null;
        }

        const json: any = await response.json();
        const items = Array.isArray(json?.data) ? json.data : [];
        if (items.length !== batch.length) {
          return null;
        }
        items.sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0));
        for (const item of items) {
          if (!Array.isArray(item.embedding)) return null;
          allVectors.push(item.embedding);
        }
      }

      return allVectors;
    } catch (error: any) {
      logger.warn(`Embedding request failed (${error?.message || error}); using lexical RAG.`);
      return null;
    }
  }
}

export const openRouterService = new OpenRouterService();
