# Hướng dẫn Deploy MentorAI lên Azure VM (Ubuntu 24.04 + Docker Compose)

- **Public IP:** `20.249.23.54`
- **Domain:** `https://mentorai.koreacentral.cloudapp.azure.com`
- **Database:** Neon PostgreSQL hiện có

---

## Bước 1: Đẩy code mới lên GitHub (từ máy Windows)

Kiểm tra thay đổi (đảm bảo không có file `.env` hay `*.pem` nào bị đưa vào commit), rồi push lên GitHub:

```powershell
git status
git add .
git commit -m "chore: add Docker Compose and Caddy production deployment"
git push
```

*(Nếu repo của bạn đang để **Private**, bạn có thể tạm chuyển sang Public để clone nhanh trên VPS hoặc dùng GitHub Personal Access Token khi `git clone`.)*

---

## Bước 2: SSH vào Azure VM từ Windows PowerShell

1. Di chuyển tới thư mục chứa file khóa `mentorai-key.pem` (thường nằm trong `Downloads`):

```powershell
cd $env:USERPROFILE\Downloads
```

2. Sửa quyền file `.pem` trên Windows để SSH không báo lỗi `UNPROTECTED PRIVATE KEY FILE`:

```powershell
icacls .\mentorai-key.pem /inheritance:r
icacls .\mentorai-key.pem /grant:r "$($env:USERNAME):(R)"
```

3. Kết nối SSH vào máy ảo:

```powershell
ssh -i .\mentorai-key.pem azureuser@20.249.23.54
```

*(Lần đầu kết nối gõ `yes` rồi Enter.)*

---

## Bước 3: Cài Docker & Docker Compose trên Ubuntu 24.04

Chạy lần lượt các lệnh sau trong cửa sổ SSH trên VPS:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
```

Kiểm tra Docker đã sẵn sàng:

```bash
docker --version
docker compose version
```

---

## Bước 4: Clone project và tạo file `.env` trên VPS

1. Clone repository về máy ảo:

```bash
git clone <URL-REPO-GITHUB-CUA-BAN> mentorai
cd mentorai
```

2. Tạo file `.env` từ mẫu:

```bash
cp .env.production.example .env
nano .env
```

3. Điền đầy đủ giá trị thật vào `.env` (copy từ các file `services/*/.env` ở máy local):

   - `AUTH_DATABASE_URL`, `ACADEMIC_DATABASE_URL`, `TASK_DATABASE_URL`, `AI_DATABASE_URL` (giữ đúng `?sslmode=require&schema=...`)
   - `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET` (khớp nhau)
   - `SMTP_USER`, `SMTP_PASSWORD` (App Password 16 ký tự của Gmail), `EMAIL_FROM` *(hoặc cấu hình `RESEND_API_KEY` — bắt buộc phải có vì `NODE_ENV=production`)*
   - `INTERNAL_SERVICE_TOKEN` (chuỗi bí mật dài, dùng chung giữa task-service và auth-user-service để gửi email reminder nội bộ)
   - `OPENROUTER_API_KEY` (điền Google Gemini API key của bạn; mặc định dùng `OPENROUTER_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`)

   Lưu file trong `nano`: nhấn `Ctrl + O` → `Enter` → `Ctrl + X`.

---

## Bước 5: Build và chạy toàn bộ hệ thống

```bash
docker compose up -d --build
```

*(Lần build đầu mất khoảng 2–4 phút. Caddy sẽ tự động xin chứng chỉ SSL miễn phí từ Let's Encrypt cho `mentorai.koreacentral.cloudapp.azure.com`.)*

---

## Bước 6: Kiểm tra sau khi chạy

1. Xem trạng thái các container (tất cả phải là `Up` / `healthy`):

```bash
docker compose ps
```

2. Kiểm tra API Gateway qua HTTPS:

```bash
curl -i https://mentorai.koreacentral.cloudapp.azure.com/health
```

3. Mở trình duyệt truy cập **`https://mentorai.koreacentral.cloudapp.azure.com`** và kiểm tra đăng nhập, thời khóa biểu, upload tài liệu, và AI Chat (SSE streaming).

*(Lưu ý: nếu trước đó bạn đã tạo Neon DB nhưng chưa từng chạy schema lên DB mới, có thể chạy `npx prisma db push` từ thư mục từng service trên local trước khi dùng.)*

---

## Các lệnh quản trị thường dùng (Day-2 Operations)

- **Cập nhật code mới từ GitHub và deploy lại:**

  ```bash
  cd ~/mentorai
  git pull
  docker compose up -d --build
  ```
- **Xem log realtime của tất cả hoặc 1 service:**

  ```bash
  docker compose logs -f
  docker compose logs -f api-gateway auth-user-service
  ```
- **Khởi động lại 1 service sau khi sửa `.env`:**

  ```bash
  docker compose up -d
  ```
- **Sao lưu thư mục tài liệu đã upload (`academic_uploads` volume):**

  ```bash
  docker run --rm -v mentorai_academic_uploads:/data -v $(pwd):/backup alpine tar czf /backup/academic_uploads_backup.tar.gz -C /data .
  ```
