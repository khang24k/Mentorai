# KẾ HOẠCH THIẾT LẬP SKILLS, RULES VÀ XÂY DỰNG CẤU TRÚC THƯ MỤC MICROSERVICES
## DỰ ÁN: PERSONAL LEARNING MANAGEMENT SYSTEM INTEGRATED WITH AI ASSISTANT (PLMS-AI / MENTORAI)

Dựa trên tài liệu kiến trúc [architecture_microservices.md](file:///c:/Users/phvmk/Documents/0.Project/Mentorai/docs/architecture_microservices.md) và sơ đồ Use Case hệ thống.

---

## 1. TỔNG QUAN HỆ THỐNG & KIẾN TRÚC

Hệ thống **PLMS-AI (MentorAI)** áp dụng kiến trúc Microservices phân tán với các thành phần chính:
- **Client Layer**: `apps/web` (React.js SPA).
- **API Gateway Layer**: `services/api-gateway` (Port 8000) - Điểm tiếp nhận request, JWT Auth tập trung, Rate Limiting, Reverse Proxy, SSE Relay.
- **Microservices Layer (Standalone Services)**:
  - `services/auth-user-service` (Port 8001) - Quản lý Identity, Profiles, AI Quota (SQL Server).
  - `services/academic-task-service` (Port 8002) - Quản lý Học kỳ, Môn học, Điểm số, TKB, Tasks & Pomodoro (SQL Server).
  - `services/ai-assistant-service` (Port 8003) - AI Socratic Tutor, Smart Time-Blocking Planner, LLM Pipeline (MongoDB).
  - `services/notification-analytics-service` (Port 8004) - Xử lý thông báo (Email/Push/In-app), Cron Jobs quét deadline, Thống kê học tập (MongoDB).
- **Event Bus / Message Broker**: RabbitMQ cho giao tiếp bất đồng bộ giữa các service (`TASK_CREATED`, `POMODORO_COMPLETED`, `SCHEDULE_APPLIED`, v.v.).
- **Polyglot Persistence Layer**:
  - **SQL Server (`PLMS_AuthDB`, `PLMS_AcademicDB`)**: Dữ liệu có cấu trúc cao, đảm bảo tính toàn vẹn ACID (Users, Grades, Semesters, Tasks, Timetables).
  - **MongoDB (`plms_ai_db`, `plms_notification_db`)**: Dữ liệu phi cấu trúc, log hội thoại AI chat, notes markdown, notifications & system event logs.

---

## 2. CẤU TRÚC CÂY THƯ MỤC

```text
Mentorai/
├── .agents/                                # Antigravity Customizations (Rules & Skills)
│   ├── rules/
│   │   ├── polyglot-persistence.md         # Quy tắc chuẩn SQL Server (ACID) & MongoDB (Document)
│   │   ├── event-bus-rabbitmq.md           # Quy tắc RabbitMQ messaging, Exchange & Queue naming
│   │   └── ai-service-guidelines.md        # Quy tắc AI Prompting, JSON Schema & SSE Streaming
│   └── skills/
│       ├── service-scaffolding/
│       │   └── SKILL.md                    # Workflow tạo & chuẩn hóa Microservice
│       ├── polyglot-migration/
│       │   └── SKILL.md                    # Workflow migrate SQL Server (Prisma) & MongoDB
│       └── ai-planner-pipeline/
│           └── SKILL.md                    # Workflow AI Socratic Tutor & Time-Blocking Planner
├── AGENTS.md                               # Root Agent Context & Development Guidelines
├── apps/
│   └── web/                                # Thư mục Frontend (Dành cho React SPA - để trống)
├── services/
│   ├── api-gateway/                        # Port 8000 (Express Gateway / Reverse Proxy)
│   │   ├── src/
│   │   │   ├── config/
│   │   │   ├── middlewares/                # Error handler, RateLimit, CORS, SSE Relay
│   │   │   ├── routes/                     # Proxy routes đến các microservices
│   │   │   ├── utils/                      # Logger
│   │   │   └── index.ts
│   │   ├── Dockerfile
│   │   ├── tsconfig.json
│   │   └── package.json
│   ├── auth-user-service/                  # Port 8001 (SQL Server - PLMS_AuthDB)
│   │   ├── prisma/                         # Schema: Users, Roles, UserProfiles, AIQuotas
│   │   ├── src/
│   │   │   ├── controllers/
│   │   │   ├── services/
│   │   │   ├── routes/
│   │   │   ├── middlewares/
│   │   │   ├── types/
│   │   │   ├── utils/
│   │   │   └── index.ts
│   │   ├── Dockerfile
│   │   ├── tsconfig.json
│   │   └── package.json
│   ├── academic-task-service/              # Port 8002 (SQL Server - PLMS_AcademicDB)
│   │   ├── prisma/                         # Schema: Semesters, Courses, Grades, Tasks, Timetables, StudySessions
│   │   ├── src/
│   │   │   ├── controllers/
│   │   │   ├── services/
│   │   │   ├── events/                     # RabbitMQ Publisher (TASK_CREATED, POMODORO_COMPLETED)
│   │   │   ├── routes/
│   │   │   ├── types/
│   │   │   ├── utils/
│   │   │   └── index.ts
│   │   ├── Dockerfile
│   │   ├── tsconfig.json
│   │   └── package.json
│   ├── ai-assistant-service/               # Port 8003 (MongoDB - plms_ai_db)
│   │   ├── src/
│   │   │   ├── models/                     # Mongoose: ai_chat_sessions, ai_chat_messages, subject_notes
│   │   │   ├── controllers/
│   │   │   ├── services/                   # LLM Engine, Socratic Tutor, Time-Blocking Planner
│   │   │   ├── prompts/                    # System Prompts, Structured Output Schemas
│   │   │   ├── events/                     # RabbitMQ Publisher (SCHEDULE_APPLIED)
│   │   │   ├── routes/
│   │   │   ├── types/
│   │   │   ├── utils/
│   │   │   └── index.ts
│   │   ├── Dockerfile
│   │   ├── tsconfig.json
│   │   └── package.json
│   └── notification-analytics-service/     # Port 8004 (MongoDB - plms_notification_db)
│       ├── src/
│       │   ├── models/                     # Mongoose: notifications, system_logs
│       │   ├── controllers/
│       │   ├── services/                   # Analytics Aggregator, Notification Dispatcher
│       │   ├── cron/                       # Deadline Scanner Cron Jobs
│       │   ├── subscribers/                # RabbitMQ Consumer (Listen inter-service events)
│       │   ├── routes/
│       │   ├── types/
│       │   ├── utils/
│       │   └── index.ts
│       ├── Dockerfile
│       ├── tsconfig.json
│       └── package.json
├── docker/
│   ├── docker-compose.yml                  # Toàn bộ SQL Server, MongoDB, RabbitMQ & Services
│   ├── sqlserver/
│   │   └── init.sql
│   └── mongo/
│       └── init-mongo.js
├── docs/                                   # Tài liệu dự án
│   ├── architecture_microservices.md
│   ├── implementation_plan.md
│   └── usecase.vpd
├── .env.example                            # Biến môi trường mẫu
├── .gitignore
├── pnpm-workspace.yaml                     # Cấu hình Monorepo
├── package.json                            # Root package.json với root scripts
└── README.md
```
