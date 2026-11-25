import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import { AuthRequest } from '../types';

export class AuthController {
  static async registerHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.register(req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async loginHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.login(req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async refreshTokenHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.refreshToken(req.body.refreshToken);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async logoutHandler(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      await AuthService.logout(req.user!.userId);
      res.status(200).json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
      next(error);
    }
  }

  static async getProfileHandler(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.getProfile(req.user!.userId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async forgotPasswordHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.requestPasswordReset(req.body.email);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async verifyResetOtpHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.verifyPasswordResetOtp(req.body.email, req.body.code);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async resetPasswordHandler(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await AuthService.resetPassword(req.body.resetToken, req.body.newPassword);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}
