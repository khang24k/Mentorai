# Quy Tắc Phát Triển AI Assistant & LLM Pipeline

## 1. Mục Đích & Phạm Vi Nghiệp Vụ
Dịch vụ `ai-assistant-service` đảm nhiệm 3 nhóm tính năng AI cốt lõi cho sinh viên:
1. **Socratic Tutor (Gia sư thông minh theo từng môn học)**: Giải thích kiến thức, gợi mở tư duy theo phương pháp Socratic, không làm bài tập hộ trực tiếp mà dẫn dắt từng bước.
2. **AI Study Planner (Lập lịch học thông minh)**: Tự động phân bổ thời gian học tập (Time-Blocking) dựa trên danh sách Deadline, độ ưu tiên, độ khó của môn học và các khung giờ trống của sinh viên.
3. **AI Task Breakdown (Chia nhỏ công việc)**: Tự động phân rã 1 đồ án/bài tập lớn thành các subtasks cụ thể kèm ước tính thời lượng (theo số phiên Pomodoro).

---

## 2. Tiêu Chuẩn Giao Tiếp & Streaming (SSE)

### A. Giao Thức Server-Sent Events (SSE)
- Toàn bộ các API hội thoại tương tác thời gian thực với AI phải sử dụng SSE (`text/event-stream`).
- Format chunk dữ liệu:
  ```text
  event: message
  data: {"type": "token", "content": "..."}

  event: meta
  data: {"type": "usage", "promptTokens": 120, "completionTokens": 350}

  event: done
  data: {"status": "finished", "sessionId": "..."}
  ```
- Headers bắt buộc:
  ```typescript
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // Quan trọng để Nginx/API Gateway không buffer stream
  ```

### B. Structured Outputs (JSON Schema Validation)
- Với tính năng **Lập lịch học** và **Chia nhỏ Task**, AI bắt buộc phải trả về JSON có cấu trúc chuẩn xác theo JSON Schema (sử dụng Function Calling hoặc Structured Outputs của OpenAI/Gemini SDK).
- Kiểm tra tính hợp lệ của dữ liệu đầu ra trước khi gửi về client hoặc publish event sang RabbitMQ bằng Zod / Joi:
  ```typescript
  export const StudySchedulePlanSchema = z.object({
    semesterId: z.string(),
    recommendations: z.string(),
    blocks: z.array(z.object({
      courseId: z.string(),
      taskTitle: z.string(),
      startTime: z.string().datetime(),
      endTime: z.string().datetime(),
      estimatedPomodoros: z.number().int().positive(),
      priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"])
    }))
  });
  ```

---

## 3. Quản Lý Ngữ Cảnh (Context Window) & Token Quota
1. **Trượt ngữ cảnh (Sliding Window)**: Chỉ gửi tối đa 10 tin nhắn gần nhất (`limit: 10`) kèm tóm tắt ngữ cảnh môn học (System Prompt) để tối ưu chi phí token và độ trễ.
2. **Kiểm tra Quota**: Trước khi gọi LLM Provider, dịch vụ phải kiểm tra số token còn lại của tài khoản người dùng từ `auth-user-service` hoặc Redis cache.
3. **Lưu vết Token Usage**: Mỗi lần hoàn thành stream, ghi nhận số lượng `prompt_tokens`, `completion_tokens` vào collection `ai_chat_messages` trong MongoDB.
