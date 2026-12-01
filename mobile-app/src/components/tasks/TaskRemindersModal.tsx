import React, { useState } from 'react';
import { Feather } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Pressable, Text, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type { ReminderChannel, TaskItem, TaskReminder } from '../../types';
import { Badge, Button, Card, Field, FilterChip, ModalSheet, colors, styles } from '../../ui';

type Props = {
  visible: boolean;
  task: TaskItem | null;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
};

const QUICK_OFFSETS = [
  { label: 'Trước 30 phút', minutes: 30 },
  { label: 'Trước 2 giờ', minutes: 120 },
  { label: 'Trước 1 ngày', minutes: 1440 },
];

const CHANNELS: Array<{ value: ReminderChannel; label: string }> = [
  { value: 'IN_APP', label: 'Trong ứng dụng' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'PUSH', label: 'Thông báo đẩy' },
];

const CHANNEL_LABELS: Record<ReminderChannel, string> = {
  IN_APP: 'Trong ứng dụng',
  EMAIL: 'Email',
  PUSH: 'Thông báo đẩy',
};

export function TaskRemindersModal({ visible, task, onClose, onChanged }: Props) {
  const [customDate, setCustomDate] = useState<Date>(() => new Date(Date.now() + 60 * 60 * 1000));
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [channel, setChannel] = useState<ReminderChannel>('IN_APP');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!task) return null;

  const reminders = task.reminders || [];

  const handleQuickAdd = async (offsetMinutes: number) => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/tasks/${task.id}/reminders`, {
        offsetMinutes,
        channel,
        message: message.trim() || null,
      });
      setMessage('');
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCustomAdd = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/tasks/${task.id}/reminders`, {
        remindAt: customDate.toISOString(),
        channel,
        message: message.trim() || null,
      });
      setMessage('');
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (reminder: TaskReminder) => {
    setBusy(true);
    setError('');
    try {
      await api.put(`/tasks/reminders/${reminder.id}`, { isEnabled: !reminder.isEnabled });
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (reminderId: string) => {
    setBusy(true);
    setError('');
    try {
      await api.delete(`/tasks/reminders/${reminderId}`);
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePickerChange = (event: DateTimePickerEvent, value?: Date) => {
    const mode = picker;
    setPicker(null);
    if (event.type !== 'set' || !value || !mode) return;
    const next = new Date(customDate);
    if (mode === 'date') {
      next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
    } else {
      next.setHours(value.getHours(), value.getMinutes(), 0, 0);
    }
    setCustomDate(next);
  };

  return (
    <ModalSheet
      visible={visible}
      title="Cài đặt nhắc nhở"
      subtitle={task.title}
      onClose={onClose}
    >
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Kênh nhận nhắc</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {CHANNELS.map((item) => (
            <FilterChip
              key={item.value}
              label={item.label}
              selected={channel === item.value}
              onPress={() => setChannel(item.value)}
            />
          ))}
        </View>
      </View>

      <Field
        label="Lời nhắc (không bắt buộc)"
        value={message}
        onChangeText={setMessage}
        placeholder="Ví dụ: Nộp bài trước khi hết hạn"
        autoCapitalize="sentences"
      />

      {task.dueDate ? (
        <View style={{ gap: 7 }}>
          <Text style={styles.label}>Thêm nhanh theo hạn hoàn thành</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {QUICK_OFFSETS.map((item) => (
              <Button
                key={item.minutes}
                title={item.label}
                size="sm"
                variant="secondary"
                disabled={busy}
                onPress={() => void handleQuickAdd(item.minutes)}
              />
            ))}
          </View>
        </View>
      ) : (
        <Text style={styles.small}>Nhiệm vụ chưa có hạn chót; bạn có thể đặt lịch nhắc theo giờ cụ thể bên dưới.</Text>
      )}

      <Card style={{ gap: 10 }}>
        <Text style={styles.label}>Đặt thời gian cụ thể</Text>
        <View style={styles.row}>
          <Pressable
            onPress={() => setPicker('date')}
            style={{
              flex: 1,
              minHeight: 42,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: colors.lineInput,
              backgroundColor: colors.surface,
              paddingHorizontal: 12,
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {customDate.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setPicker('time')}
            style={{
              flex: 0.8,
              minHeight: 42,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: colors.lineInput,
              backgroundColor: colors.surface,
              paddingHorizontal: 12,
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {customDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false })}
            </Text>
          </Pressable>
        </View>
        {picker ? (
          <DateTimePicker
            value={customDate}
            mode={picker}
            display="default"
            onChange={handlePickerChange}
          />
        ) : null}
        <Button
          title="Thêm nhắc nhở"
          size="sm"
          icon="plus"
          loading={busy}
          onPress={() => void handleCustomAdd()}
        />
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={{ gap: 8, marginTop: 2 }}>
        <Text style={styles.heading}>Danh sách nhắc nhở ({reminders.length})</Text>
        {reminders.length === 0 ? (
          <Card>
            <Text style={styles.small}>Chưa có nhắc nhở nào cho nhiệm vụ này.</Text>
          </Card>
        ) : (
          reminders.map((item) => (
            <Card key={item.id} style={{ padding: 12, gap: 6 }}>
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Badge label={CHANNEL_LABELS[item.channel] || item.channel} tone="sky" />
                    <Badge
                      label={item.isEnabled ? 'Đang bật' : 'Đã tắt'}
                      tone={item.isEnabled ? 'green' : 'slate'}
                    />
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] }}>
                    {new Date(item.remindAt).toLocaleString('vi-VN', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}
                  </Text>
                  {item.message ? <Text style={styles.small}>{item.message}</Text> : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Pressable
                    onPress={() => void handleToggle(item)}
                    disabled={busy}
                    accessibilityLabel={item.isEnabled ? 'Tắt nhắc' : 'Bật nhắc'}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: item.isEnabled ? colors.skySoft : colors.lineSubtle,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Feather
                      name={item.isEnabled ? 'bell' : 'bell-off'}
                      size={16}
                      color={item.isEnabled ? colors.primary : colors.muted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => void handleDelete(item.id)}
                    disabled={busy}
                    accessibilityLabel="Xóa nhắc nhở"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: colors.redSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Feather name="trash-2" size={16} color={colors.red} />
                  </Pressable>
                </View>
              </View>
            </Card>
          ))
        )}
      </View>
    </ModalSheet>
  );
}
