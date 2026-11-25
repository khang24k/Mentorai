import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiResponse, JwtPayload } from '../types';

export const PUBLIC_AUTH_ROUTES = new Set<string>([
  'POST /api/v1/auth/register',
  'POST /api/v1/auth/login',
  'POST /api/v1/auth/refresh',
  'POST /api/v1/auth/refresh-token',
  'POST /api/v1/auth/forgot-password',
  'POST /api/v1/auth/verify-reset-otp',
  'POST /api/v1/auth/reset-password',
]);

const normalizePath = (pathname: string): string => {
  const clean = pathname.split('?')[0].replace(/\/+$/, '');
  return clean || '/';
};

const unauthorized = (res: Response<ApiResponse>, message: string) => {
  return res.status(401).json({
    success: false,
    error: {
      code: 'ERR_AUTH_002',
      message,
    },
  });
};

export const gatewayAuthMiddleware = (
  req: Request,
  res: Response<ApiResponse>,
  next: NextFunction
) => {
  // Strip any client-supplied X-User-Id header to prevent identity spoofing.
  delete req.headers['x-user-id'];

  if (req.method === 'OPTIONS') {
    return next();
  }

  const rawPath = req.baseUrl
    ? `${req.baseUrl}${req.path || ''}`
    : req.path || req.originalUrl || req.url || '/';
  const routeKey = `${req.method.toUpperCase()} ${normalizePath(rawPath)}`;

  if (PUBLIC_AUTH_ROUTES.has(routeKey)) {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return unauthorized(res, 'Missing or invalid authorization token.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return unauthorized(res, 'Missing or invalid authorization token.');
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
    }) as JwtPayload;

    const rawUserId = decoded?.userId !== undefined ? String(decoded.userId).trim() : '';
    if (!/^\d+$/.test(rawUserId) || BigInt(rawUserId) <= 0n) {
      return unauthorized(res, 'Invalid authorization token payload.');
    }

    req.headers['x-user-id'] = rawUserId;
    return next();
  } catch {
    return unauthorized(res, 'Token expired or invalid.');
  }
};
