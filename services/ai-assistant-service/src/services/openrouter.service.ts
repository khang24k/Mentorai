import { env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';
import {
  OpenRouterMessage,
  OpenRouterToolCall,
  OpenRouterToolDefinition,
} from '../types';
import { logger } from '../utils/logger';
import {
  AiFailureKind,
  AiKeyPoolStatusSnapshot,
  AiKeyRuntimeRecord,
  aiKeyPoolService,
} from './ai-key-pool.service';

export type AiTaskType = 'chat' | 'reasoning';

export interface ChatCompletionResult {
  content: string;
  toolCalls: OpenRouterToolCall[];
  extraContent?: Record<string, any>;
  modelUsed: string;
  keyId?: string;
  keyLabel?: string;
  promptTokens: number;
  completionTokens: number;
  finishReason: string | null;
}

export interface FailoverAttempt {
  keyLabel: string;
  maskedKey: string;
  model: string;
  code: string;
  status: number | null;
  message: string;
}

export interface KeyTestItemResult {
  keyId: string;
  label: string;
  maskedKey: string;
  ok: boolean;
  status: number | null;
  latencyMs: number;
  modelUsed: string;
  errorCode: string | null;
  message: string;
}

interface ClassifiedFailure {
  kind: AiFailureKind;
  code: string;
  statusCode: number;
  userMessage: string;
  isKeyScoped: boolean;
  isModelScoped: boolean;
  isRetryable: boolean;
}

export class OpenRouterService {
  isConfigured(): boolean {
    return aiKeyPoolService.hasKeys();
  }

  private isOpenRouterGateway(): boolean {
    return env.OPENROUTER_BASE_URL.toLowerCase().includes('openrouter.ai');
  }

  private getHeaders(apiKey: string): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (this.isOpenRouterGateway()) {
      headers['HTTP-Referer'] = env.OPENROUTER_SITE_URL;
      headers['X-Title'] = env.OPENROUTER_APP_NAME;
    }
    return headers;
  }

  private resolveModels(taskType: AiTaskType): string[] {
    const list =
      taskType === 'reasoning' ? env.AI_MODEL_REASONING_LIST : env.AI_MODEL_CHAT_LIST;
    return list.length > 0 ? list : [env.AI_MODEL_CHAT];
  }

  private classifyFailure(
    httpStatus: number | null,
    errMsg: string,
    thrownError?: unknown
  ): ClassifiedFailure {
    const errObj = thrownError as { name?: string; code?: string; message?: string } | undefined;
    const timeoutSeconds = Math.max(1, Math.round(env.OPENROUTER_TIMEOUT_MS / 1000));

    if (thrownError) {
      if (errObj?.name === 'TimeoutError' || errObj?.code === 'ABORT_ERR') {
        return {
          kind: 'TIMEOUT',
          code: 'ERR_AI_TIMEOUT',
          statusCode: 504,
          userMessage: `Yêu cầu tới AI quá thời gian chờ (${timeoutSeconds}s).`,
          isKeyScoped: false,
          isModelScoped: true,
          isRetryable: true,
        };
      }

      return {
        kind: 'NETWORK',
        code: 'ERR_AI_NETWORK_ERROR',
        statusCode: 502,
        userMessage: errMsg || errObj?.message || 'Không thể kết nối tới máy chủ AI.',
        isKeyScoped: false,
        isModelScoped: true,
        isRetryable: true,
      };
    }

    if (httpStatus === 401 || httpStatus === 403) {
      return {
        kind: 'AUTH_INVALID',
        code: 'ERR_AI_KEY_INVALID',
        statusCode: 502,
        userMessage: errMsg || `API key AI không hợp lệ hoặc đã bị thu hồi (HTTP ${httpStatus}).`,
        isKeyScoped: true,
        isModelScoped: false,
        isRetryable: true,
      };
    }

    if (httpStatus === 402) {
      return {
        kind: 'QUOTA_EXCEEDED',
        code: 'ERR_AI_QUOTA_EXCEEDED',
        statusCode: 429,
        userMessage: errMsg || 'API key AI đã hết hạn mức hoặc tín dụng (HTTP 402).',
        isKeyScoped: true,
        isModelScoped: false,
        isRetryable: true,
      };
    }

    if (httpStatus === 429) {
      return {
        kind: 'RATE_LIMIT',
        code: 'ERR_AI_RATE_LIMITED',
        statusCode: 429,
        userMessage: errMsg || 'API key AI vượt giới hạn tần suất (HTTP 429).',
        isKeyScoped: true,
        isModelScoped: false,
        isRetryable: true,
      };
    }

    if (httpStatus === 404) {
      return {
        kind: 'MODEL_ERROR',
        code: 'ERR_AI_MODEL_UNAVAILABLE',
        statusCode: 502,
        userMessage: errMsg || 'Model AI không tồn tại hoặc tạm thời không khả dụng (HTTP 404).',
        isKeyScoped: false,
        isModelScoped: true,
        isRetryable: true,
      };
    }

    if (httpStatus !== null && [500, 502, 503, 504].includes(httpStatus)) {
      return {
        kind: 'OVERLOAD',
        code: 'ERR_AI_PROVIDER_OVERLOADED',
        statusCode: 503,
        userMessage: errMsg || `Hệ thống AI đang quá tải (HTTP ${httpStatus}).`,
        isKeyScoped: false,
        isModelScoped: true,
        isRetryable: true,
      };
    }

    return {
      kind: 'UNKNOWN',
      code: 'ERR_OPENROUTER_FAILED',
      statusCode: httpStatus === 400 ? 400 : 502,
      userMessage: errMsg || `AI API trả về lỗi (HTTP ${httpStatus ?? 'unknown'}).`,
      isKeyScoped: false,
      isModelScoped: false,
      isRetryable: false,
    };
  }

  private pickNextTarget(options: {
    keys: AiKeyRuntimeRecord[];
    models: string[];
    currentKeyIdx: number;
    currentModelIdx: number;
    classified: ClassifiedFailure;
    deadKeys: Set<string>;
    triedPairs: Set<string>;
    onFailover?: (info: { type: 'KEY_SWITCH' | 'MODEL_SWITCH'; message: string }) => void;
  }): { keyIdx: number; modelIdx: number } | null {
    const {
      keys,
      models,
      currentKeyIdx,
      currentModelIdx,
      classified,
      deadKeys,
      triedPairs,
      onFailover,
    } = options;
    const currentKey = keys[currentKeyIdx];
    const currentModel = models[currentModelIdx];

    if (classified.isKeyScoped) {
      deadKeys.add(currentKey.id);

      // Thử model hiện tại trên key kế tiếp trước
      for (let offset = 1; offset < keys.length; offset++) {
        const nextKeyIdx = (currentKeyIdx + offset) % keys.length;
        const nextKey = keys[nextKeyIdx];
        if (deadKeys.has(nextKey.id)) continue;
        if (!triedPairs.has(`${nextKey.id}::${currentModel}`)) {
          const msg = `Chuyển từ ${currentKey.label} sang ${nextKey.label} (${nextKey.maskedKey}) do ${classified.code}...`;
          aiKeyPoolService.recordEvent({
            type: 'KEY_SWITCH',
            keyId: nextKey.id,
            keyLabel: nextKey.label,
            model: currentModel,
            message: msg,
          });
          onFailover?.({ type: 'KEY_SWITCH', message: msg });
          return { keyIdx: nextKeyIdx, modelIdx: currentModelIdx };
        }
      }

      // Hoặc cặp (key, model) chưa thử bất kỳ
      for (let offset = 1; offset < keys.length; offset++) {
        const nextKeyIdx = (currentKeyIdx + offset) % keys.length;
        const nextKey = keys[nextKeyIdx];
        if (deadKeys.has(nextKey.id)) continue;
        for (let mIdx = 0; mIdx < models.length; mIdx++) {
          if (!triedPairs.has(`${nextKey.id}::${models[mIdx]}`)) {
            const msg = `Chuyển sang ${nextKey.label} (${nextKey.maskedKey}) với model ${models[mIdx]}...`;
            aiKeyPoolService.recordEvent({
              type: 'KEY_SWITCH',
              keyId: nextKey.id,
              keyLabel: nextKey.label,
              model: models[mIdx],
              message: msg,
            });
            onFailover?.({ type: 'KEY_SWITCH', message: msg });
            return { keyIdx: nextKeyIdx, modelIdx: mIdx };
          }
        }
      }

      return null;
    }

    // Lỗi theo model / timeout / overload / network -> thử model dự phòng trên cùng key trước
    for (let mOffset = 1; mOffset < models.length; mOffset++) {
      const nextModelIdx = (currentModelIdx + mOffset) % models.length;
      const nextModel = models[nextModelIdx];
      if (!triedPairs.has(`${currentKey.id}::${nextModel}`)) {
        const msg = `Model ${currentModel} gặp sự cố (${classified.code}), tự động chuyển sang ${nextModel}...`;
        aiKeyPoolService.recordEvent({
          type: 'MODEL_SWITCH',
          keyId: currentKey.id,
          keyLabel: currentKey.label,
          model: nextModel,
          message: msg,
        });
        onFailover?.({ type: 'MODEL_SWITCH', message: msg });
        return { keyIdx: currentKeyIdx, modelIdx: nextModelIdx };
      }
    }

    // Nếu đã hết model trên key hiện tại -> chuyển sang key tiếp theo
    for (let offset = 1; offset < keys.length; offset++) {
      const nextKeyIdx = (currentKeyIdx + offset) % keys.length;
      const nextKey = keys[nextKeyIdx];
      if (deadKeys.has(nextKey.id)) continue;
      for (let mIdx = 0; mIdx < models.length; mIdx++) {
        const nextModel = models[mIdx];
        if (!triedPairs.has(`${nextKey.id}::${nextModel}`)) {
          const msg = `Chuyển sang ${nextKey.label} (${nextKey.maskedKey}) với model ${nextModel}...`;
          aiKeyPoolService.recordEvent({
            type: 'KEY_SWITCH',
            keyId: nextKey.id,
            keyLabel: nextKey.label,
            model: nextModel,
            message: msg,
          });
          onFailover?.({ type: 'KEY_SWITCH', message: msg });
          return { keyIdx: nextKeyIdx, modelIdx: mIdx };
        }
      }
    }

    return null;
  }

  private buildExhaustedError(
    attempts: FailoverAttempt[],
    lastClassified: ClassifiedFailure,
    keysCount: number,
    deadKeysCount: number
  ): AppError {
    const uniqueKeys = new Set(attempts.map((a) => a.keyLabel)).size;
    const uniqueModels = new Set(attempts.map((a) => a.model)).size;
    const allKeysDead = keysCount > 0 && deadKeysCount >= keysCount;
    const code = allKeysDead ? 'ERR_AI_ALL_KEYS_EXHAUSTED' : lastClassified.code;
    const statusCode = allKeysDead ? 503 : lastClassified.statusCode;

    const summary =
      attempts.length > 1
        ? `Không thể kết nối AI sau ${attempts.length} lần thử (${uniqueKeys} API key, ${uniqueModels} model). Nguyên nhân gần nhất: ${lastClassified.userMessage}`
        : lastClassified.userMessage;

    return new AppError(statusCode, code, summary, { attempts });
  }

  async createChatCompletion(options: {
    taskType?: AiTaskType;
    messages: OpenRouterMessage[];
    tools?: OpenRouterToolDefinition[];
    toolChoice?: 'auto' | 'none';
    temperature?: number;
    maxTokens?: number;
    responseFormat?: Record<string, any>;
    onFailover?: (info: { type: 'KEY_SWITCH' | 'MODEL_SWITCH'; message: string }) => void;
  }): Promise<ChatCompletionResult> {
    if (!this.isConfigured()) {
      throw new AppError(503, 'ERR_AI_NOT_CONFIGURED', 'Chưa cấu hình API key AI.');
    }

    const keys = aiKeyPoolService.getOrderedCandidates();
    if (keys.length === 0) {
      throw new AppError(
        503,
        'ERR_AI_ALL_KEYS_EXHAUSTED',
        'Tất cả API key AI hiện không khả dụng (không hợp lệ hoặc đã bị tắt). Vui lòng kiểm tra trong trang Quản trị.'
      );
    }

    const models = this.resolveModels(options.taskType || 'chat');
    const maxAttempts = Math.min(12, keys.length * models.length);
    const deadKeys = new Set<string>();
    const triedPairs = new Set<string>();
    const attempts: FailoverAttempt[] = [];

    let keyIdx = 0;
    let modelIdx = 0;
    let lastClassified: ClassifiedFailure = this.classifyFailure(503, 'AI API không phản hồi.');

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const currentKey = keys[keyIdx];
      const currentModel = models[modelIdx];
      triedPairs.add(`${currentKey.id}::${currentModel}`);

      const body: Record<string, any> = {
        model: currentModel,
        messages: options.messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.maxTokens ?? 2500,
      };

      if (this.isOpenRouterGateway() && models.length > 1) {
        const rest = models.filter((m) => m !== currentModel);
        body.models = [currentModel, ...rest];
        body.route = 'fallback';
      }
      if (options.tools && options.tools.length > 0) {
        body.tools = options.tools;
        body.tool_choice = options.toolChoice || 'auto';
      }
      if (options.responseFormat) {
        body.response_format = options.responseFormat;
      }

      const startedAt = Date.now();
      let response: Response | null = null;
      let thrownErr: unknown = null;

      try {
        response = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: this.getHeaders(currentKey.apiKey),
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(env.OPENROUTER_TIMEOUT_MS),
        });
      } catch (err) {
        thrownErr = err;
      }

      const latencyMs = Date.now() - startedAt;

      if (thrownErr || !response) {
        const rawErrMsg = String((thrownErr as any)?.message || thrownErr || 'Network error');
        const classified = this.classifyFailure(null, rawErrMsg, thrownErr);
        lastClassified = classified;

        logger.warn(
          `Chat completion error on ${currentKey.label} / ${currentModel} (${classified.code}): ${classified.userMessage}`
        );
        aiKeyPoolService.recordFailure(currentKey.id, {
          model: currentModel,
          kind: classified.kind,
          httpStatus: null,
          errorCode: classified.code,
          errorMessage: classified.userMessage,
          latencyMs,
        });
        attempts.push({
          keyLabel: currentKey.label,
          maskedKey: currentKey.maskedKey,
          model: currentModel,
          code: classified.code,
          status: null,
          message: aiKeyPoolService.sanitizeErrorMessage(classified.userMessage),
        });

        const nextTarget = this.pickNextTarget({
          keys,
          models,
          currentKeyIdx: keyIdx,
          currentModelIdx: modelIdx,
          classified,
          deadKeys,
          triedPairs,
          onFailover: options.onFailover,
        });
        if (!nextTarget) break;
        keyIdx = nextTarget.keyIdx;
        modelIdx = nextTarget.modelIdx;
        continue;
      }

      const text = await response.text().catch(() => '');
      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data?.choices?.[0]) {
        const rawErrMsg =
          data?.error?.message ||
          (Array.isArray(data) ? data[0]?.error?.message : null) ||
          `AI API lỗi (HTTP ${response.status}).`;
        const classified = this.classifyFailure(response.status, rawErrMsg);
        lastClassified = classified;

        const safeLogMsg = aiKeyPoolService.sanitizeErrorMessage(rawErrMsg);
        logger.warn(
          `Chat completion failed on ${currentKey.label} / ${currentModel} (HTTP ${response.status}): ${safeLogMsg}`
        );
        aiKeyPoolService.recordFailure(currentKey.id, {
          model: currentModel,
          kind: classified.kind,
          httpStatus: response.status,
          errorCode: classified.code,
          errorMessage: rawErrMsg,
          latencyMs,
        });
        attempts.push({
          keyLabel: currentKey.label,
          maskedKey: currentKey.maskedKey,
          model: currentModel,
          code: classified.code,
          status: response.status,
          message: aiKeyPoolService.sanitizeErrorMessage(rawErrMsg),
        });

        if (!classified.isRetryable) {
          throw new AppError(classified.statusCode, classified.code, classified.userMessage, {
            attempts,
          });
        }

        const nextTarget = this.pickNextTarget({
          keys,
          models,
          currentKeyIdx: keyIdx,
          currentModelIdx: modelIdx,
          classified,
          deadKeys,
          triedPairs,
          onFailover: options.onFailover,
        });
        if (!nextTarget) break;
        keyIdx = nextTarget.keyIdx;
        modelIdx = nextTarget.modelIdx;
        continue;
      }

      const choice = data.choices[0];
      const message = choice.message || {};
      const modelUsed = data.model || currentModel;

      aiKeyPoolService.recordSuccess(currentKey.id, {
        model: modelUsed,
        latencyMs,
      });

      return {
        content: typeof message.content === 'string' ? message.content : '',
        toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
        ...(message.extra_content ? { extraContent: message.extra_content } : {}),
        modelUsed,
        keyId: currentKey.id,
        keyLabel: currentKey.label,
        promptTokens: Number(data.usage?.prompt_tokens || 0),
        completionTokens: Number(data.usage?.completion_tokens || 0),
        finishReason: choice.finish_reason || null,
      };
    }

    throw this.buildExhaustedError(attempts, lastClassified, keys.length, deadKeys.size);
  }

  /**
   * Stream chat completion từ OpenRouter/Gemini SSE (trả token realtime + thu thập tool_calls nếu có)
   */
  async streamChatCompletion(options: {
    taskType?: AiTaskType;
    messages: OpenRouterMessage[];
    tools?: OpenRouterToolDefinition[];
    temperature?: number;
    maxTokens?: number;
    onToken: (delta: string) => void;
    onFailover?: (info: { type: 'KEY_SWITCH' | 'MODEL_SWITCH'; message: string }) => void;
    signal?: AbortSignal;
  }): Promise<ChatCompletionResult> {
    if (!this.isConfigured()) {
      throw new AppError(503, 'ERR_AI_NOT_CONFIGURED', 'Chưa cấu hình API key AI.');
    }

    const keys = aiKeyPoolService.getOrderedCandidates();
    if (keys.length === 0) {
      throw new AppError(
        503,
        'ERR_AI_ALL_KEYS_EXHAUSTED',
        'Tất cả API key AI hiện không khả dụng (không hợp lệ hoặc đã bị tắt). Vui lòng kiểm tra trong trang Quản trị.'
      );
    }

    const models = this.resolveModels(options.taskType || 'chat');
    const maxAttempts = Math.min(12, keys.length * models.length);
    const deadKeys = new Set<string>();
    const triedPairs = new Set<string>();
    const attempts: FailoverAttempt[] = [];

    let keyIdx = 0;
    let modelIdx = 0;
    let lastClassified: ClassifiedFailure = this.classifyFailure(503, 'AI streaming không phản hồi.');

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const currentKey = keys[keyIdx];
      const currentModel = models[modelIdx];
      triedPairs.add(`${currentKey.id}::${currentModel}`);

      const body: Record<string, any> = {
        model: currentModel,
        messages: options.messages,
        temperature: options.temperature ?? 0.35,
        max_tokens: options.maxTokens ?? 2500,
        stream: true,
      };

      if (this.isOpenRouterGateway() && models.length > 1) {
        const rest = models.filter((m) => m !== currentModel);
        body.models = [currentModel, ...rest];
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

      const startedAt = Date.now();
      let candidate: Response | null = null;
      let thrownErr: unknown = null;

      try {
        candidate = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: this.getHeaders(currentKey.apiKey),
          body: JSON.stringify(body),
          signal: combinedSignal,
        });
      } catch (err) {
        if (options.signal?.aborted) {
          throw err;
        }
        thrownErr = err;
      }

      const latencyMs = Date.now() - startedAt;

      if (thrownErr || !candidate) {
        const rawErrMsg = String((thrownErr as any)?.message || thrownErr || 'Network error');
        const effectiveThrown =
          timeoutSignal.aborted && (thrownErr as any)?.name !== 'TimeoutError'
            ? Object.assign(new Error(rawErrMsg), { name: 'TimeoutError' })
            : thrownErr;
        const classified = this.classifyFailure(null, rawErrMsg, effectiveThrown);
        lastClassified = classified;

        logger.warn(
          `AI stream connect error on ${currentKey.label} / ${currentModel} (${classified.code}): ${classified.userMessage}`
        );
        aiKeyPoolService.recordFailure(currentKey.id, {
          model: currentModel,
          kind: classified.kind,
          httpStatus: null,
          errorCode: classified.code,
          errorMessage: classified.userMessage,
          latencyMs,
        });
        attempts.push({
          keyLabel: currentKey.label,
          maskedKey: currentKey.maskedKey,
          model: currentModel,
          code: classified.code,
          status: null,
          message: aiKeyPoolService.sanitizeErrorMessage(classified.userMessage),
        });

        const nextTarget = this.pickNextTarget({
          keys,
          models,
          currentKeyIdx: keyIdx,
          currentModelIdx: modelIdx,
          classified,
          deadKeys,
          triedPairs,
          onFailover: options.onFailover,
        });
        if (!nextTarget) break;
        keyIdx = nextTarget.keyIdx;
        modelIdx = nextTarget.modelIdx;
        continue;
      }

      if (!candidate.ok || !candidate.body) {
        const errText = await candidate.text().catch(() => '');
        let parsedMsg = '';
        try {
          const parsed = errText ? JSON.parse(errText) : null;
          parsedMsg =
            parsed?.error?.message ||
            (Array.isArray(parsed) ? parsed[0]?.error?.message : '') ||
            '';
        } catch {
          parsedMsg = '';
        }
        const rawErrMsg =
          parsedMsg || errText.slice(0, 200) || `AI streaming lỗi (HTTP ${candidate.status}).`;
        const classified = this.classifyFailure(candidate.status, rawErrMsg);
        lastClassified = classified;

        const safeLogMsg = aiKeyPoolService.sanitizeErrorMessage(rawErrMsg);
        logger.warn(
          `AI streaming lỗi trên ${currentKey.label} / ${currentModel} (HTTP ${candidate.status}): ${safeLogMsg}`
        );
        aiKeyPoolService.recordFailure(currentKey.id, {
          model: currentModel,
          kind: classified.kind,
          httpStatus: candidate.status,
          errorCode: classified.code,
          errorMessage: rawErrMsg,
          latencyMs,
        });
        attempts.push({
          keyLabel: currentKey.label,
          maskedKey: currentKey.maskedKey,
          model: currentModel,
          code: classified.code,
          status: candidate.status,
          message: aiKeyPoolService.sanitizeErrorMessage(rawErrMsg),
        });

        if (!classified.isRetryable) {
          throw new AppError(classified.statusCode, classified.code, classified.userMessage, {
            attempts,
          });
        }

        const nextTarget = this.pickNextTarget({
          keys,
          models,
          currentKeyIdx: keyIdx,
          currentModelIdx: modelIdx,
          classified,
          deadKeys,
          triedPairs,
          onFailover: options.onFailover,
        });
        if (!nextTarget) break;
        keyIdx = nextTarget.keyIdx;
        modelIdx = nextTarget.modelIdx;
        continue;
      }

      const reader = candidate.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let content = '';
      let modelUsed = currentModel;
      let promptTokens = 0;
      let completionTokens = 0;
      let finishReason: string | null = null;
      let messageExtraContent: Record<string, any> | undefined;
      const toolCallsMap = new Map<number, OpenRouterToolCall>();
      let streamReadErr: unknown = null;

      try {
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
      } catch (err) {
        if (options.signal?.aborted) {
          throw err;
        }
        streamReadErr = err;
      }

      if (streamReadErr) {
        const rawMsg = String((streamReadErr as any)?.message || streamReadErr);
        const effectiveStreamErr =
          timeoutSignal.aborted && (streamReadErr as any)?.name !== 'TimeoutError'
            ? Object.assign(new Error(rawMsg), { name: 'TimeoutError' })
            : streamReadErr;
        const classified = this.classifyFailure(null, rawMsg, effectiveStreamErr);
        lastClassified = classified;

        aiKeyPoolService.recordFailure(currentKey.id, {
          model: currentModel,
          kind: classified.kind,
          httpStatus: null,
          errorCode: classified.code,
          errorMessage: classified.userMessage,
          latencyMs: Date.now() - startedAt,
        });

        // Nếu chưa stream token hoặc tool call nào ra ngoài thì cho phép failover sang key/model khác
        if (content.length === 0 && toolCallsMap.size === 0) {
          attempts.push({
            keyLabel: currentKey.label,
            maskedKey: currentKey.maskedKey,
            model: currentModel,
            code: classified.code,
            status: null,
            message: aiKeyPoolService.sanitizeErrorMessage(classified.userMessage),
          });
          const nextTarget = this.pickNextTarget({
            keys,
            models,
            currentKeyIdx: keyIdx,
            currentModelIdx: modelIdx,
            classified,
            deadKeys,
            triedPairs,
            onFailover: options.onFailover,
          });
          if (!nextTarget) break;
          keyIdx = nextTarget.keyIdx;
          modelIdx = nextTarget.modelIdx;
          continue;
        }

        throw new AppError(
          classified.statusCode,
          'ERR_OPENROUTER_STREAM_FAILED',
          `Luồng phản hồi AI bị gián đoạn giữa chừng: ${classified.userMessage}`
        );
      }

      aiKeyPoolService.recordSuccess(currentKey.id, {
        model: modelUsed,
        latencyMs: Date.now() - startedAt,
      });

      return {
        content,
        toolCalls: Array.from(toolCallsMap.values()),
        ...(messageExtraContent ? { extraContent: messageExtraContent } : {}),
        modelUsed,
        keyId: currentKey.id,
        keyLabel: currentKey.label,
        promptTokens,
        completionTokens,
        finishReason,
      };
    }

    throw this.buildExhaustedError(attempts, lastClassified, keys.length, deadKeys.size);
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
        // Một số model không hỗ trợ json_schema -> fallback sang json_object chỉ khi lỗi schema/400
        if (
          options.jsonSchema &&
          attempt === 0 &&
          (err?.statusCode === 400 || err?.code === 'ERR_OPENROUTER_FAILED')
        ) {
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
   * Tạo vector embeddings cho danh sách đoạn văn bản (tự xoay vòng API key nếu lỗi)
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

    const keys = aiKeyPoolService.getOrderedCandidates();
    if (keys.length === 0) {
      return null;
    }

    for (const currentKey of keys) {
      const batchSize = 32;
      const allVectors: number[][] = [];
      let failedOnKey = false;

      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize);
        const startedAt = Date.now();
        try {
          const response = await fetch(`${env.OPENROUTER_BASE_URL}/embeddings`, {
            method: 'POST',
            headers: this.getHeaders(currentKey.apiKey),
            body: JSON.stringify({
              model: embModel,
              input: batch,
            }),
            signal: AbortSignal.timeout(env.OPENROUTER_TIMEOUT_MS),
          });
          const latencyMs = Date.now() - startedAt;

          if (!response.ok) {
            const errText = await response.text().catch(() => '');
            const classified = this.classifyFailure(
              response.status,
              errText.slice(0, 200) || `Embedding HTTP ${response.status}`
            );
            aiKeyPoolService.recordFailure(currentKey.id, {
              model: embModel,
              kind: classified.kind,
              httpStatus: response.status,
              errorCode: classified.code,
              errorMessage: classified.userMessage,
              latencyMs,
            });
            logger.warn(
              `Embeddings HTTP ${response.status} on ${currentKey.label}; rotating key or falling back to lexical RAG.`
            );
            failedOnKey = true;
            break;
          }

          const json: any = await response.json();
          const items = Array.isArray(json?.data) ? json.data : [];
          if (items.length !== batch.length) {
            failedOnKey = true;
            break;
          }
          items.sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0));
          for (const item of items) {
            if (!Array.isArray(item.embedding)) {
              failedOnKey = true;
              break;
            }
            allVectors.push(item.embedding);
          }
          if (failedOnKey) break;

          aiKeyPoolService.recordSuccess(currentKey.id, {
            model: embModel,
            latencyMs,
          });
        } catch (error: any) {
          const classified = this.classifyFailure(
            null,
            String(error?.message || error),
            error
          );
          aiKeyPoolService.recordFailure(currentKey.id, {
            model: embModel,
            kind: classified.kind,
            httpStatus: null,
            errorCode: classified.code,
            errorMessage: classified.userMessage,
            latencyMs: Date.now() - startedAt,
          });
          logger.warn(
            `Embedding request failed on ${currentKey.label} (${classified.code}); trying next key or lexical RAG.`
          );
          failedOnKey = true;
          break;
        }
      }

      if (!failedOnKey && allVectors.length === texts.length) {
        return allVectors;
      }
    }

    return null;
  }

  /**
   * Kiểm tra trực tiếp sức khỏe của 1 key hoặc toàn bộ các key (Admin Portal)
   */
  async testApiKey(keyId?: string): Promise<{
    results: KeyTestItemResult[];
    status: AiKeyPoolStatusSnapshot;
  }> {
    let targets: AiKeyRuntimeRecord[];
    if (keyId) {
      const found = aiKeyPoolService.getKeyById(keyId);
      if (!found) {
        throw new AppError(404, 'ERR_AI_KEY_NOT_FOUND', `Không tìm thấy API key "${keyId}".`);
      }
      targets = [found];
    } else {
      targets = aiKeyPoolService.getAllTestableKeys();
    }

    const results: KeyTestItemResult[] = [];
    const testModel = env.AI_MODEL_CHAT;

    for (const key of targets) {
      const startedAt = Date.now();
      let response: Response | null = null;
      let thrownErr: unknown = null;

      try {
        response = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: this.getHeaders(key.apiKey),
          body: JSON.stringify({
            model: testModel,
            messages: [{ role: 'user', content: 'Hi' }],
            max_tokens: 5,
            temperature: 0,
          }),
          signal: AbortSignal.timeout(15000),
        });
      } catch (err) {
        thrownErr = err;
      }

      const latencyMs = Date.now() - startedAt;

      if (thrownErr || !response) {
        const rawErrMsg = String((thrownErr as any)?.message || thrownErr || 'Network error');
        const classified = this.classifyFailure(null, rawErrMsg, thrownErr);
        aiKeyPoolService.recordFailure(key.id, {
          model: testModel,
          kind: classified.kind,
          httpStatus: null,
          errorCode: classified.code,
          errorMessage: classified.userMessage,
          latencyMs,
        });
        aiKeyPoolService.recordEvent({
          type: 'KEY_TEST',
          keyId: key.id,
          keyLabel: key.label,
          model: testModel,
          httpStatus: null,
          message: `Kiểm tra ${key.label} (${key.maskedKey}) thất bại: ${classified.userMessage}`,
        });
        results.push({
          keyId: key.id,
          label: key.label,
          maskedKey: key.maskedKey,
          ok: false,
          status: null,
          latencyMs,
          modelUsed: testModel,
          errorCode: classified.code,
          message: aiKeyPoolService.sanitizeErrorMessage(classified.userMessage),
        });
        continue;
      }

      const text = await response.text().catch(() => '');
      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }

      if (!response.ok || !data?.choices?.[0]) {
        const rawErrMsg =
          data?.error?.message ||
          (Array.isArray(data) ? data[0]?.error?.message : null) ||
          `HTTP ${response.status}`;
        const classified = this.classifyFailure(response.status, rawErrMsg);
        aiKeyPoolService.recordFailure(key.id, {
          model: testModel,
          kind: classified.kind,
          httpStatus: response.status,
          errorCode: classified.code,
          errorMessage: rawErrMsg,
          latencyMs,
        });
        aiKeyPoolService.recordEvent({
          type: 'KEY_TEST',
          keyId: key.id,
          keyLabel: key.label,
          model: testModel,
          httpStatus: response.status,
          message: `Kiểm tra ${key.label} (${key.maskedKey}) thất bại (HTTP ${response.status}): ${rawErrMsg}`,
        });
        results.push({
          keyId: key.id,
          label: key.label,
          maskedKey: key.maskedKey,
          ok: false,
          status: response.status,
          latencyMs,
          modelUsed: testModel,
          errorCode: classified.code,
          message: aiKeyPoolService.sanitizeErrorMessage(classified.userMessage),
        });
        continue;
      }

      const modelUsed = data.model || testModel;
      aiKeyPoolService.recordSuccess(key.id, {
        model: modelUsed,
        latencyMs,
      });
      aiKeyPoolService.recordEvent({
        type: 'KEY_TEST',
        keyId: key.id,
        keyLabel: key.label,
        model: modelUsed,
        httpStatus: response.status,
        message: `Kiểm tra ${key.label} (${key.maskedKey}) thành công (${latencyMs}ms).`,
      });

      results.push({
        keyId: key.id,
        label: key.label,
        maskedKey: key.maskedKey,
        ok: true,
        status: response.status,
        latencyMs,
        modelUsed,
        errorCode: null,
        message: `Hoạt động bình thường (${latencyMs}ms).`,
      });
    }

    return {
      results,
      status: aiKeyPoolService.getStatusSnapshot(),
    };
  }
}

export const openRouterService = new OpenRouterService();
