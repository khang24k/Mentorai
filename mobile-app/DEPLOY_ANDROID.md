# Hướng dẫn Build & Deploy Android APK cho MentorAI Mobile (EAS Build)

Ứng dụng sử dụng **Expo EAS Build** trên cloud để đóng gói file `.apk` cài đặt trực tiếp lên điện thoại Android (không cần cài Android Studio hay cấu hình SDK trên máy Windows) và mặc định kết nối tới server chung tại:

- **API Gateway:** `https://mentorai.koreacentral.cloudapp.azure.com/api/v1`

---

## Bước 1: Tạo tài khoản Expo (miễn phí)

1. Truy cập `https://expo.dev/signup` và tạo tài khoản Expo miễn phí.
2. Ghi nhớ `username` / `email` và mật khẩu để đăng nhập ở Bước 2.

---

## Bước 2: Đăng nhập EAS CLI trên Windows PowerShell

Mở PowerShell tại thư mục gốc của project (`Mentorai`), chuyển vào `mobile-app` và đăng nhập:

```powershell
cd mobile-app
npx eas-cli@latest login
```

Kiểm tra đã đăng nhập thành công:

```powershell
npx eas-cli@latest whoami
```

---

## Bước 3: Kiểm tra mã nguồn trước khi build

```powershell
npm run typecheck
npx expo-doctor
```

Đảm bảo không có lỗi TypeScript trước khi gửi bản build lên cloud.

---

## Bước 4: Build file APK cài đặt trực tiếp

Chạy lệnh sau trong thư mục `mobile-app`:

```powershell
npm run build:android:apk
```

*(Lệnh này chạy profile `preview` trong `eas.json` với `android.buildType: "apk"` và `EXPO_PUBLIC_API_BASE_URL` trỏ sẵn về server Azure.)*

Trong lần chạy đầu tiên, EAS CLI sẽ hỏi một vài câu:
- **"Would you like to automatically create an EAS project?"** → Chọn **Yes (`y`)** để gắn `projectId` vào `app.json`.
- **"Generate a new Android Keystore?"** → Chọn **Yes (`y`)** để Expo tự tạo và lưu trữ khóa ký ứng dụng an toàn trên cloud.

Quá trình build trên cloud mất khoảng 5–15 phút. Bạn có thể theo dõi tiến trình ngay trong terminal hoặc qua đường link trang Build mà EAS CLI in ra.

---

## Bước 5: Tải và cài đặt file `.apk` lên điện thoại Android

1. Khi build hoàn tất, EAS CLI sẽ hiển thị **đường link tải APK** và **mã QR**.
2. Dùng camera hoặc trình duyệt trên điện thoại Android quét mã QR (hoặc mở link tải `.apk`).
3. Tải file `.apk` về máy và bấm mở để cài đặt.
   - Nếu Android hỏi quyền cài ứng dụng từ trình duyệt/trình quản lý tệp, chọn **Cho phép từ nguồn này (Allow from this source)**.
4. Mở ứng dụng **MentorAI** và đăng nhập bằng tài khoản giống như trên web.

---

## Bước 6: Phát hành phiên bản mới (khi cập nhật code)

1. Mở `mobile-app/app.json` và tăng:
   - `"version"` (ví dụ `"1.0.0"` → `"1.0.1"`)
   - `"android.versionCode"` (ví dụ `1` → `2`)
2. Chạy lại lệnh build:

```powershell
cd mobile-app
npm run build:android:apk
```

> **Lưu ý khi phát hành lên Google Play Store:** Dùng lệnh `npm run build:android:aab` để tạo file `.aab` (profile `production` trong `eas.json`).
