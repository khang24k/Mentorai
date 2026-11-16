import { faker } from '@faker-js/faker/locale/vi';
import { CourseStatus, Prisma, PrismaClient, ScheduleSessionType, SemesterStatus } from '../src/generated/client';
import { env } from '../src/config/env';

const DATA_MARKER = '[MENTORAI_UI_SAMPLE_V1]';
const SEMESTER_COUNT = 2;
const COURSES_PER_SEMESTER = 4;

function moveMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

function academicYear(start: Date): string {
  const startYear = start.getUTCFullYear();
  return `${startYear}-${startYear + 1}`;
}

function createCourseName(): string {
  const phrase = faker.lorem.words({ min: 2, max: 4 });
  return `${phrase.charAt(0).toLocaleUpperCase('vi-VN')}${phrase.slice(1)}`;
}

function score(min = 5, max = 10): number {
  return faker.number.float({ min, max, fractionDigits: 1 });
}

async function main() {
  const userIdArg = process.argv.find((arg) => arg.startsWith('--user-id='))?.split('=')[1];
  if (!userIdArg || !/^\d+$/.test(userIdArg)) {
    throw new Error('Pass the target account with --user-id=<numeric auth user id>.');
  }

  const userId = BigInt(userIdArg);
  const today = new Date();
  const semesters = Array.from({ length: SEMESTER_COUNT }, (_, index) => {
    const isCurrent = index === SEMESTER_COUNT - 1;
    const startDate = moveMonths(today, isCurrent ? -2 : -14);
    const endDate = moveMonths(today, isCurrent ? 2 : -10);
    return {
      name: `Học kỳ ${index + 1} ${academicYear(startDate)} ${DATA_MARKER}`,
      academicYear: academicYear(startDate),
      termOrder: index + 1,
      startDate,
      endDate,
      status: isCurrent ? SemesterStatus.ONGOING : SemesterStatus.COMPLETED,
      targetGpa4: new Prisma.Decimal(faker.number.float({ min: 2.5, max: 4, fractionDigits: 2 })),
      isCurrent,
    };
  });

  let courseCount = 0;
  let scheduleCount = 0;
  let gradeCount = 0;

  await prisma.$transaction(async (tx) => {
    // Replace only rows created by this preview seeder; leave all user-entered records intact.
    await tx.course.deleteMany({
      where: { user_id: userId, notes: { contains: DATA_MARKER } },
    });
    await tx.semester.deleteMany({
      where: { user_id: userId, notes: { contains: DATA_MARKER } },
    });

    for (const semesterData of semesters) {
      const semester = await tx.semester.create({
        data: {
          user_id: userId,
          name: semesterData.name,
          academic_year: semesterData.academicYear,
          term_order: semesterData.termOrder,
          start_date: semesterData.startDate,
          end_date: semesterData.endDate,
          status: semesterData.status,
          target_gpa_4: semesterData.targetGpa4,
          notes: `${DATA_MARKER} Dữ liệu tổng hợp ngẫu nhiên để xem giao diện; không phải hồ sơ thật.`,
        },
      });

      for (let courseIndex = 0; courseIndex < COURSES_PER_SEMESTER; courseIndex += 1) {
        const credits = faker.helpers.arrayElement([2, 3, 4]);
        const isCompleted = !semesterData.isCurrent;
        const assignmentScore = score();
        const midtermScore = score();
        const finalScore = isCompleted ? score() : null;
        const finalScore10 = finalScore === null
          ? null
          : Number((assignmentScore * 0.2 + midtermScore * 0.3 + finalScore * 0.5).toFixed(1));
        const finalScore4 = finalScore10 === null
          ? null
          : Number(Math.min(4, Math.max(0, ((finalScore10 - 4) / 6) * 4)).toFixed(2));
        const hasSchedule = semesterData.isCurrent;
        const [startTime, endTime] = faker.helpers.arrayElement([
          ['07:00', '09:30'],
          ['09:30', '12:00'],
          ['13:00', '15:30'],
          ['15:30', '18:00'],
        ]);
        const schedules = hasSchedule
          ? {
              create: {
                session_type: ScheduleSessionType.THEORY,
                day_of_week: faker.number.int({ min: 1, max: 6 }),
                start_time: startTime,
                end_time: endTime,
                room: `${faker.string.alpha({ length: 1, casing: 'upper' })}${faker.number.int({ min: 101, max: 509 })}`,
                instructor: faker.person.fullName(),
                start_date: semesterData.startDate,
                end_date: semesterData.endDate,
                week_interval: 1,
                excluded_dates: [],
              },
            }
          : undefined;

        await tx.course.create({
          data: {
            user_id: userId,
            semester_id: semester.id,
            subject_code: faker.string.alphanumeric({ length: 6, casing: 'upper' }),
            class_code: faker.string.alphanumeric({ length: 9, casing: 'upper' }),
            name: createCourseName(),
            credits,
            theory_periods: credits * 10,
            practice_periods: faker.helpers.arrayElement([0, 10, 15]),
            instructor_name: faker.person.fullName(),
            room_default: null,
            color_code: faker.color.rgb(),
            status: isCompleted ? CourseStatus.PASSED : CourseStatus.IN_PROGRESS,
            is_manual_final_score: isCompleted,
            final_score_10: finalScore10,
            final_score_4: finalScore4,
            letter_grade: finalScore10 === null ? null : finalScore10 >= 8.5 ? 'A' : finalScore10 >= 7 ? 'B' : finalScore10 >= 5.5 ? 'C' : 'D',
            is_pass: finalScore10 === null ? null : finalScore10 >= 4,
            notes: DATA_MARKER,
            schedules,
            grade_components: {
              create: [
                { name: 'Bài tập', weight_percent: 20, score: assignmentScore, sort_order: 1, notes: DATA_MARKER },
                { name: 'Giữa kỳ', weight_percent: 30, score: midtermScore, sort_order: 2, notes: DATA_MARKER },
                { name: 'Cuối kỳ', weight_percent: 50, score: finalScore, is_final_exam: true, sort_order: 3, notes: DATA_MARKER },
              ],
            },
          },
        });
        courseCount += 1;
        if (hasSchedule) scheduleCount += 1;
        gradeCount += 3;
      }
    }
  });

  console.log(`Replaced preview data for user ${userId}: ${SEMESTER_COUNT} semesters, ${courseCount} generated courses, ${scheduleCount} schedules, ${gradeCount} grade components.`);
  console.log('Preview data is persisted in the database and marked [MENTORAI_UI_SAMPLE_V1].');
}

const prisma = new PrismaClient({ datasources: { db: { url: env.DIRECT_URL } } });

main()
  .catch((error) => {
    console.error('Academic UI preview seed failed:', error?.code || error?.name || 'unknown error');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
