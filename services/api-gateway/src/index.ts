import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { proxyRoutes } from './routes/proxy.routes';
import { errorHandler } from './middlewares/error.middleware';
import { generalLimiter, authLimiter } from './middlewares/rate-limit.middleware';
import { logger } from './utils/logger';

const app = express();

// Security headers
app.use(helmet());

// CORS configuration
app.use(cors({
  origin: env.CORS_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Logging
app.use(morgan('dev'));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway',
    timestamp: new Date().toISOString(),
  });
});

// Apply rate limiting
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/register', authLimiter);
app.use('/api/v1/auth/forgot-password', authLimiter);
app.use('/api/v1/auth/verify-reset-otp', authLimiter);
app.use('/api/v1/auth/reset-password', authLimiter);
app.use(generalLimiter);

// Setup proxy routes
// Not using express.json() or express.urlencoded() globally to avoid blocking file uploads 
// and proxy payload forwarding issues
app.use(proxyRoutes);

// Global Error Handler
app.use(errorHandler);

const PORT = env.PORT;

app.listen(PORT, () => {
  logger.info(`API Gateway is running on port ${PORT}`);
  logger.info(`Environment: ${env.NODE_ENV}`);
});
