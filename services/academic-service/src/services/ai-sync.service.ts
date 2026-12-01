import { env } from '../config/env';
import { logger } from '../utils/logger';

/**
 * Gửi thông báo bất đồng bộ (fire-and-forget) sang ai-assistant-service
 * để tự động đồng bộ RAG ngay khi dữ liệu học vụ hoặc tài liệu thay đổi.
 */
export class AiSyncService {
  private dispatch(url: string, init: RequestInit, label: string): void {
    void fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(env.AI_SYNC_TIMEOUT_MS),
    })
      .then((res) => {
        if (!res.ok) {
          logger.warn(`AI RAG sync notification (${label}) returned HTTP ${res.status}`);
        }
      })
      .catch((error: any) => {
        logger.warn(`AI RAG sync notification (${label}) skipped: ${error?.message || error}`);
      });
  }

  notifyAcademicChanged(userId: bigint, reason: string): void {
    const uid = userId.toString();
    this.dispatch(
      `${env.AI_SERVICE_URL}/internal/ai/users/${uid}/knowledge-sync`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
      `knowledge-sync:${uid}:${reason}`
    );
  }

  notifyMaterialUploaded(userId: bigint, materialId: string | bigint): void {
    const uid = userId.toString();
    const mid = materialId.toString();
    this.dispatch(
      `${env.AI_SERVICE_URL}/internal/ai/users/${uid}/materials/${mid}/sync`,
      { method: 'POST' },
      `material-sync:${uid}:${mid}`
    );
  }

  notifyMaterialDeleted(userId: bigint, materialId: string | bigint): void {
    const uid = userId.toString();
    const mid = materialId.toString();
    this.dispatch(
      `${env.AI_SERVICE_URL}/internal/ai/users/${uid}/materials/${mid}/chunks`,
      { method: 'DELETE' },
      `material-delete:${uid}:${mid}`
    );
  }

  notifyCourseDeleted(userId: bigint, courseId: string | bigint): void {
    const uid = userId.toString();
    const cid = courseId.toString();
    this.dispatch(
      `${env.AI_SERVICE_URL}/internal/ai/users/${uid}/courses/${cid}/chunks`,
      { method: 'DELETE' },
      `course-chunks-delete:${uid}:${cid}`
    );
    this.notifyAcademicChanged(userId, 'course_deleted');
  }
}

export const aiSyncService = new AiSyncService();
