# Auth & User Service (`auth-user-service`)

## 1. Tổng quan dịch vụ
`auth-user-service` là microservice quản lý định danh, xác thực (**Authentication**) và hồ sơ sinh viên (**User Profile**) trong hệ thống.

- **Cổng mặc định**: `8001`
- **Base Path**: `/api/v1/auth` và `/api/v1/users`
- **Cơ sở dữ liệu**: **Neon PostgreSQL** thông qua **Prisma ORM** (chỉ sử dụng trực tiếp 1 biến `DATABASE_URL` với schema riêng `?schema=auth_service`, không dùng Docker).
- **Xác thực**: Dual JWT (`accessToken` ký bằng `JWT_ACCESS_SECRET`, `refreshToken` kèm `jti` duy nhất ký bằng `JWT_REFRESH_SECRET` và xoay vòng an toàn trong DB transaction).
- **Bảo mật**: Băm mật khẩu bằng `bcryptjs` (12 vòng), Rate Limiting 2 lớp (IP và `IP + email`), OTP đặt lại mật khẩu 6 chữ số băm `HMAC-SHA256`.

---

## 2. Cơ chế Xác thực & Tương thích API Gateway (`X-User-Id`)
- Các endpoint cần xác thực đi qua [`authMiddleware`](./src/middlewares/auth.middleware.ts):
  1. Nếu request mang cả `X-User-Id` (từ `api-gateway`) và `Authorization: Bearer <token>`: xác minh chữ ký JWT HS256 và đối chiếu `decoded.userId === X-User-Id`.
  2. Nếu chỉ mang `X-User-Id` hợp lệ (chuỗi số nguyên dương): gán trực tiếp `req.user.userId` (đúng quy chuẩn Gateway proxy).
  3. Nếu chỉ mang `Authorization: Bearer <token>` (gọi trực tiếp khi phát triển/test): xác minh JWT HS256 và lấy `userId`.

---

## 3. Danh sách API Endpoints

### 3.1. Nhóm Xác thực (`/api/v1/auth`)
| Phương thức | Endpoint | Xác thực | Mô tả |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/v1/auth/register` | Public (Rate Limited) | Đăng ký tài khoản mới (chuẩn hóa email chữ thường, kiểm tra trùng email/username). |
| `POST` | `/api/v1/auth/login` | Public (Rate Limited) | Đăng nhập, cấp cặp `accessToken` & `refreshToken`. |
| `POST` | `/api/v1/auth/refresh-token` | Public | Xoay vòng và cấp lại cặp token mới từ `refreshToken` hợp lệ. |
| `POST` | `/api/v1/auth/forgot-password` | Public (Rate Limited) | Tạo và gửi mã OTP 6 chữ số qua Gmail SMTP hoặc Resend. |
| `POST` | `/api/v1/auth/verify-reset-otp` | Public (Rate Limited) | Xác minh OTP, cấp `resetToken` dùng 1 lần (hiệu lực 5 phút). |
| `POST` | `/api/v1/auth/reset-password` | Public (Rate Limited) | Đặt mật khẩu mới bằng `resetToken` và thu hồi toàn bộ refresh token. |
| `POST` | `/api/v1/auth/logout` | JWT / `X-User-Id` | Đăng xuất và xóa toàn bộ refresh token của người dùng. |
| `GET` | `/api/v1/auth/profile` | JWT / `X-User-Id` | Lấy thông tin tài khoản đang đăng nhập. |

### 3.2. Nhóm Hồ sơ Người dùng & Quản trị (`/api/v1/users`)
| Phương thức | Endpoint | Xác thực | Mô tả |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/v1/users/me` | JWT / `X-User-Id` | Xem hồ sơ cơ bản (họ tên, email, username, role `USER` \| `ADMIN`). |
| `PUT` | `/api/v1/users/me` | JWT / `X-User-Id` | Cập nhật `fullName`. |
| `PUT` | `/api/v1/users/me/password` | JWT / `X-User-Id` | Xác minh mật khẩu cũ, đổi mật khẩu mới và thu hồi refresh token. |
| `GET` | `/api/v1/users/admin/overview` | JWT / `X-User-Id` (`ADMIN`) | Lấy thống kê tổng quan tài khoản và phiên đăng nhập hoạt động. |
| `GET` | `/api/v1/users/admin/users` | JWT / `X-User-Id` (`ADMIN`) | Danh sách người dùng có tìm kiếm, lọc vai trò (`ALL`/`USER`/`ADMIN`) và phân trang. |
| `PATCH` | `/api/v1/users/admin/users/:id/role` | JWT / `X-User-Id` (`ADMIN`) | Đổi vai trò người dùng (`USER` \| `ADMIN`), chặn tự hạ quyền hoặc gỡ admin cuối cùng. |
| `DELETE` | `/api/v1/users/admin/users/:id` | JWT / `X-User-Id` (`ADMIN`) | Xóa mềm tài khoản người dùng (`deleted_at`), thu hồi toàn bộ phiên đăng nhập; chặn tự xóa hoặc xóa admin cuối cùng. |

### 3.3. Internal API

| Phương thức & Endpoint nội bộ | Service gọi | Mục đích |
|---|---|---|
| `POST /internal/task-reminders/email` | `task-service` | Tra email người dùng theo `userId` và gửi thư nhắc nhiệm vụ qua SMTP hoặc Resend. Chỉ chấp nhận request có `X-Internal-Service-Token`. |

Đặt `INTERNAL_SERVICE_TOKEN` giống nhau ở auth-user-service và task-service. Endpoint này chỉ dùng nội bộ, không public qua API Gateway. Cấu hình email dùng các biến `EMAIL_PROVIDER`, `SMTP_*`, `EMAIL_FROM` hoặc `RESEND_API_KEY`.

### 3.4. Kiểm tra trạng thái (`/health`)
- `GET /health` thực hiện `SELECT 1` trên Neon PostgreSQL để xác nhận kết nối Database sẵn sàng (`200 ok` / `503 degraded`).

---

## 4. Cấu trúc thư mục
```text
services/auth-user-service/
├── prisma/
│   ├── migrations/
│   │   ├── migration_lock.toml
│   │   └── 20261123000000_init_auth_schema/migration.sql
│   └── schema.prisma               # 2 model sạch: User & RefreshToken
├── src/
│   ├── config/
│   │   ├── database.ts             # Prisma Client singleton
│   │   └── env.ts                  # Nạp và kiểm tra biến môi trường
│   ├── controllers/
│   │   ├── auth.controller.ts      # Handlers nhóm /api/v1/auth
│   │   └── user.controller.ts      # Handlers nhóm /api/v1/users
│   ├── middlewares/
│   │   ├── auth.middleware.ts      # Xác thực X-User-Id & Bearer JWT
│   │   ├── error.middleware.ts     # AppError & chuẩn hóa JSON lỗi
│   │   └── validation.middleware.ts# Joi body validation
│   ├── routes/
│   │   ├── auth.routes.ts          # Định tuyến /auth + Rate Limiting
│   │   └── user.routes.ts          # Định tuyến /users
│   ├── services/
│   │   └── auth.service.ts         # Nghiệp vụ Auth, Token Rotation, Profile & OTP Reset
│   ├── types/
│   │   └── index.ts                # Interfaces & DTOs dùng chung
│   ├── utils/
│   │   ├── jwt.ts                  # Ký & xác thực Access/Refresh Token (có jti)
│   │   ├── logger.ts               # Logger console có timestamp
│   │   └── mailer.ts               # Gửi email OTP qua SMTP hoặc Resend API
│   └── index.ts                    # Entry point Express server
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 5. Cài đặt & Chạy với Neon PostgreSQL
1. Tạo `services/auth-user-service/.env` từ `.env.example` và điền connection string Neon vào `DATABASE_URL`:
   ```env
   DATABASE_URL="postgresql://<user>:<password>@<ep-xxxx.region.aws.neon.tech>/neondb?sslmode=require&schema=auth_service"
   ```
   *(Tạo schema trước trên Neon SQL Editor nếu dùng schema riêng: `CREATE SCHEMA IF NOT EXISTS auth_service;`)*

2. Cài đặt dependencies, đồng bộ database và chạy service:
   ```bash
   # Từ thư mục gốc dự án
   npm install --prefix services/auth-user-service

   # Áp dụng migration lên Neon PostgreSQL (hoặc dùng prisma:push cho môi trường dev nhanh)
   npm run prisma:deploy --prefix services/auth-user-service

   # Chạy chế độ dev (hot-reload)
   npm run dev --prefix services/auth-user-service
   ```

3. Build & chạy bản production:
   ```bash
   npm run build --prefix services/auth-user-service
   npm start --prefix services/auth-user-service
   ```

4. Cấp quyền `ADMIN` hoặc hạ về `USER` qua CLI:
   ```bash
   npm run user:set-role --prefix services/auth-user-service -- user@example.com ADMIN
   ```
