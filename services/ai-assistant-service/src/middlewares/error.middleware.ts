import { Request, Response, NextFunction, RequestHandler } from 'express';
import { env } from '../config/env';
import { ApiResponse } from '../types';
import { logger } from '../utils/logger';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    public message: string,
    public details?: any
  ) {
    super(message);
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const asyncHandler = (
  fn: (req: any, res: Response, next: NextFunction) => Promise<any>
): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export const notFoundHandler = (req: Request, res: Response<ApiResponse>) => {
  return res.status(404).json({
    success: false,
    error: {
      code: 'ERR_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
};

export const errorMiddleware = (
  err: any,
  req: Request,
  res: Response<ApiResponse>,
  next: NextFunction
) => {
  logger.error(`Error on ${req.method} ${req.originalUrl}:`, err);

  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({
      success: false,
      error: {
        code: 'ERR_AI_DUPLICATE',
        message: 'Dữ liệu bị trùng lặp với bản ghi đã tồn tại.',
        details: env.NODE_ENV === 'production' ? undefined : err.meta,
      },
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      success: false,
      error: {
        code: 'ERR_AI_NOT_FOUND',
        message: 'Không tìm thấy bản ghi yêu cầu.',
      },
    });
  }

  if (err?.name === 'TimeoutError' || err?.code === 'ABORT_ERR') {
    return res.status(504).json({
      success: false,
      error: {
        code: 'ERR_AI_TIMEOUT',
        message: 'Yêu cầu tới dịch vụ AI quá thời gian chờ. Vui lòng thử lại sau.',
      },
    });
  }

  return res.status(500).json({
    success: false,
    error: {
      code: 'ERR_SYS_500',
      message: 'Internal Server Error',
    },
  });
};
