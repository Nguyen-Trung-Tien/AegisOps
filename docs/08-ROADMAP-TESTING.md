# 08 — Roadmap Triển khai, Chiến lược Kiểm thử & Quality Gates

---

## 1. Roadmap Triển khai theo Phase

| Phase | Thời lượng | Phạm vi Module & Hạ tầng | Deliverable Đo lường được |
| :--- | :---: | :--- | :--- |
| **Phase 1: Foundation & Auth** | Tuần 1 | `docker-compose.yml`, Drizzle schema + migration đầu tiên, `Auth & Session` (Argon2, JWT, HttpOnly Cookie, TOTP 2FA), `Workspace & RBAC/SoD Guards`, `/health`, Next.js App Shell + `next-intl` + OpenAPI typegen. | `docker compose up -d` xanh; `/health` trả `200`; `openapi-typescript` sinh `schema.d.ts` thành công; Login/Refresh/Logout + `AppShell` chạy đủ 360px -> Desktop. |
| **Phase 2: Assets, Handover & Tech Debt** | Tuần 2 | `Tech Asset Registry` + Blast Radius Graph (`@xyflow/react`), `Bus-Factor & Handover Gate` (S3 Presigned URL, `receiver_confirmed`, Atomic Swap), `Tech Debt Ledger` + BullMQ Repeatable Job lãi kép (`decimal.js`) + `FROZEN_FOR_REFACTOR`. | Unit tests `decimal.js` đạt 100% pass; Integration test với Testcontainers chứng minh `current_debt_hours >= debt_ceiling_hours` tự động đóng băng Asset và Handover `COMPLETED` thu hồi Grant cũ. |
| **Phase 3: ITIL CR Cross-Gates & JIT Engine** | Tuần 3 | `Change Requests` + `Freeze Windows` (đủ 4 luật chặn + PIR), `JIT Access & Break-Glass` (Delayed Job thu hồi đúng giây, Hold-to-Confirm 1.5s + TOTP 2FA, luật phạt quá hạn 24h), SSE Stream. | E2E Playwright xác minh luồng CR bị chặn bởi `FROZEN_FOR_REFACTOR` / `freeze_windows` / SoD; Break-Glass bắn SSE + Mailpit email và chặn tạo CR sau 24h quá hạn. |
| **Phase 4: Deep Work Firewall, Audit & Hardening** | Tuần 4 | `Deep Work Firewall` (`IN_FLOW`, Digest Batch, `Flag Abuse` trừ `trust_score`), `Immutable Audit Logs` + JSON Diff Viewer, `Governance Bento Dashboard` (Interactive Debt Simulator), OpenTelemetry, Security Audit. | Toàn bộ Quality Gates xanh; 0 lỗi Biome/TS Strict; coverage Backend domain/application >= 85%; Playwright E2E pass 100% luồng Cross-module Gates. |

---

## 2. Chiến lược Kiểm thử (Testing Strategy)

### 2.1. Backend Testing (`backend/`)
- **Unit Tests (Vitest):**
  - Kiểm thử toàn bộ Domain Services thuần túy: công thức lãi kép `decimal.js` (biên làm tròn `ROUND_HALF_UP`), tính `is_spof` (> 90 ngày), đánh giá 4 luật chặn CR, và chuyển trạng thái State Machine.
- **Integration Tests (Vitest + Supertest + `@testcontainers/postgresql` + `@faker-js/faker`):**
  - Khởi chạy PostgreSQL 17 thực trên Testcontainers để kiểm thử Transaction `SELECT ... FOR UPDATE`, Optimistic Locking (`version`), Partial Unique Indexes (`WHERE deleted_at IS NULL`), RBAC/SoD Guards, và cô lập `workspace_id`.
- **Worker & Port Tests:**
  - Kiểm thử idempotency của BullMQ Repeatable Job (`week_index`) và Delayed Job thu hồi JIT Access.

### 2.2. Frontend Testing (`frontend/`)
- **Component & Hook Tests (Vitest + React Testing Library):**
  - Kiểm thử `RoleGate`, `HoldToConfirmButton` (đủ 1.5s mới kích hoạt), Interactive Debt Simulator tính toán khớp với công thức Backend, và `errors.json` dịch đầy đủ `error.code`.
- **E2E Tests (Playwright):**
  - Luồng 1: Tạo Tech Debt -> Chạy tính lãi -> Asset chuyển `FROZEN_FOR_REFACTOR` -> Thử duyệt CR `NORMAL` bị chặn `CR_BLOCKED_ASSET_FROZEN` -> Duyệt CR `is_refactor_only` thành công -> Trả nợ mở khóa Asset.
  - Luồng 2: Kích hoạt Break-Glass (Hold 1.5s + TOTP) -> Nhận cảnh báo SSE -> Quá hạn 24h bị chặn tạo CR (`JIT_BREAK_GLASS_REVIEW_OVERDUE`).
  - Luồng 3: Bật `IN_FLOW` -> Gửi `LOW` interrupt vào Digest Queue -> Gửi `is_override` -> Bấm `Flag Abuse` cho tới khi `trust_score < 50` -> Xác nhận bị khóa override (`FIREWALL_TRUST_SCORE_LOW`).

---

## 3. Quality Gates Bắt buộc trước khi Merge

1. **TypeScript Strict:** `tsc --noEmit` đạt 0 lỗi ở cả `backend/` và `frontend/` (bắt buộc `noUncheckedIndexedAccess: true`).
2. **Lint & Format:** Biome (`npx biome check .`) đạt 0 lỗi và 0 cảnh báo bất hợp lệ.
3. **OpenAPI Sync Check:** Không có sai lệch giữa OpenAPI schema của Backend và `frontend/src/lib/api/schema.d.ts`.
4. **i18n Parity Check:** Mọi `error.code` trong Backend Error Catalog đều tồn tại đồng thời trong `messages/vi/errors.json` và `messages/en/errors.json`.
5. **Security & Secret Scan:** Không chứa mật khẩu, API key, JWT secret hoặc chuỗi thông báo lỗi hardcode trong mã nguồn.
