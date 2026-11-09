import { NextFunction, Response } from 'express';
import { AuthRequest } from '../types';
import { AuthService } from '../services/auth.service';

export class UserController {
  static async getMe(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const profile = await AuthService.getProfile(req.user!.userId);
      res.json({ success: true, data: profile });
    } catch (error) { next(error); }
  }

  static async updateMe(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const profile = await AuthService.updateProfile(req.user!.userId, req.body);
      res.json({ success: true, data: profile });
    } catch (error) { next(error); }
  }

  static async updateAvatar(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const profile = await AuthService.updateAvatar(req.user!.userId, req.body.avatarUrl);
      res.json({ success: true, data: profile });
    } catch (error) { next(error); }
  }

  static async changePassword(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const result = await AuthService.changePassword(req.user!.userId, req.body);
      res.json({ success: true, data: result });
    } catch (error) { next(error); }
  }
}
