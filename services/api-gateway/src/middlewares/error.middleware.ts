import { Request, Response, NextFunction } from 'express';
import { ApiResponse } from '../types';
import { logger } from '../utils/logger';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  logger.error(`Error processing request ${req.method} ${req.url}:`, err);
  
  const response: ApiResponse = {
    success: false,
    error: {
      code: 'ERR_SYS_500',
      message: err.message || 'Internal Server Error',
    }
  };

  res.status(err.status || 500).json(response);
};
