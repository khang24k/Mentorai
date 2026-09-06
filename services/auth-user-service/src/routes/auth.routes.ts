import { Router } from 'express';
import Joi from 'joi';
import { AuthController } from '../controllers/auth.controller';
import { validate } from '../middlewares/validation.middleware';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  fullName: Joi.string().min(2).required(),
  username: Joi.string().alphanum().min(3).max(50).required(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

router.post('/register', validate(registerSchema), AuthController.registerHandler);
router.post('/login', validate(loginSchema), AuthController.loginHandler);
router.post('/refresh-token', AuthController.refreshTokenHandler);
router.post('/logout', authMiddleware, AuthController.logoutHandler);
router.get('/profile', authMiddleware, AuthController.getProfileHandler);

export default router;
