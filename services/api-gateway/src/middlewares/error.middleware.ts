import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { ApiResponse } from '../types';
import { logger } from '../utils/logger';

export const blockInternalMiddleware = (_req: Request, res: Response<ApiResponse>) => {
  return res.status(403).json({
    success: false,
    error: {
      code: 'ERR_FORBIDDEN_INTERNAL',
      message: 'Access to internal endpoints is forbidden.',
    },
  });
};

export const notFoundHandler = (req: Request, res: Response<ApiResponse>) => {
  return res.status(404).json({
    success: false,
    error: {
      code: 'ERR_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
};

export const errorHandler = (
  err: any,
  req: Request,
  res: Response<ApiResponse>,
  next: NextFunction
) => {
  if (res.headersSent) {
    return next(err);
  }

  logger.error(`Error processing request ${req.method} ${req.originalUrl}:`, err);

  const status = typeof err?.status === 'number' ? err.status : 500;
  const message =
    env.NODE_ENV === 'production'
      ? 'Internal Server Error'
      : err?.message || 'Internal Server Error';

  return res.status(status).json({
    success: false,
    error: {
      code: 'ERR_SYS_500',
      message,
    },
  });
};
