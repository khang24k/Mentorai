import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const requiredEnvs = ['DATABASE_URL'];
for (const envKey of requiredEnvs) {
  if (!process.env[envKey]) {
    throw new Error(`Missing required environment variable: ${envKey}`);
  }
}

// Fallback to legacy JWT_SECRET if access/refresh secrets are not individually set
const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
const jwtResetSecret = process.env.JWT_RESET_SECRET || jwtAccessSecret;
const nodeEnv = process.env.NODE_ENV || 'development';
const emailProvider = (process.env.EMAIL_PROVIDER || 'smtp').toLowerCase();
const resendApiKey = process.env.RESEND_API_KEY || '';
const emailFrom = process.env.EMAIL_FROM || process.env.SMTP_USER || '';
const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
const smtpPort = parseInt(process.env.SMTP_PORT || '587', 10);
const smtpUser = process.env.SMTP_USER || '';
const smtpPassword = process.env.SMTP_PASSWORD || '';

if (!jwtAccessSecret || !jwtRefreshSecret) {
  throw new Error('Missing required JWT secrets: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be configured.');
}

if (!['smtp', 'resend'].includes(emailProvider)) throw new Error('EMAIL_PROVIDER must be either smtp or resend.');
if (nodeEnv !== 'development') {
  if (!emailFrom || (emailProvider === 'resend' && !resendApiKey) || (emailProvider === 'smtp' && (!smtpUser || !smtpPassword))) {
    throw new Error('Email configuration is incomplete for EMAIL_PROVIDER.');
  }
}

export const env = {
  NODE_ENV: nodeEnv,
  PORT: parseInt(process.env.AUTH_SERVICE_PORT || '8001', 10),
  JWT_ACCESS_SECRET: jwtAccessSecret,
  JWT_REFRESH_SECRET: jwtRefreshSecret,
  JWT_RESET_SECRET: jwtResetSecret as string,
  JWT_ACCESS_EXPIRATION: process.env.JWT_ACCESS_EXPIRATION || '15m',
  JWT_REFRESH_EXPIRATION: process.env.JWT_REFRESH_EXPIRATION || '7d',
  JWT_RESET_EXPIRATION: process.env.JWT_RESET_EXPIRATION || '10m',
  EMAIL_PROVIDER: emailProvider as 'smtp' | 'resend',
  RESEND_API_KEY: resendApiKey,
  EMAIL_FROM: emailFrom,
  SMTP_HOST: smtpHost,
  SMTP_PORT: smtpPort,
  SMTP_USER: smtpUser,
  SMTP_PASSWORD: smtpPassword,
  DATABASE_URL: process.env.DATABASE_URL as string,
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 mins default
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '10', 10), // 10 attempts default
};
