# API Gateway (`api-gateway`)

## 1. Tổng quan
`api-gateway` là cổng giao tiếp trung tâm (Single Entry Point) của hệ thống Microservices **MentorAI (PLMS-AI)**. Toàn bộ các request từ Client (Frontend) đều đi qua Gateway trước khi được chuyển tiếp (proxy) xuống các microservices bên dưới.

### Trách nhiệm chính:
- **Xác thực tập trung (JWT Authentication)**: Kiểm tra tính hợp lệ của JWT Token trên các request (ngoại trừ các public endpoints như Đăng nhập, Đăng ký, Khôi phục mật khẩu).
- **Định danh ngữ cảnh người dùng (Header Forwarding)**: Giải mã token và đính kèm thông tin định danh sinh viên (`X-User-Id`) vào HTTP Header trước khi chuyển tiếp xuống các service đích.
- **Định tuyến & Reverse Proxy**: Chuyển tiếp request tới đúng microservice phụ trách theo Base Path.
- **Bảo mật & Kiểm soát lưu lượng**: Cấu hình CORS, Security Headers (`helmet`), Rate Limiting chống spam/brute-force.
- **Hỗ trợ Streaming (SSE)**: Tắt bộ đệm phản hồi (`X-Accel-Buffering: no`) cho các luồng Server-Sent Events từ `ai-assistant-service`.
- **Cô lập Internal APIs**: Chặn mọi truy cập từ bên ngoài vào các đường dẫn nội bộ (`/internal/*`) giữa các microservices.

---

## 2. Bảng định tuyến (Routing Table)

| Base Path qua Gateway | Service đích | Mô tả phạm vi | Ghi chú đặc biệt |
| :--- | :--- | :--- | :--- |
| `/api/v1/auth/*` | `auth-user-service` | Đăng ký, đăng nhập, làm mới token, đăng xuất, khôi phục mật khẩu | Bao gồm các public endpoints & rate limiter riêng |
| `/api/v1/users/*` | `auth-user-service` | Quản lý hồ sơ cá nhân, ảnh đại diện, mục tiêu học tập, đổi mật khẩu | Yêu cầu xác thực JWT (`X-User-Id`) |
| `/api/v1/academic/*` | `academic-service` | Niên giám, tiến độ tín chỉ, học kỳ, môn học, tài liệu, điểm số & GPA | Yêu cầu xác thực JWT (`X-User-Id`) |
| `/api/v1/tasks/*` | `task-service` | Quản lý công việc hằng ngày, deadline, nhắc nhở, thống kê năng suất | Yêu cầu xác thực JWT (`X-User-Id`) |
| `/api/v1/pomodoro/*` | `task-service` | Bấm giờ học tập trung (Pomodoro Timer) & lịch sử phiên học | Yêu cầu xác thực JWT (`X-User-Id`) |
| `/api/v1/calendar/*` | `task-service` | Lịch biểu tổng hợp (Thời khóa biểu, Deadline, lịch tự học) | Yêu cầu xác thực JWT (`X-User-Id`) |
| `/api/v1/ai/*` | `ai-assistant-service` | Hội thoại AI, chia nhỏ task, tối ưu lịch học, cố vấn học tập, tóm tắt & quiz | Hỗ trợ SSE (`X-Accel-Buffering: no`) |

> **Lưu ý bảo mật**: Nhóm đường dẫn `/internal/*` chỉ được phép gọi nội bộ trong mạng Docker/Kubernetes giữa các microservices, **tuyệt đối không** public qua `api-gateway`.

---

## 3. Cơ chế Xác thực & Chuyển tiếp Header

1. **Public Endpoints (Không yêu cầu JWT)**:
   - `POST /api/v1/auth/register`
   - `POST /api/v1/auth/login`
   - `POST /api/v1/auth/refresh`
   - `POST /api/v1/auth/forgot-password`
   - `POST /api/v1/auth/reset-password`
2. **Protected Endpoints (Yêu cầu `Authorization: Bearer <access_token>`)**:
   - Gateway xác thực chữ ký và thời hạn của `access_token`.
   - Trích xuất `userId` từ payload và gắn vào request header:
     ```http
     X-User-Id: <user_id>
     ```
   - Chuyển tiếp request xuống microservice tương ứng.

---

## 4. Cấu trúc thư mục hiện tại

```text
services/api-gateway/
├── src/
│   ├── config/
│   │   ├── env.ts                  # Quản lý biến môi trường
│   │   └── proxy.config.ts         # Cấu hình danh sách route proxy sang các service
│   ├── middlewares/
│   │   ├── error.middleware.ts     # Xử lý lỗi tập trung
│   │   └── rate-limit.middleware.ts# Giới hạn tần suất request (General & Auth Limiter)
│   ├── routes/
│   │   └── proxy.routes.ts         # Khởi tạo http-proxy-middleware & xử lý SSE header
│   ├── types/
│   │   └── index.ts                # Định nghĩa chuẩn ApiResponse
│   ├── utils/
│   │   └── logger.ts               # Tiện ích ghi log
│   └── index.ts                    # Entry point khởi chạy Express Gateway
├── .env.example
├── package.json
└── tsconfig.json
```

---

## 5. Biến môi trường (`.env`)

```env
PORT=8000
NODE_ENV=development
CORS_ORIGIN=*
JWT_SECRET=your_super_secret_jwt_key_here

AUTH_SERVICE_URL=http://localhost:8001
ACADEMIC_SERVICE_URL=http://localhost:8002
TASK_SERVICE_URL=http://localhost:8003
AI_SERVICE_URL=http://localhost:8004
```

---

## 6. Khởi chạy Service

```bash
# Cài đặt dependencies
npm install

# Chạy ở môi trường development (hot-reload)
npm run dev

# Build sang JavaScript
npm run build

# Chạy bản production
npm start
```

- **Health Check**: `GET http://localhost:8000/health`

