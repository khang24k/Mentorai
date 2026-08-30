---
name: service-scaffolding
description: >-
  Use this skill when creating a new microservice or standardizing an existing service
  in the PLMS-AI (MentorAI) architecture. It guides layered architecture setup,
  Prisma/Mongoose database configuration, RabbitMQ integration, and standard error handling.
---

# Microservice Scaffolding Workflow (PLMS-AI)

Tài liệu hướng dẫn các bước chuẩn để khởi tạo hoặc phát triển một Standalone Microservice trong hệ thống PLMS-AI.

## 1. Cấu Trúc Chuẩn Của Một Service (Clean Layered Architecture)

```text
services/<service-name>/
├── prisma/               # (Nếu dùng SQL Server) Schema & Migrations
├── src/
│   ├── config/           # Load & validate biến môi trường (dotenv, z.object)
│   ├── controllers/      # Tiếp nhận HTTP request, parse body, gọi service
│   ├── services/         # Business logic thuần, tương tác DB & Event Broker
│   ├── models/           # (Nếu dùng MongoDB) Mongoose schemas & interfaces
│   ├── events/           # RabbitMQ Publisher/Consumer handlers
│   ├── middlewares/      # Service-specific middlewares (auth, error.middleware.ts)
│   ├── routes/           # Express router definitions
│   ├── types/            # TypeScript interfaces & DTOs
│   ├── utils/            # Helpers, logger, rabbitmq client
│   └── index.ts          # Điểm khởi chạy service (kết nối DB, RabbitMQ, Listen Port)
├── tsconfig.json         # Cấu hình TypeScript độc lập của service
├── .env.example          # Biến môi trường mẫu của service
└── package.json          # Dependencies & npm scripts (dev, build, start)
```

---

## 2. Quy Trình Khởi Tạo & Phát Triển Từng Service

### Bước 1: Khởi tạo Service Độc Lập
1. Di chuyển vào thư mục của service: `cd services/<service-name>`.
2. Khởi tạo `package.json` và cấu hình `tsconfig.json`.
3. Cài đặt các dependencies cơ bản: `express`, `dotenv`, `cors`, `zod`, `ts-node-dev`, `typescript`, `@types/node`, `@types/express`, `@types/cors`.

### Bước 2: Thiết lập Cơ sở Dữ Liệu
- **Nếu là Service dùng SQL Server** (`auth-user-service`, `academic-task-service`):
  1. Tạo `prisma/schema.prisma` với provider `sqlserver`.
  2. Cấu hình output generator độc lập: `output = "../src/generated/client"`.
  3. Sử dụng `String` với default value thay cho Prisma enums (vì SQL Server không hỗ trợ cú pháp enum native).
  4. Chạy `npx prisma generate` và tạo singleton client trong `src/services/`.
- **Nếu là Service dùng MongoDB** (`ai-assistant-service`, `notification-analytics-service`):
  1. Cài đặt `mongoose` và `@types/mongoose`.
  2. Tạo kết nối qua `mongoose.connect(config.mongoUri)`.
  3. Định nghĩa Schema và Model trong `src/models/`.

### Bước 3: Đăng ký RabbitMQ Client (Nếu cần)
- Tạo `src/utils/rabbitmq.ts` sử dụng `amqplib` (với type `ChannelModel` cho connection) kết nối tới topic exchange `plms.events`.
- Publisher: Đăng ký hàm phát sự kiện trong `src/events/`.
- Consumer: Đăng ký queue bind với routing key và xử lý `ack`/`nack`.

### Bước 4: Thiết lập Error Handling & Routing
- Tạo `src/middlewares/error.middleware.ts` chuẩn hóa phản hồi:
  ```typescript
  export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      success: false,
      error: {
        code: err.code || 'INTERNAL_SERVER_ERROR',
        message: err.message || 'An unexpected error occurred'
      }
    });
  };
  ```
- Định nghĩa router theo tiền tố `/api/v1/<resource>` và import vào `src/index.ts`.

### Bước 5: Chạy & Kiểm Thử Độc Lập
- Chạy trực tiếp service: `npm run dev`.

