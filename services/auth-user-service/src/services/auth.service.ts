import bcrypt from 'bcryptjs';
import prisma from '../config/database';
import { RegisterInput, LoginInput } from '../types';
import { AppError } from '../middlewares/error.middleware';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { env } from '../config/env';

// Helper to calculate expiration date based on env string
const getRefreshExpiryDate = (): Date => {
  const days = parseInt(env.JWT_REFRESH_EXPIRATION.replace('d', '')) || 7;
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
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
    const { password_hash, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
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

    // Optional: delete old refresh tokens (or keep them for multi-device support, but requirements said "delete old ones")
    await prisma.refreshToken.deleteMany({
      where: { user_id: user.id },
    });

    // Save new refresh token
    await prisma.refreshToken.create({
      data: {
        user_id: user.id,
        token: refreshToken,
        expires_at: getRefreshExpiryDate(),
      },
    });

    const { password_hash, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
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

    if (!tokenRecord || tokenRecord.expires_at < new Date()) {
      throw new AppError(401, 'ERR_AUTH_002', 'Token expired or invalid');
    }

    if (tokenRecord.user.deleted_at !== null) {
      throw new AppError(401, 'ERR_AUTH_001', 'User account is no longer active');
    }

    // Generate new access and refresh tokens (Rotation)
    const newAccessToken = generateAccessToken(userId, tokenRecord.user.email);
    const newRefreshToken = generateRefreshToken(userId);

    // Invalidate used refresh token and persist new one
    await prisma.refreshToken.delete({
      where: { id: tokenRecord.id },
    });

    await prisma.refreshToken.create({
      data: {
        user_id: userId,
        token: newRefreshToken,
        expires_at: getRefreshExpiryDate(),
      },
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

    const { password_hash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }
}
