# Quy Tắc Event-Driven Messaging Với RabbitMQ

## 1. Cấu Trúc Message Broker
- **Exchange chính**: `plms.events` (Topic Exchange).
- **Dead Letter Exchange (DLX)**: `plms.events.dlx` để hứng các message xử lý thất bại sau số lần retry quy định.
- **Quy tắc Routing Key**:
  Format: `<service_name>.<entity_name>.<action>`
  - `academic.task.created`
  - `academic.task.updated`
  - `academic.task.completed`
  - `academic.pomodoro.completed`
  - `ai.schedule.generated`
  - `ai.schedule.applied`
  - `auth.user.registered`

---

## 2. Tiêu Chuẩn Message Envelope
Tất cả các message được publish lên RabbitMQ phải tuân thủ chuẩn `DomainEvent<T>`:

```typescript
export interface DomainEvent<T = any> {
  eventId: string;          // UUID v4 định danh duy nhất cho sự kiện
  eventType: string;        // Tên sự kiện: "TASK_CREATED", "POMODORO_COMPLETED", v.v.
  source: string;           // Tên microservice phát sinh sự kiện
  timestamp: string;        // Thời gian chuẩn ISO 8601 (UTC)
  version: string;          // Version schema sự kiện (ví dụ: "1.0")
  correlationId?: string;   // Trace ID cho distributed tracing
  payload: T;               // Dữ liệu chi tiết của sự kiện
}
```

---

## 3. Quy Trình Publisher & Subscriber

### A. Publisher (Bên phát sự kiện)
1. Sử dụng helper `RabbitMQClient.getInstance().publish(routingKey, payload, sourceService, eventType)` được định nghĩa độc lập trong `src/utils/rabbitmq.ts` của từng service.
2. Đảm bảo message được gửi với flag `persistent: true` để tránh mất dữ liệu khi broker restart.
3. Nếu thao tác phát sinh sự kiện nằm trong DB Transaction, chỉ publish event sau khi DB transaction đã commit thành công.

### B. Subscriber / Consumer (Bên nhận sự kiện)
1. Tên queue của từng service: `<service_name>.<purpose_queue>` (ví dụ: `notification_service.academic_events`).
2. Luôn kích hoạt cơ chế `ack` thủ công:
   - Khi xử lý thành công: `channel.ack(msg)`.
   - Khi lỗi không thể phục hồi (invalid format): `channel.nack(msg, false, false)` để đưa vào Dead Letter Queue.
   - Khi lỗi tạm thời (network, DB lock): thực hiện retry với exponential backoff hoặc re-queue có kiểm soát.
3. **Idempotency (Tính bất biến)**: Consumer phải kiểm tra `eventId` trước khi thực hiện hành động ghi để tránh xử lý trùng lặp khi message được giao nhiều lần (At-least-once delivery).

