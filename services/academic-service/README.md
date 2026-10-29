# Academic Service (`academic-service`)

## 1. Tổng quan
`academic-service` chịu trách nhiệm quản lý toàn bộ dữ liệu học vụ cốt lõi của sinh viên trong hệ thống **MentorAI (PLMS-AI)**, bao gồm: khung chương trình đào tạo (Niên giám), tiến độ tích lũy tín chỉ, điều kiện môn tiên quyết, kế hoạch học kỳ, thông tin môn học, thời khóa biểu trên trường, tài liệu học tập, điểm thành phần và thống kê GPA/CPA.

- **Base Path qua Gateway**: `/api/v1/academic`
- **Xác thực**: Nhận thông tin định danh sinh viên qua header `X-User-Id` được chuyển tiếp từ `api-gateway`.

---

## 2. Đặc tả RESTful API (Public qua `api-gateway`)

### 2.1. Nhóm API Niên giám & Tiến độ tín chỉ
Phục vụ các tác vụ: *Thiết lập chương trình đào tạo*, *Theo dõi tiến độ tín chỉ & Điều kiện tiên quyết*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/curriculum` | Lấy toàn bộ khung chương trình đào tạo (Niên giám) của sinh viên, bao gồm danh sách môn học, số tín chỉ và mối quan hệ môn tiên quyết. |
| `POST` | `/api/v1/academic/curriculum` | Khởi tạo khung niên giám hoặc thêm môn học vào niên giám (hỗ trợ nhập thủ công hoặc import từ file JSON/Excel). |
| `PUT` | `/api/v1/academic/curriculum/courses/{curriculumCourseId}` | Cập nhật thông tin môn học trong niên giám (số tín chỉ, loại môn bắt buộc/tự chọn, danh sách mã môn tiên quyết). |
| `DELETE` | `/api/v1/academic/curriculum/courses/{curriculumCourseId}` | Xóa môn học khỏi khung niên giám. |
| `GET` | `/api/v1/academic/curriculum/progress` | Xem tiến độ tích lũy tín chỉ (tổng tín chỉ đã học, tín chỉ bắt buộc/tự chọn còn thiếu, các môn đủ điều kiện đăng ký tiếp theo). |

---

### 2.2. Nhóm API Quản lý Học kỳ
Phục vụ các tác vụ: *Cập nhật học kỳ*, *Lập kế hoạch môn học cho học kỳ*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/semesters` | Lấy danh sách tất cả các học kỳ của sinh viên. |
| `POST` | `/api/v1/academic/semesters` | Tạo học kỳ mới (VD: Học kỳ 1 Năm 3, thời gian bắt đầu - kết thúc). |
| `PUT` | `/api/v1/academic/semesters/{semesterId}` | Sửa thông tin học kỳ. |
| `DELETE` | `/api/v1/academic/semesters/{semesterId}` | Xóa học kỳ. |
| `POST` | `/api/v1/academic/semesters/{semesterId}/courses` | Phân bổ/đăng ký môn học từ Niên giám vào học kỳ (kèm logic kiểm tra môn tiên quyết). |

---

### 2.3. Nhóm API Quản lý Môn học & Tài liệu
Phục vụ các tác vụ: *Quản lý thông tin & Tài liệu môn học*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/courses` | Lấy danh sách môn học (hỗ trợ filter theo `semesterId` hoặc trạng thái đang học/đã qua/nợ môn). |
| `GET` | `/api/v1/academic/courses/{courseId}` | Xem chi tiết một môn học (giảng viên, phòng học, lịch học hàng tuần trên trường, đề cương). |
| `PUT` | `/api/v1/academic/courses/{courseId}` | Cập nhật thông tin chi tiết và lịch học (thời khóa biểu) của môn học. |
| `GET` | `/api/v1/academic/courses/{courseId}/materials` | Lấy danh sách tài liệu, slide bài giảng, ghi chú của môn học. |
| `POST` | `/api/v1/academic/courses/{courseId}/materials` | Tải lên file tài liệu mới (PDF, DOCX, link tham khảo) cho môn học. |
| `DELETE` | `/api/v1/academic/materials/{materialId}` | Xóa tài liệu môn học. |

---

### 2.4. Nhóm API Điểm số & Thống kê học tập
Phục vụ các tác vụ: *Quản lý điểm thành phần & Trọng số*, *Quản lý điểm số & GPA kỳ học*, *Xem biểu đồ biến động kết quả học tập*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/academic/courses/{courseId}/grades` | Xem bảng điểm thành phần và trọng số của một môn học. |
| `PUT` | `/api/v1/academic/courses/{courseId}/grades` | Thiết lập trọng số (VD: Quá trình 20%, Giữa kỳ 30%, Cuối kỳ 50%) và cập nhật điểm số thực tế đạt được. |
| `GET` | `/api/v1/academic/semesters/{semesterId}/gpa` | Xem tổng kết điểm số, GPA của học kỳ đó và dự phóng điểm cần đạt. |
| `GET` | `/api/v1/academic/analytics/gpa-trends` | **(Phục vụ Dashboard)** Trả về dữ liệu chuỗi thời gian GPA từng kỳ và CPA tích lũy để vẽ biểu đồ biến động kết quả học tập qua các kỳ. |

---

## 3. Nhóm Internal APIs (Giao tiếp Nội bộ giữa các Microservices)
Các API dưới đây do `academic-service` cung cấp và chỉ cho phép gọi nội bộ trong mạng Docker/Kubernetes giữa các service, **không** public ra ngoài `api-gateway`:

| Phương thức & Endpoint nội bộ | Service gọi | Mục đích sử dụng |
| :--- | :--- | :--- |
| `GET /internal/academic/users/{userId}/schedule` | `task-service`, `ai-assistant-service` | Lấy lịch học cố định trên trường của sinh viên để gộp vào `Calendar` hoặc để AI tìm khung giờ trống. |
| `GET /internal/academic/users/{userId}/performance-summary` | `ai-assistant-service` | Lấy dữ liệu GPA các kỳ, danh sách môn đang học và điểm thành phần để AI phân tích đưa lời khuyên. |
| `GET /internal/academic/materials/{materialId}/content` | `ai-assistant-service` | Lấy đường dẫn file hoặc nội dung văn bản của tài liệu môn học để AI tóm tắt và tạo câu hỏi ôn tập. |

