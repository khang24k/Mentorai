import { Router } from 'express';
import sessionController from '../controllers/session.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import Joi from 'joi';

const router = Router();
router.use(authenticate);

const startSessionSchema = Joi.object({
  subject_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional().allow(null),
  task_id: Joi.alternatives().try(Joi.string(), Joi.number()).optional().allow(null),
  notes: Joi.string().optional().allow(null, ''),
});

const endSessionSchema = Joi.object({
  duration_minutes: Joi.number().integer().min(1).required(),
  notes: Joi.string().optional().allow(null, ''),
});

router.post('/start', validate(startSessionSchema), sessionController.startSession);
router.patch('/:id/end', validate(endSessionSchema), sessionController.endSession);
router.get('/history', sessionController.getSessionHistory);

export default router;
