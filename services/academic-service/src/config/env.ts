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

// Hỗ trợ fallback từ biến ACADEMIC_DATABASE_URL ở .env gốc sang DATABASE_URL của Prisma
if (!process.env.DATABASE_URL && process.env.ACADEMIC_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.ACADEMIC_DATABASE_URL;
}

// Giá trị mặc định an toàn cho môi trường dev cục bộ (Docker Postgres)
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    'postgresql://postgres:postgrespassword@localhost:5432/PLMS_AcademicDB?schema=public';
}

export const env = {
  PORT: parseInt(process.env.ACADEMIC_SERVICE_PORT || process.env.PORT || '8002', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'your_super_secret_jwt_key_plms_ai_2026',
  DATABASE_URL: process.env.DATABASE_URL,
  UPLOAD_DIR: process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'),
  MAX_FILE_SIZE_MB: parseInt(process.env.MAX_FILE_SIZE_MB || '20', 10),
};

