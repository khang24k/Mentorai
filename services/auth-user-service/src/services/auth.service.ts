import bcrypt from 'bcryptjs';
import { createHmac, randomBytes, randomInt } from 'crypto';
import nodemailer from 'nodemailer';
import prisma from '../config/database';
import { RegisterInput, LoginInput, UpdateProfileInput, ChangePasswordInput } from '../types';
import { AppError } from '../middlewares/error.middleware';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { env } from '../config/env';
import { logger } from '../utils/logger';

// Helper to calculate expiration date based on env string
const getRefreshExpiryDate = (): Date => {
  const days = parseInt(env.JWT_REFRESH_EXPIRATION.replace('d', '')) || 7;
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};

const serializeUser = (user: any) => {
  return {
    id: user.id.toString(),
    username: user.username,
    email: user.email,
    fullName: user.full_name,
    avatarUrl: user.avatar_url,
    university: user.university,
    major: user.major,
    targetGpa: user.target_gpa === null ? null : Number(user.target_gpa),
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
};

const hashResetCode = (code: string) => createHmac('sha256', env.JWT_RESET_SECRET).update(code).digest('hex');
const RESET_RESPONSE_FLOOR_MS = 400;
const smtpTransport = env.EMAIL_PROVIDER === 'smtp' ? nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
}) : null;

const sendEmail = async (to: string, subject: string, text: string, html: string) => {
  if (smtpTransport) {
    await smtpTransport.sendMail({ from: env.EMAIL_FROM, to, subject, text, html });
    return;
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error('Email provider is not configured.');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
};

const keepResetResponseTimingConsistent = async (startedAt: number) => {
  const remainingMs = RESET_RESPONSE_FLOOR_MS - (Date.now() - startedAt);
  if (remainingMs > 0) await new Promise(resolve => setTimeout(resolve, remainingMs));
};

export class AuthService {
  static async register(input: RegisterInput) {
    const { email, password, username, fullName } = input;

    // Check unique email
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      throw new AppError(400, 'ERR_USER_001', 'Email already registered');
    }

    // Check unique username
    const existingUsername = await prisma.user.findUnique({ where: { username } });
    if (existingUsername) {
      throw new AppError(400, 'ERR_USER_002', 'Username already taken');
    }

    if (!password) {
      throw new AppError(400, 'ERR_VALIDATION', 'Password is required');
    }

    // Hash password
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        username,
        full_name: fullName,
        password_hash: passwordHash,
      },
    });

    // Generate tokens
    const accessToken = generateAccessToken(user.id, user.email);
    const refreshToken = generateRefreshToken(user.id);

    // Save refresh token
    await prisma.refreshToken.create({
      data: {
        user_id: user.id,
        token: refreshToken,
        expires_at: getRefreshExpiryDate(),
      },
    });

    // Strip password from result
    return {
      user: serializeUser(user),
      accessToken,
      refreshToken,
    };
  }

  static async login(input: LoginInput) {
    const { email, password } = input;

    // Find user by email (not soft-deleted)
    const user = await prisma.user.findFirst({
      where: { email, deleted_at: null },
    });

    if (!user || !password) {
      throw new AppError(401, 'ERR_AUTH_001', 'Invalid email or password');
    }

    // Check password
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      throw new AppError(401, 'ERR_AUTH_001', 'Invalid email or password');
    }

    // Generate tokens
    const accessToken = generateAccessToken(user.id, user.email);
    const refreshToken = generateRefreshToken(user.id);

    // Atomic transaction: remove old tokens & store new one
    await prisma.$transaction([
      prisma.refreshToken.deleteMany({
        where: { user_id: user.id },
      }),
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
    } catch (error) {
      throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
    }

    const userId = BigInt(decoded.userId);

    const tokenRecord = await prisma.refreshToken.findFirst({
      where: { token: oldRefreshToken },
      include: { user: true },
    });

    if (!tokenRecord || tokenRecord.expires_at < new Date() || tokenRecord.user_id.toString() !== decoded.userId) {
      throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
    }

    if (tokenRecord.user.deleted_at !== null) {
      throw new AppError(401, 'ERR_AUTH_001', 'User account is no longer active');
    }

    // Generate new access and refresh tokens (Rotation)
    const newAccessToken = generateAccessToken(userId, tokenRecord.user.email);
    const newRefreshToken = generateRefreshToken(userId);

    // Invalidate used refresh token and persist new one atomically
    await prisma.$transaction(async (tx) => {
      const invalidated = await tx.refreshToken.deleteMany({
        where: { id: tokenRecord.id, token: oldRefreshToken },
      });

      if (invalidated.count !== 1) {
        throw new AppError(401, 'ERR_AUTH_002', 'Refresh token đã được sử dụng hoặc không còn hợp lệ.');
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
    await prisma.refreshToken.deleteMany({
      where: { user_id: userId },
    });
    return true;
  }

  static async getProfile(userId: bigint) {
    const user = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
    });

    if (!user) {
      throw new AppError(404, 'ERR_USER_003', 'User not found');
    }

    return serializeUser(user);
  }

  static async updateProfile(userId: bigint, input: UpdateProfileInput) {
    const user = await prisma.user.updateMany({
      where: { id: userId, deleted_at: null },
      data: {
        ...(input.fullName !== undefined ? { full_name: input.fullName.trim() } : {}),
        ...(input.university !== undefined ? { university: input.university.trim() || null } : {}),
        ...(input.major !== undefined ? { major: input.major.trim() || null } : {}),
        ...(input.targetGpa !== undefined ? { target_gpa: input.targetGpa } : {}),
      },
    });
    if (!user.count) throw new AppError(404, 'ERR_USER_003', 'User not found');
    return this.getProfile(userId);
  }

  static async updateAvatar(userId: bigint, avatarUrl: string) {
    const user = await prisma.user.updateMany({
      where: { id: userId, deleted_at: null },
      data: { avatar_url: avatarUrl.trim() || null },
    });
    if (!user.count) throw new AppError(404, 'ERR_USER_003', 'User not found');
    return this.getProfile(userId);
  }

  static async changePassword(userId: bigint, input: ChangePasswordInput) {
    const user = await prisma.user.findFirst({ where: { id: userId, deleted_at: null } });
    if (!user || !(await bcrypt.compare(input.oldPassword, user.password_hash))) {
      throw new AppError(400, 'ERR_AUTH_003', 'Mật khẩu hiện tại không chính xác');
    }
    const passwordHash = await bcrypt.hash(input.newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { password_hash: passwordHash } }),
      prisma.refreshToken.deleteMany({ where: { user_id: userId } }),
    ]);
    return { message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.' };
  }

  static async requestPasswordReset(email: string) {
    const startedAt = Date.now();
    const normalizedEmail = email.trim().toLowerCase();
    if ((env.EMAIL_PROVIDER === 'smtp' && (!env.SMTP_USER || !env.SMTP_PASSWORD)) || !env.EMAIL_FROM || (env.EMAIL_PROVIDER === 'resend' && !env.RESEND_API_KEY)) {
      throw new AppError(503, 'ERR_EMAIL_NOT_CONFIGURED', 'Chức năng gửi mã OTP chưa được cấu hình email. Vui lòng liên hệ quản trị viên.');
    }
    const user = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' }, deleted_at: null },
    });
    const genericResponse = { message: 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi.' };
    if (user) {
      const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
      const expiresAt = new Date(Date.now() + (Number.parseInt(env.JWT_RESET_EXPIRATION.replace('m', ''), 10) || 10) * 60 * 1000);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          reset_token: hashResetCode(code),
          reset_expires: expiresAt,
        },
      });
      const expiryMinutes = Math.max(1, Math.round((expiresAt.getTime() - Date.now()) / 60_000));
      try {
        await sendEmail(
          user.email,
          'Mã OTP đặt lại mật khẩu MentorAI',
          `Mã xác minh đặt lại mật khẩu MentorAI của bạn là: ${code}\nMã có hiệu lực trong ${expiryMinutes} phút và chỉ dùng một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
          `<p>Bạn vừa yêu cầu đặt lại mật khẩu MentorAI.</p><p>Mã OTP của bạn là:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px">${code}</p><p>Mã có hiệu lực trong ${expiryMinutes} phút và chỉ dùng một lần.</p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
        );
      } catch (error) {
        await prisma.user.updateMany({ where: { id: user.id, reset_token: hashResetCode(code) }, data: { reset_token: null, reset_expires: null } });
        logger.error('Password reset OTP email delivery failed:', error);
        throw new AppError(503, 'ERR_EMAIL_DELIVERY', 'Hiện chưa gửi được email OTP. Vui lòng thử lại sau.');
      }
    }

    await keepResetResponseTimingConsistent(startedAt);
    return genericResponse;
  }

  static async verifyPasswordResetOtp(email: string, code: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const otpHash = hashResetCode(code);
    const now = new Date();
    const user = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' }, reset_token: otpHash, reset_expires: { gt: now }, deleted_at: null },
    });
    if (!user) throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenHash = hashResetCode(resetToken);
    const grantExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const verified = await prisma.user.updateMany({
      where: { id: user.id, email: { equals: normalizedEmail, mode: 'insensitive' }, reset_token: otpHash, reset_expires: { gt: now }, deleted_at: null },
      data: { reset_token: resetTokenHash, reset_expires: grantExpiresAt },
    });
    if (verified.count !== 1) throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    return { resetToken, message: 'Xác minh OTP thành công.' };
  }

  static async resetPassword(resetToken: string, newPassword: string) {
    const grantHash = hashResetCode(resetToken);
    const now = new Date();
    const user = await prisma.user.findFirst({
      where: { reset_token: grantHash, reset_expires: { gt: now }, deleted_at: null },
    });
    if (!user) throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Phiên đổi mật khẩu không hợp lệ hoặc đã hết hạn. Hãy xác minh OTP lại.');

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const consumed = await prisma.$transaction(async transaction => {
      const result = await transaction.user.updateMany({
        where: { id: user.id, reset_token: grantHash, reset_expires: { gt: now }, deleted_at: null },
        data: { password_hash: passwordHash, reset_token: null, reset_expires: null },
      });
      if (result.count !== 1) return false;
      await transaction.refreshToken.deleteMany({ where: { user_id: user.id } });
      return true;
    });
    if (!consumed) throw new AppError(400, 'ERR_RESET_TOKEN_INVALID', 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');

    try {
      await sendEmail(
        user.email,
        'Mật khẩu MentorAI đã được thay đổi',
        'Mật khẩu tài khoản của bạn vừa được thay đổi. Nếu bạn không thực hiện thao tác này, hãy yêu cầu đặt lại mật khẩu ngay hoặc liên hệ bộ phận hỗ trợ.',
        '<p>Mật khẩu tài khoản MentorAI của bạn vừa được thay đổi.</p><p>Nếu bạn không thực hiện thao tác này, hãy yêu cầu đặt lại mật khẩu ngay hoặc liên hệ bộ phận hỗ trợ.</p>',
      );
    } catch (error) {
      logger.error('Password change notification delivery failed:', error);
    }
    return { message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.' };
  }
}
