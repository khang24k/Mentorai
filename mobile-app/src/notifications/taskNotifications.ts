import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { TaskItem, TaskReminder } from '../types';

const TASK_REMINDER_TAG = 'mentorai-task-reminder';
const ANDROID_CHANNEL_ID = 'task-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export type ReminderScheduleResult =
  | { status: 'scheduled' }
  | { status: 'permission-denied' | 'past' | 'unsupported' | 'remote-channel-pending' }
  | { status: 'failed'; message: string };

async function ensureReminderPermission(requestIfNeeded: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Nhắc việc',
      description: 'Nhắc nhở hạn hoàn thành nhiệm vụ học tập',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#2563EB',
    });
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted || current.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
    return true;
  }
  if (!requestIfNeeded) return false;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted || requested.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

function reminderNotificationContent(task: TaskItem, reminder: TaskReminder) {
  const body = reminder.message?.trim() || `Đến giờ bạn xem lại nhiệm vụ “${task.title}”.`;
  return {
    title: 'Nhắc nhở học tập',
    body,
    sound: 'default' as const,
    data: {
      source: TASK_REMINDER_TAG,
      reminderId: reminder.id,
      taskId: task.id,
      remindAt: reminder.remindAt,
    },
  };
}

async function getScheduledTaskReminders() {
  if (Platform.OS === 'web') return [];
  const requests = await Notifications.getAllScheduledNotificationsAsync();
  return requests.filter((request) => request.content.data?.source === TASK_REMINDER_TAG);
}

async function cancelReminderNotification(reminderId: string) {
  const requests = await getScheduledTaskReminders();
  await Promise.all(
    requests
      .filter((request) => request.content.data?.reminderId === reminderId)
      .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier))
  );
}

export async function scheduleTaskReminderNotification(
  task: TaskItem,
  reminder: TaskReminder
): Promise<ReminderScheduleResult> {
  if (Platform.OS === 'web') return { status: 'unsupported' };

  if (reminder.channel !== 'IN_APP') {
    try {
      await cancelReminderNotification(reminder.id);
      return { status: 'remote-channel-pending' };
    } catch (error) {
      return { status: 'failed', message: error instanceof Error ? error.message : 'Không thể cập nhật lịch nhắc.' };
    }
  }

  const remindAt = new Date(reminder.remindAt);
  if (Number.isNaN(remindAt.getTime())) {
    return { status: 'failed', message: 'Thời gian nhắc không hợp lệ.' };
  }
  if (!reminder.isEnabled || task.status === 'DONE' || remindAt.getTime() <= Date.now()) {
    try {
      await cancelReminderNotification(reminder.id);
      return { status: 'past' };
    } catch (error) {
      return { status: 'failed', message: error instanceof Error ? error.message : 'Không thể cập nhật lịch nhắc.' };
    }
  }

  try {
    if (!(await ensureReminderPermission(true))) return { status: 'permission-denied' };

    const scheduled = await getScheduledTaskReminders();
    const matches = scheduled.filter((request) => request.content.data?.reminderId === reminder.id);
    const content = reminderNotificationContent(task, reminder);
    const alreadyCurrent = matches.some((request) =>
      request.content.data?.remindAt === reminder.remindAt &&
      request.content.title === content.title &&
      request.content.body === content.body
    );

    if (!alreadyCurrent) {
      await Promise.all(matches.map((request) =>
        Notifications.cancelScheduledNotificationAsync(request.identifier)
      ));
      await Notifications.scheduleNotificationAsync({
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: remindAt,
          ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
        },
      });
    } else if (matches.length > 1) {
      await Promise.all(matches.slice(1).map((request) =>
        Notifications.cancelScheduledNotificationAsync(request.identifier)
      ));
    }

    return { status: 'scheduled' };
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : 'Không thể lập lịch thông báo.' };
  }
}

export async function cancelTaskReminderNotification(reminderId: string): Promise<boolean> {
  try {
    await cancelReminderNotification(reminderId);
    return true;
  } catch {
    return false;
  }
}

/** Reconcile device schedules against the current server snapshot and request permission when needed. */
export async function syncTaskReminderNotifications(tasks: TaskItem[]): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const candidates = tasks.flatMap((task) =>
      task.status === 'DONE'
        ? []
        : (task.reminders || [])
            .filter((reminder) =>
              reminder.channel === 'IN_APP' &&
              reminder.isEnabled &&
              new Date(reminder.remindAt).getTime() > Date.now()
            )
            .map((reminder) => ({ task, reminder }))
    );
    const candidateIds = new Set(candidates.map(({ reminder }) => reminder.id));
    const scheduled = await getScheduledTaskReminders();

    await Promise.all(
      scheduled
        .filter((request) => {
          const reminderId = request.content.data?.reminderId;
          return typeof reminderId !== 'string' || !candidateIds.has(reminderId);
        })
        .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier))
    );

    if (!candidates.length || !(await ensureReminderPermission(true))) return;
    await Promise.all(candidates.map(({ task, reminder }) =>
      scheduleTaskReminderNotification(task, reminder)
    ));
  } catch {
    // Reminder list/API remains usable if native scheduling is temporarily unavailable.
  }
}

export async function cancelAllTaskReminderNotifications(): Promise<void> {
  try {
    const scheduled = await getScheduledTaskReminders();
    await Promise.all(scheduled.map((request) =>
      Notifications.cancelScheduledNotificationAsync(request.identifier)
    ));
  } catch {
    // Local sign-out must succeed even if the OS notification service is unavailable.
  }
}
