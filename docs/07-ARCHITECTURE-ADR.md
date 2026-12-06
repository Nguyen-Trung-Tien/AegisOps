# 07 — System Architecture, Folder Structure & ADRs

---

## 1. Cấu trúc Thư mục Chuẩn Production

Dự án tách hoàn toàn `backend/` và `frontend/` độc lập, điều phối hạ tầng local qua `docker-compose.yml` và `.env` ở thư mục gốc.

```text
AegisOps/
├── docker-compose.yml            # PostgreSQL 17 (5433), Valkey/Redis, MinIO, Mailpit
├── .env.example                  # Mẫu biến môi trường (không chứa secret thật)
├── docs/                         # 8 tài liệu đặc tả chuẩn Production
├── .agents/                      # Rules, Skills, Workflows quản trị AI Agent
├── backend/
│   ├── package.json
│   ├── tsconfig.json             # strict: true, noUncheckedIndexedAccess: true
│   ├── drizzle.config.ts
│   └── src/
│       ├── main.ts               # Helmet, CookieParser, Swagger/Scalar, Pino, OTel
│       ├── app.module.ts
│       ├── common/               # Config, Result Pattern, Guards (JWT, Workspace, Roles), Filters, Interceptors
│       ├── infrastructure/       # Drizzle DB, Redis/Valkey, BullMQ, S3 Port/Adapter, Mailer (React Email), SSE Bus
│       └── modules/              # 12 module theo Clean Architecture (domain, application, infrastructure, presentation)
│           ├── auth/
│           ├── workspaces/
│           ├── assets/
│           ├── handovers/
│           ├── tech-debt/
│           ├── change-requests/
│           ├── freeze-windows/
│           ├── jit-access/
│           ├── firewall/
│           ├── audit-logs/
│           └── health/
└── frontend/
    ├── package.json
    ├── biome.json                # Lint + Format
    ├── next.config.ts            # Turbopack + next-intl
    ├── messages/
    │   ├── vi/                   # common.json, errors.json, + 6 feature namespaces
    │   └── en/                   # common.json, errors.json, + 6 feature namespaces
    └── src/
        ├── app/                  # Next.js App Router ([locale]/(app)/...)
        ├── lib/
        │   ├── api/
        │   │   ├── schema.d.ts   # Tự động sinh từ openapi-typescript (CẤM SỬA TAY)
        │   │   └── client.ts     # openapi-fetch client + auth/error interceptor
        │   ├── query-client.ts   # TanStack Query v5 config
        │   └── stores/           # Zustand (chỉ Sidebar & Minimal Focus UI state)
        ├── components/
        │   ├── ui/               # shadcn/ui
        │   └── shared/           # AppShell, RoleGate, HoldToConfirm, JsonDiffViewer
        └── features/             # 6 feature modules (hooks, schemas, components)
```

---

## 2. Architecture Decision Records (ADRs)

### ADR-01: Đồng bộ Type End-to-End qua OpenAPI Codegen
- **Quyết định:** Backend định nghĩa DTO bằng `nestjs-zod` + `@nestjs/swagger`, xuất OpenAPI 3.1 JSON (hiển thị qua `@scalar/nestjs-api-reference`). Frontend sinh `schema.d.ts` bằng `openapi-typescript` và gọi API duy nhất qua `openapi-fetch`.
- **Hệ quả:** Cấm tuyệt đối dùng Axios và cấm viết tay TypeScript interface cho API payload ở Frontend. Mọi thay đổi schema ở Backend được phát hiện ngay tại bước typecheck của Frontend.

### ADR-02: Clean Architecture Thực dụng & Result Pattern
- **Quyết định:** Mỗi module Backend chia 4 lớp: `domain` (entities, pure gate/state rules), `application` (use-cases, ports), `infrastructure` (Drizzle repositories, BullMQ/S3 adapters), `presentation` (NestJS controllers, Zod DTOs).
- **Hệ quả:** Logic nghiệp vụ thuần túy (như tính lãi kép, kiểm tra SoD, kiểm tra 4 luật chặn CR) độc lập với framework, dễ kiểm thử đơn vị bằng Vitest và không rò rỉ chi tiết SQL lên Controller.

### ADR-03: Độ chính xác Toán học & Khóa Transaction (`decimal.js` + `SELECT ... FOR UPDATE`)
- **Quyết định:** Mọi phép tính lãi kép và tổng nợ sử dụng `decimal.js` với `Decimal.ROUND_HALF_UP` (2 chữ số thập phân) kết hợp cột PostgreSQL `numeric(10,2)` / `numeric(5,4)`. Mọi cập nhật trạng thái liên quan đến trần nợ hoặc đổi chủ sở hữu Asset dùng `SELECT ... FOR UPDATE` trong Drizzle Transaction.
- **Hệ quả:** Loại bỏ hoàn toàn sai số dấu phẩy động (`0.1 + 0.2 !== 0.3`) và ngăn chặn race condition khi duyệt CR song song với worker tính lãi.

### ADR-04: Port-Adapter cho BullMQ, SSE, S3 & Email
- **Quyết định:** Giao tiếp với hạ tầng ngoài qua các Port interface trong `application/ports/`:
  - `JobSchedulerPort` -> Adapter BullMQ (`@nestjs/bullmq` trên Redis/Valkey) cho Repeatable Job thứ Hai 00:00 UTC, Delayed Job thu hồi JIT đúng giây `expires_at`, và Digest Batch khi kết thúc `IN_FLOW`.
  - `RealtimeEventPort` -> Adapter `@nestjs/event-emitter` phát tới SSE Stream Controller.
  - `ObjectStoragePort` -> Adapter `@aws-sdk/client-s3` + `s3-request-presigner` (MinIO local / Cloudflare R2 production).
  - `MailerPort` -> Adapter React Email + Nodemailer (Mailpit local) / Resend (production).

### ADR-05: Observability & Health Check
- **Quyết định:** Chuẩn hóa structured logging bằng `nestjs-pino` (gắn `requestId` vào mọi log và `audit_logs.request_id`), trace phân tán với `@opentelemetry/sdk-node`, và endpoint `/health` dùng `@nestjs/terminus` kiểm tra đồng thời PostgreSQL 17 và Redis/Valkey.

### ADR-06: Hạ tầng Local qua Docker Compose & `.env`
- **Quyết định:** `docker-compose.yml` cung cấp 4 dịch vụ chuẩn: `postgres:17` (cổng host `5433`, db `aegisops_dev`), `valkey/valkey:8`, `minio/minio`, và `axllent/mailpit`. Toàn bộ thông tin kết nối, mật khẩu seed, JWT secret, S3 keys và `ENCRYPTION_KEY` chỉ được nạp qua `.env`.
