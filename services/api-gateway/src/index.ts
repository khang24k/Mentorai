import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { gatewayAuthMiddleware } from './middlewares/auth.middleware';
import {
  blockInternalMiddleware,
  errorHandler,
  notFoundHandler,
} from './middlewares/error.middleware';
import { authLimiter, generalLimiter } from './middlewares/rate-limit.middleware';
import { proxyRoutes } from './routes/proxy.routes';
import { logger } from './utils/logger';

const app = express();
app.set('trust proxy', 1);

const corsOrigins =
  env.CORS_ORIGIN === '*'
    ? '*'
    : env.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'Last-Event-ID'],
    credentials: env.CORS_ORIGIN !== '*',
  })
);
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway',
    timestamp: new Date().toISOString(),
  });
});

// Block direct external access to internal service-to-service paths
app.use('/internal', blockInternalMiddleware);

// Rate limiting
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/register', authLimiter);
app.use('/api/v1/auth/forgot-password', authLimiter);
app.use('/api/v1/auth/verify-reset-otp', authLimiter);
app.use('/api/v1/auth/reset-password', authLimiter);
app.use('/api/v1', generalLimiter);

// Centralized JWT validation & X-User-Id forwarding (skips CORS preflight & public auth routes)
app.use('/api/v1', gatewayAuthMiddleware);

// Reverse proxy without global body-parser so JSON/multipart uploads & SSE stream cleanly
app.use(proxyRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  app.listen(env.PORT, () => {
    logger.info(`API Gateway running on port ${env.PORT} (${env.NODE_ENV})`);
  });
}

export { app };
export default app;
