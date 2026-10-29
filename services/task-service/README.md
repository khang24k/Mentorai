# Task Service (`task-service`)

## 1. Tổng quan
`task-service` chịu trách nhiệm quản lý công việc học tập hằng ngày (Tasks), theo dõi hạn chót (Deadlines), cài đặt nhắc nhở (Reminders), bấm giờ học tập trung (Pomodoro Timer), lịch biểu tổng hợp (Calendar) và thống kê hiệu suất làm việc của sinh viên trong hệ thống **MentorAI (PLMS-AI)**.

- **Base Path qua Gateway**: `/api/v1/tasks`, `/api/v1/pomodoro`, `/api/v1/calendar`
- **Xác thực**: Nhận thông tin định danh sinh viên qua header `X-User-Id` được chuyển tiếp từ `api-gateway`.

---

## 2. Đặc tả RESTful API (Public qua `api-gateway`)

### 2.1. Nhóm API Quản lý Task (`/api/v1/tasks`)
Phục vụ các tác vụ: *Cập nhật Task*, *Gắn nhãn Task theo môn học & Mức độ ưu tiên*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/tasks` | Lấy danh sách task (hỗ trợ filter theo ngày, trạng thái `TODO`/`IN_PROGRESS`/`DONE`, mức độ ưu tiên `LOW`/`MEDIUM`/`HIGH`, hoặc theo `courseId`). |
| `POST` | `/api/v1/tasks` | Tạo task mới (tiêu đề, mô tả, gắn `courseId` của môn học, độ ưu tiên, `dueDate`). |
| `PUT` | `/api/v1/tasks/{taskId}` | Sửa nội dung, nhãn môn học, độ ưu tiên hoặc deadline của task. |
| `PATCH` | `/api/v1/tasks/{taskId}/status` | Cập nhật nhanh trạng thái task (kéo thả Kanban hoặc đánh dấu hoàn thành). |
| `DELETE` | `/api/v1/tasks/{taskId}` | Xóa task. |

---

### 2.2. Nhóm API Deadline & Nhắc nhở (`/api/v1/tasks`)
Phục vụ các tác vụ: *Quản lý Deadline & Thiết lập nhắc nhở*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/tasks/upcoming-deadlines` | Lấy danh sách các task và bài tập sắp tới hạn trong 24h / 7 ngày tới. |
| `POST` | `/api/v1/tasks/{taskId}/reminders` | Cài đặt mốc thời gian nhắc nhở cho task (VD: nhắc trước 1 ngày, 2 giờ). |
| `PUT` | `/api/v1/tasks/reminders/{reminderId}` | Cập nhật hoặc bật/tắt cấu hình nhắc nhở. |
| `DELETE` | `/api/v1/tasks/reminders/{reminderId}` | Xóa nhắc nhở. |

---

### 2.3. Nhóm API Bấm giờ học tập trung (`/api/v1/pomodoro`)
Phục vụ tác vụ: *Bấm giờ học tập trung (Pomodoro Timer)*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `POST` | `/api/v1/pomodoro/sessions/start` | Bắt đầu một phiên học tập trung (gắn với `taskId` hoặc `courseId`, thiết lập thời lượng 25p/50p). |
| `PATCH` | `/api/v1/pomodoro/sessions/{sessionId}/complete` | Kết thúc/hoàn thành phiên Pomodoro và ghi nhận số phút thực tế đã học. |
| `GET` | `/api/v1/pomodoro/sessions/history` | Xem lịch sử các phiên bấm giờ học tập trong ngày/tuần. |

---

### 2.4. Nhóm API Lịch biểu & Thống kê hiệu suất (`/api/v1/calendar`, `/api/v1/tasks/analytics`)
Phục vụ các tác vụ: *Xem lịch biểu tổng hợp*, *Xem thống kê giờ học & Tỷ lệ hoàn thành Task*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/calendar/events` | **(Xem lịch biểu tổng hợp)** Lấy toàn bộ sự kiện trong khoảng thời gian (`startDate`, `endDate`), tự động gộp cả Thời khóa biểu môn học (gọi từ `academic-service`), các mốc Deadline và lịch tự học. |
| `GET` | `/api/v1/tasks/analytics/productivity` | **(Phục vụ Dashboard)** Trả về tổng số giờ học Pomodoro theo môn/tuần và tỷ lệ hoàn thành Task đúng hạn vs trễ hạn. |

---

## 3. Nhóm Internal APIs (Giao tiếp Nội bộ giữa các Microservices)
Các API nội bộ chỉ giao tiếp trong mạng Docker/Kubernetes giữa các service, **không** public ra ngoài `api-gateway`:

### 3.1. Internal APIs do `task-service` cung cấp (Inbound)

| Phương thức & Endpoint nội bộ | Service gọi | Mục đích sử dụng |
| :--- | :--- | :--- |
| `GET /internal/tasks/users/{userId}/workload` | `ai-assistant-service` | Lấy danh sách các task chưa hoàn thành, các deadline sắp tới và thống kê giờ học Pomodoro để AI tối ưu lịch học. |
| `POST /internal/tasks/bulk-create` | `ai-assistant-service` | Tạo hàng loạt task mới khi sinh viên bấm áp dụng kết quả từ tính năng `AI Task Breakdown` hoặc `Gợi ý lịch tự học`. |

### 3.2. Internal APIs mà `task-service` gọi sang service khác (Outbound)

| Service đích | Phương thức & Endpoint nội bộ | Mục đích sử dụng |
| :--- | :--- | :--- |
| `academic-service` | `GET /internal/academic/users/{userId}/schedule` | Lấy lịch học cố định trên trường của sinh viên để gộp vào API Lịch biểu tổng hợp (`GET /api/v1/calendar/events`). |

