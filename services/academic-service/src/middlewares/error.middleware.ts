import { Request, Response, NextFunction, RequestHandler } from 'express';
import multer from 'multer';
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

export const errorMiddleware = (
  err: any,
  req: Request,
  res: Response<ApiResponse>,
  _next: NextFunction
) => {
  logger.error(`Error on ${req.method} ${req.originalUrl}:`, err);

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

  if (err instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'ERR_ACAD_UPLOAD',
        message: `File upload error: ${err.message}`,
      },
    });
  }

  // Xử lý lỗi Prisma phổ biến
  if (err?.code === 'P2002') {
    return res.status(409).json({
      success: false,
      error: {
        code: 'ERR_ACAD_DUPLICATE',
        message: 'Dữ liệu bị trùng lặp với bản ghi đã tồn tại.',
        details: err.meta,
      },
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      success: false,
      error: {
        code: 'ERR_ACAD_NOT_FOUND',
        message: 'Không tìm thấy bản ghi yêu cầu.',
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

