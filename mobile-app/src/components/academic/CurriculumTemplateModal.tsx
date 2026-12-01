import React, { useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type { CurriculumTemplateSummary } from '../../types';
import { Badge, Button, Card, FilterChip, ModalSheet, colors, styles } from '../../ui';
import { normalizeSearchText } from '../../utils/dates';

type Props = {
  visible: boolean;
  templates: CurriculumTemplateSummary[];
  hasExistingCurriculum: boolean;
  onClose: () => void;
  onApplied: () => Promise<void> | void;
};

export function CurriculumTemplateModal({
  visible,
  templates,
  hasExistingCurriculum,
  onClose,
  onApplied,
}: Props) {
  const [search, setSearch] = useState('');
  const [selectedUni, setSelectedUni] = useState('ALL');
  const [applyingCode, setApplyingCode] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setSearch('');
    setSelectedUni('ALL');
    setError('');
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

  const runApply = async (tpl: CurriculumTemplateSummary) => {
    setApplyingCode(tpl.code);
    setError('');
    try {
      await api.post('/academic/curriculum', {
        templateCode: tpl.code,
        replaceExisting: true,
      });
      await onApplied();
      onClose();
      Alert.alert('Đã áp dụng mẫu niên giám', `Đã nạp "${tpl.name}" vào chương trình học của bạn.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setApplyingCode(null);
    }
  };

  const confirmAndApply = (tpl: CurriculumTemplateSummary) => {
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
      title="Mẫu niên giám đào tạo"
      subtitle="Chọn khung chương trình có sẵn để nạp nhanh theo trường và ngành học."
      onClose={onClose}
    >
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
    </ModalSheet>
  );
}
