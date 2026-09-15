import dotenv from 'dotenv';
dotenv.config();

export const env = {
  PORT: process.env.ACADEMIC_SERVICE_PORT || process.env.PORT || 8002,
  JWT_SECRET: process.env.JWT_SECRET || 'your_super_secret_jwt_key_plms_ai_2026',
  DATABASE_URL: process.env.DATABASE_URL
};
