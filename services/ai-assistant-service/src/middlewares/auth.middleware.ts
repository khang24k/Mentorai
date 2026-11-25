import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiResponse, AuthRequest } from '../types';

const parsePositiveBigInt = (value: string): bigint | null => {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = BigInt(trimmed);
  return parsed > 0n ? parsed : null;
};

const extractEmailFromBearer = (authHeader?: string): string | undefined => {
  if (!authHeader?.startsWith('Bearer ')) return undefined;
  const token = authHeader.slice(7).trim();
  if (!token) return undefined;
  const decoded = jwt.decode(token) as { email?: unknown } | null;
  return typeof decoded?.email === 'string' ? decoded.email : undefined;
};

const unauthorized = (res: Response<ApiResponse>, message: string) => {
  return res.status(401).json({
    success: false,
    error: { code: 'ERR_AUTH_002', message },
  });
};

export const authMiddleware = (
  req: AuthRequest,
  res: Response<ApiResponse>,
  next: NextFunction
) => {
  try {
    const rawHeader = req.headers['x-user-id'];
    const gatewayHeader = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader)?.trim();
    const authHeader = req.headers.authorization;

    if (gatewayHeader) {
      const gatewayUserId = parsePositiveBigInt(gatewayHeader);
      if (!gatewayUserId) {
        return unauthorized(res, 'Header X-User-Id không hợp lệ.');
      }

      const email = extractEmailFromBearer(authHeader);
      req.user = email ? { userId: gatewayUserId, email } : { userId: gatewayUserId };
      return next();
    }

    if (authHeader) {
      if (!authHeader.startsWith('Bearer ')) {
        return unauthorized(res, 'Authorization header phải có định dạng Bearer Token.');
      }

      const token = authHeader.slice(7).trim();
      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
      }) as {
        userId?: string | number;
        email?: string;
      };

      const tokenUserId =
        decoded?.userId !== undefined ? parsePositiveBigInt(String(decoded.userId)) : null;

      if (!tokenUserId) {
        return unauthorized(res, 'Thông tin định danh trong token không hợp lệ.');
      }

      req.user = { userId: tokenUserId, email: decoded.email };
      return next();
    }

    return unauthorized(
      res,
      'Thiếu thông tin xác thực người dùng (X-User-Id hoặc Bearer Token hợp lệ).'
    );
  } catch {
    return unauthorized(res, 'Token hết hạn hoặc thông tin định danh không hợp lệ.');
  }
};
