# API Gateway (`api-gateway`)

## 1. Tổng quan

`api-gateway` là cổng giao tiếp trung tâm (Single Entry Point) của hệ thống Microservices. Toàn bộ request từ Client (`web-app`) đều đi qua Gateway trước khi được chuyển tiếp (reverse proxy) xuống các microservices bên dưới.

### Trách nhiệm chính

- **Xác thực tập trung (JWT HS256)**: Xác thực `Authorization: Bearer <access_token>` cho tất cả `/api/v1/*` routes ngoại trừ các public auth endpoints.
- **Định danh ngữ cảnh (`X-User-Id`)**: Luôn xóa header `X-User-Id` giả mạo từ client, giải mã `userId` từ JWT hợp lệ và gắn lại `X-User-Id` trước khi proxy xuống microservice đích.
- **Định tuyến & Reverse Proxy**: Chuyển tiếp theo prefix ranh giới chính xác tới 4 core services (`auth-user-service`, `academic-service`, `task-service`, `ai-assistant-service`).
- **Bảo mật & Kiểm soát lưu lượng**: `helmet`, `cors`, `rate-limit` (Auth & General), chặn truy cập ngoài vào `/internal/*` với `403 ERR_FORBIDDEN_INTERNAL`.
- **Hỗ trợ Streaming (SSE)**: Tắt buffering (`X-Accel-Buffering: no`, `Cache-Control: no-cache`) cho `/api/v1/ai`.

---

## 2. Bảng định tuyến (Routing Table)

| Base Path qua Gateway  | Service đích           | Mô tả phạm vi                                                                | Ghi chú                                 |
| :--------------------- | :----------------------- | :------------------------------------------------------------------------------ | :--------------------------------------- |
| `/api/v1/auth/*`     | `auth-user-service`    | Đăng ký, đăng nhập, làm mới token, đăng xuất, khôi phục mật khẩu | Public auth whitelist & `authLimiter`  |
| `/api/v1/users/*`    | `auth-user-service`    | Hồ sơ cá nhân, đổi mật khẩu                                                | Yêu cầu JWT (`X-User-Id`)            |
| `/api/v1/academic/*` | `academic-service`     | Niên giám, học kỳ, môn học, lịch học, tài liệu, điểm số            | Yêu cầu JWT (`X-User-Id`)            |
| `/api/v1/tasks/*`    | `task-service`         | Công việc hằng ngày, deadline, nhắc nhở, thống kê năng suất           | Yêu cầu JWT (`X-User-Id`)            |
| `/api/v1/calendar/*` | `task-service`         | Lịch biểu tổng hợp                                                          | Yêu cầu JWT (`X-User-Id`)            |
| `/api/v1/ai/*`       | `ai-assistant-service` | Hội thoại AI, task breakdown, schedule optimizer, advisor, summarize, quizzes | Hỗ trợ SSE (`X-Accel-Buffering: no`) |

> **Cô lập nội bộ**: Mọi request từ bên ngoài tới `/internal` hoặc `/internal/*` đều bị Gateway chặn ngay lập tức (`403 ERR_FORBIDDEN_INTERNAL`).

---

## 3. Public Auth Endpoints (Không yêu cầu JWT)

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/refresh-token`
- `POST /api/v1/auth/forgot-password`
- `POST /api/v1/auth/verify-reset-otp`
- `POST /api/v1/auth/reset-password`

Tất cả các endpoint khác dưới `/api/v1/*` (bao gồm `/api/v1/auth/logout` và `/api/v1/auth/profile`) đều yêu cầu `Authorization: Bearer <access_token>`.

---

## 4. Cấu trúc thư mục

```text
services/api-gateway/
├── src/
│   ├── config/
│   │   ├── env.ts                  # Nạp & kiểm tra biến môi trường (fail-fast JWT_ACCESS_SECRET)
│   │   └── proxy.config.ts         # Cấu hình 6 route prefix sang 4 core services
│   ├── middlewares/
│   │   ├── auth.middleware.ts      # Xác thực JWT HS256 & gắn X-User-Id
│   │   ├── error.middleware.ts     # Chặn /internal/* (403), 404 & Error Handler (500)
│   │   └── rate-limit.middleware.ts# General Limiter & Auth Limiter
│   ├── routes/
│   │   └── proxy.routes.ts         # http-proxy-middleware v3 + header X-User-Id & SSE
│   ├── types/
│   │   └── index.ts                # ApiResponse<T> & JwtPayload
│   ├── utils/
│   │   └── logger.ts               # Logger chuẩn ISO timestamp
│   └── index.ts                    # Entry point Express App (export app)
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 5. Biến môi trường (`.env`)

Sao chép `.env.example` sang `.env` trước khi chạy (đảm bảo `JWT_ACCESS_SECRET` trùng khớp với `auth-user-service` và `academic-service`):

```env
PORT=8000
NODE_ENV=development
CORS_ORIGIN=*

JWT_ACCESS_SECRET=your_super_secret_access_jwt_key_min_32_characters_here

AUTH_SERVICE_URL=http://localhost:8001
ACADEMIC_SERVICE_URL=http://localhost:8002
TASK_SERVICE_URL=http://localhost:8003
AI_SERVICE_URL=http://localhost:8004

RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=1000
AUTH_RATE_LIMIT_MAX=50
```

---

## 6. Khởi chạy Service

```bash
# Cài đặt dependencies
npm install

# Chạy development (hot-reload)
npm run dev

# Kiểm tra TypeScript
npm run typecheck

# Build sang JavaScript (dist/)
npm run build

# Chạy production
npm start
```

- **Health Check**: `GET http://localhost:8000/health`
