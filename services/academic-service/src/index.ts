import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorMiddleware } from './middlewares/error.middleware';
import academicRoutes from './routes/academic.routes';
import internalRoutes from './routes/internal.routes';
import { logger } from './utils/logger';

// Hỗ trợ tuần tự hóa BigInt sang JSON an toàn
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

export const app: Express = express();

// Middlewares cơ bản
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'academic-service',
    timestamp: new Date().toISOString(),
  });
});

// Public Academic APIs (qua api-gateway: /api/v1/academic/*)
app.use('/api/v1/academic', academicRoutes);

// Internal Microservice APIs (chỉ giao tiếp nội bộ giữa các services)
app.use('/internal/academic', internalRoutes);

// Xử lý lỗi tập trung
app.use(errorMiddleware);

if (require.main === module) {
  app.listen(env.PORT, () => {
    logger.info(`Academic Service is running on port ${env.PORT}`);
    logger.info(`Environment: ${env.NODE_ENV}`);
  });
}

