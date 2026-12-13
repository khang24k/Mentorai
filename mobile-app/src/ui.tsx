import React, { useState } from 'react';
import { Feather } from '@expo/vector-icons';
import {
  ActivityIndicator,
  ColorValue,
  KeyboardAvoidingView,
  KeyboardTypeOptions,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

export const colors = {
  bg: '#F0F5FA',
  surface: '#F8FAFC',
  card: '#FFFFFF',
  cardRaised: '#F8FAFC',
  ink: '#0F172A',
  inkBody: '#1E293B',
  inkSub: '#475569',
  muted: '#64748B',
  placeholder: '#94A3B8',
  line: '#E2EDF7',
  lineSubtle: '#F1F5F9',
  lineInput: '#E2E8F0',
  primary: '#075985',
  primaryStrong: '#0C4A6E',
  primaryLight: '#E2EFFB',
  primaryDeep: '#162E4A',
  pale: '#E2EFFB',
  brandBlue: '#2563EB',
  skySoft: '#F0F9FF',
  skyBorder: '#BAE6FD',
  skyText: '#0369A1',
  indigoSoft: '#EEF2FF',
  indigoBorder: '#C7D2FE',
  indigoText: '#3730A3',
  violetSoft: '#F5F3FF',
  violetBorder: '#DDD6FE',
  violetText: '#5B21B6',
  green: '#047857',
  greenSoft: '#ECFDF5',
  greenBorder: '#A7F3D0',
  amber: '#B45309',
  amberSoft: '#FFFBEB',
  amberBorder: '#FDE68A',
  red: '#BE123C',
  danger: '#E11D48',
  redSoft: '#FFF1F2',
  redBorder: '#FECDD3',
} as const;

export type FeatherName = React.ComponentProps<typeof Feather>['name'];

export function Page({
  children,
  style,
  refreshing,
  onRefresh,
  scrollEnabled = true,
  scrollRef,
}: React.PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
  scrollEnabled?: boolean;
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
}>) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const horizontalPadding = width < 360 ? 14 : width >= 768 ? 28 : 18;
  const maxContentWidth = width >= 768 ? 720 : undefined;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        ref={scrollRef}
        style={styles.page}
        scrollEnabled={scrollEnabled}
        contentContainerStyle={[
          styles.pageContent,
          {
            width: '100%',
            maxWidth: maxContentWidth,
            alignSelf: 'center',
            paddingHorizontal: horizontalPadding,
            paddingBottom: Math.max(28, insets.bottom + 20),
          },
          style,
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function BrandMark({
  size = 38,
  showWordmark = false,
}: {
  size?: number;
  showWordmark?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          backgroundColor: '#F8FBFF',
          borderWidth: 1,
          borderColor: '#DBEAFE',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Feather name="book-open" size={Math.round(size * 0.5)} color={colors.brandBlue} />
      </View>
      {showWordmark ? (
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 }}>
          MentorAI
        </Text>
      ) : null}
    </View>
  );
}

export function Title({
  children,
  subtitle,
  style,
}: {
  children: React.ReactNode;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const fontSize = width < 360 ? 21 : width >= 768 ? 26 : 23;
  return (
    <View style={[styles.titleBlock, style]}>
      <Text style={[styles.title, { fontSize, lineHeight: Math.round(fontSize * 1.25), flexShrink: 1 }]}>
        {children}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function Card({
  children,
  style,
}: React.PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.card, { padding: width < 360 ? 14 : width >= 768 ? 20 : 16 }, style]}>
      {children}
    </View>
  );
}

type FieldProps = {
  label?: string;
  value: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  editable?: boolean;
  error?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  style?: StyleProp<ViewStyle>;
};

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  multiline,
  editable = true,
  error,
  autoCapitalize = 'none',
  style,
}: FieldProps) {
  const [hidden, setHidden] = useState(Boolean(secureTextEntry));
  const isPassword = Boolean(secureTextEntry);

  return (
    <View style={[styles.fieldWrap, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          secureTextEntry={isPassword ? hidden : false}
          keyboardType={keyboardType}
          multiline={multiline}
          editable={editable}
          autoCapitalize={autoCapitalize}
          style={[
            styles.input,
            multiline && styles.multiline,
            isPassword && { paddingRight: 44 },
            !editable && { backgroundColor: colors.surface, color: colors.muted },
            error ? { borderColor: colors.redBorder } : null,
          ]}
        />
        {isPassword ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Hiện mật khẩu' : 'Ẩn mật khẩu'}
            onPress={() => setHidden((prev) => !prev)}
            hitSlop={8}
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              bottom: 0,
              width: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name={hidden ? 'eye' : 'eye-off'} size={17} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

export function Button({
  title,
  onPress,
  variant,
  secondary,
  size = 'md',
  icon,
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  secondary?: boolean;
  size?: 'sm' | 'md';
  icon?: FeatherName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const resolvedVariant: ButtonVariant = variant || (secondary ? 'secondary' : 'primary');
  const palette: Record<ButtonVariant, { bg: string; border: string; text: string }> = {
    primary: { bg: colors.primary, border: colors.primary, text: '#FFFFFF' },
    secondary: { bg: colors.skySoft, border: colors.skyBorder, text: colors.primary },
    outline: { bg: colors.card, border: colors.lineInput, text: colors.inkSub },
    danger: { bg: colors.danger, border: colors.danger, text: '#FFFFFF' },
  };
  const theme = palette[resolvedVariant];
  const minHeight = size === 'sm' ? 38 : 46;
  const fontSize = size === 'sm' ? 13 : 14;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          minHeight,
          paddingHorizontal: size === 'sm' ? 12 : 16,
          borderRadius: 12,
          borderWidth: 1,
          backgroundColor: theme.bg,
          borderColor: theme.border,
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 7,
        },
        (pressed || disabled || loading) && { opacity: 0.65 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={theme.text} />
      ) : icon ? (
        <Feather name={icon} size={size === 'sm' ? 14 : 16} color={theme.text} />
      ) : null}
      <Text style={{ color: theme.text, fontWeight: '600', fontSize }}>{title}</Text>
    </Pressable>
  );
}

export type BadgeTone = 'sky' | 'slate' | 'green' | 'amber' | 'red' | 'indigo' | 'violet';

const badgeThemes: Record<BadgeTone, { bg: string; text: string; border?: string }> = {
  sky: { bg: colors.skySoft, text: colors.primary, border: colors.skyBorder },
  slate: { bg: colors.lineSubtle, text: colors.inkSub, border: colors.lineInput },
  green: { bg: colors.greenSoft, text: colors.green, border: colors.greenBorder },
  amber: { bg: colors.amberSoft, text: colors.amber, border: colors.amberBorder },
  red: { bg: colors.redSoft, text: colors.red, border: colors.redBorder },
  indigo: { bg: colors.indigoSoft, text: colors.indigoText, border: colors.indigoBorder },
  violet: { bg: colors.violetSoft, text: colors.violetText, border: colors.violetBorder },
};

export function Badge({
  label,
  tone = 'slate',
  mono = false,
}: {
  label: string;
  tone?: BadgeTone;
  mono?: boolean;
}) {
  const theme = badgeThemes[tone];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 3,
        backgroundColor: theme.bg,
        borderWidth: 1,
        borderColor: theme.border || 'transparent',
      }}
    >
      <Text
        style={{
          color: theme.text,
          fontSize: 11,
          fontWeight: '600',
          fontVariant: mono ? ['tabular-nums'] : undefined,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
}: {
  items: ReadonlyArray<{ id: T; label: string; icon?: FeatherName }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: '#D5E6F6',
        borderRadius: 12,
        padding: 4,
        gap: 4,
      }}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.id)}
            style={{
              flex: 1,
              minHeight: 36,
              borderRadius: 9,
              paddingHorizontal: 8,
              backgroundColor: active ? colors.primaryLight : 'transparent',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            {item.icon ? (
              <Feather
                name={item.icon}
                size={14}
                color={active ? colors.primaryDeep : colors.muted}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: active ? '700' : '600',
                color: active ? colors.primaryDeep : colors.inkSub,
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function FilterChip({
  label,
  selected,
  onPress,
  dotColor,
  tone = 'sky',
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  dotColor?: string;
  tone?: 'sky' | 'indigo';
}) {
  const activeBg = tone === 'indigo' ? colors.indigoSoft : colors.skySoft;
  const activeBorder = tone === 'indigo' ? colors.indigoBorder : colors.skyBorder;
  const activeText = tone === 'indigo' ? colors.indigoText : colors.primaryDeep;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: selected ? activeBg : colors.card,
        borderWidth: 1,
        borderColor: selected ? activeBorder : colors.lineInput,
      }}
    >
      {dotColor ? (
        <View
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: selected ? dotColor : colors.placeholder,
          }}
        />
      ) : null}
      <Text
        style={{
          fontSize: 12,
          fontWeight: '600',
          color: selected ? activeText : colors.muted,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.heading}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyBox({
  icon = 'inbox',
  title,
  description,
  actionTitle,
  onAction,
}: {
  icon?: FeatherName;
  title: string;
  description?: string;
  actionTitle?: string;
  onAction?: () => void;
}) {
  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        borderRadius: 16,
        paddingHorizontal: 20,
        paddingVertical: 24,
        alignItems: 'center',
        gap: 8,
      }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          backgroundColor: colors.skySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 2,
        }}
      >
        <Feather name={icon} size={20} color={colors.primary} />
      </View>
      <Text style={[styles.heading, { textAlign: 'center' }]}>{title}</Text>
      {description ? (
        <Text style={[styles.small, { textAlign: 'center', maxWidth: 300 }]}>{description}</Text>
      ) : null}
      {actionTitle && onAction ? (
        <View style={{ marginTop: 6 }}>
          <Button title={actionTitle} size="sm" onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

export function ModalSheet({
  visible,
  title,
  subtitle,
  onClose,
  footer,
  children,
}: React.PropsWithChildren<{
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: React.ReactNode;
}>) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.35)' }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={{
            maxHeight: '92%',
            width: '100%',
            maxWidth: width >= 768 ? 640 : undefined,
            alignSelf: 'center',
            backgroundColor: colors.bg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderTopWidth: 1,
            borderColor: colors.line,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              backgroundColor: colors.card,
              borderBottomWidth: 1,
              borderBottomColor: colors.line,
              paddingHorizontal: 18,
              paddingVertical: 14,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{title}</Text>
              {subtitle ? (
                <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{subtitle}</Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              hitSlop={10}
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                backgroundColor: colors.lineSubtle,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Feather name="x" size={18} color={colors.inkSub} />
            </Pressable>
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 18,
              paddingTop: 16,
              paddingBottom: footer ? 16 : Math.max(24, insets.bottom + 16),
              gap: 12,
            }}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View
              style={{
                backgroundColor: colors.card,
                borderTopWidth: 1,
                borderTopColor: colors.line,
                paddingHorizontal: 18,
                paddingTop: 12,
                paddingBottom: Math.max(16, insets.bottom + 10),
              }}
            >
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Label({
  children,
  color = colors.muted,
}: React.PropsWithChildren<{ color?: ColorValue }>) {
  return <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{children}</Text>;
}

export const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  page: { flex: 1, backgroundColor: colors.bg },
  pageContent: { paddingTop: 14, gap: 14 },
  titleBlock: { minWidth: 0, marginBottom: 2 },
  title: {
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: 3, lineHeight: 19, flexShrink: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  fieldWrap: { gap: 6 },
  label: { fontSize: 13, color: colors.inkSub, fontWeight: '600' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.lineInput,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: colors.ink,
    backgroundColor: colors.card,
    fontSize: 14,
  },
  multiline: { minHeight: 88, paddingTop: 11, textAlignVertical: 'top' },
  button: {
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryButton: { backgroundColor: colors.skySoft },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  secondaryText: { color: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  heading: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  error: { color: colors.red, fontSize: 12, lineHeight: 18, fontWeight: '500' },
  divider: { height: 1, backgroundColor: colors.lineSubtle },
});
