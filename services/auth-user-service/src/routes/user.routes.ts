import { Router } from 'express';
import Joi from 'joi';
import { UserController } from '../controllers/user.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';

const router = Router();
const profileSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(255).required(),
});
const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required(),
  newPassword: Joi.string().min(8).max(128).required().invalid(Joi.ref('oldPassword')),
});

router.use(authMiddleware);
router.get('/me', UserController.getMe);
router.put('/me', validate(profileSchema), UserController.updateMe);
router.put('/me/password', validate(changePasswordSchema), UserController.changePassword);

export default router;
