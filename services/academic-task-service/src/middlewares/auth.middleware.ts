import { Response, NextFunction } from 'express';
import { AuthRequest, AppError } from '../types';
import { verifyToken } from '../utils/jwt';

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'No token provided');
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);

    req.user = {
      userId: BigInt(decoded.userId),
      email: decoded.email
    };

    next();
  } catch (error) {
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token'));
  }
};
