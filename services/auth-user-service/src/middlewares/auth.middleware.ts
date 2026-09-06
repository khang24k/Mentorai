import { Request, Response, NextFunction } from 'express';
import { ApiResponse, AuthRequest } from '../types';
import { verifyAccessToken } from '../utils/jwt';

export const authMiddleware = (req: AuthRequest, res: Response<ApiResponse>, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'ERR_AUTH_002',
          message: 'Missing or invalid token',
        },
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    if (!decoded.userId || !decoded.email) {
      throw new Error('Invalid token payload');
    }

    req.user = {
      userId: BigInt(decoded.userId),
      email: decoded.email,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'ERR_AUTH_002',
        message: 'Token expired or invalid',
      },
    });
  }
};
