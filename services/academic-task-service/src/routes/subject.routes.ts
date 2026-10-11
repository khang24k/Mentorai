import { Router } from 'express';
import subjectController from '../controllers/subject.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';
import Joi from 'joi';

const router = Router();
router.use(authenticate);

const createSubjectSchema = Joi.object({
  name: Joi.string().required().max(100),
  description: Joi.string().optional().allow(null, ''),
  credit_hours: Joi.number().integer().min(0).optional(),
  target_grade: Joi.string().max(10).optional(),
  color_code: Joi.string().max(20).optional()
});

const updateSubjectSchema = createSubjectSchema.fork(
  ['name'],
  (schema) => schema.optional()
);

import gradeController from '../controllers/grade.controller';

const updateGradesSchema = Joi.object({
  grades: Joi.array()
    .items(
      Joi.object({
        component_name: Joi.string().required().max(100),
        weight: Joi.number().min(0).max(100).required(),
        score: Joi.number().min(0).max(10).allow(null, '').optional(),
      })
    )
    .required(),
});

router.get('/gpa/summary', gradeController.getSemesterGpaSummary);
router.get('/', subjectController.getSubjects);
router.post('/', validate(createSubjectSchema), subjectController.createSubject);
router.get('/:id', subjectController.getSubject);
router.put('/:id', validate(updateSubjectSchema), subjectController.updateSubject);
router.delete('/:id', subjectController.deleteSubject);
router.get('/:id/grades', gradeController.getSubjectGrades);
router.post('/:id/grades', validate(updateGradesSchema), gradeController.updateSubjectGrades);

export default router;
