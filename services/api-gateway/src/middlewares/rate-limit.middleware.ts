import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { ApiResponse } from '../types';

const createRateLimitResponse = (): ApiResponse => ({
  success: false,
  error: {
    code: 'ERR_SYS_429',
    message: 'Too many requests, please try again later.',
  },
});

export const generalLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: createRateLimitResponse(),
});

export const authLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: createRateLimitResponse(),
});
