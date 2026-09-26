import rateLimit from 'express-rate-limit';
import { ApiResponse } from '../types';

const generateRateLimitResponse = (): ApiResponse => ({
  success: false,
  error: {
    code: 'ERR_SYS_429',
    message: 'Too many requests, please try again later.',
  }
});

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 1000, // 1000 requests per 15 minutes for SPA client
  standardHeaders: true,
  legacyHeaders: false,
  message: generateRateLimitResponse(),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50, // 50 requests per 15 minutes for auth attempts
  standardHeaders: true,
  legacyHeaders: false,
  message: generateRateLimitResponse(),
});
