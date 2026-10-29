# AI Assistant Service (`ai-assistant-service`)

## 1. Tổng quan
`ai-assistant-service` là dịch vụ Trợ lý Học tập AI thông minh của hệ thống **MentorAI (PLMS-AI)**. Service cung cấp khả năng hội thoại hỏi đáp kiến thức theo ngữ cảnh môn học (hỗ trợ Streaming/SSE) và các tính năng AI chuyên biệt giúp sinh viên lập kế hoạch, chia nhỏ mục tiêu, tối ưu lịch tự học, phân tích kết quả học tập, tóm tắt tài liệu và tạo bộ câu hỏi ôn tập.

- **Base Path qua Gateway**: `/api/v1/ai`
- **Xác thực**: Nhận thông tin định danh sinh viên qua header `X-User-Id` được chuyển tiếp từ `api-gateway`.
- **Streaming**: Hỗ trợ phản hồi theo thời gian thực qua giao thức Server-Sent Events (`text/event-stream`).

---

## 2. Đặc tả RESTful API (Public qua `api-gateway`)

### 2.1. Nhóm API Hội thoại & Hỏi đáp
Phục vụ các tác vụ: *Hỏi đáp kiến thức học tập với AI*, *Quản lý lịch sử hội thoại*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/ai/conversations` | Lấy danh sách lịch sử các cuộc hội thoại với AI. |
| `POST` | `/api/v1/ai/conversations` | Tạo phiên hội thoại mới (có thể gắn ngữ cảnh với một `courseId` cụ thể). |
| `GET` | `/api/v1/ai/conversations/{conversationId}/messages` | Lấy toàn bộ tin nhắn trong một cuộc hội thoại. |
| `POST` | `/api/v1/ai/conversations/{conversationId}/messages` | Gửi câu hỏi/tin nhắn cho AI và nhận phản hồi (hỗ trợ Server-Sent Events / Streaming response). |
| `DELETE` | `/api/v1/ai/conversations/{conversationId}` | Xóa cuộc hội thoại. |

---

### 2.2. Nhóm API Tính năng AI Chuyên biệt
Phục vụ các nhánh mở rộng (`<<Extend>>`) của tác vụ *Tương tác với AI*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `POST` | `/api/v1/ai/task-breakdown` | **(Chia nhỏ mục tiêu lớn thành Task hằng ngày)** Nhận đầu vào là mục tiêu lớn (VD: tên đồ án, kỳ thi, khoảng thời gian, `courseId`), AI trả về danh sách các sub-tasks chi tiết theo từng ngày. |
| `POST` | `/api/v1/ai/task-breakdown/apply` | Sinh viên xác nhận danh sách sub-tasks do AI gợi ý -> Service tự động gọi sang `task-service` để lưu toàn bộ vào danh sách công việc hằng ngày. |
| `POST` | `/api/v1/ai/schedule-optimizer` | **(Gợi ý & Tối ưu hóa lịch tự học trong tuần)** AI tự động lấy thời khóa biểu và danh sách task đang tồn đọng của sinh viên để sinh ra lịch biểu tự học tối ưu cho các khung giờ trống trong tuần. |
| `POST` | `/api/v1/ai/academic-advisor` | **(Phân tích kết quả & Nhận lời khuyên cải thiện)** AI thu thập dữ liệu GPA, điểm thành phần các môn và số giờ học Pomodoro để phân tích điểm mạnh/yếu và đưa ra lời khuyên cải thiện. |
| `POST` | `/api/v1/ai/materials/{materialId}/summarize` | **(Tóm tắt tài liệu bằng AI)** Trích xuất nội dung từ tài liệu môn học và tạo bản tóm tắt các ý chính (Key Takeaways). |
| `POST` | `/api/v1/ai/materials/{materialId}/quizzes` | **(Tạo câu hỏi ôn tập bằng AI)** Sinh bộ câu hỏi trắc nghiệm (Multiple Choice) hoặc Flashcard từ tài liệu bài giảng để sinh viên tự kiểm tra kiến thức. |

---

## 3. Giao tiếp Nội bộ (Outbound Internal API Calls)
Để thu thập ngữ cảnh học tập của sinh viên và thực thi các hành động tự động, `ai-assistant-service` gọi nội bộ sang `academic-service` và `task-service` qua mạng nội bộ (không đi qua `api-gateway`):

| Service cung cấp | Phương thức & Endpoint nội bộ | Tính năng AI sử dụng | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| **`academic-service`** | `GET /internal/academic/users/{userId}/schedule` | `schedule-optimizer` | Lấy lịch học cố định trên trường của sinh viên để AI tìm khung giờ trống trong tuần. |
| **`academic-service`** | `GET /internal/academic/users/{userId}/performance-summary` | `academic-advisor` | Lấy dữ liệu GPA các kỳ, danh sách môn đang học và điểm thành phần để AI phân tích và đưa lời khuyên. |
| **`academic-service`** | `GET /internal/academic/materials/{materialId}/content` | `summarize`, `quizzes` | Lấy đường dẫn file hoặc nội dung văn bản của tài liệu môn học để AI tóm tắt và tạo câu hỏi ôn tập. |
| **`task-service`** | `GET /internal/tasks/users/{userId}/workload` | `schedule-optimizer`, `academic-advisor` | Lấy danh sách các task chưa hoàn thành, các deadline sắp tới và thống kê giờ học Pomodoro để AI tối ưu lịch học và phân tích hiệu suất. |
| **`task-service`** | `POST /internal/tasks/bulk-create` | `task-breakdown/apply`, `schedule-optimizer` | Tạo hàng loạt task mới khi sinh viên bấm áp dụng kết quả từ tính năng `AI Task Breakdown` hoặc `Gợi ý lịch tự học`. |

