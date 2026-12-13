import { NextFunction, Response } from 'express';
import { AppError } from '../middlewares/error.middleware';
import { AdminService } from '../services/admin.service';
import { AuthRequest, UserRole } from '../types';

const parsePositiveId = (rawId: string | undefined): bigint => {
  const trimmed = rawId?.trim() || '';
  if (!/^\d+$/.test(trimmed)) {
    throw new AppError(400, 'ERR_VALIDATION', 'ID người dùng không hợp lệ.');
  }
  const parsed = BigInt(trimmed);
  if (parsed <= 0n) {
    throw new AppError(400, 'ERR_VALIDATION', 'ID người dùng không hợp lệ.');
  }
  return parsed;
};

const parseRoleFilter = (rawRole: unknown): UserRole | 'ALL' | undefined => {
  if (rawRole === undefined || rawRole === '') return undefined;
  const value = String(rawRole).trim().toUpperCase();
  if (value === 'ALL' || value === 'USER' || value === 'ADMIN') {
    return value;
  }
  throw new AppError(400, 'ERR_VALIDATION', 'Bộ lọc vai trò không hợp lệ.');
};

export class AdminController {
  static async getOverview(_req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await AdminService.getOverview();
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async listUsers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const role = parseRoleFilter(req.query.role);
      const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;

      const data = await AdminService.listUsers({ search, role, page, limit });
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  static async updateUserRole(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const targetUserId = parsePositiveId(req.params.id);
      const nextRole = req.body.role as UserRole;
      const data = await AdminService.updateUserRole(req.user!.userId, targetUserId, nextRole);
      res.json({
        success: true,
        data,
        message: 'Cập nhật vai trò người dùng thành công.',
      });
    } catch (error) {
      next(error);
    }
  }

  static async deleteUser(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const targetUserId = parsePositiveId(req.params.id);
      const data = await AdminService.deleteUser(req.user!.userId, targetUserId);
      res.json({
        success: true,
        data,
        message: 'Xóa tài khoản người dùng thành công.',
      });
    } catch (error) {
      next(error);
    }
  }
}
