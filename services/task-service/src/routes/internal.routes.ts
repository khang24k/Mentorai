import { Router } from 'express';
import {
  bulkCreateTasksSchema,
  internalTaskController,
} from '../controllers/internal.controller';
import { validate } from '../middlewares/validation.middleware';

const router = Router();

router.get('/users/:userId/workload', internalTaskController.getUserWorkload);
router.post('/bulk-create', validate(bulkCreateTasksSchema), internalTaskController.bulkCreateTasks);

export default router;
