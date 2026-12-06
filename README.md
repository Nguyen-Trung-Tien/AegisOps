# AegisOps — Engineering Governance & Discipline Operating System

**AegisOps** là hệ điều hành quản trị quy trình kỹ thuật, rủi ro vận hành và sự tập trung cho đội ngũ IT, với cơ chế **Cross-module Gates** giúp trạng thái rủi ro của một phân hệ tự động khóa hoặc mở quyền thực thi của phân hệ khác.

---

## 1. 12 Module Cốt lõi (MVP)

1. `Auth & Session` — JWT Access + HttpOnly Refresh Token, Argon2, Session Revoke, TOTP 2FA cho Break-Glass.
2. `Workspace & Team Management` — Cô lập Multi-tenant theo `workspace_id` qua `workspace_members`.
3. `RBAC & SoD Engine` — 4 vai trò (`ADMIN_SECURITY`, `TECH_LEAD`, `DEVELOPER`, `QA_PM`) + Phân tách nhiệm vụ chống tự duyệt.
4. `Tech Asset Registry` — Danh mục Service/Repo/DB/Cloud/Secret kèm Criticality, Owners và Dependency Graph.
5. `Bus-Factor & Handover Gate` — Cảnh báo SPOF (> 90 ngày), Dry-run Evidence (S3 Presigned), xác nhận hai chiều.
6. `Tech Debt Ledger` — Sổ cái nợ kỹ thuật `numeric(10,2)` và biến động lãi bất biến (`debt_interest_logs`).
7. `Compounding Interest & Debt Ceiling Gate` — BullMQ tính lãi kép hàng tuần bằng `decimal.js`, tự động đóng băng `FROZEN_FOR_REFACTOR`.
8. `IT Change & Release Management (ITIL)` — CR `STANDARD`/`NORMAL`/`EMERGENCY`, Rollback Gate, Post-Incident Review (PIR).
9. `Freeze Window & Cross-Gate Policy` — Chặn CR `NORMAL` khi Asset bị đóng băng hoặc rơi vào cửa sổ đóng băng.
10. `JIT Access & Break-Glass Engine` — Cấp quyền tạm theo TTL gắn CR, thu hồi đúng giây, Break-Glass TOTP 2FA + giải trình 24h.
11. `Deep Work Firewall` — Chế độ `IN_FLOW`, Interrupt Quota, Digest Queue, Emergency Override & Trust Score.
12. `Immutable Audit Logs & Governance Dashboard` — Append-only Audit Log, JSON Diff Viewer, KPI Bento Dashboard, `/health`.

---

## 2. Tech Stack Chuẩn Production

- **Backend (`backend/`):** NestJS v11+ (SWC), TypeScript Strict, Drizzle ORM + PostgreSQL 17 (`localhost:5433`, `aegisops_dev`), `decimal.js`, BullMQ + Redis/Valkey, SSE, `nestjs-zod` + `@nestjs/swagger` + `@scalar/nestjs-api-reference`, `argon2`, `otplib`, `@aws-sdk/client-s3`, React Email, `nestjs-pino`, `@nestjs/terminus`, OpenTelemetry, Vitest + Testcontainers.
- **Frontend (`frontend/`):** Next.js App Router (Turbopack), React 19, Tailwind CSS v4, shadcn/ui, `lucide-react`, `motion`, `cmdk`, `vaul`, `sonner`, `react-hotkeys-hook`, Recharts, `@xyflow/react` + `dagre`, `diff`, TanStack Query v5 + `openapi-fetch` + `openapi-typescript`, TanStack Table v8, `nuqs`, `zustand`, `next-intl` (`vi`/`en`), Biome, Vitest + Playwright.
- **Hạ tầng Local (`docker-compose.yml`):** PostgreSQL 17 (port `5433`), Valkey/Redis, MinIO, Mailpit — cấu hình 100% qua `.env`.

---

## Quick Start

> **Yêu cầu:** Node.js `>= 22`, `pnpm`, và Docker (Docker Desktop / Docker Engine).

1. **Cấu hình biến môi trường (lần đầu):**
   Copy file `.env.example` sang `.env` ở thư mục gốc (và cấu hình `.env` trong `backend/`, `.env.local` trong `frontend/` theo `.env.example` tương ứng nếu chưa có), sau đó thay các giá trị `change_me_*`.

2. **Khởi tạo toàn bộ dự án (lần đầu):**
   ```bash
   pnpm run setup
   ```
   Lệnh này sẽ khởi động Docker infra (`postgres`, `redis`, `minio`, `mailpit`) và chờ healthy, cài đặt dependencies cho `backend/` & `frontend/`, chạy Drizzle migration (`db:migrate`) và seed dữ liệu mẫu idempotent (`db:seed`).

3. **Chạy phát triển (hàng ngày):**
   ```bash
   pnpm run dev
   ```
   Lệnh này tự động đảm bảo Docker infra đang chạy, sau đó khởi chạy song song **API** (`backend/`) và **WEB** (`frontend/`) trên một terminal duy nhất.

4. **Các lệnh hữu ích khác:**
   - `pnpm run verify` — Chạy tuần tự `typecheck` & `test` (Backend) và `typecheck`, `lint` (Biome), `check:i18n` (Frontend).
   - `pnpm run infra:up` / `pnpm run infra:down` — Bật/tắt các container hạ tầng Docker.

---

## 3. Tài liệu Đặc tả (`docs/`)

| Tài liệu | Nội dung |
| :--- | :--- |
| [01-PRD.md](docs/01-PRD.md) | Yêu cầu chức năng 12 module & phi chức năng |
| [02-RBAC-SOD-MATRIX.md](docs/02-RBAC-SOD-MATRIX.md) | Ma trận phân quyền 4 Roles, SoD & Multi-tenant |
| [03-WORKFLOWS-STATE-MACHINE.md](docs/03-WORKFLOWS-STATE-MACHINE.md) | 6 State Machines, Cross-module Gates & 15 Edge Cases |
| [04-DATABASE-ERD.md](docs/04-DATABASE-ERD.md) | ERD, Data Dictionary, Indexes & Migration Rules |
| [05-API-CONTRACT-ERRORS.md](docs/05-API-CONTRACT-ERRORS.md) | REST/SSE Endpoints & Error Code Catalog |
| [06-DESIGN-SYSTEM-UI.md](docs/06-DESIGN-SYSTEM-UI.md) | Design Tokens, 6 Màn hình, Anti-Scroll & i18n |
| [07-ARCHITECTURE-ADR.md](docs/07-ARCHITECTURE-ADR.md) | Cấu trúc thư mục & Architecture Decision Records |
| [08-ROADMAP-TESTING.md](docs/08-ROADMAP-TESTING.md) | Roadmap theo Phase, Chiến lược Test & Quality Gates |

---

## 4. Quản trị AI Agent

Hệ thống quy tắc và kỹ năng cho AI Coding Agents nằm tại [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md), [.cursor/rules/00-aegisops.mdc](.cursor/rules/00-aegisops.mdc), [.github/copilot-instructions.md](.github/copilot-instructions.md) và thư mục `.agents/`.
