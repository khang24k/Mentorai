import type {
  CurriculumData,
  CurriculumDraft,
  CurriculumDraftCourse,
  CurriculumDraftGroup,
  CurriculumDraftSemester,
  CurriculumGroupType,
  CurriculumImportPreviewPayload,
  PrerequisiteType,
} from '../types';

let keyCounter = 0;

export const nextClientKey = (prefix = 'item'): string => {
  keyCounter += 1;
  return `${prefix}-${Date.now()}-${keyCounter}`;
};

export const normalizeSearchText = (value: string): string => {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
};

const formatPrereqsToText = (
  prerequisites?:
    | Array<{ subjectCode?: string; requiredSubjectCode?: string; type: PrerequisiteType }>
    | string
): string => {
  if (!prerequisites) return '';
  if (typeof prerequisites === 'string') return prerequisites;
  if (!Array.isArray(prerequisites)) return '';

  return prerequisites
    .map((p) => {
      const code = p.requiredSubjectCode || p.subjectCode || '';
      if (!code) return '';
      const flag = p.type === 'PREREQUISITE' ? 'b' : p.type === 'COREQUISITE' ? 'c' : 'a';
      return `${code}(${flag})`;
    })
    .filter(Boolean)
    .join(', ');
};

export const createEmptyDraftCourse = (): CurriculumDraftCourse => ({
  clientKey: nextClientKey('course'),
  subjectCode: '',
  courseCode: '',
  name: '',
  credits: 3,
  theoryPeriods: 30,
  practicePeriods: 0,
  isConditional: false,
  prerequisitesText: '',
});

export const createEmptyDraftGroup = (
  groupType: CurriculumGroupType = 'COMPULSORY'
): CurriculumDraftGroup => ({
  clientKey: nextClientKey('group'),
  name: groupType === 'ELECTIVE' ? 'Học phần tự chọn' : 'Học phần bắt buộc',
  groupType,
  requiredCredits: 0,
  courses: [createEmptyDraftCourse()],
});

export const createEmptyDraftSemester = (semesterOrder: number): CurriculumDraftSemester => ({
  clientKey: nextClientKey('sem'),
  semesterOrder,
  name: `Học kỳ ${semesterOrder}`,
  groups: [createEmptyDraftGroup('COMPULSORY')],
});

export const createEmptyCurriculumDraft = (): CurriculumDraft => ({
  name: 'Chương trình đào tạo cá nhân',
  university: '',
  major: '',
  cohort: '',
  totalRequiredCredits: '',
  autoComputeCredits: true,
  sourceTemplateCode: null,
  semesters: [createEmptyDraftSemester(1)],
});

export const computeDraftGroupRequiredCredits = (group: CurriculumDraftGroup): number => {
  if (group.groupType === 'ELECTIVE') {
    return Math.max(0, Number(group.requiredCredits || 0));
  }
  return group.courses.reduce(
    (sum, course) => (course.isConditional ? sum : sum + Math.max(0, Number(course.credits || 0))),
    0
  );
};

export const computeDraftRequiredCredits = (semesters: CurriculumDraftSemester[]): number => {
  return semesters.reduce(
    (total, sem) =>
      total +
      sem.groups.reduce((semSum, grp) => semSum + computeDraftGroupRequiredCredits(grp), 0),
    0
  );
};

export const curriculumToDraft = (curriculum: CurriculumData): CurriculumDraft => {
  const semesters: CurriculumDraftSemester[] = curriculum.semesters.map((sem) => ({
    clientKey: nextClientKey('sem'),
    semesterOrder: sem.semesterOrder,
    name: sem.name,
    groups: sem.groups.map((grp) => ({
      clientKey: nextClientKey('group'),
      name: grp.name,
      groupType: grp.groupType,
      requiredCredits: grp.requiredCredits,
      courses: grp.courses.map((course) => ({
        clientKey: nextClientKey('course'),
        subjectCode: course.subjectCode,
        courseCode: course.courseCode || '',
        name: course.name,
        credits: course.credits,
        theoryPeriods: course.theoryPeriods,
        practicePeriods: course.practicePeriods,
        isConditional: course.isConditional,
        prerequisitesText:
          course.prerequisiteExpression || formatPrereqsToText(course.prerequisites),
      })),
    })),
  }));

  const computed = computeDraftRequiredCredits(semesters);

  return {
    name: curriculum.name,
    university: curriculum.university || '',
    major: curriculum.major || '',
    cohort: curriculum.cohort || '',
    totalRequiredCredits: curriculum.totalRequiredCredits || computed,
    autoComputeCredits:
      !curriculum.totalRequiredCredits || curriculum.totalRequiredCredits === computed,
    sourceTemplateCode: curriculum.sourceTemplateCode || null,
    semesters: semesters.length > 0 ? semesters : [createEmptyDraftSemester(1)],
  };
};

export const importPreviewToDraft = (payload: CurriculumImportPreviewPayload): CurriculumDraft => {
  const semesters: CurriculumDraftSemester[] = (payload.semesters || []).map((sem) => ({
    clientKey: nextClientKey('sem'),
    semesterOrder: sem.semesterOrder,
    name: sem.name || `Học kỳ ${sem.semesterOrder}`,
    groups: (sem.groups || []).map((grp) => ({
      clientKey: nextClientKey('group'),
      name:
        grp.name ||
        (grp.groupType === 'ELECTIVE' ? 'Học phần tự chọn' : 'Học phần bắt buộc'),
      groupType: grp.groupType || 'COMPULSORY',
      requiredCredits: Math.max(0, Number(grp.requiredCredits || 0)),
      courses: (grp.courses || []).map((course) => ({
        clientKey: nextClientKey('course'),
        subjectCode: String(course.subjectCode || '').trim(),
        courseCode: course.courseCode ? String(course.courseCode).trim() : '',
        name: String(course.name || '').trim(),
        credits: Math.max(0, Number(course.credits || 0)),
        theoryPeriods: Math.max(0, Number(course.theoryPeriods || 0)),
        practicePeriods: Math.max(0, Number(course.practicePeriods || 0)),
        isConditional: Boolean(course.isConditional),
        prerequisitesText: formatPrereqsToText(course.prerequisites),
      })),
    })),
  }));

  const computed = computeDraftRequiredCredits(semesters);
  const totalRequiredCredits =
    payload.totalRequiredCredits && payload.totalRequiredCredits > 0
      ? payload.totalRequiredCredits
      : computed;

  return {
    name: payload.name || 'Chương trình đào tạo cá nhân',
    university: payload.university || '',
    major: payload.major || '',
    cohort: payload.cohort || '',
    totalRequiredCredits,
    autoComputeCredits: !payload.totalRequiredCredits || payload.totalRequiredCredits === computed,
    sourceTemplateCode: payload.sourceTemplateCode || null,
    semesters: semesters.length > 0 ? semesters : [createEmptyDraftSemester(1)],
  };
};

export interface DraftValidationResult {
  errors: string[];
  duplicateSubjectCodes: Set<string>;
  duplicateSemesterOrders: Set<number>;
}

export const validateCurriculumDraft = (draft: CurriculumDraft): DraftValidationResult => {
  const errors: string[] = [];
  const duplicateSubjectCodes = new Set<string>();
  const duplicateSemesterOrders = new Set<number>();

  if (!draft.name.trim()) {
    errors.push('Tên chương trình đào tạo không được để trống.');
  }

  if (draft.semesters.length === 0) {
    errors.push('Niên giám phải có ít nhất 1 học kỳ.');
  }

  const seenSemOrders = new Set<number>();
  const seenSubjectCodes = new Map<string, number>();

  for (const sem of draft.semesters) {
    const order = Number(sem.semesterOrder);
    if (!Number.isInteger(order) || order < 1 || order > 20) {
      errors.push(`Số thứ tự của "${sem.name || 'Học kỳ'}" phải từ 1 đến 20.`);
    } else if (seenSemOrders.has(order)) {
      duplicateSemesterOrders.add(order);
    } else {
      seenSemOrders.add(order);
    }

    if (sem.groups.length === 0) {
      errors.push(`"${sem.name || `Học kỳ ${sem.semesterOrder}`}" phải có ít nhất 1 nhóm học phần.`);
    }

    for (const grp of sem.groups) {
      if (!grp.name.trim()) {
        errors.push(`Tên nhóm học phần trong "${sem.name || `Học kỳ ${sem.semesterOrder}`}" không được để trống.`);
      }
      if (grp.courses.length === 0) {
        errors.push(`Nhóm "${grp.name || 'Chưa đặt tên'}" trong "${sem.name || `Học kỳ ${sem.semesterOrder}`}" cần có ít nhất 1 môn học (hoặc xóa nhóm trống).`);
      }

      for (const course of grp.courses) {
        const code = course.subjectCode.trim();
        const name = course.name.trim();
        if (!code) {
          errors.push(`Có môn học chưa nhập Mã môn trong "${sem.name || `Học kỳ ${sem.semesterOrder}`}".`);
        } else {
          const normalizedCode = code.toLowerCase();
          const count = (seenSubjectCodes.get(normalizedCode) || 0) + 1;
          seenSubjectCodes.set(normalizedCode, count);
          if (count > 1) {
            duplicateSubjectCodes.add(normalizedCode);
          }
        }

        if (!name) {
          errors.push(`Môn có mã "${code || 'chưa nhập'}" chưa có Tên môn học.`);
        }

        if (course.credits < 0 || course.credits > 30 || !Number.isInteger(Number(course.credits))) {
          errors.push(`Số tín chỉ của môn "${name || code || 'chưa rõ'}" phải là số nguyên từ 0 đến 30.`);
        }
      }
    }
  }

  if (duplicateSemesterOrders.size > 0) {
    errors.push(
      `Có học kỳ bị trùng số thứ tự: ${Array.from(duplicateSemesterOrders)
        .sort((a, b) => a - b)
        .join(', ')}.`
    );
  }

  if (duplicateSubjectCodes.size > 0) {
    errors.push(
      `Mã môn học bị trùng lặp trong Niên giám: ${Array.from(duplicateSubjectCodes).join(', ')}.`
    );
  }

  return {
    errors: Array.from(new Set(errors)),
    duplicateSubjectCodes,
    duplicateSemesterOrders,
  };
};

export const draftToSavePayload = (draft: CurriculumDraft): Record<string, unknown> => {
  const computedCredits = computeDraftRequiredCredits(draft.semesters);
  const totalRequiredCredits = draft.autoComputeCredits
    ? computedCredits
    : Math.max(0, Number(draft.totalRequiredCredits || 0));

  return {
    name: draft.name.trim(),
    university: draft.university.trim() || null,
    major: draft.major.trim() || null,
    cohort: draft.cohort.trim() || null,
    totalRequiredCredits,
    sourceTemplateCode: draft.sourceTemplateCode || null,
    replaceExisting: true,
    semesters: [...draft.semesters]
      .sort((a, b) => a.semesterOrder - b.semesterOrder)
      .map((sem) => ({
        semesterOrder: Number(sem.semesterOrder),
        name: sem.name.trim() || `Học kỳ ${sem.semesterOrder}`,
        groups: sem.groups.map((grp, gIdx) => ({
          name:
            grp.name.trim() ||
            (grp.groupType === 'ELECTIVE' ? 'Học phần tự chọn' : 'Học phần bắt buộc'),
          groupType: grp.groupType,
          requiredCredits: computeDraftGroupRequiredCredits(grp),
          sortOrder: gIdx + 1,
          courses: grp.courses.map((course, cIdx) => ({
            subjectCode: course.subjectCode.trim(),
            courseCode: course.courseCode?.trim() || null,
            name: course.name.trim(),
            credits: Math.max(0, Number(course.credits || 0)),
            theoryPeriods: Math.max(0, Number(course.theoryPeriods || 0)),
            practicePeriods: Math.max(0, Number(course.practicePeriods || 0)),
            isConditional: Boolean(course.isConditional),
            prerequisites: course.prerequisitesText.trim() || undefined,
            sortOrder: cIdx + 1,
          })),
        })),
      })),
  };
};
