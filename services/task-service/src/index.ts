import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import prisma from './config/database';
import { errorMiddleware, notFoundHandler } from './middlewares/error.middleware';
import calendarRoutes from './routes/calendar.routes';
import internalRoutes from './routes/internal.routes';
import taskRoutes from './routes/task.routes';
import { logger } from './utils/logger';
import { startTaskReminderEmailWorker } from './services/task-reminder-email.worker';

// Hỗ trợ tuần tự hóa BigInt sang JSON an toàn
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

export const app: Express = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/health', async (req: Request, res: Response) => {
  const checkDb = req.query.db === '1' || req.query.db === 'true';
  if (!checkDb) {
    res.status(200).json({
      status: 'ok',
      service: 'task-service',
      database: 'skipped',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: 'ok',
      service: 'task-service',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Health check failed - Database unreachable:', error);
    res.status(503).json({
      status: 'degraded',
      service: 'task-service',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// Public Task & Calendar APIs (qua api-gateway)
app.use('/api/v1/tasks', taskRoutes);
app.use('/api/v1/calendar', calendarRoutes);

// Internal Microservice APIs (chỉ giao tiếp nội bộ giữa các services)
app.use('/internal/tasks', internalRoutes);

app.use(notFoundHandler);
app.use(errorMiddleware);

let server: ReturnType<Express['listen']> | undefined;
let stopReminderEmailWorker: (() => void) | undefined;

const startServer = () => {
  stopReminderEmailWorker = startTaskReminderEmailWorker();
  server = app.listen(env.PORT, () => {
    logger.info(`Task Service is running on port ${env.PORT}`);
    logger.info(`Environment: ${env.NODE_ENV}`);
  });
};

const shutdown = async (signal: string) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  stopReminderEmailWorker?.();
  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');
      await prisma.$disconnect();
      logger.info('Database connection closed.');
      process.exit(0);
    });
  } else {
    await prisma.$disconnect();
    process.exit(0);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

if (require.main === module) {
  startServer();
}

export default app;
