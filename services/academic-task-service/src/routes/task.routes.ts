import { Router } from 'express';
import taskController from '../controllers/task.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { validate, validateQuery } from '../middlewares/validation.middleware';
import Joi from 'joi';

const router = Router();
router.use(authenticate);

const getTasksQuerySchema = Joi.object({
  status: Joi.string().valid('todo', 'in_progress', 'completed').optional(),
  subjectId: Joi.string().optional(),
  priority: Joi.string().valid('low', 'medium', 'high').optional(),
  search: Joi.string().optional()
});

const createTaskSchema = Joi.object({
  subject_id: Joi.string().optional(),
  title: Joi.string().required().max(200),
  description: Joi.string().optional().allow(null, ''),
  due_date: Joi.date().iso().required(),
  priority: Joi.string().valid('low', 'medium', 'high').optional(),
  status: Joi.string().valid('todo', 'in_progress', 'completed').optional()
});

const updateTaskSchema = createTaskSchema.fork(
  ['title', 'due_date'],
  (schema) => schema.optional()
);

const updateStatusSchema = Joi.object({
  status: Joi.string().valid('todo', 'in_progress', 'completed').required()
});

const bulkStatusSchema = Joi.object({
  ids: Joi.array().items(Joi.string(), Joi.number()).required().min(1),
  status: Joi.string().valid('todo', 'in_progress', 'completed').required()
});

const bulkDeleteSchema = Joi.object({
  ids: Joi.array().items(Joi.string(), Joi.number()).required().min(1)
});

router.get('/', validateQuery(getTasksQuerySchema), taskController.getTasks);
router.post('/', validate(createTaskSchema), taskController.createTask);
router.patch('/bulk/status', validate(bulkStatusSchema), taskController.bulkUpdateStatus);
router.delete('/bulk', validate(bulkDeleteSchema), taskController.bulkDeleteTasks);
router.get('/:id', taskController.getTask);
router.put('/:id', validate(updateTaskSchema), taskController.updateTask);
router.patch('/:id/status', validate(updateStatusSchema), taskController.updateTaskStatus);
router.delete('/:id', taskController.deleteTask);

export default router;
