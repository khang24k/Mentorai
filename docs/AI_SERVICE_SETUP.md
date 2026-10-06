# 🤖 HƯỚNG DẪN CẤU HÌNH AI ASSISTANT VÀ CƠ SỞ DỮ LIỆU (MENTORAI)

**Dự án:** MentorAI (PLMS-AI)  
**Microservice:** `services/ai-assistant-service` (Port **8003**)  
**Cập nhật lần cuối:** 07/10/2026

---

## 📌 1. TỔNG QUAN SERVICE

`ai-assistant-service` đảm nhiệm các vai trò:
- **Trợ lý học tập ảo (Socratic Tutor):** Đặt câu hỏi gợi mở, giải thích bài tập, hỗ trợ phương pháp học tập thông qua Server-Sent Events (SSE) streaming.
- **Smart Time-Blocking & Task Breakdown:** Phân rã mục tiêu học tập và sinh khối lịch học gợi ý (JSON schema).
- **Lưu trữ dữ liệu hội thoại (Document DB):** Sử dụng MongoDB để lưu các phiên hội thoại, lịch sử trao đổi, thống kê token và lịch học được sinh ra.

---

## 🗄️ 2. CẤU HÌNH MONGODB ATLAS (ĐÃ SETUP HOÀN THIỆN)

Cơ sở dữ liệu MongoDB đã được tạo trên **MongoDB Atlas Cloud** (AWS Singapore - Region `ap-southeast-1`) và đã kiểm tra kết nối thành công 100%.

### Thông tin kết nối:
* **Cluster:** `mentorai-cluster.rkcto8y.mongodb.net`
* **Database User:** `hieup5335_db_user`
* **Password:** `Mentorai123456@` (Lưu ý: trong connection string, ký tự `@` bắt buộc phải URL encode thành `%40`).
* **IP Access:** Đã mở `0.0.0.0/0` (Allow from anywhere).

### Chuỗi kết nối chuẩn (Connection Strings):
* **Cho AI Assistant Service (`plms_ai_db`):**
  ```env
  AI_MONGODB_URI=mongodb+srv://hieup5335_db_user:Mentorai123456%40@mentorai-cluster.rkcto8y.mongodb.net/plms_ai_db?retryWrites=true&w=majority
  ```
* **Cho Notification & Analytics Service (`plms_notification_db`):**
  ```env
  NOTIFICATION_MONGODB_URI=mongodb+srv://hieup5335_db_user:Mentorai123456%40@mentorai-cluster.rkcto8y.mongodb.net/plms_notification_db?retryWrites=true&w=majority
  ```

---

## 🔑 3. CẤU HÌNH KHÓA AI (OPENAI / GEMINI)

File cấu hình: `services/ai-assistant-service/.env`

```env
AI_SERVICE_PORT=8003
JWT_SECRET=your_super_secret_jwt_key_plms_ai_2026
AI_MONGODB_URI=mongodb+srv://hieup5335_db_user:Mentorai123456%40@mentorai-cluster.rkcto8y.mongodb.net/plms_ai_db?retryWrites=true&w=majority
OPENAI_API_KEY=your_openai_api_key_here
DEFAULT_AI_MODEL=gpt-4o-mini
MAX_MESSAGES_PER_DAY=50
```

### A. Cách kích hoạt phản hồi thật từ OpenAI:
1. Truy cập [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys) để tạo API Key.
2. Sao chép khóa có dạng `sk-proj-...` hoặc `sk-...`.
3. Thay thế giá trị `your_openai_api_key_here` trong file `.env` bằng khóa thật:
   ```env
   OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxx
   ```
4. Mô hình mặc định đang dùng là `gpt-4o-mini` (nhanh, rẻ và tối ưu cho tác vụ hỏi đáp sinh viên).

### B. Cơ chế Giả lập (Mock Fallback khi chưa có Key):
Khi `OPENAI_API_KEY` vẫn giữ giá trị mặc định (`your_openai_api_key_here`), hệ thống **vẫn hoạt động bình thường mà không bị crash lỗi**:
* Mã nguồn trong `src/services/openai.service.ts` sẽ tự động nhận diện placeholder key.
* AI vẫn stream chữ mượt mà trên giao diện người dùng kèm thông báo nhắc cập nhật `OPENAI_API_KEY` thật.

### C. Tùy chọn sử dụng Google Gemini API (Miễn phí):
Nếu muốn dùng Google Gemini (gói Free Tier hào phóng hơn):
1. Lấy key tại [Google AI Studio](https://aistudio.google.com/).
2. Có thể dùng Gemini thông qua endpoint tương thích OpenAI hoặc tích hợp thư viện `@google/genai`.

---

## 🏃 4. KIỂM THỬ VÀ VẬN HÀNH

### Chạy riêng AI Service:
```powershell
npm run dev --prefix services/ai-assistant-service
```
Log hiển thị chuẩn:
```text
[INFO] Connecting to MongoDB...
[INFO] Successfully connected to MongoDB
[INFO] AI Assistant Service running on port 8003
```

### Chạy toàn bộ hệ thống (Monorepo):
```powershell
npm run dev
# Khởi động đồng thời Gateway (8000), Auth (8001), Academic (8002), AI (8003) và Frontend Web (3000)
```
