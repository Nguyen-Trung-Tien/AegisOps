# 05 — API Contract, SSE Events & Error Code Catalog

> **Pipeline đồng bộ Type:** `nestjs-zod` + `@nestjs/swagger` -> OpenAPI 3.1 JSON -> `@scalar/nestjs-api-reference` (UI Docs) -> `openapi-typescript` + `openapi-fetch` (Frontend).  
> **Quy tắc bất biến:** Cấm dùng Axios ở Frontend; cấm viết tay API TypeScript interfaces ở Frontend; Backend không trả về chuỗi thông báo lỗi hardcode — chỉ trả về `error.code` và `error.params` để Frontend dịch qua `messages/{locale}/errors.json`.

---

## 1. Response Envelope & Pagination

### 1.1. Standard Response Envelope
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req_01J...",
    "timestamp": "2026-12-06T05:20:00.000Z",
    "pagination": {
      "page": 1,
      "limit": 20,
      "totalItems": 142,
      "totalPages": 8
    }
  },
  "error": null
}
```

### 1.2. Error Response Envelope
```json
{
  "success": false,
  "data": null,
  "meta": {
    "requestId": "req_01J...",
    "timestamp": "2026-12-06T05:20:00.000Z"
  },
  "error": {
    "code": "CR_BLOCKED_ASSET_FROZEN",
    "params": {
      "assetCode": "PAY-CORE",
      "currentDebtHours": "42.50",
      "debtCeilingHours": "40.00"
    }
  }
}
```

### 1.3. Quy ước Query Filter, Sort & Pagination
- `page` (default `1`), `limit` (default `20`, max `100`).
- `sortBy` (whitelist cột hợp lệ trên từng endpoint), `sortOrder` (`asc | desc`).
- `search` (tìm theo `code` / `title` / `name`), `status`, `criticality`, `assetId`.

---

## 2. Danh mục REST & SSE Endpoints (`/api/v1`)

### 2.1. Health & Auth & Session
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Ping PostgreSQL 17 & Redis/Valkey (`@nestjs/terminus`) | Public |
| `POST` | `/api/v1/auth/login` | Đăng nhập, trả Access Token + set `HttpOnly` Refresh Cookie | Public |
| `POST` | `/api/v1/auth/refresh` | Xoay vòng Refresh Token | Cookie |
| `POST` | `/api/v1/auth/logout` | Thu hồi phiên hiện tại & xóa cookie | Authenticated |
| `POST` | `/api/v1/auth/totp/setup` | Sinh URI & secret TOTP (`otplib`) cho Break-Glass | Authenticated |
| `POST` | `/api/v1/auth/totp/verify` | Kích hoạt TOTP 2FA | Authenticated |
| `GET` | `/api/v1/auth/sessions` | Liệt kê các phiên đang hoạt động | Authenticated |
| `DELETE` | `/api/v1/auth/sessions/:sessionId` | Thu hồi phiên cụ thể | Owner / `ADMIN_SECURITY` |

### 2.2. Workspaces & Members
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces` | Danh sách Workspace của user | Authenticated |
| `POST` | `/api/v1/workspaces` | Tạo Workspace mới | `ADMIN_SECURITY` |
| `GET` | `/api/v1/workspaces/:workspaceId/members` | Danh sách thành viên kèm `role`, `trust_score` | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/members` | Mời thành viên & gán vai trò | `ADMIN_SECURITY` |
| `PATCH` | `/api/v1/workspaces/:workspaceId/members/:memberId/role` | Cập nhật vai trò thành viên | `ADMIN_SECURITY` |

### 2.3. Tech Assets & Dependency Graph
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/assets` | Danh sách Asset (kèm cờ tính toán `is_spof`) | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/assets` | Tạo Tech Asset mới | `ADMIN_SECURITY`, `TECH_LEAD`, `DEVELOPER` |
| `PATCH` | `/api/v1/workspaces/:workspaceId/assets/:assetId` | Cập nhật thông tin / trần nợ (kiểm tra `version`) | `ADMIN_SECURITY`, `TECH_LEAD` |
| `DELETE` | `/api/v1/workspaces/:workspaceId/assets/:assetId` | Soft delete / `DECOMMISSIONED` | `ADMIN_SECURITY`, `TECH_LEAD` |
| `GET` | `/api/v1/workspaces/:workspaceId/assets/graph` | Trả về Nodes & Edges cho Blast Radius Graph | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/assets/dependencies` | Tạo cạnh phụ thuộc `HARD`/`SOFT` | `ADMIN_SECURITY`, `TECH_LEAD`, `DEVELOPER` |

### 2.4. Handover Gate & S3 Presigned Upload
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/handovers` | Danh sách quy trình bàn giao | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/handovers` | Khởi tạo bàn giao (`INITIATED`) | `ADMIN_SECURITY`, `TECH_LEAD`, Primary Owner |
| `POST` | `/api/v1/workspaces/:workspaceId/handovers/:handoverId/presign` | Cấp S3 Presigned PUT URL upload bằng chứng Dry-run | Sender / Receiver |
| `POST` | `/api/v1/workspaces/:workspaceId/handovers/:handoverId/items/:itemId/evidence` | Ghi nhận `dry_run_evidence_url` sau khi verify S3 `HeadObject` | Sender / Receiver |
| `POST` | `/api/v1/workspaces/:workspaceId/handovers/:handoverId/confirm` | Người nhận xác nhận `receiver_confirmed = true` | Receiver (`to_user_id`) |
| `POST` | `/api/v1/workspaces/:workspaceId/handovers/:handoverId/sign-off` | Ký duyệt `SIGNED_OFF` -> `COMPLETED` (Atomic Owner Swap + Revoke Grants) | `ADMIN_SECURITY`, `TECH_LEAD` (SoD) |

### 2.5. Tech Debt Ledger & Compounding Interest
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/tech-debts` | Danh sách khoản nợ kỹ thuật | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/tech-debts` | Ghi nhận khoản nợ mới (`OPEN`) | All Roles |
| `GET` | `/api/v1/workspaces/:workspaceId/tech-debts/:debtId/interest-logs` | Xem sổ cái biến động lãi từng tuần (`debt_interest_logs`) | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/tech-debts/:debtId/payoff` | Duyệt trả nợ (`PAID`, bắt buộc `refactor_pr_url`, SoD) | `ADMIN_SECURITY`, `TECH_LEAD` |
| `POST` | `/api/v1/workspaces/:workspaceId/tech-debts/:debtId/waive` | Miễn trừ nợ (`WAIVED`, ghi Audit Log) | `ADMIN_SECURITY`, `TECH_LEAD` |

### 2.6. Change Requests & Freeze Windows
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/change-requests` | Danh sách CR kèm trạng thái Gate | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/change-requests` | Tạo CR mới (`DRAFT`) — kiểm tra `JIT_BREAK_GLASS_REVIEW_OVERDUE` | All Roles |
| `POST` | `/api/v1/workspaces/:workspaceId/change-requests/:crId/submit` | Chuyển `DRAFT -> PENDING_APPROVAL` (kiểm tra Rollback & Test plan >= 30 chars) | Creator |
| `POST` | `/api/v1/workspaces/:workspaceId/change-requests/:crId/approve` | Duyệt CR (chạy đủ Gate Asset Frozen, Freeze Window, SoD) | `TECH_LEAD`, `QA_PM`, `ADMIN_SECURITY` |
| `POST` | `/api/v1/workspaces/:workspaceId/change-requests/:crId/reject` | Từ chối CR (`REJECTED`) | `TECH_LEAD`, `QA_PM`, `ADMIN_SECURITY` |
| `POST` | `/api/v1/workspaces/:workspaceId/change-requests/:crId/transition` | Chuyển `IN_PROGRESS` / `DEPLOYED` / `ROLLED_BACK` / `CLOSED` (kiểm tra PIR) | Authorized Role |
| `GET` | `/api/v1/workspaces/:workspaceId/freeze-windows` | Danh sách cửa sổ đóng băng | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/freeze-windows` | Tạo cửa sổ đóng băng | `ADMIN_SECURITY`, `TECH_LEAD` |

### 2.7. JIT Access & Break-Glass
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/jit-grants` | Danh sách quyền JIT kèm `expires_at` | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/jit-grants/break-glass` | Kích hoạt Break-Glass 60 phút (bắt buộc `totpCode` + `break_glass_reason`) | `ADMIN_SECURITY`, `TECH_LEAD`, `DEVELOPER` |
| `POST` | `/api/v1/workspaces/:workspaceId/jit-grants/:grantId/revoke` | Thu hồi quyền ngay lập tức (`REVOKED`) | `ADMIN_SECURITY`, `TECH_LEAD`, Owner |
| `POST` | `/api/v1/workspaces/:workspaceId/jit-grants/:grantId/post-hoc-review` | Duyệt giải trình Break-Glass 24h (SoD `<> user_id`) | `ADMIN_SECURITY`, `TECH_LEAD` |

### 2.8. Deep Work Firewall & Audit Logs & SSE
| Method | Endpoint | Mô tả | Roles |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/workspaces/:workspaceId/focus-sessions/me` | Trạng thái phiên `IN_FLOW` / `AVAILABLE` hiện tại | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/focus-sessions` | Bắt đầu hoặc kết thúc phiên Focus (`IN_FLOW` / `AVAILABLE`) | Member |
| `GET` | `/api/v1/workspaces/:workspaceId/interrupts` | Danh sách Interrupt Requests & Digest Queue | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/interrupts` | Gửi Interrupt / Emergency Override | Member |
| `POST` | `/api/v1/workspaces/:workspaceId/interrupts/:interruptId/flag-abuse` | Gắn cờ lạm dụng (trừ 25 điểm `trust_score`) | Target User |
| `GET` | `/api/v1/workspaces/:workspaceId/audit-logs` | Truy vấn Audit Logs (lọc theo entity/action/actor) | `ADMIN_SECURITY`, `TECH_LEAD`, `QA_PM` |
| `GET` | `/api/v1/workspaces/:workspaceId/events/stream` | **SSE Stream** đẩy sự kiện realtime (`asset.frozen`, `jit.break_glass`, `jit.revoked`, `firewall.override`, `digest.delivered`) | Member |

---

## 3. Error Code Catalog (Map 1:1 tới `messages/{locale}/errors.json`)

| Error Code | HTTP Status | Ngữ cảnh kích hoạt | Key trong `errors.json` |
| :--- | :---: | :--- | :--- |
| `AUTH_INVALID_CREDENTIALS` | `401` | Sai email hoặc mật khẩu | `errors.AUTH_INVALID_CREDENTIALS` |
| `AUTH_SESSION_REVOKED` | `401` | Access/Refresh token đã bị thu hồi | `errors.AUTH_SESSION_REVOKED` |
| `AUTH_FORBIDDEN_ROLE` | `403` | Role hiện tại không đủ quyền gọi endpoint | `errors.AUTH_FORBIDDEN_ROLE` |
| `WORKSPACE_ACCESS_DENIED` | `403` | Truy cập tài nguyên ngoài `workspace_id` hợp lệ | `errors.WORKSPACE_ACCESS_DENIED` |
| `SOD_SELF_APPROVAL_FORBIDDEN` | `403` | Tự duyệt CR, Tech Debt hoặc Break-Glass Post-hoc | `errors.SOD_SELF_APPROVAL_FORBIDDEN` |
| `CONFLICT_OPTIMISTIC_LOCK` | `409` | Sai lệch `version` khi cập nhật đồng thời | `errors.CONFLICT_OPTIMISTIC_LOCK` |
| `ASSET_CODE_DUPLICATE` | `409` | Trùng `code` trong cùng Workspace | `errors.ASSET_CODE_DUPLICATE` |
| `ASSET_SELF_DEPENDENCY_FORBIDDEN` | `400` | `source_asset_id === target_asset_id` | `errors.ASSET_SELF_DEPENDENCY_FORBIDDEN` |
| `ASSET_HAS_ACTIVE_DEPENDENCIES_OR_GRANTS` | `409` | Decommission Asset đang có CR hoặc JIT active | `errors.ASSET_HAS_ACTIVE_DEPENDENCIES_OR_GRANTS` |
| `HANDOVER_SAME_USER_FORBIDDEN` | `400` | `from_user_id === to_user_id` | `errors.HANDOVER_SAME_USER_FORBIDDEN` |
| `HANDOVER_DRY_RUN_EVIDENCE_REQUIRED` | `409` | Thiếu `dry_run_evidence_url` trên Asset `CRITICAL` | `errors.HANDOVER_DRY_RUN_EVIDENCE_REQUIRED` |
| `HANDOVER_RECEIVER_NOT_CONFIRMED` | `409` | `receiver_confirmed = false` khi ký `SIGNED_OFF` | `errors.HANDOVER_RECEIVER_NOT_CONFIRMED` |
| `DEBT_REFACTOR_PR_REQUIRED` | `400` | Duyệt `PAID` nhưng thiếu `refactor_pr_url` | `errors.DEBT_REFACTOR_PR_REQUIRED` |
| `CR_MISSING_ROLLBACK_PLAN` | `403` | `rollback_plan` hoặc `post_deploy_test_plan` < 30 ký tự | `errors.CR_MISSING_ROLLBACK_PLAN` |
| `CR_BLOCKED_ASSET_FROZEN` | `409` | Tạo/duyệt CR `NORMAL` khi Asset ở trạng thái `FROZEN_FOR_REFACTOR` | `errors.CR_BLOCKED_ASSET_FROZEN` |
| `CR_IN_FREEZE_WINDOW` | `409` | Duyệt CR `NORMAL`/`STANDARD` giao với `freeze_windows` | `errors.CR_IN_FREEZE_WINDOW` |
| `CR_PIR_REPORT_REQUIRED` | `409` | Đóng CR `ROLLED_BACK` nhưng thiếu `pir_report_url` | `errors.CR_PIR_REPORT_REQUIRED` |
| `JIT_TOTP_INVALID` | `403` | Sai hoặc thiếu mã TOTP 2FA khi Break-Glass | `errors.JIT_TOTP_INVALID` |
| `JIT_BREAK_GLASS_REVIEW_OVERDUE` | `403` | Quá 24h chưa có `post_hoc_reviewed_by` -> chặn tạo CR mới | `errors.JIT_BREAK_GLASS_REVIEW_OVERDUE` |
| `FIREWALL_TRUST_SCORE_LOW` | `403` | `trust_score < 50` (khóa 7 ngày) không được gửi `is_override` | `errors.FIREWALL_TRUST_SCORE_LOW` |
| `FIREWALL_QUOTA_EXCEEDED` | `429` | Vượt quá `daily_interrupt_quota` của người nhận | `errors.FIREWALL_QUOTA_EXCEEDED` |
| `FIREWALL_ALREADY_FLAGGED` | `409` | Interrupt đã bị `Flag Abuse` trước đó | `errors.FIREWALL_ALREADY_FLAGGED` |
