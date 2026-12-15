import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import prisma from './config/database';
import { errorMiddleware } from './middlewares/error.middleware';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import internalRoutes from './routes/internal.routes';
import { ApiResponse } from './types';
import { logger } from './utils/logger';

// Serialize BigInt values as strings in JSON responses
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

export const app: Express = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', async (req: Request, res: Response) => {
  const checkDb = req.query.db === '1' || req.query.db === 'true';
  if (!checkDb) {
    res.status(200).json({
      status: 'ok',
      service: 'auth-user-service',
      database: 'skipped',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: 'ok',
      service: 'auth-user-service',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Health check failed - Database unreachable:', error);
    res.status(503).json({
      status: 'degraded',
      service: 'auth-user-service',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/internal', internalRoutes);

app.use((req: Request, res: Response<ApiResponse>) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ERR_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
});

app.use(errorMiddleware);

let server: ReturnType<Express['listen']> | undefined;

const startServer = () => {
  server = app.listen(env.PORT, () => {
    logger.info(`Auth User Service is running on port ${env.PORT}`);
  });
};

const shutdown = async (signal: string) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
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
