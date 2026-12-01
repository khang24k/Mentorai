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
  OPENROUTER_API_KEY: (process.env.OPENROUTER_API_KEY || '').trim(),
  OPENROUTER_BASE_URL: (
    process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1'
  ).replace(/\/+$/, ''),
  OPENROUTER_APP_NAME: (process.env.OPENROUTER_APP_NAME || 'MentorAI').trim(),
  OPENROUTER_SITE_URL: (process.env.OPENROUTER_SITE_URL || 'http://localhost:5173').trim(),
  OPENROUTER_TIMEOUT_MS: parsePositiveInt(process.env.OPENROUTER_TIMEOUT_MS, 45000),
  AI_MODEL_CHAT: (process.env.AI_MODEL_CHAT || 'google/gemini-2.5-flash').trim(),
  AI_MODEL_REASONING: (process.env.AI_MODEL_REASONING || 'openai/gpt-4o-mini').trim(),
  AI_MODEL_FALLBACK: (process.env.AI_MODEL_FALLBACK || 'openai/gpt-4o-mini').trim(),
  AI_MODEL_EMBEDDING: (
    process.env.AI_MODEL_EMBEDDING || 'openai/text-embedding-3-small'
  ).trim(),
  RAG_CHUNK_SIZE_TOKENS: parsePositiveInt(process.env.RAG_CHUNK_SIZE_TOKENS, 600),
  RAG_CHUNK_OVERLAP_TOKENS: parsePositiveInt(process.env.RAG_CHUNK_OVERLAP_TOKENS, 120),
  RAG_TOP_K: parsePositiveInt(process.env.RAG_TOP_K, 6),
  RAG_AUTO_SYNC_DEBOUNCE_MS: parsePositiveInt(process.env.RAG_AUTO_SYNC_DEBOUNCE_MS, 3000),
  AI_MAX_TOOL_ITERATIONS: parsePositiveInt(process.env.AI_MAX_TOOL_ITERATIONS, 5),
};
