import { prisma } from '../config/database';
import { AppError } from '../types';

export const startSession = async (
  userId: bigint,
  data: { subject_id?: string | number; task_id?: string | number; notes?: string }
) => {
  if (data.subject_id) {
    const subject = await prisma.subject.findFirst({
      where: { id: BigInt(data.subject_id), user_id: userId, deleted_at: null },
    });
    if (!subject) {
      throw new AppError(404, 'NOT_FOUND', 'Môn học không tồn tại hoặc không thuộc quyền sở hữu');
    }
  }

  if (data.task_id) {
    const task = await prisma.task.findFirst({
      where: { id: BigInt(data.task_id), user_id: userId, deleted_at: null },
    });
    if (!task) {
      throw new AppError(404, 'NOT_FOUND', 'Nhiệm vụ không tồn tại hoặc không thuộc quyền sở hữu');
    }
  }

  const session = await prisma.studySession.create({
    data: {
      user_id: userId,
      subject_id: data.subject_id ? BigInt(data.subject_id) : null,
      task_id: data.task_id ? BigInt(data.task_id) : null,
      start_time: new Date(),
      duration_minutes: 0,
      notes: data.notes || '',
    },
    include: {
      subject: { select: { id: true, name: true, color_code: true } },
      task: { select: { id: true, title: true, priority: true } },
    },
  });

  return session;
};

export const endSession = async (
  userId: bigint,
  sessionId: bigint,
  data: { duration_minutes: number; notes?: string }
) => {
  const session = await prisma.studySession.findFirst({
    where: { id: sessionId, user_id: userId },
  });
  if (!session) throw new AppError(404, 'NOT_FOUND', 'Phiên học không tồn tại');

  const updated = await prisma.studySession.update({
    where: { id: sessionId },
    data: {
      end_time: new Date(),
      duration_minutes: Math.max(1, data.duration_minutes),
      notes: data.notes || session.notes,
    },
    include: {
      subject: { select: { id: true, name: true, color_code: true } },
      task: { select: { id: true, title: true } },
    },
  });

  return updated;
};

export const getSessionHistory = async (userId: bigint) => {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  weekStart.setHours(0, 0, 0, 0);

  const [sessions, totalStats, todayStats, weekStats] = await Promise.all([
    prisma.studySession.findMany({
      where: { user_id: userId },
      orderBy: { start_time: 'desc' },
      take: 50,
      include: {
        subject: { select: { id: true, name: true, color_code: true } },
        task: { select: { id: true, title: true } },
      },
    }),
    prisma.studySession.aggregate({
      where: { user_id: userId },
      _sum: { duration_minutes: true },
      _count: { id: true },
    }),
    prisma.studySession.aggregate({
      where: { user_id: userId, start_time: { gte: todayStart } },
      _sum: { duration_minutes: true },
    }),
    prisma.studySession.aggregate({
      where: { user_id: userId, start_time: { gte: weekStart } },
      _sum: { duration_minutes: true },
    }),
  ]);

  return {
    sessions,
    stats: {
      todayMinutes: todayStats._sum.duration_minutes || 0,
      weekMinutes: weekStats._sum.duration_minutes || 0,
      totalMinutes: totalStats._sum.duration_minutes || 0,
      totalSessions: totalStats._count.id || 0,
    },
  };
};

export default {
  startSession,
  endSession,
  getSessionHistory,
};
