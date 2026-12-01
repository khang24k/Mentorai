import { useCallback, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import api, { aiClient, errorMessage, uploadForm } from '../../src/api/client';
import { ClassScheduleModal } from '../../src/components/academic/ClassScheduleModal';
import type {
  AcademicCourse,
  AiMaterialQuizResponse,
  AiMaterialSummaryResponse,
  CourseMaterialItem,
} from '../../src/types';
import {
  Badge,
  Button,
  Card,
  EmptyBox,
  Field,
  FilterChip,
  Page,
  SegmentedControl,
  colors,
  styles,
} from '../../src/ui';
import {
  SESSION_TYPE_META,
  WEEKDAY_OPTIONS,
  normalizeSessionType,
} from '../../src/utils/scheduleHelpers';

const COURSE_STATUS_META: Record<
  string,
  { label: string; tone: 'slate' | 'sky' | 'green' | 'red' }
> = {
  PLANNED: { label: 'Dự kiến', tone: 'slate' },
  IN_PROGRESS: { label: 'Đang học', tone: 'sky' },
  PASSED: { label: 'Đạt', tone: 'green' },
  FAILED: { label: 'Chưa đạt', tone: 'red' },
  WITHDRAWN: { label: 'Đã rút', tone: 'slate' },
};

const CATEGORIES = ['SLIDE', 'TEXTBOOK', 'NOTE', 'EXERCISE', 'OTHER'] as const;

export default function SubjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const courseId = typeof id === 'string' ? id : '';

  const [course, setCourse] = useState<AcademicCourse | null>(null);
  const [materials, setMaterials] = useState<CourseMaterialItem[]>([]);
  const [finalScoreInput, setFinalScoreInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingScore, setSavingScore] = useState(false);
  const [error, setError] = useState('');

  // Materials upload / note / link
  const [uploadMode, setUploadMode] = useState<'FILE' | 'NOTE' | 'LINK'>('FILE');
  const [matTitle, setMatTitle] = useState('');
  const [matCategory, setMatCategory] = useState<string>('SLIDE');
  const [matNoteContent, setMatNoteContent] = useState('');
  const [matLinkUrl, setMatLinkUrl] = useState('');
  const [pickedFile, setPickedFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [uploadingMat, setUploadingMat] = useState(false);

  // Schedule modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  // Summary & Quiz
  const [busyMatId, setBusyMatId] = useState<string | null>(null);
  const [busyType, setBusyType] = useState<'summary' | 'quiz' | null>(null);
  const [summaryResult, setSummaryResult] = useState<AiMaterialSummaryResponse | null>(null);
  const [quizResult, setQuizResult] = useState<AiMaterialQuizResponse | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  const load = useCallback(
    async (isRefresh = false) => {
      if (!courseId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const [courseRes, materialsRes] = await Promise.all([
          api.get<AcademicCourse>(`/academic/courses/${courseId}`),
          api
            .get<CourseMaterialItem[]>(`/academic/courses/${courseId}/materials`)
            .catch(() => ({ data: [] as CourseMaterialItem[] })),
        ]);
        const loaded = courseRes?.data || null;
        setCourse(loaded);
        setFinalScoreInput(loaded?.finalScore10 != null ? String(loaded.finalScore10) : '');
        setMaterials(Array.isArray(materialsRes?.data) ? materialsRes.data : []);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [courseId]
  );

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  const handleClearScore = async () => {
    if (!course) return;
    setSavingScore(true);
    try {
      await api.put(`/academic/courses/${course.id}`, {
        finalScore10: null,
        ...(course.status === 'PASSED' || course.status === 'FAILED'
          ? { status: 'IN_PROGRESS' }
          : {}),
      });
      await load(true);
      Alert.alert('Đã xóa', 'Đã xóa điểm tổng kết môn học.');
    } catch (err) {
      Alert.alert('Không xóa được điểm', errorMessage(err));
    } finally {
      setSavingScore(false);
    }
  };

  const handleSaveScore = async () => {
    if (!course) return;
    const trimmed = finalScoreInput.trim();
    if (!trimmed) {
      if (course.finalScore10 != null) {
        await handleClearScore();
        return;
      }
      Alert.alert('Thiếu điểm', 'Vui lòng nhập điểm tổng kết từ 0 đến 10.');
      return;
    }

    const parsed = Number(trimmed);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 10) {
      Alert.alert('Điểm không hợp lệ', 'Điểm tổng kết phải từ 0 đến 10.');
      return;
    }

    setSavingScore(true);
    try {
      await api.put(`/academic/courses/${course.id}/grades`, { manualFinalScore10: parsed });
      await load(true);
      Alert.alert('Đã lưu', 'Điểm tổng kết đã được cập nhật.');
    } catch (err) {
      Alert.alert('Không lưu được điểm', errorMessage(err));
    } finally {
      setSavingScore(false);
    }
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '*/*'],
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets[0]) {
      setPickedFile(result.assets[0]);
      if (!matTitle.trim()) {
        setMatTitle(result.assets[0].name.replace(/\.[^.]+$/, ''));
      }
    }
  };

  const handleAddMaterial = async () => {
    if (!course) return;
    setUploadingMat(true);
    try {
      if (uploadMode === 'FILE') {
        if (!pickedFile) {
          Alert.alert('Chưa chọn tệp', 'Hãy chọn một tệp tài liệu (PDF, DOCX, TXT...) để tải lên.');
          return;
        }
        const form = new FormData();
        form.append('file', {
          uri: pickedFile.uri,
          name: pickedFile.name,
          type: pickedFile.mimeType || 'application/octet-stream',
        } as unknown as Blob);
        if (matTitle.trim()) form.append('title', matTitle.trim());
        form.append('category', matCategory);
        await uploadForm(`/academic/courses/${course.id}/materials`, form);
      } else if (uploadMode === 'NOTE') {
        if (!matTitle.trim() || !matNoteContent.trim()) {
          Alert.alert('Thiếu thông tin', 'Vui lòng nhập tiêu đề và nội dung ghi chú.');
          return;
        }
        await api.post(`/academic/courses/${course.id}/materials`, {
          title: matTitle.trim(),
          materialType: 'NOTE',
          category: 'NOTE',
          content: matNoteContent.trim(),
        });
      } else {
        if (!matTitle.trim() || !matLinkUrl.trim()) {
          Alert.alert('Thiếu thông tin', 'Vui lòng nhập tiêu đề và đường dẫn liên kết.');
          return;
        }
        await api.post(`/academic/courses/${course.id}/materials`, {
          title: matTitle.trim(),
          materialType: 'LINK',
          category: matCategory,
          url: matLinkUrl.trim(),
        });
      }

      setMatTitle('');
      setMatNoteContent('');
      setMatLinkUrl('');
      setPickedFile(null);
      await load(true);
      Alert.alert('Thành công', 'Đã thêm tài liệu môn học.');
    } catch (err) {
      Alert.alert('Không thêm được tài liệu', errorMessage(err));
    } finally {
      setUploadingMat(false);
    }
  };

  const confirmDeleteMaterial = (mat: CourseMaterialItem) => {
    Alert.alert('Xóa tài liệu?', mat.title, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/academic/materials/${mat.id}`);
            setMaterials((prev) => prev.filter((item) => item.id !== mat.id));
            if (summaryResult?.materialId === mat.id) setSummaryResult(null);
            if (quizResult?.materialId === mat.id) setQuizResult(null);
          } catch (err) {
            Alert.alert('Không xóa được tài liệu', errorMessage(err));
          }
        },
      },
    ]);
  };

  const handleSummarize = async (materialId: string) => {
    setBusyMatId(materialId);
    setBusyType('summary');
    setQuizResult(null);
    try {
      const res = await aiClient.post<AiMaterialSummaryResponse>(
        `/ai/materials/${materialId}/summarize`,
        { length: 'medium', language: 'vi' }
      );
      setSummaryResult(res?.data || null);
    } catch (err) {
      Alert.alert('Không tóm tắt được tài liệu', errorMessage(err));
    } finally {
      setBusyMatId(null);
      setBusyType(null);
    }
  };

  const handleGenerateQuiz = async (materialId: string) => {
    setBusyMatId(materialId);
    setBusyType('quiz');
    setSummaryResult(null);
    setSelectedAnswers({});
    setFlippedCards({});
    try {
      const res = await aiClient.post<AiMaterialQuizResponse>(
        `/ai/materials/${materialId}/quizzes`,
        { questionCount: 5, quizType: 'MIXED', difficulty: 'MEDIUM' }
      );
      setQuizResult(res?.data || null);
    } catch (err) {
      Alert.alert('Không tạo được câu hỏi ôn tập', errorMessage(err));
    } finally {
      setBusyMatId(null);
      setBusyType(null);
    }
  };

  const statusMeta = course
    ? COURSE_STATUS_META[course.status] || { label: course.status, tone: 'slate' as const }
    : null;

  return (
    <Page refreshing={refreshing} onRefresh={() => void load(true)}>
      <View style={styles.row}>
        <Pressable
          onPress={() => router.back()}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}
        >
          <Feather name="arrow-left" size={18} color={colors.primary} />
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.primary }}>Môn học</Text>
        </Pressable>

        {course ? (
          <Button
            title="Hỏi đáp môn này"
            icon="message-square"
            size="sm"
            onPress={() =>
              router.push({ pathname: '/(tabs)/ai', params: { courseId: course.id } })
            }
          />
        ) : null}
      </View>

      {loading ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.small}>Đang tải thông tin môn học...</Text>
        </Card>
      ) : error && !course ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Thử lại" size="sm" variant="secondary" onPress={() => void load(false)} />
        </Card>
      ) : course ? (
        <>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Badge label={course.subjectCode || 'Chưa có mã'} tone="slate" mono />
              {course.semester?.name ? <Badge label={course.semester.name} tone="sky" /> : null}
              {statusMeta ? <Badge label={statusMeta.label} tone={statusMeta.tone} /> : null}
              <Badge label={`${course.credits} TC`} tone="indigo" mono />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: colors.ink }}>{course.name}</Text>
          </Card>

          <Card style={{ gap: 12 }}>
            <View>
              <Text style={styles.heading}>Kết quả môn học</Text>
              <Text style={styles.small}>
                Nhập điểm tổng kết hệ 10 để tự động quy đổi sang hệ 4 và điểm chữ.
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Điểm tổng kết (hệ 10)"
                  value={finalScoreInput}
                  onChangeText={setFinalScoreInput}
                  placeholder="VD: 8.5"
                  keyboardType="decimal-pad"
                />
              </View>
              <Button
                title="Lưu điểm"
                size="sm"
                loading={savingScore}
                onPress={() => void handleSaveScore()}
              />
              {course.finalScore10 != null ? (
                <Button
                  title="Xóa"
                  size="sm"
                  variant="outline"
                  disabled={savingScore}
                  onPress={() => void handleClearScore()}
                />
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[
                { label: 'Điểm hệ 10', value: course.finalScore10 ?? '—' },
                { label: 'Điểm hệ 4', value: course.finalScore4 ?? '—' },
                { label: 'Điểm chữ', value: course.letterGrade ?? '—' },
                { label: 'Kết quả', value: statusMeta?.label ?? '—' },
              ].map((stat) => (
                <View
                  key={stat.label}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    backgroundColor: colors.surface,
                    borderRadius: 12,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: colors.lineSubtle,
                  }}
                >
                  <Text style={{ fontSize: 11, color: colors.muted, fontWeight: '500' }}>
                    {stat.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: '700',
                      color: colors.ink,
                      marginTop: 2,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {String(stat.value)}
                  </Text>
                </View>
              ))}
            </View>
          </Card>

          <Card style={{ gap: 10 }}>
            <View style={styles.row}>
              <Text style={styles.heading}>Lịch học trên trường</Text>
              <Button
                title="Thêm buổi"
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={() => setScheduleModalOpen(true)}
              />
            </View>

            {!course.schedules || course.schedules.length === 0 ? (
              <Text style={styles.small}>Chưa thiết lập buổi học nào cho môn này.</Text>
            ) : (
              course.schedules.map((slot) => {
                const dayLabel =
                  WEEKDAY_OPTIONS.find((d) => d.value === slot.dayOfWeek)?.label || '';
                const sMeta = SESSION_TYPE_META[normalizeSessionType(slot.sessionType)];
                return (
                  <View
                    key={slot.id}
                    style={{
                      padding: 11,
                      borderRadius: 12,
                      backgroundColor: colors.skySoft,
                      borderWidth: 1,
                      borderColor: colors.skyBorder,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Badge label={dayLabel} tone="sky" />
                      <Badge label={sMeta.label} tone={sMeta.tone} />
                      <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryDeep, fontVariant: ['tabular-nums'] }}>
                        {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)}
                      </Text>
                    </View>
                    {slot.room || slot.instructor ? (
                      <Text style={styles.small}>
                        {slot.room ? `Phòng ${slot.room}` : ''}
                        {slot.room && slot.instructor ? ' · ' : ''}
                        {slot.instructor || ''}
                      </Text>
                    ) : null}
                  </View>
                );
              })
            )}
          </Card>

          <Card style={{ gap: 12 }}>
            <Text style={styles.heading}>Tài liệu môn học ({materials.length})</Text>

            <SegmentedControl
              items={[
                { id: 'FILE', label: 'Tệp tin', icon: 'upload' },
                { id: 'NOTE', label: 'Ghi chú', icon: 'file-text' },
                { id: 'LINK', label: 'Liên kết', icon: 'link' },
              ]}
              value={uploadMode}
              onChange={setUploadMode}
            />

            <Field
              label="Tiêu đề tài liệu"
              value={matTitle}
              onChangeText={setMatTitle}
              placeholder="VD: Slide chương 1"
              autoCapitalize="sentences"
            />

            {uploadMode !== 'NOTE' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
                {CATEGORIES.map((cat) => (
                  <FilterChip
                    key={cat}
                    label={cat}
                    selected={matCategory === cat}
                    onPress={() => setMatCategory(cat)}
                  />
                ))}
              </ScrollView>
            ) : null}

            {uploadMode === 'FILE' ? (
              <View style={{ gap: 8 }}>
                <Button
                  title={pickedFile ? pickedFile.name : 'Chọn tệp (PDF, DOCX, TXT...)'}
                  icon="paperclip"
                  variant="outline"
                  onPress={() => void pickDocument()}
                />
              </View>
            ) : uploadMode === 'NOTE' ? (
              <Field
                label="Nội dung ghi chú"
                value={matNoteContent}
                onChangeText={setMatNoteContent}
                placeholder="Dán nội dung bài giảng hoặc ghi chú ôn tập..."
                multiline
                autoCapitalize="sentences"
              />
            ) : (
              <Field
                label="Đường dẫn URL"
                value={matLinkUrl}
                onChangeText={setMatLinkUrl}
                placeholder="https://..."
                keyboardType="url"
              />
            )}

            <Button
              title="Thêm tài liệu"
              icon="plus"
              loading={uploadingMat}
              onPress={() => void handleAddMaterial()}
            />

            {materials.length === 0 ? (
              <EmptyBox
                icon="file-text"
                title="Chưa có tài liệu"
                description="Tải slide hoặc thêm ghi chú để hệ thống hỗ trợ tóm tắt và tạo câu hỏi ôn tập."
              />
            ) : (
              <View style={{ gap: 10, marginTop: 4 }}>
                {materials.map((mat) => {
                  const isBusySummary = busyMatId === mat.id && busyType === 'summary';
                  const isBusyQuiz = busyMatId === mat.id && busyType === 'quiz';
                  const canAnalyze = mat.hasExtractedText || mat.materialType === 'NOTE';

                  return (
                    <View
                      key={mat.id}
                      style={{
                        padding: 12,
                        borderRadius: 13,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.line,
                        gap: 8,
                      }}
                    >
                      <View style={styles.row}>
                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                            <Badge label={mat.materialType} tone="sky" />
                            {mat.category ? <Badge label={mat.category} tone="slate" /> : null}
                            {mat.extractionStatus === 'SUCCESS' ? (
                              <Badge label="Đã trích xuất" tone="green" />
                            ) : null}
                          </View>
                          <Text style={styles.heading}>{mat.title}</Text>
                          {mat.previewText ? (
                            <Text style={styles.small} numberOfLines={2}>
                              {mat.previewText}
                            </Text>
                          ) : null}
                        </View>
                        <Pressable onPress={() => confirmDeleteMaterial(mat)} hitSlop={8}>
                          <Feather name="trash-2" size={16} color={colors.red} />
                        </Pressable>
                      </View>

                      {canAnalyze ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Tóm tắt"
                              icon="file-text"
                              size="sm"
                              variant="secondary"
                              loading={isBusySummary}
                              disabled={Boolean(busyMatId)}
                              onPress={() => void handleSummarize(mat.id)}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button
                              title="Câu hỏi ôn"
                              icon="help-circle"
                              size="sm"
                              variant="outline"
                              loading={isBusyQuiz}
                              disabled={Boolean(busyMatId)}
                              onPress={() => void handleGenerateQuiz(mat.id)}
                            />
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
          </Card>

          {summaryResult ? (
            <Card style={{ gap: 10 }}>
              <View style={styles.row}>
                <Text style={[styles.heading, { flex: 1 }]}>
                  Tóm tắt: {summaryResult.title}
                </Text>
                <Pressable onPress={() => setSummaryResult(null)} hitSlop={8}>
                  <Feather name="x" size={18} color={colors.muted} />
                </Pressable>
              </View>
              <Text style={{ fontSize: 13, color: colors.inkBody, lineHeight: 20 }}>
                {summaryResult.summary.overview}
              </Text>
              {summaryResult.summary.keyTakeaways?.length ? (
                <View style={{ gap: 4 }}>
                  <Text style={styles.label}>Điểm chính</Text>
                  {summaryResult.summary.keyTakeaways.map((point, idx) => (
                    <Text key={idx} style={styles.small}>
                      • {point}
                    </Text>
                  ))}
                </View>
              ) : null}
              {summaryResult.summary.sections?.map((sec, idx) => (
                <View key={idx} style={{ gap: 4 }}>
                  <Text style={styles.label}>{sec.heading}</Text>
                  {sec.bullets.map((b, bIdx) => (
                    <Text key={bIdx} style={styles.small}>
                      • {b}
                    </Text>
                  ))}
                </View>
              ))}
              {summaryResult.summary.keyTerms?.length ? (
                <View style={{ gap: 4 }}>
                  <Text style={styles.label}>Thuật ngữ quan trọng</Text>
                  {summaryResult.summary.keyTerms.map((term, idx) => (
                    <Text key={idx} style={styles.small}>
                      <Text style={{ fontWeight: '700', color: colors.ink }}>{term.term}: </Text>
                      {term.definition}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Card>
          ) : null}

          {quizResult ? (
            <Card style={{ gap: 12 }}>
              <View style={styles.row}>
                <Text style={[styles.heading, { flex: 1 }]}>
                  Ôn tập: {quizResult.title}
                </Text>
                <Pressable onPress={() => setQuizResult(null)} hitSlop={8}>
                  <Feather name="x" size={18} color={colors.muted} />
                </Pressable>
              </View>

              {quizResult.quiz.multipleChoice.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                return (
                  <View
                    key={qIdx}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.line,
                      gap: 7,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>
                      Câu {qIdx + 1}: {q.question}
                    </Text>
                    {q.options.map((opt, optIdx) => {
                      const isChosen = chosen === optIdx;
                      const isCorrect = optIdx === q.correctOptionIndex;
                      const answered = chosen !== undefined;
                      const bg = !answered
                        ? colors.card
                        : isCorrect
                          ? colors.greenSoft
                          : isChosen
                            ? colors.redSoft
                            : colors.card;
                      const border = !answered
                        ? colors.lineInput
                        : isCorrect
                          ? colors.greenBorder
                          : isChosen
                            ? colors.redBorder
                            : colors.lineInput;
                      return (
                        <Pressable
                          key={optIdx}
                          onPress={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                          }
                          style={{
                            padding: 10,
                            borderRadius: 10,
                            backgroundColor: bg,
                            borderWidth: 1,
                            borderColor: border,
                          }}
                        >
                          <Text style={{ fontSize: 13, color: colors.inkBody }}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                    {chosen !== undefined && q.explanation ? (
                      <Text style={[styles.small, { color: colors.primaryDeep }]}>
                        Giải thích: {q.explanation}
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              {quizResult.quiz.flashcards.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.label}>Thẻ ghi nhớ (chạm để lật)</Text>
                  {quizResult.quiz.flashcards.map((card, cIdx) => {
                    const flipped = Boolean(flippedCards[cIdx]);
                    return (
                      <Pressable
                        key={cIdx}
                        onPress={() =>
                          setFlippedCards((prev) => ({ ...prev, [cIdx]: !prev[cIdx] }))
                        }
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          backgroundColor: flipped ? colors.skySoft : colors.card,
                          borderWidth: 1,
                          borderColor: flipped ? colors.skyBorder : colors.line,
                          gap: 4,
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
                          {flipped ? 'ĐÁP ÁN' : 'CÂU HỎI'}
                        </Text>
                        <Text style={{ fontSize: 13, color: colors.ink, lineHeight: 19 }}>
                          {flipped ? card.back : card.front}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </Card>
          ) : null}

          <ClassScheduleModal
            visible={scheduleModalOpen}
            courses={[course]}
            defaultCourseId={course.id}
            onClose={() => setScheduleModalOpen(false)}
            onSaved={() => load(true)}
          />
        </>
      ) : null}
    </Page>
  );
}
