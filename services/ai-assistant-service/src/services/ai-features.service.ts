import prisma from '../config/database';
import { ArtifactType, ProposalStatus, ProposalType } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import {
  AcademicScheduleOccurrence,
  BulkTaskItemInput,
  TaskItemDto,
} from '../types';
import { computeSha256, sanitizeText } from '../utils/text-chunker.util';
import { internalClientService } from './internal-client.service';
import { openRouterService } from './openrouter.service';
import { ragService } from './rag.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

interface FreeTimeSlot {
  slotId: string;
  date: string;
  startTime: string;
  endTime: string;
  startDateTime: string;
  endDateTime: string;
  durationMinutes: number;
}

function getVietnamTodayDateStr(): string {
  return new Date(Date.now() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

function addDaysToIsoDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return utc.toISOString().slice(0, 10);
}

function enumerateIsoDates(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate && result.length < 31) {
    result.push(cursor);
    cursor = addDaysToIsoDate(cursor, 1);
  }
  return result;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToHhmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function isoDateTimeToVnDateAndMinutes(iso: string): { date: string; minutes: number } | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  return {
    date: vn.toISOString().slice(0, 10),
    minutes: vn.getUTCHours() * 60 + vn.getUTCMinutes(),
  };
}

/**
 * Giai đoạn 1 (Deterministic Constraint Solver): Tìm tất cả khung giờ trống hợp lệ
 */
function computeFreeTimeSlots(options: {
  startDate: string;
  endDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  minSlotMinutes: number;
  breakMinutes: number;
  occurrences: AcademicScheduleOccurrence[];
  scheduledTasks: TaskItemDto[];
}): FreeTimeSlot[] {
  const dayStartMin = hhmmToMinutes(options.dailyStartTime);
  const dayEndMin = hhmmToMinutes(options.dailyEndTime);
  const dates = enumerateIsoDates(options.startDate, options.endDate);
  const slots: FreeTimeSlot[] = [];

  for (const date of dates) {
    const busyIntervals: Array<{ start: number; end: number }> = [];

    for (const occ of options.occurrences) {
      if (occ.date !== date) continue;
      const s = hhmmToMinutes(occ.startTime) - options.breakMinutes;
      const e = hhmmToMinutes(occ.endTime) + options.breakMinutes;
      busyIntervals.push({
        start: Math.max(dayStartMin, s),
        end: Math.min(dayEndMin, e),
      });
    }

    for (const task of options.scheduledTasks) {
      if (!task.scheduledStart) continue;
      const startInfo = isoDateTimeToVnDateAndMinutes(task.scheduledStart);
      if (!startInfo || startInfo.date !== date) continue;
      const endInfo = task.scheduledEnd
        ? isoDateTimeToVnDateAndMinutes(task.scheduledEnd)
        : null;
      const endMin =
        endInfo && endInfo.date === date
          ? endInfo.minutes
          : startInfo.minutes + (task.estimatedMinutes || 60);
      busyIntervals.push({
        start: Math.max(dayStartMin, startInfo.minutes - options.breakMinutes),
        end: Math.min(dayEndMin, endMin + options.breakMinutes),
      });
    }

    busyIntervals.sort((a, b) => a.start - b.start);
    const merged: Array<{ start: number; end: number }> = [];
    for (const item of busyIntervals) {
      if (item.end <= item.start) continue;
      const last = merged[merged.length - 1];
      if (!last || item.start > last.end) {
        merged.push({ ...item });
      } else {
        last.end = Math.max(last.end, item.end);
      }
    }

    let cursor = dayStartMin;
    let idx = 1;
    for (const busy of merged) {
      if (busy.start - cursor >= options.minSlotMinutes) {
        const startTime = minutesToHhmm(cursor);
        const endTime = minutesToHhmm(busy.start);
        slots.push({
          slotId: `${date}_S${idx++}`,
          date,
          startTime,
          endTime,
          startDateTime: `${date}T${startTime}:00+07:00`,
          endDateTime: `${date}T${endTime}:00+07:00`,
          durationMinutes: busy.start - cursor,
        });
      }
      cursor = Math.max(cursor, busy.end);
    }

    if (dayEndMin - cursor >= options.minSlotMinutes) {
      const startTime = minutesToHhmm(cursor);
      const endTime = minutesToHhmm(dayEndMin);
      slots.push({
        slotId: `${date}_S${idx++}`,
        date,
        startTime,
        endTime,
        startDateTime: `${date}T${startTime}:00+07:00`,
        endDateTime: `${date}T${endTime}:00+07:00`,
        durationMinutes: dayEndMin - cursor,
      });
    }
  }

  return slots;
}

export class AiFeaturesService {
  /**
   * 1. POST /api/v1/ai/task-breakdown
   */
  async taskBreakdown(
    userId: bigint,
    input: {
      goal: string;
      courseId?: bigint | null;
      courseName?: string | null;
      startDate?: string;
      targetDate?: string;
      dailyHoursBudget?: number;
      contextNotes?: string;
    }
  ) {
    const startDate = input.startDate || getVietnamTodayDateStr();
    const targetDate = input.targetDate || addDaysToIsoDate(startDate, 7);
    const dailyMinutes = Math.round((input.dailyHoursBudget ?? 2) * 60);

    const workload = await internalClientService.getUserWorkload(userId, 14).catch(() => null);

    let generated: {
      strategySummary: string;
      tasks: Array<{
        dayOffset: number;
        title: string;
        description: string;
        priority: 'LOW' | 'MEDIUM' | 'HIGH';
        estimatedMinutes: number;
        dueDate: string;
      }>;
    };
    let modelUsed = 'deterministic-breakdown';

    if (openRouterService.isConfigured()) {
      const systemPrompt =
        'Bạn là chuyên gia lập kế hoạch học tập cho sinh viên. Hãy chia nhỏ mục tiêu lớn thành các sub-task cụ thể theo từng ngày, có thời lượng ước tính hợp lý và trả về JSON chuẩn.';
      const userPrompt = JSON.stringify({
        goal: input.goal,
        courseName: input.courseName || null,
        startDate,
        targetDate,
        dailyMinutesBudget: dailyMinutes,
        contextNotes: input.contextNotes || null,
        existingPendingTasksCount: workload?.summary.pendingTasksCount ?? 0,
      });

      const structured = await openRouterService.createStructuredJson({
        taskType: 'reasoning',
        schemaName: 'task_breakdown_plan',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content:
              `Hãy chia nhỏ mục tiêu học tập sau thành 4–12 sub-tasks theo từng ngày từ ${startDate} đến ${targetDate}.\n` +
              `Dữ liệu đầu vào:\n${userPrompt}\n\n` +
              `Trả về JSON đúng dạng:\n` +
              `{\n  "strategySummary": "Tóm tắt chiến lược chia nhỏ",\n  "tasks": [\n    {\n      "dayOffset": 0,\n      "title": "Tên sub-task ngắn gọn",\n      "description": "Hướng dẫn thực hiện cụ thể",\n      "priority": "LOW|MEDIUM|HIGH",\n      "estimatedMinutes": 60,\n      "dueDate": "YYYY-MM-DD"\n    }\n  ]\n}`,
          },
        ],
        validateFn: (raw: any) => {
          if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks) || raw.tasks.length === 0) {
            return { ok: false, error: 'Thiếu mảng tasks hợp lệ.' };
          }
          const normalizedTasks = raw.tasks.slice(0, 20).map((t: any, idx: number) => {
            const offset = Number.isFinite(Number(t.dayOffset)) ? Math.max(0, Number(t.dayOffset)) : idx;
            const due =
              typeof t.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t.dueDate)
                ? t.dueDate.slice(0, 10)
                : addDaysToIsoDate(startDate, offset);
            const pri = ['LOW', 'MEDIUM', 'HIGH'].includes(String(t.priority).toUpperCase())
              ? (String(t.priority).toUpperCase() as 'LOW' | 'MEDIUM' | 'HIGH')
              : 'MEDIUM';
            return {
              dayOffset: offset,
              title: String(t.title || `Bước ${idx + 1}: ${input.goal}`).slice(0, 250),
              description: String(t.description || ''),
              priority: pri,
              estimatedMinutes: Math.max(15, Math.min(360, Number(t.estimatedMinutes) || 60)),
              dueDate: due,
            };
          });
          return {
            ok: true,
            value: {
              strategySummary: String(raw.strategySummary || `Lộ trình thực hiện: ${input.goal}`),
              tasks: normalizedTasks,
            },
          };
        },
      });

      generated = structured.data;
      modelUsed = structured.modelUsed;
    } else {
      const spanDays = Math.max(
        1,
        Math.min(7, enumerateIsoDates(startDate, targetDate).length)
      );
      const phases = [
        'Khảo sát yêu cầu & thu thập tài liệu nền tảng',
        'Phân tích cấu trúc, đề cương và chia phần trọng tâm',
        'Thực hành / triển khai nội dung cốt lõi (Phần 1)',
        'Thực hành / hoàn thiện nội dung nâng cao (Phần 2)',
        'Ôn tập, tự kiểm tra và sửa lỗi chi tiết',
        'Tổng kết, rà soát lần cuối trước hạn',
      ];
      generated = {
        strategySummary: `Chia mục tiêu "${input.goal}" thành ${Math.min(phases.length, spanDays + 1)} chặng từ ${startDate} đến ${targetDate} (mỗi phiên ~${Math.min(120, dailyMinutes)} phút).`,
        tasks: phases.slice(0, Math.min(phases.length, spanDays + 1)).map((phase, idx) => ({
          dayOffset: Math.min(idx, spanDays - 1),
          title: `[${input.courseName || 'Học tập'}] ${phase}`,
          description: `Mục tiêu gốc: ${input.goal}. ${input.contextNotes || ''}`.trim(),
          priority: idx >= 4 ? 'HIGH' : idx === 0 ? 'HIGH' : 'MEDIUM',
          estimatedMinutes: Math.min(120, Math.max(45, dailyMinutes)),
          dueDate: addDaysToIsoDate(startDate, Math.min(idx, spanDays - 1)),
        })),
      };
    }

    const formattedTasks: BulkTaskItemInput[] = generated.tasks.map((t, idx) => ({
      courseId: input.courseId ? input.courseId.toString() : null,
      courseName: input.courseName || null,
      title: t.title,
      description: t.description,
      status: 'TODO',
      priority: t.priority,
      dueDate: `${t.dueDate}T23:59:00+07:00`,
      estimatedMinutes: t.estimatedMinutes,
      source: 'AI_BREAKDOWN',
      sortOrder: idx,
    }));

    const proposal = await prisma.aiPlanProposal.create({
      data: {
        user_id: userId,
        proposal_type: ProposalType.TASK_BREAKDOWN,
        course_id: input.courseId ?? null,
        input_params: input as any,
        proposed_tasks: formattedTasks as any,
        summary: generated.strategySummary,
        status: ProposalStatus.PENDING,
      },
    });

    return {
      proposalId: proposal.id.toString(),
      modelUsed,
      goal: input.goal,
      strategySummary: generated.strategySummary,
      tasks: formattedTasks,
    };
  }

  /**
   * 2. POST /api/v1/ai/task-breakdown/apply
   */
  async applyTaskBreakdown(
    userId: bigint,
    input: {
      proposalId?: bigint;
      tasks?: BulkTaskItemInput[];
      source?: 'AI_BREAKDOWN' | 'AI_SCHEDULE';
    }
  ) {
    let tasksToCreate: BulkTaskItemInput[] = input.tasks || [];
    let source: 'AI_BREAKDOWN' | 'AI_SCHEDULE' = input.source || 'AI_BREAKDOWN';
    let proposalRecord: any = null;

    if (input.proposalId !== undefined) {
      proposalRecord = await prisma.aiPlanProposal.findFirst({
        where: { id: input.proposalId, user_id: userId },
      });
      if (!proposalRecord) {
        throw new AppError(404, 'ERR_AI_PROPOSAL_NOT_FOUND', 'Không tìm thấy bản kế hoạch AI.');
      }
      if (tasksToCreate.length === 0) {
        tasksToCreate = (proposalRecord.proposed_tasks as BulkTaskItemInput[]) || [];
      }
      if (!input.source && proposalRecord.proposal_type === ProposalType.SCHEDULE_OPTIMIZER) {
        source = 'AI_SCHEDULE';
      }
    }

    if (tasksToCreate.length === 0) {
      throw new AppError(400, 'ERR_VALIDATION', 'Không có task nào để áp dụng vào task-service.');
    }

    const normalizedTasks: BulkTaskItemInput[] = tasksToCreate.map((t, idx) => ({
      courseId: t.courseId ?? null,
      courseName: t.courseName ?? null,
      title: t.title,
      description: t.description ?? null,
      status: t.status || 'TODO',
      priority: t.priority || 'MEDIUM',
      dueDate: t.dueDate ?? null,
      scheduledStart: t.scheduledStart ?? null,
      scheduledEnd: t.scheduledEnd ?? null,
      estimatedMinutes: t.estimatedMinutes ?? null,
      source: t.source || source,
      sortOrder: t.sortOrder ?? idx,
    }));

    const result = await internalClientService.bulkCreateTasks(userId, normalizedTasks, source);

    if (proposalRecord) {
      await prisma.aiPlanProposal.update({
        where: { id: proposalRecord.id },
        data: {
          status: ProposalStatus.APPLIED,
          applied_at: new Date(),
        },
      });
    }

    return {
      proposalId: proposalRecord ? proposalRecord.id.toString() : null,
      source,
      createdCount: result.createdCount,
      tasks: result.tasks,
    };
  }

  /**
   * 3. POST /api/v1/ai/schedule-optimizer (2-Stage Neuro-Symbolic)
   */
  async optimizeSchedule(
    userId: bigint,
    input: {
      startDate?: string;
      endDate?: string;
      dailyStartTime?: string;
      dailyEndTime?: string;
      preferredSessionMinutes?: number;
      breakMinutes?: number;
      maxSessionsPerDay?: number;
      autoApply?: boolean;
    }
  ) {
    const startDate = input.startDate || getVietnamTodayDateStr();
    const endDate = input.endDate || addDaysToIsoDate(startDate, 6);
    const dailyStartTime = input.dailyStartTime || '07:30';
    const dailyEndTime = input.dailyEndTime || '22:00';
    const preferredSessionMinutes = input.preferredSessionMinutes ?? 60;
    const breakMinutes = input.breakMinutes ?? 15;
    const maxSessionsPerDay = input.maxSessionsPerDay ?? 3;

    const [schedule, workload, performance] = await Promise.all([
      internalClientService.getUserSchedule(userId, { startDate, endDate }),
      internalClientService.getUserWorkload(userId, 14),
      internalClientService.getUserPerformanceSummary(userId).catch(() => null),
    ]);

    // Stage 1: Deterministic Constraint Solver
    const freeSlots = computeFreeTimeSlots({
      startDate,
      endDate,
      dailyStartTime,
      dailyEndTime,
      minSlotMinutes: Math.min(45, preferredSessionMinutes),
      breakMinutes,
      occurrences: schedule.occurrences,
      scheduledTasks: workload.scheduledSelfStudy,
    });

    const unscheduledTasks = workload.pendingTasks.filter((t) => !t.scheduledStart);
    const slotMap = new Map(freeSlots.map((s) => [s.slotId, s]));

    if (freeSlots.length === 0 || unscheduledTasks.length === 0) {
      return {
        proposalId: null,
        range: { startDate, endDate },
        freeSlotsCount: freeSlots.length,
        freeSlots,
        summary:
          unscheduledTasks.length === 0
            ? 'Hiện không có task tồn đọng chưa lên lịch.'
            : 'Không tìm thấy khung giờ trống phù hợp trong khoảng thời gian đã chọn.',
        suggestedSessions: [],
        appliedResult: null,
      };
    }

    let allocations: Array<{
      slotId: string;
      taskId: string | null;
      courseId: string | null;
      courseName: string | null;
      title: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH';
      durationMinutes: number;
      reason: string;
    }> = [];
    let strategySummary = '';
    let modelUsed = 'neuro-symbolic-greedy';

    // Stage 2: LLM Semantic Planner (khi có OpenRouter)
    if (openRouterService.isConfigured()) {
      try {
        const atRiskNames =
          performance?.coursesNeedingAttention.atRiskInProgress.map((c: any) => c.name) || [];

        const structured = await openRouterService.createStructuredJson({
          taskType: 'reasoning',
          schemaName: 'schedule_optimizer_plan',
          messages: [
            {
              role: 'system',
              content:
                'Bạn là bộ lập lịch tự học thông minh. Chỉ được phép gán task vào các slotId có trong danh sách freeSlots. Ưu tiên task quá hạn, deadline gần và các môn đang có nguy cơ điểm thấp.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                range: { startDate, endDate },
                preferredSessionMinutes,
                maxSessionsPerDay,
                atRiskCourses: atRiskNames,
                freeSlots: freeSlots.slice(0, 35),
                pendingTasks: unscheduledTasks.slice(0, 25).map((t) => ({
                  id: t.id,
                  courseId: t.courseId,
                  courseName: t.courseName,
                  title: t.title,
                  priority: t.priority,
                  dueDate: t.dueDate,
                  estimatedMinutes: t.estimatedMinutes || preferredSessionMinutes,
                })),
                outputInstruction:
                  'Trả JSON: { "strategySummary": "...", "allocations": [ { "slotId": "...", "taskId": "...", "courseId": null, "courseName": null, "title": "...", "priority": "HIGH|MEDIUM|LOW", "durationMinutes": 60, "reason": "..." } ] }',
              }),
            },
          ],
          validateFn: (raw: any) => {
            if (!raw || typeof raw !== 'object' || !Array.isArray(raw.allocations)) {
              return { ok: false, error: 'Thiếu mảng allocations.' };
            }
            const validItems = raw.allocations
              .filter((a: any) => typeof a?.slotId === 'string' && slotMap.has(a.slotId))
              .map((a: any) => {
                const slot = slotMap.get(a.slotId)!;
                const dur = Math.max(
                  30,
                  Math.min(slot.durationMinutes, Number(a.durationMinutes) || preferredSessionMinutes)
                );
                return {
                  slotId: a.slotId,
                  taskId: a.taskId ? String(a.taskId) : null,
                  courseId: a.courseId ? String(a.courseId) : null,
                  courseName: a.courseName ? String(a.courseName) : null,
                  title: String(a.title || 'Phiên tự học'),
                  priority: (['LOW', 'MEDIUM', 'HIGH'].includes(String(a.priority).toUpperCase())
                    ? String(a.priority).toUpperCase()
                    : 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH',
                  durationMinutes: dur,
                  reason: String(a.reason || 'Phân bổ theo độ ưu tiên và khung giờ trống.'),
                };
              });
            return {
              ok: true,
              value: {
                strategySummary: String(
                  raw.strategySummary || 'Đã tối ưu lịch tự học dựa trên khung giờ trống.'
                ),
                allocations: validItems,
              },
            };
          },
        });

        allocations = structured.data.allocations;
        strategySummary = structured.data.strategySummary;
        modelUsed = structured.modelUsed;
      } catch {
        allocations = [];
      }
    }

    // Deterministic Greedy Fallback hoặc nếu LLM không trả được slot hợp lệ
    if (allocations.length === 0) {
      const sortedTasks = [...unscheduledTasks].sort((a, b) => {
        const priRank = { HIGH: 3, MEDIUM: 2, LOW: 1 };
        const diffPri = priRank[b.priority] - priRank[a.priority];
        if (diffPri !== 0) return diffPri;
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        return a.dueDate ? -1 : 1;
      });

      const daySessionCount = new Map<string, number>();
      let taskIdx = 0;
      for (const slot of freeSlots) {
        if (taskIdx >= sortedTasks.length) break;
        const count = daySessionCount.get(slot.date) || 0;
        if (count >= maxSessionsPerDay) continue;

        const task = sortedTasks[taskIdx++];
        const dur = Math.min(
          slot.durationMinutes,
          Math.max(45, Math.min(90, task.estimatedMinutes || preferredSessionMinutes))
        );
        allocations.push({
          slotId: slot.slotId,
          taskId: task.id,
          courseId: task.courseId,
          courseName: task.courseName,
          title: `Tự học: ${task.title}`,
          priority: task.priority,
          durationMinutes: dur,
          reason: task.dueDate
            ? `Ưu tiên ${task.priority}, hạn chót ${task.dueDate.slice(0, 10)}.`
            : `Ưu tiên ${task.priority}, tận dụng khung giờ trống ${slot.startTime}–${slot.endTime}.`,
        });
        daySessionCount.set(slot.date, count + 1);
      }
      strategySummary = `Đã sắp xếp ${allocations.length} phiên tự học vào các khung giờ trống không trùng thời khóa biểu từ ${startDate} đến ${endDate}.`;
    }

    // Post-validation: Chống trùng giờ tuyệt đối trên cùng 1 slot
    const slotCursor = new Map<string, number>();
    const suggestedSessions: Array<{
      slotId: string;
      date: string;
      startTime: string;
      endTime: string;
      scheduledStart: string;
      scheduledEnd: string;
      sourceTaskId: string | null;
      courseId: string | null;
      courseName: string | null;
      title: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH';
      estimatedMinutes: number;
      reason: string;
    }> = [];

    for (const alloc of allocations) {
      const slot = slotMap.get(alloc.slotId);
      if (!slot) continue;
      const slotStartMin = hhmmToMinutes(slot.startTime);
      const slotEndMin = hhmmToMinutes(slot.endTime);
      const currentStart = slotCursor.get(slot.slotId) ?? slotStartMin;
      if (currentStart + 30 > slotEndMin) continue;

      const actualDur = Math.min(alloc.durationMinutes, slotEndMin - currentStart);
      const actualEnd = currentStart + actualDur;
      const startTime = minutesToHhmm(currentStart);
      const endTime = minutesToHhmm(actualEnd);

      suggestedSessions.push({
        slotId: slot.slotId,
        date: slot.date,
        startTime,
        endTime,
        scheduledStart: `${slot.date}T${startTime}:00+07:00`,
        scheduledEnd: `${slot.date}T${endTime}:00+07:00`,
        sourceTaskId: alloc.taskId,
        courseId: alloc.courseId,
        courseName: alloc.courseName,
        title: alloc.title,
        priority: alloc.priority,
        estimatedMinutes: actualDur,
        reason: alloc.reason,
      });

      slotCursor.set(slot.slotId, actualEnd + breakMinutes);
    }

    const bulkTasks: BulkTaskItemInput[] = suggestedSessions.map((s, idx) => ({
      courseId: s.courseId,
      courseName: s.courseName,
      title: s.title,
      description: s.reason,
      status: 'TODO',
      priority: s.priority,
      dueDate: s.scheduledEnd,
      scheduledStart: s.scheduledStart,
      scheduledEnd: s.scheduledEnd,
      estimatedMinutes: s.estimatedMinutes,
      source: 'AI_SCHEDULE',
      sortOrder: idx,
    }));

    const proposal = await prisma.aiPlanProposal.create({
      data: {
        user_id: userId,
        proposal_type: ProposalType.SCHEDULE_OPTIMIZER,
        input_params: input as any,
        proposed_tasks: bulkTasks as any,
        summary: strategySummary,
        status: input.autoApply ? ProposalStatus.APPLIED : ProposalStatus.PENDING,
        applied_at: input.autoApply ? new Date() : null,
      },
    });

    let appliedResult = null;
    if (input.autoApply && bulkTasks.length > 0) {
      appliedResult = await internalClientService.bulkCreateTasks(
        userId,
        bulkTasks,
        'AI_SCHEDULE'
      );
    }

    return {
      proposalId: proposal.id.toString(),
      modelUsed,
      range: { startDate, endDate },
      freeSlotsCount: freeSlots.length,
      freeSlots,
      summary: strategySummary,
      suggestedSessions,
      tasksForApply: bulkTasks,
      appliedResult,
    };
  }

  /**
   * 4. POST /api/v1/ai/academic-advisor
   */
  async academicAdvisor(
    userId: bigint,
    input: {
      focusQuestion?: string;
      targetCpa4?: number;
    } = {}
  ) {
    const [performance, workload] = await Promise.all([
      internalClientService.getUserPerformanceSummary(userId),
      internalClientService.getUserWorkload(userId, 14).catch(() => null),
    ]);

    let advice: {
      overallAssessment: string;
      strengths: string[];
      risks: string[];
      prioritizedActions: Array<{
        title: string;
        urgency: 'HIGH' | 'MEDIUM' | 'LOW';
        detail: string;
      }>;
      studyRecommendations: string[];
    };
    let modelUsed = 'grounded-academic-analyzer';

    if (openRouterService.isConfigured()) {
      const structured = await openRouterService.createStructuredJson({
        taskType: 'reasoning',
        schemaName: 'academic_advisor_report',
        messages: [
          {
            role: 'system',
            content:
              'Bạn là Cố vấn Học tập Đại học AI. Hãy phân tích chính xác số liệu CPA/GPA, môn đang học có nguy cơ rớt, môn nợ và khối lượng công việc hiện tại. Tuyệt đối không bịa số liệu ngoài dữ liệu cung cấp.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              focusQuestion: input.focusQuestion || null,
              targetCpa4: input.targetCpa4 ?? null,
              performanceSummary: performance,
              workloadSummary: workload?.summary || null,
              outputInstruction:
                'Trả về JSON: { "overallAssessment": "...", "strengths": ["..."], "risks": ["..."], "prioritizedActions": [{ "title": "...", "urgency": "HIGH|MEDIUM|LOW", "detail": "..." }], "studyRecommendations": ["..."] }',
            }),
          },
        ],
        validateFn: (raw: any) => {
          if (!raw || typeof raw !== 'object' || !raw.overallAssessment) {
            return { ok: false, error: 'Thiếu overallAssessment.' };
          }
          return {
            ok: true,
            value: {
              overallAssessment: String(raw.overallAssessment),
              strengths: Array.isArray(raw.strengths) ? raw.strengths.map(String) : [],
              risks: Array.isArray(raw.risks) ? raw.risks.map(String) : [],
              prioritizedActions: Array.isArray(raw.prioritizedActions)
                ? raw.prioritizedActions.map((a: any) => ({
                    title: String(a?.title || 'Hành động đề xuất'),
                    urgency: (['HIGH', 'MEDIUM', 'LOW'].includes(String(a?.urgency).toUpperCase())
                      ? String(a.urgency).toUpperCase()
                      : 'MEDIUM') as 'HIGH' | 'MEDIUM' | 'LOW',
                    detail: String(a?.detail || ''),
                  }))
                : [],
              studyRecommendations: Array.isArray(raw.studyRecommendations)
                ? raw.studyRecommendations.map(String)
                : [],
            },
          };
        },
      });
      advice = structured.data;
      modelUsed = structured.modelUsed;
    } else {
      const cpaText =
        performance.overall.cpa4 !== null
          ? `CPA hiện tại là ${performance.overall.cpa4}/4.0 (${performance.overall.cpa10}/10), xếp loại ${performance.overall.academicStanding || 'chưa xác định'}.`
          : 'Chưa có dữ liệu điểm tổng kết để tính CPA.';
      const strengths = performance.highlights.strongestSubjects.map(
        (s: any) => `${s.name}: đạt ${s.finalScore10}/10 (${s.letterGrade})`
      );
      const risks = [
        ...performance.coursesNeedingAttention.failedNotPassed.map(
          (f: any) => `Môn nợ chưa qua: ${f.name} (${f.credits} TC)`
        ),
        ...performance.coursesNeedingAttention.atRiskInProgress.map(
          (r: any) => `${r.name}: ${r.reasons.join(' ')}`
        ),
      ];

      advice = {
        overallAssessment: `${cpaText} Tiến độ tích lũy đạt ${performance.overall.accumulatedCredits}/${performance.overall.totalRequiredCredits} tín chỉ (${performance.overall.completionPercentage}%).`,
        strengths:
          strengths.length > 0
            ? strengths
            : ['Chưa có đủ dữ liệu môn đã qua để thống kê môn thế mạnh.'],
        risks: risks.length > 0 ? risks : ['Chưa ghi nhận môn học nào ở mức cảnh báo rủi ro cao.'],
        prioritizedActions: [
          ...(performance.coursesNeedingAttention.atRiskInProgress.length > 0
            ? [
                {
                  title: 'Ưu tiên cứu điểm các môn đang có nguy cơ rớt',
                  urgency: 'HIGH' as const,
                  detail: `Tập trung ôn tập các cột điểm cuối kỳ còn lại của ${performance.coursesNeedingAttention.atRiskInProgress
                    .map((c: any) => c.name)
                    .join(', ')}.`,
                },
              ]
            : []),
          ...(workload && workload.summary.overdueCount > 0
            ? [
                {
                  title: 'Xử lý ngay các deadline quá hạn',
                  urgency: 'HIGH' as const,
                  detail: `Hiện bạn có ${workload.summary.overdueCount} task quá hạn trên tổng số ${workload.summary.pendingTasksCount} task đang chờ.`,
                },
              ]
            : []),
        ],
        studyRecommendations: [
          'Sử dụng tính năng Schedule Optimizer để phân bổ tối thiểu 60–90 phút tự học cho các môn có trọng số cuối kỳ lớn.',
          'Tải tài liệu bài giảng lên môn học và dùng AI Quizzes để tự kiểm tra trước kỳ thi.',
        ],
      };
    }

    return {
      modelUsed,
      snapshot: {
        overall: performance.overall,
        coursesNeedingAttention: performance.coursesNeedingAttention,
        workloadSummary: workload?.summary || null,
      },
      advice,
    };
  }

  /**
   * 5. POST /api/v1/ai/materials/:materialId/summarize
   */
  async summarizeMaterial(
    userId: bigint,
    materialId: bigint,
    input: {
      length?: 'short' | 'medium' | 'detailed';
      language?: 'vi' | 'en';
      forceRefresh?: boolean;
    } = {}
  ) {
    const length = input.length || 'medium';
    const language = input.language || 'vi';

    const indexed = await ragService.indexMaterial(userId, materialId);
    const cleanText = sanitizeText(indexed.material.extractedText || '');

    if (!cleanText) {
      throw new AppError(
        422,
        'ERR_AI_MATERIAL_NO_TEXT',
        'Tài liệu này chưa có văn bản trích xuất (extractedText) để AI tóm tắt.'
      );
    }

    const contentHash = indexed.contentHash || computeSha256(cleanText);
    const configHash = computeSha256(JSON.stringify({ length, language }));

    if (!input.forceRefresh) {
      const cached = await prisma.aiMaterialArtifact.findUnique({
        where: {
          material_id_artifact_type_content_hash_config_hash: {
            material_id: materialId,
            artifact_type: ArtifactType.SUMMARY,
            content_hash: contentHash,
            config_hash: configHash,
          },
        },
      });
      if (cached && cached.user_id === userId) {
        return {
          materialId: materialId.toString(),
          title: indexed.material.title,
          course: indexed.material.course,
          cached: true,
          modelUsed: cached.model_used,
          summary: cached.payload,
        };
      }
    }

    const excerptForModel = cleanText.slice(0, 18000);
    let summaryPayload: {
      overview: string;
      keyTakeaways: string[];
      sections: Array<{ heading: string; bullets: string[] }>;
      keyTerms: Array<{ term: string; definition: string }>;
      studyTips: string[];
    };
    let modelUsed = 'extractive-summarizer';

    if (openRouterService.isConfigured()) {
      const structured = await openRouterService.createStructuredJson({
        taskType: 'chat',
        schemaName: 'material_summary',
        messages: [
          {
            role: 'system',
            content: `Bạn là trợ giảng đại học. Hãy tóm tắt tài liệu môn "${indexed.material.course.name}" bằng ${
              language === 'en' ? 'tiếng Anh' : 'tiếng Việt'
            } với mức độ chi tiết "${length}". Chỉ tóm tắt thông tin có thật trong tài liệu.`,
          },
          {
            role: 'user',
            content:
              `Tiêu đề tài liệu: ${indexed.material.title}\n\nNội dung tài liệu:\n${excerptForModel}\n\n` +
              `Trả về JSON: { "overview": "...", "keyTakeaways": ["..."], "sections": [{ "heading": "...", "bullets": ["..."] }], "keyTerms": [{ "term": "...", "definition": "..." }], "studyTips": ["..."] }`,
          },
        ],
        validateFn: (raw: any) => {
          if (!raw || typeof raw !== 'object' || !raw.overview) {
            return { ok: false, error: 'Thiếu trường overview.' };
          }
          return {
            ok: true,
            value: {
              overview: String(raw.overview),
              keyTakeaways: Array.isArray(raw.keyTakeaways) ? raw.keyTakeaways.map(String) : [],
              sections: Array.isArray(raw.sections)
                ? raw.sections.map((s: any) => ({
                    heading: String(s?.heading || 'Phần nội dung'),
                    bullets: Array.isArray(s?.bullets) ? s.bullets.map(String) : [],
                  }))
                : [],
              keyTerms: Array.isArray(raw.keyTerms)
                ? raw.keyTerms.map((k: any) => ({
                    term: String(k?.term || ''),
                    definition: String(k?.definition || ''),
                  }))
                : [],
              studyTips: Array.isArray(raw.studyTips) ? raw.studyTips.map(String) : [],
            },
          };
        },
      });
      summaryPayload = structured.data;
      modelUsed = structured.modelUsed;
    } else {
      const paragraphs = cleanText.split(/\n{2,}/).filter((p) => p.trim().length > 20);
      summaryPayload = {
        overview: paragraphs[0]?.slice(0, 400) || cleanText.slice(0, 400),
        keyTakeaways: paragraphs.slice(0, 5).map((p) => p.slice(0, 220).trim()),
        sections: [
          {
            heading: indexed.material.title,
            bullets: paragraphs.slice(0, 6).map((p) => p.slice(0, 200).trim()),
          },
        ],
        keyTerms: [],
        studyTips: [
          'Cấu hình OPENROUTER_API_KEY để bật tóm tắt ngữ nghĩa sâu và trích xuất thuật ngữ tự động.',
        ],
      };
    }

    await prisma.aiMaterialArtifact.upsert({
      where: {
        material_id_artifact_type_content_hash_config_hash: {
          material_id: materialId,
          artifact_type: ArtifactType.SUMMARY,
          content_hash: contentHash,
          config_hash: configHash,
        },
      },
      update: {
        payload: summaryPayload as any,
        model_used: modelUsed,
      },
      create: {
        user_id: userId,
        material_id: materialId,
        artifact_type: ArtifactType.SUMMARY,
        content_hash: contentHash,
        config_hash: configHash,
        payload: summaryPayload as any,
        model_used: modelUsed,
      },
    });

    return {
      materialId: materialId.toString(),
      title: indexed.material.title,
      course: indexed.material.course,
      cached: false,
      modelUsed,
      summary: summaryPayload,
    };
  }

  /**
   * 6. POST /api/v1/ai/materials/:materialId/quizzes
   */
  async generateMaterialQuizzes(
    userId: bigint,
    materialId: bigint,
    input: {
      questionCount?: number;
      quizType?: 'MULTIPLE_CHOICE' | 'FLASHCARD' | 'MIXED';
      difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
      forceRefresh?: boolean;
    } = {}
  ) {
    const questionCount = input.questionCount ?? 5;
    const quizType = input.quizType || 'MULTIPLE_CHOICE';
    const difficulty = input.difficulty || 'MEDIUM';

    const indexed = await ragService.indexMaterial(userId, materialId);
    const cleanText = sanitizeText(indexed.material.extractedText || '');

    if (!cleanText) {
      throw new AppError(
        422,
        'ERR_AI_MATERIAL_NO_TEXT',
        'Tài liệu này chưa có văn bản trích xuất (extractedText) để tạo câu hỏi ôn tập.'
      );
    }

    const contentHash = indexed.contentHash || computeSha256(cleanText);
    const configHash = computeSha256(JSON.stringify({ questionCount, quizType, difficulty }));

    if (!input.forceRefresh) {
      const cached = await prisma.aiMaterialArtifact.findUnique({
        where: {
          material_id_artifact_type_content_hash_config_hash: {
            material_id: materialId,
            artifact_type: ArtifactType.QUIZ,
            content_hash: contentHash,
            config_hash: configHash,
          },
        },
      });
      if (cached && cached.user_id === userId) {
        return {
          materialId: materialId.toString(),
          title: indexed.material.title,
          course: indexed.material.course,
          cached: true,
          modelUsed: cached.model_used,
          quiz: cached.payload,
        };
      }
    }

    const excerptForModel = cleanText.slice(0, 18000);
    let quizPayload: {
      multipleChoice: Array<{
        question: string;
        options: string[];
        correctOptionIndex: number;
        explanation: string;
        difficulty: string;
      }>;
      flashcards: Array<{
        front: string;
        back: string;
      }>;
    };
    let modelUsed = 'extractive-quiz-generator';

    if (openRouterService.isConfigured()) {
      const structured = await openRouterService.createStructuredJson({
        taskType: 'chat',
        schemaName: 'material_quizzes',
        messages: [
          {
            role: 'system',
            content:
              'Bạn là giảng viên ra đề ôn tập đại học. Tạo câu hỏi bám sát nội dung tài liệu được cung cấp, đáp án nhiễu hợp lý, giải thích rõ ràng.',
          },
          {
            role: 'user',
            content:
              `Môn học: ${indexed.material.course.name} | Tài liệu: ${indexed.material.title}\n` +
              `Số lượng mục tiêu: ${questionCount} | Loại: ${quizType} | Độ khó: ${difficulty}\n\n` +
              `Nội dung:\n${excerptForModel}\n\n` +
              `Trả về JSON đúng dạng:\n` +
              `{\n  "multipleChoice": [\n    {\n      "question": "Câu hỏi",\n      "options": ["A...", "B...", "C...", "D..."],\n      "correctOptionIndex": 0,\n      "explanation": "Giải thích vì sao đúng",\n      "difficulty": "MEDIUM"\n    }\n  ],\n  "flashcards": [\n    { "front": "Khái niệm/Câu hỏi", "back": "Định nghĩa/Trả lời" }\n  ]\n}`,
          },
        ],
        validateFn: (raw: any) => {
          if (!raw || typeof raw !== 'object') {
            return { ok: false, error: 'Output không phải object.' };
          }
          const mc = Array.isArray(raw.multipleChoice)
            ? raw.multipleChoice
                .filter(
                  (q: any) =>
                    q?.question && Array.isArray(q?.options) && q.options.length >= 2
                )
                .map((q: any) => ({
                  question: String(q.question),
                  options: q.options.slice(0, 4).map(String),
                  correctOptionIndex: Math.max(
                    0,
                    Math.min(q.options.length - 1, Number(q.correctOptionIndex) || 0)
                  ),
                  explanation: String(q.explanation || ''),
                  difficulty: String(q.difficulty || difficulty),
                }))
            : [];
          const fc = Array.isArray(raw.flashcards)
            ? raw.flashcards
                .filter((f: any) => f?.front && f?.back)
                .map((f: any) => ({
                  front: String(f.front),
                  back: String(f.back),
                }))
            : [];
          if (mc.length === 0 && fc.length === 0) {
            return { ok: false, error: 'Không có câu hỏi hoặc flashcard nào được tạo.' };
          }
          return {
            ok: true,
            value: { multipleChoice: mc, flashcards: fc },
          };
        },
      });
      quizPayload = structured.data;
      modelUsed = structured.modelUsed;
    } else {
      const sentences = cleanText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 30)
        .slice(0, questionCount);

      quizPayload = {
        multipleChoice:
          quizType === 'FLASHCARD'
            ? []
            : sentences.map((s, idx) => ({
                question: `Theo tài liệu "${indexed.material.title}", nội dung nào sau đây là chính xác (Ý #${idx + 1})?`,
                options: [
                  s.slice(0, 140),
                  'Nội dung này không được đề cập trong tài liệu.',
                  'Khái niệm hoàn toàn trái ngược với tài liệu.',
                  'Tất cả các phương án còn lại đều sai.',
                ],
                correctOptionIndex: 0,
                explanation: `Trích trực tiếp từ tài liệu: "${s.slice(0, 180)}"`,
                difficulty,
              })),
        flashcards:
          quizType === 'MULTIPLE_CHOICE'
            ? []
            : sentences.map((s, idx) => ({
                front: `Kiến thức trọng tâm #${idx + 1} (${indexed.material.title})`,
                back: s.slice(0, 240),
              })),
      };
    }

    await prisma.aiMaterialArtifact.upsert({
      where: {
        material_id_artifact_type_content_hash_config_hash: {
          material_id: materialId,
          artifact_type: ArtifactType.QUIZ,
          content_hash: contentHash,
          config_hash: configHash,
        },
      },
      update: {
        payload: quizPayload as any,
        model_used: modelUsed,
      },
      create: {
        user_id: userId,
        material_id: materialId,
        artifact_type: ArtifactType.QUIZ,
        content_hash: contentHash,
        config_hash: configHash,
        payload: quizPayload as any,
        model_used: modelUsed,
      },
    });

    return {
      materialId: materialId.toString(),
      title: indexed.material.title,
      course: indexed.material.course,
      cached: false,
      modelUsed,
      quiz: quizPayload,
    };
  }
}

export const aiFeaturesService = new AiFeaturesService();
