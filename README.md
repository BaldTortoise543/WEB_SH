# EduLMS — Hệ thống Quản lý Dạy và Học (An toàn theo thiết kế)

Ứng dụng web LMS cho trung tâm giáo dục xây dựng bằng **Next.js 16 (App Router, TypeScript strict)**, **Tailwind CSS v4**, **Supabase (Auth + PostgreSQL + RLS + Private Storage)**, **Upstash Redis**, **Cloudflare Turnstile**, **Resend**, **Sentry**, và **GitHub Actions**.

---

## 1. Tính năng chính & Kiến trúc

- **Phân quyền 3 vai trò (`admin` / `teacher` / `student`)**: kiểm tra cả ở ứng dụng (`requireAuth`, `requireRole`, kiểm tra sở hữu lớp chống IDOR) lẫn tầng cơ sở dữ liệu (**Row Level Security** trên đủ 8 bảng + 2 private storage bucket).
- **Xác thực bảo mật**: Supabase Auth qua cookie `HttpOnly`, `Secure` (production), `SameSite=Lax`, xác minh email, quên mật khẩu, và **2FA (TOTP)**.
- **Chống spam & bot**: Rate Limit sliding window bằng Upstash Redis (`auth`: 5/phút, `upload`: 10/10 phút, `general`: 60/phút) + Cloudflare Turnstile trên form Đăng nhập / Đăng ký / Quên mật khẩu.
- **Upload tệp an toàn**: giới hạn 10MB, whitelist định dạng (`.pdf`, `.docx`, `.xlsx`, `.pptx`, `.png`, `.jpg`, `.jpeg`, `.txt`, `.zip`), kiểm tra **magic bytes**, chặn `.html/.svg/.js/.exe/.sh...`, đổi tên UUID, SHA-256, quét chữ ký nguy hiểm (+ hook VirusTotal API), tải bằng Signed URL ngắn hạn (5 phút).
- **Email giao dịch**: Resend với mẫu tiếng Việt đã escape HTML chống XSS.
- **Giám sát & kiểm toán**: Audit Log phía server, structured JSON logger che dữ liệu nhạy cảm, Sentry cho client/server/edge đã lọc PII (`sendDefaultPii: false`).
- **CI/CD & Backup tự động**: GitHub Actions chạy `lint`, `tsc`, `vitest`, `build`, `npm audit` và backup PostgreSQL mã hóa AES-256 hàng ngày (02:00 GMT+7, lưu artifact 14 ngày).

```mermaid
flowchart LR
  User["Người dùng (Admin / GV / HS)"] --> Turnstile["Cloudflare Turnstile"]
  User --> Vercel["Next.js 16 (Vercel)"]
  Vercel --> Upstash["Upstash Redis (Rate Limit)"]
  Vercel --> Supabase["Supabase (Auth, Postgres RLS, Private Storage)"]
  Vercel --> Resend["Resend (Email thông báo)"]
  Vercel --> Sentry["Sentry (Error Monitoring)"]
  GHA["GitHub Actions (CI + Backup GPG)"] --> Supabase
```

---

## 2. Hướng dẫn chạy Local từ đầu

1. **Cài đặt dependencies:**
   ```bash
   npm ci
   ```
2. **Tạo file môi trường:**
   ```bash
   cp .env.example .env.local
   ```
   Điền các giá trị thật vào `.env.local` (tuyệt đối không commit file này).
3. **Áp dụng database migration lên Supabase:**
   Chạy lần lượt 2 file sau trong **Supabase SQL Editor**:
   - `supabase/migrations/20261221000000_phase1_init.sql`
   - `supabase/migrations/20261221010000_phase2_scan_status.sql`
4. **Chạy server phát triển:**
   ```bash
   npm run dev
   ```
   Kiểm tra trạng thái hệ thống tại `http://localhost:3000/api/health`.
5. **Chạy kiểm tra chất lượng & bảo mật:**
   ```bash
   npm run lint
   npx tsc --noEmit
   npm test
   npm run build
   ```

---

## 3. Tạo tài khoản Admin đầu tiên (an toàn)

Không bao giờ tạo mật khẩu mặc định trong code. Hãy làm theo 2 bước:

1. Mở `/register`, đăng ký tài khoản email của quản trị viên (mặc định trigger sẽ gán `role = 'student'`) và **xác minh email**.
2. Chạy câu lệnh SQL sau trong **Supabase SQL Editor** (thay email bằng email thật của bạn):
   ```sql
   UPDATE public.profiles p
   SET role = 'admin', status = 'active'
   FROM auth.users u
   WHERE p.id = u.id
     AND u.email = 'admin-cua-ban@tenmien.com';
   ```
3. Đăng nhập lại → vào `/admin` và `/settings/security` để **bật ngay 2FA (TOTP)**.

---

## 4. Khôi phục dữ liệu từ bản backup `.sql.gz.gpg`

Tải artifact backup từ GitHub Actions → giải mã và nạp lại vào PostgreSQL:

```bash
# 1. Giải mã file backup (nhập BACKUP_PASSPHRASE khi được hỏi)
gpg --decrypt --output backup.sql.gz lms_backup_YYYYMMDD_HHMMSS.sql.gz.gpg

# 2. Giải nén
gunzip backup.sql.gz

# 3. Khôi phục vào database đích (kiểm tra kỹ DATABASE_URL trước khi chạy!)
psql "$TARGET_DATABASE_URL" < backup.sql
```

> Khuyến nghị: Test khôi phục định kỳ trên một database tạm (staging), không ghi đè trực tiếp lên production khi chưa xác minh dữ liệu.

---

## 5. Production Checklist (Trước khi mời giáo viên & học sinh)

- [ ] Đã nhập đủ biến môi trường trên **Vercel Settings → Environment Variables** (tách rõ `NEXT_PUBLIC_*` và biến server).
- [ ] Đã thêm **GitHub Repository Secrets**: `DATABASE_URL` và `BACKUP_PASSPHRASE`.
- [ ] Đã chạy thử thủ công workflow **Daily Encrypted Database Backup** (`workflow_dispatch`) và xác nhận artifact tải về giải mã được.
- [ ] Đã kiểm tra RLS trên đủ **8 bảng** (`profiles`, `classes`, `class_members`, `assignments`, `assignment_files`, `submissions`, `submission_files`, `audit_logs`) và 2 private bucket (`assignment-files`, `submission-files`).
- [ ] Đã tạo tài khoản Admin đầu tiên và **bật 2FA (TOTP)** cho toàn bộ Admin & Giáo viên.
- [ ] Đã xác minh domain gửi email trên Resend và thêm domain production vào Cloudflare Turnstile.
- [ ] Đã kiểm tra `GET /api/health` trả về `200 OK` và các security headers (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`).
- [ ] **Chuyển Supabase MCP sang chế độ chỉ đọc:** thêm tham số `read_only=true&project_ref=<YOUR_PROJECT_REF>` vào cấu hình MCP sau khi hoàn tất migration.

---

## 6. Giới hạn gói miễn phí & hướng nâng cấp

| Dịch vụ | Gói miễn phí (tham khảo) | Khi nào nên nâng cấp |
| --- | --- | --- |
| **Supabase** | 500MB DB, 1GB Storage, tạm dừng nếu không hoạt động 7 ngày | Khi > 200 học sinh thường xuyên hoặc cần backup tự động PITR / không ngủ đông |
| **Vercel** | Hobby (phi thương mại), bandwidth giới hạn | Khi vận hành chính thức cho trung tâm (nên lên Pro) |
| **Upstash Redis** | 10.000 lệnh/ngày (free tier) | Khi lưu lượng vượt ngưỡng rate limit mỗi ngày |
| **Resend** | ~3.000 email/tháng (~100/ngày) | Khi trung tâm gửi nhiều thông báo hàng loạt |
| **Sentry** | 5.000 error events/tháng | Khi cần lưu log lâu hơn hoặc nhiều thành viên theo dõi |
| **Cloudflare Turnstile** | Miễn phí cho nhu cầu cơ bản | Hiếm khi cần nâng cấp |
