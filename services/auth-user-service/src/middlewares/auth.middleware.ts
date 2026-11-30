import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../config/database';
import { ApiResponse, AuthRequest, UserRole } from '../types';
import { verifyAccessToken } from '../utils/jwt';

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

const parseRole = (value: unknown): UserRole | undefined => {
  return value === 'ADMIN' || value === 'USER' ? value : undefined;
};

const unauthorized = (res: Response<ApiResponse>, message: string) => {
  return res.status(401).json({
    success: false,
    error: { code: 'ERR_AUTH_002', message },
  });
};

const forbidden = (res: Response<ApiResponse>, message: string) => {
  return res.status(403).json({
    success: false,
    error: { code: 'ERR_AUTH_FORBIDDEN', message },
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
        return unauthorized(res, 'Invalid X-User-Id header');
      }

      const email = extractEmailFromBearer(authHeader);
      req.user = email ? { userId: gatewayUserId, email } : { userId: gatewayUserId };
      return next();
    }

    if (authHeader) {
      if (!authHeader.startsWith('Bearer ')) {
        return unauthorized(res, 'Missing or invalid authorization header');
      }

      const token = authHeader.slice(7).trim();
      const decoded = verifyAccessToken(token);
      const tokenUserId = decoded?.userId ? parsePositiveBigInt(String(decoded.userId)) : null;

      if (!tokenUserId) {
        return unauthorized(res, 'Invalid token payload');
      }

      const role = parseRole(decoded.role);
      req.user = {
        userId: tokenUserId,
        email: decoded.email,
        ...(role ? { role } : {}),
      };
      return next();
    }

    return unauthorized(res, 'Missing or invalid token');
  } catch {
    return unauthorized(res, 'Token expired or invalid');
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response<ApiResponse>,
  next: NextFunction
) => {
  try {
    if (!req.user?.userId) {
      return unauthorized(res, 'Missing or invalid token');
    }

    const user = await prisma.user.findFirst({
      where: { id: req.user.userId, deleted_at: null },
      select: { id: true, role: true },
    });

    if (!user) {
      return unauthorized(res, 'User account is no longer active');
    }

    if (user.role !== 'ADMIN') {
      return forbidden(res, 'Bạn không có quyền truy cập chức năng quản trị.');
    }

    req.user.role = user.role;
    return next();
  } catch (error) {
    return next(error);
  }
};
