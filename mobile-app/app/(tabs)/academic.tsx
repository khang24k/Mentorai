import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Feather } from '@expo/vector-icons';
import { Href, router, useFocusEffect } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CurriculumCourse, CurriculumEntryModal } from '../../src/academic/CurriculumEntryModal';
import api, { errorMessage } from '../../src/api/client';
import { CoursePickerModal } from '../../src/components/academic/CoursePickerModal';
import { CurriculumTemplateModal } from '../../src/components/academic/CurriculumTemplateModal';
import { SemesterFormModal } from '../../src/components/academic/SemesterFormModal';
import type {
  AcademicCourse,
  AcademicSemester,
  AcademicSemesterCourseSummary,
  CurriculumData,
  CurriculumGroupType,
  CurriculumPrerequisiteItem,
  CurriculumProgressData,
  CurriculumSemesterItem,
  CurriculumTemplateSummary,
} from '../../src/types';
import {
  Badge,
  Button,
  Card,
  EmptyBox,
  FilterChip,
  Page,
  SegmentedControl,
  Title,
  colors,
  styles,
} from '../../src/ui';
import { normalizeSearchText } from '../../src/utils/dates';

type AcademicTab = 'subjects' | 'semesters' | 'curriculum';
type SubjectSortOption =
  | 'semester_desc'
  | 'semester_asc'
  | 'name_asc'
  | 'credits_desc'
  | 'score_desc'
  | 'code_asc';
type EntryMode = 'create' | 'add' | 'edit';

const COURSE_STATUS_BADGE: Record<
  string,
  { label: string; tone: 'slate' | 'sky' | 'green' | 'red' }
> = {
  PLANNED: { label: 'Dự kiến', tone: 'slate' },
  IN_PROGRESS: { label: 'Đang học', tone: 'sky' },
  PASSED: { label: 'Đạt', tone: 'green' },
  FAILED: { label: 'Chưa đạt', tone: 'red' },
  WITHDRAWN: { label: 'Đã rút', tone: 'slate' },
};

const SEMESTER_STATUS_BADGE: Record<
  AcademicSemester['status'],
  { label: string; tone: 'indigo' | 'sky' | 'green' }
> = {
  PLANNED: { label: 'Dự kiến', tone: 'indigo' },
  ONGOING: { label: 'Đang học', tone: 'sky' },
  COMPLETED: { label: 'Hoàn thành', tone: 'green' },
};

const SORT_OPTIONS: Array<{ id: SubjectSortOption; label: string }> = [
  { id: 'semester_desc', label: 'Kỳ mới nhất' },
  { id: 'semester_asc', label: 'Kỳ cũ nhất' },
  { id: 'name_asc', label: 'Tên A–Z' },
  { id: 'credits_desc', label: 'Tín chỉ cao' },
  { id: 'score_desc', label: 'Điểm cao' },
  { id: 'code_asc', label: 'Mã môn' },
];

const PREREQ_TYPE_LABELS: Record<string, string> = {
  PREVIOUS: 'Học trước (a)',
  PREREQUISITE: 'Tiên quyết (b)',
  COREQUISITE: 'Song hành (c)',
};

const resolvePrereqFlag = (prereq: CurriculumPrerequisiteItem): 'a' | 'b' | 'c' =>
  prereq.flag ||
  (prereq.type === 'PREREQUISITE' ? 'b' : prereq.type === 'COREQUISITE' ? 'c' : 'a');

function compareCourses(a: AcademicCourse, b: AcademicCourse, sortBy: SubjectSortOption): number {
  const orderA = a.semester?.termOrder ?? 0;
  const orderB = b.semester?.termOrder ?? 0;
  switch (sortBy) {
    case 'semester_desc':
      return orderB !== orderA ? orderB - orderA : a.name.localeCompare(b.name, 'vi');
    case 'semester_asc':
      return orderA !== orderB ? orderA - orderB : a.name.localeCompare(b.name, 'vi');
    case 'name_asc':
      return a.name.localeCompare(b.name, 'vi');
    case 'credits_desc':
      return b.credits !== a.credits ? b.credits - a.credits : a.name.localeCompare(b.name, 'vi');
    case 'score_desc': {
      const sa = a.finalScore10;
      const sb = b.finalScore10;
      if (sa == null && sb == null) return a.name.localeCompare(b.name, 'vi');
      if (sa == null) return 1;
      if (sb == null) return -1;
      return sb !== sa ? sb - sa : a.name.localeCompare(b.name, 'vi');
    }
    case 'code_asc': {
      const ca = a.subjectCode?.trim() || '';
      const cb = b.subjectCode?.trim() || '';
      if (!ca && !cb) return a.name.localeCompare(b.name, 'vi');
      if (!ca) return 1;
      if (!cb) return -1;
      const cmp = ca.localeCompare(cb, 'vi');
      return cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'vi');
    }
  }
}

export default function AcademicScreen() {
  const [activeTab, setActiveTab] = useState<AcademicTab>('subjects');
  const [courses, setCourses] = useState<AcademicCourse[]>([]);
  const [semesters, setSemesters] = useState<AcademicSemester[]>([]);
  const [progress, setProgress] = useState<CurriculumProgressData['overview'] | null>(null);
  const [curriculum, setCurriculum] = useState<CurriculumData | null>(null);
  const [templates, setTemplates] = useState<CurriculumTemplateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Subjects filters
  const [subjectSearch, setSubjectSearch] = useState('');
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState('');
  const [sortBy, setSortBy] = useState<SubjectSortOption>('semester_desc');
  const hasInitializedSemesterFilterRef = useRef(false);

  // Semester planner state
  const [expandedSemesters, setExpandedSemesters] = useState<Set<string>>(new Set());
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);
  const [editingSemester, setEditingSemester] = useState<AcademicSemester | null>(null);
  const [pickerSemester, setPickerSemester] = useState<AcademicSemester | null>(null);

  // Curriculum state
  const [expandedCurrSemesters, setExpandedCurrSemesters] = useState<Set<string>>(new Set());
  const [entryMode, setEntryMode] = useState<EntryMode | null>(null);
  const [editingCourse, setEditingCourse] = useState<CurriculumCourse | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [highlightedCourseId, setHighlightedCourseId] = useState<string | null>(null);
  const [pendingJumpCourseId, setPendingJumpCourseId] = useState<string | null>(null);
  const [jumpNotice, setJumpNotice] = useState<string | null>(null);

  const pageScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const semCardYRef = useRef(new Map<string, number>());
  const semBodyYRef = useRef(new Map<string, number>());
  const groupYRef = useRef(new Map<string, number>());
  const courseYRef = useRef(new Map<string, { groupId: string; y: number }>());
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [courseRes, semesterRes, progressRes, curriculumRes, templateRes] =
        await Promise.allSettled([
          api.get<AcademicCourse[]>('/academic/courses'),
          api.get<AcademicSemester[]>('/academic/semesters'),
          api.get<CurriculumProgressData>('/academic/curriculum/progress'),
          api.get<CurriculumData | null>('/academic/curriculum'),
          api.get<CurriculumTemplateSummary[]>('/academic/curriculum/templates'),
        ]);

      const errs: string[] = [];
      if (courseRes.status === 'fulfilled') {
        setCourses(Array.isArray(courseRes.value?.data) ? courseRes.value.data : []);
      } else {
        errs.push(errorMessage(courseRes.reason));
      }

      if (semesterRes.status === 'fulfilled') {
        const list = Array.isArray(semesterRes.value?.data) ? semesterRes.value.data : [];
        setSemesters(list);
        setExpandedSemesters((prev) =>
          prev.size === 0 && list.length > 0 ? new Set([list[0].id]) : prev
        );
      } else {
        errs.push(errorMessage(semesterRes.reason));
      }

      if (progressRes.status === 'fulfilled') {
        setProgress(progressRes.value?.data?.overview || null);
      }
      if (curriculumRes.status === 'fulfilled') {
        const curr = curriculumRes.value?.data || null;
        setCurriculum(curr);
        if (curr?.semesters?.length) {
          setExpandedCurrSemesters((prev) =>
            prev.size === 0 ? new Set([curr.semesters[0].id]) : prev
          );
        }
      }
      if (templateRes.status === 'fulfilled') {
        setTemplates(Array.isArray(templateRes.value?.data) ? templateRes.value.data : []);
      }

      if (errs.length > 0) setError(errs.join(' '));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
    }, [load])
  );

  // --- Subjects tab derived ---
  const sortedSemesters = useMemo(
    () => [...semesters].sort((a, b) => a.termOrder - b.termOrder),
    [semesters]
  );

  const defaultSemesterId = useMemo(
    () => sortedSemesters.find((s) => s.termOrder === 1)?.id ?? sortedSemesters[0]?.id ?? '',
    [sortedSemesters]
  );

  useEffect(() => {
    if (!hasInitializedSemesterFilterRef.current && defaultSemesterId) {
      hasInitializedSemesterFilterRef.current = true;
      setSelectedSemesterFilter(defaultSemesterId);
    }
  }, [defaultSemesterId]);

  const courseLocationMap = useMemo(() => {
    type CourseLocation = {
      courseId: string;
      semesterId: string;
      groupId: string;
      semesterOrder: number;
      subjectCode: string;
      name: string;
    };
    const byId = new Map<string, CourseLocation>();
    const byCode = new Map<string, CourseLocation>();

    if (!curriculum) return { byId, byCode };

    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        for (const c of grp.courses) {
          const info: CourseLocation = {
            courseId: c.id,
            semesterId: sem.id,
            groupId: grp.id,
            semesterOrder: sem.semesterOrder,
            subjectCode: c.subjectCode,
            name: c.name,
          };
          byId.set(c.id, info);
          const normalizedCode = c.subjectCode?.trim().toLowerCase();
          if (normalizedCode) {
            byCode.set(normalizedCode, info);
          }
        }
      }
    }

    return { byId, byCode };
  }, [curriculum]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingJumpCourseId || activeTab !== 'curriculum') return;
    const loc = courseLocationMap.byId.get(pendingJumpCourseId);
    if (!loc) return;

    const timer = setTimeout(() => {
      const semY = semCardYRef.current.get(loc.semesterId) ?? 0;
      const bodyY = semBodyYRef.current.get(loc.semesterId) ?? 0;
      const grpY = groupYRef.current.get(loc.groupId) ?? 0;
      const cEntry = courseYRef.current.get(loc.courseId);
      const targetY = Math.max(0, semY + bodyY + grpY + (cEntry?.y ?? 0) - 16);

      pageScrollRef.current?.scrollTo({ y: targetY, animated: true });
      setHighlightedCourseId(loc.courseId);
      setPendingJumpCourseId(null);

      if (highlightTimerRef.current !== null) {
        clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedCourseId(null);
      }, 2400);
    }, 120);

    return () => clearTimeout(timer);
  }, [activeTab, courseLocationMap, expandedCurrSemesters, pendingJumpCourseId]);

  const handleJumpToPrerequisite = (prereq: CurriculumPrerequisiteItem) => {
    const rawCode = (prereq.requiredSubjectCode || prereq.subjectCode || '').trim();
    const target =
      (prereq.requiredCourseId && courseLocationMap.byId.get(prereq.requiredCourseId)) ||
      (rawCode ? courseLocationMap.byCode.get(rawCode.toLowerCase()) : undefined);

    const typeLabel = PREREQ_TYPE_LABELS[prereq.type] || 'Điều kiện';

    if (!target) {
      Alert.alert(
        'Học phần điều kiện',
        `${prereq.requiredCourseName || rawCode || 'Học phần'} (${typeLabel}) chưa có trong danh sách niên giám hiện tại.`
      );
      return;
    }

    setExpandedCurrSemesters((prev) => {
      const next = new Set(prev);
      next.add(target.semesterId);
      return next;
    });
    setJumpNotice(`Đã chuyển tới: ${target.subjectCode} · ${target.name} (${typeLabel})`);
    setPendingJumpCourseId(target.courseId);
  };

  const normalizedSubjectQuery = normalizeSearchText(subjectSearch);

  const filteredCourses = useMemo(() => {
    const matched = courses.filter((course) => {
      const semId = course.semesterId || course.semester?.id || '';
      if (selectedSemesterFilter && semId !== selectedSemesterFilter) return false;
      if (normalizedSubjectQuery) {
        const haystack = normalizeSearchText(
          `${course.name} ${course.subjectCode || ''} ${course.classCode || ''} ${course.semester?.name || ''} ${course.instructorName || ''}`
        );
        if (!haystack.includes(normalizedSubjectQuery)) return false;
      }
      return true;
    });
    return [...matched].sort((a, b) => compareCourses(a, b, sortBy));
  }, [courses, selectedSemesterFilter, normalizedSubjectQuery, sortBy]);

  const filteredCredits = useMemo(
    () => filteredCourses.reduce((sum, c) => sum + (c.credits || 0), 0),
    [filteredCourses]
  );

  // --- Semester Planner derived ---
  const nextTermOrder = useMemo(
    () => sortedSemesters.reduce((max, s) => Math.max(max, s.termOrder), 0) + 1,
    [sortedSemesters]
  );

  const semesterStats = useMemo(() => {
    let totalCourses = 0;
    let totalCredits = 0;
    for (const sem of sortedSemesters) {
      totalCourses += sem.summary?.totalCourses ?? sem.courses?.length ?? 0;
      totalCredits += sem.summary?.displayCredits ?? 0;
    }
    return { totalSemesters: sortedSemesters.length, totalCourses, totalCredits };
  }, [sortedSemesters]);

  const curriculumGroupLookup = useMemo(() => {
    const byId = new Map<string, CurriculumGroupType>();
    const byCode = new Map<string, CurriculumGroupType>();
    if (!curriculum) return { byId, byCode };
    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        for (const c of grp.courses) {
          byId.set(c.id, grp.groupType);
          const code = c.subjectCode?.trim().toLowerCase();
          if (code) byCode.set(code, grp.groupType);
        }
      }
    }
    return { byId, byCode };
  }, [curriculum]);

  const resolveCourseBucket = (c: AcademicSemesterCourseSummary): CurriculumGroupType | 'OTHER' => {
    if (c.curriculumCourseId) {
      const t = curriculumGroupLookup.byId.get(c.curriculumCourseId);
      if (t) return t;
    }
    const code = c.subjectCode?.trim().toLowerCase();
    if (code) {
      const t = curriculumGroupLookup.byCode.get(code);
      if (t) return t;
    }
    return 'OTHER';
  };

  // --- Actions ---
  const toggleSemesterExpand = (id: string) => {
    setExpandedSemesters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCurrSemesterExpand = (id: string) => {
    setExpandedCurrSemesters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmDeleteSemester = (sem: AcademicSemester) => {
    Alert.alert('Xóa học kỳ?', `${sem.name} và các môn đã đăng ký trong kỳ này sẽ bị xóa.`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/academic/semesters/${sem.id}`);
            await load(true);
          } catch (err) {
            Alert.alert('Không xóa được học kỳ', errorMessage(err));
          }
        },
      },
    ]);
  };

  const confirmRemoveEnrolledCourse = (course: AcademicSemesterCourseSummary) => {
    Alert.alert('Gỡ môn khỏi học kỳ?', course.name, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/academic/courses/${course.id}`);
            await load(true);
          } catch (err) {
            Alert.alert('Không xóa được môn học', errorMessage(err));
          }
        },
      },
    ]);
  };

  const deleteCurriculumCourse = (course: CurriculumCourse) => {
    Alert.alert('Xóa môn khỏi niên giám?', `${course.subjectCode} · ${course.name}`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/academic/curriculum/courses/${course.id}`);
            await load(true);
          } catch (err) {
            Alert.alert('Không xóa được môn học', errorMessage(err));
          }
        },
      },
    ]);
  };

  const openEditCurriculumCourse = (
    course: CurriculumSemesterItem['groups'][number]['courses'][number],
    semester: CurriculumSemesterItem,
    group: CurriculumSemesterItem['groups'][number]
  ) => {
    setEditingCourse({
      id: course.id,
      subjectCode: course.subjectCode,
      courseCode: course.courseCode,
      name: course.name,
      credits: course.credits,
      theoryPeriods: course.theoryPeriods,
      practicePeriods: course.practicePeriods,
      isConditional: course.isConditional,
      prerequisiteExpression: course.prerequisiteExpression,
      prerequisites: course.prerequisites,
      semesterOrder: semester.semesterOrder,
      semesterName: semester.name,
      groupType: group.groupType,
      groupName: group.name,
      requiredGroupCredits: group.requiredCredits,
    });
    setEntryMode('edit');
  };

  const earnedCredits = Number(progress?.totalEarnedCredits || 0);
  const requiredCredits = Number(
    progress?.totalRequiredCredits || curriculum?.totalRequiredCredits || 0
  );
  const progressPercent =
    requiredCredits > 0 ? Math.min(100, Math.round((earnedCredits / requiredCredits) * 100)) : 0;

  return (
    <Page scrollRef={pageScrollRef} refreshing={refreshing} onRefresh={() => void load(true)}>
      <Title subtitle="Quản lý môn học, học kỳ và niên giám đào tạo.">Học tập</Title>

      <SegmentedControl
        items={[
          { id: 'subjects', label: `Môn học (${courses.length})` },
          { id: 'semesters', label: `Học kỳ (${semesters.length})` },
          { id: 'curriculum', label: 'Niên giám' },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {loading ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.small}>Đang tải dữ liệu học tập...</Text>
        </Card>
      ) : error ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Thử lại" size="sm" variant="secondary" onPress={() => void load(false)} />
        </Card>
      ) : activeTab === 'subjects' ? (
        <>
          {(courses.length > 0 || sortedSemesters.length > 0) ? (
            <Card style={{ gap: 10 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.lineInput,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  minHeight: 42,
                }}
              >
                <Feather name="search" size={16} color={colors.placeholder} />
                <TextInput
                  value={subjectSearch}
                  onChangeText={setSubjectSearch}
                  placeholder="Tìm theo tên môn, mã môn hoặc giảng viên..."
                  placeholderTextColor={colors.placeholder}
                  style={{ flex: 1, fontSize: 13, color: colors.ink }}
                />
                {subjectSearch ? (
                  <Pressable onPress={() => setSubjectSearch('')} hitSlop={8}>
                    <Feather name="x" size={16} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 7 }}
              >
                <FilterChip
                  label={`Tất cả kỳ (${courses.length})`}
                  selected={!selectedSemesterFilter}
                  onPress={() => setSelectedSemesterFilter('')}
                />
                {sortedSemesters.map((sem) => (
                  <FilterChip
                    key={sem.id}
                    label={`Kỳ ${sem.termOrder} · ${sem.name}`}
                    selected={selectedSemesterFilter === sem.id}
                    onPress={() => setSelectedSemesterFilter(sem.id)}
                  />
                ))}
              </ScrollView>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 7 }}
              >
                {SORT_OPTIONS.map((opt) => (
                  <FilterChip
                    key={opt.id}
                    label={opt.label}
                    selected={sortBy === opt.id}
                    onPress={() => setSortBy(opt.id)}
                  />
                ))}
              </ScrollView>

              <View style={styles.row}>
                <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                  Hiển thị <Text style={{ fontWeight: '700', color: colors.ink }}>{filteredCourses.length}</Text> / {courses.length} môn ·{' '}
                  <Text style={{ fontWeight: '700', color: colors.ink }}>{filteredCredits}</Text> tín chỉ
                </Text>
                {Boolean(subjectSearch.trim()) ||
                selectedSemesterFilter !== defaultSemesterId ||
                sortBy !== 'semester_desc' ? (
                  <Pressable
                    onPress={() => {
                      setSubjectSearch('');
                      setSelectedSemesterFilter(defaultSemesterId);
                      setSortBy('semester_desc');
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>
                      Đặt lại
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Card>
          ) : null}

          {courses.length === 0 ? (
            <EmptyBox
              icon="book-open"
              title="Chưa có môn học"
              description="Hãy tạo học kỳ và thêm môn học ở tab Học kỳ để quản lý điểm và tài liệu."
              actionTitle="Sang tab Học kỳ"
              onAction={() => setActiveTab('semesters')}
            />
          ) : filteredCourses.length === 0 ? (
            <EmptyBox
              icon="search"
              title="Không có môn học phù hợp"
              description="Không tìm thấy môn học nào khớp với học kỳ hoặc từ khóa đang chọn."
              actionTitle="Xem tất cả học kỳ"
              onAction={() => {
                setSubjectSearch('');
                setSelectedSemesterFilter('');
                setSortBy('semester_desc');
              }}
            />
          ) : (
            filteredCourses.map((course) => {
              const statusMeta = COURSE_STATUS_BADGE[course.status] || COURSE_STATUS_BADGE.PLANNED;
              return (
                <Pressable
                  key={course.id}
                  onPress={() => router.push(`/subject/${course.id}` as Href)}
                >
                  <Card style={{ gap: 8 }}>
                    <View style={[styles.row, { alignItems: 'flex-start' }]}>
                      <View style={{ flex: 1, gap: 6 }}>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          <Badge label={course.subjectCode || 'Chưa có mã'} tone="slate" mono />
                          {course.semester?.termOrder != null ? (
                            <Badge label={`Kỳ ${course.semester.termOrder}`} tone="sky" mono />
                          ) : null}
                          <Badge label={statusMeta.label} tone={statusMeta.tone} />
                        </View>
                        <Text style={styles.heading}>{course.name}</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                          {course.semester?.name ? (
                            <Text style={styles.small}>{course.semester.name}</Text>
                          ) : null}
                          {course.finalScore10 != null ? (
                            <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                              Điểm:{' '}
                              <Text style={{ fontWeight: '700', color: colors.ink }}>
                                {course.finalScore10}
                              </Text>
                              {course.letterGrade ? ` (${course.letterGrade})` : ''}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 8 }}>
                        <Badge label={`${course.credits} TC`} tone="sky" mono />
                        <Feather name="chevron-right" size={16} color={colors.muted} />
                      </View>
                    </View>
                  </Card>
                </Pressable>
              );
            })
          )}
        </>
      ) : activeTab === 'semesters' ? (
        <>
          <Card style={{ gap: 10 }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heading}>Kế hoạch theo học kỳ</Text>
                <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                  {semesterStats.totalSemesters} học kỳ · {semesterStats.totalCourses} môn ·{' '}
                  {semesterStats.totalCredits} tín chỉ
                </Text>
              </View>
              <Button
                title="Tạo kỳ"
                icon="plus"
                size="sm"
                onPress={() => {
                  setEditingSemester(null);
                  setSemesterModalOpen(true);
                }}
              />
            </View>
          </Card>

          {sortedSemesters.length === 0 ? (
            <EmptyBox
              icon="calendar"
              title="Chưa có học kỳ nào"
              description="Tạo học kỳ đầu tiên để sắp xếp các môn học và theo dõi GPA."
              actionTitle="Tạo học kỳ"
              onAction={() => {
                setEditingSemester(null);
                setSemesterModalOpen(true);
              }}
            />
          ) : (
            sortedSemesters.map((sem) => {
              const expanded = expandedSemesters.has(sem.id);
              const badge = SEMESTER_STATUS_BADGE[sem.status] || SEMESTER_STATUS_BADGE.PLANNED;
              const semCourses = sem.courses || [];

              const buckets: Record<CurriculumGroupType | 'OTHER', AcademicSemesterCourseSummary[]> = {
                COMPULSORY: [],
                ELECTIVE: [],
                OTHER: [],
              };
              for (const c of semCourses) {
                buckets[resolveCourseBucket(c)].push(c);
              }

              return (
                <Card key={sem.id} style={{ gap: 10 }}>
                  <Pressable onPress={() => toggleSemesterExpand(sem.id)} style={styles.row}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <Badge label={`Kỳ ${sem.termOrder}`} tone="sky" mono />
                        <Badge label={badge.label} tone={badge.tone} />
                        {sem.summary?.semesterGpa4 != null ? (
                          <Badge
                            label={`GPA ${sem.summary.semesterGpa4.toFixed(2)}`}
                            tone="green"
                            mono
                          />
                        ) : null}
                      </View>
                      <Text style={styles.heading}>{sem.name}</Text>
                      <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                        {sem.academicYear || 'Chưa đặt năm học'} · {semCourses.length} môn ·{' '}
                        {sem.summary?.displayCredits ?? 0} TC
                      </Text>
                    </View>
                    <Feather
                      name={expanded ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.muted}
                    />
                  </Pressable>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Thêm môn"
                        icon="plus"
                        size="sm"
                        variant="secondary"
                        onPress={() => setPickerSemester(sem)}
                      />
                    </View>
                    <Button
                      title="Sửa"
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        setEditingSemester(sem);
                        setSemesterModalOpen(true);
                      }}
                    />
                    <Button
                      title="Xóa"
                      size="sm"
                      variant="outline"
                      onPress={() => confirmDeleteSemester(sem)}
                    />
                  </View>

                  {expanded ? (
                    <View style={{ gap: 8, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.lineSubtle }}>
                      {semCourses.length === 0 ? (
                        <Text style={styles.small}>Chưa có môn nào trong học kỳ này.</Text>
                      ) : (
                        (['COMPULSORY', 'ELECTIVE', 'OTHER'] as const).map((bucketKey) => {
                          const list = buckets[bucketKey];
                          if (list.length === 0) return null;
                          const bucketTitle =
                            bucketKey === 'COMPULSORY'
                              ? 'Học phần bắt buộc'
                              : bucketKey === 'ELECTIVE'
                                ? 'Học phần tự chọn'
                                : 'Ngoài niên giám';
                          return (
                            <View key={bucketKey} style={{ gap: 6 }}>
                              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.inkSub }}>
                                {bucketTitle} ({list.length})
                              </Text>
                              {list.map((course) => {
                                const cMeta =
                                  COURSE_STATUS_BADGE[course.status] || COURSE_STATUS_BADGE.PLANNED;
                                return (
                                  <View
                                    key={course.id}
                                    style={{
                                      flexDirection: 'row',
                                      alignItems: 'center',
                                      gap: 8,
                                      padding: 10,
                                      borderRadius: 12,
                                      backgroundColor: colors.surface,
                                      borderWidth: 1,
                                      borderColor: colors.line,
                                    }}
                                  >
                                    <Pressable
                                      style={{ flex: 1, gap: 3 }}
                                      onPress={() => router.push(`/subject/${course.id}` as Href)}
                                    >
                                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>
                                        {course.name}
                                      </Text>
                                      <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                                        {course.subjectCode || '—'} · {course.credits} TC · {cMeta.label}
                                        {course.finalScore10 != null ? ` · ${course.finalScore10}đ` : ''}
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() => confirmRemoveEnrolledCourse(course)}
                                      hitSlop={8}
                                    >
                                      <Feather name="trash-2" size={15} color={colors.red} />
                                    </Pressable>
                                  </View>
                                );
                              })}
                            </View>
                          );
                        })
                      )}
                    </View>
                  ) : null}
                </Card>
              );
            })
          )}
        </>
      ) : (
        <>
          <Card style={{ gap: 12 }}>
            <View style={{ gap: 4 }}>
              <Text style={styles.heading}>
                {curriculum?.name || 'Chưa thiết lập Niên giám đào tạo'}
              </Text>
              <Text style={styles.small}>
                {curriculum?.university || 'Chọn mẫu có sẵn hoặc tự nhập khung chương trình'}
                {curriculum?.major ? ` · ${curriculum.major}` : ''}
                {curriculum?.cohort ? ` · Khóa ${curriculum.cohort}` : ''}
              </Text>
            </View>

            {requiredCredits > 0 ? (
              <View style={{ gap: 6 }}>
                <View style={styles.row}>
                  <Text style={[styles.label, { fontVariant: ['tabular-nums'] }]}>
                    {earnedCredits} / {requiredCredits} tín chỉ tích lũy
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: colors.primary,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {progressPercent}%
                  </Text>
                </View>
                <View
                  style={{
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: colors.primaryLight,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      height: '100%',
                      width: `${progressPercent}%`,
                      borderRadius: 999,
                      backgroundColor: colors.primary,
                    }}
                  />
                </View>
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {templates.length > 0 ? (
                <View style={{ flex: 1 }}>
                  <Button
                    title="Mẫu niên giám"
                    icon="layers"
                    size="sm"
                    variant="secondary"
                    onPress={() => setTemplateModalOpen(true)}
                  />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button
                  title={curriculum ? 'Thêm môn' : 'Tự nhập'}
                  icon="plus"
                  size="sm"
                  onPress={() => {
                    setEditingCourse(null);
                    setEntryMode(curriculum ? 'add' : 'create');
                  }}
                />
              </View>
            </View>
          </Card>

          {jumpNotice ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.skyBorder,
                backgroundColor: colors.skySoft,
                paddingHorizontal: 12,
                paddingVertical: 9,
              }}
            >
              <Feather name="navigation" size={14} color={colors.primary} />
              <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: colors.primaryDeep }}>
                {jumpNotice}
              </Text>
              <Pressable onPress={() => setJumpNotice(null)} hitSlop={8}>
                <Feather name="x" size={14} color={colors.primary} />
              </Pressable>
            </View>
          ) : null}

          {!curriculum ? (
            <EmptyBox
              icon="book"
              title="Chưa có dữ liệu niên giám"
              description="Áp dụng mẫu niên giám theo trường/ngành hoặc tự nhập các môn học theo từng học kỳ."
            />
          ) : curriculum.semesters.length === 0 ? (
            <Card>
              <Text style={styles.small}>Niên giám hiện chưa có học phần nào.</Text>
            </Card>
          ) : (
            curriculum.semesters.map((sem) => {
              const expanded = expandedCurrSemesters.has(sem.id);
              const totalInSem = sem.groups.reduce((sum, g) => sum + g.courses.length, 0);
              return (
                <View
                  key={sem.id}
                  onLayout={(e) => {
                    semCardYRef.current.set(sem.id, e.nativeEvent.layout.y);
                  }}
                >
                  <Card style={{ gap: 10 }}>
                    <Pressable onPress={() => toggleCurrSemesterExpand(sem.id)} style={styles.row}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.heading}>
                          Kỳ {sem.semesterOrder} · {sem.name}
                        </Text>
                        <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                          {totalInSem} môn
                          {sem.requiredCredits != null ? ` · ${sem.earnedCredits ?? 0}/${sem.requiredCredits} TC` : ''}
                        </Text>
                      </View>
                      <Feather
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={colors.muted}
                      />
                    </Pressable>

                    {expanded ? (
                      <View
                        onLayout={(e) => {
                          semBodyYRef.current.set(sem.id, e.nativeEvent.layout.y);
                        }}
                        style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.lineSubtle, paddingTop: 10 }}
                      >
                        {sem.groups.map((grp) => (
                          <View
                            key={grp.id}
                            onLayout={(e) => {
                              groupYRef.current.set(grp.id, e.nativeEvent.layout.y);
                            }}
                            style={{ gap: 6 }}
                          >
                            <View style={styles.row}>
                              <Badge
                                label={`${grp.name} (${grp.groupType === 'ELECTIVE' ? 'Tự chọn' : 'Bắt buộc'})`}
                                tone={grp.groupType === 'ELECTIVE' ? 'violet' : 'sky'}
                              />
                              <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                                {grp.requiredCredits} TC
                              </Text>
                            </View>

                            {grp.courses.map((course) => {
                              const isHighlighted = highlightedCourseId === course.id;
                              return (
                                <View
                                  key={course.id}
                                  onLayout={(e) => {
                                    courseYRef.current.set(course.id, {
                                      groupId: grp.id,
                                      y: e.nativeEvent.layout.y,
                                    });
                                  }}
                                  style={{
                                    padding: 11,
                                    borderRadius: 12,
                                    backgroundColor: isHighlighted ? colors.skySoft : colors.surface,
                                    borderWidth: isHighlighted ? 1.5 : 1,
                                    borderColor: isHighlighted ? colors.primary : colors.line,
                                    gap: 6,
                                  }}
                                >
                                  <View style={styles.row}>
                                    <View style={{ flex: 1, gap: 4 }}>
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                                        <Badge label={course.subjectCode} tone="slate" mono />
                                        <Badge label={`${course.credits} TC`} tone="sky" mono />
                                        {course.isPassed ? (
                                          <Badge label="Đã đạt" tone="green" />
                                        ) : course.currentStatus === 'IN_PROGRESS' ? (
                                          <Badge label="Đang học" tone="amber" />
                                        ) : null}
                                      </View>
                                      <Text style={{ fontSize: 13, fontWeight: '700', color: colors.ink }}>
                                        {course.name}
                                      </Text>
                                    </View>
                                    <View style={{ flexDirection: 'row', gap: 8 }}>
                                      <Pressable
                                        onPress={() => openEditCurriculumCourse(course, sem, grp)}
                                        hitSlop={8}
                                      >
                                        <Feather name="edit-2" size={15} color={colors.primary} />
                                      </Pressable>
                                      <Pressable
                                        onPress={() =>
                                          deleteCurriculumCourse({
                                            id: course.id,
                                            subjectCode: course.subjectCode,
                                            courseCode: course.courseCode,
                                            name: course.name,
                                            credits: course.credits,
                                            theoryPeriods: course.theoryPeriods,
                                            practicePeriods: course.practicePeriods,
                                            isConditional: course.isConditional,
                                          })
                                        }
                                        hitSlop={8}
                                      >
                                        <Feather name="trash-2" size={15} color={colors.red} />
                                      </Pressable>
                                    </View>
                                  </View>

                                  {course.prerequisites && course.prerequisites.length > 0 ? (
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 }}>
                                      {course.prerequisites.map((prereq, idx) => {
                                        const code = (prereq.requiredSubjectCode || prereq.subjectCode || '').trim();
                                        const flag = resolvePrereqFlag(prereq);
                                        const target =
                                          (prereq.requiredCourseId &&
                                            courseLocationMap.byId.get(prereq.requiredCourseId)) ||
                                          (code ? courseLocationMap.byCode.get(code.toLowerCase()) : undefined);
                                        const targetName =
                                          target?.name || prereq.requiredCourseName || code;
                                        return (
                                          <Pressable
                                            key={prereq.id || `${code}-${idx}`}
                                            onPress={() => handleJumpToPrerequisite(prereq)}
                                            style={{
                                              flexDirection: 'row',
                                              alignItems: 'center',
                                              gap: 4,
                                              borderRadius: 8,
                                              borderWidth: 1,
                                              borderColor: colors.skyBorder,
                                              backgroundColor: colors.skySoft,
                                              paddingHorizontal: 8,
                                              paddingVertical: 4,
                                            }}
                                          >
                                            <Text
                                              style={{
                                                fontSize: 11,
                                                fontWeight: '700',
                                                color: colors.primary,
                                                fontVariant: ['tabular-nums'],
                                              }}
                                            >
                                              {code}({flag})
                                            </Text>
                                            {targetName && targetName !== code ? (
                                              <Text
                                                numberOfLines={1}
                                                style={{
                                                  maxWidth: 180,
                                                  fontSize: 11,
                                                  fontWeight: '500',
                                                  color: colors.primaryDeep,
                                                }}
                                              >
                                                · {targetName}
                                              </Text>
                                            ) : null}
                                            <Feather name="arrow-up-right" size={11} color={colors.primary} />
                                          </Pressable>
                                        );
                                      })}
                                    </View>
                                  ) : course.prerequisiteExpression ? (
                                    <Text style={styles.small}>
                                      Điều kiện: {course.prerequisiteExpression}
                                    </Text>
                                  ) : null}
                                </View>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </Card>
                </View>
              );
            })
          )}
        </>
      )}

      <SemesterFormModal
        visible={semesterModalOpen}
        semester={editingSemester}
        nextTermOrder={nextTermOrder}
        onClose={() => setSemesterModalOpen(false)}
        onSaved={() => load(true)}
      />

      <CoursePickerModal
        visible={Boolean(pickerSemester)}
        semester={pickerSemester}
        curriculum={curriculum}
        allSemesters={semesters}
        onClose={() => setPickerSemester(null)}
        onEnrolled={() => load(true)}
      />

      <CurriculumTemplateModal
        visible={templateModalOpen}
        templates={templates}
        hasExistingCurriculum={Boolean(curriculum)}
        semesterCount={semesters.length}
        onClose={() => setTemplateModalOpen(false)}
        onApplied={() => load(true)}
      />

      {entryMode ? (
        <CurriculumEntryModal
          visible
          mode={entryMode}
          curriculum={curriculum}
          course={editingCourse}
          initialSemesterOrder={curriculum?.semesters.at(-1)?.semesterOrder || 1}
          onClose={() => {
            setEntryMode(null);
            setEditingCourse(null);
          }}
          onSaved={() => load(true)}
        />
      ) : null}
    </Page>
  );
}
