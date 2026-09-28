import dotenv from 'dotenv';

dotenv.config();

const requiredEnvs = ['JWT_SECRET', 'AI_MONGODB_URI', 'OPENAI_API_KEY'];

for (const envVar of requiredEnvs) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

export const env = {
  PORT: parseInt(process.env.AI_SERVICE_PORT || '8003', 10),
  JWT_SECRET: process.env.JWT_SECRET as string,
  MONGODB_URI: process.env.AI_MONGODB_URI as string,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY as string,
  DEFAULT_AI_MODEL: process.env.DEFAULT_AI_MODEL || 'gpt-4o-mini',
  MAX_MESSAGES_PER_DAY: parseInt(process.env.MAX_MESSAGES_PER_DAY || '50', 10),
};
