import fs from 'fs';
import path from 'path';
import {
  CurriculumImportPayload,
  CurriculumSemesterInput,
  GradingScaleRule,
  PeriodTimeSlot,
} from '../types';
import { computeTotalRequiredCredits } from '../services/curriculum-import.service';
import { logger } from '../utils/logger';
import { IUH_GRADING_SCALE, IUH_PERIOD_CONFIG } from './grading.config';

export interface SeedTemplateDefinition {
  code: string;
  name: string;
  university: string;
  major: string;
  cohort: string | null;
  description?: string;
  tags?: string[];
  totalCredits: number;
  semesterCount: number;
  courseCount: number;
  payload: CurriculumImportPayload;
}

interface RawCurriculumTemplateEntry {
  code?: string;
  name?: string;
  university?: string;
  major?: string;
  cohort?: string | null;
  description?: string;
  tags?: string[];
  totalCredits?: number;
  gradingScale?: GradingScaleRule[];
  periodConfig?: PeriodTimeSlot[];
  semesters?: CurriculumSemesterInput[];
}

interface CachedTemplateLoadResult {
  mtimeMs: number;
  templates: SeedTemplateDefinition[];
}

let cachedResult: CachedTemplateLoadResult | null = null;

function resolveTemplatesJsonPath(): string {
  const candidates = [
    path.resolve(__dirname, '../data/curriculum-templates.json'),
    path.resolve(process.cwd(), 'src/data/curriculum-templates.json'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Không tìm thấy tệp dữ liệu niên giám mẫu tại: ${candidates.join(' hoặc ')}`
  );
}

function normalizeTemplateEntry(
  raw: RawCurriculumTemplateEntry,
  index: number
): SeedTemplateDefinition | null {
  const code = String(raw.code || '').trim();
  const name = String(raw.name || '').trim();
  const university = String(raw.university || '').trim();
  const major = String(raw.major || '').trim();
  const semesters = Array.isArray(raw.semesters) ? raw.semesters : [];

  if (!code || !name || !university || !major || semesters.length === 0) {
    logger.warn(
      `[curriculum-templates] Bỏ qua template thứ ${index + 1} do thiếu code/name/university/major hoặc semesters rỗng.`
    );
    return null;
  }

  const cohort = raw.cohort !== undefined && raw.cohort !== null ? String(raw.cohort).trim() || null : null;
  const description = typeof raw.description === 'string' && raw.description.trim()
    ? raw.description.trim()
    : undefined;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
    : undefined;

  const gradingScale =
    Array.isArray(raw.gradingScale) && raw.gradingScale.length > 0
      ? raw.gradingScale
      : IUH_GRADING_SCALE;
  const periodConfig =
    Array.isArray(raw.periodConfig) && raw.periodConfig.length > 0
      ? raw.periodConfig
      : IUH_PERIOD_CONFIG;

  const totalCredits =
    raw.totalCredits && Number(raw.totalCredits) > 0
      ? Number(raw.totalCredits)
      : computeTotalRequiredCredits(semesters);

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

  const payload: CurriculumImportPayload = {
    name,
    university,
    major,
    cohort: cohort ?? undefined,
    totalRequiredCredits: totalCredits,
    gradingScale,
    periodConfig,
    sourceTemplateCode: code,
    semesters,
  };

  return {
    code,
    name,
    university,
    major,
    cohort,
    description,
    tags,
    totalCredits,
    semesterCount,
    courseCount,
    payload,
  };
}

/**
 * Đọc danh sách niên giám mẫu từ tệp JSON, tự động nạp lại khi file thay đổi trên đĩa
 */
export function loadCurriculumTemplatesFromFile(): CachedTemplateLoadResult {
  const filePath = resolveTemplatesJsonPath();
  const stat = fs.statSync(filePath);

  if (cachedResult && cachedResult.mtimeMs === stat.mtimeMs) {
    return cachedResult;
  }

  const rawText = fs.readFileSync(filePath, 'utf-8');
  const parsed = JSON.parse(rawText) as
    | { templates?: RawCurriculumTemplateEntry[] }
    | RawCurriculumTemplateEntry[];

  const rawEntries = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.templates)
      ? parsed.templates
      : [];

  const templates: SeedTemplateDefinition[] = [];
  const seenCodes = new Set<string>();

  for (let i = 0; i < rawEntries.length; i++) {
    const normalized = normalizeTemplateEntry(rawEntries[i], i);
    if (!normalized) continue;
    if (seenCodes.has(normalized.code)) {
      logger.warn(`[curriculum-templates] Trùng mã template "${normalized.code}", đã bỏ qua bản ghi trùng.`);
      continue;
    }
    seenCodes.add(normalized.code);
    templates.push(normalized);
  }

  cachedResult = {
    mtimeMs: stat.mtimeMs,
    templates,
  };

  return cachedResult;
}

export function getDefaultCurriculumTemplates(): SeedTemplateDefinition[] {
  return loadCurriculumTemplatesFromFile().templates;
}
