# Auth service — việc cần chốt với giáo viên

Tài liệu này giúp xác nhận đúng phạm vi `auth-user-service` trước khi tiếp tục mở rộng hoặc gọi là hoàn tất. Các chi tiết triển khai bên dưới là trạng thái code hiện tại, không mặc định đó là yêu cầu giáo viên đã chốt.

## 1. Trạng thái hiện tại

- Auth service cung cấp đăng ký, đăng nhập, làm mới/thu hồi refresh token, profile, đổi mật khẩu, quên mật khẩu và reset mật khẩu.
- Luồng reset hiện tại: nhập email → gửi OTP → xác minh OTP ở màn riêng → mới cho nhập mật khẩu mới.
- OTP hiện gồm 6 chữ số, hạn 10 phút; mã được HMAC-hash trong DB. Sau xác minh, backend cấp quyền đổi mật khẩu dùng một lần, hạn 5 phút. Khi đổi mật khẩu, refresh token bị thu hồi.
- Có Gmail SMTP cho demo local. Thông tin Gmail, App Password, JWT secret và database URL nằm trong `.env` riêng, không nằm trong Git.
- `npm run dev` ở repo root khởi động Auth, API Gateway và `web-app`.
- Middleware Auth xác minh Bearer JWT; nếu Gateway gửi `X-User-Id`, Auth kiểm tra giá trị đó khớp `userId` trong JWT.
- `AGENTS.md` mô tả Gateway xác minh JWT tập trung rồi gắn `X-User-Id`; code Gateway hiện tại mới rate-limit/proxy, còn Auth tự xác minh Bearer token. Đây là khác biệt kiến trúc cần giáo viên xác nhận.
- `AGENTS.md` ghi endpoint refresh là `/refresh`, còn route hiện tại là `/refresh-token`; endpoint mới `/verify-reset-otp` cũng chưa được thêm vào hợp đồng API trong tài liệu đó.

## 2. Các vấn đề đang mở

### A. Yêu cầu nghiệp vụ chưa có tài liệu chốt

- Chưa có PRD/API contract/acceptance criteria được xác nhận trong repo.
- Chưa chốt loại tài khoản, vai trò và quyền hạn. Model `User` hiện chưa có trường role.
- Chưa chốt đăng ký công khai hay phải được mời/phê duyệt; chưa có bước xác minh email khi đăng ký.
- Chưa có tiêu chí nghiệm thu rõ cho từng endpoint và luồng UI.

### B. Ranh giới dữ liệu và service

- Prisma schema trong Auth service không chỉ có `User`/`RefreshToken`, mà còn có `Subject`, `StudyPlan`, `Task`, `StudySession`, `Notification`, `UserStatistic` và quan hệ liên quan.
- Cần xác nhận các bảng này có thật sự thuộc Auth service hay do `academic-service`, `task-service` và service khác sở hữu. Nếu ranh giới không rõ, các service có thể cùng sửa một schema hoặc migration.

### C. Email/OTP và bảo mật

- Gmail SMTP hiện là lựa chọn demo; chưa phải quyết định provider production. Mỗi máy dev cần tự có `.env`; không chia sẻ App Password qua Git.
- OTP hiện 6 chữ số. Cần giáo viên chốt độ dài, thời hạn, số lần nhập sai, thời gian/chính sách gửi lại và thông báo khi reset.
- Rate limit hiện dùng memory store trong từng tiến trình. Khi chạy nhiều instance, bộ đếm không được chia sẻ; cần chốt yêu cầu triển khai trước khi chọn Redis/store dùng chung.
- Email gửi trực tiếp qua provider, chưa có durable queue/outbox và retry bền vững.
- Quy trình hiện tại trả một grant reset ngẫu nhiên sau bước xác minh OTP; cần xác nhận UX này đúng yêu cầu bài tập/demo.

### D. Môi trường, tài liệu và quy trình nhóm

- `.env` bị ignore trong Git nên người pull code phải tự tạo; `.env.example` hiện còn URL PostgreSQL localhost mẫu, không tự kết nối Neon.
- README còn hướng dẫn Docker/local PostgreSQL ở một số chỗ trong khi máy hiện tại đang dùng Neon.
- `SERVICE_AUDIT_REPORT.md` ghi “sẵn sàng production” nhưng là báo cáo cũ, được viết trước các thay đổi OTP/Gmail gần đây; không nên dùng như phê duyệt production hiện hành.
- `npm run dev` đã được chỉnh để chạy Auth/Gateway/web, nhưng một số script gốc khác như `build`, `install:all`, `dev:backend` và DB scripts còn tham chiếu đường dẫn service cũ; cần sửa trước khi dùng làm CI chuẩn.
- Repo chưa có workflow CI/deploy được phát hiện. Chưa có checklist deploy staging/production, backup/restore hoặc cách quản lý secret tập trung.

## 3. Câu hỏi nên hỏi giáo viên

Nên hỏi theo thứ tự này và ghi lại câu trả lời thành yêu cầu/tiêu chí nghiệm thu.

### Phạm vi và chấm điểm

1. **Auth service cần hoàn thành chính xác những chức năng/API nào để được nghiệm thu?** Có bắt buộc register, login, refresh, logout, profile, đổi mật khẩu, quên mật khẩu và reset OTP không?
2. **Đối tượng sử dụng gồm những loại nào?** Sinh viên, giảng viên, quản trị viên có cần role/permission riêng không? Ai được tạo tài khoản và ai được quản lý người dùng?
3. **Có tài liệu API hoặc format response/error nào cần tuân thủ không?** Giáo viên có bộ test, rubric hoặc kịch bản demo cụ thể không?

### Tài khoản và xác thực

4. **Đăng ký là công khai hay cần admin/invitation?** Có yêu cầu xác minh email trước khi đăng nhập không? Email/username có phân biệt chữ hoa chữ thường không?
5. **Chính sách mật khẩu và phiên đăng nhập cần thế nào?** Độ dài tối thiểu, access/refresh TTL, nhiều thiết bị cùng lúc, logout một thiết bị hay tất cả thiết bị, và reset password có buộc đăng nhập lại trên mọi thiết bị không?
6. **Luồng quên mật khẩu đã chốt như sau có đúng không:** nhập email một lần → gửi OTP → màn riêng xác minh OTP → màn riêng đặt mật khẩu? OTP nên dài bao nhiêu chữ số, tồn tại bao lâu, giới hạn nhập sai và gửi lại thế nào?

### Email, Gateway và dữ liệu

7. **Trong bài/demo, email OTP cần gửi thật tới Gmail hay chỉ cần sandbox/mock?** Nếu gửi thật, giáo viên yêu cầu provider/domain cụ thể không? Gmail SMTP chỉ nên là cấu hình demo.
8. **Ai là nơi xác minh JWT theo kiến trúc chính thức: Gateway hay từng downstream service?** `AGENTS.md` và code hiện không khớp; nếu Gateway xác minh rồi gắn `X-User-Id`, service có được tin header đó không, và làm sao chặn client giả mạo header khi gọi service trực tiếp?
9. **Auth service được phép sở hữu những bảng nào?** User/profile/refresh token thôi, hay cả subject, study plan, task, notification và statistic hiện có trong Prisma schema?
10. **Môi trường DB khi demo/chấm bài là gì?** Dùng DB local, Neon staging riêng hay một database được cấp? Ai cấp credentials, ai chạy migration và ai được xem dữ liệu?
11. **Endpoint/API contract chuẩn là gì?** Chốt tên refresh token endpoint (`/refresh` hay `/refresh-token`), luồng verify OTP và danh sách public/protected routes để code, Gateway, README và tài liệu kiến trúc thống nhất.

## 4. Chốt quyết định sau buổi trao đổi

Điền mục này ngay sau khi giáo viên trả lời:

- Phạm vi chức năng/API bắt buộc:
- Role và quyền:
- Chính sách đăng ký/xác minh email:
- Chính sách mật khẩu/JWT/phiên:
- Quy trình OTP (độ dài, TTL, lần thử, resend):
- Email provider cho demo và production:
- Gateway/Auth contract:
- Service sở hữu các bảng dữ liệu:
- DB/môi trường demo và người quản lý migration:
- Tiêu chí nghiệm thu/demo:
- Việc ngoài phạm vi (không làm trong đợt này):

## 5. Nguyên tắc giữ đúng hướng

1. Chỉ coi câu trả lời đã ghi ở mục 4 hoặc tài liệu giáo viên xác nhận là yêu cầu chính thức.
2. Mọi tính năng ngoài phạm vi phải được hỏi trước khi thêm.
3. Tách “đạt demo môn học” khỏi “production doanh nghiệp”; không tuyên bố production-ready chỉ dựa trên việc build thành công.
