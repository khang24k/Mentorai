import { Router } from 'express';
import planController from '../controllers/plan.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import Joi from 'joi';

const router = Router();
router.use(authenticate);

const createPlanSchema = Joi.object({
  title: Joi.string().required().max(200),
  description: Joi.string().optional().allow(null, ''),
  start_date: Joi.date().iso().required(),
  end_date: Joi.date().iso().required(),
  status: Joi.string().valid('active', 'completed', 'cancelled').optional(),
  subject_ids: Joi.array().items(Joi.string(), Joi.number()).optional(),
});

const updatePlanSchema = Joi.object({
  title: Joi.string().optional().max(200),
  description: Joi.string().optional().allow(null, ''),
  start_date: Joi.date().iso().optional(),
  end_date: Joi.date().iso().optional(),
  status: Joi.string().valid('active', 'completed', 'cancelled').optional(),
  subject_ids: Joi.array().items(Joi.string(), Joi.number()).optional(),
});

router.get('/', planController.getPlans);
router.post('/', validate(createPlanSchema), planController.createPlan);
router.get('/:id', planController.getPlan);
router.put('/:id', validate(updatePlanSchema), planController.updatePlan);
router.delete('/:id', planController.deletePlan);

export default router;
