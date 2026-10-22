import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface JwtPayload {
  userId: string;
  email?: string;
  type?: 'access' | 'refresh';
}

export const generateAccessToken = (userId: bigint, email: string): string => {
  return jwt.sign(
    { userId: userId.toString(), email, type: 'access' },
    env.JWT_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRATION as any }
  );
};

export const generateRefreshToken = (userId: bigint): string => {
  return jwt.sign(
    { userId: userId.toString(), type: 'refresh' },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRATION as any }
  );
};

export const verifyAccessToken = (token: string): JwtPayload => {
  const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
  if (payload.type && payload.type !== 'access') {
    throw new Error('Invalid token type: expected access token');
  }
  return payload;
};

export const verifyRefreshToken = (token: string): JwtPayload => {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
  if (payload.type && payload.type !== 'refresh') {
    throw new Error('Invalid token type: expected refresh token');
  }
  return payload;
};
