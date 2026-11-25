import { Router } from 'express';
import { calendarController } from '../controllers/calendar.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/events', calendarController.getEvents);

export default router;
