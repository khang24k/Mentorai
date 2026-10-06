# PLMS-AI (MentorAI) - Personal Learning Management System with AI Assistant

Hệ thống quản lý học tập cá nhân tích hợp trợ lý AI dành cho sinh viên và quản trị viên, được thiết kế theo kiến trúc Microservices phân tán với chiến lược Polyglot Persistence (PostgreSQL & MongoDB) và RabbitMQ Message Broker.

---

## 🏛️ Kiến Trúc Hệ Thống & Cổng Dịch Vụ (Ports)

| Dịch Vụ | Port | Database / Broker | Chức Năng Chính |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `8000` | - | Reverse Proxy, Centralized JWT Auth, Rate Limiting, SSE Relay |
| **Auth & User Service** | `8001` | PostgreSQL (`PLMS_AuthDB`) | Identity, Profiles, Roles, AI Quota Management |
| **Academic & Task Service** | `8002` | PostgreSQL (`PLMS_AcademicDB`) | Semesters, Courses, Grades, Timetables, Tasks, Pomodoro |
| **AI Assistant Service** | `8003` | MongoDB (`plms_ai_db`) | Socratic Tutor Chat, Smart Time-Blocking Planner, SSE Stream |
| **Notification & Analytics Service** | `8004` | MongoDB (`plms_notification_db`) | RabbitMQ Event Consumers, Deadline Scanner Cron, Stats |

---

## 🌳 Cấu Trúc Thư Mục Dự Án (Project Structure)

```text
Mentorai/
├── apps/
│   └── web/                                # Frontend React SPA (Vite + TailwindCSS)
│       ├── public/
│       └── src/
│           ├── assets/
│           ├── components/
│           ├── hooks/
│           ├── layouts/
│           ├── pages/
│           ├── services/
│           ├── store/
│           ├── types/
│           └── utils/
├── docs/                                   # Tài liệu kiến trúc & phân tích nghiệp vụ
│   ├── architecture_microservices.md       # Thiết kế kiến trúc tổng thể
│   ├── implementation_plan.md              # Kế hoạch phát triển từng giai đoạn
│   ├── usecase.vpd                         # Sơ đồ Use Case phân rã
│   └── Screenshot 2026-08-30 055342.png    # Ảnh phác thảo kiến trúc
├── services/                               # Các Microservices độc lập (Standalone Services)
│   ├── api-gateway/                        # Gateway tiếp nhận & định tuyến request (Port 8000)
│   │   └── src/ (config, middlewares, routes, types, utils)
│   ├── auth-user-service/                  # Quản lý xác thực & người dùng (Port 8001 - PostgreSQL)
│   │   ├── prisma/
│   │   └── src/ (config, controllers, events, middlewares, routes, services, types, utils)
│   ├── academic-task-service/              # Quản lý học tập & công việc (Port 8002 - PostgreSQL)
│   │   ├── prisma/
│   │   └── src/ (config, controllers, events, middlewares, routes, services, types, utils)
│   ├── ai-assistant-service/               # Trợ lý học tập AI & Smart Planner (Port 8003 - MongoDB)
│   │   └── src/ (config, controllers, events, middlewares, models, routes, services, types, utils)
│   └── notification-analytics-service/     # Quản lý thông báo & thống kê (Port 8004 - MongoDB)
│       └── src/ (config, controllers, events, jobs, middlewares, models, routes, services, subscribers, types, utils)
├── .agents/                                # Agent custom skills & workflow guidelines
├── .env.example                            # Biến môi trường mẫu cho toàn bộ hệ thống
├── .gitignore                              # Cấu hình bỏ qua git
├── AGENTS.md                               # Quy chuẩn kiến trúc & quy tắc phát triển
├── package.json                            # Scripts điều phối phát triển
└── README.md                               # Hướng dẫn tổng quan dự án
```

```

---

## ⚙️ Hướng Dẫn Cấu Hình Môi Trường Khi Pull / Clone Code (Team Setup)

Vì lý do an toàn bảo mật, các file chứa thông tin nhạy cảm (`.env`) không được đưa lên Git. Khi thành viên trong nhóm kéo code về máy mới, chỉ cần thực hiện các bước sau:

### 1. Khởi tạo các file `.env` từ file mẫu `.env.example`:
Copy file `.env.example` thành `.env` tương ứng:
- `services/api-gateway/.env.example` ➜ `services/api-gateway/.env`
- `services/auth-user-service/.env.example` ➜ `services/auth-user-service/.env`
- `services/academic-task-service/.env.example` ➜ `services/academic-task-service/.env`
- `services/ai-assistant-service/.env.example` ➜ `services/ai-assistant-service/.env`
- `apps/web/.env.example` ➜ `apps/web/.env`

### 2. Điền thông tin kết nối Cơ sở dữ liệu:
Nhóm sử dụng hệ sinh thái Database Cloud để cả nhóm dùng chung dữ liệu mà không cần cài đặt phức tạp:
- **PostgreSQL Cloud (Neon):** Xem hướng dẫn tại [`docs/CLOUD_DATABASE_SETUP.md`](docs/CLOUD_DATABASE_SETUP.md).
- **MongoDB Atlas Cloud:** Xem hướng dẫn tại [`docs/AI_SERVICE_SETUP.md`](docs/AI_SERVICE_SETUP.md).
*(Thông tin chuỗi kết nối và mật khẩu cụ thể được lưu trữ và chia sẻ an toàn trong kênh trao đổi nội bộ của nhóm).*

### 3. Nạp dữ liệu học tập mẫu (Khởi tạo ban đầu):
Sau khi điền file `.env`, bạn có thể nạp ngay bộ dữ liệu mẫu (7 môn học, 11 nhiệm vụ, lịch sử chat AI) bằng lệnh:
```bash
node scripts/seed_full_database.js
```

---

## ⚡ Khởi Động Nhanh Toàn Bộ Hệ Thống (1-Command Launcher)

Dự án đã tích hợp công cụ điều phối đa tiến trình. Bạn có thể khởi chạy **đồng thời tất cả các Services & Web App** chỉ với duy nhất một câu lệnh từ thư mục gốc `Mentorai`:

```bash
# 1. Cài đặt toàn bộ dependencies (chỉ cần chạy lần đầu)
npm run install:all

# 2. Khởi chạy tất cả Services (API Gateway + Auth Service + Web App)
npm run dev
```

> 💡 **Tính năng nổi bật khi chạy `npm run dev`:**
> - Toàn bộ log của các service được gom về một cửa sổ terminal duy nhất với **màu sắc & nhãn định danh riêng biệt**:
>   - `[GATEWAY]` (Xanh Cyan) - API Gateway (Port 8000)
>   - `[AUTH]` (Xanh Lá) - Auth & User Service (Port 8001)
>   - `[WEB]` (Tím) - Frontend Web React/Vite (Port 3000)
> - **Tự động reload** khi bạn sửa code ở bất kỳ service nào.
> - **Tắt an toàn:** Nhấn `Ctrl + C` một lần duy nhất để tắt sạch tất cả các tiến trình cùng lúc, không lo bị kẹt cổng ngầm (port conflict).

### 📋 Danh Sách Lệnh Quản Lý Dự Án Tại Thư Mục Gốc

| Lệnh (Script) | Chức năng |
| :--- | :--- |
| `npm run dev` | **Khởi chạy đồng thời toàn bộ hệ thống** (API Gateway, Auth Service, Web App) |
| `npm run dev:backend` | Chỉ khởi động các Backend Services (API Gateway + Auth Service) |
| `npm run dev:web` | Chỉ khởi động Frontend Web React |
| `npm run dev:gateway` | Khởi động riêng API Gateway |
| `npm run dev:auth` | Khởi động riêng Auth & User Service |
| `npm run build` | Build production cho tất cả các packages / services |
| `npm run install:all` | Cài đặt dependencies sạch sẽ cho Root và tất cả các service con |
| `npm run db:studio` | Mở giao diện trực quan Prisma Studio (`http://localhost:5555`) để xem & quản lý Database |
| `npm run db:migrate` | Chạy Prisma migration cập nhật cấu trúc database lên Cloud |
| `npm run db:generate` | Sinh lại Prisma Client tương thích với schema mới nhất |

---

## 🌐 Danh Sách Địa Chỉ Truy Cập (Endpoints)

Khi chạy `npm run dev`, bạn có thể truy cập các địa chỉ sau:

- 🖥️ **Frontend Web Application:** [http://localhost:3000](http://localhost:3000)
- 🚪 **API Gateway:** [http://localhost:8000](http://localhost:8000) *(Health check: `http://localhost:8000/health`)*
- 🔐 **Auth & User Service:** [http://localhost:8001](http://localhost:8001) *(Health check: `http://localhost:8001/health`)*
- 📊 **Prisma Studio (Khi chạy `npm run db:studio`):** [http://localhost:5555](http://localhost:5555)

---

## 🚀 Hướng Dẫn Phát Triển Độc Lập Từng Service (Standalone Development)

Nếu bạn chỉ muốn tập trung phát triển hoặc debug sâu vào một service duy nhất mà không cần chạy cả hệ thống:

```bash
# 1. Di chuyển vào thư mục service muốn phát triển (Ví dụ: auth-user-service)
cd services/auth-user-service

# 2. Khởi chạy ở chế độ dev riêng biệt
npm run dev
```

---

## 📂 Tài Liệu Tham Khảo
- [Kiến trúc Microservices](file:///docs/architecture_microservices.md)
- [Thiết lập Cloud Database PostgreSQL](file:///docs/CLOUD_DATABASE_SETUP.md)
- [Kế hoạch triển khai tổng thể](file:///docs/implementation_plan.md)
- [Quy chuẩn kiến trúc Agent (AGENTS.md)](file:///AGENTS.md)

