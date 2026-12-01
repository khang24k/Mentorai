import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import api, { errorMessage } from '../../src/api/client';
import {
  CurriculumCourse,
  CurriculumEntryModal,
} from '../../src/academic/CurriculumEntryModal';
import { Button, Card, Page, Title, colors, styles } from '../../src/ui';

type Course = {
  id: string;
  name: string;
  subjectCode?: string;
  credits?: number;
  status?: string;
  semester?: { name?: string };
  finalScore10?: number | null;
  letterGrade?: string | null;
};

type Semester = {
  id: string;
  name: string;
  academicYear?: string;
  status?: string;
  summary?: { totalCourses?: number; semesterGpa4?: number | null };
};

type Progress = { totalEarnedCredits?: number | null; totalRequiredCredits?: number | null };
type CurriculumSemester = {
  id: string;
  semesterOrder: number;
  name: string;
  groups: Array<{
    id: string;
    name: string;
    groupType: 'COMPULSORY' | 'ELECTIVE';
    requiredCredits: number;
    courses: CurriculumCourse[];
  }>;
};
type Curriculum = {
  name: string;
  university?: string | null;
  major?: string | null;
  cohort?: string | null;
  semesters: CurriculumSemester[];
};
type EntryMode = 'create' | 'add' | 'edit';

export default function AcademicScreen() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [curriculum, setCurriculum] = useState<Curriculum | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entryMode, setEntryMode] = useState<EntryMode | null>(null);
  const [editingCourse, setEditingCourse] = useState<CurriculumCourse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [courseResponse, semesterResponse, progressResponse, curriculumResponse] = await Promise.all([
        api.get<Course[]>('/academic/courses'),
        api.get<Semester[]>('/academic/semesters'),
        api.get<{ overview?: Progress }>('/academic/curriculum/progress'),
        api.get<Curriculum | null>('/academic/curriculum'),
      ]);
      setCourses(Array.isArray(courseResponse?.data) ? courseResponse.data : []);
      setSemesters(Array.isArray(semesterResponse?.data) ? semesterResponse.data : []);
      setProgress(progressResponse?.data?.overview || null);
      setCurriculum(curriculumResponse?.data || null);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const deleteCurriculumCourse = (course: CurriculumCourse) => {
    Alert.alert('Xóa môn khỏi niên giám?', `${course.subjectCode} · ${course.name}`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/academic/curriculum/courses/${course.id}`);
            await load();
          } catch (requestError) {
            Alert.alert('Không xóa được môn học', errorMessage(requestError));
          }
        },
      },
    ]);
  };

  const openEdit = (
    course: CurriculumCourse,
    semester: CurriculumSemester,
    group: CurriculumSemester['groups'][number]
  ) => {
    setEditingCourse({
      ...course,
      semesterOrder: semester.semesterOrder,
      semesterName: semester.name,
      groupType: group.groupType,
      groupName: group.name,
      requiredGroupCredits: group.requiredCredits,
    });
    setEntryMode('edit');
  };

  const closeEntry = () => {
    setEntryMode(null);
    setEditingCourse(null);
  };

  const existingCurriculumCourses = curriculum?.semesters.flatMap((semester) =>
    semester.groups.flatMap((group) =>
      group.courses.map((course) => ({ course, semester, group }))
    )
  ) || [];

  return (
    <Page>
      <Title subtitle="Chương trình đào tạo, học kỳ và môn học của bạn.">Học tập</Title>
      {loading ? <ActivityIndicator color={colors.primary} /> : error ? (
        <Card>
          <Text style={styles.error}>{error}</Text>
          <Button title="Thử lại" onPress={() => void load()} />
        </Card>
      ) : <>
        <Card>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.heading}>{curriculum?.name || 'Chưa thiết lập niên giám'}</Text>
              <Text style={styles.small}>
                {curriculum?.university || 'Chương trình học'}
                {curriculum?.major ? ` · ${curriculum.major}` : ''}
                {curriculum?.cohort ? ` · Khóa ${curriculum.cohort}` : ''}
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          <Text style={styles.heading}>
            {Number(progress?.totalEarnedCredits || 0)} / {Number(progress?.totalRequiredCredits || 0)} tín chỉ tích lũy
          </Text>
          {curriculum ? (
            <Button title="+ Nhập thêm môn trực tiếp" onPress={() => setEntryMode('add')} />
          ) : (
            <>
              <Text style={styles.small}>Tự nhập chương trình và từng môn ngay trên điện thoại, không cần file Excel.</Text>
              <Button title="Tạo niên giám bằng nhập trực tiếp" onPress={() => setEntryMode('create')} />
            </>
          )}
        </Card>

        {curriculum ? (
          <>
            <Text style={styles.heading}>Môn trong niên giám ({existingCurriculumCourses.length})</Text>
            {existingCurriculumCourses.length ? existingCurriculumCourses.map(({ course, semester, group }) => (
              <Card key={course.id}>
                <View style={styles.row}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.heading}>{course.name}</Text>
                    <Text style={styles.small}>{course.subjectCode}{course.courseCode ? ` · ${course.courseCode}` : ''} · {course.credits} TC</Text>
                    <Text style={styles.small}>{semester.name} · {group.name}{course.isConditional ? ' · Môn điều kiện (*)' : ''}</Text>
                    {course.prerequisiteExpression ? <Text style={styles.small}>Điều kiện: {course.prerequisiteExpression}</Text> : null}
                  </View>
                </View>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}><Button title="Sửa" secondary onPress={() => openEdit(course, semester, group)} /></View>
                  <View style={{ flex: 1 }}><Button title="Xóa" secondary onPress={() => deleteCurriculumCourse(course)} /></View>
                </View>
              </Card>
            )) : <Card><Text style={styles.small}>Niên giám chưa có môn nào. Hãy nhập môn đầu tiên bằng biểu mẫu.</Text></Card>}
          </>
        ) : null}

        <Text style={styles.heading}>Học kỳ đang theo dõi</Text>
        {semesters.length ? semesters.map((semester) => (
          <Card key={semester.id}>
            <View style={styles.row}>
              <Text style={styles.heading}>{semester.name}</Text>
              <Text style={{ color: semester.status === 'ONGOING' ? colors.green : colors.muted, fontSize: 11, fontWeight: '800' }}>{semester.status || ''}</Text>
            </View>
            <Text style={styles.small}>
              {semester.academicYear || 'Năm học chưa cập nhật'} · {semester.summary?.totalCourses ?? 0} môn
              {semester.summary?.semesterGpa4 != null ? ` · GPA ${semester.summary.semesterGpa4.toFixed(2)}` : ''}
            </Text>
          </Card>
        )) : <Card><Text style={styles.small}>Chưa có học kỳ đang theo dõi.</Text></Card>}

        <Text style={styles.heading}>Môn học trong các học kỳ ({courses.length})</Text>
        {courses.length ? courses.map((course) => (
          <Card key={course.id}>
            <View style={styles.row}>
              <Text style={[styles.heading, { flex: 1 }]}>{course.name}</Text>
              <Text style={{ color: colors.primary, fontWeight: '800' }}>{course.credits ?? '—'} TC</Text>
            </View>
            <Text style={styles.small}>{course.subjectCode || 'Chưa có mã'} · {course.semester?.name || 'Chưa phân học kỳ'} · {course.status || 'Đang học'}</Text>
            {course.finalScore10 != null ? <Text style={styles.small}>Điểm: {course.finalScore10.toFixed(1)}{course.letterGrade ? ` (${course.letterGrade})` : ''}</Text> : null}
          </Card>
        )) : <Card><Text style={styles.small}>Chưa có môn nào được đăng ký vào học kỳ.</Text></Card>}
      </>}

      {entryMode ? (
        <CurriculumEntryModal
          visible
          mode={entryMode}
          curriculum={curriculum}
          course={editingCourse}
          initialSemesterOrder={curriculum?.semesters.at(-1)?.semesterOrder || 1}
          onClose={closeEntry}
          onSaved={load}
        />
      ) : null}
    </Page>
  );
}
