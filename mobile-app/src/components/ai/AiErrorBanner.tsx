import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { colors } from '../../ui';

type Props = {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
};

export function AiErrorBanner({
  title = 'Đã xảy ra lỗi khi xử lý AI',
  message,
  code,
  onRetry,
  onDismiss,
}: Props) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.redBorder,
        backgroundColor: colors.redSoft,
        padding: 13,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 10,
            backgroundColor: '#FFE4E6',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Feather name="alert-triangle" size={15} color={colors.red} />
        </View>

        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#881337' }}>{title}</Text>
            {code ? (
              <View
                style={{
                  borderRadius: 6,
                  backgroundColor: '#FFE4E6',
                  borderWidth: 1,
                  borderColor: colors.redBorder,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: '#9F1239',
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {code}
                </Text>
              </View>
            ) : null}
          </View>
          <Text style={{ fontSize: 12.5, lineHeight: 18, color: '#9F1239' }}>{message}</Text>

          {onRetry || onDismiss ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
              {onRetry ? (
                <Pressable
                  onPress={onRetry}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    borderRadius: 9,
                    backgroundColor: colors.red,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Feather name="rotate-ccw" size={12} color="#FFFFFF" />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>Thử lại</Text>
                </Pressable>
              ) : null}
              {onDismiss ? (
                <Pressable
                  onPress={onDismiss}
                  style={{
                    borderRadius: 9,
                    borderWidth: 1,
                    borderColor: colors.redBorder,
                    backgroundColor: colors.card,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#9F1239' }}>Đóng</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>

        {onDismiss ? (
          <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="Đóng thông báo lỗi">
            <Feather name="x" size={16} color={colors.red} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
