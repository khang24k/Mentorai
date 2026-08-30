---
name: service-scaffolding
description: >-
  Use this skill when creating a new microservice or standardizing an existing service
  in the PLMS-AI (MentorAI) architecture. It guides layered architecture setup,
  Prisma/Mongoose database configuration, RabbitMQ integration, and standard error handling.
---

# Microservice Scaffolding Workflow (PLMS-AI)

Tài liệu hướng dẫn các bước chuẩn để khởi tạo hoặc mở rộng một Microservice trong hệ thống PLMS-AI.

## 1. Cấu Trúc Chuẩn Của Một Service

```text
services/<service-name>/
├── prisma/               # (Nếu dùng SQL Server) Schema & Migrations
├── src/
│   ├── config/           # Load & validate biến môi trường (dotenv, z.object)
│   ├── controllers/      # Tiếp nhận HTTP request, parse body, gọi service
│   ├── services/         # Business logic thuần, tương tác DB & Event Broker
│   ├── models/           # (Nếu dùng MongoDB) Mongoose schemas & interfaces
│   ├── events/           # RabbitMQ Publisher/Consumer handlers
│   ├── middlewares/      # Service-specific middlewares (auth, validation)
│   ├── routes/           # Express/Fastify router definitions
│   └── index.ts          # Điểm khởi chạy service (kết nối DB, RabbitMQ, Listen Port)
├── Dockerfile            # Multi-stage build cho Node.js TypeScript
├── tsconfig.json         # Kế thừa từ @mentorai/tsconfig/node.json
└── package.json          # Dependencies & npm scripts (dev, build, start, test)
```

---

## 2. Quy Trình Khởi Tạo Từng Bước

### Bước 1: Khởi tạo `package.json` & `tsconfig.json`
Đảm bảo package sử dụng namespace `@mentorai/<service-name>` và liên kết với `@mentorai/shared-types`, `@mentorai/common`.

### Bước 2: Thiết lập Cơ sở Dữ Liệu
- **Nếu là Service dùng SQL Server** (`auth-user-service`, `academic-task-service`):
  1. Tạo `prisma/schema.prisma` với provider `sqlserver`.
  2. Khai báo connection string: `DATABASE_URL=sqlserver://...;database=PLMS_...;trustServerCertificate=true`.
  3. Khởi tạo Prisma Client qua singleton pattern.
- **Nếu là Service dùng MongoDB** (`ai-assistant-service`, `notification-analytics-service`):
  1. Tạo kết nối qua `mongoose.connect(process.env.MONGODB_URI)`.
  2. Định nghĩa Schema và Model trong `src/models/`.

### Bước 3: Đăng ký RabbitMQ Event Handlers
- Khởi tạo kết nối RabbitMQ thông qua `@mentorai/common/rabbitmq`.
- Nếu service cần phát sự kiện: tạo hàm `publish<EventName>()` trong `src/events/`.
- Nếu service cần lắng nghe sự kiện: đăng ký queue và consumer handler khi service bootstrap.

### Bước 4: Thiết lập Tuyến Routes và Error Handling
- Đăng ký middleware `errorHandler` chuẩn từ `@mentorai/common` ở cuối cùng của pipeline Express:
  ```typescript
  app.use(errorHandler);
  ```
- Định nghĩa router theo tiền tố `/api/v1/...` phù hợp với Gateway mapping.

### Bước 5: Cập nhật API Gateway & Docker Compose
- Thêm route proxy tương ứng vào `services/api-gateway/src/routes/`.
- Khai báo service mới vào `docker/docker-compose.yml` kèm theo biến môi trường và dependency (`depends_on`).
