import { Router } from 'express';
import Joi from 'joi';
import { UserController } from '../controllers/user.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';

const router = Router();
const profileSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(255),
  university: Joi.string().trim().allow('').max(255),
  major: Joi.string().trim().allow('').max(255),
  targetGpa: Joi.number().min(0).max(4),
}).min(1);
const avatarSchema = Joi.object({
  avatarUrl: Joi.string().trim().allow('').max(1000).custom((value, helpers) => {
    if (!value) return value;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return helpers.error('string.uri');
      return value;
    } catch { return helpers.error('string.uri'); }
  }),
});
const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required(),
  newPassword: Joi.string().min(8).max(128).required().invalid(Joi.ref('oldPassword')),
});

router.use(authMiddleware);
router.get('/me', UserController.getMe);
router.put('/me', validate(profileSchema), UserController.updateMe);
router.patch('/me/avatar', validate(avatarSchema), UserController.updateAvatar);
router.put('/me/password', validate(changePasswordSchema), UserController.changePassword);

export default router;
