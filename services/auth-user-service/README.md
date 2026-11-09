# Auth & User Service (`auth-user-service`)

## 1. Tổng quan dịch vụ
`auth-user-service` là microservice nền tảng chịu trách nhiệm quản lý định danh, xác thực người dùng (**Authentication**) và hồ sơ người dùng / sinh viên (**User Profile**) trong hệ sinh thái **MentorAI (PLMS-AI)**.

- **Cổng dịch vụ mặc định**: `8001`
- **Base Path**: `/api/v1/auth` và `/api/v1/users`
- **Cơ sở dữ liệu**: PostgreSQL (`PLMS_AuthDB`) thông qua **Prisma ORM**.
- **Cơ chế xác thực**: Dual JWT (`access_token` và `refresh_token` sử dụng 2 Secret Keys độc lập).
- **Mã hóa mật khẩu**: Thuật toán `bcryptjs` với độ muối (salt) 12 vòng.
- **Bảo vệ phòng thủ**: Middleware Rate Limiting chống Brute-force mật khẩu và tấn công DoS CPU.

---

## 2. Cơ sở Dữ liệu: Prisma ORM & Prisma Client

### 2.1. Prisma là gì trong Service này?
Prisma là công cụ **ORM (Object-Relational Mapping)** cho TypeScript. Nó đóng vai trò là "cầu nối phiên dịch" giữa code TypeScript của backend và hệ quản trị cơ sở dữ liệu PostgreSQL. Thay vì phải viết các câu lệnh SQL thô phức tạp và tiềm ẩn nguy cơ SQL Injection, lập trình viên thao tác hoàn toàn qua các phương thức Type-safe như `prisma.user.create()`, `prisma.refreshToken.findFirst()`.

### 2.2. Prisma Client là gì và cơ chế hoạt động?
Prisma Client không phải là một thư viện tĩnh cài đặt thông thường. Nó là **mã nguồn TypeScript được tự động sinh ra (Auto-generated)** dựa trên cấu hình các bảng trong [`prisma/schema.prisma`](file:///D:/AI/ai_agents/project/Mentorai/Mentorai/services/auth-user-service/prisma/schema.prisma):
- Theo cấu hình, file sinh ra được lưu tại thư mục nội bộ: `src/generated/client`.
- Mã nguồn này chứa toàn bộ các types, interfaces và query engine tương ứng với schema thực tế của Database.

> [!IMPORTANT]
> **Yêu cầu bắt buộc khi cài đặt & Deploy**:
> Thư mục `src/generated/client` là mã tự sinh nên thường không commit lên Git. Do đó, **bắt buộc phải chạy lệnh `npm run prisma:generate`** ngay sau khi cài dependencies (`npm install`). Nếu thiếu bước này, khi khởi động Node.js sẽ báo lỗi `Error: Cannot find module '../generated/client'` và ứng dụng sẽ bị **CRASH** ngay lập tức.

---

## 3. Cơ chế Bảo mật & Giao tiếp API Gateway

### 3.1. Cơ chế Dual JWT (Tách biệt 2 Secret Keys)
Để triệt tiêu lỗ hổng tráo đổi token:
- **Access Token**: Có thời hạn ngắn (**15 phút**), được ký bằng `JWT_ACCESS_SECRET`. Token này được client gửi trong header `Authorization: Bearer <token>` ở mỗi request.
- **Refresh Token**: Có thời hạn dài (**7 ngày**), được ký bằng một bí mật hoàn toàn độc lập `JWT_REFRESH_SECRET` và được lưu vết trong bảng `refresh_tokens`. Chỉ dùng duy nhất tại endpoint cấp lại token (`/refresh-token`). Khi làm mới, token cũ bị thu hồi và token mới được cấp qua cơ chế Token Rotation.

### 3.2. Tương thích API Gateway (`X-User-Id`)
Trong kiến trúc Microservices:
1. Gateway chuyển tiếp Bearer token đến service và có thể kèm `X-User-Id`.
2. `auth-user-service` luôn xác minh chữ ký access token, sau đó kiểm tra `X-User-Id` (nếu có) phải trùng user ID trong token. Gọi trực tiếp để test cũng dùng `Authorization: Bearer <token>`.

### 3.3. Phòng thủ Rate Limiting
Endpoint đăng nhập và đăng ký được bảo vệ bởi middleware `express-rate-limit`:
- Mỗi địa chỉ IP chỉ được phép gửi tối đa **10 lượt thử trong vòng 15 phút**.
- Ngăn chặn triệt để tấn công dò mật khẩu tự động (**Brute-force**) và tấn công vắt kiệt CPU (**Bcrypt Denial of Service**).

---

## 4. Đặc tả RESTful API

### 4.1. Nhóm API Xác thực (`/api/v1/auth`)

| Phương thức | Endpoint | Xác thực | Trạng thái | Mô tả chức năng |
| :--- | :--- | :---: | :---: | :--- |
| `POST` | `/api/v1/auth/register` | Public (Rate Limited) | ✅ Sẵn sàng | Đăng ký tài khoản người dùng mới (kiểm tra trùng lặp email/username). |
| `POST` | `/api/v1/auth/login` | Public (Rate Limited) | ✅ Sẵn sàng | Đăng nhập bằng email/password, trả về cặp `accessToken` & `refreshToken`. |
| `POST` | `/api/v1/auth/refresh-token` | Public | ✅ Sẵn sàng | Xoay vòng và cấp mới Access Token bằng Refresh Token hợp lệ. |
| `POST` | `/api/v1/auth/logout` | JWT / `X-User-Id` | ✅ Sẵn sàng | Đăng xuất, vô hiệu hóa và xóa toàn bộ Refresh Token của user khỏi DB. |
| `GET` | `/api/v1/auth/profile` | JWT / `X-User-Id` | ✅ Sẵn sàng | Lấy thông tin cơ bản của tài khoản đang đăng nhập. |
| `POST` | `/api/v1/auth/forgot-password`| Public | ✅ Sẵn sàng | Gửi OTP 6 chữ số qua Resend; phản hồi chung cho email có/không có tài khoản. |
| `POST` | `/api/v1/auth/verify-reset-otp` | Public (Rate Limited) | ✅ Sẵn sàng | Xác minh OTP; chỉ khi hợp lệ mới cấp quyền đổi mật khẩu dùng một lần, hết hạn sau 5 phút. |
| `POST` | `/api/v1/auth/reset-password` | Public (Rate Limited) | ✅ Sẵn sàng | Dùng quyền đổi mật khẩu đã cấp để đặt mật khẩu mới và thu hồi refresh token. |

### 4.2. Nhóm API Hồ sơ Người dùng (`/api/v1/users`)

| Phương thức | Endpoint | Xác thực | Trạng thái | Mô tả chức năng |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/users/me` | JWT | ✅ Sẵn sàng | Xem hồ sơ chi tiết (họ tên, trường, ngành học, GPA mục tiêu). |
| `PUT` | `/api/v1/users/me` | JWT | ✅ Sẵn sàng | Cập nhật họ tên, trường, ngành học và GPA mục tiêu (0–4). |
| `PATCH` | `/api/v1/users/me/avatar` | JWT | ✅ Sẵn sàng | Cập nhật URL ảnh đại diện HTTP/HTTPS. |
| `PUT` | `/api/v1/users/me/password` | JWT | ✅ Sẵn sàng | Xác minh mật khẩu cũ, đổi mật khẩu, thu hồi refresh token. |

---

## 5. Cấu trúc thư mục mã nguồn

```text
services/auth-user-service/
├── prisma/
│   ├── migrations/                 # Lịch sử migration cơ sở dữ liệu
│   ├── schema.prisma               # Định nghĩa Prisma Schema (PostgreSQL)
│   └── seed.ts                     # Script khởi tạo dữ liệu mẫu
├── src/
│   ├── config/
│   │   ├── database.ts             # Khởi tạo instance Prisma Client
│   │   └── env.ts                  # Đọc và validate biến môi trường
│   ├── controllers/
│   │   └── auth.controller.ts      # Tiếp nhận và phản hồi HTTP requests
│   ├── middlewares/
│   │   ├── auth.middleware.ts      # Kiểm tra X-User-Id (Gateway) & Bearer JWT
│   │   ├── error.middleware.ts     # Xử lý ngoại lệ tập trung (AppError, 500)
│   │   └── validation.middleware.ts# Kiểm tra hợp lệ dữ liệu đầu vào với Joi
│   ├── routes/
│   │   └── auth.routes.ts          # Định nghĩa các tuyến API và gắn Rate Limiter
│   ├── services/
│   │   └── auth.service.ts         # Nghiệp vụ: hash pass, tạo user, xoay token
│   ├── types/
│   │   └── index.ts                # TypeScript Interfaces & DTOs
│   ├── utils/
│   │   ├── jwt.ts                  # Tiện ích sinh/verify JWT với 2 secret độc lập
│   │   └── logger.ts               # Bộ ghi log có màu sắc và timestamp
│   └── index.ts                    # Entry point Express server
├── .env.example                    # File mẫu các biến môi trường chuẩn
├── package.json                    # Cấu hình dependencies và build scripts
├── SERVICE_AUDIT_REPORT.md         # Báo cáo kiểm toán chất lượng & Quality Gates
├── tsconfig.json                   # Cấu hình TypeScript compiler
└── README.md                       # Tài liệu hướng dẫn sử dụng service
```

---

## 6. Biến môi trường (`.env`)

Tạo file `.env` tại thư mục gốc của service dựa theo file [`.env.example`](file:///D:/AI/ai_agents/project/Mentorai/Mentorai/services/auth-user-service/.env.example):

```env
AUTH_SERVICE_PORT=8001

# JWT Secrets (Bắt buộc dùng 2 chuỗi bí mật khác nhau, độ dài tối thiểu 32 ký tự)
JWT_ACCESS_SECRET=mentorai_access_token_secret_super_secure_key_2026
JWT_REFRESH_SECRET=mentorai_refresh_token_secret_super_secure_key_2026
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_EXPIRATION=7d

# Kết nối cơ sở dữ liệu PostgreSQL
DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/PLMS_AuthDB?schema=public"

# Cấu hình Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=10
```

---

## 7. Hướng dẫn Khởi chạy và Deploy

### 7.1. Môi trường Development (Phát triển cục bộ)

```bash
# 1. Cài đặt các gói thư viện
npm install

# 2. Sinh Prisma Client (BẮT BUỘC để tránh lỗi thiếu module client)
npm run prisma:generate

# 3. Đồng bộ migration cơ sở dữ liệu
npm run prisma:migrate

# 4. (Tùy chọn) Chèn dữ liệu mẫu
npm run prisma:seed

# 5. Khởi chạy chế độ Hot-reload
npm run dev
```

### 7.2. Môi trường Production (Deploy Docker / Cloud)

```bash
# 1. Cài đặt dependencies (chỉ production)
npm ci --only=production

# 2. Sinh Prisma Client
npx prisma generate

# 3. Áp dụng migration vào Database sản xuất (KHÔNG dùng prisma migrate dev)
npx prisma migrate deploy

# 4. Biên dịch TypeScript sang JavaScript
npm run build

# 5. Khởi chạy server production
npm start
```

### 7.3. Kiểm tra sức khỏe hệ thống (Health Check)
- **Endpoint**: `GET http://localhost:8001/health`
- **Response**:
  ```json
  {
    "status": "ok",
    "service": "auth-user-service",
    "timestamp": "2026-11-05T15:00:00.000Z"
  }
  ```

## 8. Chạy thử giao diện Auth

1. Tạo `services/auth-user-service/.env` từ `.env.example`; cần PostgreSQL tại `localhost:5432` hoặc cập nhật `DATABASE_URL`.
2. Từ thư mục `project/Mentorai/Mentorai`, khởi tạo DB và dữ liệu demo:
   ```bash
   docker compose up -d postgres
   npm run prisma:deploy --prefix services/auth-user-service
   npm run prisma:seed --prefix services/auth-user-service
   ```
3. Chạy ba tiến trình trong ba terminal:
   ```bash
   npm run dev --prefix services/auth-user-service
   npm run dev --prefix services/api-gateway
   npm run dev --prefix web-app
   ```
4. Mở `http://localhost:3000/login`. Tài khoản seed: `student@mentorai.edu.vn` / `Password123!`.
5. Từ biểu tượng hồ sơ có thể sửa thông tin, avatar URL và mật khẩu. Chọn **Quên mật khẩu**, nhập email đăng ký, xác minh OTP ở màn riêng, rồi mới đặt mật khẩu mới.

Để demo không cần mua domain, cấu hình Gmail SMTP bằng `EMAIL_PROVIDER=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, địa chỉ Gmail trong `SMTP_USER`/`EMAIL_FROM` và Google App Password trong `SMTP_PASSWORD`. Không dùng mật khẩu Gmail thường. Có thể chọn Resend bằng `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` và `EMAIL_FROM` thuộc domain gửi đã xác minh. Nếu thiếu cấu hình hoặc nhà cung cấp từ chối gửi, giao diện báo lỗi thay vì hiện mã thử nghiệm hoặc báo gửi thành công giả. OTP 6 chữ số được lưu dạng HMAC hash, hết hạn sau 10 phút, chỉ dùng một lần; sau reset, hệ thống thu hồi refresh token và gửi email thông báo.
