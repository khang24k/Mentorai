---
document_type: "master_plan"
project_name: "MentorAI — Hệ thống Quản lý Học tập Cá nhân Tích hợp Trợ lý AI (PLMS)"
target_audience: "Sinh viên đại học, cao đẳng theo học chế tín chỉ"
core_value: "Giải pháp toàn diện giúp sinh viên chủ động quản lý môn học, deadline, điểm số GPA, phiên học tập Pomodoro và tối ưu thời gian thông qua Trợ lý AI Virtual Tutor & Smart Schedule"
team_size: 2
academic_context: "Đồ án Khóa luận Tốt nghiệp (KLTN) ngành Công nghệ Thông tin / Kỹ thuật Phần mềm"
duration: "16 tuần (03/08/2026 – 28/11/2026 / Tháng 08 – Tháng 11/2026)"
architecture_style: "Lean Polyglot Microservices (Gateway + 3 Core Services)"
---

# KẾ HOẠCH TỔNG THỂ & ĐẶC TẢ NGHIỆP VỤ HỆ THỐNG MENTORAI (MASTER PLAN)

---

## 1. Ý tưởng Dự án & Định vị Sản phẩm (Product Concept)

### 1.1. Tóm tắt Điều hành (Executive Summary)
Dự án **MentorAI (Personal Learning Management System - PLMS)** là giải pháp phần mềm web hoàn chỉnh hỗ trợ **sinh viên đại học/cao đẳng** giải quyết bài toán quản trị học tập cá nhân trong môi trường đào tạo theo học chế tín chỉ. 

Trong thực tế, các hệ thống LMS truyền thống của nhà trường (Moodle, Blackboard, Canvas) chỉ phục vụ mục đích quản lý từ phía giảng viên và nhà trường (điểm danh, giao đề, nộp bài), không hỗ trợ sinh viên tự tổ chức lộ trình học tập, quản lý bài tập nhiều môn, cân bằng thời gian và giải tỏa áp lực tự học. 

**MentorAI** ra đời nhằm lấp đầy khoảng trống đó, trở thành **"Không gian làm việc học tập cá nhân (Personal Academic Workspace)"** của riêng sinh viên với 5 trụ cột then chốt:
1. **Quản lý học thuật & Điểm số (Academic & GPA):** Theo dõi môn học, số tín chỉ, thành phần điểm (chuyên cần, bài tập, giữa kỳ, đồ án, cuối kỳ) và tự động tính toán, dự báo GPA hệ 10 và hệ 4.
2. **Kế hoạch & Thời khóa biểu (Study Plan & Timetable):** Quản lý kế hoạch theo học kỳ, thời khóa biểu trực quan theo ca học (Sáng / Chiều / Tối) và chế độ xem Lịch (Calendar View).
3. **Quản lý Nhiệm vụ & Hạn chót (Task & Deadline Hub):** Phân loại đầu việc theo môn, mức độ ưu tiên, trạng thái, cảnh báo trễ hạn và hỗ trợ thao tác hàng loạt (Bulk actions).
4. **Phiên học tập tập trung (Focus Study Session / Pomodoro):** Đồng hồ Pomodoro gắn với môn học và task, ghi nhận thời gian học thực tế và duy trì chuỗi học tập (Study Streak).
5. **Trợ lý AI Đồng hành (MentorAI Virtual Tutor & Smart Schedule):** Trợ lý học thuật 24/7 giải thích kiến thức, gợi ý lịch học tự động (Smart Schedule) dựa trên deadline thực tế, và đưa ra lời khuyên cá nhân hóa cải thiện kết quả học tập.

---

### 1.2. Phân tích Bài toán & Đối tượng Sử dụng (Problem Statement & Persona)

#### Phân tích Bài toán Thực tế của Sinh viên (4W1H)
- **Who (Đối tượng):** Sinh viên đại học, cao đẳng (đặc biệt là sinh viên năm 1-2 chưa quen với phương pháp tự học tín chỉ, và sinh viên các năm cuối chịu áp lực đồ án/thực tập song song).
- **What (Vấn đề):** 
  - Quá tải thông tin do học cùng lúc 5–7 môn học, mỗi môn có nhiều bài tập lớn, bài tập nhóm, bài tập lab với các hạn chót rời rạc.
  - Không biết cách chia nhỏ đồ án thành các đầu việc cụ thể hàng ngày.
  - Khó kiểm soát điểm số thành phần và không biết mình cần đạt bao nhiêu điểm thi cuối kỳ để qua môn hoặc đạt học bổng.
  - Tự học đêm khuya gặp bài khó hoặc bug lập trình không có trợ giảng hay bạn bè giải đáp tức thì.
- **Where (Bối cảnh):** Môi trường đại học tín chỉ đòi hỏi 60% – 70% thời lượng là sinh viên phải tự học và nghiên cứu ngoài giờ lên lớp.
- **When (Thời điểm):** Cao điểm giữa kỳ và cuối kỳ khi deadline các môn dồn dập trong cùng một tuần ("bão deadline").
- **How (Hậu quả):** Rơi vào vòng lặp tiêu cực: *Trì hoãn (Procrastination) → Thức trắng đêm chạy deadline phút chót (Burnout) → Nộp bài kém chất lượng → Trễ hạn / Rớt môn → Căng thẳng tâm lý*.

#### Chân dung Người dùng Mục tiêu (User Persona)
```
┌────────────────────────────────────────────────────────────────────────┐
│ PERSONA: NGUYỄN MINH QUÂN — 20 TUỔI                                   │
│ Sinh viên Năm 2, Ngành Kỹ thuật Phần mềm / CNTT                        │
├────────────────────────────────────────────────────────────────────────┤
│ • Thói quen: Sử dụng Laptop để code/học tập, Smartphone để xem lịch.  │
│ • Tải học tập: 6 môn/kỳ (~18 tín chỉ), kèm đi làm thêm 3 buổi/tuần.   │
│ • Mục tiêu: Đạt GPA >= 3.2 để giữ học bổng, không nợ môn, nộp bài sớm.│
│ • Nỗi đau (Pain Points):                                              │
│   - Dùng nhiều app rời rạc (Google Calendar, Zalo Group, Notion, Note) │
│     dẫn đến sót bài tập trên LMS trường.                               │
│   - Nhìn bài tập lớn mông lung không biết bắt đầu làm từ đâu.         │
│   - Khi tự học lúc 23h gặp lỗi cú pháp hay lý thuyết khó không ai hỏi.│
│ • Kỳ vọng vào MentorAI:                                                │
│   - 1 nơi duy nhất mở ra là thấy ngay: Hôm nay phải làm gì?            │
│   - Nhắc nhở hạn nộp trước khi quá muộn.                               │
│   - AI giúp giải thích nhanh thắc mắc học tập và gợi ý lịch ôn thi.   │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 1.3. Bảng Tuyên ngôn Giá trị (Value Proposition Canvas)

| Thành phần | Phía Sinh viên (Customer Profile) | Phía MentorAI (Value Map) |
| :--- | :--- | :--- |
| **Nỗi đau (Pains) & Thuốc giảm đau (Pain Relievers)** | - Quên hạn nộp bài tập, đồ án.<br>- Không rõ cách tính điểm thành phần và mục tiêu điểm thi.<br>- Mất tập trung khi ngồi vào bàn học.<br>- Cô độc, bế tắc khi tự học bài khó lúc đêm khuya. | - **Trung tâm Deadline & Cảnh báo hạn chót:** Cảnh báo trước 24h & 3h, phân loại độ khẩn cấp (Overdue, Due Today, Due This Week).<br>- **GPA Calculator:** Tự động tính điểm tổng kết môn hệ 10 và quy đổi hệ 4 (A, B, C, D, F).<br>- **Focus Pomodoro Timer:** Đếm ngược 25/5 phút, gắn liền với task cụ thể.<br>- **AI Virtual Tutor 24/7:** Giải thích khái niệm, gỡ rối thuật toán, tóm tắt lý thuyết tức thì. |
| **Lợi ích kỳ vọng (Gains) & Yếu tố tạo lợi ích (Gain Creators)** | - Cải thiện điểm số GPA và nộp bài đúng hạn.<br>- Cân bằng giữa học tập, làm thêm và giải trí cá nhân.<br>- Rèn luyện tính kỷ luật học tập đều đặn mỗi ngày.<br>- Nắm rõ bức tranh tổng thể của cả học kỳ. | - **Student Focus Dashboard:** Hiển thị Streak ngày học, Up Next, Tỷ lệ hoàn thành nhiệm vụ.<br>- **AI Smart Schedule:** Tự động gợi ý lịch học trong tuần dựa trên các deadline còn tồn đọng.<br>- **Thời khóa biểu 3 ca (Sáng - Chiều - Tối):** Trực quan hóa lịch lên lớp và lịch tự học.<br>- **Bulk Operations:** Hoàn thành/Xóa hàng loạt task nhanh chóng chỉ với 1 click. |

---

## 2. Quản lý Phạm vi & Tinh giản Kiến trúc (Scope & Architecture Decisions)

### 2.1. Tinh giản Phạm vi (Cắt giảm những thành phần dư thừa)
Nhằm đảm bảo dự án được **hiện thực hóa 100% khả thi, đúng tiến độ 16 tuần của học kỳ KLTN (gồm 8 tuần Core MVP + 8 tuần UAT/Testing/Báo cáo của nhóm 2 sinh viên)**, hệ thống đã loại bỏ triệt để các thành phần dư thừa, không thiết thực:

1. **Loại bỏ hoàn toàn Phân hệ Giảng viên / Quản trị viên Khoa / Nhà trường:**
   - *Lý do:* Đề tài xác định trọng tâm là **Personal LMS (Hệ thống cá nhân cho sinh viên)**. Việc ôm đồm phân hệ Giảng viên (chấm bài, duyệt đề, tạo lớp) sẽ làm loãng nghiệp vụ cốt lõi, biến dự án thành một bản sao lỗi thời của LMS trường.
2. **Loại bỏ Message Broker RabbitMQ / Kafka:**
   - *Lý do:* Toàn bộ giao tiếp giữa các thành phần của hệ thống sinh viên hiện tại vận hành hoàn hảo qua API Gateway định tuyến HTTP REST và Server-Sent Events (SSE) cho phản hồi AI. Việc dựng thêm RabbitMQ chỉ để gửi thông báo hay log CRUD là "overengineering", gây tốn RAM khi chạy localhost và khó deploy lên các cloud hosting miễn phí/tiết kiệm của sinh viên.
3. **Loại bỏ `notification-analytics-service` riêng biệt:**
   - *Lý do:* Thống kê học tập (Dashboard stats, GPA, % hoàn thành) đã được xử lý tối ưu ngay trong `academic-task-service` với các câu truy vấn Prisma/SQL trực tiếp. Thông báo hạn chót được quản lý qua bảng dữ liệu quan hệ và cơ chế In-app Toast / Notification dropdown. Việc duy trì một service rỗng riêng chỉ gây phân mảnh tiến trình.
4. **Loại bỏ Cổng thanh toán (Payment Gateway) và Voice AI:**
   - *Lý do:* Hệ thống phục vụ học tập sinh viên phi thương mại, không thu phí dịch vụ. Voice AI không cần thiết cho việc quản lý bài tập và gây chậm trễ thời gian phát triển.

### 2.2. Kiến trúc Đích: Lean Polyglot Microservices
Hệ thống được thiết kế theo mô hình **dịch vụ tinh gọn gồm 4 thành phần chạy trên các cổng độc lập**:

```
                              ┌───────────────────────────────────┐
                              │          NGƯỜI DÙNG               │
                              │           Sinh viên               │
                              └─────────────────┬─────────────────┘
                                                │
                                                ▼
                        ┌───────────────────────────────────────────────┐
                        │              APPS / WEB (SPA)                 │
                        │       React 18 + Vite + TailwindCSS v4        │
                        │        Zustand + Lucide Icons (Port 3000)     │
                        └───────────────────────┬───────────────────────┘
                                                │ HTTPS / REST (JSON)
                                                ▼
                        ┌───────────────────────────────────────────────┐
                        │             SERVICES / API-GATEWAY            │
                        │   Express.js Proxy, Helmet, CORS, Rate Limit  │
                        │                 (Port 8000)                   │
                        └───────┬───────────────┼───────────────┬───────┘
                                │               │               │
            ┌───────────────────┘               │               └───────────────────┐
            │ Proxy /api/v1/auth/*              │ Proxy /api/v1/academic/*          │ Proxy /api/v1/ai/*
            ▼                                   ▼                                   ▼
┌───────────────────────┐           ┌───────────────────────┐           ┌───────────────────────┐
│   AUTH-USER-SERVICE   │           │ ACADEMIC-TASK-SERVICE │           │ AI-ASSISTANT-SERVICE  │
│ Node.js, Express, JWT │           │ Node.js, Express,     │           │ Node.js, Express,     │
│ Bcrypt, TokenRotation │           │ Prisma, Joi, GPA Calc │           │ Mongoose, OpenAI SDK  │
│      (Port 8001)      │           │      (Port 8002)      │           │      (Port 8003)      │
└───────────┬───────────┘           └───────────┬───────────┘           └───────────┬───────────┘
            │                                   │                                   │
            └─────────────────┬─────────────────┘                                   │
                              │ Prisma ORM (SQL)                                    │ Mongoose (ODM)
                              ▼                                                     ▼
                  ┌───────────────────────┐                             ┌───────────────────────┐
                  │ POSTGRESQL DATABASE   │                             │   MONGODB DATABASE    │
                  │  Neon Cloud Serverless│                             │ Local / Atlas Cloud   │
                  │  (Dữ liệu nghiệp vụ)  │                             │  (Hội thoại AI & Log) │
                  └───────────────────────┘                             └───────────────────────┘
```

---

## 3. Đặc tả Yêu cầu Nghiệp vụ Chi tiết (PRD - Product Requirements)

### 3.1. Phân loại Tính năng theo Mô hình MoSCoW

| Nhóm | Mã FR | Tên Chức năng Nghiệp vụ | Mô tả Chi tiết |
| :---: | :---: | :--- | :--- |
| **MUST HAVE**<br>*(Bắt buộc phải có để đạt chuẩn KLTN)* | **FR1** | **Xác thực & Hồ sơ Sinh viên** | Đăng ký, đăng nhập JWT, Token Rotation (Access 15m / Refresh 7d với `JWT_REFRESH_SECRET` tách biệt & kiểm tra token type), cập nhật hồ sơ (MSSV, chuyên ngành, niên khóa, mục tiêu GPA), đổi mật khẩu. |
| | **FR2** | **Quản lý Môn học & Điểm số** | CRUD môn học, số tín chỉ, mã màu đại diện, phòng học, giảng viên. Nhập điểm thành phần (chuyên cần, bài tập, giữa kỳ, cuối kỳ) và tự động tính GPA môn, GPA học kỳ (hệ 10 & hệ 4). |
| | **FR3** | **Quản lý Kế hoạch & Thời khóa biểu** | Tạo kế hoạch học tập theo kỳ, xếp môn vào kỳ. Thời khóa biểu trực quan 3 ca (Sáng - Chiều - Tối) và Calendar View hiển thị bài tập/lịch học theo ngày/tuần. |
| | **FR4** | **Quản lý Nhiệm vụ & Deadline** | CRUD bài tập, đồ án; gắn môn học; hạn nộp; mức độ ưu tiên (Low, Medium, High, Urgent); trạng thái (Todo, In Progress, Completed); lọc thông minh; thao tác hàng loạt (`PATCH /bulk/status`, `DELETE /bulk`). |
| | **FR5** | **Trợ lý AI Virtual Tutor (OpenAI & Gemini)** | Chatbot học thuật 24/7 (hỏi đáp kiến thức, giải thích code, tóm tắt bài giảng), phân biệt ngữ cảnh (môn/task), lưu lịch sử chat trên MongoDB / LRU Cache bộ nhớ đệm an toàn, giới hạn 50 tin nhắn/ngày. Hỗ trợ cả OpenAI `gpt-4o-mini` và Google Gemini `gemini-2.0-flash`. |
| | **FR6** | **Student Focus Dashboard** | Bảng điều khiển trung tâm: Widget KPI (Tổng môn, task chưa xong, % hoàn thành), chuỗi ngày học (Streak), danh sách việc cần làm gấp (Up Next). |
| **SHOULD HAVE**<br>*(Nên có — Nâng cao chất lượng đồ án)* | **FR7** | **AI Gợi ý Lịch học (Smart Schedule)** | Phân tích danh sách bài tập tồn đọng, deadline sắp tới và ca học trống để AI đề xuất lịch học chi tiết trong tuần. Cung cấp nút 1-click "Áp dụng lịch" vào hệ thống. |
| | **FR8** | **Phiên học tập Pomodoro (Focus Session)** | Bộ đếm Pomodoro 25/5 phút gắn với môn học/task, ghi nhận tổng thời gian học thực tế (Actual Study Hours), tạo study log và đồng bộ vào `user_statistics`. |
| | **FR9** | **Trung tâm Cảnh báo Deadline (In-app Alerts)** | Chuông thông báo, badge đỏ hiển thị số task sắp hết hạn (trước 24h và trước 3h), danh sách cảnh báo task quá hạn (Overdue), hỗ trợ đồng bộ theo lô (`POST /notifications/sync`). |
| | **FR10**| **Lời khuyên cá nhân hóa từ AI** | AI tự động phân tích tỷ lệ hoàn thành bài tập và GPA hiện tại để đưa ra gợi ý cải thiện phương pháp học. |
| **COULD HAVE**<br>*(Tính năng mở rộng nếu còn thời gian)* | **FR11**| **Chế độ Giao diện Tối (Dark Mode)** | Tùy chọn chuyển đổi Dark/Light theme bảo vệ mắt khi học đêm. |
| | **FR12**| **Xuất Thời khóa biểu sang iCal / Google Calendar** | Cho phép tải file `.ics` để đồng bộ lịch học vào điện thoại. |
| **WON'T HAVE**<br>*(Loại bỏ khỏi phạm vi đồ án)* | — | **Phân hệ Giảng viên / Quản trị trường** | Giữ trọn vẹn bản sắc Personal LMS cho sinh viên. |
| | — | **RabbitMQ Message Broker** | Dùng REST API & SSE đồng bộ, gọn nhẹ. |
| | — | **Cổng thanh toán & Voice AI** | Tránh lãng phí tài nguyên và rủi ro trễ tiến độ. |

---

### 3.2. Đặc tả Chi tiết 8 Phân hệ Nghiệp vụ Cốt lõi

```mermaid
graph TD
    subgraph SinhVien [Không gian Sinh viên Học tập]
        A[1. Auth & Profile] --> B[2. Quản lý Môn học & Điểm GPA]
        B --> C[3. Kế hoạch & Thời khóa biểu]
        C --> D[4. Nhiệm vụ & Deadline Hub]
        D --> E[5. Pomodoro Focus Session]
        D --> F[6. Trợ lý AI & Smart Schedule]
        D --> G[7. Cảnh báo Deadline]
        B & D & E & G --> H[8. Student Focus Dashboard]
    end
```

---

#### PHÂN HỆ 1: QUẢN LÝ XÁC THỰC & HỒ SƠ SINH VIÊN (AUTH & PROFILE)
- **Mục tiêu:** Cung cấp định danh an toàn, bảo vệ dữ liệu học tập cá nhân của từng sinh viên.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Đăng ký tài khoản:** Email phải đúng định dạng, mật khẩu tối thiểu 8 ký tự chứa chữ và số. Mật khẩu lưu trữ bắt buộc mã hóa bằng `bcryptjs` (salt rounds = 12).
  2. **Phiên làm việc & Token Rotation:**
     - Access Token có thời hạn ngắn (15 phút) mang theo `user_id`, `email`, và trường `type = 'access'`.
     - Refresh Token có thời hạn dài (7 ngày) mang theo `user_id` và trường `type = 'refresh'`, được mã hóa bằng khóa bí mật riêng biệt `JWT_REFRESH_SECRET` và lưu an toàn trong cơ sở dữ liệu (`refresh_tokens`). Cơ chế này ngăn chặn triệt để lỗ hổng tráo đổi token (Token Confusion Attack).
     - Khi Access Token hết hạn, Axios Interceptor trên Frontend tự động gọi `/api/v1/auth/refresh-token` để lấy cặp token mới mà không làm văng người dùng về trang Đăng nhập.
  3. **Hồ sơ sinh viên:** Cho phép lưu thông tin cá nhân bổ trợ học tập: Mã số sinh viên (MSSV), Chuyên ngành, Niên khóa (Khóa 2022-2026), và Mục tiêu GPA chung cả năm (hệ 4.0).
  4. **Kiểm thử nhanh (Quick-fill Demo):** Cung cấp sẵn nút điền tài khoản mẫu trên giao diện đăng nhập để thuận tiện cho việc chấm demo đồ án.

---

#### PHÂN HỆ 2: QUẢN LÝ MÔN HỌC & ĐIỂM SỐ (SUBJECTS & GPA CALCULATION)
- **Mục tiêu:** Giúp sinh viên quản lý toàn bộ các môn học theo từng kỳ, theo dõi điểm số thành phần và dự báo điểm tổng kết.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Thông tin Môn học:**
     - Tên môn học, Mã môn học (ví dụ: `SE301`, `CS102`).
     - Số tín chỉ (Credit hours): Từ 1 đến 10 tín chỉ (mặc định là 3).
     - Giảng viên phụ trách, Phòng học / Link học trực tuyến.
     - Mã màu nhận diện (Color Code): Chọn từ bảng màu Serene Slate (`#3B82F6`, `#10B981`, `#F59E0B`, `#8B5CF6`, `#EC4899`) để đồng bộ màu sắc thẻ môn học, thời khóa biểu và task.
     - Mục tiêu điểm số: Điểm chữ mong muốn đạt được (`A`, `B+`, `B`, `C+`, `C`).
  2. **Quản lý Điểm thành phần:**
     - Cho phép sinh viên nhập các cột điểm theo đúng quy chế đào tạo tín chỉ:
       + Điểm Chuyên cần / Đánh giá thường xuyên (Trọng số thông thường 10% - 20%).
       + Điểm Bài tập thực hành / Tiểu luận / Lab (Trọng số 20% - 30%).
       + Điểm Kiểm tra Giữa kỳ (Trọng số 20% - 30%).
       + Điểm Thi Kết thúc học phần / Đồ án Cuối kỳ (Trọng số 40% - 50%).
     - Tổng trọng số của các cột điểm luôn bằng 100%.
  3. **Công thức Tính điểm & Quy đổi GPA:**
     - **Điểm tổng kết môn (Hệ 10):**
       $$\text{Grade}_{10} = \sum (\text{Điểm thành phần}_i \times \text{Hệ số}_i)$$
     - **Quy đổi sang Thang điểm Chữ & Thang điểm 4 (Chuẩn tín chỉ Bộ GD&ĐT):**
       - $8.5 - 10.0 \rightarrow \text{Điểm A} \rightarrow 4.0$ (Xuất sắc)
       - $8.0 - 8.4 \rightarrow \text{Điểm B+} \rightarrow 3.5$ (Giỏi)
       - $7.0 - 7.9 \rightarrow \text{Điểm B} \rightarrow 3.0$ (Khá)
       - $6.5 - 6.9 \rightarrow \text{Điểm C+} \rightarrow 2.5$ (Trung bình khá)
       - $5.5 - 6.4 \rightarrow \text{Điểm C} \rightarrow 2.0$ (Trung bình)
       - $5.0 - 5.4 \rightarrow \text{Điểm D+} \rightarrow 1.5$ (Trung bình yếu)
       - $4.0 - 4.9 \rightarrow \text{Điểm D} \rightarrow 1.0$ (Yếu - Đạt)
       - $< 4.0 \rightarrow \text{Điểm F} \rightarrow 0.0$ (Rớt môn - Cảnh báo đỏ)
     - **Tính GPA Học kỳ:**
       $$\text{GPA} = \frac{\sum (\text{Điểm hệ 4}_j \times \text{Số tín chỉ}_j)}{\sum \text{Số tín chỉ}_j}$$
  4. **Bảo toàn dữ liệu (Soft Delete):** Khi xóa môn học, hệ thống chỉ cập nhật trường `deleted_at = NOW()` để không làm mất lịch sử các task đã hoàn thành liên quan đến môn đó.

---

#### PHÂN HỆ 3: KẾ HOẠCH HỌC TẬP & THỜI KHÓA BIỂU (STUDY PLAN & TIMETABLE)
- **Mục tiêu:** Quy hoạch thời gian biểu, phân bổ môn học theo từng kỳ và trực quan hóa thời gian lên lớp.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Kế hoạch Học tập (Study Plan):**
     - Sinh viên tạo kế hoạch theo kỳ (ví dụ: *"Học kỳ 1 (2026-2027)"*, *"Ôn thi Khóa luận Tốt nghiệp"*).
     - Thuộc tính: Tiêu đề, Ngày bắt đầu, Ngày kết thúc, Trạng thái (`active`, `completed`, `cancelled`).
     - Liên kết n-n với các môn học tham gia trong kỳ qua bảng `plan_subjects`.
  2. **Thời khóa biểu 3 Ca / Ngày (Timetable View):**
     - Hiển thị lưới thời khóa biểu từ Thứ 2 đến Chủ nhật, chia rõ 3 khung giờ học tập phổ biến của sinh viên Việt Nam:
       - **Ca Sáng:** 06:00 – 12:00 (Tiết 1 – 6)
       - **Ca Chiều:** 12:00 – 17:00 (Tiết 7 – 12)
       - **Ca Tối:** 17:00 – 22:00 (Học phụ đạo / Ca tối / Tự học)
     - Giúp sinh viên nhìn rõ các ca trống trong tuần để bố trí lịch tự học hoặc làm thêm.
  3. **Lịch trực quan (Calendar View):**
     - Hỗ trợ xem dạng Tháng (Month) và Tuần (Week).
     - Hiển thị trực quan các đầu việc, bài tập cần nộp vào từng ô ngày với màu sắc đại diện của môn học tương ứng. Click vào ô ngày để xem chi tiết danh sách task cần hoàn thành.

---

#### PHÂN HỆ 4: QUẢN LÝ NHIỆM VỤ, BÀI TẬP & DEADLINE (TASK & DEADLINE HUB)
- **Mục tiêu:** Trung tâm điều hành công việc học tập hàng ngày của sinh viên, triệt tiêu tình trạng quên bài hay trễ hạn.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Cấu trúc Nhiệm vụ (Task):**
     - Tiêu đề đầu việc (ví dụ: *"Nộp Slide thuyết trình Chương 3"*, *"Làm bài tập lớn SQL"*).
     - Thuộc môn học nào (bắt buộc liên kết với 1 môn học đang active).
     - Thuộc kế hoạch nào (tùy chọn liên kết với Study Plan).
     - Hạn chót hoàn thành (`due_date` kèm ngày và giờ).
     - Mức độ ưu tiên (`priority`):
       - `Low`: Việc đọc tài liệu, chuẩn bị trước.
       - `Medium`: Bài tập về nhà thông thường.
       - `High`: Bài tập chiếm 20-30% điểm số, bài tập nhóm.
       - `Urgent`: Đồ án cuối kỳ, ôn thi kết thúc môn.
     - Trạng thái (`status`): `Todo` (Chưa làm) $\rightarrow$ `In Progress` (Đang làm) $\rightarrow$ `Completed` (Đã hoàn thành).
  2. **Bộ lọc Thông minh & Phân loại Khẩn cấp:**
     - Bộ lọc theo: Trạng thái (All / Active / Completed), Môn học, Mức độ ưu tiên.
     - Tự động gắn nhãn mức độ khẩn cấp (Urgency Badge):
       - `Overdue` (Quá hạn - Màu đỏ thẫm): $due\_date < now$ và status != Completed.
       - `Due Today` (Hạn hôm nay - Màu cam nổi bật).
       - `Due This Week` (Hạn trong 7 ngày tới - Màu vàng).
       - `Later` (Còn trên 7 ngày - Màu xám dịu).
  3. **Tương tác 1-Click & Thao tác Hàng loạt (Bulk Actions):**
     - Checkbox 1 chạm tại mọi màn hình (Dashboard, Task list, Detail môn) để toggle hoàn thành task.
     - Cho phép chọn nhiều task bằng checkbox để:
       - **Hoàn thành / cập nhật trạng thái hàng loạt (`PATCH /api/v1/academic/tasks/bulk/status`):** Tiện lợi khi sinh viên vừa nộp bài nhóm cả đợt hoặc đổi trạng thái đồng loạt.
       - **Xóa hàng loạt (`DELETE /api/v1/academic/tasks/bulk`):** Dọn dẹp nhanh các task nháp hoặc hủy bỏ theo danh sách ID.

---

#### PHÂN HỆ 5: PHIÊN HỌC TẬP TẬP TRUNG POMODORO (FOCUS STUDY SESSION)
- **Mục tiêu:** Giúp sinh viên vượt qua sự trì hoãn, tập trung cao độ và đo lường thời gian tự học thực tế.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Quy chuẩn Pomodoro:**
     - Mặc định phiên học 25 phút tập trung + 5 phút nghỉ ngắn; sau 4 phiên sẽ có 1 phiên nghỉ dài 15-20 phút.
     - Cho phép sinh viên tùy chỉnh thời lượng (ví dụ: 45 phút học / 10 phút nghỉ cho các môn lập trình/toán).
  2. **Liên kết Ngữ cảnh Học tập:**
     - Trước khi bấm bắt đầu (Start Session), sinh viên chọn Môn học và Task cụ thể đang làm.
     - Khi đồng hồ chạy: Giao diện chuyển sang chế độ tập trung (Focus Mode) giảm tối đa xao nhãng.
  3. **Ghi nhận Dữ liệu Học tập (Study Log):**
     - Khi kết thúc phiên (End Session), hệ thống lưu lại: Thời gian bắt đầu, thời gian kết thúc, thời lượng thực tế (phút), ghi chú nội dung đã học.
     - Dữ liệu này tự động tích lũy vào chỉ số **"Tổng giờ học trong tuần"** và duy trì **"Chuỗi ngày học tập (Streak)"** trên Dashboard.

---

#### PHÂN HỆ 6: TRỢ LÝ HỌC THUẬT AI (MENTORAI VIRTUAL TUTOR & SMART SCHEDULE)
- **Mục tiêu:** Đóng vai trò là gia sư/trợ giảng học thuật 24/7 đồng hành cùng sinh viên, giải quyết bài toán tự học bế tắc và lập kế hoạch tự động.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Khả năng Giải đáp Học thuật 24/7 (Academic Q&A):**
     - Sinh viên có thể tạo nhiều cuộc hội thoại (Conversations) theo từng chủ đề học tập.
     - Hỗ trợ gán ngữ cảnh hội thoại: Hỏi chung (`general`), theo môn học (`subject`), hoặc theo bài tập cụ thể (`task`).
     - AI được cung cấp System Prompt sư phạm chuẩn mực: Giải thích từ gốc rễ, chia nhỏ các bước giải quyết, đưa ra ví dụ minh họa bằng code/bài toán, tuyệt đối không làm hộ bài tập gian lận thi cử.
     - Phản hồi hỗ trợ định dạng Markdown, toán học LaTeX và tô màu cú pháp mã nguồn (Syntax Highlighting).
  2. **AI Gợi ý Lịch học Thông minh (AI Smart Schedule - Tính năng Đột phá):**
     - Khi sinh viên bấm nút **"Gợi ý lịch học tuần này"**:
       + Hệ thống tự động thu thập: Danh sách các task chưa hoàn thành, hạn nộp gần nhất, độ ưu tiên, số tín chỉ của từng môn học, và các ca học trống trong thời khóa biểu tuần.
       + Gửi dữ liệu có cấu trúc sang AI với Prompt chuyên biệt yêu cầu phân bổ lịch tự học tối ưu theo từng ngày trong tuần.
       + AI trả về lịch biểu gợi ý dưới dạng JSON (Ví dụ: *Thứ 3 ca tối (19h-21h): Ôn tập 2 chương Cơ sở dữ liệu; Thứ 4 ca chiều (14h-16h): Làm bài tập thực hành Mạng máy tính*).
     - **Áp dụng Lịch tự động (1-Click Apply):** Sinh viên có thể bấm "Chấp nhận & Áp dụng", hệ thống sẽ tự động tạo các task hoặc study session tương ứng vào lịch của sinh viên.
  3. **Lời khuyên Học tập Cá nhân hóa (Personalized Study Advice):**
     - AI phân tích dữ liệu tổng thể: Điểm số hiện tại của các môn, tỷ lệ task trễ hạn, tổng số giờ đã học trong tuần để đưa ra nhận xét:
       - Cảnh báo: *"Môn Cấu trúc dữ liệu của bạn sắp thi giữa kỳ nhưng tỷ lệ hoàn thành bài tập mới đạt 35%, bạn nên dành thêm 2 ca học tối nay để ôn tập!"*
       - Khích lệ: *"Bạn đã duy trì Streak học tập 5 ngày liên tục, hãy tiếp tục phát huy!"*
  4. **Kiểm soát Chi phí, Đa dạng Nhà cung cấp & Bảo vệ Bộ nhớ:**
     - Hỗ trợ đa dạng nhà cung cấp mô hình ngôn ngữ lớn (LLM):
       - **OpenAI:** Mô hình `gpt-4o-mini` tốc độ cao, chi phí tối ưu.
       - **Google Gemini (Khuyến nghị cho sinh viên):** Mô hình `gemini-2.0-flash` hoàn toàn miễn phí thông qua endpoint OpenAI-compatible (`baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/'`).
     - Áp dụng hạn mức cứng: Tối đa **50 tin nhắn / sinh viên / ngày** để đảm bảo ngân sách API không bị vượt ngưỡng.
     - Cơ chế lưu trữ phân tầng: Lưu trữ toàn bộ lịch sử trò chuyện và số lượng token tiêu thụ (`totalTokensUsed`) vào cơ sở dữ liệu MongoDB Atlas; đồng thời trang bị bộ đệm **LRU Cache bounded với TTL (tối đa 500 conversations, tự động giải phóng sau 2 giờ)** cho chế độ in-memory fallback, ngăn ngừa hoàn toàn nguy cơ tràn bộ nhớ RAM (OOM leak).

---

#### PHÂN HỆ 7: TRUNG TÂM CẢNH BÁO & NHẮC NHỞ DEADLINE (NOTIFICATIONS & ALERTS)
- **Mục tiêu:** Đảm bảo sinh viên luôn được cảnh báo trước các mốc thời gian quan trọng, không bao giờ bị bất ngờ vì quên bài.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Cơ chế Quét & Tạo Thông báo Tự động (Batch Deadline Scanner):**
     - Hệ thống định kỳ chạy tác vụ ngầm kiểm tra hạn chót của tất cả các bài tập chưa hoàn thành theo cơ chế truy vấn hàng loạt song song (`Promise.all`), tuyệt đối không gây nghẽn hiệu năng N+1 queries.
     - Cung cấp endpoint đồng bộ chủ động theo lô: `POST /api/v1/academic/notifications/sync` kích hoạt kiểm tra và tạo thông báo ngay lập tức.
     - **Mốc cảnh báo 1:** Cảnh báo trước **24 giờ** tính đến thời điểm deadline (*"Bài tập [Tên bài] môn [Tên môn] sẽ đến hạn trong 24 giờ nữa"*).
     - **Mốc cảnh báo 2:** Cảnh báo khẩn cấp trước **3 giờ** tính đến deadline (*"KHẨN CẤP: Chỉ còn 3 giờ để hoàn thành [Tên bài]"*).
     - **Cảnh báo quá hạn:** Khi task đã qua deadline mà trạng thái vẫn chưa `Completed`.
  2. **Hiển thị In-app Notification Dropdown:**
     - Icon chuông thông báo trên Header của giao diện kèm hiệu ứng chuông rung khi có tin mới.
     - Badge đỏ hiển thị số lượng thông báo chưa đọc.
     - Dropdown cho phép xem danh sách thông báo mới nhất, click để chuyển nhanh đến chi tiết task, nút "Đánh dấu đã đọc từng thông báo" và nút "Đánh dấu tất cả đã đọc" (`PATCH /read-all`).

---

#### PHÂN HỆ 8: BẢNG ĐIỀU KHIỂN HỌC TẬP TOÀN DIỆN (STUDENT FOCUS DASHBOARD)
- **Mục tiêu:** Cung cấp bức tranh toàn cảnh về tình hình học tập ngay khi sinh viên đăng nhập vào hệ thống.
- **Quy tắc nghiệp vụ (Business Rules):**
  1. **Chỉ số Hiệu suất Học tập (Academic KPIs):**
     - **Tổng số môn học đang theo học:** Đếm số môn đang active trong kỳ.
     - **Tỷ lệ hoàn thành nhiệm vụ (% Progress):** $(\text{Số task đã xong} / \text{Tổng số task}) \times 100\%$.
     - **Chuỗi ngày học tập (Study Streak):** Đếm số ngày liên tiếp sinh viên có hoàn thành ít nhất 1 task hoặc thực hiện ít nhất 1 phiên Pomodoro. Nếu bỏ lỡ 1 ngày, streak sẽ reset về 0.
     - **Dự báo GPA:** Hiển thị điểm trung bình tích lũy dự kiến của các môn học hiện tại.
  2. **Khu vực Nhiệm vụ Khẩn cấp (Up Next Section):**
     - Tự động liệt kê top 3–5 nhiệm vụ có hạn nộp gần nhất cần hoàn thành gấp, kèm badge cảnh báo và checkbox hoàn thành nhanh.
  3. **Chuyển đổi Linh hoạt các Chế độ Xem (View Switcher):**
     - **Today View:** Tập trung toàn bộ vào các việc cần làm trong ngày hôm nay.
     - **Dashboard View:** Tổng quan các biểu đồ tiến độ môn học, tỷ lệ điểm số.
     - **Timetable View:** Lịch học theo 3 ca tuần.

---

## 4. Thiết kế Cơ sở Dữ liệu Toàn diện (Database Design)

Hệ thống kết hợp tối ưu giữa **PostgreSQL** (Dữ liệu quan hệ, đòi hỏi tính toàn vẹn và ràng buộc nghiệp vụ chặt chẽ) và **MongoDB** (Dữ liệu tài liệu phi cấu trúc, phù hợp lưu trữ lịch sử hội thoại chat AI linh hoạt).

### 4.1. Sơ đồ Thực thể Liên kết ERD (PostgreSQL)

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "sở hữu"
    users ||--o{ subjects : "quản lý"
    users ||--o{ study_plans : "lập kế hoạch"
    users ||--o{ tasks : "phân công"
    users ||--o{ study_sessions : "thực hiện"
    users ||--o{ notifications : "nhận"
    users ||--o{ user_statistics : "ghi nhận thống kê"
    
    subjects ||--o{ plan_subjects : "thuộc về"
    study_plans ||--o{ plan_subjects : "chứa"
    
    subjects ||--o{ subject_grades : "có bảng điểm"
    subjects ||--o{ tasks : "chứa các đầu việc"
    subjects ||--o{ study_sessions : "học môn"
    
    study_plans ||--o{ tasks : "quy định lịch"
    tasks ||--o{ study_sessions : "tập trung làm"
    tasks ||--o{ notifications : "phát sinh cảnh báo"

    users {
        BIGINT id PK "Khóa chính tự tăng"
        VARCHAR username "Tên tài khoản (Unique)"
        VARCHAR email "Email sinh viên (Unique)"
        VARCHAR password_hash "Mật khẩu mã hóa bcrypt"
        VARCHAR full_name "Họ và tên sinh viên"
        VARCHAR student_code "Mã số sinh viên (MSSV)"
        VARCHAR major "Chuyên ngành đào tạo"
        VARCHAR academic_year "Niên khóa (VD: 2023-2027)"
        DECIMAL target_gpa "Mục tiêu GPA (VD: 3.50)"
        VARCHAR avatar_url "Đường dẫn ảnh đại diện"
        TIMESTAMPTZ created_at "Thời điểm tạo"
        TIMESTAMPTZ updated_at "Thời điểm sửa"
        TIMESTAMPTZ deleted_at "Xóa mềm (Soft delete)"
    }

    refresh_tokens {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        VARCHAR token "Chuỗi refresh token (Unique)"
        TIMESTAMPTZ expires_at "Thời điểm hết hạn (7 ngày)"
        TIMESTAMPTZ created_at "Thời điểm cấp"
    }

    subjects {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        VARCHAR code "Mã môn học (VD: CS101)"
        VARCHAR name "Tên môn học (VD: Cơ sở dữ liệu)"
        TEXT description "Mô tả / Đề cương tóm tắt"
        INT credit_hours "Số tín chỉ (1 - 10)"
        VARCHAR target_grade "Điểm mong muốn (A, B+, B...)"
        VARCHAR color_code "Mã màu HEX nhận diện (#3B82F6...)"
        VARCHAR lecturer_name "Tên giảng viên"
        VARCHAR classroom "Phòng học / Link online"
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at "Xóa mềm"
    }

    subject_grades {
        BIGINT id PK
        BIGINT subject_id FK "Tham chiếu subjects.id"
        VARCHAR component_name "Tên cột điểm (Chuyên cần, GK, CK...)"
        DECIMAL weight "Trọng số phần trăm (VD: 0.20 = 20%)"
        DECIMAL score "Điểm số đạt được (Hệ 10: 0.0 - 10.0)"
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
    }

    study_plans {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        VARCHAR title "Tên kế hoạch (VD: Học kỳ 1 2026-2027)"
        TEXT description "Mục tiêu kế hoạch"
        TIMESTAMPTZ start_date "Ngày bắt đầu kỳ"
        TIMESTAMPTZ end_date "Ngày kết thúc kỳ"
        VARCHAR status "Trạng thái: active, completed, cancelled"
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
    }

    plan_subjects {
        BIGINT plan_id PK,FK "Tham chiếu study_plans.id"
        BIGINT subject_id PK,FK "Tham chiếu subjects.id"
        TIMESTAMPTZ created_at
    }

    tasks {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        BIGINT subject_id FK "Tham chiếu subjects.id"
        BIGINT plan_id FK "Tham chiếu study_plans.id (Nullable)"
        VARCHAR title "Tiêu đề nhiệm vụ / bài tập"
        TEXT description "Chi tiết yêu cầu đề bài"
        TIMESTAMPTZ due_date "Hạn chót nộp bài"
        VARCHAR priority "Độ ưu tiên: Low, Medium, High, Urgent"
        VARCHAR status "Trạng thái: Todo, In Progress, Completed"
        TIMESTAMPTZ completed_at "Thời điểm đánh dấu xong"
        TIMESTAMPTZ created_at
        TIMESTAMPTZ updated_at
        TIMESTAMPTZ deleted_at
    }

    study_sessions {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        BIGINT subject_id FK "Tham chiếu subjects.id"
        BIGINT task_id FK "Tham chiếu tasks.id (Nullable)"
        INT duration_minutes "Thời lượng học tập thực tế (phút)"
        TEXT session_notes "Ghi chú nội dung đã hoàn thành"
        TIMESTAMPTZ start_time "Thời điểm bắt đầu"
        TIMESTAMPTZ end_time "Thời điểm kết thúc"
        TIMESTAMPTZ created_at
    }

    notifications {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        VARCHAR title "Tiêu đề thông báo"
        TEXT content "Nội dung cảnh báo hạn chót"
        VARCHAR type "Loại: deadline_24h, deadline_3h, overdue, system"
        BOOLEAN is_read "Đã đọc hay chưa (Mặc định: false)"
        TIMESTAMPTZ created_at
    }

    user_statistics {
        BIGINT id PK
        BIGINT user_id FK "Tham chiếu users.id"
        DATE report_date "Ngày báo cáo (Unique cùng user_id)"
        INT total_study_minutes "Tổng số phút học tập trong ngày"
        INT tasks_completed "Số nhiệm vụ đã hoàn thành"
        DECIMAL avg_focus_score "Điểm tập trung trung bình"
        TIMESTAMPTZ created_at
    }
```

---

### 4.2. Schema MongoDB (Hội thoại & Gợi ý Lịch học AI)

Dữ liệu trao đổi giữa sinh viên và Trợ lý AI được lưu trữ trong Database `mentorai_ai_db` tại collection `chat_conversations`:

```typescript
// Mongoose Document Schema: ChatConversation
{
  _id: ObjectId,                     // Khóa chính MongoDB
  userId: Number,                    // ID sinh viên (khớp với users.id từ PostgreSQL)
  sessionTitle: String,              // Tiêu đề hội thoại (VD: "Giải bài tập Đồ thị", "Lịch học tuần 4")
  contextType: 'general' | 'subject' | 'task' | 'schedule_generation', 
  contextId: Number,                 // ID môn học hoặc Task liên kết (nếu có)
  totalTokensUsed: Number,           // Tổng số token tích lũy của cuộc hội thoại
  isDeleted: Boolean,                // Đánh dấu xóa mềm cuộc trò chuyện
  createdAt: Date,
  updatedAt: Date,
  messages: [
    {
      sender: 'user' | 'ai' | 'system', // Bên gửi tin nhắn
      content: String,               // Nội dung tin nhắn (hỗ trợ định dạng Markdown / JSON)
      tokensUsed: Number,            // Số token tiêu thụ cho riêng tin nhắn này
      modelVersion: String,          // Tên mô hình AI xử lý (VD: 'gpt-4o-mini')
      suggestedSchedule: [           // Khối dữ liệu JSON đặc thù khi AI gợi ý lịch học
        {
          dayOfWeek: String,         // 'Monday', 'Tuesday'...
          timeSlot: String,          // 'Morning' (6-12h), 'Afternoon' (12-17h), 'Evening' (17-22h)
          subjectId: Number,
          subjectName: String,
          taskTitle: String,
          durationMinutes: Number
        }
      ],
      createdAt: Date
    }
  ]
}
```

- **Chỉ mục hiệu năng (Indexes):**
  - `{ userId: 1, updatedAt: -1 }`: Cho phép truy xuất tức thì danh sách các cuộc hội thoại gần nhất của sinh viên.
  - `{ userId: 1, createdAt: 1 }`: Đếm số lượt nhắn trong ngày để kiểm soát hạn ngạch (Quota $\le 50$ tin nhắn/ngày).

---

## 5. Đặc tả Giao diện Lập trình Ứng dụng (API Specifications)

Mọi request từ Client đều đi qua **API Gateway** (`http://localhost:8000/api/v1`) kèm HTTP Header:
`Authorization: Bearer <accessToken>`

### Bảng Tổng hợp Endpoints Toàn Hệ thống

| Phân hệ Nghiệp vụ | Method | Đường dẫn Endpoint | Quyền hạn | Mục đích Nghiệp vụ |
| :--- | :---: | :--- | :---: | :--- |
| **1. Auth & Profile** | `POST` | `/api/v1/auth/register` | Public | Đăng ký tài khoản sinh viên mới. |
| | `POST` | `/api/v1/auth/login` | Public | Đăng nhập hệ thống, cấp cặp Token (Access + Refresh). |
| | `POST` | `/api/v1/auth/refresh-token` | Public | Tự động cấp Access Token mới khi token cũ hết hạn (Token Rotation). |
| | `POST` | `/api/v1/auth/logout` | Authenticated | Đăng xuất, hủy Refresh Token trong cơ sở dữ liệu. |
| | `GET` | `/api/v1/auth/profile` | Authenticated | Lấy thông tin cá nhân sinh viên (MSSV, ngành, mục tiêu GPA). |
| | `PUT` | `/api/v1/auth/profile` | Authenticated | Cập nhật hồ sơ sinh viên và mục tiêu học tập. |
| | `PUT` | `/api/v1/auth/change-password` | Authenticated | Đổi mật khẩu tài khoản. |
| **2. Môn học & Điểm số** | `GET` | `/api/v1/academic/subjects` | Authenticated | Lấy danh sách tất cả môn học của sinh viên. |
| | `POST` | `/api/v1/academic/subjects` | Authenticated | Thêm môn học mới (mã môn, tên, tín chỉ, mã màu, giảng viên). |
| | `GET` | `/api/v1/academic/subjects/:id` | Authenticated | Xem chi tiết 1 môn học kèm danh sách task và bảng điểm. |
| | `PUT` | `/api/v1/academic/subjects/:id` | Authenticated | Cập nhật thông tin môn học. |
| | `DELETE`| `/api/v1/academic/subjects/:id` | Authenticated | Xóa mềm môn học (`deleted_at = NOW()`). |
| | `GET` | `/api/v1/academic/subjects/:id/grades`| Authenticated | Lấy danh sách các cột điểm thành phần của môn học. |
| | `POST` | `/api/v1/academic/subjects/:id/grades`| Authenticated | Nhập / cập nhật danh sách điểm thành phần (chuyên cần, giữa kỳ, cuối kỳ). |
| | `GET` | `/api/v1/academic/subjects/gpa/summary` | Authenticated | Lấy bảng tổng hợp GPA kỳ và dự báo điểm toàn khóa (hệ 10 & hệ 4). |
| **3. Kế hoạch & Lịch** | `GET` | `/api/v1/academic/plans` | Authenticated | Lấy danh sách kế hoạch học tập theo kỳ. |
| | `POST` | `/api/v1/academic/plans` | Authenticated | Tạo kế hoạch học tập mới và gắn môn học vào kỳ. |
| | `GET` | `/api/v1/academic/plans/:id` | Authenticated | Xem chi tiết kế hoạch học tập. |
| | `PUT` | `/api/v1/academic/plans/:id` | Authenticated | Chỉnh sửa kế hoạch học tập. |
| | `DELETE`| `/api/v1/academic/plans/:id` | Authenticated | Xóa kế hoạch học tập. |
| | `GET` | `/api/v1/academic/timetable` | Authenticated | Lấy dữ liệu thời khóa biểu tuần theo 3 ca (Sáng - Chiều - Tối). |
| | `GET` | `/api/v1/academic/tasks/calendar`| Authenticated | Lấy danh sách bài tập theo khoảng ngày (phục vụ Calendar View). |
| **4. Nhiệm vụ & Deadline**| `GET` | `/api/v1/academic/tasks` | Authenticated | Lấy danh sách task (hỗ trợ lọc theo môn, hạn chót, trạng thái, phân trang). |
| | `POST` | `/api/v1/academic/tasks` | Authenticated | Tạo bài tập/nhiệm vụ mới kèm hạn nộp và mức độ ưu tiên. |
| | `GET` | `/api/v1/academic/tasks/:id` | Authenticated | Xem chi tiết bài tập. |
| | `PUT` | `/api/v1/academic/tasks/:id` | Authenticated | Cập nhật thông tin bài tập. |
| | `PATCH`| `/api/v1/academic/tasks/:id/status`| Authenticated | Đổi nhanh trạng thái (Todo $\rightarrow$ In Progress $\rightarrow$ Completed). |
| | `DELETE`| `/api/v1/academic/tasks/:id` | Authenticated | Xóa nhiệm vụ. |
| | `PATCH`| `/api/v1/academic/tasks/bulk/status`| Authenticated | Cập nhật trạng thái hàng loạt nhiều task (`ids: [], status: string`). |
| | `DELETE`| `/api/v1/academic/tasks/bulk` | Authenticated | Xóa hàng loạt nhiều task (`ids: []`). |
| **5. Pomodoro Sessions** | `POST` | `/api/v1/academic/study-sessions/start`| Authenticated | Bắt đầu một phiên học tập tập trung (chọn môn/task). |
| | `PATCH`| `/api/v1/academic/study-sessions/:id/end`| Authenticated | Kết thúc phiên học, ghi nhận thời lượng thực tế và ghi chú. |
| | `GET` | `/api/v1/academic/study-sessions/history`| Authenticated | Lấy lịch sử các phiên học và tổng số giờ học theo tuần. |
| **6. Trợ lý AI & Schedule**| `GET` | `/api/v1/ai/conversations` | Authenticated | Lấy danh sách các cuộc hội thoại AI của sinh viên. |
| | `POST` | `/api/v1/ai/conversations` | Authenticated | Tạo phiên trò chuyện mới (gán context môn/task). |
| | `GET` | `/api/v1/ai/conversations/:id` | Authenticated | Xem lịch sử chi tiết tin nhắn trong một cuộc trò chuyện. |
| | `PATCH`| `/api/v1/ai/conversations/:id/title`| Authenticated | Đổi tên tiêu đề cuộc hội thoại. |
| | `DELETE`| `/api/v1/ai/conversations/:id` | Authenticated | Xóa cuộc hội thoại khỏi danh sách. |
| | `POST` | `/api/v1/ai/chat` | Authenticated | Gửi câu hỏi học thuật, nhận câu trả lời SSE Stream từ OpenAI `gpt-4o-mini` hoặc Gemini `gemini-2.0-flash`. |
| | `POST` | `/api/v1/ai/generate-schedule` | Authenticated | AI phân tích task tồn đọng và gợi ý lịch tự học tối ưu trong tuần (CSP + LLM). |
| | `POST` | `/api/v1/ai/apply-schedule` | Authenticated | Áp dụng lịch gợi ý từ AI vào hệ thống bài tập thực tế. |
| | `GET` | `/api/v1/ai/study-advice` | Authenticated | Nhận lời khuyên học tập cá nhân hóa dựa trên GPA và tiến độ task. |
| **7. Thông báo Cảnh báo** | `GET` | `/api/v1/notifications` | Authenticated | Lấy danh sách thông báo nhắc nhở hạn chót và số lượng chưa đọc. |
| | `POST` | `/api/v1/academic/notifications/sync`| Authenticated| Kích hoạt quét và đồng bộ thông báo hạn chót tức thì theo lô (Batch). |
| | `PATCH`| `/api/v1/notifications/:id/read` | Authenticated | Đánh dấu 1 thông báo là đã đọc. |
| | `PATCH`| `/api/v1/notifications/read-all` | Authenticated | Đánh dấu tất cả thông báo là đã đọc. |
| **8. Dashboard Stats** | `GET` | `/api/v1/academic/dashboard/stats`| Authenticated | Tổng hợp KPI: Tổng môn, task pending, % hoàn thành, streak, Up Next. |

---

## 6. Sơ đồ Tuần tự Nghiệp vụ Tiêu biểu (Sequence Diagrams)

### 6.1. Luồng Nhập Điểm Thành phần & Tự động Tính GPA
```mermaid
sequenceDiagram
    autonumber
    participant SV as Sinh viên
    participant Web as React SPA (SubjectDetailPage)
    participant GW as API Gateway :8000
    participant Acad as Academic Service :8002
    participant DB as Neon PostgreSQL

    SV->>Web: Nhập điểm Chuyên cần (10: 9.0), GK (30%: 7.5), CK (60%: 8.5)
    Web->>GW: POST /api/v1/academic/subjects/12/grades
    GW->>Acad: Proxy request (kèm JWT user_id)
    Acad->>DB: Kiểm tra quyền sở hữu môn học (user_id = 1)
    DB-->>Acad: Hợp lệ
    Acad->>DB: Lưu các bản ghi vào subject_grades
    Acad->>Acad: Tính điểm tổng kết: 9.0*0.1 + 7.5*0.3 + 8.5*0.6 = 8.25
    Acad->>Acad: Quy đổi: 8.25 thuộc khoảng [8.0 - 8.4] -> Điểm chữ B+ -> Điểm hệ 4 = 3.5
    Acad->>DB: Lấy tất cả môn học của sinh viên để tính GPA tích lũy
    DB-->>Acad: Danh sách môn + số tín chỉ + điểm hệ 4
    Acad->>Acad: Tính GPA kỳ = Tổng(Điểm hệ 4 * Tín chỉ) / Tổng tín chỉ
    Acad-->>GW: 200 OK { finalScore10: 8.25, letterGrade: "B+", gpa4: 3.5, semesterGpa: 3.42 }
    GW-->>Web: Trả về kết quả
    Web->>SV: Cập nhật giao diện: Badge B+, Điểm 3.5, Thanh tiến độ GPA tăng lên
```

---

### 6.2. Luồng AI Gợi ý Lịch học Thông minh (Smart Schedule Flow)
```mermaid
sequenceDiagram
    autonumber
    participant SV as Sinh viên
    participant Web as React SPA
    participant GW as API Gateway :8000
    participant AI as AI Assistant Service :8003
    participant Acad as Academic Service :8002
    participant OAI as OpenAI Platform (gpt-4o-mini)
    participant Mongo as MongoDB

    SV->>Web: Bấm nút "Gợi ý lịch học tuần này"
    Web->>GW: POST /api/v1/ai/generate-schedule
    GW->>AI: Proxy request
    AI->>Acad: Gọi nội bộ GET /api/v1/academic/tasks?status=Todo&due=this_week
    Acad-->>AI: Trả về 4 tasks gấp (Môn CSDL, Mạng MT, Web)
    AI->>Acad: Gọi nội bộ GET /api/v1/academic/timetable
    Acad-->>AI: Trả về các ca đã bận học trên trường
    AI->>AI: Lập Prompt: Yêu cầu xếp 4 task vào các ca trống còn lại
    AI->>OAI: POST /v1/chat/completions (model: gpt-4o-mini, json_response)
    OAI-->>AI: Trả về JSON lịch học tuần chi tiết
    AI->>Mongo: Lưu phiên gợi ý vào chat_conversations
    AI-->>GW: 200 OK { suggestedSchedule: [...] }
    GW-->>Web: Trả về lịch gợi ý
    Web->>SV: Hiển thị bảng lịch học đề xuất kèm nút "Áp dụng vào Lịch của tôi"
    SV->>Web: Bấm "Áp dụng lịch"
    Web->>GW: POST /api/v1/ai/apply-schedule
    GW->>Acad: Tạo lịch/task tương ứng
    Acad-->>Web: 200 OK (Thành công)
    Web->>SV: Thời khóa biểu và danh sách task tự động cập nhật
```

---

## 7. Phân công Công việc & Lộ trình Thực hiện (16 Tuần - 2 Thành viên)

### 7.1. Nguyên tắc Phân chia Nguồn lực
- **Thành viên A (Phan Viết Hiếu — Backend, Data & DevOps):** Chịu trách nhiệm kiến trúc cơ sở dữ liệu (PostgreSQL Neon / SSMS SQL Server + MongoDB), xây dựng API Gateway (Port 8000), triển khai logic nghiệp vụ tại các microservices (Auth Service - Port 8001, Academic Service - Port 8002, AI Assistant Service - Port 8003), tối ưu truy vấn, bảo mật IDOR, token rotation, cron notification, viết Unit Test Jest cho Core Domain và kịch bản deploy.
- **Thành viên B (Phạm Văn Khang — Frontend, UI/UX & Testing Lead):** Chịu trách nhiệm xây dựng ứng dụng web React 18 SPA (Port 3000) theo Design System Serene Slate (TailwindCSS v4), hoàn thiện toàn bộ các trang giao diện (Dashboard, Subjects, Tasks, Timetable, Focus Pomodoro, AI Chat, Notification Dropdown), tích hợp Axios client, quản lý state Zustand, tổ chức khảo sát UAT diện rộng (30-50 sinh viên đo chỉ số SUS) và chủ trì biên tập cuốn Báo cáo KLTN 5 chương, Slide thuyết trình và Video demo dự phòng.

---

### 7.2. Lộ trình 16 Tuần (8 Sprints x 2 Tuần: Tháng 08 – Tháng 11/2026)

Lộ trình được chia làm 2 Giai đoạn lớn:
- **Giai đoạn 1 (Tuần 1 - 8 / Tháng 08 - Tháng 09/2026):** Khởi động, Khảo sát, Setup, Kiến trúc & Hoàn thiện Core MVP (Auth, Môn học, Task, Study Plan, Calendar, GPA, Pomodoro, Notification). Đạt mốc **Alpha Release (27/09/2026)**.
- **Giai đoạn 2 (Tuần 9 - 16 / Tháng 10 - Tháng 11/2026):** AI Virtual Tutor (Streaming SSE), Smart Schedule CSP + LLM, Triển khai Cloud Staging/Production & Kịch bản SSMS SQL Server, Kiểm thử Unit Test Jest, Khảo sát UAT diện rộng (30-50 SV), Hoàn thiện Báo cáo KLTN 5 chương, Slide và **Bảo vệ chính thức cuối tháng 11/2026**.

```mermaid
gantt
    title Lộ trình 16 Tuần Thực hiện Khóa luận Tốt nghiệp MentorAI (Tháng 08 - Tháng 11/2026)
    dateFormat  YYYY-MM-DD
    axisFormat  Tuần %W

    section Tháng 08: Khởi động & Kiến trúc
    Sprint 1 (Tuần 1-2) - Khảo sát 4W1H, Persona, Đề cương KLTN       :done, s1, 2026-08-03, 14d
    Sprint 2 (Tuần 3-4) - First Commit (18/08), Monorepo, CSDL, Master Plan :done, s2, after s1, 14d

    section Tháng 09: Core MVP (Alpha)
    Sprint 3 (Tuần 5-6) - Auth Service JWT, API Gateway, Neon Postgres  :done, s3, after s2, 14d
    Sprint 4 (Tuần 7-8) - CRUD Môn & Task, GPA, Pomodoro, Alpha Release :done, s4, after s3, 14d

    section Tháng 10: Tích hợp AI & Hardening
    Sprint 5 (Tuần 9-10) - AI Tutor SSE, Cloud GPA, Pomodoro, Alerts    :done, s5, after s4, 14d
    Sprint 6 (Tuần 11-12) - AI Smart Schedule CSP, Unit Test, Hardening [HIỆN TẠI] :active, s6, after s5, 14d

    section Tháng 11: Production, UAT & Bảo vệ
    Sprint 7 (Tuần 13-14) - Deploy Cloud Production, Khảo sát UAT 30-50 SV :s7, after s6, 14d
    Sprint 8 (Tuần 15-16) - Đóng cuốn Báo cáo KLTN, Slide & BẢO VỆ CHÍNH THỨC :s8, after s7, 14d
```

| Tuần / Sprint | Trọng tâm Sprint (Sprint Goal) | Phân công Thành viên A (Backend & Data) | Phân công Thành viên B (Frontend & UX) | Sản phẩm bàn giao (Deliverable) | Trạng thái |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **Sprint 1**<br>*(Tuần 1-2: 03/08 - 16/08)* | Khảo sát & Phân tích Đề tài | - Phân tích bài toán 4W1H, họp định hướng GVHD.<br>- Khảo sát yêu cầu CSDL học vụ. | - Phân tích User Persona, khảo sát Notion/Todoist.<br>- Soạn thảo đề cương chi tiết nộp Khoa. | Đề cương KLTN chi tiết, biên bản họp GVHD. | ✅ Đã xong |
| **Sprint 2**<br>*(Tuần 3-4: 17/08 - 30/08)* | Thiết kế Kiến trúc & Setup Monorepo | - Thiết kế kiến trúc Lean Polyglot Microservices.<br>- Thiết kế Schema CSDL PostgreSQL & MongoDB. | - Khởi tạo Git repo (commit đầu 18/08).<br>- Dựng cây thư mục monorepo (commit 30/08). | Monorepo cấu hình chuẩn, Master Plan v1.0. | ✅ Đã xong |
| **Sprint 3**<br>*(Tuần 5-6: 31/08 - 13/09)* | Phát triển Auth & Academic Services | - API Auth (Register, Login, Token Rotation 15m/7d).<br>- API Gateway reverse proxy (port 8000).<br>- Migrate CSDL lên Neon Cloud (commit a71bce1). | - Khởi tạo React 18, Vite, Tailwind v4.<br>- LoginPage, RegisterPage, ProtectedRoute.<br>- Axios Interceptor xử lý tự động refresh token. | Đăng ký, đăng nhập full-stack chạy trên Cloud DB. | ✅ Đã xong |
| **Sprint 4**<br>*(Tuần 7-8: 14/09 - 27/09)* | Hoàn thiện Core CRUD, GPA & Review Code | - CRUD Môn học & Task, bộ lọc ưu tiên.<br>- API GPA Calculator (hệ 10 & 4), Pomodoro Timer.<br>- Fix bảo mật IDOR & Bulk Ops (commit 045bc20). | - SubjectsPage, TasksPage, StudyPlansPage, CalendarPage.<br>- Dashboard KPI widgets, chuông thông báo.<br>- Merge PR #1 UI (commit fa06b23). | **Milestone M1 (Alpha Release)**: Bộ CRUD hoàn chỉnh trên localhost & cloud DB. | ✅ Đã xong |
| **Sprint 5**<br>*(Tuần 9-10: 28/09 - 11/10)* | Trợ lý AI, Bảng điểm Cloud & Notification Center | - Tích hợp OpenAI SDK & Google Gemini endpoint.<br>- API bảng điểm Subject Grades, GPA Predictor.<br>- API Pomodoro Session & Deadline Alert scanner.<br>- Đóng gói commit `0b1c2e4` (11/10/2026). | - Giao diện AiChatPage (Virtual Tutor, Markdown render).<br>- Giao diện nhập điểm SubjectDetailPage.<br>- Component PomodoroModal & NotificationDropdown.<br>- Soạn thảo Chương 1 & 2 Báo cáo KLTN. | **Hoàn thành Sprint 5**: Trợ lý AI chạy mượt mà, bộ ba tính năng GPA - Pomodoro - Alert live trên Cloud DB. | ✅ Đã xong (100%) |
| **Sprint 6**<br>*(Tuần 11-12: 12/10 - 25/10)* | AI Smart Schedule, Token & Cache Hardening, Unit Test | - **Đã xong:** Tách `JWT_REFRESH_SECRET` & token type enforcement, LRUCache bounded TTL chống rò rỉ RAM AI, Batch scan `/notifications/sync`.<br>- **Đang làm:** Thuật toán CSP + LLM Wrapper cho Smart Schedule, kịch bản `sql_server_setup.sql`, 15 Unit Tests Jest (GPA & Auth). | - **Đã xong:** Tích hợp NotificationDropdown vào Header & hoàn thiện UI Pomodoro.<br>- **Đang làm:** Giao diện "Gợi ý lịch học tuần này" tại TimetableView + nút 1-click "Áp dụng lịch" vào Task.<br>- Viết Báo cáo KLTN Chương 3 (Phân tích thiết kế). | **Milestone M2 (Beta Release)**: Smart Schedule chạy ổn định, hệ thống gia cố bảo mật và bộ nhớ. | 🔨 Đang làm (Sprint hiện tại) |
| **Sprint 7**<br>*(Tuần 13-14: 26/10 - 08/11)* | Deploy Production & Khảo sát UAT (30-50 SV) | - Deploy Backend lên Render/Railway, MongoDB Atlas.<br>- Tối ưu Query Indexing, Response time API < 120ms.<br>- Fix bug kỹ thuật phát sinh từ UAT. | - Deploy Frontend lên Vercel.<br>- Phát động khảo sát UAT cho 30-50 sinh viên qua Google Forms.<br>- Xử lý số liệu SUS, viết Báo cáo Chương 5 Thực nghiệm. | **Milestone M3 (Production Release)**: Hệ thống live, dữ liệu khảo sát UAT định lượng. | 🔲 Kế hoạch |
| **Sprint 8**<br>*(Tuần 15-16: 09/11 - 28/11)* | Hoàn thiện Báo cáo, Đóng cuốn & BẢO VỆ KLTN | - Hoàn thiện Chương 4 Báo cáo KLTN (Kiến trúc & Cài đặt).<br>- Soạn tài liệu trả lời phản biện kỹ thuật.<br>- Chuẩn bị máy demo offline dự phòng. | - Hoàn thiện toàn bộ Báo cáo KLTN 5 chương (125 trang).<br>- In ấn đóng 3 cuốn bìa cứng mạ vàng nộp Khoa.<br>- Thiết kế Slide thuyết trình, Video demo Full HD dự phòng.<br>- Dry-run 3 lần & BẢO VỆ CHÍNH THỨC. | **Milestone M4 (Defense Final)**: Bảo vệ thành công xuất sắc Khóa luận Tốt nghiệp. | 🔲 Kế hoạch |

---

### 7.3. Các Hạng mục Chờ Xác nhận lại (Pending Confirmations Note)

> [!NOTE]
> Bảng này ghi nhận các điểm kỹ thuật và thủ tục học thuật đang được triển khai song song hoặc **chờ xác nhận chính thức** từ Giảng viên Hướng dẫn (GVHD) và Văn phòng Khoa:

| STT | Nội dung hạng mục | Tình trạng hiện tại của nhóm | Vấn đề cần xác nhận lại | Người chịu trách nhiệm theo dõi | Trạng thái ghi nhận |
|:---:|:---|:---|:---|:---:|:---:|
| **1** | **Cơ sở dữ liệu chính thức nộp chấm KLTN (SSMS vs PostgreSQL)** | Đang chạy PostgreSQL Neon Cloud cho bản Web online; đã chuẩn bị sẵn kịch bản script DDL `sql_server_setup.sql` cho Microsoft SQL Server. | Họp Tuần 11: GVHD đồng ý ưu tiên demo online PostgreSQL Neon Cloud, đồng thời chuẩn bị kịch bản `sql_server_setup.sql` dự phòng cho phòng máy Khoa. | Phan Viết Hiếu | ✅ Đã thông qua định hướng (Tiếp tục hoàn thiện script) |
| **2** | **Thuật toán cốt lõi Smart Schedule (CSP vs Genetic Algorithm)** | Nhóm xây dựng thuật toán Rule-based Constraint Satisfaction (CSP) lọc slot trống kết hợp LLM Wrapper làm Semantic Refiner. | GVHD đã duyệt tiếp cận CSP + LLM Wrapper nhằm đảm bảo tính tiền định (deterministic) và giải thích được (explainable). | Phan Viết Hiếu | ✅ Đã thông qua mô hình |
| **3** | **Kế hoạch tiếp cận mẫu khảo sát UAT (30-50 Sinh viên)** | Đã soạn kịch bản khảo sát và form đo chỉ số SUS (System Usability Scale). | Nhờ GVHD hỗ trợ gửi link khảo sát đến các lớp sinh viên khóa dưới hoặc nhóm nghiên cứu của Khoa để đảm bảo số liệu khách quan. | Phạm Văn Khang | ⏳ Chờ xác nhận đầu Tuần 13 |
| **4** | **Các tính năng Could-Have (Dark Mode, Gửi Email nhắc nhở qua SendGrid)** | Đã đưa vào danh mục Could-Have (FR11, FR12), ưu tiên thấp hơn các tính năng AI và UAT. | Nếu tiến độ kiểm thử và viết báo cáo hoàn thành sớm trước Tuần 14, nhóm sẽ kích hoạt triển khai; nếu không sẽ bảo lưu làm "Hướng phát triển tương lai". | Phạm Văn Khang | ⏳ Đánh giá lại vào cuối Sprint 6 |
| **5** | **Lịch bảo vệ chính thức của Khoa CNTT** | Kế hoạch dự kiến bảo vệ vào **28/11/2026** (tuần cuối tháng 11 theo khung học kỳ 16 tuần). | Chờ thông báo lịch chia Hội đồng và danh sách thứ tự bảo vệ chính thức từ Trợ lý Đào tạo / Văn phòng Khoa. | Cả 2 thành viên | ⏳ Chờ thông báo chính thức của Khoa |

---

## 8. Tiêu chuẩn Hoàn thành (Definition of Done - DoD)

Một chức năng trong hệ thống chỉ được xem là hoàn tất và đủ điều kiện nghiệm thu khi đáp ứng đồng thời 5 tiêu chí:
1. **Tính Đúng đắn Nghiệp vụ (Business Correctness):** Thực hiện chính xác theo luồng ca sử dụng đã đặc tả, công thức tính toán điểm số GPA và phân loại độ khẩn cấp deadline không có sai số.
2. **Chất lượng Mã nguồn (Code Quality):** Biên dịch thành công 100% qua lệnh `npm run build` (0 lỗi TypeScript, 0 lỗi cú pháp ESLint).
3. **An toàn Dữ liệu (Security & Isolation):** Mọi thao tác truy xuất dữ liệu bắt buộc kiểm tra quyền sở hữu `user_id`; sinh viên này tuyệt đối không thể xem hay can thiệp vào bài tập, môn học hay lịch chat của sinh viên khác.
4. **Trải nghiệm Người dùng (UX Completeness):** Đầy đủ trạng thái Loading (Skeleton), Empty State khi chưa có dữ liệu, và Toast thông báo kết quả thao tác rõ ràng.
5. **Tài liệu hóa (Documentation):** Được cập nhật đầy đủ vào tài liệu báo cáo khóa luận tốt nghiệp và có test case kiểm chứng.

---

*Tài liệu Kế hoạch Tổng thể & Đặc tả Nghiệp vụ này là văn kiện chính thức, định hướng toàn bộ hoạt động phát triển, kiểm thử và báo cáo khóa luận tốt nghiệp của dự án MentorAI.*
