import { Request, Response, NextFunction } from 'express';
import { ObjectSchema } from 'joi';
import { AppError } from '../types';

export const validate = (schema: ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) {
      const details = error.details.map((x) => x.message);
      next(new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details));
    } else {
      req.body = value;
      next();
    }
  };
};

export const validateQuery = (schema: ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.query, { abortEarly: false, stripUnknown: true });
    if (error) {
      const details = error.details.map((x) => x.message);
      next(new AppError(400, 'VALIDATION_ERROR', 'Query validation failed', details));
    } else {
      req.query = value;
      next();
    }
  };
};
