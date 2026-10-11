import { prisma } from '../config/database';
import { AppError } from '../types';

export const getNotifications = async (userId: bigint) => {
  // 1. First trigger dynamic deadline scanner: check if there are tasks due in <= 24h or overdue
  await syncDeadlineNotifications(userId);

  // 2. Fetch notifications
  const notifications = await prisma.notification.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: 30,
  });

  const unreadCount = await prisma.notification.count({
    where: { user_id: userId, is_read: false },
  });

  return {
    notifications,
    unreadCount,
  };
};

export const markAsRead = async (userId: bigint, notificationId: bigint) => {
  const notif = await prisma.notification.findFirst({
    where: { id: notificationId, user_id: userId },
  });
  if (!notif) throw new AppError(404, 'NOT_FOUND', 'Thông báo không tồn tại');

  return prisma.notification.update({
    where: { id: notificationId },
    data: { is_read: true },
  });
};

export const markAllAsRead = async (userId: bigint) => {
  return prisma.notification.updateMany({
    where: { user_id: userId, is_read: false },
    data: { is_read: true },
  });
};

/**
 * Scan pending tasks to automatically generate urgent notifications
 */
export const syncDeadlineNotifications = async (userId: bigint) => {
  const now = new Date();
  const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  // Get active tasks due soon or overdue
  const urgentTasks = await prisma.task.findMany({
    where: {
      user_id: userId,
      status: { not: 'completed' },
      deleted_at: null,
      due_date: { lte: next24h },
    },
    include: {
      subject: { select: { name: true } },
    },
    take: 10,
  });

  for (const t of urgentTasks) {
    const isOverdue = new Date(t.due_date) < now;
    const type = isOverdue ? 'overdue' : 'deadline_24h';
    const title = isOverdue
      ? `⚠️ Quá hạn: ${t.title}`
      : `⏰ Sắp đến hạn (trong 24h): ${t.title}`;
    const subjectName = t.subject ? ` môn ${t.subject.name}` : '';
    const content = isOverdue
      ? `Nhiệm vụ "${t.title}"${subjectName} đã quá hạn hoàn thành.`
      : `Nhiệm vụ "${t.title}"${subjectName} sẽ đến hạn vào lúc ${new Date(t.due_date).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}.`;

    // Avoid duplicate unread notification for the same task in the last 12 hours
    const twelveHoursAgo = new Date(now.getTime() - 12 * 60 * 60 * 1000);
    const existing = await prisma.notification.findFirst({
      where: {
        user_id: userId,
        title,
        created_at: { gte: twelveHoursAgo },
      },
    });

    if (!existing) {
      await prisma.notification.create({
        data: {
          user_id: userId,
          title,
          content,
          type,
          is_read: false,
        },
      });
    }
  }
};

export default {
  getNotifications,
  markAsRead,
  markAllAsRead,
  syncDeadlineNotifications,
};
