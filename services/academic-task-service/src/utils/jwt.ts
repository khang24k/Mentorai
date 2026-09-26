import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export const verifyToken = (token: string): any => {
  return jwt.verify(token, env.JWT_SECRET);
};
