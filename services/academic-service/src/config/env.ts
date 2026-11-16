import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const serviceEnvPath = path.join(__dirname, '../../.env');
const rootEnvPath = path.join(__dirname, '../../../../.env');

if (fs.existsSync(serviceEnvPath)) {
  dotenv.config({ path: serviceEnvPath });
} else if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

// Cho phép cấu hình rõ URL riêng của Academic thay vì âm thầm dùng database local mặc định.
if (!process.env.DATABASE_URL && process.env.ACADEMIC_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.ACADEMIC_DATABASE_URL;
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL (or ACADEMIC_DATABASE_URL)');
}

const directUrl = process.env.DIRECT_URL || process.env.ACADEMIC_DIRECT_URL;
if (!directUrl) {
  throw new Error('Missing required environment variable: DIRECT_URL (or ACADEMIC_DIRECT_URL)');
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET;
if (!jwtAccessSecret) {
  throw new Error('Missing required environment variable: JWT_ACCESS_SECRET');
}

export const env = {
  PORT: parseInt(process.env.ACADEMIC_SERVICE_PORT || process.env.PORT || '8002', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: databaseUrl,
  DIRECT_URL: directUrl,
  JWT_ACCESS_SECRET: jwtAccessSecret,
  UPLOAD_DIR: process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'),
  MAX_FILE_SIZE_MB: parseInt(process.env.MAX_FILE_SIZE_MB || '20', 10),
};

