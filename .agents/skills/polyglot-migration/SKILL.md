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
1. **Di chuyển vào service**:
   ```bash
   cd services/<service-name>
   ```
2. **Chỉnh sửa schema**: Mở `prisma/schema.prisma` trong service.
   - Luôn đặt `output = "../src/generated/client"` trong block `generator client`.
   - Không sử dụng native `enum`, sử dụng `String` kèm default value.
   - Chú ý `onDelete: NoAction, onUpdate: NoAction` cho các quan hệ nhiều nhánh để tránh lỗi multiple cascade path của SQL Server.
3. **Format & Validate Schema**:
   ```bash
   npx prisma format
   ```
4. **Tạo Migration File & Áp Dụng**:
   ```bash
   npx prisma migrate dev --name <ten_migration_ngan_gon>
   ```
5. **Generate Prisma Client độc lập**:
   ```bash
   npx prisma generate
   ```
6. **Kiểm tra trạng thái DB**:
   ```bash
   npx prisma migrate status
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
