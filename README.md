# PLMS-AI (MentorAI) - Personal Learning Management System with AI Assistant

Hệ thống quản lý học tập cá nhân tích hợp trợ lý AI dành cho sinh viên và quản trị viên, được thiết kế theo kiến trúc Microservices phân tán với chiến lược Polyglot Persistence (SQL Server & MongoDB) và RabbitMQ Message Broker.

---

## 🏛️ Kiến Trúc Hệ Thống & Cổng Dịch Vụ (Ports)

| Dịch Vụ | Port | Database / Broker | Chức Năng Chính |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `8000` | - | Reverse Proxy, Centralized JWT Auth, Rate Limiting, SSE Relay |
| **Auth & User Service** | `8001` | SQL Server (`PLMS_AuthDB`) | Identity, Profiles, Roles, AI Quota Management |
| **Academic & Task Service** | `8002` | SQL Server (`PLMS_AcademicDB`) | Semesters, Courses, Grades, Timetables, Tasks, Pomodoro |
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
│   ├── auth-user-service/                  # Quản lý xác thực & người dùng (Port 8001 - SQL Server)
│   │   ├── prisma/
│   │   └── src/ (config, controllers, events, middlewares, routes, services, types, utils)
│   ├── academic-task-service/              # Quản lý học tập & công việc (Port 8002 - SQL Server)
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

---

## 🚀 Hướng Dẫn Phát Triển Từng Service (Standalone Development)

Mỗi service hoạt động hoàn toàn độc lập, bạn chỉ cần di chuyển vào thư mục của service đó để cài đặt và khởi chạy:

```bash
# 1. Di chuyển vào service muốn phát triển (Ví dụ: auth-user-service)
cd services/auth-user-service

# 2. Khởi tạo & cài đặt dependencies
npm init -y
npm install

# 3. Chạy service ở chế độ development
npm run dev
```

---

## 📂 Tài Liệu Tham Khảo
- [Kiến trúc Microservices](file:///docs/architecture_microservices.md)
- [Kế hoạch triển khai](file:///docs/implementation_plan.md)
- [Quy tắc Agent & Guidelines](file:///AGENTS.md)
