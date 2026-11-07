import { Request } from 'express';

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export interface AuthRequest extends Request {
  user?: {
    userId: bigint;
    email?: string;
  };
}

export interface GradingScaleRule {
  minScore10: number;
  maxScore10: number;
  letterGrade: string;
  gpa4: number;
  isPass: boolean;
}

export interface PeriodTimeSlot {
  period: number;
  startTime: string; // "HH:mm"
  endTime: string;   // "HH:mm"
}

export type PrerequisiteCodeType = 'PREVIOUS' | 'PREREQUISITE' | 'COREQUISITE';

export interface PrerequisiteConditionInput {
  subjectCode: string;
  type: PrerequisiteCodeType;
}

export interface CurriculumCourseInput {
  subjectCode: string;
  courseCode?: string | null;
  name: string;
  credits: number;
  theoryPeriods?: number;
  practicePeriods?: number;
  isConditional?: boolean;
  syllabusUrl?: string | null;
  syllabusSummary?: string | null;
  sortOrder?: number;
  prerequisites?: PrerequisiteConditionInput[] | string; // Hỗ trợ mảng chuẩn hoặc chuỗi "003848(a), 002137(b)"
}

export interface CurriculumGroupInput {
  name: string;
  groupType: 'COMPULSORY' | 'ELECTIVE';
  requiredCredits?: number;
  sortOrder?: number;
  courses: CurriculumCourseInput[];
}

export interface CurriculumSemesterInput {
  semesterOrder: number;
  name?: string;
  groups: CurriculumGroupInput[];
}

export interface CurriculumImportPayload {
  name: string;
  university?: string;
  major?: string;
  cohort?: string;
  totalRequiredCredits?: number;
  gradingScale?: GradingScaleRule[];
  periodConfig?: PeriodTimeSlot[];
  sourceTemplateCode?: string;
  semesters: CurriculumSemesterInput[];
}

