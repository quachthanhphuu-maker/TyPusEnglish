# Hướng Dẫn Chạy Nhanh TyPusEnglish (FE + BE + Database)

> **Lưu ý kiến trúc**: **Frontend (FE)** và **Backend (BE — API Routes & Server Actions)** chạy **chung** trong ứng dụng Next.js 14 tại `src/frontend` (`http://localhost:3000`). **Database** là PostgreSQL 16 tại `127.0.0.1:5433` (qua Docker Desktop hoặc WSL Ubuntu).

---

## 1. Yêu cầu môi trường
- Node.js 20+ & `pnpm`
- **PostgreSQL 16** qua **Docker Desktop** _hoặc_ **WSL Ubuntu** (đã cài sẵn)
- File biến môi trường `src/frontend/.env` / `src/frontend/.env.local` (tham khảo mẫu tại [src/frontend/.env.example](src/frontend/.env.example); **không** commit file `.env*`)

---

## 2. Cách 1 — Chạy nhanh 1 lệnh (Khuyên dùng)

Mở PowerShell tại thư mục gốc `D:\Tutor\TyPusEnglish` và chạy:

```powershell
# Chạy bình thường (tự bật PostgreSQL -> prisma generate/migrate -> chạy FE + BE)
.\start.ps1

# Hoặc chạy kèm seed tài khoản test lần đầu
.\start.ps1 -Seed
```

Script [start.ps1](start.ps1) sẽ tự động:
1. Kiểm tra & khởi động PostgreSQL (`127.0.0.1:5433`) qua Docker Compose (hoặc tự fallback sang WSL Ubuntu + `netsh portproxy`).
2. Cài package nếu thiếu `node_modules`, chạy `prisma generate` và `prisma migrate deploy`.
3. Khởi động **FE + BE** tại `http://localhost:3000`.
4. Nhấn `Ctrl + C` để dừng (tự đóng tiến trình giữ WSL).

---

## 3. Cách 2 — Chạy thủ công từng bước

### Bước 1: Khởi động Database (PostgreSQL 16 — port `5433`)
- **Nếu dùng Docker Desktop**:
  ```powershell
  docker compose up -d postgres --wait
  ```
- **Nếu dùng WSL Ubuntu** (mở 1 cửa sổ PowerShell riêng để giữ WSL không tự tắt):
  ```powershell
  wsl -d Ubuntu -u root sh -c "/usr/sbin/service postgresql start; exec sleep infinity"
  ```

### Bước 2: Đồng bộ Prisma & Migration
```powershell
cd D:\Tutor\TyPusEnglish\src\frontend
pnpm install
pnpm exec prisma generate
pnpm exec prisma migrate deploy
pnpm exec prisma migrate status
```

### Bước 3: Khởi động FE + BE (Next.js 14)
```powershell
cd D:\Tutor\TyPusEnglish\src\frontend

# Chế độ Development (Hot Reload)
pnpm dev

# Hoặc chế độ Production
pnpm build
pnpm start
```

---

## 4. Các đường dẫn kiểm tra nhanh

| Chức năng | URL |
| --- | --- |
| Trang chủ (VI / EN) | `http://localhost:3000/vi` · `http://localhost:3000/en` |
| Đăng nhập | `http://localhost:3000/vi/login` |
| Tutor Dashboard | `http://localhost:3000/vi/tutor` |
| Tutor AI Studio (Task 10) | `http://localhost:3000/vi/tutor/ai` |
| Operations Dashboard (Task 11) | `http://localhost:3000/vi/tutor/operations` |
| Student Dashboard & AI Tutor | `http://localhost:3000/vi/student` · `http://localhost:3000/vi/student/ai-tutor` |
| Parent Portal | `http://localhost:3000/vi/parent` |
| Trung tâm Trợ giúp & Báo lỗi | `http://localhost:3000/vi/help` |
| Health Probe API (BE + DB) | `http://localhost:3000/api/v1/ops/health` |

---

## 5. Lệnh kiểm thử & xử lý lỗi nhanh

```powershell
cd D:\Tutor\TyPusEnglish\src\frontend
pnpm lint       # Kiểm tra ESLint
pnpm typecheck  # Kiểm tra TypeScript
pnpm test       # Chạy toàn bộ unit + live PostgreSQL integration tests (cần DB đang bật)
pnpm build      # Kiểm tra production build
```

- **Lỗi không kết nối được `127.0.0.1:5433` khi dùng WSL sau khi khởi động lại máy**: IP của WSL có thể đổi. Chạy PowerShell **Run as Administrator** rồi chạy lại `.\start.ps1` (script sẽ tự cập nhật `netsh portproxy` sang IP WSL mới).
- **An toàn dữ liệu**: Tuyệt đối **không** chạy `prisma migrate reset` trên database có dữ liệu thật. Dùng [scripts/db-backup.ps1](scripts/db-backup.ps1) để sao lưu khi cần.
