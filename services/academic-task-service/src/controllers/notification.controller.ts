import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import notificationService from '../services/notification.service';

export const getNotifications = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await notificationService.getNotifications(req.user!.userId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const markAsRead = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const id = BigInt(req.params.id);
    await notificationService.markAsRead(req.user!.userId, id);
    res.json({ success: true, message: 'Đã đánh dấu thông báo là đã đọc' });
  } catch (error) {
    next(error);
  }
};

export const markAllAsRead = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await notificationService.markAllAsRead(req.user!.userId);
    res.json({ success: true, message: 'Đã đánh dấu tất cả thông báo là đã đọc' });
  } catch (error) {
    next(error);
  }
};

export const syncNotifications = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await notificationService.syncDeadlineNotifications(req.user!.userId);
    res.json({ success: true, message: 'Đã đồng bộ thông báo hạn chót thành công' });
  } catch (error) {
    next(error);
  }
};

export default {
  getNotifications,
  markAsRead,
  markAllAsRead,
  syncNotifications,
};
