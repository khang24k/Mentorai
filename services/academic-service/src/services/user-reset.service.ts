import { env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';
import { logger } from '../utils/logger';

export class UserResetService {
  /**
   * Xác minh mật khẩu người dùng qua internal API của auth-user-service.
   * Lưu ý: Trả về 400 ERR_AUTH_003 (không dùng 401) khi sai mật khẩu
   * để frontend không hiểu nhầm là hết phiên đăng nhập.
   */
  async verifyUserPassword(userId: bigint, password: string): Promise<void> {
    if (!env.INTERNAL_SERVICE_TOKEN) {
      throw new AppError(
        503,
        'ERR_INTERNAL_NOT_CONFIGURED',
        'Hệ thống chưa cấu hình xác thực nội bộ để kiểm tra mật khẩu.'
      );
    }

    let response: Response;
    try {
      response = await fetch(`${env.AUTH_USER_SERVICE_URL}/internal/auth/verify-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Internal-Service-Token': env.INTERNAL_SERVICE_TOKEN,
        },
        body: JSON.stringify({
          userId: userId.toString(),
          password,
        }),
        signal: AbortSignal.timeout(env.INTERNAL_HTTP_TIMEOUT_MS),
      });
    } catch (error) {
      logger.error(
        `Failed to reach auth-user-service for password verification (userId=${userId.toString()}):`,
        error
      );
      throw new AppError(
        503,
        'ERR_AUTH_VERIFICATION_UNAVAILABLE',
        'Không thể kết nối dịch vụ xác thực để kiểm tra mật khẩu. Vui lòng thử lại sau.'
      );
    }

    if (response.status === 404) {
      throw new AppError(404, 'ERR_USER_003', 'Không tìm thấy tài khoản người dùng.');
    }

    if (!response.ok) {
      logger.error(
        `auth-user-service verify-password returned HTTP ${response.status} (userId=${userId.toString()})`
      );
      throw new AppError(
        503,
        'ERR_AUTH_VERIFICATION_UNAVAILABLE',
        'Không thể xác minh mật khẩu với dịch vụ xác thực. Vui lòng thử lại sau.'
      );
    }

    let body: { success?: boolean; data?: { valid?: boolean } } | null = null;
    try {
      body = (await response.json()) as { success?: boolean; data?: { valid?: boolean } };
    } catch (error) {
      logger.error(
        `Invalid JSON from auth-user-service verify-password (userId=${userId.toString()}):`,
        error
      );
      throw new AppError(
        503,
        'ERR_AUTH_VERIFICATION_UNAVAILABLE',
        'Không thể xác minh mật khẩu với dịch vụ xác thực. Vui lòng thử lại sau.'
      );
    }

    if (body?.data?.valid !== true) {
      throw new AppError(400, 'ERR_AUTH_003', 'Mật khẩu xác nhận không chính xác.');
    }
  }

  /**
   * Xóa toàn bộ dữ liệu phía task-service và ai-assistant-service khi reset niên giám.
   */
  async clearDownstreamUserData(userId: bigint): Promise<{ warnings: string[] }> {
    const uid = userId.toString();
    const warnings: string[] = [];

    if (!env.INTERNAL_SERVICE_TOKEN) {
      const msg =
        'Chưa cấu hình INTERNAL_SERVICE_TOKEN nên không thể xóa tự động dữ liệu nhiệm vụ và lịch sử AI.';
      logger.warn(msg);
      warnings.push(msg);
      return { warnings };
    }

    const targets = [
      {
        label: 'dữ liệu nhiệm vụ & lịch nhắc (task-service)',
        url: `${env.TASK_SERVICE_URL}/internal/tasks/users/${uid}/data`,
      },
      {
        label: 'dữ liệu hội thoại & phân tích AI (ai-assistant-service)',
        url: `${env.AI_SERVICE_URL}/internal/ai/users/${uid}/data`,
      },
    ];

    const results = await Promise.allSettled(
      targets.map(async (target) => {
        const res = await fetch(target.url, {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            'X-Internal-Service-Token': env.INTERNAL_SERVICE_TOKEN,
          },
          signal: AbortSignal.timeout(env.INTERNAL_HTTP_TIMEOUT_MS),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
      })
    );

    results.forEach((result, idx) => {
      if (result.status === 'rejected') {
        const reason =
          result.reason instanceof Error ? result.reason.message : String(result.reason);
        logger.warn(
          `Failed to clear ${targets[idx].label} for userId=${uid}: ${reason}`
        );
        warnings.push(
          `Không thể xóa hoàn toàn ${targets[idx].label} (${reason}).`
        );
      }
    });

    return { warnings };
  }
}

export const userResetService = new UserResetService();
