# HƯỚNG DẪN LẤY API KEY VÀ CẤU HÌNH AI TRONG MENTORAI (SPRINT 5)

Hệ thống **MentorAI** đã được nâng cấp kiến trúc để hỗ trợ linh hoạt cả **Google Gemini API (Miễn phí 100%)** và **OpenAI API**, tận dụng cơ chế OpenAI-Compatible Endpoint để không phát sinh chi phí cho sinh viên khi làm đồ án.

---

## 🌟 CÁCH 1: LẤY GOOGLE GEMINI API KEY (KHUYẾN NGHỊ — MIỄN PHÍ)

Google cung cấp miễn phí quota cho mô hình `gemini-2.0-flash` và `gemini-1.5-flash` qua cổng Google AI Studio (tốc độ cực nhanh, tiếng Việt rất chuẩn).

### Bước 1: Lấy API Key (Mất khoảng 1 phút)
1. Đăng nhập tài khoản Google của bạn tại: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)
2. Bấm vào nút **"Create API key"** (Tạo khóa API).
3. Chọn một Google Cloud Project có sẵn hoặc chọn *"Create key in new project"*.
4. Bấm **Copy Key** (Khóa sẽ có dạng bắt đầu bằng: `AIzaSy...`).

### Bước 2: Cập nhật cấu hình vào dự án
Mở file `services/ai-assistant-service/.env` và cập nhật:

```env
AI_PROVIDER=gemini
OPENAI_API_KEY=AIzaSy...<Dán_Key_Gemini_Vừa_Lấy_Vào_Đây>
DEFAULT_AI_MODEL=gemini-2.0-flash
```

---

## 💎 CÁCH 2: DÙNG OPENAI API KEY (NẾU ĐÃ CÓ TÀI KHOẢN TRẢ PHÍ)

Nếu bạn đã có tài khoản OpenAI có số dư (credit):

1. Truy cập: [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Bấm **Create new secret key** và copy key (dạng `sk-proj-...`).
3. Mở file `services/ai-assistant-service/.env` và cập nhật:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=sk-proj-...<Dán_Key_OpenAI_Vào_Đây>
DEFAULT_AI_MODEL=gpt-4o-mini
```

---

## 🛡️ CƠ CHẾ DỰ PHÒNG TỰ ĐỘNG (GRACEFUL FALLBACK)

Nếu bạn hoặc thành viên khác clone code về mà **chưa điền API Key** hoặc để nguyên giá trị mẫu `your_gemini_or_openai_api_key_here`:
- Hệ thống **tuyệt đối không bị crash server**.
- Service tự động nhận diện và chuyển sang **Mock Stream thông minh**: hiển thị hướng dẫn gõ chữ mô phỏng trên giao diện web để phục vụ test giao diện và luồng ứng dụng.

---

## 🚀 KIỂM TRA HOẠT ĐỘNG

Sau khi điền key, chạy lại hệ thống từ thư mục gốc của project:

```bash
npm run dev
```

Hoặc nếu muốn chạy riêng service AI để xem log:
```bash
cd services/ai-assistant-service
npm run dev
```

Log terminal sẽ hiển thị rõ ràng:
```text
🤖 AI Provider: GEMINI
   Model      : gemini-2.0-flash
   Base URL   : https://generativelanguage.googleapis.com/v1beta/openai/
   API Key    : ✅ Configured
MongoDB connected: mentorai-cluster.rkcto8y.mongodb.net
AI Assistant Service running on port 8003
```
Truy cập giao diện Web tại `http://localhost:3000/ai-chat` để đặt câu hỏi học thuật và nhận câu trả lời thực tế!
