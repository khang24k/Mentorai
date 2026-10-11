# 📊 BÁO CÁO HIỆN TRẠNG & KẾ HOẠCH TIẾP THEO — 07/10/2026

> Ngày đánh giá: 07/10/2026 20:30 (GMT+7)
> Nhánh: `feat/student-plms-fixes-and-masterplan` (commit `1f66d46`)

---

## 1. TỔNG QUAN TIẾN ĐỘ SPRINT

| Sprint | Mốc thời gian | Trạng thái | Hoàn thành |
|:---:|:---|:---:|:---:|
| Sprint 1 | 03/08 – 16/08 | ✅ Done | 100% |
| Sprint 2 | 17/08 – 30/08 | ✅ Done | 100% |
| Sprint 3 | 31/08 – 13/09 | ✅ Done | 100% |
| Sprint 4 | 14/09 – 27/09 | ✅ Done | 100% |
| **Sprint 5** | **28/09 – 11/10** | **🔨 Đang làm** | **~75%** |
| Sprint 6 | 12/10 – 25/10 | 🔲 Kế hoạch | 0% |

**Hiện tại: Sprint 5, còn 4 ngày (08/10 → 11/10) trước khi bước sang Sprint 6.**

---

## 2. BẢNG KIỂM TRA TÍNH NĂNG ĐÃ/CHƯA TRIỂN KHAI

### ✅ Đã hoàn thiện (Production-ready)
| # | Tính năng | Service | Trạng thái |
|:---:|:---|:---|:---:|
| FR1 | Auth (Register, Login, Token Rotation, Logout, Profile) | auth-user-service:8001 | ✅ 100% |
| FR2 | CRUD Môn học + Mã màu + Giảng viên | academic-task-service:8002 | ✅ 100% |
| FR3 | CRUD Kế hoạch học tập, Thời khóa biểu 3 ca, Calendar View | academic-task-service:8002 | ✅ 100% |
| FR4 | CRUD Task + Bộ lọc + Bulk Complete/Delete + Kanban View | academic-task-service:8002 | ✅ 100% |
| FR5 | AI Virtual Tutor Chat SSE Streaming + Mock Fallback | ai-assistant-service:8003 | ✅ 90% (*) |
| FR6 | Dashboard KPI (Tổng môn, task pending, % hoàn thành, Up Next) | academic-task-service:8002 | ✅ 100% |
| — | API Gateway Reverse Proxy + CORS + Rate Limit | api-gateway:8000 | ✅ 100% |
| — | PostgreSQL Neon Cloud (Connected & Seeded) | — | ✅ 100% |
| — | MongoDB Atlas Cloud (Connected & Seeded) | — | ✅ 100% |
| — | Frontend React 18 SPA (10 pages, Zustand stores, Axios interceptor) | apps/web:3000 | ✅ ~85% |

> (*) FR5 đạt 90% vì AI Chat đang chạy **Mock Stream Fallback** do `OPENAI_API_KEY` chưa được kích hoạt thật.

### 🔲 Chưa triển khai (Sprint 5 còn dở + Sprint 6 kế hoạch)
| # | Tính năng | Mô tả | Ưu tiên |
|:---:|:---|:---|:---:|
| **A** | **Kích hoạt AI thật (OpenAI hoặc Google Gemini)** | Hiện `OPENAI_API_KEY=your_openai_api_key_here` → AI đang trả lời giả lập. Cần key thật hoặc chuyển sang Google Gemini API miễn phí. | 🔴 P0 |
| **B** | **AI Smart Schedule Generator (FR7)** | Endpoint `POST /api/v1/ai/generate-schedule` + thuật toán CSP + LLM. Frontend nút "Gợi ý lịch học tuần này" + 1-click Apply. | 🔴 P0 |
| **C** | **Nhập điểm thành phần & GPA Calculator (FR2 mở rộng)** | API `POST /subjects/:id/grades` + `GET /gpa-summary` + UI bảng điểm, GPA hệ 10 & 4. | 🟡 P1 |
| **D** | **Pomodoro Focus Session (FR8)** | API `POST /study-sessions/start`, `PATCH /:id/end`, `GET /history`. Frontend đồng hồ Pomodoro 25/5. | 🟡 P1 |
| **E** | **Notification & Deadline Alerts (FR9)** | API `GET /notifications`, badge chuông, dropdown cảnh báo trước 24h/3h. Logic quét deadline tích hợp trong academic-task-service. | 🟡 P1 |
| **F** | **Unit Tests Jest (15 test cases)** | GPA calculation + Token Rotation. Coverage target ≥ 75%. | 🟠 P2 |
| **G** | **Script DDL SQL Server (SSMS)** | `sql_server_setup.sql` cho demo phòng máy Khoa (nếu GVHD yêu cầu). | 🟠 P2 |

---

## 3. KẾ HOẠCH HÀNH ĐỘNG — KHUYẾN NGHỊ THỨ TỰ TRIỂN KHAI

### 🎯 Phase 1: Hoàn tất Sprint 5 (08/10 → 11/10) — 4 ngày còn lại

#### **Task 1: Kích hoạt AI thật bằng Google Gemini API (MIỄN PHÍ)**
- **Vì sao?** `OPENAI_API_KEY` chưa có → AI Chat đang giả lập 100%. Đây là blocker lớn nhất.
- **Giải pháp:** Google Gemini API (`gemini-2.0-flash`) có OpenAI-compatible endpoint, chỉ cần:
  1. Tạo API Key tại https://aistudio.google.com/apikey (miễn phí).
  2. Sửa `openai.service.ts`: Thêm `baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/'`.
  3. Cập nhật `.env`: `OPENAI_API_KEY=<gemini_key>`, `DEFAULT_AI_MODEL=gemini-2.0-flash`.
- **Effort:** ~2h
- **Impact:** AI Chat hoạt động thật 100%, Sprint 5 lên 95%.

#### **Task 2: Hoàn thiện API Nhập điểm + GPA Calculator**
- Backend: Implement `POST /subjects/:id/grades` và `GET /gpa-summary` trong academic-task-service.
- Frontend: UI bảng điểm thành phần tại SubjectDetailPage.
- **Effort:** ~4-6h

---

### 🎯 Phase 2: Sprint 6 Core (12/10 → 25/10)

#### **Task 3: AI Smart Schedule Generator**
- Backend: Endpoint `/api/v1/ai/generate-schedule`
  - Gọi nội bộ lấy tasks pending + timetable slots → Lọc ca trống (CSP rule-based) → Gửi prompt LLM → Trả JSON lịch học.
- Backend: Endpoint `/api/v1/ai/apply-schedule`
  - Nhận `suggestedSchedule[]` → Tạo tasks/study_sessions tương ứng.
- Frontend: Nút "✨ Gợi ý lịch học tuần này" tại TimetableView + bảng lịch đề xuất + nút "Áp dụng vào Lịch".
- **Effort:** ~12-16h

#### **Task 4: Pomodoro Focus Session**
- Backend: 3 endpoints (start, end, history) trong academic-task-service.
- Frontend: Component PomodoroTimer (25/5 min, chọn môn/task, sound notification).
- **Effort:** ~8-10h

#### **Task 5: Notification & Deadline Alerts**
- Backend: Endpoint `/api/v1/notifications` + logic quét deadline (trước 24h/3h) chạy khi Dashboard load.
- Frontend: Icon chuông + badge đỏ + dropdown danh sách cảnh báo.
- **Effort:** ~6-8h

#### **Task 6: Unit Tests Jest**
- Cài đặt jest + ts-jest + supertest.
- Viết 15 test cases: GPA hệ 10→4 (8 cases), Token rotation (4 cases), API validation (3 cases).
- **Effort:** ~6-8h

---

## 4. TÓM TẮT QUYẾT ĐỊNH CẦN ĐƯA RA

| # | Câu hỏi | Lựa chọn | Ghi chú |
|:---:|:---|:---|:---|
| 1 | Dùng OpenAI hay Google Gemini? | **Google Gemini (Khuyến nghị)** | Miễn phí hoàn toàn, tương thích OpenAI SDK, không cần refactor lớn |
| 2 | Bắt đầu Sprint 6 từ task nào? | **AI Smart Schedule (FR7)** | Là trọng tâm Sprint 6 theo MASTER_PLAN |
| 3 | Notification service riêng hay gộp? | **Gộp vào academic-task-service** | Đã quyết định trong MASTER_PLAN (Mục 2.1) |

---

*Tài liệu này được tạo tự động bởi AI Agent dựa trên phân tích mã nguồn thực tế tại commit `1f66d46`.*
