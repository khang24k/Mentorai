import prisma from '../config/database';
import { env } from '../config/env';
import { ReminderChannel, TaskStatus } from '../generated/client';
import { logger } from '../utils/logger';

const CLAIM_RECOVERY_MS = 10 * 60_000;
const BATCH_SIZE = 25;
const REQUEST_TIMEOUT_MS = 10_000;
// Keep under 2^31 - 1 (~24.8 days) so Node.js 32-bit setTimeout delays never overflow.
const MAX_TIMEOUT_MS = 2_000_000_000;
const NOTIFY_DEBOUNCE_MS = 250;
const BATCH_CONTINUE_DELAY_MS = 1_000;
const BASE_RETRY_DELAY_MS = 5 * 60_000;
const MAX_RETRY_DELAY_MS = 30 * 60_000;

type DueReminder = {
  id: bigint;
  user_id: bigint;
  remind_at: Date;
  message: string | null;
  is_sent: boolean;
  task: { title: string; due_date: Date | null; status: TaskStatus };
};

type DeliveryOutcome = 'delivered' | 'skipped' | 'failed';

let started = false;
let running = false;
let rescheduleRequested = false;
let consecutiveFailures = 0;
let wakeTimer: NodeJS.Timeout | null = null;
let debounceTimer: NodeJS.Timeout | null = null;

function clearTimers() {
  if (wakeTimer) {
    clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

async function deliverReminder(
  reminder: DueReminder,
  now: Date,
  recoverBefore: Date
): Promise<DeliveryOutcome> {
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
  if (claim.count === 0) return 'skipped';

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
      return 'skipped';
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
    return 'delivered';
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
    return 'failed';
  }
}

async function pollDueReminders() {
  const now = new Date();
  const recoverBefore = new Date(now.getTime() - CLAIM_RECOVERY_MS);
  const due = await prisma.taskReminder.findMany({
    where: {
      channel: ReminderChannel.EMAIL,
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

  const results = await Promise.all(
    due.map((reminder) => deliverReminder(reminder, now, recoverBefore))
  );

  return {
    deliveredCount: results.filter((outcome) => outcome === 'delivered').length,
    failedCount: results.filter((outcome) => outcome === 'failed').length,
    hasMore: due.length === BATCH_SIZE,
  };
}

async function findNextWakeTimestampMs(): Promise<number | null> {
  const [nextUnsent, nextStale] = await Promise.all([
    prisma.taskReminder.findFirst({
      where: {
        channel: ReminderChannel.EMAIL,
        is_enabled: true,
        is_sent: false,
        task: { is: { status: { not: TaskStatus.DONE } } },
      },
      orderBy: { remind_at: 'asc' },
      select: { remind_at: true },
    }),
    prisma.taskReminder.findFirst({
      where: {
        channel: ReminderChannel.EMAIL,
        is_enabled: true,
        is_sent: true,
        sent_at: null,
        task: { is: { status: { not: TaskStatus.DONE } } },
      },
      orderBy: { updated_at: 'asc' },
      select: { remind_at: true, updated_at: true },
    }),
  ]);

  const candidates: number[] = [];
  if (nextUnsent) {
    candidates.push(nextUnsent.remind_at.getTime());
  }
  if (nextStale) {
    candidates.push(
      Math.max(nextStale.remind_at.getTime(), nextStale.updated_at.getTime() + CLAIM_RECOVERY_MS)
    );
  }

  return candidates.length > 0 ? Math.min(...candidates) : null;
}

function scheduleWakeAt(targetMs: number) {
  if (wakeTimer) {
    clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  if (!started) return;

  const remaining = targetMs - Date.now();
  if (remaining <= 0) {
    void runCycle();
    return;
  }

  if (remaining > MAX_TIMEOUT_MS) {
    wakeTimer = setTimeout(() => scheduleWakeAt(targetMs), MAX_TIMEOUT_MS);
    wakeTimer.unref();
    return;
  }

  wakeTimer = setTimeout(() => {
    wakeTimer = null;
    void runCycle();
  }, remaining);
  wakeTimer.unref();
}

function scheduleRetryBackoff() {
  consecutiveFailures += 1;
  const delay = Math.min(
    BASE_RETRY_DELAY_MS * 2 ** (consecutiveFailures - 1),
    MAX_RETRY_DELAY_MS
  );
  logger.warn(
    `Task reminder email worker backing off for ${Math.round(delay / 1000)}s (attempt #${consecutiveFailures}).`
  );
  scheduleWakeAt(Date.now() + delay);
}

async function runCycle() {
  if (!started) return;
  if (running) {
    rescheduleRequested = true;
    return;
  }

  clearTimers();
  running = true;

  try {
    const { failedCount, hasMore } = await pollDueReminders();
    if (failedCount > 0) {
      scheduleRetryBackoff();
    } else {
      consecutiveFailures = 0;
      if (hasMore) {
        scheduleWakeAt(Date.now() + BATCH_CONTINUE_DELAY_MS);
      } else {
        const nextWakeMs = await findNextWakeTimestampMs();
        if (nextWakeMs !== null) {
          scheduleWakeAt(nextWakeMs);
          logger.info(
            `Next email reminder scheduled for ${new Date(nextWakeMs).toISOString()}.`
          );
        } else {
          logger.info('No pending email reminders; worker idle until schedule changes.');
        }
      }
    }
  } catch (error) {
    logger.error('Task reminder email worker cycle failed:', error);
    scheduleRetryBackoff();
  } finally {
    running = false;
    if (rescheduleRequested && started) {
      rescheduleRequested = false;
      void runCycle();
    }
  }
}

export function notifyTaskReminderEmailScheduleChanged(): void {
  if (!started) return;
  consecutiveFailures = 0;
  if (running) {
    rescheduleRequested = true;
    return;
  }

  clearTimers();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runCycle();
  }, NOTIFY_DEBOUNCE_MS);
  debounceTimer.unref();
}

export function startTaskReminderEmailWorker() {
  clearTimers();
  started = true;
  running = false;
  rescheduleRequested = false;
  consecutiveFailures = 0;

  logger.info('Task reminder email worker started (event-driven scheduler).');
  void runCycle();

  return () => {
    started = false;
    rescheduleRequested = false;
    clearTimers();
  };
}
