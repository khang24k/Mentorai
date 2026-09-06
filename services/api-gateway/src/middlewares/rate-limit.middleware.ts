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
  limit: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: generateRateLimitResponse(),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20, // 20 requests per 15 minutes for auth
  standardHeaders: true,
  legacyHeaders: false,
  message: generateRateLimitResponse(),
});
