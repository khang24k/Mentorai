import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole } from '../types';

export interface JwtPayload {
  userId: string;
  email?: string;
  role?: UserRole;
  jti?: string;
}

export const generateAccessToken = (
  userId: bigint,
  email: string,
  role: UserRole = 'USER'
): string => {
  return jwt.sign(
    { userId: userId.toString(), email, role },
    env.JWT_ACCESS_SECRET,
    { algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRATION as any }
  );
};

export const generateRefreshToken = (userId: bigint): string => {
  return jwt.sign(
    { userId: userId.toString(), jti: randomUUID() },
    env.JWT_REFRESH_SECRET,
    { algorithm: 'HS256', expiresIn: env.JWT_REFRESH_EXPIRATION as any }
  );
};

export const verifyAccessToken = (token: string): JwtPayload => {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
};

export const verifyRefreshToken = (token: string): JwtPayload => {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
};
