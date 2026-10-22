import { prisma } from '../config/database';
import { AppError } from '../types';

export const getNotifications = async (userId: bigint) => {
  // Fetch notifications and unread count in parallel without mutating state or triggering N+1 scans
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: 30,
    }),
    prisma.notification.count({
      where: { user_id: userId, is_read: false },
    }),
  ]);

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
 * Scan pending tasks to generate urgent notifications in batch without N+1 queries.
 * Intended to be invoked via background worker or explicit sync trigger.
 */
export const syncDeadlineNotifications = async (userId: bigint) => {
  const now = new Date();
  const next24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const twelveHoursAgo = new Date(now.getTime() - 12 * 60 * 60 * 1000);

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

  if (urgentTasks.length === 0) return;

  // Batch query existing notifications in the last 12 hours to avoid N+1 queries
  const existingNotifications = await prisma.notification.findMany({
    where: {
      user_id: userId,
      created_at: { gte: twelveHoursAgo },
    },
    select: { title: true },
  });
  const existingTitles = new Set(existingNotifications.map((n) => n.title));

  const notificationsToCreate: Array<{
    user_id: bigint;
    title: string;
    content: string;
    type: string;
    is_read: boolean;
  }> = [];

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

    if (!existingTitles.has(title)) {
      notificationsToCreate.push({
        user_id: userId,
        title,
        content,
        type,
        is_read: false,
      });
      existingTitles.add(title);
    }
  }

  if (notificationsToCreate.length > 0) {
    await prisma.notification.createMany({
      data: notificationsToCreate,
    });
  }
};

export default {
  getNotifications,
  markAsRead,
  markAllAsRead,
  syncDeadlineNotifications,
};
