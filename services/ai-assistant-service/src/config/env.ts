import dotenv from 'dotenv';

dotenv.config();

// JWT_SECRET and AI_MONGODB_URI are strictly required for service to boot.
// OPENAI_API_KEY is optional — service runs in mock-stream fallback if missing.
const requiredEnvs = ['JWT_SECRET', 'AI_MONGODB_URI'];

for (const envVar of requiredEnvs) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

// Detect AI provider: 'gemini' (free) or 'openai' (paid)
const aiProvider = (process.env.AI_PROVIDER || 'gemini').toLowerCase() as 'gemini' | 'openai';

// Default base URLs per provider
const defaultBaseUrls: Record<string, string> = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  openai: 'https://api.openai.com/v1',
};

// Default models per provider
const defaultModels: Record<string, string> = {
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o-mini',
};

export const env = {
  PORT: parseInt(process.env.AI_SERVICE_PORT || '8003', 10),
  JWT_SECRET: process.env.JWT_SECRET as string,
  MONGODB_URI: process.env.AI_MONGODB_URI as string,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  AI_PROVIDER: aiProvider,
  AI_BASE_URL: process.env.AI_BASE_URL || defaultBaseUrls[aiProvider] || defaultBaseUrls.gemini,
  DEFAULT_AI_MODEL: process.env.DEFAULT_AI_MODEL || defaultModels[aiProvider] || defaultModels.gemini,
  MAX_MESSAGES_PER_DAY: parseInt(process.env.MAX_MESSAGES_PER_DAY || '50', 10),
};
