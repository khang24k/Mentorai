# Quy tắc Nghiệp vụ & Kỹ thuật — `academic-service`

Tài liệu này quy định các bất biến nghiệp vụ (Domain Invariants) đã chốt cho `academic-service` (cổng `:8002`, DB `PLMS_AcademicDB`), bổ trợ cho đặc tả API tại `README.md`.

## 1. Quy tắc Nghiệp vụ Cốt lõi (Chuẩn Tín chỉ / IUH)
1. **Mô hình Niên giám (`Curriculum`)**:
   - Mỗi sinh viên sở hữu bản Niên giám độc lập (`user_id` unique trên `curriculums`), phân cấp: `Curriculum` -> `CurriculumSemester` -> `CurriculumGroup` (`COMPULSORY` / `ELECTIVE` có `required_credits` riêng từng nhóm) -> `CurriculumCourse`.
   - Hỗ trợ khởi tạo từ `CurriculumTemplate` (mã mẫu `IUH_KTPM`), import `.xlsx`/`.csv`/`.json` (tự động tách dấu `*` cuối tên môn và parse chuỗi điều kiện dạng `"003848(a), 001993(c)"`) hoặc nhập thủ công.
2. **Học phần điều kiện (`is_conditional = true`, dấu `*` đỏ — GDTC, GDQP, Tiếng Anh)**:
   - Giữ nguyên số tín chỉ hiển thị trên môn học và thời khóa biểu.
   - **Tuyệt đối không cộng** vào Tổng tín chỉ tích lũy yêu cầu/đã đạt của kỳ hay toàn khóa; **không tính** vào GPA học kỳ lẫn CPA tích lũy.
   - Theo dõi riêng trong mục `conditionalCourses` của tiến độ tốt nghiệp.
3. **Kiểm tra 3 loại điều kiện học phần (`CurriculumPrerequisite`)**:
   - `PREVIOUS` (`a` - Học trước): Đã có bản ghi `Course` ở học kỳ trước (`term_order` nhỏ hơn) với trạng thái `PASSED`/`FAILED` (hoặc `PLANNED`/`IN_PROGRESS` nếu học kỳ mục tiêu đang ở trạng thái `PLANNED`).
   - `PREREQUISITE` (`b` - Tiên quyết): Bắt buộc đã `PASSED` ở học kỳ trước.
   - `COREQUISITE` (`c` - Song hành): Đã học ở kỳ trước hoặc đăng ký học **cùng học kỳ** hiện tại.
   - Mặc định chặn (`400 ERR_ACAD_PREREQ_FAILED`) khi đăng ký môn vào kỳ; cho phép bỏ qua kèm `warnings` nếu truyền `ignorePrerequisites: true`.
4. **Nguồn dữ liệu `Đạt` duy nhất & Quy tắc Học lại / Cải thiện**:
   - Không lưu cờ đánh dấu `Đạt` rời rạc trên `CurriculumCourse`. Mọi kết quả điểm và trạng thái `Đạt` bắt buộc thông qua bản ghi `Course` gắn với một `Semester` cụ thể (hỗ trợ `is_manual_final_score = true` để nhập nhanh điểm tổng kết cho các kỳ lịch sử).
   - Khi sinh viên học lại/cải thiện cùng một môn qua nhiều kỳ: **GPA từng học kỳ** giữ nguyên điểm thực tế của kỳ đó; **CPA tích lũy & trạng thái `Đạt`/điểm trên Niên giám** lấy theo lần học có `final_score_10` **cao nhất**.
5. **Thang điểm & Tiết học mặc định**:
   - Thang điểm mặc định 9 bậc IUH (làm tròn hệ 10 đến 1 chữ số thập phân trước khi quy đổi): `A+` (9.0–10: `4.0`), `A` (8.5–8.9: `3.8`), `B+` (8.0–8.4: `3.5`), `B` (7.0–7.9: `3.0`), `C+` (6.0–6.9: `2.5`), `C` (5.5–5.9: `2.0`), `D+` (5.0–5.4: `1.5`), `D` (4.0–4.9: `1.0` — ngưỡng qua môn), `F` (< 4.0: `0.0`); cho phép tùy biến qua `Curriculum.grading_scale`.
   - Khung giờ 15 tiết học mặc định chuẩn IUH (`IUH_PERIOD_CONFIG`: Tiết 1 `06:30` -> Tiết 15 `20:30`), tự quy đổi `startPeriod`–`endPeriod` sang `startTime`–`endTime` (`HH:mm`).
6. **Tài liệu môn học (`CourseMaterial`)**:
   - Lưu tệp qua interface `IStorageProvider` (mặc định `LocalDiskStorageProvider` tại `uploads/`) và bóc tách sẵn văn bản (`extracted_text`) ngay khi tải lên PDF/DOCX/TXT để trả tức thì qua Internal API cho `ai-assistant-service`.

## 2. Trạng thái Triển khai Hiện tại
- **Đã hoàn thành (Giai đoạn 1, 2 & 3)**:
  - Full Prisma Schema (11 models + SQL migration + seed `IUH_KTPM`).
  - Nhóm API 2.1 (Niên giám & Tiến độ tín chỉ), Nhóm API 2.2 (Học kỳ & Đăng ký môn), Nhóm API 2.3 (Môn học, Thời khóa biểu & Tài liệu), Nhóm API 2.4 (Điểm thành phần, Trọng số, Dự phóng điểm mục tiêu, GPA kỳ & Biểu đồ xu hướng GPA/CPA).
  - Nhóm 3 (Internal APIs tại `/internal/academic/*`): `GET /users/:userId/schedule`, `GET /users/:userId/performance-summary`, `GET /materials/:materialId/content`.
- **Cần kiểm thử thêm với DB thực tế**: Khởi chạy PostgreSQL (`docker-compose up -d`) và thực thi `prisma:migrate` + `prisma:seed` khi tích hợp end-to-end với `auth-user-service` / `task-service` / `ai-assistant-service`.

