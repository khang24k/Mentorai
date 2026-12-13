import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const serviceEnvPath = path.join(__dirname, '../../.env');

if (fs.existsSync(serviceEnvPath)) {
  dotenv.config({ path: serviceEnvPath, override: true });
} else {
  dotenv.config({ override: true });
}

// Hỗ trợ ACADEMIC_DATABASE_URL như bí danh của DATABASE_URL khi chạy riêng lẻ
if (!process.env.DATABASE_URL && process.env.ACADEMIC_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.ACADEMIC_DATABASE_URL;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL (or ACADEMIC_DATABASE_URL)');
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
if (!jwtAccessSecret) {
  throw new Error('Missing required environment variable: JWT_ACCESS_SECRET');
}

const parsedPort = Number.parseInt(process.env.ACADEMIC_SERVICE_PORT || process.env.PORT || '', 10);
const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 8002;

const parsedMaxFileSize = Number.parseInt(process.env.MAX_FILE_SIZE_MB || '', 10);
const maxFileSizeMb =
  Number.isFinite(parsedMaxFileSize) && parsedMaxFileSize > 0 ? parsedMaxFileSize : 20;

const parsedAiSyncTimeout = Number.parseInt(process.env.AI_SYNC_TIMEOUT_MS || '', 10);
const aiSyncTimeoutMs =
  Number.isFinite(parsedAiSyncTimeout) && parsedAiSyncTimeout > 0 ? parsedAiSyncTimeout : 4000;

const parsedInternalHttpTimeout = Number.parseInt(process.env.INTERNAL_HTTP_TIMEOUT_MS || '', 10);
const internalHttpTimeoutMs =
  Number.isFinite(parsedInternalHttpTimeout) && parsedInternalHttpTimeout > 0
    ? parsedInternalHttpTimeout
    : 8000;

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

export const env = {
  PORT: port,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: databaseUrl,
  JWT_ACCESS_SECRET: jwtAccessSecret,
  UPLOAD_DIR: process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'),
  MAX_FILE_SIZE_MB: maxFileSizeMb,
  AUTH_USER_SERVICE_URL: (process.env.AUTH_USER_SERVICE_URL || 'http://localhost:8001').replace(
    /\/+$/,
    ''
  ),
  TASK_SERVICE_URL: (process.env.TASK_SERVICE_URL || 'http://localhost:8003').replace(/\/+$/, ''),
  AI_SERVICE_URL: (
    process.env.AI_SERVICE_URL ||
    process.env.AI_ASSISTANT_SERVICE_URL ||
    'http://localhost:8004'
  ).replace(/\/+$/, ''),
  AI_SYNC_TIMEOUT_MS: aiSyncTimeoutMs,
  INTERNAL_HTTP_TIMEOUT_MS: internalHttpTimeoutMs,
  INTERNAL_SERVICE_TOKEN: resolveInternalServiceToken(),
};
