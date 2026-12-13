import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const serviceEnvPath = path.join(__dirname, '../../.env');

if (fs.existsSync(serviceEnvPath)) {
  dotenv.config({ path: serviceEnvPath, override: true });
} else {
  dotenv.config({ override: true });
}

if (!process.env.DATABASE_URL && process.env.AI_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.AI_DATABASE_URL;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL (or AI_DATABASE_URL)');
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
if (!jwtAccessSecret) {
  throw new Error('Missing required environment variable: JWT_ACCESS_SECRET');
}

const parsePositiveInt = (raw: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(raw || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export interface ConfiguredAiApiKey {
  id: string;
  label: string;
  apiKey: string;
  maskedKey: string;
  sourceEnv: string;
}

export const maskApiKey = (rawKey: string): string => {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 10) return '***';
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
};

export const isValidApiKey = (raw: string): boolean => {
  const trimmed = raw.trim();
  return trimmed.length > 10 && !trimmed.includes('xxxxxxxx');
};

export const parseModelList = (raw?: string): string[] => {
  if (!raw) return [];
  return raw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
};

const dedupeStrings = (items: string[]): string[] => Array.from(new Set(items.filter(Boolean)));

const parseApiKeysFromEnv = (): ConfiguredAiApiKey[] => {
  const collected: Array<{ label?: string; apiKey: string; sourceEnv: string }> = [];
  const seenKeys = new Set<string>();

  const pushKey = (apiKey: string, sourceEnv: string, label?: string) => {
    const trimmed = apiKey.trim();
    if (!isValidApiKey(trimmed) || seenKeys.has(trimmed)) return;
    seenKeys.add(trimmed);
    collected.push({
      label: label?.trim() || undefined,
      apiKey: trimmed,
      sourceEnv,
    });
  };

  // 1. Primary API key (AI_API_KEY, GEMINI_API_KEY, hoặc legacy OPENROUTER_API_KEY)
  for (const primaryEnv of ['AI_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY'] as const) {
    if (process.env[primaryEnv]) {
      pushKey(
        process.env[primaryEnv]!,
        primaryEnv,
        collected.length === 0 ? 'Key #1 (Primary)' : undefined
      );
    }
  }

  // 2. Numbered keys AI_API_KEY_1..20, GEMINI_API_KEY_1..20, OPENROUTER_API_KEY_1..20
  for (let i = 1; i <= 20; i++) {
    const aiKeyName = `AI_API_KEY_${i}`;
    if (process.env[aiKeyName]) {
      pushKey(process.env[aiKeyName]!, aiKeyName);
    }
  }
  for (let i = 1; i <= 20; i++) {
    const geminiKeyName = `GEMINI_API_KEY_${i}`;
    if (process.env[geminiKeyName]) {
      pushKey(process.env[geminiKeyName]!, geminiKeyName);
    }
  }
  for (let i = 1; i <= 20; i++) {
    const openRouterKeyName = `OPENROUTER_API_KEY_${i}`;
    if (process.env[openRouterKeyName]) {
      pushKey(process.env[openRouterKeyName]!, openRouterKeyName);
    }
  }

  // 3. Comma/newline-separated lists AI_API_KEYS, GEMINI_API_KEYS, OPENROUTER_API_KEYS
  for (const listEnvName of ['AI_API_KEYS', 'GEMINI_API_KEYS', 'OPENROUTER_API_KEYS'] as const) {
    const rawList = process.env[listEnvName];
    if (!rawList) continue;
    const entries = rawList
      .split(/[\r\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const entry of entries) {
      const eqIdx = entry.indexOf('=');
      if (eqIdx > 0) {
        const left = entry.slice(0, eqIdx).trim();
        const right = entry.slice(eqIdx + 1).trim();
        if (/^[a-zA-Z0-9_\-\s()]{1,40}$/.test(left) && isValidApiKey(right)) {
          pushKey(right, listEnvName, left);
          continue;
        }
      }
      pushKey(entry, listEnvName);
    }
  }

  return collected.map((item, idx) => ({
    id: `key-${idx + 1}`,
    label: item.label || `Key #${idx + 1}`,
    apiKey: item.apiKey,
    maskedKey: maskApiKey(item.apiKey),
    sourceEnv: item.sourceEnv,
  }));
};

const parsedApiKeys = parseApiKeysFromEnv();
const aiModelChat = (process.env.AI_MODEL_CHAT || 'gemini-3.5-flash-lite').trim();
const aiModelReasoning = (process.env.AI_MODEL_REASONING || 'gemini-3.8-flash').trim();
const aiModelFallbacks = parseModelList(
  process.env.AI_MODEL_FALLBACK || 'gemini-2.5-flash,gemini-2.5-flash-lite'
);
const aiApiBaseUrl = (
  process.env.AI_API_BASE_URL ||
  process.env.GEMINI_API_BASE_URL ||
  process.env.OPENROUTER_BASE_URL ||
  'https://generativelanguage.googleapis.com/v1beta/openai'
).replace(/\/+$/, '');
const parsedAiTimeout = parsePositiveInt(
  process.env.AI_TIMEOUT_MS || process.env.OPENROUTER_TIMEOUT_MS,
  45000
);

const resolveInternalServiceToken = (): string => {
  const direct = (process.env.INTERNAL_SERVICE_TOKEN || '').trim();
  if (direct) return direct;
  const rootEnvPath = path.join(__dirname, '../../../../.env');
  if (fs.existsSync(rootEnvPath)) {
    try {
      const parsed = dotenv.parse(fs.readFileSync(rootEnvPath));
      return (parsed.INTERNAL_SERVICE_TOKEN || '').trim();
    } catch {
      return '';
    }
  }
  return '';
};

const aiTimeoutMs = parsedAiTimeout;

export const env = {
  PORT: parsePositiveInt(process.env.AI_SERVICE_PORT || process.env.PORT, 8004),
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: databaseUrl,
  JWT_ACCESS_SECRET: jwtAccessSecret,
  ACADEMIC_SERVICE_URL: (process.env.ACADEMIC_SERVICE_URL || 'http://localhost:8002').replace(
    /\/+$/,
    ''
  ),
  TASK_SERVICE_URL: (process.env.TASK_SERVICE_URL || 'http://localhost:8003').replace(/\/+$/, ''),
  INTERNAL_HTTP_TIMEOUT_MS: parsePositiveInt(process.env.INTERNAL_HTTP_TIMEOUT_MS, 8000),
  INTERNAL_SERVICE_TOKEN: resolveInternalServiceToken(),
  AI_API_KEYS: parsedApiKeys,
  OPENROUTER_API_KEY: parsedApiKeys[0]?.apiKey || '',
  AI_API_BASE_URL: aiApiBaseUrl,
  OPENROUTER_BASE_URL: aiApiBaseUrl,
  OPENROUTER_APP_NAME: (process.env.OPENROUTER_APP_NAME || 'MentorAI').trim(),
  OPENROUTER_SITE_URL: (process.env.OPENROUTER_SITE_URL || 'http://localhost:5173').trim(),
  AI_TIMEOUT_MS: aiTimeoutMs,
  OPENROUTER_TIMEOUT_MS: aiTimeoutMs,
  AI_MODEL_CHAT: aiModelChat,
  AI_MODEL_REASONING: aiModelReasoning,
  AI_MODEL_FALLBACK: aiModelFallbacks[0] || 'gemini-2.5-flash',
  AI_MODEL_FALLBACKS: aiModelFallbacks,
  AI_MODEL_CHAT_LIST: dedupeStrings([
    aiModelChat,
    ...parseModelList(process.env.AI_MODEL_CHAT_FALLBACKS),
    ...aiModelFallbacks,
  ]),
  AI_MODEL_REASONING_LIST: dedupeStrings([
    aiModelReasoning,
    ...parseModelList(process.env.AI_MODEL_REASONING_FALLBACKS),
    ...aiModelFallbacks,
    aiModelChat,
  ]),
  AI_MODEL_EMBEDDING: (
    process.env.AI_MODEL_EMBEDDING || 'gemini-embedding-001'
  ).trim(),
  AI_KEY_COOLDOWN_RATE_LIMIT_MS: parsePositiveInt(
    process.env.AI_KEY_COOLDOWN_RATE_LIMIT_MS,
    60000
  ),
  AI_KEY_COOLDOWN_TRANSIENT_MS: parsePositiveInt(
    process.env.AI_KEY_COOLDOWN_TRANSIENT_MS,
    30000
  ),
  RAG_CHUNK_SIZE_TOKENS: parsePositiveInt(process.env.RAG_CHUNK_SIZE_TOKENS, 600),
  RAG_CHUNK_OVERLAP_TOKENS: parsePositiveInt(process.env.RAG_CHUNK_OVERLAP_TOKENS, 120),
  RAG_TOP_K: parsePositiveInt(process.env.RAG_TOP_K, 6),
  RAG_AUTO_SYNC_DEBOUNCE_MS: parsePositiveInt(process.env.RAG_AUTO_SYNC_DEBOUNCE_MS, 3000),
  AI_MAX_TOOL_ITERATIONS: parsePositiveInt(process.env.AI_MAX_TOOL_ITERATIONS, 5),
};
