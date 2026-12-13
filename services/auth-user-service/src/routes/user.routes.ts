import { Router } from 'express';
import Joi from 'joi';
import { AdminController } from '../controllers/admin.controller';
import { UserController } from '../controllers/user.controller';
import { authMiddleware, requireAdmin } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validation.middleware';

const router = Router();
const profileSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(255).required(),
});
const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required(),
  newPassword: Joi.string().min(8).max(128).required().invalid(Joi.ref('oldPassword')),
});
const updateRoleSchema = Joi.object({
  role: Joi.string().valid('USER', 'ADMIN').required(),
});

router.use(authMiddleware);
router.get('/me', UserController.getMe);
router.put('/me', validate(profileSchema), UserController.updateMe);
router.put('/me/password', validate(changePasswordSchema), UserController.changePassword);

router.get('/admin/overview', requireAdmin, AdminController.getOverview);
router.get('/admin/users', requireAdmin, AdminController.listUsers);
router.patch(
  '/admin/users/:id/role',
  requireAdmin,
  validate(updateRoleSchema),
  AdminController.updateUserRole
);
router.delete('/admin/users/:id', requireAdmin, AdminController.deleteUser);

export default router;
