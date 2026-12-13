import prisma from '../config/database';
import {
  convertScore10ToGrade,
  IUH_GRADING_SCALE,
  IUH_PERIOD_CONFIG,
} from '../config/grading.config';
import { loadCurriculumTemplatesFromFile } from '../config/curriculum-templates.config';
import {
  CourseStatus,
  CurriculumGroupType,
  MaterialType,
  PrerequisiteType,
} from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import {
  CurriculumCourseInput,
  CurriculumImportPayload,
  GradingScaleRule,
} from '../types';
import { storageProvider } from '../utils/storage.provider';
import {
  computeTotalRequiredCredits,
  normalizeCourseNameAndConditional,
  parsePrerequisiteExpression,
} from './curriculum-import.service';
import {
  formatPrereqFlag,
  formatPrerequisiteExpression,
} from './prerequisite.service';
import { userResetService } from './user-reset.service';

export interface CurriculumReplaceOptions {
  confirmReset?: boolean;
  password?: string;
}

export class CurriculumService {
  private lastSyncedMtimeMs: number | null = null;
  private syncInFlight: Promise<void> | null = null;

  /**
   * Đồng bộ toàn bộ Template Niên giám mẫu từ file JSON lên bảng curriculum_templates
   * Chỉ chạy upsert khi file JSON thay đổi (theo mtimeMs) để tránh ghi thừa vào DB.
   */
  private async syncJsonTemplatesToDb() {
    const { mtimeMs, templates } = loadCurriculumTemplatesFromFile();
    if (this.lastSyncedMtimeMs === mtimeMs) {
      return;
    }

    if (this.syncInFlight) {
      await this.syncInFlight;
      if (this.lastSyncedMtimeMs === mtimeMs) {
        return;
      }
    }

    this.syncInFlight = (async () => {
      for (const tpl of templates) {
        const storedTemplateData = {
          ...tpl.payload,
          description: tpl.description,
          tags: tpl.tags,
        };
        await prisma.curriculumTemplate.upsert({
          where: { code: tpl.code },
          update: {
            name: tpl.name,
            university: tpl.university,
            major: tpl.major,
            cohort: tpl.cohort,
            total_credits: tpl.totalCredits,
            grading_scale: tpl.payload.gradingScale as any,
            period_config: tpl.payload.periodConfig as any,
            template_data: storedTemplateData as any,
            is_active: true,
          },
          create: {
            code: tpl.code,
            name: tpl.name,
            university: tpl.university,
            major: tpl.major,
            cohort: tpl.cohort,
            total_credits: tpl.totalCredits,
            grading_scale: tpl.payload.gradingScale as any,
            period_config: tpl.payload.periodConfig as any,
            template_data: storedTemplateData as any,
            is_active: true,
          },
        });
      }
      this.lastSyncedMtimeMs = mtimeMs;
    })();

    try {
      await this.syncInFlight;
    } finally {
      this.syncInFlight = null;
    }
  }

  /**
   * Lấy danh sách Template Niên giám mẫu (đồng bộ từ tệp JSON cấu hình)
   */
  async listTemplates() {
    await this.syncJsonTemplatesToDb();

    const templates = await prisma.curriculumTemplate.findMany({
      where: { is_active: true },
      orderBy: { id: 'asc' },
    });

    return templates.map((t) => {
      const tplData = (t.template_data || {}) as {
        description?: string;
        tags?: string[];
        semesters?: Array<{ groups?: Array<{ courses?: unknown[] }> }>;
      };
      const semesters = Array.isArray(tplData.semesters) ? tplData.semesters : [];
      const semesterCount = semesters.length;
      const courseCount = semesters.reduce(
        (sum, sem) =>
          sum +
          (Array.isArray(sem.groups)
            ? sem.groups.reduce(
                (gSum, grp) => gSum + (Array.isArray(grp.courses) ? grp.courses.length : 0),
                0
              )
            : 0),
        0
      );

      return {
        id: t.id.toString(),
        code: t.code,
        name: t.name,
        university: t.university,
        major: t.major,
        cohort: t.cohort,
        totalCredits: t.total_credits,
        description: typeof tplData.description === 'string' ? tplData.description : undefined,
        tags: Array.isArray(tplData.tags) ? tplData.tags : undefined,
        semesterCount,
        courseCount,
      };
    });
  }

  /**
   * Lấy toàn bộ Niên giám của sinh viên kèm trạng thái Đạt & điểm cao nhất đồng bộ từ các Học kỳ
   */
  async getUserCurriculum(userId: bigint) {
    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
      include: {
        semesters: {
          orderBy: { semester_order: 'asc' },
          include: {
            groups: {
              orderBy: { sort_order: 'asc' },
              include: {
                courses: {
                  orderBy: { sort_order: 'asc' },
                  include: {
                    prerequisites: {
                      include: {
                        required_course: {
                          select: {
                            id: true,
                            subject_code: true,
                            course_code: true,
                            name: true,
                          },
                        },
                      },
                    },
                    enrolled_courses: {
                      where: {
                        user_id: userId,
                        status: { not: CourseStatus.WITHDRAWN },
                      },
                      include: {
                        semester: {
                          select: {
                            id: true,
                            name: true,
                            term_order: true,
                            status: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!curriculum) {
      return null;
    }

    const formattedSemesters = curriculum.semesters.map((sem) => {
      const formattedGroups = sem.groups.map((grp) => {
        let groupEarnedCredits = 0;
        let groupListedCredits = 0;

        const formattedCourses = grp.courses.map((course) => {
          const enrollments = course.enrolled_courses;
          const isPassed = enrollments.some(
            (e) => e.is_pass === true || e.status === CourseStatus.PASSED
          );

          // Tìm lần học có điểm tổng kết hệ 10 cao nhất (quy tắc học lại / học cải thiện)
          const gradedEnrollments = enrollments
            .filter((e) => e.final_score_10 !== null)
            .sort((a, b) => Number(b.final_score_10) - Number(a.final_score_10));

          const bestEnrollment = gradedEnrollments[0] || null;

          let currentStatus: string = 'NOT_STARTED';
          if (isPassed) {
            currentStatus = 'PASSED';
          } else if (enrollments.some((e) => e.status === CourseStatus.IN_PROGRESS)) {
            currentStatus = 'IN_PROGRESS';
          } else if (enrollments.some((e) => e.status === CourseStatus.FAILED)) {
            currentStatus = 'FAILED';
          } else if (enrollments.some((e) => e.status === CourseStatus.PLANNED)) {
            currentStatus = 'PLANNED';
          }

          if (!course.is_conditional) {
            groupListedCredits += course.credits;
            if (isPassed) {
              groupEarnedCredits += course.credits;
            }
          }

          return {
            id: course.id.toString(),
            subjectCode: course.subject_code,
            courseCode: course.course_code,
            name: course.name,
            credits: course.credits,
            theoryPeriods: course.theory_periods,
            practicePeriods: course.practice_periods,
            isConditional: course.is_conditional,
            syllabusUrl: course.syllabus_url,
            syllabusSummary: course.syllabus_summary,
            sortOrder: course.sort_order,
            prerequisiteExpression: formatPrerequisiteExpression(course.prerequisites),
            prerequisites: course.prerequisites.map((p) => ({
              id: p.id.toString(),
              type: p.type,
              flag: formatPrereqFlag(p.type),
              requiredCourseId: p.required_course.id.toString(),
              requiredSubjectCode: p.required_course.subject_code,
              requiredCourseName: p.required_course.name,
            })),
            isPassed,
            currentStatus,
            attemptsCount: enrollments.length,
            bestResult: bestEnrollment
              ? {
                  courseId: bestEnrollment.id.toString(),
                  semesterId: bestEnrollment.semester.id.toString(),
                  semesterName: bestEnrollment.semester.name,
                  finalScore10: Number(bestEnrollment.final_score_10),
                  finalScore4:
                    bestEnrollment.final_score_4 !== null
                      ? Number(bestEnrollment.final_score_4)
                      : null,
                  letterGrade: bestEnrollment.letter_grade,
                  isPass: bestEnrollment.is_pass,
                }
              : null,
          };
        });

        const effectiveEarnedCredits =
          grp.group_type === CurriculumGroupType.ELECTIVE && grp.required_credits > 0
            ? Math.min(groupEarnedCredits, grp.required_credits)
            : groupEarnedCredits;

        return {
          id: grp.id.toString(),
          name: grp.name,
          groupType: grp.group_type,
          requiredCredits: grp.required_credits,
          listedCredits: groupListedCredits,
          earnedCredits: groupEarnedCredits,
          effectiveEarnedCredits,
          isCompleted:
            grp.required_credits > 0
              ? groupEarnedCredits >= grp.required_credits
              : formattedCourses
                  .filter((c) => !c.isConditional)
                  .every((c) => c.isPassed),
          sortOrder: grp.sort_order,
          courses: formattedCourses,
        };
      });

      const semesterRequiredCredits = formattedGroups.reduce(
        (sum, g) => sum + g.requiredCredits,
        0
      );
      const semesterEarnedCredits = formattedGroups.reduce(
        (sum, g) => sum + g.effectiveEarnedCredits,
        0
      );

      return {
        id: sem.id.toString(),
        semesterOrder: sem.semester_order,
        name: sem.name,
        requiredCredits: semesterRequiredCredits,
        earnedCredits: semesterEarnedCredits,
        groups: formattedGroups,
      };
    });

    return {
      id: curriculum.id.toString(),
      userId: curriculum.user_id.toString(),
      name: curriculum.name,
      university: curriculum.university,
      major: curriculum.major,
      cohort: curriculum.cohort,
      totalRequiredCredits: curriculum.total_required_credits,
      sourceTemplateCode: curriculum.source_template_code,
      gradingScale: curriculum.grading_scale,
      periodConfig: curriculum.period_config,
      semesters: formattedSemesters,
      updatedAt: curriculum.updated_at,
    };
  }

  /**
   * Lấy payload Template Niên giám mẫu để người dùng xem trước & chỉnh sửa trước khi lưu
   */
  async getTemplatePayload(templateCode: string): Promise<CurriculumImportPayload> {
    await this.syncJsonTemplatesToDb(); // Đảm bảo template từ JSON đã được đồng bộ

    const tpl = await prisma.curriculumTemplate.findUnique({
      where: { code: templateCode },
    });

    if (!tpl) {
      throw new AppError(
        404,
        'ERR_ACAD_TEMPLATE_NOT_FOUND',
        `Không tìm thấy Template Niên giám với mã "${templateCode}".`
      );
    }

    const rawPayload = JSON.parse(JSON.stringify(tpl.template_data)) as CurriculumImportPayload;
    return {
      ...rawPayload,
      sourceTemplateCode: tpl.code,
      gradingScale: (tpl.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE,
      periodConfig: (tpl.period_config as any) || IUH_PERIOD_CONFIG,
    };
  }

  /**
   * Khởi tạo Niên giám từ mã Template mẫu (VD: "IUH_KTPM")
   */
  async initFromTemplate(
    userId: bigint,
    templateCode: string,
    replaceExisting = true,
    options?: CurriculumReplaceOptions
  ) {
    await this.syncJsonTemplatesToDb(); // Đảm bảo template từ JSON đã được đồng bộ

    const tpl = await prisma.curriculumTemplate.findUnique({
      where: { code: templateCode },
    });

    if (!tpl) {
      throw new AppError(
        404,
        'ERR_ACAD_TEMPLATE_NOT_FOUND',
        `Không tìm thấy Template Niên giám với mã "${templateCode}".`
      );
    }

    const rawPayload = JSON.parse(JSON.stringify(tpl.template_data)) as CurriculumImportPayload;
    const payload: CurriculumImportPayload = {
      ...rawPayload,
      sourceTemplateCode: tpl.code,
      gradingScale: (tpl.grading_scale as unknown as GradingScaleRule[]) || IUH_GRADING_SCALE,
      periodConfig: (tpl.period_config as any) || IUH_PERIOD_CONFIG,
    };

    return this.importCurriculumPayload(userId, payload, replaceExisting, options);
  }

  /**
   * Lưu toàn bộ cấu trúc Niên giám (từ JSON hoặc Excel đã parse) trong 1 Transaction
   */
  async importCurriculumPayload(
    userId: bigint,
    payload: CurriculumImportPayload,
    replaceExisting = true,
    options?: CurriculumReplaceOptions
  ) {
    const [existing, semesterCount] = await Promise.all([
      prisma.curriculum.findUnique({
        where: { user_id: userId },
      }),
      prisma.semester.count({
        where: { user_id: userId },
      }),
    ]);

    if (existing && !replaceExisting) {
      throw new AppError(
        409,
        'ERR_ACAD_CURRICULUM_EXISTS',
        'Sinh viên đã có khung Niên giám. Truyền replaceExisting=true nếu muốn ghi đè khung mới.'
      );
    }

    const requiresDataReset = Boolean(existing && semesterCount > 0);
    if (requiresDataReset) {
      if (!options?.confirmReset || !options?.password || !options.password.trim()) {
        throw new AppError(
          400,
          'ERR_ACAD_CURRICULUM_RESET_CONFIRMATION_REQUIRED',
          'Bạn đã thiết lập học kỳ. Thay đổi niên giám sẽ xóa toàn bộ dữ liệu học tập, nhiệm vụ và lịch sử AI trước đó. Vui lòng xác nhận và nhập mật khẩu để tiếp tục.',
          {
            requiresPasswordConfirmation: true,
            semesterCount,
          }
        );
      }

      await userResetService.verifyUserPassword(userId, options.password);
    }

    const localMaterialFiles = requiresDataReset
      ? await prisma.courseMaterial.findMany({
          where: {
            user_id: userId,
            material_type: MaterialType.FILE,
            storage_provider: 'LOCAL',
            file_path: { not: null },
          },
          select: { file_path: true },
        })
      : [];

    const totalRequired =
      payload.totalRequiredCredits && payload.totalRequiredCredits > 0
        ? payload.totalRequiredCredits
        : computeTotalRequiredCredits(payload.semesters);

    const warnings: string[] = [];

    await prisma.$transaction(
      async (tx) => {
        if (requiresDataReset) {
          await tx.courseMaterial.deleteMany({ where: { user_id: userId } });
          await tx.course.deleteMany({ where: { user_id: userId } });
          await tx.semester.deleteMany({ where: { user_id: userId } });
        }

        if (existing) {
          await tx.curriculum.delete({ where: { id: existing.id } });
        }

        const createdCurriculum = await tx.curriculum.create({
          data: {
            user_id: userId,
            name: payload.name,
            university: payload.university || null,
            major: payload.major || null,
            cohort: payload.cohort || null,
            total_required_credits: totalRequired,
            grading_scale: (payload.gradingScale || IUH_GRADING_SCALE) as any,
            period_config: (payload.periodConfig || IUH_PERIOD_CONFIG) as any,
            source_template_code: payload.sourceTemplateCode || null,
          },
        });

        const semesterOrderToId = new Map<number, bigint>();
        if (payload.semesters.length > 0) {
          const createdSemesters = await tx.curriculumSemester.createManyAndReturn({
            data: payload.semesters.map((semInput) => ({
              curriculum_id: createdCurriculum.id,
              semester_order: semInput.semesterOrder,
              name: semInput.name || `Học kỳ ${semInput.semesterOrder}`,
            })),
            select: {
              id: true,
              semester_order: true,
            },
          });

          for (const sem of createdSemesters) {
            semesterOrderToId.set(sem.semester_order, sem.id);
          }
        }

        const groupEntries: Array<{
          courses: CurriculumCourseInput[];
          data: {
            curriculum_semester_id: bigint;
            name: string;
            group_type: CurriculumGroupType;
            required_credits: number;
            sort_order: number;
          };
        }> = [];

        for (const semInput of payload.semesters) {
          const semesterId = semesterOrderToId.get(semInput.semesterOrder);
          if (!semesterId) continue;

          for (let gIdx = 0; gIdx < semInput.groups.length; gIdx++) {
            const grpInput = semInput.groups[gIdx];
            const computedCompulsorySum = grpInput.courses.reduce((sum, c) => {
              const { isConditional } = normalizeCourseNameAndConditional(c.name, c.isConditional);
              return isConditional ? sum : sum + Math.max(0, Number(c.credits || 0));
            }, 0);

            const requiredCredits =
              grpInput.groupType === 'ELECTIVE'
                ? Math.max(0, Number(grpInput.requiredCredits || 0))
                : grpInput.requiredCredits && grpInput.requiredCredits > 0
                  ? grpInput.requiredCredits
                  : computedCompulsorySum;

            groupEntries.push({
              courses: grpInput.courses,
              data: {
                curriculum_semester_id: semesterId,
                name: grpInput.name,
                group_type:
                  grpInput.groupType === 'ELECTIVE'
                    ? CurriculumGroupType.ELECTIVE
                    : CurriculumGroupType.COMPULSORY,
                required_credits: requiredCredits,
                sort_order: grpInput.sortOrder ?? gIdx + 1,
              },
            });
          }
        }

        const createdGroups =
          groupEntries.length > 0
            ? await tx.curriculumGroup.createManyAndReturn({
                data: groupEntries.map((g) => g.data),
                select: { id: true },
              })
            : [];

        const seenSubjectCodes = new Set<string>();
        const courseRows: Array<{
          curriculum_id: bigint;
          group_id: bigint;
          subject_code: string;
          course_code: string | null;
          name: string;
          credits: number;
          theory_periods: number;
          practice_periods: number;
          is_conditional: boolean;
          syllabus_url: string | null;
          syllabus_summary: string | null;
          sort_order: number;
        }> = [];
        const pendingPrereqs: Array<{
          courseSubjectCode: string;
          prereqSubjectCode: string;
          type: PrerequisiteType;
        }> = [];

        for (let idx = 0; idx < groupEntries.length; idx++) {
          const groupId = createdGroups[idx]?.id;
          if (!groupId) continue;

          const courses = groupEntries[idx].courses;
          for (let cIdx = 0; cIdx < courses.length; cIdx++) {
            const cInput = courses[cIdx];
            const subjectCode = String(cInput.subjectCode).trim();

            if (seenSubjectCodes.has(subjectCode)) {
              warnings.push(
                `Mã môn học "${subjectCode}" xuất hiện trùng lặp trong khung chương trình, đã bỏ qua bản ghi trùng.`
              );
              continue;
            }
            seenSubjectCodes.add(subjectCode);

            const { cleanName, isConditional } = normalizeCourseNameAndConditional(
              cInput.name,
              cInput.isConditional
            );

            courseRows.push({
              curriculum_id: createdCurriculum.id,
              group_id: groupId,
              subject_code: subjectCode,
              course_code: cInput.courseCode ? String(cInput.courseCode).trim() : null,
              name: cleanName,
              credits: Math.max(0, Number(cInput.credits || 0)),
              theory_periods: Math.max(0, Number(cInput.theoryPeriods || 0)),
              practice_periods: Math.max(0, Number(cInput.practicePeriods || 0)),
              is_conditional: isConditional,
              syllabus_url: cInput.syllabusUrl || null,
              syllabus_summary: cInput.syllabusSummary || null,
              sort_order: cInput.sortOrder ?? cIdx + 1,
            });

            const parsedPrereqs = parsePrerequisiteExpression(cInput.prerequisites);
            for (const p of parsedPrereqs) {
              pendingPrereqs.push({
                courseSubjectCode: subjectCode,
                prereqSubjectCode: p.subjectCode,
                type: p.type as PrerequisiteType,
              });
            }
          }
        }

        const subjectCodeToCourseId = new Map<string, bigint>();
        if (courseRows.length > 0) {
          const createdCourses = await tx.curriculumCourse.createManyAndReturn({
            data: courseRows,
            select: {
              id: true,
              subject_code: true,
            },
          });

          for (const course of createdCourses) {
            subjectCodeToCourseId.set(course.subject_code, course.id);
          }
        }

        // Tạo các liên kết điều kiện (a/b/c) sau khi tất cả môn đã có ID
        const seenPrereqPairs = new Set<string>();
        const prereqRows: Array<{
          course_id: bigint;
          required_course_id: bigint;
          type: PrerequisiteType;
        }> = [];

        for (const item of pendingPrereqs) {
          const courseId = subjectCodeToCourseId.get(item.courseSubjectCode);
          if (!courseId) continue;

          const reqId = subjectCodeToCourseId.get(item.prereqSubjectCode);
          if (!reqId) {
            warnings.push(
              `Môn "${item.courseSubjectCode}" tham chiếu tới mã môn điều kiện "${item.prereqSubjectCode}" không có trong Niên giám.`
            );
            continue;
          }
          if (reqId === courseId) {
            continue;
          }

          const pairKey = `${courseId}:${reqId}`;
          if (seenPrereqPairs.has(pairKey)) {
            continue;
          }
          seenPrereqPairs.add(pairKey);

          prereqRows.push({
            course_id: courseId,
            required_course_id: reqId,
            type: item.type,
          });
        }

        if (prereqRows.length > 0) {
          await tx.curriculumPrerequisite.createMany({
            data: prereqRows,
            skipDuplicates: true,
          });
        }

        // Tự động kết nối lại các lớp môn học (Course) đã tạo trước đó theo subject_code (chỉ khi không reset toàn bộ dữ liệu)
        if (!requiresDataReset && subjectCodeToCourseId.size > 0) {
          const matchingCourses = await tx.course.findMany({
            where: {
              user_id: userId,
              subject_code: {
                in: Array.from(subjectCodeToCourseId.keys()),
              },
            },
            select: {
              subject_code: true,
            },
            distinct: ['subject_code'],
          });

          for (const matched of matchingCourses) {
            if (!matched.subject_code) continue;
            const currCourseId = subjectCodeToCourseId.get(matched.subject_code);
            if (!currCourseId) continue;

            await tx.course.updateMany({
              where: {
                user_id: userId,
                subject_code: matched.subject_code,
              },
              data: {
                curriculum_course_id: currCourseId,
              },
            });
          }
        }
      },
      {
        maxWait: 10000,
        timeout: 30000,
      }
    );

    if (requiresDataReset) {
      await Promise.allSettled(
        localMaterialFiles.map((m) =>
          m.file_path ? storageProvider.deleteFile(m.file_path) : Promise.resolve()
        )
      );
      const downstream = await userResetService.clearDownstreamUserData(userId);
      warnings.push(...downstream.warnings);
    }

    const curriculum = await this.getUserCurriculum(userId);
    return { curriculum, warnings, resetPerformed: requiresDataReset };
  }

  /**
   * Thêm lẻ một môn học mới vào Niên giám của sinh viên (tự tạo Học kỳ / Nhóm nếu chưa có)
   */
  async addSingleCourseToCurriculum(
    userId: bigint,
    params: {
      semesterOrder: number;
      semesterName?: string;
      groupType: 'COMPULSORY' | 'ELECTIVE';
      groupName?: string;
      requiredGroupCredits?: number;
      course: CurriculumCourseInput;
    }
  ) {
    const { semesterOrder, semesterName, groupType, groupName, requiredGroupCredits, course } =
      params;

    const warnings: string[] = [];

    await prisma.$transaction(async (tx) => {
      let curriculum = await tx.curriculum.findUnique({
        where: { user_id: userId },
      });

      if (!curriculum) {
        curriculum = await tx.curriculum.create({
          data: {
            user_id: userId,
            name: 'Chương trình đào tạo cá nhân',
            grading_scale: IUH_GRADING_SCALE as any,
            period_config: IUH_PERIOD_CONFIG as any,
            total_required_credits: 0,
          },
        });
      }

      const subjectCode = String(course.subjectCode).trim();
      const dup = await tx.curriculumCourse.findUnique({
        where: {
          curriculum_id_subject_code: {
            curriculum_id: curriculum.id,
            subject_code: subjectCode,
          },
        },
      });
      if (dup) {
        throw new AppError(
          409,
          'ERR_ACAD_DUPLICATE_SUBJECT_CODE',
          `Mã môn học "${subjectCode}" đã tồn tại trong Niên giám của bạn.`
        );
      }

      let sem = await tx.curriculumSemester.findUnique({
        where: {
          curriculum_id_semester_order: {
            curriculum_id: curriculum.id,
            semester_order: semesterOrder,
          },
        },
      });

      if (!sem) {
        sem = await tx.curriculumSemester.create({
          data: {
            curriculum_id: curriculum.id,
            semester_order: semesterOrder,
            name: semesterName || `Học kỳ ${semesterOrder}`,
          },
        });
      }

      const targetGroupType =
        groupType === 'ELECTIVE'
          ? CurriculumGroupType.ELECTIVE
          : CurriculumGroupType.COMPULSORY;
      const defaultGroupName =
        targetGroupType === CurriculumGroupType.ELECTIVE
          ? 'Học phần tự chọn'
          : 'Học phần bắt buộc';
      const resolvedGroupName = groupName?.trim() || defaultGroupName;

      let group = await tx.curriculumGroup.findFirst({
        where: {
          curriculum_semester_id: sem.id,
          group_type: targetGroupType,
          name: resolvedGroupName,
        },
      });

      const { cleanName, isConditional } = normalizeCourseNameAndConditional(
        course.name,
        course.isConditional
      );
      const credits = Math.max(0, Number(course.credits || 0));

      if (!group) {
        const groupCount = await tx.curriculumGroup.count({
          where: { curriculum_semester_id: sem.id },
        });
        group = await tx.curriculumGroup.create({
          data: {
            curriculum_semester_id: sem.id,
            name: resolvedGroupName,
            group_type: targetGroupType,
            required_credits:
              requiredGroupCredits !== undefined
                ? requiredGroupCredits
                : targetGroupType === CurriculumGroupType.COMPULSORY && !isConditional
                  ? credits
                  : 0,
            sort_order: groupCount + 1,
          },
        });
      } else if (requiredGroupCredits !== undefined) {
        group = await tx.curriculumGroup.update({
          where: { id: group.id },
          data: { required_credits: requiredGroupCredits },
        });
      } else if (targetGroupType === CurriculumGroupType.COMPULSORY && !isConditional) {
        group = await tx.curriculumGroup.update({
          where: { id: group.id },
          data: { required_credits: group.required_credits + credits },
        });
      }

      const courseCount = await tx.curriculumCourse.count({
        where: { group_id: group.id },
      });

      const createdCourse = await tx.curriculumCourse.create({
        data: {
          curriculum_id: curriculum.id,
          group_id: group.id,
          subject_code: subjectCode,
          course_code: course.courseCode ? String(course.courseCode).trim() : null,
          name: cleanName,
          credits,
          theory_periods: Math.max(0, Number(course.theoryPeriods || 0)),
          practice_periods: Math.max(0, Number(course.practicePeriods || 0)),
          is_conditional: isConditional,
          syllabus_url: course.syllabusUrl || null,
          syllabus_summary: course.syllabusSummary || null,
          sort_order: course.sortOrder ?? courseCount + 1,
        },
      });

      const parsedPrereqs = parsePrerequisiteExpression(course.prerequisites);
      for (const p of parsedPrereqs) {
        const reqCourse = await tx.curriculumCourse.findUnique({
          where: {
            curriculum_id_subject_code: {
              curriculum_id: curriculum.id,
              subject_code: p.subjectCode,
            },
          },
        });
        if (!reqCourse) {
          warnings.push(
            `Mã môn điều kiện "${p.subjectCode}" chưa có trong Niên giám nên chưa được gắn liên kết.`
          );
          continue;
        }
        if (reqCourse.id !== createdCourse.id) {
          await tx.curriculumPrerequisite.create({
            data: {
              course_id: createdCourse.id,
              required_course_id: reqCourse.id,
              type: p.type as PrerequisiteType,
            },
          });
        }
      }

      // Liên kết các lớp học thực tế nếu trùng subject_code
      await tx.course.updateMany({
        where: { user_id: userId, subject_code: subjectCode },
        data: { curriculum_course_id: createdCourse.id },
      });

      await this.recalculateCurriculumTotalCreditsTx(tx, curriculum.id);
    });

    const updatedCurriculum = await this.getUserCurriculum(userId);
    return { curriculum: updatedCurriculum, warnings };
  }

  /**
   * Cập nhật thông tin môn học trong Niên giám (số TC, tiết LT/TH, môn *, nhóm bắt buộc/tự chọn, điều kiện tiên quyết)
   */
  async updateCurriculumCourse(
    userId: bigint,
    curriculumCourseId: bigint,
    input: {
      subjectCode?: string;
      courseCode?: string | null;
      name?: string;
      credits?: number;
      theoryPeriods?: number;
      practicePeriods?: number;
      isConditional?: boolean;
      syllabusUrl?: string | null;
      syllabusSummary?: string | null;
      sortOrder?: number;
      semesterOrder?: number;
      groupType?: 'COMPULSORY' | 'ELECTIVE';
      groupName?: string;
      requiredGroupCredits?: number;
      prerequisites?: any;
    }
  ) {
    const existingCourse = await prisma.curriculumCourse.findUnique({
      where: { id: curriculumCourseId },
      include: {
        curriculum: true,
        group: {
          include: { semester: true },
        },
      },
    });

    if (!existingCourse || existingCourse.curriculum.user_id !== userId) {
      throw new AppError(
        404,
        'ERR_ACAD_COURSE_NOT_FOUND',
        'Không tìm thấy môn học trong Niên giám của bạn.'
      );
    }

    const warnings: string[] = [];

    await prisma.$transaction(async (tx) => {
      let targetGroupId = existingCourse.group_id;

      // Nếu người dùng chuyển môn sang Học kỳ dự kiến khác hoặc đổi Nhóm Bắt buộc / Tự chọn
      if (input.semesterOrder !== undefined || input.groupType !== undefined || input.groupName !== undefined) {
        const targetSemOrder = input.semesterOrder ?? existingCourse.group.semester.semester_order;
        let sem = await tx.curriculumSemester.findUnique({
          where: {
            curriculum_id_semester_order: {
              curriculum_id: existingCourse.curriculum_id,
              semester_order: targetSemOrder,
            },
          },
        });
        if (!sem) {
          sem = await tx.curriculumSemester.create({
            data: {
              curriculum_id: existingCourse.curriculum_id,
              semester_order: targetSemOrder,
              name: `Học kỳ ${targetSemOrder}`,
            },
          });
        }

        const resolvedType = input.groupType
          ? input.groupType === 'ELECTIVE'
            ? CurriculumGroupType.ELECTIVE
            : CurriculumGroupType.COMPULSORY
          : existingCourse.group.group_type;

        const defaultName =
          resolvedType === CurriculumGroupType.ELECTIVE
            ? 'Học phần tự chọn'
            : 'Học phần bắt buộc';
        const resolvedName = input.groupName?.trim() || defaultName;

        let targetGroup = await tx.curriculumGroup.findFirst({
          where: {
            curriculum_semester_id: sem.id,
            group_type: resolvedType,
            name: resolvedName,
          },
        });

        if (!targetGroup) {
          targetGroup = await tx.curriculumGroup.create({
            data: {
              curriculum_semester_id: sem.id,
              name: resolvedName,
              group_type: resolvedType,
              required_credits: input.requiredGroupCredits ?? 0,
            },
          });
        } else if (input.requiredGroupCredits !== undefined) {
          targetGroup = await tx.curriculumGroup.update({
            where: { id: targetGroup.id },
            data: { required_credits: input.requiredGroupCredits },
          });
        }

        targetGroupId = targetGroup.id;
      } else if (input.requiredGroupCredits !== undefined) {
        await tx.curriculumGroup.update({
          where: { id: existingCourse.group_id },
          data: { required_credits: input.requiredGroupCredits },
        });
      }

      const nameAndCond =
        input.name !== undefined
          ? normalizeCourseNameAndConditional(input.name, input.isConditional)
          : {
              cleanName: existingCourse.name,
              isConditional:
                input.isConditional !== undefined
                  ? input.isConditional
                  : existingCourse.is_conditional,
            };

      const updated = await tx.curriculumCourse.update({
        where: { id: curriculumCourseId },
        data: {
          group_id: targetGroupId,
          subject_code: input.subjectCode ? input.subjectCode.trim() : undefined,
          course_code: input.courseCode !== undefined ? input.courseCode : undefined,
          name: nameAndCond.cleanName,
          credits: input.credits !== undefined ? input.credits : undefined,
          theory_periods: input.theoryPeriods !== undefined ? input.theoryPeriods : undefined,
          practice_periods:
            input.practicePeriods !== undefined ? input.practicePeriods : undefined,
          is_conditional: nameAndCond.isConditional,
          syllabus_url: input.syllabusUrl !== undefined ? input.syllabusUrl : undefined,
          syllabus_summary:
            input.syllabusSummary !== undefined ? input.syllabusSummary : undefined,
          sort_order: input.sortOrder !== undefined ? input.sortOrder : undefined,
        },
      });

      // Cập nhật danh sách điều kiện tiên quyết (a/b/c) nếu truyền vào
      if (input.prerequisites !== undefined) {
        await tx.curriculumPrerequisite.deleteMany({
          where: { course_id: curriculumCourseId },
        });

        const parsedPrereqs = parsePrerequisiteExpression(input.prerequisites);
        for (const p of parsedPrereqs) {
          const reqCourse = await tx.curriculumCourse.findUnique({
            where: {
              curriculum_id_subject_code: {
                curriculum_id: existingCourse.curriculum_id,
                subject_code: p.subjectCode,
              },
            },
          });
          if (!reqCourse) {
            warnings.push(`Mã môn điều kiện "${p.subjectCode}" không tồn tại trong Niên giám.`);
            continue;
          }
          if (reqCourse.id !== curriculumCourseId) {
            await tx.curriculumPrerequisite.create({
              data: {
                course_id: curriculumCourseId,
                required_course_id: reqCourse.id,
                type: p.type as PrerequisiteType,
              },
            });
          }
        }
      }

      // Đồng bộ cờ môn điều kiện (*) sang các lớp học thực tế đang liên kết
      if (input.isConditional !== undefined || input.credits !== undefined) {
        await tx.course.updateMany({
          where: {
            user_id: userId,
            curriculum_course_id: updated.id,
          },
          data: {
            is_conditional: updated.is_conditional,
            credits: updated.credits,
          },
        });
      }

      await this.recalculateCompulsoryGroupCreditsTx(tx, existingCourse.group_id);
      if (targetGroupId !== existingCourse.group_id) {
        await this.recalculateCompulsoryGroupCreditsTx(tx, targetGroupId);
      }
      await this.recalculateCurriculumTotalCreditsTx(tx, existingCourse.curriculum_id);
    });

    const curriculum = await this.getUserCurriculum(userId);
    return { curriculum, warnings };
  }

  /**
   * Xóa môn học khỏi Niên giám
   */
  async deleteCurriculumCourse(userId: bigint, curriculumCourseId: bigint) {
    const existingCourse = await prisma.curriculumCourse.findUnique({
      where: { id: curriculumCourseId },
      include: { curriculum: true },
    });

    if (!existingCourse || existingCourse.curriculum.user_id !== userId) {
      throw new AppError(
        404,
        'ERR_ACAD_COURSE_NOT_FOUND',
        'Không tìm thấy môn học trong Niên giám của bạn.'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.curriculumCourse.delete({
        where: { id: curriculumCourseId },
      });
      await this.recalculateCompulsoryGroupCreditsTx(tx, existingCourse.group_id);
      await this.recalculateCurriculumTotalCreditsTx(tx, existingCourse.curriculum_id);
    });
  }

  /**
   * Xem tiến độ tích lũy tín chỉ, môn điều kiện (*), CPA hiện tại & danh sách môn đủ điều kiện đăng ký tiếp theo
   */
  async getCurriculumProgress(userId: bigint) {
    const curriculum = await prisma.curriculum.findUnique({
      where: { user_id: userId },
      include: {
        semesters: {
          orderBy: { semester_order: 'asc' },
          include: {
            groups: {
              orderBy: { sort_order: 'asc' },
              include: {
                courses: {
                  orderBy: { sort_order: 'asc' },
                  include: {
                    prerequisites: {
                      include: {
                        required_course: {
                          select: {
                            id: true,
                            subject_code: true,
                            name: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!curriculum) {
      // A student may not have a curriculum yet (new account, unsupported
      // university/major, or not imported). This is an empty state, not an error.
      return null;
    }

    const userCourses = await prisma.course.findMany({
      where: {
        user_id: userId,
        status: { not: CourseStatus.WITHDRAWN },
      },
      include: {
        semester: {
          select: { id: true, name: true, term_order: true, status: true },
        },
      },
    });

    // Gom kết quả học tập theo curriculum_course_id
    const passedCourseIds = new Set<string>();
    const studiedOrInProgressCourseIds = new Set<string>();
    const inProgressCourseIds = new Set<string>();

    for (const c of userCourses) {
      if (!c.curriculum_course_id) continue;
      const cid = c.curriculum_course_id.toString();

      if (c.is_pass === true || c.status === CourseStatus.PASSED) {
        passedCourseIds.add(cid);
        studiedOrInProgressCourseIds.add(cid);
      } else if (c.status === CourseStatus.FAILED) {
        studiedOrInProgressCourseIds.add(cid);
      } else if (c.status === CourseStatus.IN_PROGRESS) {
        inProgressCourseIds.add(cid);
        studiedOrInProgressCourseIds.add(cid);
      }
    }

    // 1. Thống kê tín chỉ Bắt buộc / Tự chọn / Học phần điều kiện (*)
    let compulsoryRequiredCredits = 0;
    let compulsoryEarnedCredits = 0;
    let compulsoryTotalCourses = 0;
    let compulsoryPassedCourses = 0;

    let electiveRequiredCredits = 0;
    let electiveEffectiveEarnedCredits = 0;
    let electiveRawEarnedCredits = 0;
    const electiveGroupsProgress: Array<{
      groupId: string;
      semesterOrder: number;
      groupName: string;
      requiredCredits: number;
      earnedCredits: number;
      remainingCredits: number;
      isCompleted: boolean;
    }> = [];

    const conditionalItems: Array<{
      curriculumCourseId: string;
      subjectCode: string;
      name: string;
      credits: number;
      semesterOrder: number;
      isPassed: boolean;
      status: string;
    }> = [];

    const allNonPassedCandidates: Array<{
      course: (typeof curriculum.semesters)[0]['groups'][0]['courses'][0];
      semesterOrder: number;
      groupType: CurriculumGroupType;
      groupName: string;
      isGroupAlreadyFulfilled: boolean;
    }> = [];

    for (const sem of curriculum.semesters) {
      for (const grp of sem.groups) {
        if (grp.group_type === CurriculumGroupType.COMPULSORY) {
          compulsoryRequiredCredits += grp.required_credits;
          for (const c of grp.courses) {
            const cid = c.id.toString();
            const isPassed = passedCourseIds.has(cid);
            const isInProg = inProgressCourseIds.has(cid);

            if (c.is_conditional) {
              conditionalItems.push({
                curriculumCourseId: cid,
                subjectCode: c.subject_code,
                name: c.name,
                credits: c.credits,
                semesterOrder: sem.semester_order,
                isPassed,
                status: isPassed ? 'PASSED' : isInProg ? 'IN_PROGRESS' : 'REMAINING',
              });
            } else {
              compulsoryTotalCourses += 1;
              if (isPassed) {
                compulsoryPassedCourses += 1;
                compulsoryEarnedCredits += c.credits;
              }
            }

            if (!isPassed && !isInProg) {
              allNonPassedCandidates.push({
                course: c,
                semesterOrder: sem.semester_order,
                groupType: grp.group_type,
                groupName: grp.name,
                isGroupAlreadyFulfilled: false,
              });
            }
          }
        } else {
          // Nhóm tự chọn (ELECTIVE)
          electiveRequiredCredits += grp.required_credits;
          let grpEarned = 0;

          for (const c of grp.courses) {
            const cid = c.id.toString();
            const isPassed = passedCourseIds.has(cid);
            if (!c.is_conditional && isPassed) {
              grpEarned += c.credits;
            }
          }

          const effectiveGrpEarned =
            grp.required_credits > 0 ? Math.min(grpEarned, grp.required_credits) : grpEarned;
          const isGroupFulfilled =
            grp.required_credits > 0 && grpEarned >= grp.required_credits;

          electiveRawEarnedCredits += grpEarned;
          electiveEffectiveEarnedCredits += effectiveGrpEarned;

          electiveGroupsProgress.push({
            groupId: grp.id.toString(),
            semesterOrder: sem.semester_order,
            groupName: grp.name,
            requiredCredits: grp.required_credits,
            earnedCredits: grpEarned,
            remainingCredits: Math.max(0, grp.required_credits - grpEarned),
            isCompleted: isGroupFulfilled,
          });

          for (const c of grp.courses) {
            const cid = c.id.toString();
            if (!passedCourseIds.has(cid) && !inProgressCourseIds.has(cid)) {
              allNonPassedCandidates.push({
                course: c,
                semesterOrder: sem.semester_order,
                groupType: grp.group_type,
                groupName: grp.name,
                isGroupAlreadyFulfilled: isGroupFulfilled,
              });
            }
          }
        }
      }
    }

    // 2. Xét các môn đủ điều kiện đăng ký tiếp theo (eligibleNextCourses) vs bị khóa (lockedCourses)
    // Trước tiên tìm các môn thỏa (a) & (b) để phục vụ xét (c) song hành cùng kỳ tiếp theo
    const directlyEligibleIds = new Set<string>();
    for (const item of allNonPassedCandidates) {
      const okAB = item.course.prerequisites.every((p) => {
        const reqId = p.required_course.id.toString();
        if (p.type === PrerequisiteType.PREREQUISITE) {
          return passedCourseIds.has(reqId);
        }
        if (p.type === PrerequisiteType.PREVIOUS) {
          return studiedOrInProgressCourseIds.has(reqId);
        }
        return true; // COREQUISITE kiểm tra ở vòng 2
      });
      if (okAB) {
        directlyEligibleIds.add(item.course.id.toString());
      }
    }

    const eligibleNextCourses: any[] = [];
    const lockedCourses: any[] = [];

    for (const item of allNonPassedCandidates) {
      const missingReasons: string[] = [];
      const corequisiteNotes: string[] = [];

      for (const p of item.course.prerequisites) {
        const reqId = p.required_course.id.toString();
        const reqLabel = `${p.required_course.name} (${p.required_course.subject_code})`;

        if (p.type === PrerequisiteType.PREREQUISITE) {
          if (!passedCourseIds.has(reqId)) {
            missingReasons.push(`Chưa Đạt môn tiên quyết (b): ${reqLabel}`);
          }
        } else if (p.type === PrerequisiteType.PREVIOUS) {
          if (!studiedOrInProgressCourseIds.has(reqId)) {
            missingReasons.push(`Chưa học môn học trước (a): ${reqLabel}`);
          }
        } else if (p.type === PrerequisiteType.COREQUISITE) {
          if (!studiedOrInProgressCourseIds.has(reqId)) {
            if (directlyEligibleIds.has(reqId)) {
              corequisiteNotes.push(`Cần đăng ký học song hành (c) cùng: ${reqLabel}`);
            } else {
              missingReasons.push(
                `Môn song hành (c) ${reqLabel} hiện chưa học và chưa đủ điều kiện mở`
              );
            }
          }
        }
      }

      const summaryItem = {
        curriculumCourseId: item.course.id.toString(),
        subjectCode: item.course.subject_code,
        courseCode: item.course.course_code,
        name: item.course.name,
        credits: item.course.credits,
        isConditional: item.course.is_conditional,
        recommendedSemester: item.semesterOrder,
        groupType: item.groupType,
        groupName: item.groupName,
        isElectiveGroupAlreadyFulfilled: item.isGroupAlreadyFulfilled,
        prerequisiteExpression: formatPrerequisiteExpression(item.course.prerequisites),
      };

      if (missingReasons.length === 0) {
        eligibleNextCourses.push({
          ...summaryItem,
          corequisiteNotes,
        });
      } else {
        lockedCourses.push({
          ...summaryItem,
          missingPrerequisites: missingReasons,
        });
      }
    }

    // 3. Tính CPA tích lũy hiện tại (lấy điểm cao nhất mỗi môn, loại trừ môn điều kiện *)
    const cpaSummary = this.computeCpaFromUserCourses(
      userCourses,
      curriculum.grading_scale as unknown as GradingScaleRule[]
    );

    const totalRequiredCredits =
      curriculum.total_required_credits > 0
        ? curriculum.total_required_credits
        : compulsoryRequiredCredits + electiveRequiredCredits;

    const totalEarnedCredits = compulsoryEarnedCredits + electiveEffectiveEarnedCredits;
    const remainingCredits = Math.max(0, totalRequiredCredits - totalEarnedCredits);
    const completionPercentage =
      totalRequiredCredits > 0
        ? Math.min(100, Math.round((totalEarnedCredits / totalRequiredCredits) * 10000) / 100)
        : 0;

    const passedConditionals = conditionalItems.filter((i) => i.isPassed).length;

    return {
      overview: {
        totalRequiredCredits,
        totalEarnedCredits,
        rawEarnedCredits: compulsoryEarnedCredits + electiveRawEarnedCredits,
        remainingCredits,
        completionPercentage,
        inProgressCredits: userCourses
          .filter((c) => c.status === CourseStatus.IN_PROGRESS && !c.is_conditional)
          .reduce((s, c) => s + c.credits, 0),
      },
      cpa: cpaSummary,
      compulsory: {
        requiredCredits: compulsoryRequiredCredits,
        earnedCredits: compulsoryEarnedCredits,
        remainingCredits: Math.max(0, compulsoryRequiredCredits - compulsoryEarnedCredits),
        totalCourses: compulsoryTotalCourses,
        passedCourses: compulsoryPassedCourses,
      },
      elective: {
        requiredCredits: electiveRequiredCredits,
        earnedCredits: electiveEffectiveEarnedCredits,
        rawEarnedCredits: electiveRawEarnedCredits,
        remainingCredits: Math.max(0, electiveRequiredCredits - electiveEffectiveEarnedCredits),
        groups: electiveGroupsProgress,
      },
      conditionalCourses: {
        totalCourses: conditionalItems.length,
        passedCourses: passedConditionals,
        remainingCourses: conditionalItems.length - passedConditionals,
        isAllCompleted: passedConditionals === conditionalItems.length,
        items: conditionalItems,
      },
      eligibleNextCourses,
      lockedCourses,
    };
  }

  /**
   * Tính CPA tích lũy: mỗi môn (gộp theo curriculum_course_id hoặc subject_code) chỉ lấy lần học có điểm cao nhất,
   * loại trừ hoàn toàn các học phần điều kiện (is_conditional = true)
   */
  private computeCpaFromUserCourses(
    userCourses: Array<{
      id: bigint;
      curriculum_course_id: bigint | null;
      subject_code: string | null;
      credits: number;
      is_conditional: boolean;
      final_score_10: any;
      final_score_4: any;
      is_pass: boolean | null;
    }>,
    gradingScale?: GradingScaleRule[]
  ) {
    const bestByCourseKey = new Map<
      string,
      { credits: number; score10: number; score4: number; isPass: boolean }
    >();

    for (const c of userCourses) {
      if (c.is_conditional || c.credits <= 0 || c.final_score_10 === null) {
        continue;
      }

      const key = c.curriculum_course_id
        ? `curr:${c.curriculum_course_id.toString()}`
        : c.subject_code
          ? `sub:${c.subject_code}`
          : `id:${c.id.toString()}`;

      const score10 = Number(c.final_score_10);
      const converted = convertScore10ToGrade(score10, gradingScale);
      const score4 = c.final_score_4 !== null ? Number(c.final_score_4) : converted.gpa4;
      const isPass = c.is_pass !== null ? c.is_pass : converted.isPass;

      const currentBest = bestByCourseKey.get(key);
      if (!currentBest || score10 > currentBest.score10) {
        bestByCourseKey.set(key, {
          credits: c.credits,
          score10,
          score4,
          isPass,
        });
      }
    }

    // CPA tích lũy tính trên các học phần đã Đạt (hoặc toàn bộ học phần đã có điểm tùy chuẩn; ở IUH CPA tích lũy tính các học phần Đạt)
    let totalWeighted10 = 0;
    let totalWeighted4 = 0;
    let totalAccumulatedCredits = 0;

    for (const item of bestByCourseKey.values()) {
      if (!item.isPass) continue;
      totalWeighted10 += item.score10 * item.credits;
      totalWeighted4 += item.score4 * item.credits;
      totalAccumulatedCredits += item.credits;
    }

    return {
      cpa4:
        totalAccumulatedCredits > 0
          ? Math.round((totalWeighted4 / totalAccumulatedCredits) * 100) / 100
          : 0,
      cpa10:
        totalAccumulatedCredits > 0
          ? Math.round((totalWeighted10 / totalAccumulatedCredits) * 100) / 100
          : 0,
      accumulatedCredits: totalAccumulatedCredits,
    };
  }

  private async recalculateCompulsoryGroupCreditsTx(tx: any, groupId: bigint) {
    const group = await tx.curriculumGroup.findUnique({
      where: { id: groupId },
      include: { courses: true },
    });
    if (!group || group.group_type !== CurriculumGroupType.COMPULSORY) return;

    const sum = group.courses.reduce(
      (acc: number, c: { is_conditional: boolean; credits: number }) =>
        c.is_conditional ? acc : acc + c.credits,
      0
    );

    await tx.curriculumGroup.update({
      where: { id: groupId },
      data: { required_credits: sum },
    });
  }

  private async recalculateCurriculumTotalCreditsTx(tx: any, curriculumId: bigint) {
    const groups = await tx.curriculumGroup.findMany({
      where: {
        semester: { curriculum_id: curriculumId },
      },
    });
    const total = groups.reduce(
      (acc: number, g: { required_credits: number }) => acc + g.required_credits,
      0
    );
    await tx.curriculum.update({
      where: { id: curriculumId },
      data: { total_required_credits: total },
    });
  }
}

export const curriculumService = new CurriculumService();

