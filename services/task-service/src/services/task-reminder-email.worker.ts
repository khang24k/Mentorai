import prisma from '../config/database';
import { env } from '../config/env';
import { TaskStatus } from '../generated/client';
import { logger } from '../utils/logger';

const POLL_INTERVAL_MS = 60_000;
const CLAIM_RECOVERY_MS = 10 * 60_000;
const BATCH_SIZE = 25;
const REQUEST_TIMEOUT_MS = 10_000;

type DueReminder = {
  id: bigint;
  user_id: bigint;
  remind_at: Date;
  message: string | null;
  is_sent: boolean;
  task: { title: string; due_date: Date | null; status: TaskStatus };
};

async function deliverReminder(reminder: DueReminder, now: Date, recoverBefore: Date) {
  const staleClaim = {
    is_sent: true,
    sent_at: null,
    updated_at: { lte: recoverBefore },
  };
  const claimTime = new Date();
  const claim = await prisma.taskReminder.updateMany({
    where: {
      id: reminder.id,
      is_enabled: true,
      remind_at: { lte: now },
      task: { is: { status: { not: TaskStatus.DONE } } },
      OR: reminder.is_sent ? [staleClaim] : [{ is_sent: false }],
    },
    data: { is_sent: true, sent_at: null, updated_at: claimTime },
  });
  if (claim.count === 0) return;

  try {
    const current = await prisma.taskReminder.findUnique({
      where: { id: reminder.id },
      include: { task: { select: { title: true, due_date: true, status: true } } },
    });
    if (
      !current ||
      !current.is_enabled ||
      current.sent_at ||
      current.updated_at.getTime() !== claimTime.getTime() ||
      current.remind_at > new Date() ||
      current.task.status === TaskStatus.DONE
    ) {
      return;
    }

    if (!env.INTERNAL_SERVICE_TOKEN) {
      throw new Error('INTERNAL_SERVICE_TOKEN is not configured in task-service.');
    }

    const response = await fetch(`${env.AUTH_USER_SERVICE_URL}/internal/task-reminders/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Service-Token': env.INTERNAL_SERVICE_TOKEN,
      },
      body: JSON.stringify({
        userId: reminder.user_id.toString(),
        taskTitle: current.task.title,
        remindAt: current.remind_at.toISOString(),
        dueDate: current.task.due_date?.toISOString() || null,
        message: current.message,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`Auth service returned HTTP ${response.status}.`);
    }

    await prisma.taskReminder.updateMany({
      where: { id: reminder.id, updated_at: claimTime, sent_at: null },
      data: { is_sent: true, sent_at: new Date() },
    });
    logger.info(`Email reminder delivered (reminderId=${reminder.id.toString()}).`);
  } catch (error) {
    await prisma.taskReminder.updateMany({
      where: { id: reminder.id, updated_at: claimTime, sent_at: null },
      data: { is_sent: false },
    });
    logger.warn(
      `Email reminder delivery failed (reminderId=${reminder.id.toString()}): ${
        error instanceof Error ? error.message : 'Unknown delivery error.'
      }`
    );
  }
}

async function pollDueReminders() {
  const now = new Date();
  const recoverBefore = new Date(now.getTime() - CLAIM_RECOVERY_MS);
  const due = await prisma.taskReminder.findMany({
    where: {
      channel: 'EMAIL',
      is_enabled: true,
      remind_at: { lte: now },
      OR: [
        { is_sent: false },
        { is_sent: true, sent_at: null, updated_at: { lte: recoverBefore } },
      ],
      task: { is: { status: { not: TaskStatus.DONE } } },
    },
    include: { task: { select: { title: true, due_date: true, status: true } } },
    orderBy: { remind_at: 'asc' },
    take: BATCH_SIZE,
  });

  await Promise.all(due.map((reminder) => deliverReminder(reminder, now, recoverBefore)));
}

export function startTaskReminderEmailWorker() {
  let polling = false;
  const poll = async () => {
    if (polling) return;
    polling = true;
    try {
      await pollDueReminders();
    } catch (error) {
      logger.error('Task reminder email worker poll failed:', error);
    } finally {
      polling = false;
    }
  };

  void poll();
  const timer = setInterval(() => void poll(), POLL_INTERVAL_MS);
  timer.unref();
  logger.info(`Task reminder email worker started (poll interval ${POLL_INTERVAL_MS}ms).`);
  return () => clearInterval(timer);
}
