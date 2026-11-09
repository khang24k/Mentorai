import { Router } from 'express';
import Joi from 'joi';
import rateLimit from 'express-rate-limit';
import { AuthController } from '../controllers/auth.controller';
import { validate } from '../middlewares/validation.middleware';
import { authMiddleware } from '../middlewares/auth.middleware';
import { env } from '../config/env';

const router = Router();

const createIpLimiter = (max: number) => rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'ERR_TOO_MANY_REQUESTS', message: 'Too many requests. Please try again later.' },
  },
});

const createAccountLimiter = (max: number) => rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => `${req.ip}:${String(req.body?.email || 'missing-email').trim().toLowerCase()}`,
  message: {
    success: false,
    error: { code: 'ERR_TOO_MANY_REQUESTS', message: 'Too many requests. Please try again later.' },
  },
});

// Gateway also limits requests by client IP. These service-level IP limits are
// deliberately higher because all proxied requests may share the gateway IP.
const registerIpLimiter = createIpLimiter(100);
const loginIpLimiter = createIpLimiter(100);
const forgotIpLimiter = createIpLimiter(100);
const resetIpLimiter = createIpLimiter(100);
const loginAccountLimiter = createAccountLimiter(env.RATE_LIMIT_MAX_REQUESTS);
const forgotAccountLimiter = createAccountLimiter(5);
const resetAccountLimiter = createAccountLimiter(10);

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  fullName: Joi.string().min(2).required(),
  username: Joi.string().pattern(/^[a-zA-Z0-9_]+$/).min(3).max(50).required(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const forgotPasswordSchema = Joi.object({ email: Joi.string().email().required() });
const verifyResetOtpSchema = Joi.object({
  email: Joi.string().email().required(),
  code: Joi.string().pattern(/^\d{6}$/).required(),
});
const resetPasswordSchema = Joi.object({
  resetToken: Joi.string().hex().length(64).required(),
  newPassword: Joi.string().min(8).max(128).required(),
});

router.post('/register', registerIpLimiter, validate(registerSchema), AuthController.registerHandler);
router.post('/login', loginIpLimiter, validate(loginSchema), loginAccountLimiter, AuthController.loginHandler);
router.post('/refresh-token', AuthController.refreshTokenHandler);
router.post('/forgot-password', forgotIpLimiter, validate(forgotPasswordSchema), forgotAccountLimiter, AuthController.forgotPasswordHandler);
router.post('/verify-reset-otp', resetIpLimiter, validate(verifyResetOtpSchema), resetAccountLimiter, AuthController.verifyResetOtpHandler);
router.post('/reset-password', resetIpLimiter, validate(resetPasswordSchema), AuthController.resetPasswordHandler);
router.post('/logout', authMiddleware, AuthController.logoutHandler);
router.get('/profile', authMiddleware, AuthController.getProfileHandler);

export default router;
