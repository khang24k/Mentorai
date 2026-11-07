import * as XLSX from 'xlsx';
import { AppError } from '../middlewares/error.middleware';
import {
  CurriculumCourseInput,
  CurriculumGroupInput,
  CurriculumImportPayload,
  CurriculumSemesterInput,
  PrerequisiteCodeType,
  PrerequisiteConditionInput,
} from '../types';

/**
 * Chuẩn hóa tên môn học và nhận diện dấu * của học phần điều kiện
 * VD: "Giáo dục thể chất 1 *" -> { cleanName: "Giáo dục thể chất 1", isConditional: true }
 */
export function normalizeCourseNameAndConditional(
  rawName: string,
  explicitConditional?: boolean
): { cleanName: string; isConditional: boolean } {
  const trimmed = String(rawName || '').trim();
  const hasStar = /\*\s*$/.test(trimmed);
  const cleanName = trimmed.replace(/\s*\*\s*$/, '').trim();
  return {
    cleanName,
    isConditional: explicitConditional !== undefined ? Boolean(explicitConditional) : hasStar,
  };
}

/**
 * Bóc tách chuỗi điều kiện học phần dạng chuẩn IUH:
 * VD: "003848(a)" | "000945(a), 001993(c)" | "015253 (b)" | "003848"
 */
export function parsePrerequisiteExpression(
  input?: PrerequisiteConditionInput[] | string | null
): PrerequisiteConditionInput[] {
  if (!input) return [];

  if (Array.isArray(input)) {
    return input
      .filter((item) => item && item.subjectCode)
      .map((item) => ({
        subjectCode: String(item.subjectCode).trim(),
        type: normalizePrereqType(item.type),
      }));
  }

  const raw = String(input).trim();
  if (!raw) return [];

  const tokens = raw
    .split(/[,;/\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const results: PrerequisiteConditionInput[] = [];
  const seen = new Set<string>();

  for (const token of tokens) {
    // Khớp dạng: 003848(a), 003848 (b), 003848[c], hoặc chỉ mã môn 003848
    const match = token.match(/^([A-Za-z0-9_-]+)\s*(?:[\(\[\-]\s*([aAbBcC]|PREVIOUS|PREREQUISITE|COREQUISITE)\s*[\)\]]?)?$/);
    if (!match) continue;

    const subjectCode = match[1].trim();
    const rawFlag = (match[2] || 'a').toLowerCase();

    let type: PrerequisiteCodeType = 'PREVIOUS';
    if (rawFlag === 'b' || rawFlag === 'prerequisite') {
      type = 'PREREQUISITE';
    } else if (rawFlag === 'c' || rawFlag === 'corequisite') {
      type = 'COREQUISITE';
    } else {
      type = 'PREVIOUS';
    }

    if (!seen.has(subjectCode)) {
      seen.add(subjectCode);
      results.push({ subjectCode, type });
    }
  }

  return results;
}

function normalizePrereqType(type?: string): PrerequisiteCodeType {
  const upper = String(type || 'PREVIOUS').trim().toUpperCase();
  if (upper === 'B' || upper === 'PREREQUISITE') return 'PREREQUISITE';
  if (upper === 'C' || upper === 'COREQUISITE') return 'COREQUISITE';
  return 'PREVIOUS';
}

/**
 * Tính tổng số tín chỉ yêu cầu toàn khóa từ cấu trúc các kỳ:
 * - Nhóm COMPULSORY: nếu có requiredCredits > 0 dùng requiredCredits, ngược lại cộng TC các môn không phải môn điều kiện (*)
 * - Nhóm ELECTIVE: cộng requiredCredits của nhóm
 */
export function computeTotalRequiredCredits(semesters: CurriculumSemesterInput[]): number {
  let total = 0;
  for (const sem of semesters) {
    for (const grp of sem.groups) {
      if (grp.groupType === 'ELECTIVE') {
        total += Math.max(0, Number(grp.requiredCredits || 0));
      } else {
        const nonConditionalSum = grp.courses.reduce((sum, c) => {
          const { isConditional } = normalizeCourseNameAndConditional(c.name, c.isConditional);
          return isConditional ? sum : sum + Math.max(0, Number(c.credits || 0));
        }, 0);
        total += grp.requiredCredits && grp.requiredCredits > 0 ? grp.requiredCredits : nonConditionalSum;
      }
    }
  }
  return total;
}

/**
 * Đọc tệp Excel (.xlsx, .xls, .csv) thành CurriculumImportPayload
 * Hỗ trợ cả 2 bố cục thực tế:
 * 1) Bố cục phân đoạn theo dòng tiêu đề giống bảng Niên giám IUH ("HỌC KỲ 1", "HỌC PHẦN BẮT BUỘC", "HỌC PHẦN TỰ CHỌN", "TỔNG SỐ TC: 3")
 * 2) Bố cục bảng phẳng có cột "Học kỳ" & "Nhóm học phần" trên từng dòng
 */
export function parseExcelToCurriculumPayload(
  buffer: Buffer,
  metadata?: { name?: string; university?: string; major?: string; cohort?: string }
): CurriculumImportPayload {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new AppError(400, 'ERR_ACAD_EMPTY_EXCEL', 'Tệp Excel không chứa trang tính (sheet) nào.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<any[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  });

  if (!rows || rows.length === 0) {
    throw new AppError(400, 'ERR_ACAD_EMPTY_EXCEL', 'Tệp Excel không có dữ liệu.');
  }

  // Kiểm tra xem sheet là bố cục phân đoạn (IUH banner) hay bảng phẳng
  const hasBannerSemester = rows.some((row) =>
    row.some((cell) => /^h[oọ]c\s*k[yỳ]\s*\d+/i.test(String(cell || '').trim()))
  );

  const semesters = hasBannerSemester
    ? parseBannerStyleRows(rows)
    : parseFlatTableRows(rows);

  if (semesters.length === 0) {
    throw new AppError(
      400,
      'ERR_ACAD_PARSE_EXCEL',
      'Không tìm thấy môn học hợp lệ trong tệp Excel. Vui lòng kiểm tra các cột Mã môn học, Tên môn học, Số TC.'
    );
  }

  return {
    name: metadata?.name || 'Chương trình đào tạo nhập từ Excel',
    university: metadata?.university,
    major: metadata?.major,
    cohort: metadata?.cohort,
    totalRequiredCredits: computeTotalRequiredCredits(semesters),
    semesters,
  };
}

function extractTotalCreditsFromRow(row: any[]): number | undefined {
  for (const cell of row) {
    const text = String(cell || '').trim();
    const match = text.match(/t[oổ]ng\s*s[oố]\s*tc\s*[:=]?\s*(\d+)/i);
    if (match) {
      return parseInt(match[1], 10);
    }
  }
  return undefined;
}

/**
 * Parser cho bảng phân cấp giống hệt ảnh Niên giám IUH:
 * Dòng tiêu đề: STT | Mã môn học | Tên môn học | Mã học phần | Học phần: học trước (a)... | Số TC/ĐVHT | Số tiết LT | Số tiết TH
 */
function parseBannerStyleRows(rows: any[][]): CurriculumSemesterInput[] {
  const semesterMap = new Map<number, CurriculumSemesterInput>();

  // Dò vị trí các cột từ dòng header nếu có
  let colSubjectCode = 1;
  let colName = 2;
  let colCourseCode = 3;
  let colPrereq = 4;
  let colCredits = 5;
  let colTheory = 6;
  let colPractice = 7;

  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const row = rows[i].map((c) => String(c || '').trim().toLowerCase());
    const idxSub = row.findIndex((c) => c.includes('mã môn'));
    const idxName = row.findIndex((c) => c.includes('tên môn') || c.includes('tên học phần'));
    if (idxSub !== -1 && idxName !== -1) {
      colSubjectCode = idxSub;
      colName = idxName;
      const idxCourse = row.findIndex((c) => c.includes('mã học phần'));
      const idxPre = row.findIndex(
        (c) => c.includes('tiên quyết') || c.includes('học trước') || c.includes('song hành')
      );
      const idxCred = row.findIndex((c) => c.includes('số tc') || c.includes('tín chỉ') || c.includes('đvht'));
      const idxLt = row.findIndex((c) => c.includes('tiết lt') || c === 'lt');
      const idxTh = row.findIndex((c) => c.includes('tiết th') || c === 'th');

      if (idxCourse !== -1) colCourseCode = idxCourse;
      if (idxPre !== -1) colPrereq = idxPre;
      if (idxCred !== -1) colCredits = idxCred;
      if (idxLt !== -1) colTheory = idxLt;
      if (idxTh !== -1) colPractice = idxTh;
      break;
    }
  }

  let currentSemOrder = 1;
  let currentGroup: CurriculumGroupInput | null = null;

  const ensureSemester = (order: number): CurriculumSemesterInput => {
    let sem = semesterMap.get(order);
    if (!sem) {
      sem = {
        semesterOrder: order,
        name: `Học kỳ ${order}`,
        groups: [],
      };
      semesterMap.set(order, sem);
    }
    return sem;
  };

  for (const row of rows) {
    const joinedFirstCells = row
      .slice(0, 4)
      .map((c) => String(c || '').trim())
      .filter(Boolean)
      .join(' ');
    if (!joinedFirstCells) continue;

    // 1. Dòng "HỌC KỲ X"
    const semMatch = joinedFirstCells.match(/^h[oọ]c\s*k[yỳ]\s*(\d+)/i);
    if (semMatch) {
      currentSemOrder = parseInt(semMatch[1], 10);
      ensureSemester(currentSemOrder);
      currentGroup = null;
      continue;
    }

    // 2. Dòng "HỌC PHẦN BẮT BUỘC" hoặc "HỌC PHẦN TỰ CHỌN"
    if (/h[oọ]c\s*ph[aầ]n\s*b[aắ]t\s*bu[oộ]c/i.test(joinedFirstCells)) {
      const sem = ensureSemester(currentSemOrder);
      const reqCredits = extractTotalCreditsFromRow(row);
      currentGroup = {
        name: 'Học phần bắt buộc',
        groupType: 'COMPULSORY',
        requiredCredits: reqCredits ?? 0,
        sortOrder: sem.groups.length + 1,
        courses: [],
      };
      sem.groups.push(currentGroup);
      continue;
    }

    if (/h[oọ]c\s*ph[aầ]n\s*t[uự]\s*ch[oọ]n|nh[oó]m\s*t[uự]\s*ch[oọ]n/i.test(joinedFirstCells)) {
      const sem = ensureSemester(currentSemOrder);
      const reqCredits = extractTotalCreditsFromRow(row);
      currentGroup = {
        name: String(row[0] || row[1] || 'Học phần tự chọn').trim(),
        groupType: 'ELECTIVE',
        requiredCredits: reqCredits ?? 0,
        sortOrder: sem.groups.length + 1,
        courses: [],
      };
      sem.groups.push(currentGroup);
      continue;
    }

    // Bỏ qua dòng tiêu đề bảng
    const rawSubjectCode = String(row[colSubjectCode] || '').trim();
    const rawName = String(row[colName] || '').trim();
    if (
      !rawSubjectCode ||
      !rawName ||
      /mã\s*môn/i.test(rawSubjectCode) ||
      /tên\s*môn/i.test(rawName)
    ) {
      continue;
    }

    const sem = ensureSemester(currentSemOrder);
    if (!currentGroup) {
      currentGroup = {
        name: 'Học phần bắt buộc',
        groupType: 'COMPULSORY',
        requiredCredits: 0,
        sortOrder: 1,
        courses: [],
      };
      sem.groups.push(currentGroup);
    }

    const { cleanName, isConditional } = normalizeCourseNameAndConditional(rawName);
    const credits = parseInt(String(row[colCredits] || '0').trim(), 10) || 0;
    const theoryPeriods = parseInt(String(row[colTheory] || '0').trim(), 10) || 0;
    const practicePeriods = parseInt(String(row[colPractice] || '0').trim(), 10) || 0;
    const rawCourseCode = String(row[colCourseCode] || '').trim() || null;
    const rawPrereq = String(row[colPrereq] || '').trim();

    currentGroup.courses.push({
      subjectCode: rawSubjectCode,
      courseCode: rawCourseCode,
      name: cleanName,
      credits,
      theoryPeriods,
      practicePeriods,
      isConditional,
      prerequisites: parsePrerequisiteExpression(rawPrereq),
      sortOrder: currentGroup.courses.length + 1,
    });
  }

  // Lọc bỏ các kỳ rỗng và cập nhật requiredCredits mặc định cho nhóm bắt buộc nếu chưa có
  return Array.from(semesterMap.values())
    .map((sem) => ({
      ...sem,
      groups: sem.groups
        .filter((g) => g.courses.length > 0)
        .map((g) => {
          if (g.groupType === 'COMPULSORY' && (!g.requiredCredits || g.requiredCredits === 0)) {
            const sum = g.courses.reduce(
              (acc, c) => (c.isConditional ? acc : acc + c.credits),
              0
            );
            return { ...g, requiredCredits: sum };
          }
          return g;
        }),
    }))
    .filter((sem) => sem.groups.length > 0)
    .sort((a, b) => a.semesterOrder - b.semesterOrder);
}

/**
 * Parser cho bảng Excel phẳng (có cột Học kỳ, Loại học phần, Mã môn học, Tên môn học, Số TC...)
 */
function parseFlatTableRows(rows: any[][]): CurriculumSemesterInput[] {
  const headerRowIdx = rows.findIndex((r) =>
    r.some((c) => /mã\s*môn|subject[_\s]*code/i.test(String(c || '')))
  );
  if (headerRowIdx === -1) return [];

  const headers = rows[headerRowIdx].map((h) => String(h || '').trim().toLowerCase());
  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const idxSem = findCol([/h[oọ]c\s*k[yỳ]/, /semester/]);
  const idxGroupType = findCol([/lo[aạ]i/, /nh[oó]m/, /group/]);
  const idxReqCred = findCol([/tc\s*y[êe]u\s*c[aầ]u/, /required[_\s]*credit/]);
  const idxSub = findCol([/mã\s*môn/, /subject[_\s]*code/]);
  const idxCourseCode = findCol([/mã\s*h[oọ]c\s*ph[aầ]n/, /course[_\s]*code/]);
  const idxName = findCol([/tên\s*môn/, /tên\s*h[oọ]c\s*ph[aầ]n/, /^name$/]);
  const idxCred = findCol([/s[oố]\s*tc/, /tín\s*chỉ/, /đvht/, /^credits?$/]);
  const idxLt = findCol([/ti[eế]t\s*lt/, /^lt$/, /theory/]);
  const idxTh = findCol([/ti[eế]t\s*th/, /^th$/, /practice/]);
  const idxPrereq = findCol([/tiên\s*quyết/, /h[oọ]c\s*trước/, /điều\s*kiện/, /prereq/]);
  const idxCond = findCol([/điều\s*kiện\s*\*/, /is[_\s]*conditional/]);

  if (idxSub === -1 || idxName === -1) return [];

  const semesterMap = new Map<number, Map<string, CurriculumGroupInput>>();

  for (let i = headerRowIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    const subjectCode = String(row[idxSub] || '').trim();
    const rawName = String(row[idxName] || '').trim();
    if (!subjectCode || !rawName) continue;

    const rawSem = idxSem !== -1 ? String(row[idxSem] || '1') : '1';
    const semMatch = rawSem.match(/\d+/);
    const semOrder = semMatch ? parseInt(semMatch[0], 10) : 1;

    const rawGroup = idxGroupType !== -1 ? String(row[idxGroupType] || '').trim() : 'Học phần bắt buộc';
    const isElective = /t[uự]\s*ch[oọ]n|elective/i.test(rawGroup);
    const groupKey = isElective ? `ELECTIVE:${rawGroup || 'Học phần tự chọn'}` : 'COMPULSORY:Học phần bắt buộc';

    if (!semesterMap.has(semOrder)) {
      semesterMap.set(semOrder, new Map());
    }
    const groupsMap = semesterMap.get(semOrder)!;
    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        name: isElective ? rawGroup || 'Học phần tự chọn' : 'Học phần bắt buộc',
        groupType: isElective ? 'ELECTIVE' : 'COMPULSORY',
        requiredCredits:
          idxReqCred !== -1 ? parseInt(String(row[idxReqCred] || '0'), 10) || 0 : 0,
        sortOrder: groupsMap.size + 1,
        courses: [],
      });
    }

    const explicitCond =
      idxCond !== -1 && String(row[idxCond] || '').trim() !== ''
        ? /^(true|1|yes|x|\*)$/i.test(String(row[idxCond]).trim())
        : undefined;
    const { cleanName, isConditional } = normalizeCourseNameAndConditional(rawName, explicitCond);

    const group = groupsMap.get(groupKey)!;
    const courseInput: CurriculumCourseInput = {
      subjectCode,
      courseCode: idxCourseCode !== -1 ? String(row[idxCourseCode] || '').trim() || null : null,
      name: cleanName,
      credits: idxCred !== -1 ? parseInt(String(row[idxCred] || '0'), 10) || 0 : 0,
      theoryPeriods: idxLt !== -1 ? parseInt(String(row[idxLt] || '0'), 10) || 0 : 0,
      practicePeriods: idxTh !== -1 ? parseInt(String(row[idxTh] || '0'), 10) || 0 : 0,
      isConditional,
      prerequisites:
        idxPrereq !== -1 ? parsePrerequisiteExpression(String(row[idxPrereq] || '')) : [],
      sortOrder: group.courses.length + 1,
    };

    group.courses.push(courseInput);
  }

  return Array.from(semesterMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([semOrder, groupsMap]) => {
      const groups = Array.from(groupsMap.values()).map((g) => {
        if (g.groupType === 'COMPULSORY' && (!g.requiredCredits || g.requiredCredits === 0)) {
          g.requiredCredits = g.courses.reduce(
            (sum, c) => (c.isConditional ? sum : sum + c.credits),
            0
          );
        }
        return g;
      });
      return {
        semesterOrder: semOrder,
        name: `Học kỳ ${semOrder}`,
        groups,
      };
    });
}

