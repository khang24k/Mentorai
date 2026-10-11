import { prisma } from '../config/database';
import { AppError } from '../types';

export const startSession = async (
  userId: bigint,
  data: { subject_id?: string | number; task_id?: string | number; notes?: string }
) => {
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
  const sessions = await prisma.studySession.findMany({
    where: { user_id: userId },
    orderBy: { start_time: 'desc' },
    take: 50,
    include: {
      subject: { select: { id: true, name: true, color_code: true } },
      task: { select: { id: true, title: true } },
    },
  });

  // Calculate statistics (Today minutes, Week minutes, Total sessions)
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  weekStart.setHours(0, 0, 0, 0);

  let todayMinutes = 0;
  let weekMinutes = 0;
  let totalMinutes = 0;

  sessions.forEach((s) => {
    totalMinutes += s.duration_minutes;
    if (new Date(s.start_time) >= todayStart) {
      todayMinutes += s.duration_minutes;
    }
    if (new Date(s.start_time) >= weekStart) {
      weekMinutes += s.duration_minutes;
    }
  });

  return {
    sessions,
    stats: {
      todayMinutes,
      weekMinutes,
      totalMinutes,
      totalSessions: sessions.length,
    },
  };
};

export default {
  startSession,
  endSession,
  getSessionHistory,
};
