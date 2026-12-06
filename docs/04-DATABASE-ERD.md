# 04 — Database ERD, Data Dictionary & Migration Rules

> **Hệ quản trị CSDL:** PostgreSQL 17 (`localhost`, port `5433`, database: `aegisops_dev` qua `.env`)  
> **ORM & Driver:** Drizzle ORM + `drizzle-kit` + `postgres` (`postgres.js`)

---

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ workspace_members : "joins"
    workspaces ||--o{ workspace_members : "contains"
    workspaces ||--o{ tech_assets : "owns"
    workspaces ||--o{ freeze_windows : "defines"
    workspaces ||--o{ audit_logs : "records"

    tech_assets ||--o{ asset_dependencies : "source"
    tech_assets ||--o{ asset_dependencies : "target"
    tech_assets ||--o{ handover_checklists : "undergoes"
    tech_assets ||--o{ tech_debt_entries : "accumulates"
    tech_assets ||--o{ change_requests : "receives"
    tech_assets ||--o{ access_grants : "scoped_to"

    handover_checklists ||--o{ handover_items : "contains"
    tech_debt_entries ||--o{ debt_interest_logs : "compounds_into"
    change_requests ||--o{ access_grants : "spawns"

    users ||--o{ focus_sessions : "enters"
    users ||--o{ interrupt_requests : "sends_or_receives"
```

---

## 2. Data Dictionary (Chi tiết Bảng & Cột)

### 2.1. `users` & `sessions` & `workspaces` & `workspace_members`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `users` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Định danh toàn cục |
| | `email` | `varchar(255)` | `NOT NULL UNIQUE` | Chuẩn hóa lowercase |
| | `full_name` | `varchar(120)` | `NOT NULL` | Tên hiển thị |
| | `password_hash` | `text` | `NOT NULL` | Băm Argon2id |
| | `totp_secret_encrypted` | `text` | `NULL` | Mã hóa AES-256-GCM dùng `ENCRYPTION_KEY` trong `.env` |
| | `totp_enabled` | `boolean` | `NOT NULL DEFAULT false` | Bắt buộc `true` cho Break-Glass |
| | `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `sessions` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `refresh_token_hash` | `text` | `NOT NULL` | Hash SHA-256 của Refresh Token |
| | `user_agent`, `ip_address` | `text` | `NULL` | Thông tin thiết bị |
| | `expires_at` | `timestamptz` | `NOT NULL` | |
| | `revoked_at` | `timestamptz` | `NULL` | Khác NULL khi đã thu hồi |
| `workspaces` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `slug` | `varchar(64)` | `NOT NULL UNIQUE` | |
| | `name` | `varchar(120)` | `NOT NULL` | |
| | `deleted_at` | `timestamptz` | `NULL` | Soft delete |
| `workspace_members` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `role` | `varchar(32)` | `NOT NULL CHECK (role IN ('ADMIN_SECURITY','TECH_LEAD','DEVELOPER','QA_PM'))` | |
| | `trust_score` | `integer` | `NOT NULL DEFAULT 100 CHECK (trust_score BETWEEN 0 AND 100)` | Điểm tin cậy Deep Work |
| | `override_blocked_until` | `timestamptz` | `NULL` | Khóa quyền override 7 ngày khi `< 50` |

### 2.2. `tech_assets` & `asset_dependencies`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `tech_assets` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `code` | `varchar(64)` | `NOT NULL` | Unique per workspace (partial) |
| | `name` | `varchar(160)` | `NOT NULL` | |
| | `type` | `varchar(32)` | `NOT NULL CHECK (type IN ('SERVICE','REPO','DATABASE','CLOUD_ACCOUNT','SECRET_GROUP'))` | |
| | `criticality` | `varchar(16)` | `NOT NULL CHECK (criticality IN ('CRITICAL','HIGH','MEDIUM','LOW'))` | |
| | `status` | `varchar(32)` | `NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FROZEN_FOR_REFACTOR','DECOMMISSIONED'))` | |
| | `debt_ceiling_hours` | `numeric(10,2)` | `NOT NULL CHECK (debt_ceiling_hours > 0)` | Trần nợ kỹ thuật |
| | `current_debt_hours` | `numeric(10,2)` | `NOT NULL DEFAULT 0.00` | Tổng `accrued_hours` đang `OPEN` |
| | `primary_owner_id` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `backup_owner_id` | `uuid` | `NULL REFERENCES users(id)` | |
| | `last_backup_verified_at` | `timestamptz` | `NULL` | Tính SPOF (> 90 ngày) |
| | `version` | `integer` | `NOT NULL DEFAULT 1` | Optimistic locking |
| | `deleted_at` | `timestamptz` | `NULL` | Soft delete |
| `asset_dependencies` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `source_asset_id` | `uuid` | `NOT NULL REFERENCES tech_assets(id)` | |
| | `target_asset_id` | `uuid` | `NOT NULL REFERENCES tech_assets(id)` | `CHECK (source_asset_id <> target_asset_id)` |
| | `dependency_type` | `varchar(16)` | `NOT NULL CHECK (dependency_type IN ('HARD','SOFT'))` | |

### 2.3. `handover_checklists` & `handover_items`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `handover_checklists` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `asset_id` | `uuid` | `NOT NULL REFERENCES tech_assets(id)` | |
| | `from_user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `to_user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | `CHECK (from_user_id <> to_user_id)` |
| | `status` | `varchar(32)` | `NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED','DRY_RUN_PENDING','DRY_RUN_SUBMITTED','SIGNED_OFF','COMPLETED','CANCELLED'))` | |
| | `receiver_confirmed` | `boolean` | `NOT NULL DEFAULT false` | Xác nhận của người nhận |
| | `signed_off_by` | `uuid` | `NULL REFERENCES users(id)` | |
| | `completed_at` | `timestamptz` | `NULL` | |
| | `version` | `integer` | `NOT NULL DEFAULT 1` | |
| `handover_items` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `checklist_id` | `uuid` | `NOT NULL REFERENCES handover_checklists(id)` | |
| | `title` | `varchar(200)` | `NOT NULL` | |
| | `dry_run_evidence_url` | `text` | `NULL` | Object URL/key từ S3 Presigned |
| | `verified_at` | `timestamptz` | `NULL` | |

### 2.4. `tech_debt_entries` & `debt_interest_logs`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `tech_debt_entries` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `asset_id` | `uuid` | `NOT NULL REFERENCES tech_assets(id)` | |
| | `title` | `varchar(200)` | `NOT NULL` | |
| | `description` | `text` | `NOT NULL` | |
| | `pr_url` | `text` | `NOT NULL` | PR phát sinh nợ |
| | `principal_hours` | `numeric(10,2)` | `NOT NULL CHECK (principal_hours > 0)` | Nợ gốc |
| | `weekly_interest_rate` | `numeric(5,4)` | `NOT NULL CHECK (weekly_interest_rate >= 0)` | VD: `0.1000` = 10%/tuần |
| | `accrued_hours` | `numeric(10,2)` | `NOT NULL` | Tổng giờ hiện tại |
| | `status` | `varchar(24)` | `NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PAYING_OFF','PAID','WAIVED'))` | |
| | `created_by` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `approved_payoff_by` | `uuid` | `NULL REFERENCES users(id)` | SoD: `<> created_by` |
| | `refactor_pr_url` | `text` | `NULL` | Bắt buộc khi `PAID` |
| | `version` | `integer` | `NOT NULL DEFAULT 1` | |
| `debt_interest_logs` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | **Append-only** |
| | `debt_entry_id` | `uuid` | `NOT NULL REFERENCES tech_debt_entries(id)` | |
| | `week_index` | `integer` | `NOT NULL` | Tuần thứ n |
| | `previous_hours` | `numeric(10,2)` | `NOT NULL` | |
| | `interest_added` | `numeric(10,2)` | `NOT NULL` | |
| | `new_total_hours` | `numeric(10,2)` | `NOT NULL` | |
| | `calculated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

### 2.5. `change_requests` & `freeze_windows`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `change_requests` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `asset_id` | `uuid` | `NOT NULL REFERENCES tech_assets(id)` | |
| | `code` | `varchar(32)` | `NOT NULL` | Định dạng `CR-YYYY-NNNN` |
| | `type` | `varchar(24)` | `NOT NULL CHECK (type IN ('STANDARD','NORMAL','EMERGENCY'))` | |
| | `is_refactor_only` | `boolean` | `NOT NULL DEFAULT false` | Cho phép chạy khi Asset `FROZEN` |
| | `title` | `varchar(200)` | `NOT NULL` | |
| | `pr_url` | `text` | `NOT NULL` | |
| | `rollback_plan` | `text` | `NOT NULL` | Tối thiểu 30 ký tự khi submit |
| | `post_deploy_test_plan` | `text` | `NOT NULL` | Tối thiểu 30 ký tự khi submit |
| | `scheduled_start`, `scheduled_end` | `timestamptz` | `NOT NULL` | `CHECK (scheduled_end > scheduled_start)` |
| | `status` | `varchar(32)` | `NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PENDING_APPROVAL','APPROVED','IN_PROGRESS','DEPLOYED','ROLLED_BACK','CLOSED','REJECTED'))` | |
| | `created_by` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `approved_by` | `uuid` | `NULL REFERENCES users(id)` | SoD: `<> created_by` |
| | `pir_report_url` | `text` | `NULL` | Bắt buộc khi `ROLLED_BACK -> CLOSED` |
| | `version` | `integer` | `NOT NULL DEFAULT 1` | |
| `freeze_windows` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `name` | `varchar(120)` | `NOT NULL` | |
| | `start_at`, `end_at` | `timestamptz` | `NOT NULL` | `CHECK (end_at > start_at)` |
| | `is_active` | `boolean` | `NOT NULL DEFAULT true` | |

### 2.6. `access_grants`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `access_grants` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `asset_id` | `uuid` | `NOT NULL REFERENCES tech_assets(id)` | |
| | `cr_id` | `uuid` | `NULL REFERENCES change_requests(id)` | Nullable cho Break-Glass |
| | `grant_type` | `varchar(24)` | `NOT NULL CHECK (grant_type IN ('CR_BOUND','BREAK_GLASS'))` | |
| | `scope` | `varchar(24)` | `NOT NULL CHECK (scope IN ('READ_ONLY','DEPLOY','DB_WRITE','ADMIN'))` | |
| | `status` | `varchar(24)` | `NOT NULL CHECK (status IN ('SCHEDULED','ACTIVE','REVOKED','EXPIRED'))` | |
| | `starts_at`, `expires_at` | `timestamptz` | `NOT NULL` | |
| | `revoked_at` | `timestamptz` | `NULL` | |
| | `revoked_by` | `uuid` | `NULL REFERENCES users(id)` | |
| | `break_glass_reason` | `text` | `NULL` | Bắt buộc khi `BREAK_GLASS` |
| | `post_hoc_review_due_at` | `timestamptz` | `NULL` | `now() + 24h` |
| | `post_hoc_reviewed_by` | `uuid` | `NULL REFERENCES users(id)` | SoD: `<> user_id` |

### 2.7. `focus_sessions`, `interrupt_requests`, `audit_logs`

| Bảng | Cột | Kiểu PostgreSQL | Ràng buộc / Mặc định | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| `focus_sessions` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | |
| | `status` | `varchar(24)` | `NOT NULL CHECK (status IN ('IN_FLOW','AVAILABLE'))` | |
| | `starts_at`, `ends_at` | `timestamptz` | `NOT NULL` | |
| | `daily_interrupt_quota` | `integer` | `NOT NULL DEFAULT 2` | |
| | `used_interrupts` | `integer` | `NOT NULL DEFAULT 0` | |
| `interrupt_requests` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `sender_id`, `target_user_id` | `uuid` | `NOT NULL REFERENCES users(id)` | `sender_id <> target_user_id` |
| | `priority` | `varchar(16)` | `NOT NULL CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL'))` | |
| | `title` | `varchar(200)` | `NOT NULL` | |
| | `context_url` | `text` | `NULL` | |
| | `is_override` | `boolean` | `NOT NULL DEFAULT false` | |
| | `status` | `varchar(24)` | `NOT NULL CHECK (status IN ('QUEUED_FOR_DIGEST','DELIVERED','ACKNOWLEDGED','RESOLVED'))` | |
| | `abuse_flagged` | `boolean` | `NOT NULL DEFAULT false` | |
| | `delivered_at` | `timestamptz` | `NULL` | |
| `audit_logs` | `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | **Append-only** |
| | `workspace_id` | `uuid` | `NOT NULL REFERENCES workspaces(id)` | |
| | `actor_id` | `uuid` | `NULL REFERENCES users(id)` | NULL nếu là System Worker |
| | `entity_type` | `varchar(48)` | `NOT NULL` | VD: `tech_assets`, `change_requests` |
| | `entity_id` | `uuid` | `NOT NULL` | |
| | `action` | `varchar(64)` | `NOT NULL` | VD: `CR_APPROVED`, `ASSET_FROZEN` |
| | `before_state`, `after_state` | `jsonb` | `NULL` | Phục vụ JSON Diff Viewer |
| | `request_id` | `varchar(64)` | `NULL` | Khớp `nestjs-pino` `requestId` |
| | `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

---

## 3. Chiến lược Index

1. **Partial Unique Indexes (Soft Delete):**
   - `CREATE UNIQUE INDEX uq_tech_assets_ws_code ON tech_assets(workspace_id, code) WHERE deleted_at IS NULL;`
   - `CREATE UNIQUE INDEX uq_workspaces_slug ON workspaces(slug) WHERE deleted_at IS NULL;`
   - `CREATE UNIQUE INDEX uq_workspace_members_pair ON workspace_members(workspace_id, user_id);`
   - `CREATE UNIQUE INDEX uq_debt_interest_week ON debt_interest_logs(debt_entry_id, week_index);`
   - `CREATE UNIQUE INDEX uq_cr_ws_code ON change_requests(workspace_id, code);`
2. **Foreign Key & Composite Query Indexes:**
   - `idx_tech_assets_ws_status ON tech_assets(workspace_id, status) WHERE deleted_at IS NULL;`
   - `idx_debt_entries_ws_asset_status ON tech_debt_entries(workspace_id, asset_id, status);`
   - `idx_cr_ws_status_sched ON change_requests(workspace_id, status, scheduled_start, scheduled_end);`
   - `idx_freeze_windows_ws_active ON freeze_windows(workspace_id, is_active, start_at, end_at);`
   - `idx_grants_ws_user_status ON access_grants(workspace_id, user_id, status, expires_at);`
   - `idx_interrupts_target_status ON interrupt_requests(workspace_id, target_user_id, status);`
   - `idx_audit_logs_ws_entity_time ON audit_logs(workspace_id, entity_type, entity_id, created_at DESC);`

---

## 4. Quy tắc Migration & Seed

- **Append-only Migrations:** Sử dụng `drizzle-kit generate` tạo file SQL đánh số tuần tự. Cấm tuyệt đối chỉnh sửa file migration đã chạy ở môi trường chung; mọi thay đổi cấu trúc phải tạo migration mới.
- **Idempotent Seed (`seed.ts`):** Mọi bản ghi mẫu sử dụng `INSERT ... ON CONFLICT DO NOTHING` hoặc `ON CONFLICT DO UPDATE` theo khóa tự nhiên (`email`, `slug`, `code`). Mật khẩu tài khoản seed đọc từ biến môi trường `SEED_DEFAULT_PASSWORD` trong `.env` (cấm hardcode).
