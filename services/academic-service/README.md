# Academic Service (`academic-service`)

## 1. Tổng quan
`academic-service` (cổng `:8002`) chịu trách nhiệm quản lý toàn bộ dữ liệu học vụ cốt lõi của sinh viên trong hệ thống: khung chương trình đào tạo (Niên giám), tiến độ tích lũy tín chỉ, điều kiện môn tiên quyết, học kỳ, môn học & lịch học trên trường, tài liệu học tập (kèm bóc tách văn bản cho AI), điểm thành phần, dự phóng điểm mục tiêu và thống kê GPA/CPA.

- **Base Path qua Gateway**: `/api/v1/academic`
- **Database**: Neon PostgreSQL trực tiếp qua **1 biến `DATABASE_URL`** (`?sslmode=require&schema=academic_service`). Không dùng Docker hay `DIRECT_URL`.
- **Xác thực**: Ưu tiên `Authorization: Bearer <token>` (HS256 với `JWT_ACCESS_SECRET`) hoặc header `X-User-Id` từ `api-gateway` (nếu gửi kèm cả hai thì bắt buộc khớp `userId`).

---

## 2. Đặc tả RESTful API (Public qua `api-gateway`)

### 2.1. Nhóm API Niên giám & Tiến độ tín chỉ
| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/curriculum/templates` | Lấy danh sách Template Niên giám mẫu (tự động đồng bộ từ `src/data/curriculum-templates.json`). |
| `GET` | `/api/v1/academic/curriculum` | Lấy toàn bộ khung Niên giám của sinh viên kèm trạng thái Đạt & điểm cao nhất. |
| `POST` | `/api/v1/academic/curriculum` | Khởi tạo từ Template (`templateCode`), import file (`.xlsx`/`.xls`/`.csv`/`.json`), JSON cây Niên giám hoặc thêm lẻ 1 môn (`mode: "ADD_COURSE"`). Nếu đã thiết lập ít nhất 1 học kỳ và thay thế niên giám, bắt buộc truyền `confirmReset: true` và `password` để xác minh trước khi xóa toàn bộ dữ liệu trước đó. |
| `PUT` | `/api/v1/academic/curriculum/courses/{curriculumCourseId}` | Cập nhật thông tin môn học trong Niên giám (tín chỉ, bắt buộc/tự chọn, môn tiên quyết). |
| `DELETE` | `/api/v1/academic/curriculum/courses/{curriculumCourseId}` | Xóa môn học khỏi khung Niên giám. |
| `GET` | `/api/v1/academic/curriculum/progress` | Xem tiến độ tích lũy tín chỉ, học phần điều kiện và các môn đủ điều kiện đăng ký tiếp theo. |

### 2.2. Nhóm API Quản lý Học kỳ
| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/semesters` | Lấy danh sách tất cả học kỳ của sinh viên. |
| `POST` | `/api/v1/academic/semesters` | Tạo học kỳ mới. |
| `PUT` | `/api/v1/academic/semesters/{semesterId}` | Cập nhật thông tin học kỳ. |
| `DELETE` | `/api/v1/academic/semesters/{semesterId}` | Xóa học kỳ. |
| `POST` | `/api/v1/academic/semesters/{semesterId}/courses` | Đăng ký 1 hoặc nhiều môn học vào học kỳ (kèm kiểm tra điều kiện tiên quyết). |

### 2.3. Nhóm API Quản lý Môn học, Lịch học & Tài liệu
| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/courses` | Lấy danh sách môn học (filter `semesterId`, `status`, `isConditional`, `search`). |
| `GET` | `/api/v1/academic/courses/{courseId}` | Xem chi tiết môn học, lịch học hàng tuần, tài liệu và bảng điểm. |
| `PUT` | `/api/v1/academic/courses/{courseId}` | Cập nhật thông tin môn học và thời khóa biểu trên trường (cảnh báo nếu trùng lịch). |
| `DELETE` | `/api/v1/academic/courses/{courseId}` | Xóa môn học khỏi học kỳ. |
| `GET` | `/api/v1/academic/courses/{courseId}/materials` | Lấy danh sách tài liệu (`FILE`, `LINK`, `NOTE`) của môn học. |
| `POST` | `/api/v1/academic/courses/{courseId}/materials` | Tải tệp lên (PDF, DOCX, TXT...) hoặc thêm liên kết/ghi chú cho môn học. |
| `GET` | `/api/v1/academic/materials/{materialId}/download` | Tải tệp vật lý hoặc xem toàn văn nội dung tài liệu/ghi chú. |
| `DELETE` | `/api/v1/academic/materials/{materialId}` | Xóa tài liệu môn học và tệp vật lý tương ứng (nếu có). |

### 2.4. Nhóm API Điểm số & Thống kê học tập
| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/courses/{courseId}/grades` | Xem bảng điểm thành phần, trọng số và dự phóng điểm mục tiêu của môn học. |
| `PUT` | `/api/v1/academic/courses/{courseId}/grades` | Thiết lập trọng số (hoặc preset) và cập nhật điểm thành phần / điểm tổng kết lịch sử. |
| `GET` | `/api/v1/academic/semesters/{semesterId}/gpa` | Xem tổng kết GPA học kỳ và dự phóng theo `targetGpa4`. |
| `GET` | `/api/v1/academic/analytics/gpa-trends` | Chuỗi thời gian GPA từng kỳ và CPA tích lũy phục vụ biểu đồ Dashboard. |

### 2.5. Health Check
- `GET /health` — Kiểm tra trạng thái service và kết nối Neon PostgreSQL (`SELECT 1`).

---

## 3. Nhóm Internal APIs (Giao tiếp Nội bộ giữa các Microservices)
Chỉ cho phép gọi nội bộ giữa các service (`api-gateway` chặn `/internal/*` từ bên ngoài):

| Phương thức & Endpoint nội bộ | Service gọi | Mục đích sử dụng |
| :--- | :--- | :--- |
| `GET /internal/academic/users/{userId}/schedule` | `task-service`, `ai-assistant-service` | Lấy lịch học cố định trên trường để gộp vào `Calendar` hoặc tìm khung giờ trống. |
| `GET /internal/academic/users/{userId}/performance-summary` | `ai-assistant-service` | Lấy dữ liệu CPA, GPA các kỳ, môn đang học và điểm thành phần để AI cố vấn học tập. |
| `GET /internal/academic/materials/{materialId}/content` | `ai-assistant-service` | Lấy đường dẫn tệp hoặc văn bản đã bóc tách (`extracted_text`) để AI tóm tắt và tạo quiz. |
| `POST /internal/auth/verify-password` (tại `auth-user-service`) | `academic-service` | Xác minh mật khẩu người dùng trước khi xóa toàn bộ dữ liệu khi thay đổi niên giám. |
| `DELETE /internal/tasks/users/{userId}/data` (tại `task-service`) | `academic-service` | Xóa toàn bộ nhiệm vụ và nhắc nhở của người dùng khi reset niên giám. |
| `DELETE /internal/ai/users/{userId}/data` (tại `ai-assistant-service`) | `academic-service` | Xóa toàn bộ hội thoại, tài liệu RAG và kế hoạch AI của người dùng khi reset niên giám. |

---

## 4. Quy tắc Nghiệp vụ Cốt lõi (Chuẩn Tín chỉ / IUH)
1. **Học phần điều kiện (`is_conditional = true`, dấu `*`)**: GDTC, GDQP, Tiếng Anh... vẫn giữ số tín chỉ hiển thị nhưng **không cộng** vào tín chỉ tích lũy và **không tính** vào GPA/CPA.
2. **Kiểm tra 3 loại điều kiện học phần (`CurriculumPrerequisite`)**: `PREVIOUS` (`a` - học trước), `PREREQUISITE` (`b` - tiên quyết phải `PASSED` ở kỳ trước), `COREQUISITE` (`c` - song hành). Chặn mặc định (`400 ERR_ACAD_PREREQ_FAILED`) và cho phép bỏ qua khi truyền `ignorePrerequisites: true`.
3. **Học lại / Cải thiện**: GPA từng học kỳ giữ nguyên điểm thực tế của kỳ đó; CPA tích lũy và trạng thái `Đạt` trên Niên giám lấy lần học có `final_score_10` cao nhất.
4. **Thang điểm & Tiết học mặc định**: Thang điểm 9 bậc IUH (làm tròn hệ 10 đến 1 chữ số thập phân trước khi quy đổi: `A+` 9.0–10 -> `4.0` ... `D` 4.0–4.9 -> `1.0`, `F` < 4.0 -> `0.0`) và khung 15 tiết học (`06:30`–`20:30`).
5. **Bóc tách tài liệu & PostgreSQL**: Trích xuất văn bản PDF (chuyển `Buffer` sang `Uint8Array` trên Node 22+), DOCX và TXT; luôn loại bỏ `\u0000` trước khi lưu cột `TEXT`.

---

## 5. Cấu trúc Thư mục & Cấu hình Chạy
```text
services/academic-service/
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── src/
│   ├── config/          # env, database, grading.config, curriculum-templates.config
│   ├── data/            # curriculum-templates.json (danh sách nhiều niên giám mẫu)
│   ├── controllers/     # course, curriculum, grade, semester, internal
│   ├── middlewares/     # auth, validation, upload, error
│   ├── routes/          # academic.routes, internal.routes
│   ├── services/        # business logic
│   ├── types/
│   ├── utils/           # logger, storage.provider, text-extractor
│   └── index.ts
├── .env.example
├── package.json
├── README.md
└── tsconfig.json
```

### Biến môi trường (`.env`)
Sao chép `.env.example` thành `.env` và điền `DATABASE_URL` từ Neon cùng `JWT_ACCESS_SECRET` khớp với `api-gateway` và `auth-user-service`:
```bash
cp .env.example .env
```

### Lệnh thường dùng
```bash
npm install
npm run prisma:generate
npm run prisma:deploy   # hoặc npm run prisma:push nếu đồng bộ nhanh schema lên Neon
npm run dev             # chạy development trên cổng 8002
npm run typecheck       # kiểm tra kiểu TypeScript
npm run build           # biên dịch dist/ và copy dist/generated
npm start               # chạy production (node --use-system-ca dist/index.js)
```
