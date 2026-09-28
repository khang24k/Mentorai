import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { connectDatabase, isDatabaseConnected } from './config/database';
import { logger } from './utils/logger';
import chatRoutes from './routes/chat.routes';
import { errorHandler } from './middlewares/error.middleware';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'ok', 
    service: 'ai-assistant-service',
    database: isDatabaseConnected() ? 'connected' : 'disconnected'
  });
});

app.use('/api/v1/ai', chatRoutes);

app.use(errorHandler);

const startServer = async () => {
  app.listen(env.PORT, async () => {
    logger.info(`AI Assistant Service is running on port ${env.PORT}`);
    await connectDatabase();
  });
};

startServer().catch((error) => {
  logger.error('Failed to start server:', error);
  process.exit(1);
});
