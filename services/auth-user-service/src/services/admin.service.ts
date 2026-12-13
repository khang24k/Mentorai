import prisma from '../config/database';
import { Prisma } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import {
  AdminDeletedUserResult,
  AdminOverviewStats,
  AdminUserListQuery,
  AdminUserListResult,
  UserProfile,
  UserRole,
} from '../types';
import { serializeUser } from './auth.service';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_LIMIT = 50;

export class AdminService {
  /** Aggregate user and active session metrics for the admin overview dashboard. */
  static async getOverview(): Promise<AdminOverviewStats> {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - SEVEN_DAYS_MS);

    const [totalUsers, totalAdmins, newUsersLast7Days, activeRefreshSessions] = await Promise.all([
      prisma.user.count({ where: { deleted_at: null } }),
      prisma.user.count({ where: { deleted_at: null, role: 'ADMIN' } }),
      prisma.user.count({ where: { deleted_at: null, created_at: { gte: sevenDaysAgo } } }),
      prisma.refreshToken.count({
        where: {
          expires_at: { gt: now },
          user: { deleted_at: null },
        },
      }),
    ]);

    return {
      totalUsers,
      totalAdmins,
      totalRegularUsers: Math.max(0, totalUsers - totalAdmins),
      newUsersLast7Days,
      activeRefreshSessions,
    };
  }

  /** List active users with search, role filtering, and pagination. */
  static async listUsers(query: AdminUserListQuery): Promise<AdminUserListResult> {
    const page = Math.max(1, Math.floor(Number(query.page) || 1));
    const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(query.limit) || 10)));
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      deleted_at: null,
    };

    if (query.role === 'USER' || query.role === 'ADMIN') {
      where.role = query.role;
    }

    if (search) {
      where.OR = [
        { full_name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { username: { contains: search, mode: 'insensitive' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      items: users.map(serializeUser),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /** Update a user's role while preventing self-demotion and removal of the last admin. */
  static async updateUserRole(
    actorUserId: bigint,
    targetUserId: bigint,
    nextRole: UserRole
  ): Promise<UserProfile> {
    if (actorUserId === targetUserId && nextRole !== 'ADMIN') {
      throw new AppError(
        400,
        'ERR_ADMIN_SELF_DEMOTE',
        'Không thể tự hạ quyền quản trị của chính mình.'
      );
    }

    return prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: { id: targetUserId, deleted_at: null },
      });

      if (!targetUser) {
        throw new AppError(404, 'ERR_USER_003', 'User not found');
      }

      if (targetUser.role === 'ADMIN' && nextRole === 'USER') {
        const adminCount = await tx.user.count({
          where: { role: 'ADMIN', deleted_at: null },
        });
        if (adminCount <= 1) {
          throw new AppError(
            400,
            'ERR_ADMIN_LAST_ADMIN',
            'Hệ thống phải có ít nhất một quản trị viên.'
          );
        }
      }

      if (targetUser.role === nextRole) {
        return serializeUser(targetUser);
      }

      const updatedUser = await tx.user.update({
        where: { id: targetUser.id },
        data: { role: nextRole },
      });

      return serializeUser(updatedUser);
    });
  }

  /** Soft-delete a user account and revoke all active sessions, guarding self-delete and last admin. */
  static async deleteUser(
    actorUserId: bigint,
    targetUserId: bigint
  ): Promise<AdminDeletedUserResult> {
    if (actorUserId === targetUserId) {
      throw new AppError(
        400,
        'ERR_ADMIN_SELF_DELETE',
        'Không thể tự xóa tài khoản của chính mình.'
      );
    }

    return prisma.$transaction(async (tx) => {
      const targetUser = await tx.user.findFirst({
        where: { id: targetUserId, deleted_at: null },
      });

      if (!targetUser) {
        throw new AppError(404, 'ERR_USER_003', 'User not found');
      }

      if (targetUser.role === 'ADMIN') {
        const adminCount = await tx.user.count({
          where: { role: 'ADMIN', deleted_at: null },
        });
        if (adminCount <= 1) {
          throw new AppError(
            400,
            'ERR_ADMIN_LAST_ADMIN',
            'Hệ thống phải có ít nhất một quản trị viên.'
          );
        }
      }

      await tx.refreshToken.deleteMany({
        where: { user_id: targetUser.id },
      });

      const deletedAt = new Date();
      await tx.user.update({
        where: { id: targetUser.id },
        data: {
          deleted_at: deletedAt,
          reset_token: null,
          reset_expires: null,
        },
      });

      return {
        id: targetUser.id.toString(),
        deletedAt,
      };
    });
  }
}
