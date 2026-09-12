# TÀI LIỆU THIẾT KẾ KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE DESIGN)
## ĐỀ TÀI: PERSONAL LEARNING MANAGEMENT SYSTEM INTEGRATED WITH AI ASSISTANT (PLMS-AI)

---

## 1. TỔNG QUAN KIẾN TRÚC MICROSERVICES TỔNG THỂ

```mermaid
graph TB
    subgraph Client_Layer ["Client Layer (Frontend)"]
        ReactApp["React.js Single Page App\n(Vite + TailwindCSS + Zustand/Redux)"]
    end

    subgraph Gateway_Layer ["API Gateway & Security Layer"]
        APIGateway["API Gateway (Node.js / Express Gateway)\n- Reverse Proxy & Routing\n- JWT Validation & Rate Limiting\n- Request Aggregation & SSE Relay"]
    end

    subgraph Message_Broker ["Event Bus / Message Broker"]
        RabbitMQ["RabbitMQ / Redis PubSub\n(Asynchronous Event-Driven Communication)"]
    end

    subgraph Services_Layer ["Microservices Layer (Backend Node.js)"]
        AuthService["1. Auth & User Service\n(Identity, Profile, Quota)"]
        AcademicService["2. Academic & Task Service\n(Courses, Timetable, Tasks, Pomodoro)"]
        AIService["3. AI Assistant & Planner Service\n(Smart Time-Blocking, Q&A, LLM Pipeline)"]
        NotiService["4. Notification & Analytics Service\n(Cron Reminders, Email/Push, Stats)"]
    end

    subgraph Database_Layer ["Polyglot Persistence Layer"]
        PostgreSQL[("PostgreSQL (Relational DB)\n- Users, Roles, UserProfiles\n- Semesters, Courses, Grades\n- Tasks, Timetables, Sessions")]
        MongoDB[("MongoDB (Document DB)\n- AI Chat Sessions & Messages\n- Subject Notes (Rich Text/MD)\n- Notification Logs & Event Store")]
    end

    %% Client to Gateway
    ReactApp -->|HTTP/REST / WebSocket / SSE| APIGateway

    %% Gateway to Services
    APIGateway -->|Internal REST / gRPC| AuthService
    APIGateway -->|Internal REST / gRPC| AcademicService
    APIGateway -->|Internal REST / SSE Stream| AIService
    APIGateway -->|Internal REST / WebSocket| NotiService

    %% Services to Databases
    AuthService -->|Prisma ORM| PostgreSQL
    AcademicService -->|Prisma ORM| PostgreSQL
    AIService -->|Mongoose| MongoDB
    NotiService -->|Mongoose| MongoDB

    %% Inter-service Async Communication
    AcademicService -->|Publish: TASK_CREATED, POMO_DONE| RabbitMQ
    AIService -->|Publish: SCHEDULE_APPLIED| RabbitMQ
    RabbitMQ -->|Subscribe: Consume Events| NotiService
    RabbitMQ -->|Subscribe: Sync Task Updates| AcademicService

    %% AI to External LLM
    AIService -->|HTTPS API Stream| LLMProvider["OpenAI / Gemini API"]
```

---

## 2. CHIẾN LƯỢC POLYGLOT PERSISTENCE (POSTGRESQL & MONGODB)

| Cơ sở dữ liệu | Dịch vụ sở hữu | Bản chất dữ liệu | Các bảng / Collections cụ thể | Lý do lựa chọn |
| :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL** *(Relational Database)* | • `Auth Service`<br>• `Academic & Task Service` | • Dữ liệu có cấu trúc cao (Structured).<br>• Quan hệ thực thể phức tạp (1-N, N-N).<br>• Cần đảm bảo tính toàn vẹn **ACID**, tính toán điểm số và ràng buộc thời gian chính xác. | • `Users`, `Roles`, `UserProfiles`<br>• `Semesters`, `Courses`, `GradeComponents`<br>• `Timetables`, `Tasks`, `Subtasks`<br>• `StudySessions` (Pomodoro Logs) | Khóa ngoại (Foreign Keys) đảm bảo dữ liệu không bị mâu thuẫn. Hỗ trợ transaction tin cậy cao cho việc tính toán tiến độ và điểm số. Khả năng mở rộng tốt, hệ sinh thái open-source phong phú và hỗ trợ cloud đa dạng (Neon, Supabase, Railway). |
| **MongoDB** *(Document Database)* | • `AI Assistant Service`<br>• `Notification Service` | • Dữ liệu phi cấu trúc/bán cấu trúc (Semi-structured).<br>• Dạng Document lồng nhau (Nested JSON).<br>• Tần suất ghi nhật ký chat và log thông báo lớn. | • `ai_chat_sessions`<br>• `ai_chat_messages` (lưu ngữ cảnh hội thoại, metadata token)<br>• `subject_notes` (nội dung Rich-text / Markdown dài)<br>• `notifications` & `system_logs` | Lưu trữ cấu trúc hội thoại chat đa dạng, không cố định trường. Tốc độ đọc/ghi cao (high throughput), dễ dàng lưu schema linh hoạt cho các loại thông báo khác nhau. |

---

## 3. PHÂN RÃ CHI TIẾT 4 MICROSERVICES VÀ API GATEWAY

### 3.0. API Gateway (Port: 8000)
* **Công nghệ**: Node.js (Express Gateway / Fastify).
* **Trách nhiệm**: Điểm tiếp nhận request duy nhất từ React Frontend, xác thực JWT tập trung, giới hạn tần suất (Rate Limiting) và chuyển tiếp SSE Stream từ AI Service.

### 3.1. Service 1: `auth-user-service` (Port: 8001)
* **Công nghệ**: Node.js + Prisma ORM + **PostgreSQL** (`PLMS_AuthDB`).
* **Trách nhiệm**: Đăng ký, đăng nhập (Local/Google OAuth2), cấp phát Access/Refresh Token, quản lý Profile học tập cá nhân và Quota gọi AI của sinh viên.

### 3.2. Service 2: `academic-task-service` (Port: 8002)
* **Công nghệ**: Node.js + Prisma ORM + **PostgreSQL** (`PLMS_AcademicDB`).
* **Trách nhiệm**: Quản lý Học kỳ, Môn học, Trọng số điểm, Thời khóa biểu cố định, Danh sách Công việc (Task & Subtask, Deadline), Phiên học tập trung Pomodoro.
* **Event Publisher**: Phát các sự kiện `TASK_CREATED`, `POMODORO_COMPLETED` lên RabbitMQ.

### 3.3. Service 3: `ai-assistant-service` (Port: 8003)
* **Công nghệ**: Node.js + Mongoose + **MongoDB** (`plms_ai_db`) + OpenAI/Gemini SDK.
* **Trách nhiệm**: AI Socratic Tutor, AI Study Planner (Lập lịch học tự động qua Time-Blocking JSON Schema), AI Task Breakdown Generator, lưu vết nhật ký token.

### 3.4. Service 4: `notification-analytics-service` (Port: 8004)
* **Công nghệ**: Node.js + Mongoose + **MongoDB** (`plms_notification_db`) + Node-Cron.
* **Trách nhiệm**: Lắng nghe sự kiện từ RabbitMQ, chạy Cron Job quét hạn chót để gửi nhắc nhở (Web Push / In-app / Email), tổng hợp báo cáo hiệu suất học tập.
