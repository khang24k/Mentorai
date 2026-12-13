import { randomUUID } from 'crypto';
import { ConfiguredAiApiKey, env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';

export type AiApiKeyStatus = 'ACTIVE' | 'COOLDOWN' | 'INVALID' | 'DISABLED';

export type AiFailureKind =
  | 'AUTH_INVALID'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMIT'
  | 'OVERLOAD'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'MODEL_ERROR'
  | 'UNKNOWN';

export interface AiKeyRuntimeRecord {
  id: string;
  label: string;
  apiKey: string;
  maskedKey: string;
  sourceEnv: string;
  status: AiApiKeyStatus;
  cooldownUntil: number | null;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  rateLimitCount: number;
  timeoutCount: number;
  lastUsedAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastHttpStatus: number | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  lastModelUsed: string | null;
  lastLatencyMs: number | null;
}

export interface AiApiKeyPublicStatus {
  id: string;
  label: string;
  maskedKey: string;
  sourceEnv: string;
  status: AiApiKeyStatus;
  isCurrent: boolean;
  cooldownUntil: string | null;
  cooldownRemainingMs: number;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  rateLimitCount: number;
  timeoutCount: number;
  lastUsedAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastHttpStatus: number | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  lastModelUsed: string | null;
  lastLatencyMs: number | null;
}

export interface AiFailoverEvent {
  id: string;
  timestamp: string;
  type: 'KEY_SWITCH' | 'MODEL_SWITCH' | 'KEY_ERROR' | 'KEY_RECOVERED' | 'KEY_TEST';
  keyId?: string;
  keyLabel?: string;
  model?: string;
  httpStatus?: number | null;
  message: string;
}

export interface AiKeyPoolStatusSnapshot {
  provider: string;
  baseUrl: string;
  timeoutMs: number;
  currentKeyId: string | null;
  models: {
    chat: string;
    reasoning: string;
    embedding: string;
    chatFallbacks: string[];
    reasoningFallbacks: string[];
  };
  summary: {
    total: number;
    active: number;
    cooldown: number;
    invalid: number;
    disabled: number;
    totalRequests: number;
    totalSuccess: number;
    totalFailures: number;
  };
  keys: AiApiKeyPublicStatus[];
  recentEvents: AiFailoverEvent[];
}

const MAX_RECENT_EVENTS = 30;

function detectProviderName(baseUrl: string): string {
  const lower = baseUrl.toLowerCase();
  if (lower.includes('generativelanguage.googleapis.com')) {
    return 'Google Gemini (OpenAI API)';
  }
  if (lower.includes('openrouter.ai')) {
    return 'OpenRouter';
  }
  try {
    return new URL(baseUrl).hostname || baseUrl;
  } catch {
    return baseUrl;
  }
}

export class AiKeyPoolService {
  private records: AiKeyRuntimeRecord[] = [];
  private activeIndex = 0;
  private recentEvents: AiFailoverEvent[] = [];

  constructor(initialKeys: ConfiguredAiApiKey[] = env.AI_API_KEYS) {
    this.loadKeys(initialKeys);
  }

  /**
   * Nạp lại danh sách key (hữu ích khi khởi tạo hoặc chạy unit test)
   */
  loadKeys(keys: ConfiguredAiApiKey[]) {
    this.records = keys.map((k) => ({
      id: k.id,
      label: k.label,
      apiKey: k.apiKey,
      maskedKey: k.maskedKey,
      sourceEnv: k.sourceEnv,
      status: 'ACTIVE',
      cooldownUntil: null,
      totalRequests: 0,
      successCount: 0,
      failureCount: 0,
      consecutiveFailures: 0,
      rateLimitCount: 0,
      timeoutCount: 0,
      lastUsedAt: null,
      lastSuccessAt: null,
      lastErrorAt: null,
      lastHttpStatus: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      lastModelUsed: null,
      lastLatencyMs: null,
    }));
    this.activeIndex = 0;
    this.recentEvents = [];
  }

  hasKeys(): boolean {
    return this.records.length > 0;
  }

  sanitizeErrorMessage(msg: string): string {
    let cleaned = String(msg || '').trim();
    for (const rec of this.records) {
      if (rec.apiKey && cleaned.includes(rec.apiKey)) {
        cleaned = cleaned.split(rec.apiKey).join(rec.maskedKey);
      }
    }
    if (cleaned.length > 240) {
      cleaned = `${cleaned.slice(0, 237)}...`;
    }
    return cleaned;
  }

  refreshExpiredCooldowns(now = Date.now()): void {
    for (const rec of this.records) {
      if (rec.status === 'COOLDOWN' && rec.cooldownUntil !== null && rec.cooldownUntil <= now) {
        rec.status = 'ACTIVE';
        rec.cooldownUntil = null;
        this.recordEvent({
          type: 'KEY_RECOVERED',
          keyId: rec.id,
          keyLabel: rec.label,
          message: `${rec.label} (${rec.maskedKey}) đã hết thời gian tạm nghỉ và sẵn sàng nhận request lại.`,
        });
      }
    }
  }

  private advanceActiveIndexToNext(excludeKeyId?: string): void {
    if (this.records.length === 0) return;

    const total = this.records.length;
    for (let offset = 1; offset <= total; offset++) {
      const idx = (this.activeIndex + offset) % total;
      const cand = this.records[idx];
      if (cand.id !== excludeKeyId && cand.status === 'ACTIVE') {
        this.activeIndex = idx;
        return;
      }
    }

    for (let offset = 1; offset <= total; offset++) {
      const idx = (this.activeIndex + offset) % total;
      const cand = this.records[idx];
      if (cand.id !== excludeKeyId && cand.status === 'COOLDOWN') {
        this.activeIndex = idx;
        return;
      }
    }
  }

  getOrderedCandidates(): AiKeyRuntimeRecord[] {
    if (this.records.length === 0) return [];
    const now = Date.now();
    this.refreshExpiredCooldowns(now);

    const activeOrdered: AiKeyRuntimeRecord[] = [];
    const total = this.records.length;
    const start = Math.max(0, Math.min(this.activeIndex, total - 1));

    for (let offset = 0; offset < total; offset++) {
      const rec = this.records[(start + offset) % total];
      if (rec.status === 'ACTIVE') {
        activeOrdered.push(rec);
      }
    }

    if (activeOrdered.length > 0) {
      return activeOrdered;
    }

    // Fallback: khi tất cả key đang COOLDOWN (chưa có key ACTIVE), thử thăm dò key hết cooldown sớm nhất
    return this.records
      .filter((r) => r.status === 'COOLDOWN')
      .sort((a, b) => (a.cooldownUntil ?? 0) - (b.cooldownUntil ?? 0));
  }

  getKeyById(keyId: string): AiKeyRuntimeRecord | undefined {
    return this.records.find((r) => r.id === keyId);
  }

  getAllTestableKeys(): AiKeyRuntimeRecord[] {
    return this.records.filter((r) => r.status !== 'DISABLED');
  }

  recordSuccess(keyId: string, meta: { model: string; latencyMs: number }): void {
    const idx = this.records.findIndex((r) => r.id === keyId);
    if (idx === -1) return;

    const rec = this.records[idx];
    const nowIso = new Date().toISOString();
    const wasRecovering = rec.status === 'COOLDOWN' || rec.status === 'INVALID';

    rec.status = 'ACTIVE';
    rec.cooldownUntil = null;
    rec.totalRequests += 1;
    rec.successCount += 1;
    rec.consecutiveFailures = 0;
    rec.lastUsedAt = nowIso;
    rec.lastSuccessAt = nowIso;
    rec.lastModelUsed = meta.model;
    rec.lastLatencyMs = Math.max(0, Math.round(meta.latencyMs));
    this.activeIndex = idx;

    if (wasRecovering) {
      this.recordEvent({
        type: 'KEY_RECOVERED',
        keyId: rec.id,
        keyLabel: rec.label,
        model: meta.model,
        message: `${rec.label} (${rec.maskedKey}) đã hoạt động bình thường trở lại trên model ${meta.model}.`,
      });
    }
  }

  recordFailure(
    keyId: string,
    meta: {
      model: string;
      kind: AiFailureKind;
      httpStatus?: number | null;
      errorCode: string;
      errorMessage: string;
      latencyMs?: number;
    }
  ): void {
    const idx = this.records.findIndex((r) => r.id === keyId);
    if (idx === -1) return;

    const rec = this.records[idx];
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const cleanMsg = this.sanitizeErrorMessage(meta.errorMessage);

    rec.totalRequests += 1;
    rec.failureCount += 1;
    rec.consecutiveFailures += 1;
    rec.lastUsedAt = nowIso;
    rec.lastErrorAt = nowIso;
    rec.lastHttpStatus = meta.httpStatus ?? null;
    rec.lastErrorCode = meta.errorCode;
    rec.lastErrorMessage = cleanMsg;
    rec.lastModelUsed = meta.model;
    if (meta.latencyMs !== undefined) {
      rec.lastLatencyMs = Math.max(0, Math.round(meta.latencyMs));
    }

    if (meta.kind === 'AUTH_INVALID' || meta.kind === 'QUOTA_EXCEEDED') {
      rec.status = 'INVALID';
      rec.cooldownUntil = null;
      this.advanceActiveIndexToNext(rec.id);
    } else if (meta.kind === 'RATE_LIMIT') {
      rec.rateLimitCount += 1;
      const cooldownMs = Math.min(
        300_000,
        env.AI_KEY_COOLDOWN_RATE_LIMIT_MS * Math.min(4, rec.consecutiveFailures)
      );
      rec.status = 'COOLDOWN';
      rec.cooldownUntil = now + cooldownMs;
      this.advanceActiveIndexToNext(rec.id);
    } else if (meta.kind === 'TIMEOUT') {
      rec.timeoutCount += 1;
      if (this.records.length > 1 || rec.consecutiveFailures >= 2) {
        rec.status = 'COOLDOWN';
        rec.cooldownUntil = now + env.AI_KEY_COOLDOWN_TRANSIENT_MS;
        this.advanceActiveIndexToNext(rec.id);
      }
    } else if (meta.kind === 'OVERLOAD' || meta.kind === 'NETWORK') {
      if (rec.consecutiveFailures >= 2) {
        rec.status = 'COOLDOWN';
        rec.cooldownUntil = now + env.AI_KEY_COOLDOWN_TRANSIENT_MS;
        this.advanceActiveIndexToNext(rec.id);
      }
    }

    this.recordEvent({
      type: 'KEY_ERROR',
      keyId: rec.id,
      keyLabel: rec.label,
      model: meta.model,
      httpStatus: meta.httpStatus ?? null,
      message: `${rec.label} (${rec.maskedKey}) lỗi trên ${meta.model}: ${cleanMsg}`,
    });
  }

  recordEvent(event: Omit<AiFailoverEvent, 'id' | 'timestamp'>): void {
    const entry: AiFailoverEvent = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      ...event,
      message: this.sanitizeErrorMessage(event.message),
    };
    this.recentEvents.unshift(entry);
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.length = MAX_RECENT_EVENTS;
    }
  }

  private toPublicStatus(rec: AiKeyRuntimeRecord, currentKeyId: string | null, now: number): AiApiKeyPublicStatus {
    const cooldownRemainingMs =
      rec.status === 'COOLDOWN' && rec.cooldownUntil !== null
        ? Math.max(0, rec.cooldownUntil - now)
        : 0;

    return {
      id: rec.id,
      label: rec.label,
      maskedKey: rec.maskedKey,
      sourceEnv: rec.sourceEnv,
      status: rec.status,
      isCurrent: rec.id === currentKeyId,
      cooldownUntil: rec.cooldownUntil ? new Date(rec.cooldownUntil).toISOString() : null,
      cooldownRemainingMs,
      totalRequests: rec.totalRequests,
      successCount: rec.successCount,
      failureCount: rec.failureCount,
      consecutiveFailures: rec.consecutiveFailures,
      rateLimitCount: rec.rateLimitCount,
      timeoutCount: rec.timeoutCount,
      lastUsedAt: rec.lastUsedAt,
      lastSuccessAt: rec.lastSuccessAt,
      lastErrorAt: rec.lastErrorAt,
      lastHttpStatus: rec.lastHttpStatus,
      lastErrorCode: rec.lastErrorCode,
      lastErrorMessage: rec.lastErrorMessage,
      lastModelUsed: rec.lastModelUsed,
      lastLatencyMs: rec.lastLatencyMs,
    };
  }

  private resolveCurrentKeyId(): string | null {
    if (this.records.length === 0) return null;
    const current = this.records[this.activeIndex];
    if (current && current.status === 'ACTIVE') return current.id;
    const firstActive = this.records.find((r) => r.status === 'ACTIVE');
    if (firstActive) return firstActive.id;
    const firstCooldown = this.records.find((r) => r.status === 'COOLDOWN');
    return firstCooldown ? firstCooldown.id : null;
  }

  resetKey(keyId: string): AiApiKeyPublicStatus {
    const idx = this.records.findIndex((r) => r.id === keyId);
    if (idx === -1) {
      throw new AppError(404, 'ERR_AI_KEY_NOT_FOUND', `Không tìm thấy API key "${keyId}".`);
    }

    const rec = this.records[idx];
    rec.status = 'ACTIVE';
    rec.cooldownUntil = null;
    rec.consecutiveFailures = 0;
    rec.lastErrorCode = null;
    rec.lastErrorMessage = null;
    rec.lastHttpStatus = null;

    this.recordEvent({
      type: 'KEY_RECOVERED',
      keyId: rec.id,
      keyLabel: rec.label,
      message: `Quản trị viên đã đặt lại trạng thái cho ${rec.label} (${rec.maskedKey}) về ACTIVE.`,
    });

    return this.toPublicStatus(rec, this.resolveCurrentKeyId(), Date.now());
  }

  setKeyEnabled(keyId: string, enabled: boolean): AiApiKeyPublicStatus {
    const idx = this.records.findIndex((r) => r.id === keyId);
    if (idx === -1) {
      throw new AppError(404, 'ERR_AI_KEY_NOT_FOUND', `Không tìm thấy API key "${keyId}".`);
    }

    const rec = this.records[idx];
    if (enabled) {
      rec.status = 'ACTIVE';
      rec.cooldownUntil = null;
      rec.consecutiveFailures = 0;
      this.recordEvent({
        type: 'KEY_RECOVERED',
        keyId: rec.id,
        keyLabel: rec.label,
        message: `Quản trị viên đã bật lại ${rec.label} (${rec.maskedKey}).`,
      });
    } else {
      rec.status = 'DISABLED';
      rec.cooldownUntil = null;
      if (this.activeIndex === idx) {
        this.advanceActiveIndexToNext(rec.id);
      }
      this.recordEvent({
        type: 'KEY_ERROR',
        keyId: rec.id,
        keyLabel: rec.label,
        message: `Quản trị viên đã tạm tắt ${rec.label} (${rec.maskedKey}).`,
      });
    }

    return this.toPublicStatus(rec, this.resolveCurrentKeyId(), Date.now());
  }

  getStatusSnapshot(): AiKeyPoolStatusSnapshot {
    const now = Date.now();
    this.refreshExpiredCooldowns(now);
    const currentKeyId = this.resolveCurrentKeyId();
    const publicKeys = this.records.map((rec) => this.toPublicStatus(rec, currentKeyId, now));

    const summary = {
      total: publicKeys.length,
      active: publicKeys.filter((k) => k.status === 'ACTIVE').length,
      cooldown: publicKeys.filter((k) => k.status === 'COOLDOWN').length,
      invalid: publicKeys.filter((k) => k.status === 'INVALID').length,
      disabled: publicKeys.filter((k) => k.status === 'DISABLED').length,
      totalRequests: publicKeys.reduce((acc, k) => acc + k.totalRequests, 0),
      totalSuccess: publicKeys.reduce((acc, k) => acc + k.successCount, 0),
      totalFailures: publicKeys.reduce((acc, k) => acc + k.failureCount, 0),
    };

    return {
      provider: detectProviderName(env.OPENROUTER_BASE_URL),
      baseUrl: env.OPENROUTER_BASE_URL,
      timeoutMs: env.OPENROUTER_TIMEOUT_MS,
      currentKeyId,
      models: {
        chat: env.AI_MODEL_CHAT,
        reasoning: env.AI_MODEL_REASONING,
        embedding: env.AI_MODEL_EMBEDDING,
        chatFallbacks: env.AI_MODEL_CHAT_LIST.slice(1),
        reasoningFallbacks: env.AI_MODEL_REASONING_LIST.slice(1),
      },
      summary,
      keys: publicKeys,
      recentEvents: [...this.recentEvents],
    };
  }
}

export const aiKeyPoolService = new AiKeyPoolService();
