# PLMS-AI (MentorAI) - Project Architecture & Agent Guidelines

## 1. Project Overview
**Personal Learning Management System Integrated with AI Assistant (PLMS-AI / MentorAI)** is a modern microservices-based application tailored for students and administrators to manage academic journeys, schedules, tasks, study sessions (Pomodoro), and interact with an AI tutor and automated study planner.

### Architecture Stack:
- **Client (Frontend)**: React SPA (`apps/web`) - Vite + TailwindCSS + Zustand/Redux.
- **API Gateway**: Node.js / Express (`services/api-gateway` - Port **8000**).
- **Standalone Services (Backend Node.js & TypeScript - Chạy riêng biệt từng service)**:
  - `services/auth-user-service` (Port **8001**): Identity, User Profile, Quota. Relational DB: **PostgreSQL** (`PLMS_AuthDB`) with Prisma ORM.
  - `services/academic-task-service` (Port **8002**): Semesters, Courses, Grades, Timetable, Tasks, Pomodoro. Relational DB: **PostgreSQL** (`PLMS_AcademicDB`) with Prisma ORM.
  - `services/ai-assistant-service` (Port **8003**): Socratic Tutor, Smart Time-Blocking, Task Breakdown, LLM Streaming. Document DB: **MongoDB** (`plms_ai_db`) with Mongoose.
  - `services/notification-analytics-service` (Port **8004**): Event Consumers, Deadline Scanner Cron, Email/Push, Analytics. Document DB: **MongoDB** (`plms_notification_db`) with Mongoose.
- **Message Broker**: RabbitMQ (`amqp://localhost:5672`) for asynchronous event-driven communications.

---

## 2. Polyglot Persistence Strategy

| Database | Service | Entity / Collection Scope | Rationale |
| :--- | :--- | :--- | :--- |
| **PostgreSQL** (Prisma ORM) | `auth-user-service` | `Users`, `UserProfiles`, `AIQuotas`, `RefreshTokens` | Strong consistency, ACID transactions, relational integrity. |
| **PostgreSQL** (Prisma ORM) | `academic-task-service` | `Semesters`, `Courses`, `GradeComponents`, `Timetables`, `Tasks`, `Subtasks`, `StudySessions` | Complex entity relationships (1-N, N-N), accurate grade weighting and schedule integrity. |
| **MongoDB** (Mongoose) | `ai-assistant-service` | `ai_chat_sessions`, `ai_chat_messages`, `subject_notes` | Flexible nested document schemas, high write throughput for LLM chat history. |
| **MongoDB** (Mongoose) | `notification-analytics-service` | `notifications`, `system_logs`, `study_analytics_snapshots` | Semi-structured notification payloads, time-series logs, flexible aggregation. |

> **RULES FOR PERSISTENCE**:
> 1. Never mix database boundaries across services. Each service owns its database exclusively. Cross-service data requests MUST go through HTTP/REST or RabbitMQ asynchronous events.
> 2. PostgreSQL with Prisma: Configure `provider = "postgresql"` and `output = "../src/generated/client"` inside each service's Prisma generator. Use `@db.VarChar()` for constrained string lengths and proper index/foreign key definitions.

---

## 3. Communication & Event Bus Conventions (RabbitMQ)

- **Exchange**: `plms.events` (Topic Exchange).
- **Routing Key Pattern**: `<service>.<entity>.<action>` (e.g. `academic.task.created`, `academic.pomodoro.completed`, `ai.schedule.applied`).
- **Standard Event Envelope**:
  ```typescript
  export interface DomainEvent<T = any> {
    eventId: string;
    eventType: string;       // e.g., "TASK_CREATED"
    timestamp: string;       // ISO 8601
    source: string;          // e.g., "academic-task-service"
    version: string;         // e.g., "1.0"
    payload: T;
  }
  ```

---

## 4. API & Gateway Conventions

1. **Base URL Structure**:
   - `http://localhost:8000/api/v1/auth/*` -> `http://localhost:8001/api/v1/auth/*`
   - `http://localhost:8002/api/v1/academic/*` (hoặc qua Gateway `/api/v1/academic/*`)
   - `http://localhost:8002/api/v1/tasks/*` (hoặc qua Gateway `/api/v1/tasks/*`)
   - `http://localhost:8003/api/v1/ai/*` (hoặc qua Gateway `/api/v1/ai/*`)
   - `http://localhost:8004/api/v1/notifications/*` (hoặc qua Gateway `/api/v1/notifications/*`)
   - `http://localhost:8004/api/v1/analytics/*` (hoặc qua Gateway `/api/v1/analytics/*`)
2. **Standard API Response**:
   ```typescript
   export interface ApiResponse<T = any> {
     success: boolean;
     message?: string;
     data?: T;
     error?: {
       code: string;
       message: string;
       details?: any;
     };
   }
   ```
3. **AI Streaming**:
   - AI Chat and Planner generation endpoints use Server-Sent Events (SSE) `text/event-stream`.
   - The API Gateway must disable response buffering for SSE endpoints (`X-Accel-Buffering: no`).

---

## 5. Development & Standalone Coding Rules

- **Language**: TypeScript 5+ across all services and frontend.
- **Standalone Services**: Mỗi service chứa đầy đủ cấu hình `tsconfig.json`, `package.json`, error handling và models độc lập, không phụ thuộc thư viện monorepo trung gian.
- **Khởi chạy độc lập (Không dùng Docker)**: Mỗi service có thể `npm run dev` trực tiếp từ thư mục riêng (`services/<service-name>`).
- **Clean Architecture**: In each service, maintain clear separation:
  - `controllers/`: HTTP request validation & routing response.
  - `services/`: Core business logic & database transactions.
  - `models/` or `prisma/`: Data access layer.
  - `routes/`: Express router definitions.
  - `middlewares/`: Error handler, JWT authentication, validation.
  - `events/` / `subscribers/`: RabbitMQ event publishing and consumption.
  - `utils/`: Reusable helpers, logger, connection clients.

