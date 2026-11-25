import { env } from '../config/env';
import { AcademicScheduleResponse, ApiResponse } from '../types';
import { logger } from '../utils/logger';

export class AcademicClientService {
  /**
   * Gọi nội bộ sang academic-service: GET /internal/academic/users/{userId}/schedule
   */
  async getUserSchedule(
    userId: bigint,
    options: {
      startDate: string;
      endDate: string;
      semesterId?: bigint;
    }
  ): Promise<{
    available: boolean;
    data: AcademicScheduleResponse | null;
    warning?: string;
  }> {
    const url = new URL(
      `${env.ACADEMIC_SERVICE_URL}/internal/academic/users/${userId.toString()}/schedule`
    );
    url.searchParams.set('startDate', options.startDate);
    url.searchParams.set('endDate', options.endDate);
    if (options.semesterId !== undefined) {
      url.searchParams.set('semesterId', options.semesterId.toString());
    }

    try {
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(env.INTERNAL_HTTP_TIMEOUT_MS),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        logger.warn(
          `Academic internal schedule returned ${response.status} for user ${userId}: ${text}`
        );
        return {
          available: false,
          data: null,
          warning: `Không thể tải thời khóa biểu từ academic-service (HTTP ${response.status}).`,
        };
      }

      const json = (await response.json()) as ApiResponse<AcademicScheduleResponse>;
      if (!json?.success || !json.data) {
        return {
          available: false,
          data: null,
          warning: json?.error?.message || 'Phản hồi lịch học từ academic-service không hợp lệ.',
        };
      }

      return {
        available: true,
        data: json.data,
      };
    } catch (error: any) {
      logger.warn(`Failed to reach academic-service internal schedule: ${error?.message || error}`);
      return {
        available: false,
        data: null,
        warning:
          'Dịch vụ academic-service hiện chưa phản hồi; tạm thời chỉ hiển thị deadline và lịch tự học.',
      };
    }
  }
}

export const academicClientService = new AcademicClientService();
