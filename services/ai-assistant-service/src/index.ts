import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import prisma from './config/database';
import { errorMiddleware, notFoundHandler } from './middlewares/error.middleware';
import aiRoutes from './routes/ai.routes';
import internalAiRoutes from './routes/internal.routes';
import { aiKeyPoolService } from './services/ai-key-pool.service';
import { openRouterService } from './services/openrouter.service';
import { ragService } from './services/rag.service';
import { logger } from './utils/logger';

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
  const buildOkPayload = (database: 'skipped' | 'connected') => {
    const keySnapshot = aiKeyPoolService.getStatusSnapshot();
    return {
      status: 'ok',
      service: 'ai-assistant-service',
      database,
      openrouterConfigured: openRouterService.isConfigured(),
      keyPool: {
        total: keySnapshot.summary.total,
        active: keySnapshot.summary.active,
        cooldown: keySnapshot.summary.cooldown,
        invalid: keySnapshot.summary.invalid,
        disabled: keySnapshot.summary.disabled,
      },
      models: {
        chat: env.AI_MODEL_CHAT,
        reasoning: env.AI_MODEL_REASONING,
        embedding: env.AI_MODEL_EMBEDDING,
      },
      timestamp: new Date().toISOString(),
    };
  };

  if (!checkDb) {
    res.status(200).json(buildOkPayload('skipped'));
    return;
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json(buildOkPayload('connected'));
  } catch (error) {
    logger.error('Health check failed - Database unreachable:', error);
    res.status(503).json({
      status: 'degraded',
      service: 'ai-assistant-service',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// Public AI Assistant APIs (qua api-gateway)
app.use('/api/v1/ai', aiRoutes);

// Internal Microservice APIs (chỉ giao tiếp nội bộ giữa các services)
app.use('/internal/ai', internalAiRoutes);

app.use(notFoundHandler);
app.use(errorMiddleware);

let server: ReturnType<Express['listen']> | undefined;

const startServer = () => {
  server = app.listen(env.PORT, () => {
    const keySummary = aiKeyPoolService.getStatusSnapshot().summary;
    logger.info(`AI Assistant Service is running on port ${env.PORT}`);
    logger.info(`Environment: ${env.NODE_ENV}`);
    logger.info(
      `OpenRouter configured: ${openRouterService.isConfigured() ? `YES (${keySummary.total} key(s), ${keySummary.active} active)` : 'NO (Grounded Fallback Mode)'}`
    );
  });
};

const shutdown = async (signal: string) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  ragService.clearScheduledSyncs();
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
