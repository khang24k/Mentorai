import { Router } from 'express';
import {
  createReminderSchema,
  createTaskSchema,
  taskController,
  updateReminderSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
} from '../controllers/task.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';

const router = Router();

router.use(authMiddleware);

// Các route tĩnh phải đứng trước /:taskId
router.get('/upcoming-deadlines', taskController.getUpcomingDeadlines);
router.get('/analytics/productivity', taskController.getProductivityAnalytics);

router.put(
  '/reminders/:reminderId',
  validate(updateReminderSchema),
  taskController.updateReminder
);
router.delete('/reminders/:reminderId', taskController.deleteReminder);

router.get('/', taskController.listTasks);
router.post('/', validate(createTaskSchema), taskController.createTask);

router.get('/:taskId', taskController.getTaskDetail);
router.put('/:taskId', validate(updateTaskSchema), taskController.updateTask);
router.patch(
  '/:taskId/status',
  validate(updateTaskStatusSchema),
  taskController.updateTaskStatus
);
router.delete('/:taskId', taskController.deleteTask);

router.post(
  '/:taskId/reminders',
  validate(createReminderSchema),
  taskController.createReminder
);

export default router;
