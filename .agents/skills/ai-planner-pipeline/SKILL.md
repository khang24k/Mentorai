---
name: ai-planner-pipeline
description: >-
  Use this skill when developing, testing, or modifying AI features in ai-assistant-service,
  such as Socratic Tutor chat, AI Study Planner (Smart Time-Blocking), Task Breakdown,
  LLM streaming via SSE, or Structured Output JSON schemas.
---

# AI Planner & Tutor Pipeline Workflow

Quy trình phát triển và kiểm thử các tính năng AI trong `services/ai-assistant-service`.

## 1. Các Module AI Chính

### A. Socratic Tutor (Hỏi đáp kiến thức môn học)
- **Mục tiêu**: Giúp sinh viên hiểu bản chất vấn đề bằng phương pháp đặt câu hỏi gợi mở, không đưa ra đáp án trực tiếp.
- **Workflow**:
  1. Nhận câu hỏi từ sinh viên kèm `courseId` và `context` (nếu có).
  2. Nạp System Prompt định hình phong cách Socratic Tutor.
  3. Lấy 5-10 tương tác gần nhất từ MongoDB `ai_chat_messages`.
  4. Stream câu trả lời qua Server-Sent Events (SSE) tới API Gateway và Frontend.
  5. Khi stream kết thúc, tính token usage và lưu message mới vào MongoDB.

### B. Smart Time-Blocking Planner (Lập lịch học tự động)
- **Mục tiêu**: Phân bổ các khung giờ học trong tuần dựa trên danh sách Deadline, độ khó môn học và các khoảng thời gian trống.
- **Workflow**:
  1. Nhận request lập lịch kèm danh sách Tasks còn hạn và Thời khóa biểu cố định.
  2. Gọi OpenAI / Gemini API với chế độ **Structured Output** (`response_format: { type: "json_object" }` hoặc Tools/Function Calling) khớp với `StudySchedulePlanSchema`.
  3. Validate JSON trả về bằng Zod schema.
  4. Trả về cho client duyệt trước (Review Plan).
  5. Khi sinh viên xác nhận áp dụng (Apply), phát sự kiện `ai.schedule.applied` lên RabbitMQ để `academic-task-service` lưu vào CSDL.

### C. AI Task Breakdown Generator
- **Mục tiêu**: Phân rã bài tập lớn / đồ án thành danh sách các subtask nhỏ (mỗi subtask tương đương 1-2 phiên Pomodoro 25 phút).

---

## 2. Các Bước Kiểm Thử Một Pipeline AI
1. **Kiểm tra Schema Zod**: Đảm bảo Schema parse đúng dữ liệu trả về từ LLM.
2. **Kiểm tra SSE Stream**:
   ```bash
   curl -N -H "Accept: text/event-stream" -H "Authorization: Bearer <TOKEN>" http://localhost:8000/api/v1/ai/chat/stream
   ```
3. **Kiểm tra Event Publishing**: Xác nhận message `ai.schedule.applied` xuất hiện trên RabbitMQ queue.
