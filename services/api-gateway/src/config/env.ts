import dotenv from 'dotenv';

dotenv.config();

export const env = {
  PORT: process.env.PORT || 8000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  AUTH_SERVICE_URL: process.env.AUTH_SERVICE_URL || 'http://localhost:8001',
  ACADEMIC_SERVICE_URL: process.env.ACADEMIC_SERVICE_URL || 'http://localhost:8002',
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://localhost:8003',
  NOTIFICATION_SERVICE_URL: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:8004',
};
