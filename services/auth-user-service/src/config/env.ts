import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env'), override: true });

if (!process.env.DATABASE_URL) {
  throw new Error('Missing required environment variable: DATABASE_URL');
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;

if (!jwtAccessSecret || !jwtRefreshSecret) {
  throw new Error('Missing required JWT secrets: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be configured.');
}

const nodeEnv = process.env.NODE_ENV || 'development';
const emailProvider = (process.env.EMAIL_PROVIDER || 'smtp').toLowerCase();

if (emailProvider !== 'smtp' && emailProvider !== 'resend') {
  throw new Error('EMAIL_PROVIDER must be either "smtp" or "resend".');
}

const resendApiKey = process.env.RESEND_API_KEY || '';
const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
const smtpPort = Number.parseInt(process.env.SMTP_PORT || '587', 10) || 587;
const smtpUser = process.env.SMTP_USER || '';
const smtpPassword = process.env.SMTP_PASSWORD || '';
const emailFrom = process.env.EMAIL_FROM || smtpUser;

if (nodeEnv !== 'development') {
  const smtpInvalid = emailProvider === 'smtp' && (!smtpUser || !smtpPassword);
  const resendInvalid = emailProvider === 'resend' && !resendApiKey;
  if (!emailFrom || smtpInvalid || resendInvalid) {
    throw new Error('Email configuration is incomplete for EMAIL_PROVIDER.');
  }
}

export const env = {
  NODE_ENV: nodeEnv,
  PORT: Number.parseInt(process.env.AUTH_SERVICE_PORT || process.env.PORT || '8001', 10) || 8001,
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_ACCESS_SECRET: jwtAccessSecret,
  JWT_REFRESH_SECRET: jwtRefreshSecret,
  JWT_RESET_SECRET: process.env.JWT_RESET_SECRET || jwtAccessSecret,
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
  INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN || '',
  RATE_LIMIT_WINDOW_MS: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10) || 900_000,
  RATE_LIMIT_MAX_REQUESTS: Number.parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '10', 10) || 10,
};
