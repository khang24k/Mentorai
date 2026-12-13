import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import axios from 'axios';
import { Pressable, Text, TextInput, View } from 'react-native';
import api, { errorMessage } from '../../api/client';
import type {
  AcademicSemester,
  CurriculumCourseItem,
  CurriculumData,
  CurriculumGroupType,
  PrerequisiteViolation,
} from '../../types';
import {
  Badge,
  Button,
  Card,
  Field,
  ModalSheet,
  SegmentedControl,
  colors,
  styles,
} from '../../ui';
import { normalizeSearchText } from '../../utils/dates';

type FlattenedCurriculumCourse = {
  course: CurriculumCourseItem;
  semesterOrder: number;
  semesterName: string;
  groupName: string;
  groupType: CurriculumGroupType;
};

type Props = {
  visible: boolean;
  semester: AcademicSemester | null;
  curriculum: CurriculumData | null;
  allSemesters: AcademicSemester[];
  onClose: () => void;
  onEnrolled: () => Promise<void> | void;
};

export function CoursePickerModal({
  visible,
  semester,
  curriculum,
  allSemesters,
  onClose,
  onEnrolled,
}: Props) {
  const [mode, setMode] = useState<'curriculum' | 'custom'>('curriculum');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [customSubjectCode, setCustomSubjectCode] = useState('');
  const [customName, setCustomName] = useState('');
  const [customCredits, setCustomCredits] = useState('3');
  const [customTheory, setCustomTheory] = useState('30');
  const [customPractice, setCustomPractice] = useState('0');
  const [customConditional, setCustomConditional] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [violations, setViolations] = useState<PrerequisiteViolation[]>([]);
  const [pendingCourses, setPendingCourses] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    if (!visible) return;
    setMode(curriculum ? 'curriculum' : 'custom');
    setSearchQuery('');
    setSelectedIds(new Set());
    setCustomSubjectCode('');
    setCustomName('');
    setCustomCredits('3');
    setCustomTheory('30');
    setCustomPractice('0');
    setCustomConditional(false);
    setError('');
    setViolations([]);
    setPendingCourses([]);
  }, [visible, curriculum, semester?.id]);

  const enrollmentStatusMap = useMemo(() => {
    const map = new Map<
      string,
      { inCurrentSemester: boolean; otherSemesters: string[]; isPassed: boolean }
    >();
    if (!semester) return map;

    for (const sem of allSemesters) {
      for (const c of sem.courses || []) {
        if (!c.curriculumCourseId) continue;
        const entry = map.get(c.curriculumCourseId) || {
          inCurrentSemester: false,
          otherSemesters: [],
          isPassed: false,
        };
        if (sem.id === semester.id) {
          entry.inCurrentSemester = true;
        } else {
          entry.otherSemesters.push(sem.name);
        }
        if (c.isPass || c.status === 'PASSED') {
          entry.isPassed = true;
        }
        map.set(c.curriculumCourseId, entry);
      }
    }
    return map;
  }, [allSemesters, semester]);

  const allCurriculumCourses = useMemo<FlattenedCurriculumCourse[]>(() => {
    if (!curriculum) return [];
    const list: FlattenedCurriculumCourse[] = [];
    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        for (const course of grp.courses) {
          list.push({
            course,
            semesterOrder: sem.semesterOrder,
            semesterName: sem.name,
            groupName: grp.name,
            groupType: grp.groupType,
          });
        }
      }
    }
    return list;
  }, [curriculum]);

  const normalizedQuery = normalizeSearchText(searchQuery);

  const matchesSearch = useCallback(
    (item: FlattenedCurriculumCourse) => {
      if (!normalizedQuery) return true;
      const haystack = normalizeSearchText(
        `${item.course.subjectCode} ${item.course.courseCode || ''} ${item.course.name} ${item.groupName}`
      );
      return haystack.includes(normalizedQuery);
    },
    [normalizedQuery]
  );

  const recommendedCurriculumSemester = useMemo(
    () =>
      semester
        ? (curriculum?.semesters.find((sem) => sem.semesterOrder === semester.termOrder) ?? null)
        : null,
    [curriculum, semester]
  );

  const recommendedCourses = useMemo(
    () =>
      semester
        ? allCurriculumCourses.filter(
            (item) => item.semesterOrder === semester.termOrder && matchesSearch(item)
          )
        : [],
    [allCurriculumCourses, semester, matchesSearch]
  );

  const { recommendedGroupSections, recommendedCreditSummary } = useMemo(() => {
    if (!recommendedCurriculumSemester) {
      return {
        recommendedGroupSections: [] as Array<{
          id: string;
          name: string;
          groupType: CurriculumGroupType;
          requiredCredits: number;
          activeCredits: number;
          conditionalCredits: number;
          enrolledOrSelectedCondCredits: number;
          listedTotalCredits: number;
          filteredItems: FlattenedCurriculumCourse[];
        }>,
        recommendedCreditSummary: {
          hasCompulsory: false,
          compulsoryRequired: 0,
          compulsoryActive: 0,
          compulsoryConditional: 0,
          hasElective: false,
          electiveRequired: 0,
          electiveActive: 0,
        },
      };
    }

    let hasCompulsory = false;
    let compulsoryRequired = 0;
    let compulsoryActive = 0;
    let compulsoryConditional = 0;
    let hasElective = false;
    let electiveRequired = 0;
    let electiveActive = 0;

    const sections = recommendedCurriculumSemester.groups
      .map((grp) => {
        let enrolledNonCondCredits = 0;
        let selectedNonCondCredits = 0;
        let conditionalCredits = 0;
        let enrolledOrSelectedCondCredits = 0;
        let listedTotalCredits = 0;

        for (const course of grp.courses) {
          listedTotalCredits += course.credits;
          const inCurrent = Boolean(enrollmentStatusMap.get(course.id)?.inCurrentSemester);
          const isSelected = selectedIds.has(course.id);

          if (course.isConditional) {
            conditionalCredits += course.credits;
            if (inCurrent || isSelected) {
              enrolledOrSelectedCondCredits += course.credits;
            }
          } else {
            if (inCurrent) {
              enrolledNonCondCredits += course.credits;
            } else if (isSelected) {
              selectedNonCondCredits += course.credits;
            }
          }
        }

        const activeCredits = enrolledNonCondCredits + selectedNonCondCredits;

        if (grp.groupType === 'ELECTIVE') {
          hasElective = true;
          electiveRequired += grp.requiredCredits;
          electiveActive += activeCredits;
        } else {
          hasCompulsory = true;
          compulsoryRequired += grp.requiredCredits;
          compulsoryActive += activeCredits;
          compulsoryConditional += conditionalCredits;
        }

        const filteredItems: FlattenedCurriculumCourse[] = grp.courses
          .map((course) => ({
            course,
            semesterOrder: recommendedCurriculumSemester.semesterOrder,
            semesterName: recommendedCurriculumSemester.name,
            groupName: grp.name,
            groupType: grp.groupType,
          }))
          .filter(matchesSearch);

        return {
          id: grp.id,
          name: grp.name,
          groupType: grp.groupType,
          requiredCredits: grp.requiredCredits,
          activeCredits,
          conditionalCredits,
          enrolledOrSelectedCondCredits,
          listedTotalCredits,
          filteredItems,
        };
      })
      .filter((sec) => sec.filteredItems.length > 0);

    return {
      recommendedGroupSections: sections,
      recommendedCreditSummary: {
        hasCompulsory,
        compulsoryRequired,
        compulsoryActive,
        compulsoryConditional,
        hasElective,
        electiveRequired,
        electiveActive,
      },
    };
  }, [recommendedCurriculumSemester, enrollmentStatusMap, selectedIds, matchesSearch]);

  const otherCourses = useMemo(
    () =>
      semester
        ? allCurriculumCourses.filter(
            (item) => item.semesterOrder !== semester.termOrder && matchesSearch(item)
          )
        : [],
    [allCurriculumCourses, semester, matchesSearch]
  );

  const selectedCreditBreakdown = useMemo(() => {
    let total = 0;
    let compulsory = 0;
    let elective = 0;
    for (const item of allCurriculumCourses) {
      if (selectedIds.has(item.course.id)) {
        total += item.course.credits;
        if (item.groupType === 'ELECTIVE') {
          elective += item.course.credits;
        } else {
          compulsory += item.course.credits;
        }
      }
    }
    return { total, compulsory, elective };
  }, [allCurriculumCourses, selectedIds]);

  if (!semester) return null;

  const toggleSelect = (courseId: string) => {
    setViolations([]);
    setPendingCourses([]);
    setError('');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  };

  const selectAllRecommended = () => {
    setViolations([]);
    setPendingCourses([]);
    setError('');
    const selectable = recommendedCourses.filter(
      (item) => !enrollmentStatusMap.get(item.course.id)?.inCurrentSemester
    );
    setSelectedIds((prev) => {
      const next = new Set(prev);
      selectable.forEach((item) => {
        const status = enrollmentStatusMap.get(item.course.id);
        if (!status?.isPassed && !(status && status.otherSemesters.length > 0)) {
          next.add(item.course.id);
        }
      });
      if (next.size === prev.size) {
        selectable.forEach((item) => next.add(item.course.id));
      }
      return next;
    });
  };

  const executeEnroll = async (
    coursesPayload: Array<Record<string, unknown>>,
    ignorePrerequisites = false
  ) => {
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/academic/semesters/${semester.id}/courses`, {
        courses: coursesPayload,
        ignorePrerequisites,
      });
      await onEnrolled();
      onClose();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const errBody = err.response?.data?.error as
          | { code?: string; details?: { violations?: PrerequisiteViolation[] } }
          | undefined;
        if (
          errBody?.code === 'ERR_ACAD_PREREQ_FAILED' &&
          Array.isArray(errBody.details?.violations) &&
          errBody.details.violations.length > 0
        ) {
          setViolations(errBody.details.violations);
          setPendingCourses(coursesPayload);
          return;
        }
      }
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnrollSelected = () => {
    if (selectedIds.size === 0) return;
    const payload = Array.from(selectedIds).map((id) => ({ curriculumCourseId: id }));
    void executeEnroll(payload, false);
  };

  const handleEnrollCustom = () => {
    if (!customName.trim()) {
      setError('Vui lòng nhập tên môn học.');
      return;
    }
    const payload = [
      {
        subjectCode: customSubjectCode.trim() || undefined,
        name: customName.trim(),
        credits: Math.max(0, Number(customCredits || 0)),
        theoryPeriods: Math.max(0, Number(customTheory || 0)),
        practicePeriods: Math.max(0, Number(customPractice || 0)),
        isConditional: customConditional,
      },
    ];
    void executeEnroll(payload, false);
  };

  const renderCourseItem = (item: FlattenedCurriculumCourse) => {
    const status = enrollmentStatusMap.get(item.course.id);
    const inCurrent = Boolean(status?.inCurrentSemester);
    const selected = selectedIds.has(item.course.id);

    return (
      <Pressable
        key={item.course.id}
        disabled={inCurrent}
        onPress={() => toggleSelect(item.course.id)}
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 10,
          padding: 12,
          borderRadius: 13,
          borderWidth: 1,
          borderColor: selected ? colors.primary : colors.line,
          backgroundColor: inCurrent
            ? colors.surface
            : selected
              ? colors.skySoft
              : colors.card,
          opacity: inCurrent ? 0.65 : 1,
        }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: inCurrent || selected ? colors.primary : colors.lineInput,
            backgroundColor: inCurrent || selected ? colors.primary : colors.card,
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 2,
          }}
        >
          {inCurrent || selected ? <Feather name="check" size={13} color="#FFFFFF" /> : null}
        </View>

        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            <Badge label={item.course.subjectCode} tone="slate" mono />
            <Badge
              label={item.groupType === 'ELECTIVE' ? 'Tự chọn' : 'Bắt buộc'}
              tone={item.groupType === 'ELECTIVE' ? 'violet' : 'sky'}
            />
            {inCurrent ? <Badge label="Đã có trong kỳ" tone="green" /> : null}
            {!inCurrent && status?.isPassed ? <Badge label="Đã đạt" tone="green" /> : null}
            {!inCurrent && status && status.otherSemesters.length > 0 ? (
              <Badge label={`Ở ${status.otherSemesters[0]}`} tone="amber" />
            ) : null}
          </View>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>
            {item.course.name}
          </Text>
          <Text style={styles.small}>
            {item.course.credits} tín chỉ · {item.semesterName} · {item.groupName}
          </Text>
          {item.course.prerequisiteExpression ? (
            <Text style={[styles.small, { color: colors.amber }]}>
              Điều kiện: {item.course.prerequisiteExpression}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  const modalFooter =
    mode === 'curriculum' && curriculum ? (
      <View style={{ gap: 8 }}>
        {selectedIds.size > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Badge
              label={`Bắt buộc: ${selectedCreditBreakdown.compulsory} TC`}
              tone="sky"
              mono
            />
            <Badge
              label={`Tự chọn: ${selectedCreditBreakdown.elective} TC`}
              tone="violet"
              mono
            />
          </View>
        ) : null}
        <Button
          title={`Thêm ${selectedIds.size} môn (${selectedCreditBreakdown.total} tín chỉ)`}
          disabled={selectedIds.size === 0}
          loading={submitting}
          onPress={handleEnrollSelected}
        />
      </View>
    ) : mode === 'custom' ? (
      <Button
        title="Thêm môn vào học kỳ"
        loading={submitting}
        onPress={handleEnrollCustom}
      />
    ) : undefined;

  return (
    <ModalSheet
      visible={visible}
      title={`Thêm môn vào ${semester.name}`}
      subtitle={`Học kỳ thứ ${semester.termOrder} · chọn từ niên giám hoặc nhập môn ngoài.`}
      onClose={onClose}
      footer={modalFooter}
    >
      <SegmentedControl
        items={[
          { id: 'curriculum', label: 'Từ niên giám', icon: 'book-open' },
          { id: 'custom', label: 'Nhập môn ngoài', icon: 'plus-circle' },
        ]}
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError('');
          setViolations([]);
        }}
      />

      {violations.length > 0 ? (
        <Card style={{ backgroundColor: colors.amberSoft, borderColor: colors.amberBorder }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="alert-triangle" size={17} color={colors.amber} />
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.amber }}>
              Cảnh báo điều kiện tiên quyết
            </Text>
          </View>
          {violations.map((v, idx) => (
            <Text key={`${v.courseSubjectCode}-${idx}`} style={{ fontSize: 12, color: colors.inkBody, lineHeight: 18 }}>
              • {v.courseName}: chưa thỏa {v.typeLabel} ({v.requiredSubjectCode} – {v.requiredCourseName})
            </Text>
          ))}
          <Button
            title="Vẫn đăng ký bỏ qua điều kiện"
            size="sm"
            loading={submitting}
            onPress={() => void executeEnroll(pendingCourses, true)}
          />
        </Card>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {mode === 'curriculum' ? (
        !curriculum ? (
          <Card>
            <Text style={styles.heading}>Chưa có Niên giám đào tạo</Text>
            <Text style={styles.small}>
              Bạn chưa thiết lập niên giám. Có thể chuyển sang tab &ldquo;Nhập môn ngoài&rdquo; hoặc áp dụng mẫu niên giám trước.
            </Text>
          </Card>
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
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tìm mã môn hoặc tên môn..."
                placeholderTextColor={colors.placeholder}
                style={{ flex: 1, fontSize: 13, color: colors.ink }}
              />
            </View>

            <View style={{ gap: 8 }}>
              <View style={styles.row}>
                <Text style={styles.heading}>
                  Đề xuất cho kỳ {semester.termOrder} ({recommendedCourses.length})
                </Text>
                {recommendedCourses.length > 0 ? (
                  <Pressable onPress={selectAllRecommended}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>
                      Chọn tất cả đề xuất
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {recommendedCurriculumSemester &&
              (recommendedCreditSummary.hasCompulsory || recommendedCreditSummary.hasElective) ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {recommendedCreditSummary.hasCompulsory ? (
                    <Badge
                      label={
                        recommendedCreditSummary.compulsoryConditional > 0
                          ? `Bắt buộc: ${recommendedCreditSummary.compulsoryActive}/${recommendedCreditSummary.compulsoryRequired} TC (+${recommendedCreditSummary.compulsoryConditional} ĐK)`
                          : `Bắt buộc: ${recommendedCreditSummary.compulsoryActive}/${recommendedCreditSummary.compulsoryRequired} TC`
                      }
                      tone="sky"
                      mono
                    />
                  ) : null}
                  {recommendedCreditSummary.hasElective ? (
                    <Badge
                      label={
                        recommendedCreditSummary.electiveRequired > 0
                          ? `Tự chọn: ${recommendedCreditSummary.electiveActive}/${recommendedCreditSummary.electiveRequired} TC`
                          : `Tự chọn: ${recommendedCreditSummary.electiveActive} TC`
                      }
                      tone={
                        recommendedCreditSummary.electiveRequired > 0 &&
                        recommendedCreditSummary.electiveActive >=
                          recommendedCreditSummary.electiveRequired
                          ? 'green'
                          : 'violet'
                      }
                      mono
                    />
                  ) : null}
                </View>
              ) : null}
              {recommendedCourses.length === 0 ? (
                <Text style={styles.small}>Không có môn đề xuất khớp bộ lọc.</Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {recommendedGroupSections.map((group) => {
                    const isElective = group.groupType === 'ELECTIVE';
                    const electiveMet =
                      isElective &&
                      group.requiredCredits > 0 &&
                      group.activeCredits >= group.requiredCredits;
                    const creditLabel = isElective
                      ? group.requiredCredits > 0
                        ? `${group.activeCredits}/${group.requiredCredits} TC tự chọn`
                        : `${group.activeCredits} TC tự chọn`
                      : group.requiredCredits > 0
                        ? `${group.activeCredits}/${group.requiredCredits} TC bắt buộc${
                            group.conditionalCredits > 0
                              ? ` · ${group.enrolledOrSelectedCondCredits}/${group.conditionalCredits} TC (*)`
                              : ''
                          }`
                        : `${group.enrolledOrSelectedCondCredits}/${group.listedTotalCredits} TC ĐK (*)`;

                    return (
                      <Card key={group.id} style={{ backgroundColor: colors.surface, gap: 8 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                          }}
                        >
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              gap: 6,
                              flex: 1,
                            }}
                          >
                            <Badge
                              label={isElective ? 'Tự chọn' : 'Bắt buộc'}
                              tone={isElective ? 'violet' : 'sky'}
                            />
                            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>
                              {group.name}
                            </Text>
                          </View>
                          <Badge
                            label={creditLabel}
                            tone={isElective ? (electiveMet ? 'green' : 'violet') : 'sky'}
                            mono
                          />
                        </View>
                        {group.filteredItems.map(renderCourseItem)}
                      </Card>
                    );
                  })}
                </View>
              )}
            </View>

            {otherCourses.length > 0 ? (
              <View style={{ gap: 8, marginTop: 4 }}>
                <Text style={styles.heading}>Các kỳ khác trong niên giám ({otherCourses.length})</Text>
                {otherCourses.map(renderCourseItem)}
              </View>
            ) : null}
          </>
        )
      ) : (
        <Card>
          <Field
            label="Mã môn học"
            value={customSubjectCode}
            onChangeText={setCustomSubjectCode}
            placeholder="VD: INT101"
            autoCapitalize="characters"
          />
          <Field
            label="Tên môn học *"
            value={customName}
            onChangeText={setCustomName}
            placeholder="Nhập tên môn học"
            autoCapitalize="sentences"
          />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Tín chỉ"
                value={customCredits}
                onChangeText={setCustomCredits}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Tiết LT"
                value={customTheory}
                onChangeText={setCustomTheory}
                keyboardType="number-pad"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Tiết TH"
                value={customPractice}
                onChangeText={setCustomPractice}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <Pressable
            onPress={() => setCustomConditional((v) => !v)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: customConditional ? colors.primary : colors.lineInput,
                backgroundColor: customConditional ? colors.primary : colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {customConditional ? <Feather name="check" size={13} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.label}>Môn điều kiện (*)</Text>
          </Pressable>
        </Card>
      )}
    </ModalSheet>
  );
}
