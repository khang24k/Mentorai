# Mentorai (PLMS-AI) — Design System Specification

> **Khẩu hiệu (Tagline)**: *"Chủ động việc học, bứt phá không áp lực."*  
> **Phiên bản**: v1.0.0  
> **Ứng dụng**: `apps/web` (React 18 + Vite + Tailwind CSS v4 + TypeScript)

---

## 1. Triết Lý Thiết Kế (Design Philosophy)

Hệ thống thiết kế của **Mentorai** được xây dựng nhằm giải quyết triệt để nỗi ám ảnh quá tải deadline và cảm giác ngợp thông tin của sinh viên đại học/cao đẳng:

1. **Bình tĩnh & Tinh gọn (Calm & Focused)**: 
   - Sử dụng bảng màu Slate làm nền tảng, kết hợp Deep Academic Indigo và Emerald/Teal thư thái.
   - Loại bỏ hoàn toàn các vệt màu neon tím/hồng chói mắt đại trà của các ứng dụng AI thương mại.
   - Tránh các cảnh báo đỏ nhấp nháy liên tục gây tâm lý hoảng loạn, độc hại (toxic urgency).
2. **Phân Cấp Thị Giác Rõ Rệt (Visual Urgency Hierarchy)**:
   - Màu sắc cảnh báo deadline được định lượng hóa theo thời gian thực (5 cấp độ rõ ràng).
   - Người học có thể lướt qua màn hình trong 2 giây để xác định ngay việc cần làm đầu tiên.
3. **Thân Thiện & Phi Bảng Tính (Non-Enterprise, Anti-Spreadsheet)**:
   - Tránh xa cấu trúc bảng biểu khô khan, xám xịt của các phần mềm ERP/doanh nghiệp.
   - Tránh cấu trúc cồng kềnh, phức tạp cần cấu hình thủ công như Notion hay Excel.
4. **Bộ Ba Chế Độ Xem Cốt Lõi (The Core Trinity Views)**:
   - **Today (Hôm nay)**: Tối ưu cho sự tập trung hàng ngày — chỉ hiển thị các bài tập, lịch học và đầu việc cần giải quyết ngay trong ngày để tránh xao nhãng.
   - **Dashboard (Bảng điều khiển)**: Bức tranh toàn cảnh học kỳ — theo dõi tỷ lệ hoàn thành nhiệm vụ, thống kê giờ học và các deadline cận kề.
   - **Timetable (Thời khóa biểu)**: Quản lý lịch học trên lớp cố định kết hợp trực quan với các khung giờ tự học và ôn thi theo tuần.

---

## 2. Thang Cấp Thiết Deadline (The 5-Tier Urgency Matrix)

| Cấp Độ | Mức Thời Gian | Ý Nghĩa Tâm Lý | Bảng Màu / Token | Badge / Border |
| :--- | :--- | :--- | :--- | :--- |
| **Calm** (Thong thả) | &gt; 5 ngày | Cảm giác an tâm, bài vở đã được kiểm soát từ xa. | `bg-emerald-50 text-emerald-700 border-emerald-200` | Border-l-2 xanh ngọc dịu |
| **Moderate** (Cần lưu ý) | 3 - 5 ngày | Bắt đầu đưa vào tầm ngắm chuẩn bị tư liệu. | `bg-amber-50 text-amber-800 border-amber-200` | Border-l-2 hổ phách ấm |
| **Urgent** (Sắp đến hạn) | 1 - 2 ngày | Cần tập trung giải quyết trong các phiên tự học tới. | `bg-orange-50 text-orange-800 border-orange-200` | Border-l-3 cam đất |
| **Critical** (Hạn hôm nay) | &lt; 24 giờ | Ưu tiên giải quyết hàng đầu trong ngày. | `bg-rose-50 text-rose-800 border-rose-200` | Border-l-4 cánh sen/đỏ thanh nhã + pulse |
| **Overdue** (Quá hạn) | Đã trễ hạn | Cần khắc phục ngay hoặc liên hệ giảng viên. | `bg-red-100 text-red-900 border-red-300` | Border-l-4 đỏ đậm |

---

## 3. Quy Chuẩn Typography & Số Liệu

- **Font chữ giao diện chính**: `Plus Jakarta Sans` (Google Fonts: 400, 500, 600, 700).  
  *Đặc tính*: Nét chữ hiện đại, hình học nhẹ nhàng, độ mở ký tự thoáng đãng giúp sinh viên đọc lâu không mỏi mắt.
- **Font chữ thời gian & số liệu**: `JetBrains Mono` (`font-mono tabular-nums`).  
  *Ứng dụng*: Điểm số GPA (ví dụ `3.82/4.0`), khung giờ học (`07:30 - 10:00`), đồng hồ đếm ngược Pomodoro, đếm số lượng tiểu mục bài tập (`3/5`).

---

## 4. Bảng Màu Môn Học Nhã Nhặn (Course Subject Palette)

Thời khóa biểu kết hợp hài hòa giữa lịch trên lớp và khung tự học thông minh với màu sắc phân biệt trực quan:

- `Blue / Sky`: Toán & Khoa học máy tính (`bg-sky-50 text-sky-800 border-sky-200`)
- `Indigo`: Lập trình & Kỹ thuật phần mềm (`bg-indigo-50 text-indigo-800 border-indigo-200`)
- `Emerald`: Kinh tế & Quản trị kinh doanh (`bg-emerald-50 text-emerald-800 border-emerald-200`)
- `Purple`: Ngoại ngữ & Khoa học xã hội (`bg-purple-50 text-purple-800 border-purple-200`)
- `Amber`: Đồ án tốt nghiệp / Thực tập chuyên ngành (`bg-amber-50 text-amber-800 border-amber-200`)
- `Teal`: **Khung tự học thông minh (AI Time-block)** (`bg-teal-50 text-teal-800 border-teal-200`) — Điểm nhấn nhận diện thời gian tự học mà AI xếp vào khoảng trống lịch.

---

## 5. Thư Viện Thành Phần UI Chuẩn Hóa (`src/components/ui/`)

| Thành phần | Đường dẫn | Chức năng chính |
| :--- | :--- | :--- |
| `Button` | `src/components/ui/Button.tsx` | Nút tương tác hỗ trợ 6 biến thể (`primary`, `secondary`, `outline`, `ghost`, `danger`, `subtle`), loading spinner và icons. |
| `UrgencyBadge` | `src/components/ui/UrgencyBadge.tsx` | Huy hiệu chuẩn hóa cảnh báo deadline cấp thiết với dot indicator và timeframe tag. |
| `Badge` | `src/components/ui/Badge.tsx` | Huy hiệu phân loại môn học, trạng thái bài tập, học phần. |
| `Card` | `src/components/ui/Card.tsx` | Container khối thông tin thanh sạch (`CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`). |
| `StatCard` | `src/components/ui/StatCard.tsx` | Thẻ hiển thị chỉ số GPA, giờ học sâu, tỷ lệ hoàn thành kèm nhãn xu hướng. |
| `ProgressBar` | `src/components/ui/ProgressBar.tsx` | Thước đo tiến độ bài tập và cấu phần điểm mục tiêu (`targetValue`). |
| `ViewSwitcher` | `src/components/ui/ViewSwitcher.tsx` | Thanh điều khiển chuyển đổi tức thì giữa 3 chế độ xem: **Today**, **Dashboard**, **Timetable**. |
| `TaskItemCard` | `src/components/ui/TaskItemCard.tsx` | Thẻ nhiệm vụ thể hiện rõ mức độ cấp thiết, tag môn học, thời gian ước tính và đánh dấu hoàn thành. |
| `TimeSlotCard` | `src/components/ui/TimeSlotCard.tsx` | Thẻ khung giờ biểu diễn trực quan: Lịch học cố định vs. Khung tự học thông minh AI. |
| `EmptyState` | `src/components/ui/EmptyState.tsx` | Trạng thái tích cực khi sinh viên đã hoàn thành hết bài vở trong ngày. |

---

## 6. Trang Trực Quan Hóa (Living Showcase)

Truy cập đường dẫn `/design-system` trong ứng dụng để tương tác trực tiếp với toàn bộ bảng màu, quy chuẩn typography, thư viện components và bộ ba chế độ xem.
