import bcrypt from 'bcryptjs';
import { createHmac, randomBytes, randomInt } from 'crypto';
import prisma from '../config/database';
import { User } from '../generated/client';
import { env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';
import {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
  UserProfile,
} from '../types';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { logger } from '../utils/logger';
import { isEmailConfigured, sendEmail } from '../utils/mailer';

const BCRYPT_ROUNDS = 12;
const RESET_RESPONSE_FLOOR_MS = 400;
const RESET_GRANT_TTL_MS = 5 * 60_000;
const DEFAULT_REFRESH_TTL_MS = 7 * 86_400_000;
const DEFAULT_RESET_TTL_MS = 10 * 60_000;

const DURATION_MULTIPLIERS: Record<string, number> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

const parseDurationMs = (value: string, fallbackMs: number): number => {
  const match = value.trim().match(/^(\d+)\s*(s|m|h|d)$/i);
  if (!match) return fallbackMs;
  const amount = Number.parseInt(match[1], 10);
  const unitMs = DURATION_MULTIPLIERS[match[2].toLowerCase()];
  return amount > 0 && unitMs ? amount * unitMs : fallbackMs;
};

const getRefreshExpiryDate = (): Date =>
  new Date(Date.now() + parseDurationMs(env.JWT_REFRESH_EXPIRATION, DEFAULT_REFRESH_TTL_MS));

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const hashResetCode = (code: string): string =>
  createHmac('sha256', env.JWT_RESET_SECRET).update(code).digest('hex');

const keepResetResponseTimingConsistent = async (startedAt: number): Promise<void> => {
  const remainingMs = RESET_RESPONSE_FLOOR_MS - (Date.now() - startedAt);
  if (remainingMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, remainingMs));
  }
};

export const serializeUser = (user: User): UserProfile => ({
  id: user.id.toString(),
  username: user.username,
  email: user.email,
  fullName: user.full_name,
  role: user.role,
  createdAt: user.created_at,
  updatedAt: user.updated_at,
});

const generateUniqueUsername = async (email: string): Promise<string> => {
  const localPart = email.split('@')[0] || 'user';
  let base = localPart
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (base.length < 3) {
    base = `user_${base || 'member'}`;
  }
  base = base.slice(0, 40);

  let candidate = base;
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await prisma.user.findUnique({ where: { username: candidate } });
    if (!existing) {
      return candidate;
    }
    const suffix = randomInt(1000, 9999).toString();
    candidate = `${base.slice(0, 50 - suffix.length - 1)}_${suffix}`;
  }

  return `${base.slice(0, 41)}_${randomBytes(4).toString('hex')}`;
};

export class AuthService {
  static async register(input: RegisterInput) {
    const email = normalizeEmail(input.email);
    const fullName = input.fullName.trim();

    const existingEmail = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (existingEmail) {
      throw new AppError(400, 'ERR_USER_001', 'Email already registered');
    }

    let username: string;
    if (input.username && input.username.trim()) {
      username = input.username.trim();
      const existingUsername = await prisma.user.findUnique({ where: { username } });
      if (existingUsername) {
        throw new AppError(400, 'ERR_USER_002', 'Username already taken');
      }
    } else {
      username = await generateUniqueUsername(email);
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    const { user, accessToken, refreshToken } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email,
          username,
          full_name: fullName,
          password_hash: passwordHash,
        },
      });

      const access = generateAccessToken(createdUser.id, createdUser.email, createdUser.role);
      const refresh = generateRefreshToken(createdUser.id);

      await tx.refreshToken.create({
        data: {
          user_id: createdUser.id,
          token: refresh,
          expires_at: getRefreshExpiryDate(),
        },
      });

      return { user: createdUser, accessToken: access, refreshToken: refresh };
    });

    return {
      user: serializeUser(user),
      accessToken,
      refreshToken,
    };
  }

  static async login(input: LoginInput) {
    const email = normalizeEmail(input.email);

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, deleted_at: null },
    });

    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      throw new AppError(401, 'ERR_AUTH_001', 'Invalid email or password');
    }

    const accessToken = generateAccessToken(user.id, user.email, user.role);
    const refreshToken = generateRefreshToken(user.id);

    await prisma.$transaction([
      prisma.refreshToken.deleteMany({ where: { user_id: user.id } }),
      prisma.refreshToken.create({
        data: {
          user_id: user.id,
          token: refreshToken,
          expires_at: getRefreshExpiryDate(),
        },
      }),
    ]);

    return {
      user: serializeUser(user),
      accessToken,
      refreshToken,
    };
  }

  static async refreshToken(oldRefreshToken: string) {
    let decoded;
    try {
      decoded = verifyRefreshToken(oldRefreshToken);
    } catch {
      throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
    }

    if (!decoded?.userId || !/^\d+$/.test(String(decoded.userId))) {
      throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
    }

    const userId = BigInt(decoded.userId);
    const tokenRecord = await prisma.refreshToken.findFirst({
      where: { token: oldRefreshToken },
      include: { user: true },
    });

    if (!tokenRecord || tokenRecord.expires_at < new Date() || tokenRecord.user_id !== userId) {
      throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
    }

    if (tokenRecord.user.deleted_at !== null) {
      throw new AppError(401, 'ERR_AUTH_001', 'User account is no longer active');
    }

    const newAccessToken = generateAccessToken(userId, tokenRecord.user.email, tokenRecord.user.role);
    const newRefreshToken = generateRefreshToken(userId);

    await prisma.$transaction(async (tx) => {
      const deleted = await tx.refreshToken.deleteMany({
        where: { id: tokenRecord.id, token: oldRefreshToken },
      });
      if (deleted.count !== 1) {
        throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
      }
      await tx.refreshToken.create({
        data: {
          user_id: userId,
          token: newRefreshToken,
          expires_at: getRefreshExpiryDate(),
        },
      });
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  static async logout(userId: bigint) {
    await prisma.refreshToken.deleteMany({ where: { user_id: userId } });
    return true;
  }

  static async getProfile(userId: bigint): Promise<UserProfile> {
    const user = await prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
    });

    if (!user) {
      throw new AppError(404, 'ERR_USER_003', 'User not found');
    }

    return serializeUser(user);
  }

  static async updateProfile(userId: bigint, input: UpdateProfileInput): Promise<UserProfile> {
    const updated = await prisma.user.updateMany({
      where: { id: userId, deleted_at: null },
      data: {
        full_name: input.fullName.trim(),
      },
    });

    if (!updated.count) {
      throw new AppError(404, 'ERR_USER_003', 'User not found');
    }

    return this.getProfile(userId);
  }

  static async changePassword(userId: bigint, input: ChangePasswordInput) {
    const user = await prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
    });

    if (!user) {
      throw new AppError(404, 'ERR_USER_003', 'User not found');
    }

    if (!(await bcrypt.compare(input.oldPassword, user.password_hash))) {
      throw new AppError(400, 'ERR_AUTH_003', 'Mật khẩu hiện tại không chính xác');
    }

    const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { password_hash: passwordHash } }),
      prisma.refreshToken.deleteMany({ where: { user_id: userId } }),
    ]);

    return { message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.' };
  }

  static async requestPasswordReset(email: string) {
    const startedAt = Date.now();
    if (!isEmailConfigured()) {
      throw new AppError(
        503,
        'ERR_EMAIL_NOT_CONFIGURED',
        'Chức năng gửi mã OTP chưa được cấu hình email. Vui lòng liên hệ quản trị viên.'
      );
    }

    const normalizedEmail = normalizeEmail(email);
    const user = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' }, deleted_at: null },
    });

    const genericResponse = { message: 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi.' };
    if (user) {
      const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
      const codeHash = hashResetCode(code);
      const ttlMs = parseDurationMs(env.JWT_RESET_EXPIRATION, DEFAULT_RESET_TTL_MS);
      const expiresAt = new Date(Date.now() + ttlMs);
      const expiryMinutes = Math.max(1, Math.round(ttlMs / 60_000));

      await prisma.user.update({
        where: { id: user.id },
        data: { reset_token: codeHash, reset_expires: expiresAt },
      });

      try {
        await sendEmail(
          user.email,
          'Mã OTP đặt lại mật khẩu',
          `Mã xác minh đặt lại mật khẩu của bạn là: ${code}\nMã có hiệu lực trong ${expiryMinutes} phút và chỉ dùng một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
          `<p>Bạn vừa yêu cầu đặt lại mật khẩu trên hệ thống.</p><p>Mã OTP của bạn là:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</p><p>Mã có hiệu lực trong ${expiryMinutes} phút và chỉ dùng một lần.</p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`
        );
      } catch (error) {
        await prisma.user.updateMany({
          where: { id: user.id, reset_token: codeHash },
          data: { reset_token: null, reset_expires: null },
        });
        logger.error('Password reset OTP email delivery failed:', error);
        throw new AppError(503, 'ERR_EMAIL_DELIVERY', 'Hiện chưa gửi được email OTP. Vui lòng thử lại sau.');
      }
    }

    await keepResetResponseTimingConsistent(startedAt);
    return genericResponse;
  }

  static async verifyPasswordResetOtp(email: string, code: string) {
    const normalizedEmail = normalizeEmail(email);
    const otpHash = hashResetCode(code);
    const now = new Date();

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' },
        reset_token: otpHash,
        reset_expires: { gt: now },
        deleted_at: null,
      },
    });

    if (!user) {
      throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenHash = hashResetCode(resetToken);
    const grantExpiresAt = new Date(Date.now() + RESET_GRANT_TTL_MS);

    const verified = await prisma.user.updateMany({
      where: {
        id: user.id,
        reset_token: otpHash,
        reset_expires: { gt: now },
        deleted_at: null,
      },
      data: { reset_token: resetTokenHash, reset_expires: grantExpiresAt },
    });

    if (verified.count !== 1) {
      throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    return { resetToken, message: 'Xác minh OTP thành công.' };
  }

  static async resetPassword(resetToken: string, newPassword: string) {
    const grantHash = hashResetCode(resetToken);
    const now = new Date();

    const user = await prisma.user.findFirst({
      where: { reset_token: grantHash, reset_expires: { gt: now }, deleted_at: null },
    });

    if (!user) {
      throw new AppError(
        400,
        'ERR_RESET_TOKEN_INVALID',
        'Phiên đổi mật khẩu không hợp lệ hoặc đã hết hạn. Hãy xác minh OTP lại.'
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    const consumed = await prisma.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: user.id, reset_token: grantHash, reset_expires: { gt: now }, deleted_at: null },
        data: { password_hash: passwordHash, reset_token: null, reset_expires: null },
      });
      if (result.count !== 1) return false;
      await tx.refreshToken.deleteMany({ where: { user_id: user.id } });
      return true;
    });

    if (!consumed) {
      throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    try {
      await sendEmail(
        user.email,
        'Mật khẩu tài khoản đã được thay đổi',
        'Mật khẩu tài khoản của bạn vừa được thay đổi. Nếu bạn không thực hiện thao tác này, hãy yêu cầu đặt lại mật khẩu ngay hoặc liên hệ bộ phận hỗ trợ.',
        '<p>Mật khẩu tài khoản của bạn trên hệ thống vừa được thay đổi.</p><p>Nếu bạn không thực hiện thao tác này, hãy yêu cầu đặt lại mật khẩu ngay hoặc liên hệ bộ phận hỗ trợ.</p>'
      );
    } catch (error) {
      logger.error('Password change notification delivery failed:', error);
    }

    return { message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' };
  }
}
