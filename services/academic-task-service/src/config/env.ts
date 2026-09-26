import dotenv from 'dotenv';
dotenv.config();

const requiredEnvs = ['JWT_SECRET', 'DATABASE_URL'];
for (const envVar of requiredEnvs) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

export const env = {
  PORT: parseInt(process.env.ACADEMIC_SERVICE_PORT || process.env.PORT || '8002', 10),
  JWT_SECRET: process.env.JWT_SECRET as string,
  DATABASE_URL: process.env.DATABASE_URL as string,
};
