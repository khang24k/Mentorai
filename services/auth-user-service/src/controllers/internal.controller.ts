import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../config/database';
import { AppError } from '../middlewares/error.middleware';
import { isEmailConfigured, sendEmail } from '../utils/mailer';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!);

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(value));

export class InternalController {
  static async sendTaskReminder(req: Request, res: Response, next: NextFunction) {
    try {
      if (!isEmailConfigured()) {
        throw new AppError(503, 'ERR_EMAIL_NOT_CONFIGURED', 'Dịch vụ gửi email chưa được cấu hình.');
      }

      const userId = BigInt(req.body.userId);
      const user = await prisma.user.findFirst({
        where: { id: userId, deleted_at: null },
        select: { email: true, full_name: true },
      });
      if (!user) throw new AppError(404, 'ERR_USER_NOT_FOUND', 'Không tìm thấy người nhận email.');

      const { taskTitle, remindAt, dueDate, message } = req.body as {
        taskTitle: string;
        remindAt: string;
        dueDate: string | null;
        message: string | null;
      };
      const safeTitle = escapeHtml(taskTitle);
      const safeName = escapeHtml(user.full_name);
      const safeMessage = message ? escapeHtml(message) : '';
      const remindAtText = formatDate(remindAt);
      const dueDateText = dueDate ? formatDate(dueDate) : null;
      const subject = `Nhắc nhở nhiệm vụ: ${taskTitle.replace(/[\r\n]+/g, ' ')}`;
      const text = [
        `Xin chào ${user.full_name},`,
        `Đây là lời nhắc cho nhiệm vụ: ${taskTitle}`,
        `Thời gian nhắc: ${remindAtText}`,
        dueDateText ? `Hạn hoàn thành: ${dueDateText}` : null,
        message ? `Ghi chú: ${message}` : null,
      ].filter(Boolean).join('\n\n');
      const html = [
        `<p>Xin chào ${safeName},</p>`,
        `<p>Đây là lời nhắc cho nhiệm vụ <strong>${safeTitle}</strong>.</p>`,
        `<p>Thời gian nhắc: ${escapeHtml(remindAtText)}</p>`,
        dueDateText ? `<p>Hạn hoàn thành: ${escapeHtml(dueDateText)}</p>` : '',
        safeMessage ? `<p>Ghi chú: ${safeMessage}</p>` : '',
        '<p>— MentorAI</p>',
      ].join('');

      await sendEmail(user.email, subject, text, html);
      res.json({ success: true, data: { sent: true } });
    } catch (error) {
      next(error);
    }
  }

  static async verifyPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = BigInt(req.body.userId);
      const password = String(req.body.password || '');

      const user = await prisma.user.findFirst({
        where: { id: userId, deleted_at: null },
        select: { id: true, password_hash: true },
      });

      if (!user) {
        throw new AppError(404, 'ERR_USER_003', 'Không tìm thấy tài khoản người dùng.');
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      res.status(200).json({ success: true, data: { valid } });
    } catch (error) {
      next(error);
    }
  }
}
