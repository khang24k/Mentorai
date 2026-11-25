import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const serviceEnvPath = path.join(__dirname, '../../.env');
if (fs.existsSync(serviceEnvPath)) {
  dotenv.config({ path: serviceEnvPath, override: true });
} else {
  dotenv.config({ override: true });
}

const jwtAccessSecret = (process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || '').trim();
if (!jwtAccessSecret) {
  throw new Error('Missing required environment variable: JWT_ACCESS_SECRET');
}

export const env = {
  PORT: Number.parseInt(process.env.PORT || '8000', 10) || 8000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  JWT_ACCESS_SECRET: jwtAccessSecret,
  AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || 'http://localhost:8001',
  ACADEMIC_SERVICE_URL: process.env.ACADEMIC_SERVICE_URL || 'http://localhost:8002',
  TASK_SERVICE_URL: process.env.TASK_SERVICE_URL || 'http://localhost:8003',
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://localhost:8004',
  RATE_LIMIT_WINDOW_MS: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10) || 900_000,
  RATE_LIMIT_MAX: Number.parseInt(process.env.RATE_LIMIT_MAX || '1000', 10) || 1000,
  AUTH_RATE_LIMIT_MAX: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || '50', 10) || 50,
};
