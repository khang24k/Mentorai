import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const serviceEnvPath = path.join(__dirname, '../../.env');

if (fs.existsSync(serviceEnvPath)) {
  dotenv.config({ path: serviceEnvPath, override: true });
} else {
  dotenv.config({ override: true });
}

// Hỗ trợ TASK_DATABASE_URL như bí danh của DATABASE_URL khi chạy riêng lẻ
if (!process.env.DATABASE_URL && process.env.TASK_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TASK_DATABASE_URL;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL (or TASK_DATABASE_URL)');
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
if (!jwtAccessSecret) {
  throw new Error('Missing required environment variable: JWT_ACCESS_SECRET');
}

const parsedPort = Number.parseInt(process.env.TASK_SERVICE_PORT || process.env.PORT || '', 10);
const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 8003;

const parsedTimeout = Number.parseInt(process.env.INTERNAL_HTTP_TIMEOUT_MS || '', 10);
const internalHttpTimeoutMs =
  Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 5000;

export const env = {
  PORT: port,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: databaseUrl,
  JWT_ACCESS_SECRET: jwtAccessSecret,
  ACADEMIC_SERVICE_URL: (process.env.ACADEMIC_SERVICE_URL || 'http://localhost:8002').replace(
    /\/+$/,
    ''
  ),
  AUTH_USER_SERVICE_URL: (process.env.AUTH_USER_SERVICE_URL || 'http://localhost:8001').replace(
    /\/+$/,
    ''
  ),
  INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN || '',
  INTERNAL_HTTP_TIMEOUT_MS: internalHttpTimeoutMs,
};
