import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiResponse, AuthRequest } from '../types';

export const authMiddleware = (
  req: AuthRequest,
  res: Response<ApiResponse>,
  next: NextFunction
) => {
  try {
    // 1. Ưu tiên đọc định danh từ header X-User-Id do api-gateway chuyển tiếp
    const xUserIdHeader = req.headers['x-user-id'];
    const rawUserId = Array.isArray(xUserIdHeader) ? xUserIdHeader[0] : xUserIdHeader;

    if (rawUserId && /^\d+$/.test(rawUserId.trim())) {
      const parsedId = BigInt(rawUserId.trim());
      if (parsedId > 0n) {
        req.user = { userId: parsedId };
        return next();
      }
    }

    // 2. Fallback: Giải mã trực tiếp Bearer JWT nếu request đi qua Gateway chưa gắn X-User-Id hoặc gọi trực tiếp khi dev
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
      }) as {
        userId?: string | number;
        email?: string;
      };

      if (decoded?.userId !== undefined && /^\d+$/.test(String(decoded.userId))) {
        req.user = {
          userId: BigInt(decoded.userId),
          email: decoded.email,
        };
        return next();
      }
    }

    return res.status(401).json({
      success: false,
      error: {
        code: 'ERR_AUTH_002',
        message: 'Thiếu thông tin xác thực người dùng (X-User-Id hoặc Bearer Token hợp lệ).',
      },
    });
  } catch (_error) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'ERR_AUTH_002',
        message: 'Token hết hạn hoặc thông tin định danh không hợp lệ.',
      },
    });
  }
};

/**
 * Helper chuyển chuỗi ID trên URL params sang BigInt an toàn
 */
export function parseBigIntParam(value: string | undefined, paramName = 'id'): bigint {
  if (!value || !/^\d+$/.test(value.trim())) {
    throw new Error(`INVALID_BIGINT:${paramName}`);
  }
  return BigInt(value.trim());
}

