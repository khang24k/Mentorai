import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { ApiResponse } from '../types';
import { AppError } from './error.middleware';

export function parseBigIntParam(value: string | undefined, paramName = 'id'): bigint {
  const trimmed = value?.trim();
  if (!trimmed || !/^\d+$/.test(trimmed)) {
    throw new AppError(400, 'ERR_VALIDATION', `${paramName} không hợp lệ.`);
  }
  const parsed = BigInt(trimmed);
  if (parsed <= 0n) {
    throw new AppError(400, 'ERR_VALIDATION', `${paramName} không hợp lệ.`);
  }
  return parsed;
}

export const validate = (
  schema: Joi.Schema,
  source: 'body' | 'query' | 'params' = 'body'
) => {
  return (req: Request, res: Response<ApiResponse>, next: NextFunction) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message,
      }));

      return res.status(400).json({
        success: false,
        error: {
          code: 'ERR_VALIDATION',
          message: 'Dữ liệu đầu vào không hợp lệ.',
          details,
        },
      });
    }

    req[source] = value;
    next();
  };
};
