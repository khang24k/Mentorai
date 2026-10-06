# 🌐 HƯỚNG DẪN THIẾT LẬP CƠ SỞ DỮ LIỆU CLOUD CHO NHÓM

**Dự án:** MentorAI (PLMS-AI)  
**Mục đích:** Chuyển database lên cloud để cả nhóm (2 người) cùng truy cập, hoặc chạy Docker local dễ dàng, sử dụng **PostgreSQL** và **MongoDB**.

---

## 📋 TỔNG QUAN

| Database | Dịch vụ Cloud Khuyến Nghị | Free Tier | Dùng cho Service nào |
| :--- | :--- | :--- | :--- |
| **PostgreSQL** | Neon / Supabase | ✅ 500MB, Serverless Postgres, Không cần thẻ | `auth-user-service`, `academic-task-service` |
| **MongoDB** | MongoDB Atlas | ✅ 512MB (M0 Cluster) | `ai-assistant-service`, `notification-analytics-service` |

---

## PHẦN 1: MONGODB ATLAS (Cho AI & Notification Service)

### Bước 1: Tạo tài khoản & Cluster
1. Truy cập **https://cloud.mongodb.com** → Đăng ký (Google/Email).
2. Chọn **Create a Cluster** → **M0 (Free Forever)**.
3. Provider: **AWS** | Region: **Singapore (`ap-southeast-1`)**.
4. Cluster Name: `mentorai-cluster` → **Create Deployment**.

### Bước 2: Tạo Database User
1. **Database Access** → **Add New Database User**.
2. Username: `mentorai_admin` | Password: `<đặt password mạnh>`.
3. Role: **Read and write to any database** → **Add User**.

### Bước 3: Mở Network Access
1. **Network Access** → **Add IP Address**.
2. Chọn **Allow Access from Anywhere** (`0.0.0.0/0`) → **Confirm**.

> ⚠️ Chỉ dùng `0.0.0.0/0` khi dev. Lên production phải giới hạn IP.

### Bước 4: Lấy Connection String
1. **Database** → **Connect** → chọn **Drivers**.
2. Copy connection string (dạng `mongodb+srv://...`).
3. Thay `<password>` và `<dbname>`:

```env
# ai-assistant-service (Đã kiểm tra kết nối thành công 100%)
AI_MONGODB_URI=mongodb+srv://hieup5335_db_user:Mentorai123456%40@mentorai-cluster.rkcto8y.mongodb.net/plms_ai_db?retryWrites=true&w=majority

# notification-analytics-service
NOTIFICATION_MONGODB_URI=mongodb+srv://hieup5335_db_user:Mentorai123456%40@mentorai-cluster.rkcto8y.mongodb.net/plms_notification_db?retryWrites=true&w=majority
```

> 💡 MongoDB Atlas tự tạo database khi có document đầu tiên — không cần tạo trước.

---

## PHẦN 2: POSTGRESQL CLOUD (Neon hoặc Supabase)

### Lựa chọn 1: Neon Serverless Postgres (Khuyến nghị — Cực nhanh & Đơn giản)
1. Truy cập **https://neon.tech** → Đăng ký bằng GitHub hoặc Google (miễn phí 100%, không cần thẻ).
2. Bấm **Create Project**:
   - Project name: `mentorai-postgres`
   - Region: `Asia Pacific (Singapore)`
   - Postgres version: `16`
3. Sau khi tạo xong, Neon hiển thị ngay Connection String (mục **Connection Details**):
   - Chọn **Prisma** format hoặc **Connection String**:
   ```env
   postgresql://mentorai_admin:<PASSWORD>@ep-xyz.ap-southeast-1.aws.neon.tech/PLMS_AuthDB?sslmode=require
   ```
4. Để tạo 2 database (`PLMS_AuthDB` và `PLMS_AcademicDB`):
   - Vào menu **Databases** trên Neon console → Bấm **New Database** → tạo `PLMS_AuthDB` và `PLMS_AcademicDB`.

### Lựa chọn 2: Supabase (Phổ biến, giao diện đẹp)
1. Truy cập **https://supabase.com** → Đăng ký / Đăng nhập.
2. Bấm **New project** → Nhập tên `mentorai-db`, đặt Database Password, chọn Region Singapore.
3. Vào **Project Settings** → **Database** → kéo xuống mục **Connection string** → chọn tab **URI**.
4. Copy Connection string và thay password.

### Lựa chọn 3: Chạy Local bằng Docker
Nếu không muốn dùng cloud khi dev offline, chỉ cần bật Docker Compose:
```powershell
docker-compose up -d postgres
```
Connection string local:
```env
DATABASE_URL="postgresql://postgres:postgrespassword@localhost:5432/PLMS_AuthDB?schema=public"
```

---

## PHẦN 3: SAU KHI CÓ DATABASE — CHẠY MIGRATE

### 3.1. auth-user-service (Chạy Prisma migrate lên PostgreSQL)

```powershell
cd D:\AI\ai_agents\project\Mentorai\services\auth-user-service

# Đảm bảo .env đã có DATABASE_URL trỏ đến PostgreSQL
# Sau đó chạy:
npx prisma generate
npx prisma migrate dev --name init

# Kiểm tra: Mở Prisma Studio xem dữ liệu trực quan
npx prisma studio
```

### 3.2. Kiểm tra kết nối từ máy thành viên khác

Sau khi thành viên B clone repo và cấu hình file `.env`:

```powershell
cd services/auth-user-service
npm install
npx prisma generate
npm run dev
```

---

## PHẦN 4: CHIA SẺ THÔNG TIN CHO NHÓM (AN TOÀN)

> [!CAUTION]
> **KHÔNG BAO GIỜ** commit file `.env` chứa password thật lên Git!

### Mẫu thông tin chia sẻ cho thành viên (qua tin nhắn bảo mật):

```
🔐 Thông tin DB Cloud - MentorAI (PostgreSQL + MongoDB):

📦 PostgreSQL (Neon / Supabase):
- Connection Auth: postgresql://mentorai_admin:<password>@<host>/PLMS_AuthDB?sslmode=require
- Connection Academic: postgresql://mentorai_admin:<password>@<host>/PLMS_AcademicDB?sslmode=require

📦 MongoDB Atlas:
- URI: mongodb+srv://mentorai_admin:<password>@mentorai-cluster.xxxxx.mongodb.net
- DB AI: plms_ai_db
- DB Notification: plms_notification_db

Sau khi clone repo:
1. Copy .env.example thành .env trong mỗi service
2. Điền password thật vào .env
3. npm install → npx prisma generate → npm run dev
```

---

## PHẦN 5: CHI PHÍ DỰ KIẾN

| Dịch vụ | Tier | Chi phí/tháng | Giới hạn |
| :--- | :--- | :--- | :--- |
| MongoDB Atlas M0 | Free | **$0** | 512MB storage, 100 connections |
| Neon PostgreSQL | Free | **$0** | 0.5GB storage, autoscaling compute |
| Supabase PostgreSQL | Free | **$0** | 500MB database, 2 projects |
| **Tổng** | — | **$0 / tháng** | Hoàn toàn miễn phí cho đồ án |
