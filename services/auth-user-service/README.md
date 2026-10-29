# Auth & User Service (`auth-user-service`)

## 1. Tổng quan
`auth-user-service` chịu trách nhiệm quản lý định danh, xác thực người dùng (Authentication) và thông tin hồ sơ sinh viên (Student Profile) trong hệ thống **MentorAI (PLMS-AI)**.

- **Base Path qua Gateway**: `/api/v1/auth` và `/api/v1/users`
- **Cơ sở dữ liệu**: PostgreSQL (`PLMS_AuthDB`) với Prisma ORM.
- **Cơ chế xác thực**: JWT (`access_token` & `refresh_token`), mã hóa mật khẩu với `bcryptjs`.

---

## 2. Đặc tả RESTful API

### 2.1. Nhóm API Xác thực (`/api/v1/auth`)
Phục vụ các tác vụ: *Đăng nhập*, *Đăng ký & Khôi phục mật khẩu*, *Đăng xuất*.

| Phương thức | Endpoint qua Gateway | Xác thực | Mô tả chức năng |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/v1/auth/register` | Public | Đăng ký tài khoản sinh viên mới. |
| `POST` | `/api/v1/auth/login` | Public | Đăng nhập, trả về `access_token` và `refresh_token`. |
| `POST` | `/api/v1/auth/refresh` | Public | Làm mới `access_token` khi hết hạn bằng `refresh_token`. |
| `POST` | `/api/v1/auth/logout` | JWT | Đăng xuất, vô hiệu hóa `refresh_token` hiện tại. |
| `POST` | `/api/v1/auth/forgot-password` | Public | Yêu cầu gửi mã OTP / link khôi phục mật khẩu qua email. |
| `POST` | `/api/v1/auth/reset-password` | Public | Đặt lại mật khẩu mới bằng token khôi phục. |

### 2.2. Nhóm API Hồ sơ Sinh viên (`/api/v1/users`)
Phục vụ các tác vụ: *Quản lý hồ sơ sinh viên*, *Cập nhật hồ sơ*, *Đổi mật khẩu*.  
*(Nhận định danh người dùng từ header `X-User-Id` do `api-gateway` đính kèm hoặc từ JWT token).*

| Phương thức | Endpoint qua Gateway | Xác thực | Mô tả chức năng |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/v1/users/me` | JWT | Lấy thông tin hồ sơ chi tiết của sinh viên đang đăng nhập (họ tên, trường, ngành học, khóa, GPA mục tiêu). |
| `PUT` | `/api/v1/users/me` | JWT | Cập nhật thông tin cá nhân và mục tiêu học tập. |
| `PATCH` | `/api/v1/users/me/avatar` | JWT | Tải lên hoặc thay đổi ảnh đại diện. |
| `PUT` | `/api/v1/users/me/password` | JWT | Đổi mật khẩu (yêu cầu nhập mật khẩu cũ và mật khẩu mới). |

---

## 3. Giao tiếp Nội bộ (Internal APIs)
Service này đóng vai trò xác thực và quản lý hồ sơ gốc. Định danh người dùng (`X-User-Id`) được giải mã từ JWT ngay tại `api-gateway` và truyền trực tiếp xuống các microservices khác qua HTTP Header.

---

## 4. Cấu trúc thư mục hiện tại

```text
services/auth-user-service/
├── prisma/
│   ├── migrations/                 # Lịch sử migration cơ sở dữ liệu
│   ├── schema.prisma               # Định nghĩa Prisma Schema (PostgreSQL)
│   └── seed.ts                     # Dữ liệu mẫu khởi tạo
├── src/
│   ├── config/
│   │   ├── database.ts             # Khởi tạo Prisma Client
│   │   └── env.ts                  # Cấu hình biến môi trường
│   ├── controllers/
│   │   └── auth.controller.ts      # Xử lý HTTP request/response
│   ├── events/                     # Tích hợp sự kiện (nếu có)
│   ├── middlewares/
│   │   ├── auth.middleware.ts      # Kiểm tra JWT / X-User-Id
│   │   ├── error.middleware.ts     # Xử lý lỗi tập trung
│   │   └── validation.middleware.ts# Kiểm tra dữ liệu đầu vào với Joi
│   ├── routes/
│   │   └── auth.routes.ts          # Định nghĩa các tuyến API
│   ├── services/
│   │   └── auth.service.ts         # Nghiệp vụ xác thực & quản lý hồ sơ
│   ├── types/
│   │   └── index.ts                # Kiểu dữ liệu TypeScript dùng chung
│   ├── utils/
│   │   ├── jwt.ts                  # Tạo và xác thực JWT token
│   │   └── logger.ts               # Tiện ích ghi log
│   └── index.ts                    # Entry point khởi chạy Express server
├── .env.example
├── package.json
└── tsconfig.json
```

---

## 5. Biến môi trường (`.env`)

```env
AUTH_SERVICE_PORT=8001
JWT_SECRET=your_super_secret_jwt_key_here
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_EXPIRATION=7d
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/PLMS_AuthDB?schema=public"
```

---

## 6. Khởi chạy Service

```bash
# Cài đặt dependencies
npm install

# Sinh Prisma Client
npm run prisma:generate

# Chạy migration cơ sở dữ liệu
npm run prisma:migrate

# (Tùy chọn) Chạy dữ liệu mẫu
npm run prisma:seed

# Chạy ở môi trường development
npm run dev
```

- **Health Check**: `GET http://localhost:8001/health`

