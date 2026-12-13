import React, { useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import axios from 'axios';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type { CurriculumTemplateSummary } from '../../types';
import { Badge, Button, Card, FilterChip, ModalSheet, colors, styles } from '../../ui';
import { normalizeSearchText } from '../../utils/dates';

type Props = {
  visible: boolean;
  templates: CurriculumTemplateSummary[];
  hasExistingCurriculum: boolean;
  semesterCount?: number;
  onClose: () => void;
  onApplied: () => Promise<void> | void;
};

const getApiErrorCode = (error: unknown): string | undefined => {
  if (!axios.isAxiosError(error)) return undefined;
  return (error.response?.data as { error?: { code?: string } } | undefined)?.error?.code;
};

export function CurriculumTemplateModal({
  visible,
  templates,
  hasExistingCurriculum,
  semesterCount = 0,
  onClose,
  onApplied,
}: Props) {
  const [search, setSearch] = useState('');
  const [selectedUni, setSelectedUni] = useState('ALL');
  const [applyingCode, setApplyingCode] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [pendingResetTpl, setPendingResetTpl] = useState<CurriculumTemplateSummary | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetError, setResetError] = useState('');

  const requiresDataReset = hasExistingCurriculum && semesterCount > 0;

  useEffect(() => {
    if (!visible) {
      setPendingResetTpl(null);
      setPassword('');
      setShowPassword(false);
      setResetError('');
      return;
    }
    setSearch('');
    setSelectedUni('ALL');
    setError('');
    setPendingResetTpl(null);
    setPassword('');
    setShowPassword(false);
    setResetError('');
  }, [visible]);

  const universities = useMemo(
    () => Array.from(new Set(templates.map((t) => t.university.trim()).filter(Boolean))),
    [templates]
  );

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return templates.filter((tpl) => {
      if (selectedUni !== 'ALL' && tpl.university.trim() !== selectedUni) return false;
      if (!q) return true;
      const haystack = normalizeSearchText(
        [tpl.code, tpl.name, tpl.university, tpl.major, tpl.cohort || '', tpl.description || ''].join(' ')
      );
      return haystack.includes(q);
    });
  }, [templates, search, selectedUni]);

  const runApply = async (tpl: CurriculumTemplateSummary, confirmPassword?: string) => {
    setApplyingCode(tpl.code);
    setError('');
    setResetError('');
    try {
      const response = await api.post<{ resetPerformed?: boolean }>('/academic/curriculum', {
        templateCode: tpl.code,
        replaceExisting: true,
        ...(confirmPassword !== undefined
          ? { confirmReset: true, password: confirmPassword }
          : {}),
      });
      const resetPerformed = Boolean(
        response.data?.resetPerformed || confirmPassword !== undefined
      );
      setPendingResetTpl(null);
      setPassword('');
      await onApplied();
      onClose();
      Alert.alert(
        'Đã áp dụng mẫu niên giám',
        resetPerformed
          ? `Đã nạp "${tpl.name}" và xóa toàn bộ dữ liệu trước đó.`
          : `Đã nạp "${tpl.name}" vào chương trình học của bạn.`
      );
    } catch (err) {
      if (getApiErrorCode(err) === 'ERR_ACAD_CURRICULUM_RESET_CONFIRMATION_REQUIRED') {
        setPendingResetTpl(tpl);
        setPassword('');
        setResetError('');
        return;
      }
      const message = errorMessage(err);
      if (pendingResetTpl || confirmPassword !== undefined) {
        setResetError(message);
      } else {
        setError(message);
      }
    } finally {
      setApplyingCode(null);
    }
  };

  const confirmAndApply = (tpl: CurriculumTemplateSummary) => {
    if (requiresDataReset) {
      setPendingResetTpl(tpl);
      setPassword('');
      setShowPassword(false);
      setResetError('');
      return;
    }
    if (!hasExistingCurriculum) {
      void runApply(tpl);
      return;
    }
    Alert.alert(
      'Thay thế niên giám hiện tại?',
      `Áp dụng "${tpl.name}" sẽ thay thế cấu trúc niên giám hiện có của bạn.`,
      [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Áp dụng', style: 'destructive', onPress: () => void runApply(tpl) },
      ]
    );
  };

  return (
    <ModalSheet
      visible={visible}
      title={pendingResetTpl ? 'Xác nhận đổi niên giám' : 'Mẫu niên giám đào tạo'}
      subtitle={
        pendingResetTpl
          ? `Áp dụng mẫu "${pendingResetTpl.name}"`
          : 'Chọn khung chương trình có sẵn để nạp nhanh theo trường và ngành học.'
      }
      onClose={() => {
        if (applyingCode) return;
        setPendingResetTpl(null);
        onClose();
      }}
    >
      {pendingResetTpl ? (
        <View style={{ gap: 12 }}>
          <Card
            style={{
              backgroundColor: colors.redSoft,
              borderColor: colors.redBorder,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Feather name="alert-triangle" size={18} color={colors.red} />
              <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.red }}>
                Cảnh báo: Xóa toàn bộ dữ liệu trước đó
              </Text>
            </View>
            <Text style={{ fontSize: 13, lineHeight: 19, color: colors.ink }}>
              Vì bạn đã thiết lập {semesterCount} học kỳ, khi đổi sang niên giám mới toàn bộ dữ
              liệu trước đó sẽ bị xóa vĩnh viễn, bao gồm:
            </Text>
            <View style={{ gap: 4, paddingLeft: 6 }}>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: colors.inkBody }}>
                • Tất cả học kỳ đã thiết lập và danh sách môn học đã đăng ký
              </Text>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: colors.inkBody }}>
                • Thời khóa biểu, bảng điểm / GPA và tài liệu môn học
              </Text>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: colors.inkBody }}>
                • Toàn bộ nhiệm vụ (Tasks), deadline và nhắc nhở
              </Text>
              <Text style={{ fontSize: 12.5, lineHeight: 18, color: colors.inkBody }}>
                • Lịch sử hội thoại AI, bản nháp kế hoạch và dữ liệu phân tích AI
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.red }}>
              Hành động này không thể hoàn tác. Tài khoản đăng nhập vẫn được giữ nguyên.
            </Text>
          </Card>

          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Nhập mật khẩu tài khoản để xác nhận tiếp tục</Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: resetError ? colors.red : colors.lineInput,
                borderRadius: 12,
                paddingHorizontal: 12,
                minHeight: 44,
              }}
            >
              <Feather name="lock" size={16} color={colors.muted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Nhập mật khẩu hiện tại"
                placeholderTextColor={colors.placeholder}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!applyingCode}
                style={{ flex: 1, fontSize: 14, color: colors.ink }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={8}
              >
                <Feather
                  name={showPassword ? 'eye-off' : 'eye'}
                  size={16}
                  color={colors.muted}
                />
              </Pressable>
            </View>
          </View>

          {resetError ? <Text style={styles.error}>{resetError}</Text> : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button
                title="Quay lại"
                variant="outline"
                disabled={Boolean(applyingCode)}
                onPress={() => {
                  setPendingResetTpl(null);
                  setPassword('');
                  setResetError('');
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Xác nhận xóa & áp dụng"
                variant="danger"
                loading={applyingCode === pendingResetTpl.code}
                disabled={!password.trim() || Boolean(applyingCode)}
                onPress={() => {
                  if (!password.trim()) return;
                  void runApply(pendingResetTpl, password);
                }}
              />
            </View>
          </View>
        </View>
      ) : (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.lineInput,
              borderRadius: 12,
              paddingHorizontal: 12,
              minHeight: 42,
            }}
          >
            <Feather name="search" size={16} color={colors.placeholder} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Tìm theo tên ngành, trường hoặc mã mẫu..."
              placeholderTextColor={colors.placeholder}
              style={{ flex: 1, fontSize: 13, color: colors.ink }}
            />
          </View>

          {universities.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
              <FilterChip
                label="Tất cả trường"
                selected={selectedUni === 'ALL'}
                onPress={() => setSelectedUni('ALL')}
              />
              {universities.map((uni) => (
                <FilterChip
                  key={uni}
                  label={uni}
                  selected={selectedUni === uni}
                  onPress={() => setSelectedUni(uni)}
                />
              ))}
            </ScrollView>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {filtered.length === 0 ? (
            <Card>
              <Text style={styles.small}>Không tìm thấy mẫu niên giám phù hợp.</Text>
            </Card>
          ) : (
            filtered.map((tpl) => (
              <Card key={tpl.id} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  <Badge label={tpl.university} tone="sky" />
                  {tpl.cohort ? <Badge label={`Khóa ${tpl.cohort}`} tone="slate" /> : null}
                  <Badge label={`${tpl.totalCredits} TC`} tone="indigo" mono />
                </View>
                <Text style={styles.heading}>{tpl.name}</Text>
                <Text style={styles.small}>
                  {tpl.major}
                  {tpl.semesterCount ? ` · ${tpl.semesterCount} kỳ` : ''}
                  {tpl.courseCount ? ` · ${tpl.courseCount} môn` : ''}
                </Text>
                {tpl.description ? (
                  <Text style={styles.small} numberOfLines={2}>
                    {tpl.description}
                  </Text>
                ) : null}
                <Button
                  title="Áp dụng mẫu này"
                  size="sm"
                  variant="secondary"
                  loading={applyingCode === tpl.code}
                  disabled={Boolean(applyingCode)}
                  onPress={() => confirmAndApply(tpl)}
                />
              </Card>
            ))
          )}
        </>
      )}
    </ModalSheet>
  );
}
