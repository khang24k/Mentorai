import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  AcademicCourse,
  AcademicSemester,
  CurriculumProgressData,
} from '../../types';

interface StudyOverviewChartsProps {
  semesters: AcademicSemester[];
  courses: AcademicCourse[];
  progress: CurriculumProgressData | null;
}

const formatScore = (value: number): string => String(Number(value.toFixed(2)));
const roundTo1 = (value: number): number => Math.round(value * 10) / 10;

export const StudyOverviewCharts: React.FC<StudyOverviewChartsProps> = ({
  semesters,
  courses,
  progress,
}) => {
  const navigate = useNavigate();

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
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSemesterId((prev) => {
      if (prev && semesterOptions.some((s) => s.id === prev)) return prev;
      return defaultSemesterId;
    });
  }, [defaultSemesterId, semesterOptions]);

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

  const hoveredCourse = useMemo(
    () => gradedCourses.find((c) => c.id === hoveredCourseId) || null,
    [gradedCourses, hoveredCourseId]
  );

  // Chart geometry (SVG coordinate space)
  const svgHeight = 250;
  const padTop = 28;
  const padBottom = 18;
  const padLeft = 22;
  const padRight = 22;
  const plotHeight = svgHeight - padTop - padBottom;
  const minSlotWidth = 68;
  const plotWidth = Math.max(460, gradedCourses.length * minSlotWidth);
  const svgWidth = padLeft + plotWidth + padRight;
  const stepWidth = gradedCourses.length > 0 ? plotWidth / gradedCourses.length : plotWidth;
  const barWidth = Math.min(34, Math.max(20, stepWidth * 0.44));

  const scoreToY = (score: number) => {
    const clamped = Math.max(0, Math.min(10, score));
    return padTop + plotHeight * (1 - clamped / 10);
  };

  const avgY = semesterAvg10 != null ? scoreToY(semesterAvg10) : null;

  // Progress donut geometry
  const earnedCredits = Math.max(0, Number(progress?.overview?.totalEarnedCredits ?? 0));
  const totalRequiredCredits = Math.max(0, Number(progress?.overview?.totalRequiredCredits ?? 0));
  const progressRatio =
    totalRequiredCredits > 0 ? Math.max(0, Math.min(1, earnedCredits / totalRequiredCredits)) : 0;
  const progressPercent = Math.round(progressRatio * 100);

  const ringSize = 188;
  const ringCenter = ringSize / 2;
  const outerRadius = 79;
  const innerRadius = 59;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const innerDashOffset = innerCircumference * (1 - progressRatio);

  return (
    <section
      aria-label="Thống kê học tập"
      className="grid gap-5 lg:grid-cols-3"
    >
      {/* Card 1: Kết quả học tập */}
      <div className="flex flex-col rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <h2 className="text-base font-bold text-slate-800">Kết quả học tập</h2>

          {semesterOptions.length > 0 && (
            <select
              aria-label="Chọn học kỳ xem kết quả học tập"
              value={selectedSemesterId}
              onChange={(e) => {
                setSelectedSemesterId(e.target.value);
                setHoveredCourseId(null);
              }}
              className="max-w-[230px] rounded-lg border border-sky-400/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 focus:border-sky-600 focus:outline-none"
            >
              {semesterOptions.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name}
                  {sem.academicYear ? ` (${sem.academicYear})` : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {gradedCourses.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center">
            <BarChart3 className="h-8 w-8 text-slate-300" />
            <p className="text-xs font-semibold text-slate-700">
              Chưa có điểm tổng kết trong học kỳ này
            </p>
            <p className="max-w-xs text-[11px] text-slate-500">
              Nhập điểm ở trang Môn học để xem biểu đồ kết quả học tập theo từng học phần.
            </p>
            <Link
              to="/subjects"
              className="mt-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition hover:bg-sky-100"
            >
              Đi tới Môn học
            </Link>
          </div>
        ) : (
          <div className="relative mt-4 flex flex-1 flex-col justify-between">
            <div className="relative flex items-center gap-1.5">
              {/* Left Y-axis label */}
              <div className="hidden w-5 shrink-0 items-center justify-center sm:flex">
                <span className="-rotate-90 whitespace-nowrap text-[11px] font-medium text-indigo-700">
                  Điểm TB học kỳ
                </span>
              </div>

              {/* Scrollable SVG plot */}
              <div className="min-w-0 flex-1 overflow-x-auto pb-1">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="h-[236px] w-full min-w-[460px]"
                  role="img"
                  aria-label="Biểu đồ cột kết quả các môn học trong học kỳ"
                >
                  {/* Horizontal gridlines (2, 4, 6, 8, 10) */}
                  {[2, 4, 6, 8, 10].map((tick) => {
                    const y = scoreToY(tick);
                    return (
                      <line
                        key={tick}
                        x1={padLeft}
                        y1={y}
                        x2={svgWidth - padRight}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth={1}
                      />
                    );
                  })}

                  {/* Baseline (0) */}
                  <line
                    x1={padLeft}
                    y1={padTop + plotHeight}
                    x2={svgWidth - padRight}
                    y2={padTop + plotHeight}
                    stroke="#334155"
                    strokeWidth={1.4}
                  />

                  {/* Bars */}
                  {gradedCourses.map((course, idx) => {
                    const score = Math.max(0, Math.min(10, Number(course.finalScore10)));
                    const cx = padLeft + idx * stepWidth + stepWidth / 2;
                    const yTop = scoreToY(score);
                    const yBottom = padTop + plotHeight;
                    const barHeight = Math.max(2, yBottom - yTop);
                    const isHovered = hoveredCourseId === course.id;

                    return (
                      <g
                        key={course.id}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredCourseId(course.id)}
                        onMouseLeave={() => setHoveredCourseId(null)}
                        onClick={() => navigate(`/subjects/${course.id}`)}
                      >
                        <rect
                          x={cx - barWidth / 2}
                          y={yTop}
                          width={barWidth}
                          height={barHeight}
                          rx={4}
                          fill={isHovered ? '#EA583C' : '#FA6B50'}
                        />
                        <text
                          x={cx}
                          y={yTop - 7}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight="700"
                          fill="#1E293B"
                        >
                          {formatScore(score)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Semester average line & points */}
                  {avgY !== null && gradedCourses.length > 0 && (
                    <g pointerEvents="none">
                      {gradedCourses.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#FACC43"
                          strokeWidth={2.2}
                          points={gradedCourses
                            .map((_, idx) => {
                              const cx = padLeft + idx * stepWidth + stepWidth / 2;
                              return `${cx},${avgY}`;
                            })
                            .join(' ')}
                        />
                      )}
                      {gradedCourses.map((course, idx) => {
                        const cx = padLeft + idx * stepWidth + stepWidth / 2;
                        return (
                          <circle
                            key={`avg-${course.id}`}
                            cx={cx}
                            cy={avgY}
                            r={4.5}
                            fill="#FACC43"
                            stroke="#FFFFFF"
                            strokeWidth={1.2}
                          />
                        );
                      })}
                    </g>
                  )}
                </svg>
              </div>

              {/* Right Y-axis label */}
              <div className="hidden w-5 shrink-0 items-center justify-center sm:flex">
                <span className="rotate-90 whitespace-nowrap text-[11px] font-medium text-sky-600">
                  Điểm của bạn
                </span>
              </div>
            </div>

            {/* Hover info bar (fixed height so layout never jumps) */}
            <div className="mt-1 min-h-[24px] px-2 text-center text-[11px] text-slate-600">
              {hoveredCourse ? (
                <span className="inline-flex flex-wrap items-center justify-center gap-x-2 rounded-lg bg-slate-50 px-2.5 py-0.5 ring-1 ring-slate-200/80 tabular-nums">
                  <strong className="text-slate-900">{hoveredCourse.name}</strong>
                  <span>({hoveredCourse.credits} TC)</span>
                  <span>·</span>
                  <span className="font-semibold text-[#EA583C]">
                    Điểm: {formatScore(Number(hoveredCourse.finalScore10))}
                    {hoveredCourse.letterGrade ? ` (${hoveredCourse.letterGrade})` : ''}
                  </span>
                </span>
              ) : (
                <span className="text-slate-400">
                  Di chuột vào cột để xem tên môn · Nhấn để mở chi tiết môn học
                </span>
              )}
            </div>

            {/* Legend */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-full bg-[#FA6B50]" />
                Điểm của bạn
              </span>
              {semesterAvg10 !== null && (
                <span className="inline-flex items-center gap-2 tabular-nums">
                  <span className="relative inline-flex w-5 items-center justify-center">
                    <span className="h-0.5 w-full bg-[#FACC43]" />
                    <span className="absolute h-2.5 w-2.5 rounded-full bg-[#FACC43]" />
                  </span>
                  Điểm TB học kỳ: <strong className="text-slate-900">{semesterAvg10}</strong>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Card 2: Tiến độ học tập */}
      <div className="flex flex-col rounded-2xl border border-[#E2EDF7] bg-white p-5 shadow-2xs">
        <div className="border-b border-slate-100 pb-3.5">
          <h2 className="text-base font-bold text-slate-800">Tiến độ học tập</h2>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-4">
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            role="img"
            aria-label={`Tiến độ tín chỉ ${earnedCredits}/${totalRequiredCredits}`}
          >
            {/* Outer sky-blue ring */}
            <circle
              cx={ringCenter}
              cy={ringCenter}
              r={outerRadius}
              fill="none"
              stroke="#20A4F3"
              strokeWidth={18}
            />

            {/* Inner gray track */}
            <circle
              cx={ringCenter}
              cy={ringCenter}
              r={innerRadius}
              fill="none"
              stroke="#EFEFEF"
              strokeWidth={20}
            />

            {/* Inner green progress arc */}
            {progressRatio > 0 && (
              <circle
                cx={ringCenter}
                cy={ringCenter}
                r={innerRadius}
                fill="none"
                stroke="#00D26A"
                strokeWidth={20}
                strokeLinecap="round"
                strokeDasharray={innerCircumference}
                strokeDashoffset={innerDashOffset}
                transform={`rotate(-90 ${ringCenter} ${ringCenter})`}
              />
            )}
          </svg>

          <div className="text-center">
            <p className="text-base font-bold text-slate-900 tabular-nums">
              {earnedCredits}/{totalRequiredCredits}
            </p>
            {totalRequiredCredits > 0 ? (
              <p className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                Hoàn thành {progressPercent}% tín chỉ
              </p>
            ) : (
              <Link
                to="/curriculum"
                className="mt-1 inline-block text-[11px] font-semibold text-sky-700 hover:underline"
              >
                Thiết lập Niên giám để theo dõi tín chỉ
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
