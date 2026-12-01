import React from 'react';
import { ActivityIndicator, ColorValue, KeyboardTypeOptions, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

export const colors = {
  bg: '#0C111D', card: '#151C2B', cardRaised: '#1A2234', ink: '#F2F4FA', muted: '#9AA5BA',
  line: '#2A3347', primary: '#8275F5', primaryStrong: '#695AE8', pale: '#27234D',
  green: '#55D6A2', red: '#FF8792', amber: '#FFC66E',
};

export function Page({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const horizontalPadding = width < 360 ? 16 : width >= 768 ? 28 : 20;
  const maxContentWidth = width >= 768 ? 720 : undefined;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.page}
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
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
export function Title({ children, subtitle, style }: { children: React.ReactNode; subtitle?: string; style?: ViewStyle }) {
  const { width } = useWindowDimensions();
  const fontSize = width < 340 ? 23 : width < 400 ? 26 : width < 600 ? 28 : 30;
  return <View style={[styles.titleBlock, style]}><Text style={[styles.title, { fontSize, lineHeight: fontSize * 1.2, flexShrink: 1 }]}>{children}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View>;
}
export function Card({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) {
  const { width } = useWindowDimensions();
  return <View style={[styles.card, { padding: width < 360 ? 14 : width >= 768 ? 20 : 17 }, style]}>{children}</View>;
}
type FieldProps = { label: string; value: string; onChangeText?: (value: string) => void; placeholder?: string; secureTextEntry?: boolean; keyboardType?: KeyboardTypeOptions; multiline?: boolean; editable?: boolean };
export function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline, editable = true }: FieldProps) {
  return <View style={styles.fieldWrap}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} secureTextEntry={secureTextEntry} keyboardType={keyboardType} multiline={multiline} editable={editable} style={[styles.input, multiline && styles.multiline, !editable && { backgroundColor: colors.bg }]} autoCapitalize="none" /></View>;
}
export function Button({ title, onPress, secondary, disabled, loading }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; loading?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading} style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, (pressed || disabled || loading) && { opacity: 0.7 }]}>{loading ? <ActivityIndicator color={secondary ? colors.primary : 'white'} /> : <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{title}</Text>}</Pressable>;
}
export function Label({ children, color = colors.muted }: React.PropsWithChildren<{ color?: ColorValue }>) {
  return <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{children}</Text>;
}
export const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.bg }, page: { flex: 1, backgroundColor: colors.bg }, pageContent: { paddingTop: 16, gap: 16 },
  titleBlock: { minWidth: 0, marginBottom: 4 }, title: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 }, subtitle: { color: colors.muted, fontSize: 14, marginTop: 5, lineHeight: 20, flexShrink: 1 },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 17, borderWidth: 1, borderColor: colors.line, gap: 10, shadowColor: '#000000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 18, elevation: 3 }, fieldWrap: { gap: 7 }, label: { fontSize: 13, color: colors.ink, fontWeight: '700' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 14, color: colors.ink, backgroundColor: colors.cardRaised, fontSize: 15 }, multiline: { minHeight: 92, paddingTop: 12, textAlignVertical: 'top' },
  button: { minHeight: 49, paddingHorizontal: 16, borderRadius: 15, backgroundColor: colors.primaryStrong, justifyContent: 'center', alignItems: 'center' }, secondaryButton: { backgroundColor: colors.pale }, buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 }, secondaryText: { color: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, small: { color: colors.muted, fontSize: 12, lineHeight: 18 }, heading: { color: colors.ink, fontSize: 16, fontWeight: '800' }, error: { color: colors.red, fontSize: 13, lineHeight: 19 }, divider: { height: 1, backgroundColor: colors.line },
});
