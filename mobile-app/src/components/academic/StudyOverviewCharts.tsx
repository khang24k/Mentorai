import React, { useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type {
  AcademicCourse,
  AcademicSemester,
  CurriculumProgressData,
} from '../../types';
import { Button, Card, colors, styles } from '../../ui';

type Props = {
  semesters: AcademicSemester[];
  courses: AcademicCourse[];
  progress: CurriculumProgressData | null;
};

const formatScore = (value: number): string => String(Number(value.toFixed(2)));
const roundTo1 = (value: number): number => Math.round(value * 10) / 10;

const PLOT_HEIGHT = 156;
const OUTER_SIZE = 156;
const OUTER_THICKNESS = 15;
const INNER_SIZE = 120;
const INNER_HALF = INNER_SIZE / 2;
const INNER_THICKNESS = 17;
const INNER_MID_RADIUS = INNER_HALF - INNER_THICKNESS / 2;

export function StudyOverviewCharts({ semesters, courses, progress }: Props) {
  const insets = useSafeAreaInsets();

  const semesterOptions = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; academicYear?: string | null; termOrder: number }
    >();
    for (const sem of semesters) {
      map.set(sem.id, {
        id: sem.id,
        name: sem.name,
        academicYear: sem.academicYear,
        termOrder: sem.termOrder,
      });
    }
    for (const c of courses) {
      const semId = c.semesterId || c.semester?.id;
      if (semId && !map.has(semId)) {
        map.set(semId, {
          id: semId,
          name: c.semester?.name || 'Học kỳ',
          academicYear: c.semester?.academicYear,
          termOrder: c.semester?.termOrder ?? 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.termOrder - a.termOrder);
  }, [semesters, courses]);

  const defaultSemesterId = useMemo(() => {
    const withScores = semesterOptions.find((sem) =>
      courses.some(
        (c) =>
          (c.semesterId || c.semester?.id) === sem.id &&
          c.status !== 'WITHDRAWN' &&
          c.finalScore10 != null
      )
    );
    return withScores?.id || semesterOptions[0]?.id || '';
  }, [semesterOptions, courses]);

  const [selectedSemesterId, setSelectedSemesterId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);

  useEffect(() => {
    setSelectedSemesterId((prev) => {
      if (prev && semesterOptions.some((s) => s.id === prev)) return prev;
      return defaultSemesterId;
    });
  }, [defaultSemesterId, semesterOptions]);

  const selectedSemester = useMemo(
    () => semesterOptions.find((s) => s.id === selectedSemesterId) || null,
    [semesterOptions, selectedSemesterId]
  );

  const gradedCourses = useMemo(() => {
    if (!selectedSemesterId) return [];
    return courses
      .filter(
        (c) =>
          (c.semesterId || c.semester?.id) === selectedSemesterId &&
          c.status !== 'WITHDRAWN' &&
          c.finalScore10 != null
      )
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [courses, selectedSemesterId]);

  const semesterAvg10 = useMemo(() => {
    if (gradedCourses.length === 0) return null;
    const regularCourses = gradedCourses.filter((c) => !c.isConditional);
    const pool = regularCourses.length > 0 ? regularCourses : gradedCourses;

    let weightedSum = 0;
    let totalWeight = 0;
    for (const c of pool) {
      const w = c.credits > 0 ? c.credits : 1;
      weightedSum += Number(c.finalScore10) * w;
      totalWeight += w;
    }
    if (totalWeight <= 0) return null;
    return roundTo1(weightedSum / totalWeight);
  }, [gradedCourses]);

  const selectedCourse = useMemo(
    () => gradedCourses.find((c) => c.id === selectedCourseId) || null,
    [gradedCourses, selectedCourseId]
  );

  const avgBottomOffset =
    semesterAvg10 != null ? (Math.max(0, Math.min(10, semesterAvg10)) / 10) * PLOT_HEIGHT : null;

  // Progress ring math (pure RN views, clockwise from 12 o'clock)
  const earnedCredits = Math.max(0, Number(progress?.overview?.totalEarnedCredits ?? 0));
  const totalRequiredCredits = Math.max(0, Number(progress?.overview?.totalRequiredCredits ?? 0));
  const progressRatio =
    totalRequiredCredits > 0 ? Math.max(0, Math.min(1, earnedCredits / totalRequiredCredits)) : 0;
  const progressPercent = Math.round(progressRatio * 100);
  const progressDeg = progressRatio * 360;
  const rightRotation = Math.min(180, progressDeg);
  const leftRotation = Math.max(0, progressDeg - 180);

  const theta = progressRatio * 2 * Math.PI;
  const startCapLeft = INNER_HALF - INNER_THICKNESS / 2;
  const startCapTop = 0;
  const endCapCenterX = INNER_HALF + INNER_MID_RADIUS * Math.sin(theta);
  const endCapCenterY = INNER_HALF - INNER_MID_RADIUS * Math.cos(theta);

  return (
    <View style={{ gap: 14 }}>
      {/* Card 1: Kết quả học tập */}
      <Card style={{ gap: 12 }}>
        <View style={[styles.row, { paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.lineSubtle }]}>
          <Text style={styles.heading}>Kết quả học tập</Text>
          {semesterOptions.length > 0 ? (
            <Pressable
              onPress={() => setSemesterModalOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: colors.skyBorder,
                backgroundColor: colors.card,
                paddingHorizontal: 10,
                paddingVertical: 6,
                maxWidth: 190,
              }}
            >
              <Text
                numberOfLines={1}
                style={{ fontSize: 12, fontWeight: '700', color: colors.inkBody, flexShrink: 1 }}
              >
                {selectedSemester
                  ? `${selectedSemester.name}${selectedSemester.academicYear ? ` (${selectedSemester.academicYear})` : ''}`
                  : 'Chọn học kỳ'}
              </Text>
              <Feather name="chevron-down" size={14} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        {gradedCourses.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 18, gap: 8 }}>
            <Feather name="bar-chart-2" size={26} color={colors.placeholder} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: colors.inkSub }}>
              Chưa có điểm tổng kết trong học kỳ này
            </Text>
            <Text style={[styles.small, { textAlign: 'center' }]}>
              Nhập điểm ở tab Học tập để theo dõi biểu đồ kết quả các môn học.
            </Text>
            <Button
              title="Đi tới Môn học"
              size="sm"
              variant="secondary"
              onPress={() => router.push('/(tabs)/academic' as Href)}
            />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                minWidth: '100%',
                paddingTop: 22,
                paddingHorizontal: 6,
              }}
            >
              <View
                style={{
                  height: PLOT_HEIGHT,
                  minWidth: Math.max(280, gradedCourses.length * 52),
                  flex: 1,
                  position: 'relative',
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  justifyContent: 'space-around',
                  borderBottomWidth: 1.5,
                  borderBottomColor: colors.inkSub,
                }}
              >
                {/* Gridlines 2, 4, 6, 8, 10 */}
                {[2, 4, 6, 8, 10].map((tick) => (
                  <View
                    key={tick}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: (tick / 10) * PLOT_HEIGHT,
                      height: 1,
                      backgroundColor: colors.line,
                    }}
                  />
                ))}

                {/* Semester average line */}
                {avgBottomOffset !== null ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      bottom: avgBottomOffset - 1,
                      height: 2,
                      backgroundColor: '#FACC43',
                      zIndex: 2,
                    }}
                  />
                ) : null}

                {/* Bars */}
                {gradedCourses.map((course) => {
                  const score = Math.max(0, Math.min(10, Number(course.finalScore10)));
                  const barHeight = Math.max(4, (score / 10) * PLOT_HEIGHT);
                  const active = selectedCourseId === course.id;

                  return (
                    <Pressable
                      key={course.id}
                      onPress={() =>
                        setSelectedCourseId((prev) => (prev === course.id ? null : course.id))
                      }
                      style={{
                        width: 44,
                        height: PLOT_HEIGHT,
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        position: 'relative',
                      }}
                    >
                      <Text
                        style={{
                          position: 'absolute',
                          bottom: barHeight + 4,
                          fontSize: 11,
                          fontWeight: '700',
                          color: colors.ink,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formatScore(score)}
                      </Text>

                      <View
                        style={{
                          width: 26,
                          height: barHeight,
                          borderTopLeftRadius: 5,
                          borderTopRightRadius: 5,
                          backgroundColor: active ? '#EA583C' : '#FA6B50',
                        }}
                      />

                      {avgBottomOffset !== null ? (
                        <View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            bottom: avgBottomOffset - 4.5,
                            width: 9,
                            height: 9,
                            borderRadius: 4.5,
                            backgroundColor: '#FACC43',
                            borderWidth: 1.2,
                            borderColor: '#FFFFFF',
                            zIndex: 3,
                          }}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {selectedCourse ? (
              <View
                style={[
                  styles.row,
                  {
                    borderRadius: 11,
                    borderWidth: 1,
                    borderColor: colors.line,
                    backgroundColor: colors.surface,
                    paddingHorizontal: 11,
                    paddingVertical: 8,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.ink }} numberOfLines={1}>
                    {selectedCourse.name}
                  </Text>
                  <Text style={[styles.small, { fontVariant: ['tabular-nums'] }]}>
                    {selectedCourse.credits} TC · Điểm: {formatScore(Number(selectedCourse.finalScore10))}
                    {selectedCourse.letterGrade ? ` (${selectedCourse.letterGrade})` : ''}
                  </Text>
                </View>
                <Button
                  title="Chi tiết"
                  size="sm"
                  variant="secondary"
                  onPress={() => router.push(`/subject/${selectedCourse.id}` as Href)}
                />
              </View>
            ) : (
              <Text style={[styles.small, { textAlign: 'center', fontSize: 11 }]}>
                Chạm vào từng cột để xem tên môn học
              </Text>
            )}

            {/* Legend */}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 16,
                paddingTop: 2,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: '#FA6B50',
                  }}
                />
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.inkBody }}>
                  Điểm của bạn
                </Text>
              </View>
              {semesterAvg10 !== null ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: '#FACC43',
                    }}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: colors.inkBody,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    Điểm TB học kỳ: {semesterAvg10}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        )}
      </Card>

      {/* Card 2: Tiến độ học tập */}
      <Card style={{ gap: 14 }}>
        <View style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.lineSubtle }}>
          <Text style={styles.heading}>Tiến độ học tập</Text>
        </View>

        <View style={{ alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 6 }}>
          <View
            style={{
              width: OUTER_SIZE,
              height: OUTER_SIZE,
              borderRadius: OUTER_SIZE / 2,
              borderWidth: OUTER_THICKNESS,
              borderColor: '#20A4F3',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: INNER_SIZE,
                height: INNER_SIZE,
                position: 'relative',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Gray track */}
              <View
                style={{
                  position: 'absolute',
                  width: INNER_SIZE,
                  height: INNER_SIZE,
                  borderRadius: INNER_HALF,
                  borderWidth: INNER_THICKNESS,
                  borderColor: '#EFEFEF',
                }}
              />

              {/* Right half green progress (0 -> 180 deg) */}
              {progressRatio > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 0,
                    width: INNER_HALF,
                    height: INNER_SIZE,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: INNER_SIZE,
                      height: INNER_SIZE,
                      position: 'absolute',
                      right: 0,
                      top: 0,
                      transform: [{ rotate: `${rightRotation}deg` }],
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: INNER_HALF,
                        height: INNER_SIZE,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          width: INNER_SIZE,
                          height: INNER_SIZE,
                          borderRadius: INNER_HALF,
                          borderWidth: INNER_THICKNESS,
                          borderColor: '#00D26A',
                        }}
                      />
                    </View>
                  </View>
                </View>
              ) : null}

              {/* Left half green progress (180 -> 360 deg) */}
              {leftRotation > 0 ? (
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: INNER_HALF,
                    height: INNER_SIZE,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      width: INNER_SIZE,
                      height: INNER_SIZE,
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      transform: [{ rotate: `${leftRotation}deg` }],
                    }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 0,
                        width: INNER_HALF,
                        height: INNER_SIZE,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          position: 'absolute',
                          right: 0,
                          top: 0,
                          width: INNER_SIZE,
                          height: INNER_SIZE,
                          borderRadius: INNER_HALF,
                          borderWidth: INNER_THICKNESS,
                          borderColor: '#00D26A',
                        }}
                      />
                    </View>
                  </View>
                </View>
              ) : null}

              {/* Round caps for the green progress arc */}
              {progressRatio > 0 && progressRatio < 1 ? (
                <>
                  <View
                    style={{
                      position: 'absolute',
                      left: startCapLeft,
                      top: startCapTop,
                      width: INNER_THICKNESS,
                      height: INNER_THICKNESS,
                      borderRadius: INNER_THICKNESS / 2,
                      backgroundColor: '#00D26A',
                    }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      left: endCapCenterX - INNER_THICKNESS / 2,
                      top: endCapCenterY - INNER_THICKNESS / 2,
                      width: INNER_THICKNESS,
                      height: INNER_THICKNESS,
                      borderRadius: INNER_THICKNESS / 2,
                      backgroundColor: '#00D26A',
                    }}
                  />
                </>
              ) : null}
            </View>
          </View>

          <View style={{ alignItems: 'center', gap: 3 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: colors.ink,
                fontVariant: ['tabular-nums'],
              }}
            >
              {earnedCredits}/{totalRequiredCredits}
            </Text>
            <Text style={styles.small}>
              {totalRequiredCredits > 0
                ? `Hoàn thành ${progressPercent}% tín chỉ`
                : 'Chưa thiết lập Niên giám đào tạo'}
            </Text>
          </View>
        </View>
      </Card>

      <Modal
        visible={semesterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSemesterModalOpen(false)}
      >
        <Pressable
          onPress={() => setSemesterModalOpen(false)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            justifyContent: 'flex-end',
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              maxHeight: '65%',
              backgroundColor: colors.card,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
                paddingHorizontal: 18,
                paddingVertical: 14,
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>
                Chọn học kỳ
              </Text>
              <Pressable onPress={() => setSemesterModalOpen(false)} hitSlop={8}>
                <Feather name="x" size={18} color={colors.muted} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={{
                padding: 14,
                paddingBottom: Math.max(20, insets.bottom + 12),
                gap: 6,
              }}
            >
              {semesterOptions.map((sem) => {
                const active = sem.id === selectedSemesterId;
                return (
                  <Pressable
                    key={sem.id}
                    onPress={() => {
                      setSelectedSemesterId(sem.id);
                      setSelectedCourseId(null);
                      setSemesterModalOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: active ? colors.skyBorder : colors.line,
                      backgroundColor: active ? colors.skySoft : colors.surface,
                      paddingHorizontal: 13,
                      paddingVertical: 11,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13.5,
                        fontWeight: active ? '700' : '600',
                        color: colors.ink,
                      }}
                    >
                      {sem.name}
                      {sem.academicYear ? ` (${sem.academicYear})` : ''}
                    </Text>
                    {active ? <Feather name="check" size={16} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
