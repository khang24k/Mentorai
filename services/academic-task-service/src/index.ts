import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './middlewares/error.middleware';
import subjectRoutes from './routes/subject.routes';
import taskRoutes from './routes/task.routes';
import planRoutes from './routes/plan.routes';
import taskController from './controllers/task.controller';
import { authenticate } from './middlewares/auth.middleware';

// BigInt serialization
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

const app: Express = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({ success: true, message: 'Academic Service is healthy' });
});

import sessionRoutes from './routes/session.routes';
import notificationRoutes from './routes/notification.routes';

app.use('/api/v1/academic/subjects', subjectRoutes);
app.use('/api/v1/academic/tasks', taskRoutes);
app.use('/api/v1/academic/plans', planRoutes);
app.use('/api/v1/academic/study-sessions', sessionRoutes);
app.use('/api/v1/study-sessions', sessionRoutes);
app.use('/api/v1/academic/notifications', notificationRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.get('/api/v1/academic/dashboard/stats', authenticate, taskController.getStats);

app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`Academic Task Service running on port ${env.PORT}`);
});
