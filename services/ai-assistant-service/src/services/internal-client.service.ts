import { env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';
import {
  AcademicKnowledgeSnapshot,
  AcademicMaterialContent,
  AcademicPerformanceSummary,
  AcademicScheduleResponse,
  ApiResponse,
  BulkTaskItemInput,
  TaskItemDto,
  TaskWorkloadResponse,
} from '../types';
import { logger } from '../utils/logger';

export class InternalClientService {
  private async requestJson<T>(
    url: string,
    init: RequestInit = {},
    serviceName = 'internal-service'
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init.headers || {}),
        },
        signal: AbortSignal.timeout(env.INTERNAL_HTTP_TIMEOUT_MS),
      });
    } catch (error: any) {
      logger.error(`Failed calling ${serviceName} (${url}):`, error?.message || error);
      throw new AppError(
        503,
        'ERR_INTERNAL_SERVICE_UNAVAILABLE',
        `Dịch vụ ${serviceName} hiện không phản hồi.`
      );
    }

    const rawText = await response.text().catch(() => '');
    let parsed: ApiResponse<T> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as ApiResponse<T>) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok || !parsed?.success) {
      const code = parsed?.error?.code || 'ERR_INTERNAL_CALL_FAILED';
      const message =
        parsed?.error?.message ||
        `Gọi nội bộ sang ${serviceName} thất bại (HTTP ${response.status}).`;
      const status = response.status >= 400 && response.status < 500 ? response.status : 502;
      throw new AppError(status, code, message, parsed?.error?.details);
    }

    return parsed.data as T;
  }

  /**
   * GET /internal/academic/users/{userId}/schedule
   */
  async getUserSchedule(
    userId: bigint,
    options: { startDate?: string; endDate?: string; semesterId?: bigint } = {}
  ): Promise<AcademicScheduleResponse> {
    const url = new URL(
      `${env.ACADEMIC_SERVICE_URL}/internal/academic/users/${userId.toString()}/schedule`
    );
    if (options.startDate) url.searchParams.set('startDate', options.startDate);
    if (options.endDate) url.searchParams.set('endDate', options.endDate);
    if (options.semesterId !== undefined) {
      url.searchParams.set('semesterId', options.semesterId.toString());
    }

    return this.requestJson<AcademicScheduleResponse>(
      url.toString(),
      { method: 'GET' },
      'academic-service'
    );
  }

  /**
   * GET /internal/academic/users/{userId}/performance-summary
   */
  async getUserPerformanceSummary(userId: bigint): Promise<AcademicPerformanceSummary> {
    const url = `${env.ACADEMIC_SERVICE_URL}/internal/academic/users/${userId.toString()}/performance-summary`;
    return this.requestJson<AcademicPerformanceSummary>(
      url,
      { method: 'GET' },
      'academic-service'
    );
  }

  /**
   * GET /internal/academic/users/{userId}/knowledge-snapshot
   */
  async getUserAcademicKnowledgeSnapshot(userId: bigint): Promise<AcademicKnowledgeSnapshot> {
    const url = `${env.ACADEMIC_SERVICE_URL}/internal/academic/users/${userId.toString()}/knowledge-snapshot`;
    return this.requestJson<AcademicKnowledgeSnapshot>(
      url,
      { method: 'GET' },
      'academic-service'
    );
  }

  /**
   * GET /internal/academic/materials/{materialId}/content?userId={userId}
   */
  async getMaterialContent(
    materialId: bigint,
    userId: bigint
  ): Promise<AcademicMaterialContent> {
    const url = new URL(
      `${env.ACADEMIC_SERVICE_URL}/internal/academic/materials/${materialId.toString()}/content`
    );
    url.searchParams.set('userId', userId.toString());

    return this.requestJson<AcademicMaterialContent>(
      url.toString(),
      { method: 'GET' },
      'academic-service'
    );
  }

  /**
   * GET /internal/tasks/users/{userId}/workload
   */
  async getUserWorkload(userId: bigint, days = 14): Promise<TaskWorkloadResponse> {
    const url = new URL(
      `${env.TASK_SERVICE_URL}/internal/tasks/users/${userId.toString()}/workload`
    );
    url.searchParams.set('days', String(days));

    return this.requestJson<TaskWorkloadResponse>(url.toString(), { method: 'GET' }, 'task-service');
  }

  /**
   * POST /internal/tasks/bulk-create
   */
  async bulkCreateTasks(
    userId: bigint,
    tasks: BulkTaskItemInput[],
    source: 'MANUAL' | 'AI_BREAKDOWN' | 'AI_SCHEDULE' = 'AI_BREAKDOWN'
  ): Promise<{
    userId: string;
    createdCount: number;
    tasks: TaskItemDto[];
  }> {
    const url = `${env.TASK_SERVICE_URL}/internal/tasks/bulk-create`;
    return this.requestJson(
      url,
      {
        method: 'POST',
        body: JSON.stringify({
          userId: userId.toString(),
          source,
          tasks,
        }),
      },
      'task-service'
    );
  }
}

export const internalClientService = new InternalClientService();
