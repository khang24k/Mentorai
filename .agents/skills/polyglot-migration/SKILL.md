---
name: polyglot-migration
description: >-
  Use this skill when modifying database schemas, creating migrations for SQL Server (Prisma),
  or updating Mongoose models/indexes for MongoDB in the PLMS-AI project.
---

# Polyglot Database Migration Workflow

Hướng dẫn quản lý và thực thi migration trên cả 2 hệ quản trị cơ sở dữ liệu: SQL Server (Prisma) và MongoDB (Mongoose).

## 1. Migration Cho SQL Server (Prisma ORM)

Áp dụng cho: `services/auth-user-service` và `services/academic-task-service`.

### Các bước thực hiện:
1. **Chỉnh sửa schema**: Mở `prisma/schema.prisma` trong thư mục của service cần sửa.
2. **Kiểm tra cú pháp schema**:
   ```bash
   pnpm --filter @mentorai/<service-name> prisma format
   ```
3. **Tạo Migration File**:
   ```bash
   pnpm --filter @mentorai/<service-name> prisma migrate dev --name <ten_migration_ngan_gon>
   ```
4. **Generate Prisma Client**:
   ```bash
   pnpm --filter @mentorai/<service-name> prisma generate
   ```
5. **Kiểm tra trạng thái DB**:
   ```bash
   pnpm --filter @mentorai/<service-name> prisma migrate status
   ```

> **Lưu ý**: Đối với SQL Server, kiểm tra kỹ kiểu dữ liệu nvarchar, datetime2, float/decimal và các ràng buộc foreign key để tránh lỗi lock table hoặc data truncation.

---

## 2. Quản Lý Schema & Index Cho MongoDB (Mongoose)

Áp dụng cho: `services/ai-assistant-service` và `services/notification-analytics-service`.

### Các bước thực hiện:
1. **Định nghĩa Schema / Index**: Cập nhật file model trong `src/models/*.ts`.
   Ví dụ định nghĩa Index tối ưu:
   ```typescript
   ChatMessageSchema.index({ sessionId: 1, createdAt: 1 });
   NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
   ```
2. **Khởi tạo Index khi Service Boot**:
   Đảm bảo hàm `mongoose.connect()` hoặc script khởi tạo gọi `Model.syncIndexes()` hoặc `autoIndex` bật trong môi trường development.
3. **Migration dữ liệu lớn (Data Migration Script)**:
   Nếu cần chuyển đổi cấu trúc document hàng loạt, tạo một script độc lập trong thư mục `scripts/migrate-<version>.ts` sử dụng Mongoose Cursor để xử lý từng batch, không load toàn bộ dữ liệu vào memory.
