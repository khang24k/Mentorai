import { useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api, { errorMessage } from '../api/client';
import { Button, Card, Field, colors, styles } from '../ui';

type GroupType = 'COMPULSORY' | 'ELECTIVE';

export type CurriculumCourse = {
  id: string;
  subjectCode: string;
  courseCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods: number;
  practicePeriods: number;
  isConditional: boolean;
  prerequisiteExpression?: string;
  prerequisites?: Array<{ subjectCode?: string; requiredSubjectCode?: string; type: string }>;
  semesterOrder?: number;
  semesterName?: string;
  groupType?: GroupType;
  groupName?: string;
  requiredGroupCredits?: number;
};

type CurriculumSummary = {
  name: string;
  university?: string | null;
  major?: string | null;
  cohort?: string | null;
};

type EntryMode = 'create' | 'add' | 'edit';

type CourseDraft = {
  subjectCode: string;
  courseCode: string;
  name: string;
  credits: string;
  theoryPeriods: string;
  practicePeriods: string;
  semesterOrder: string;
  semesterName: string;
  groupType: GroupType;
  groupName: string;
  requiredGroupCredits: string;
  isConditional: boolean;
  prerequisites: string;
};

type Props = {
  visible: boolean;
  mode: EntryMode;
  curriculum?: CurriculumSummary | null;
  course?: CurriculumCourse | null;
  initialSemesterOrder?: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
};

const emptyCourse = (): CourseDraft => ({
  subjectCode: '',
  courseCode: '',
  name: '',
  credits: '',
  theoryPeriods: '0',
  practicePeriods: '0',
  semesterOrder: '1',
  semesterName: '',
  groupType: 'COMPULSORY',
  groupName: 'Học phần bắt buộc',
  requiredGroupCredits: '',
  isConditional: false,
  prerequisites: '',
});

const integerInRange = (value: string, min: number, max: number): boolean => {
  if (!/^\d+$/.test(value.trim())) return false;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= min && number <= max;
};

const buildPrerequisiteText = (course?: CurriculumCourse | null): string => {
  if (!course) return '';
  if (course.prerequisiteExpression) return course.prerequisiteExpression;
  return (course.prerequisites || [])
    .map((item) => {
      const code = item.requiredSubjectCode || item.subjectCode || '';
      const flag = item.type === 'PREREQUISITE' ? 'b' : item.type === 'COREQUISITE' ? 'c' : 'a';
      return code ? `${code}(${flag})` : '';
    })
    .filter(Boolean)
    .join(', ');
};

export function CurriculumEntryModal({
  visible,
  mode,
  curriculum,
  course,
  initialSemesterOrder,
  onClose,
  onSaved,
}: Props) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const stackFields = width < 390 || fontScale > 1.15;
  const [programName, setProgramName] = useState('Chương trình đào tạo cá nhân');
  const [university, setUniversity] = useState('');
  const [major, setMajor] = useState('');
  const [cohort, setCohort] = useState('');
  const [totalRequiredCredits, setTotalRequiredCredits] = useState('');
  const [draft, setDraft] = useState<CourseDraft>(emptyCourse());
  const [courses, setCourses] = useState<CourseDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    setCourses([]);
    setProgramName(curriculum?.name || 'Chương trình đào tạo cá nhân');
    setUniversity(curriculum?.university || '');
    setMajor(curriculum?.major || '');
    setCohort(curriculum?.cohort || '');
    setTotalRequiredCredits('');
    const initial = emptyCourse();
    initial.semesterOrder = String(course?.semesterOrder || initialSemesterOrder || 1);
    initial.semesterName = course?.semesterName || '';
    initial.groupType = course?.groupType || 'COMPULSORY';
    initial.groupName = course?.groupName || 'Học phần bắt buộc';
    initial.requiredGroupCredits =
      course?.requiredGroupCredits != null ? String(course.requiredGroupCredits) : '';
    if (course) {
      initial.subjectCode = course.subjectCode;
      initial.courseCode = course.courseCode || '';
      initial.name = course.name;
      initial.credits = String(course.credits);
      initial.theoryPeriods = String(course.theoryPeriods || 0);
      initial.practicePeriods = String(course.practicePeriods || 0);
      initial.isConditional = course.isConditional;
      initial.prerequisites = buildPrerequisiteText(course);
    }
    setDraft(initial);
  }, [visible, mode, curriculum, course, initialSemesterOrder]);

  const title = useMemo(() => {
    if (mode === 'create') return 'Nhập niên giám trực tiếp';
    if (mode === 'edit') return 'Sửa thông tin môn';
    return 'Thêm môn vào niên giám';
  }, [mode]);

  const updateDraft = <K extends keyof CourseDraft>(key: K, value: CourseDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const changeGroupType = (groupType: GroupType) => {
    setDraft((current) => ({
      ...current,
      groupType,
      groupName:
        current.groupName === 'Học phần bắt buộc' || current.groupName === 'Học phần tự chọn'
          ? groupType === 'ELECTIVE'
            ? 'Học phần tự chọn'
            : 'Học phần bắt buộc'
          : current.groupName,
    }));
  };

  const validateCourse = (input: CourseDraft): string | null => {
    if (!input.subjectCode.trim()) return 'Vui lòng nhập mã môn học.';
    if (!input.name.trim()) return 'Vui lòng nhập tên môn học.';
    if (!integerInRange(input.credits, 0, 30)) return 'Số tín chỉ phải là số nguyên từ 0 đến 30.';
    if (!integerInRange(input.theoryPeriods || '0', 0, 500)) return 'Số tiết lý thuyết không hợp lệ.';
    if (!integerInRange(input.practicePeriods || '0', 0, 500)) return 'Số tiết thực hành không hợp lệ.';
    if (!integerInRange(input.semesterOrder, 1, 20)) return 'Học kỳ phải là số nguyên từ 1 đến 20.';
    if (
      input.groupType === 'ELECTIVE' &&
      input.requiredGroupCredits &&
      !integerInRange(input.requiredGroupCredits, 0, 500)
    ) {
      return 'Tín chỉ yêu cầu của nhóm tự chọn không hợp lệ.';
    }
    return null;
  };

  const coursePayload = (input: CourseDraft) => ({
    subjectCode: input.subjectCode.trim(),
    courseCode: input.courseCode.trim() || null,
    name: input.name.trim(),
    credits: Number(input.credits),
    theoryPeriods: Number(input.theoryPeriods || 0),
    practicePeriods: Number(input.practicePeriods || 0),
    isConditional: input.isConditional,
    prerequisites: input.prerequisites.trim() || undefined,
  });

  const addCourseToDraft = () => {
    const validationError = validateCourse(draft);
    if (validationError) return setError(validationError);
    const duplicate = courses.some(
      (item) => item.subjectCode.trim().toLowerCase() === draft.subjectCode.trim().toLowerCase()
    );
    if (duplicate) return setError(`Mã môn "${draft.subjectCode.trim()}" đã có trong danh sách.`);

    const sameGroup = courses.find(
      (item) =>
        item.semesterOrder === draft.semesterOrder &&
        item.groupType === draft.groupType &&
        item.groupName.trim().toLowerCase() === draft.groupName.trim().toLowerCase()
    );
    if (
      sameGroup &&
      draft.groupType === 'ELECTIVE' &&
      sameGroup.requiredGroupCredits !== draft.requiredGroupCredits
    ) {
      return setError('Các môn trong cùng nhóm tự chọn phải có cùng số tín chỉ yêu cầu của nhóm.');
    }

    setCourses((current) => [...current, { ...draft }]);
    setDraft((current) => ({
      ...emptyCourse(),
      semesterOrder: current.semesterOrder,
      semesterName: current.semesterName,
      groupType: current.groupType,
      groupName: current.groupName,
      requiredGroupCredits: current.requiredGroupCredits,
    }));
    setError('');
  };

  const createPayload = () => {
    const semesters = new Map<
      number,
      {
        semesterOrder: number;
        name: string;
        groups: Map<
          string,
          {
            name: string;
            groupType: GroupType;
            requiredCredits?: number;
            courses: Array<Record<string, unknown>>;
          }
        >;
      }
    >();

    courses.forEach((item) => {
      const semesterOrder = Number(item.semesterOrder);
      let semester = semesters.get(semesterOrder);
      if (!semester) {
        semester = {
          semesterOrder,
          name: item.semesterName.trim() || `Học kỳ ${semesterOrder}`,
          groups: new Map(),
        };
        semesters.set(semesterOrder, semester);
      }
      const groupName =
        item.groupName.trim() ||
        (item.groupType === 'ELECTIVE' ? 'Học phần tự chọn' : 'Học phần bắt buộc');
      const groupKey = `${item.groupType}:${groupName.toLowerCase()}`;
      let group = semester.groups.get(groupKey);
      if (!group) {
        group = {
          name: groupName,
          groupType: item.groupType,
          ...(item.groupType === 'ELECTIVE' && item.requiredGroupCredits
            ? { requiredCredits: Number(item.requiredGroupCredits) }
            : {}),
          courses: [],
        };
        semester.groups.set(groupKey, group);
      }
      group.courses.push(coursePayload(item));
    });

    return {
      name: programName.trim() || 'Chương trình đào tạo cá nhân',
      university: university.trim() || null,
      major: major.trim() || null,
      cohort: cohort.trim() || null,
      ...(totalRequiredCredits && integerInRange(totalRequiredCredits, 0, 1000)
        ? { totalRequiredCredits: Number(totalRequiredCredits) }
        : {}),
      replaceExisting: false,
      semesters: [...semesters.values()]
        .sort((a, b) => a.semesterOrder - b.semesterOrder)
        .map((semester) => ({
          semesterOrder: semester.semesterOrder,
          name: semester.name,
          groups: [...semester.groups.values()],
        })),
    };
  };

  const save = async () => {
    setError('');
    if (mode === 'create' && !programName.trim()) return setError('Vui lòng nhập tên chương trình.');
    if (mode === 'create' && courses.length === 0)
      return setError('Hãy thêm ít nhất một môn trước khi lưu niên giám.');
    const validationError = mode === 'create' ? null : validateCourse(draft);
    if (validationError) return setError(validationError);
    if (
      mode === 'create' &&
      totalRequiredCredits &&
      !integerInRange(totalRequiredCredits, 0, 1000)
    ) {
      return setError('Tổng tín chỉ yêu cầu phải là số nguyên không âm.');
    }

    setSaving(true);
    try {
      let warnings: string[] = [];
      if (mode === 'create') {
        const response = await api.post<{ warnings?: string[] }>(
          '/academic/curriculum',
          createPayload()
        );
        warnings = response.data?.warnings || [];
      } else if (mode === 'edit' && course) {
        await api.put(`/academic/curriculum/courses/${course.id}`, {
          ...coursePayload(draft),
          semesterOrder: Number(draft.semesterOrder),
          groupType: draft.groupType,
          groupName: draft.groupName.trim(),
          ...(draft.groupType === 'ELECTIVE' && draft.requiredGroupCredits
            ? { requiredGroupCredits: Number(draft.requiredGroupCredits) }
            : {}),
        });
      } else {
        const response = await api.post<{ warnings?: string[] }>('/academic/curriculum', {
          mode: 'ADD_COURSE',
          semesterOrder: Number(draft.semesterOrder),
          semesterName: draft.semesterName.trim() || undefined,
          groupType: draft.groupType,
          groupName: draft.groupName.trim() || undefined,
          ...(draft.groupType === 'ELECTIVE' && draft.requiredGroupCredits
            ? { requiredGroupCredits: Number(draft.requiredGroupCredits) }
            : {}),
          course: coursePayload(draft),
        });
        warnings = response.data?.warnings || [];
      }
      await onSaved();
      onClose();
      Alert.alert(
        warnings.length ? 'Đã lưu kèm lưu ý' : 'Đã lưu',
        [
          mode === 'edit'
            ? 'Thông tin môn học đã được cập nhật.'
            : 'Niên giám đã được cập nhật.',
          ...warnings,
        ].join('\n')
      );
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: colors.card,
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
            paddingTop: Math.max(14, insets.top + 8),
            paddingBottom: 12,
            paddingHorizontal: width < 360 ? 14 : 18,
          }}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink }}>{title}</Text>
            <Text style={styles.small}>
              {mode === 'create'
                ? 'Nhập thông tin chương trình và thêm môn theo từng học kỳ.'
                : 'Điền thông tin môn học theo khung chương trình.'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={onClose}
            hitSlop={10}
            style={{
              width: 36,
              height: 36,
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
          contentContainerStyle={{
            paddingTop: 14,
            paddingHorizontal: width < 360 ? 14 : 18,
            paddingBottom: Math.max(32, insets.bottom + 24),
            gap: 14,
            width: '100%',
            maxWidth: width >= 768 ? 720 : undefined,
            alignSelf: 'center',
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {mode === 'create' ? (
            <Card>
              <Text style={styles.heading}>Thông tin chương trình</Text>
              <Field
                label="Tên chương trình"
                value={programName}
                onChangeText={setProgramName}
                placeholder="Ví dụ: Kỹ thuật phần mềm"
                autoCapitalize="sentences"
              />
              <Field
                label="Trường đại học"
                value={university}
                onChangeText={setUniversity}
                placeholder="Tên trường"
                autoCapitalize="words"
              />
              <Field
                label="Ngành học"
                value={major}
                onChangeText={setMajor}
                placeholder="Tên ngành"
                autoCapitalize="sentences"
              />
              <Field
                label="Khóa tuyển sinh"
                value={cohort}
                onChangeText={setCohort}
                placeholder="Ví dụ: 2024"
                keyboardType="number-pad"
              />
              <Field
                label="Tổng tín chỉ yêu cầu (không bắt buộc)"
                value={totalRequiredCredits}
                onChangeText={setTotalRequiredCredits}
                placeholder="Để trống để tự tính từ nhóm môn"
                keyboardType="number-pad"
              />
            </Card>
          ) : null}

          <Card>
            <Text style={styles.heading}>
              {mode === 'edit' ? 'Thông tin môn học' : 'Nhập môn học'}
            </Text>
            <View style={[styles.row, stackFields && { flexDirection: 'column', alignItems: 'stretch' }]}>
              <View style={{ flex: stackFields ? undefined : 1 }}>
                <Field
                  label="Học kỳ số"
                  value={draft.semesterOrder}
                  onChangeText={(value) => updateDraft('semesterOrder', value)}
                  placeholder="1"
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: stackFields ? undefined : 2 }}>
                <Field
                  label="Tên học kỳ (không bắt buộc)"
                  value={draft.semesterName}
                  onChangeText={(value) => updateDraft('semesterName', value)}
                  placeholder="Học kỳ 1"
                  autoCapitalize="sentences"
                />
              </View>
            </View>
            <Text style={styles.label}>Loại học phần</Text>
            <View style={styles.row}>
              {(['COMPULSORY', 'ELECTIVE'] as const).map((type) => {
                const selected = draft.groupType === type;
                return (
                  <Pressable
                    key={type}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => changeGroupType(type)}
                    style={{
                      flex: 1,
                      minHeight: 42,
                      borderRadius: 11,
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.lineInput,
                      backgroundColor: selected ? colors.primaryLight : colors.card,
                    }}
                  >
                    <Text
                      style={{
                        color: selected ? colors.primaryDeep : colors.inkSub,
                        fontWeight: '600',
                        fontSize: 13,
                      }}
                    >
                      {type === 'COMPULSORY' ? 'Bắt buộc' : 'Tự chọn'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Field
              label="Tên nhóm học phần"
              value={draft.groupName}
              onChangeText={(value) => updateDraft('groupName', value)}
              placeholder="Học phần bắt buộc"
              autoCapitalize="sentences"
            />
            {draft.groupType === 'ELECTIVE' ? (
              <Field
                label="Số tín chỉ cần chọn trong nhóm"
                value={draft.requiredGroupCredits}
                onChangeText={(value) => updateDraft('requiredGroupCredits', value)}
                placeholder="Ví dụ: 6"
                keyboardType="number-pad"
              />
            ) : null}
            <Field
              label="Mã môn học *"
              value={draft.subjectCode}
              onChangeText={(value) => updateDraft('subjectCode', value)}
              placeholder="Ví dụ: 4203001234"
              autoCapitalize="characters"
            />
            <Field
              label="Mã học phần (không bắt buộc)"
              value={draft.courseCode}
              onChangeText={(value) => updateDraft('courseCode', value)}
              placeholder="Mã lớp/học phần nếu có"
              autoCapitalize="characters"
            />
            <Field
              label="Tên môn học *"
              value={draft.name}
              onChangeText={(value) => updateDraft('name', value)}
              placeholder="Nhập tên môn học"
              autoCapitalize="sentences"
            />
            <View style={[styles.row, stackFields && { flexDirection: 'column', alignItems: 'stretch' }]}>
              <View style={{ flex: stackFields ? undefined : 1 }}>
                <Field
                  label="Số tín chỉ *"
                  value={draft.credits}
                  onChangeText={(value) => updateDraft('credits', value)}
                  placeholder="3"
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: stackFields ? undefined : 1 }}>
                <Field
                  label="Tiết lý thuyết"
                  value={draft.theoryPeriods}
                  onChangeText={(value) => updateDraft('theoryPeriods', value)}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: stackFields ? undefined : 1 }}>
                <Field
                  label="Tiết thực hành"
                  value={draft.practicePeriods}
                  onChangeText={(value) => updateDraft('practicePeriods', value)}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: draft.isConditional }}
              onPress={() => updateDraft('isConditional', !draft.isConditional)}
              style={[styles.row, { justifyContent: 'flex-start', minHeight: 40 }]}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: draft.isConditional ? colors.primary : colors.lineInput,
                  backgroundColor: draft.isConditional ? colors.primary : colors.card,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                {draft.isConditional ? <Feather name="check" size={13} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.label}>Môn điều kiện (*)</Text>
            </Pressable>
            <Field
              label="Môn tiên quyết/song hành (không bắt buộc)"
              value={draft.prerequisites}
              onChangeText={(value) => updateDraft('prerequisites', value)}
              placeholder="Ví dụ: CS101(a), MA102(b), PH103(c)"
              multiline
            />
            <Text style={styles.small}>
              Ký hiệu: (a) học trước · (b) tiên quyết · (c) song hành. Có thể để trống.
            </Text>
            {mode === 'create' ? (
              <Button title="Thêm môn vào danh sách" secondary onPress={addCourseToDraft} />
            ) : null}
          </Card>

          {mode === 'create' ? (
            <Card>
              <View style={styles.row}>
                <Text style={styles.heading}>Danh sách môn đã nhập</Text>
                <Text style={styles.small}>{courses.length} môn</Text>
              </View>
              {courses.length === 0 ? (
                <Text style={styles.small}>
                  Các môn bạn thêm sẽ hiện ở đây để kiểm tra trước khi lưu.
                </Text>
              ) : (
                courses.map((item, index) => (
                  <View
                    key={`${item.subjectCode}-${index}`}
                    style={{
                      borderTopWidth: index === 0 ? 0 : 1,
                      borderTopColor: colors.lineSubtle,
                      paddingTop: index === 0 ? 0 : 10,
                      gap: 4,
                    }}
                  >
                    <View style={styles.row}>
                      <Text style={[styles.heading, { flex: 1 }]}>{item.name}</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Xóa môn ${item.name}`}
                        onPress={() =>
                          setCourses((current) =>
                            current.filter((_, courseIndex) => courseIndex !== index)
                          )
                        }
                      >
                        <Text style={{ color: colors.red, fontWeight: '600', fontSize: 13 }}>
                          Xóa
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={styles.small}>
                      HK {item.semesterOrder} · {item.subjectCode} · {item.credits} TC ·{' '}
                      {item.groupType === 'ELECTIVE' ? 'Tự chọn' : 'Bắt buộc'}
                    </Text>
                  </View>
                ))
              )}
            </Card>
          ) : null}

          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <Button
            title={
              mode === 'create'
                ? 'Lưu niên giám'
                : mode === 'edit'
                  ? 'Lưu thay đổi'
                  : 'Thêm môn học'
            }
            onPress={() => void save()}
            loading={saving}
          />
          <Button title="Hủy" variant="outline" onPress={onClose} disabled={saving} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
