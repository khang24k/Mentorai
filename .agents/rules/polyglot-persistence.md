# Quy Tắc Polyglot Persistence (PostgreSQL & MongoDB)

## 1. Nguyên Tắc Phân Chia Cơ Sở Dữ Liệu
Hệ thống **PLMS-AI (MentorAI)** áp dụng mô hình **Database-per-Service** với chiến lược Polyglot Persistence:

### A. PostgreSQL (Relational Database)
- **Dịch vụ sử dụng**: `auth-user-service` (`PLMS_AuthDB`) và `academic-task-service` (`PLMS_AcademicDB`).
- **ORM / Client**: Prisma ORM with `@prisma/client`.
- **Nguyên tắc**:
  1. **Toàn vẹn dữ liệu (ACID)**: Mọi thao tác ghi liên quan đến nhiều bảng (ví dụ: tạo môn học cùng các cột điểm, tạo task cùng subtasks, tạo kỳ học cùng thời khóa biểu) **bắt buộc** phải sử dụng transaction:
     ```typescript
     await prisma.$transaction(async (tx) => {
       // logic transaction
     });
     ```
  2. **Ràng buộc khóa ngoại**: Sử dụng Foreign Keys (`ON DELETE CASCADE` hoặc `ON DELETE RESTRICT` được định nghĩa tường minh trong `schema.prisma`).
  3. **Đặt tên bảng & cột**: PascalCase cho Model Prisma và snake_case cho bảng/cột trong CSDL theo quy chuẩn PostgreSQL (`@@map("table_name")`).
  4. **Migrations**: Luôn tạo migration file thông qua `npx prisma migrate dev --name <migration_name>`, không chỉnh sửa trực tiếp cơ sở dữ liệu trên production.

### B. MongoDB (Document Database)
- **Dịch vụ sử dụng**: `ai-assistant-service` (`plms_ai_db`) và `notification-analytics-service` (`plms_notification_db`).
- **ODM**: Mongoose (`mongoose`).
- **Nguyên tắc**:
  1. **Schema & Indexing**: Định nghĩa Schema Mongoose chặt chẽ kèm theo Index tối ưu cho các trường thường xuyên query:
     - `userId`: Index để truy vấn lịch sử chat / thông báo theo sinh viên.
     - `createdAt`: Index sắp xếp thời gian hoặc TTL Index (Time To Live) cho log tạm thời.
     - `sessionId`: Index phân đoạn phiên chat AI.
  2. **Soft Delete / Truncation**: Đối với log hội thoại và thông báo, cân nhắc lưu trữ có tổ chức để tránh document kích thước vượt quá giới hạn 16MB của MongoDB.
  3. **Rich Text / Markdown**: Dữ liệu ghi chú môn học (`subject_notes`) lưu trữ dưới dạng text/markdown kèm theo metadata (tags, references).

---

## 2. Ranh Giới Dữ Liệu (Data Boundary Isolation)
- **Tuyệt đối cấm**:
  - Không truy vấn trực tiếp bảng của service khác qua connection string chung.
  - Không import Prisma Client của service này vào service khác.
- **Giải pháp**:
  - Khi `ai-assistant-service` cần thông tin môn học hoặc thời khóa biểu, gọi qua REST API nội bộ hoặc nhận dữ liệu tổng hợp từ Client gửi kèm trong payload.
  - Khi `notification-analytics-service` cần biết task mới tạo hoặc pomodoro hoàn thành, nhận qua sự kiện RabbitMQ.
