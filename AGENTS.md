# MentorAI (PLMS-AI) — Kiến trúc Microservices & Quy tắc Phát triển

## 1. Tổng quan Kiến trúc Hệ thống
Hệ thống **MentorAI** được thiết kế theo kiến trúc Microservices gồm **1 API Gateway** và **4 Core Services** nằm trong thư mục `services/`, cùng ứng dụng Frontend tại `web-app/`:

| Service | Thư mục | Base Path (Public qua Gateway) | Trách nhiệm chính |
| :--- | :--- | :--- | :--- |
| **`api-gateway`** | `services/api-gateway` | Entry Point (`:8000`) | Xác thực JWT Token tập trung, gắn header `X-User-Id`, reverse proxy, rate-limit, hỗ trợ SSE (`X-Accel-Buffering: no`), chặn truy cập `/internal/*` từ bên ngoài. |
| **`auth-user-service`** | `services/auth-user-service` | `/api/v1/auth`<br>`/api/v1/users` | Đăng ký, đăng nhập, refresh token, đăng xuất, quên/đặt lại mật khẩu; quản lý hồ sơ sinh viên, avatar, GPA mục tiêu, đổi mật khẩu. |
| **`academic-service`** | `services/academic-service` | `/api/v1/academic` | Quản lý khung chương trình đào tạo (Niên giám), tiến độ tín chỉ & môn tiên quyết, học kỳ, môn học & lịch học trên trường, tài liệu môn học, điểm thành phần & thống kê GPA/CPA. |
| **`task-service`** | `services/task-service` | `/api/v1/tasks`<br>`/api/v1/pomodoro`<br>`/api/v1/calendar` | Quản lý Task hằng ngày (Kanban/filter), Deadline & nhắc nhở, bấm giờ Pomodoro, lịch biểu tổng hợp (gộp thời khóa biểu từ `academic-service`) & thống kê hiệu suất. |
| **`ai-assistant-service`** | `services/ai-assistant-service` | `/api/v1/ai` | Hội thoại hỏi đáp AI (SSE Streaming), chia nhỏ mục tiêu (`task-breakdown`), tối ưu lịch tự học (`schedule-optimizer`), cố vấn học tập (`academic-advisor`), tóm tắt tài liệu (`summarize`) & tạo câu hỏi ôn tập (`quizzes`). |

> **Quy tắc quan trọng**:
> - Không sử dụng tên hoặc cấu trúc của các service cũ (`academic-task-service`, `notification-analytics-service`).
> - Trước khi chỉnh sửa hoặc cài đặt bất kỳ service nào, phải đối chiếu với đặc tả chi tiết trong `services/<service-name>/README.md`.

---

## 2. Cơ chế Xác thực & Định danh (`X-User-Id`)
1. Toàn bộ request từ Client (Frontend) đi qua `api-gateway`.
2. **Public Endpoints** (không yêu cầu JWT tại Gateway):
   - `POST /api/v1/auth/register`
   - `POST /api/v1/auth/login`
   - `POST /api/v1/auth/refresh`
   - `POST /api/v1/auth/forgot-password`
   - `POST /api/v1/auth/reset-password`
3. **Protected Endpoints**:
   - `api-gateway` xác thực JWT Token từ header `Authorization: Bearer <token>`.
   - Sau khi xác thực thành công, `api-gateway` đính kèm định danh người dùng vào header `X-User-Id` trước khi proxy xuống các service bên dưới.
   - Các downstream services (`auth-user-service`, `academic-service`, `task-service`, `ai-assistant-service`) đọc `req.headers['x-user-id']` (`BigInt`) để xác định sinh viên đang thao tác.
   - **Lưu ý chuyển tiếp khi dev**: Trong khi `api-gateway` chưa hoàn thiện middleware gắn `X-User-Id` (sẽ thực hiện ở task riêng, **không tự ý chỉnh sửa `api-gateway`** khi đang xây dựng các service con trừ khi được yêu cầu rõ), `auth.middleware.ts` ở các downstream services ưu tiên đọc `X-User-Id` và hỗ trợ fallback giải mã `Authorization: Bearer <token>`.

---

## 3. Quy tắc Giao tiếp Nội bộ (Internal APIs)
Các API bắt đầu bằng tiền tố `/internal/*` chỉ dùng cho giao tiếp nội bộ giữa các microservices trong mạng Docker/Kubernetes, **tuyệt đối không** public qua `api-gateway`:

| Service cung cấp | Endpoint nội bộ | Service gọi | Mục đích |
| :--- | :--- | :--- | :--- |
| `academic-service` | `GET /internal/academic/users/{userId}/schedule` | `task-service`, `ai-assistant-service` | Lấy lịch học cố định trên trường để gộp vào `Calendar` hoặc để AI tìm khung giờ trống. |
| `academic-service` | `GET /internal/academic/users/{userId}/performance-summary` | `ai-assistant-service` | Lấy GPA các kỳ, môn đang học và điểm thành phần để AI phân tích đưa lời khuyên. |
| `academic-service` | `GET /internal/academic/materials/{materialId}/content` | `ai-assistant-service` | Lấy đường dẫn file hoặc nội dung văn bản tài liệu môn học để AI tóm tắt và tạo quiz. |
| `task-service` | `GET /internal/tasks/users/{userId}/workload` | `ai-assistant-service` | Lấy danh sách task tồn đọng, deadline sắp tới và giờ học Pomodoro để AI tối ưu lịch học. |
| `task-service` | `POST /internal/tasks/bulk-create` | `ai-assistant-service` | Tạo hàng loạt task mới khi sinh viên áp dụng kết quả từ `AI Task Breakdown` hoặc `Gợi ý lịch tự học`. |

---

## 4. Quy chuẩn Kỹ thuật & Cấu trúc Code
- **Ngôn ngữ & Runtime**: Node.js + Express + TypeScript (Strict/Clean Layered Architecture: `config/`, `controllers/`, `services/`, `routes/`, `middlewares/`, `types/`, `utils/`).
- **Chuẩn Response JSON**:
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
- **AI Streaming**: Các endpoint phản hồi luồng của `ai-assistant-service` sử dụng Server-Sent Events (`text/event-stream`), và `api-gateway` phải thiết lập header `X-Accel-Buffering: no`.
- **Prisma Custom Output & Build (`dist/`)**: Khi `schema.prisma` cấu hình `output = "../src/generated/client"`, script `"build"` trong `package.json` bắt buộc phải sao chép `src/generated` sang `dist/generated` sau lệnh `tsc` để bản build production (`node dist/index.js`) không lỗi thiếu module. Không được `delete globalThis.DEBUG` vì Prisma runtime phụ thuộc biến chuỗi này.
- **Xử lý Tệp & Văn bản PostgreSQL**:
  - Khi trích xuất văn bản PDF bằng `pdf-parse` trên Node.js 22+, phải chuyển `Buffer` sang `Uint8Array.from(buffer)` trước khi truyền vào `pdfParse()` để tránh lỗi `bad XRef entry` do khác biệt TypedArray/Buffer pool.
  - Luôn loại bỏ ký tự null (`\u0000`) khỏi văn bản trích xuất trước khi lưu vào cột `TEXT` của PostgreSQL.

