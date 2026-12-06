# 03 — Workflows, State Machines & Cross-Module Gates

Tài liệu này khóa cứng toàn bộ biểu đồ trạng thái (State Machine), các cổng liên phân hệ (Cross-module Gates), 15 tình huống biên (Edge Cases) và chiến lược khóa Transaction.

---

## 1. State Machine cho 6 Thực thể Lõi

### 1.1. `tech_assets.status`
```mermaid
stateDiagram-v2
    [*] --> ACTIVE : Register Asset
    ACTIVE --> FROZEN_FOR_REFACTOR : current_debt_hours >= debt_ceiling_hours
    FROZEN_FOR_REFACTOR --> ACTIVE : Debt PAID & current_debt_hours < debt_ceiling_hours
    ACTIVE --> DECOMMISSIONED : Decommission (No active CR/JIT)
    FROZEN_FOR_REFACTOR --> DECOMMISSIONED : Decommission (Admin/Lead)
    DECOMMISSIONED --> [*]
```

### 1.2. `handover_checklists.status`
```mermaid
stateDiagram-v2
    [*] --> INITIATED : Create Handover
    INITIATED --> DRY_RUN_PENDING : Assign Items
    DRY_RUN_PENDING --> DRY_RUN_SUBMITTED : Upload S3 dry_run_evidence_url
    DRY_RUN_SUBMITTED --> SIGNED_OFF : receiver_confirmed=true & All CRITICAL items have evidence
    SIGNED_OFF --> COMPLETED : Atomic Owner Swap + Revoke Old Grants
    INITIATED --> CANCELLED : Cancel
    DRY_RUN_PENDING --> CANCELLED : Cancel
    DRY_RUN_SUBMITTED --> CANCELLED : Cancel
    COMPLETED --> [*]
    CANCELLED --> [*]
```

### 1.3. `tech_debt_entries.status`
```mermaid
stateDiagram-v2
    [*] --> OPEN : Log Tech Debt (principal > 0)
    OPEN --> PAYING_OFF : Developer starts refactor PR
    PAYING_OFF --> PAID : TECH_LEAD approves (refactor_pr_url + SoD)
    OPEN --> PAID : Direct payoff approved (refactor_pr_url + SoD)
    OPEN --> WAIVED : TECH_LEAD/ADMIN waives with audit reason
    PAYING_OFF --> WAIVED : TECH_LEAD/ADMIN waives with audit reason
    PAID --> [*]
    WAIVED --> [*]
```

### 1.4. `change_requests.status`
```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create CR
    DRAFT --> PENDING_APPROVAL : Submit (rollback_plan & test_plan >= 30 chars)
    PENDING_APPROVAL --> APPROVED : Pass Gates + SoD (STANDARD auto-approves if valid)
    PENDING_APPROVAL --> REJECTED : Reviewer rejects
    APPROVED --> IN_PROGRESS : Start execution (Activates JIT Grant)
    IN_PROGRESS --> DEPLOYED : Deploy success (Revokes JIT Grant)
    IN_PROGRESS --> ROLLED_BACK : Rollback triggered (Revokes JIT Grant)
    DEPLOYED --> CLOSED : Close CR
    ROLLED_BACK --> CLOSED : pir_report_url uploaded & verified
    REJECTED --> [*]
    CLOSED --> [*]
```

### 1.5. `access_grants.status`
```mermaid
stateDiagram-v2
    [*] --> SCHEDULED : CR APPROVED (starts_at > now)
    [*] --> ACTIVE : CR APPROVED (starts_at <= now) OR Break-Glass TOTP OK
    SCHEDULED --> ACTIVE : BullMQ Activate / Window Reached
    SCHEDULED --> REVOKED : Manual Revoke / CR Rejected / Handover Completed
    ACTIVE --> REVOKED : Manual Revoke / CR Deployed / CR Rolled Back / Handover Completed
    ACTIVE --> EXPIRED : BullMQ Delayed Job at exact expires_at
    REVOKED --> [*]
    EXPIRED --> [*]
```

### 1.6. `focus_sessions.status` & `interrupt_requests.status`
```mermaid
stateDiagram-v2
    state "focus_sessions" as FS {
        [*] --> IN_FLOW : Start Deep Work
        IN_FLOW --> AVAILABLE : End / Timer Expires (Flush Digest Queue)
        AVAILABLE --> IN_FLOW : Re-enter Flow
    }
    state "interrupt_requests" as IR {
        [*] --> QUEUED_FOR_DIGEST : Target IN_FLOW & Priority LOW/MEDIUM & !override
        [*] --> DELIVERED : Target AVAILABLE OR HIGH/CRITICAL OR valid Override
        QUEUED_FOR_DIGEST --> DELIVERED : Focus Session Ends (BullMQ Digest)
        DELIVERED --> ACKNOWLEDGED : Target Views
        DELIVERED --> RESOLVED : Target Resolves / Flags Abuse
        ACKNOWLEDGED --> RESOLVED : Target Resolves / Flags Abuse
    }
```

---

## 2. Ma trận Cross-Module Gates

| Nguồn kích hoạt (Source Module) | Điều kiện kích hoạt | Phân hệ bị ảnh hưởng (Target) | Hành vi khóa / mở | Mã lỗi trả về |
| :--- | :--- | :--- | :--- | :--- |
| **Tech Debt & Ceiling** | `current_debt_hours >= debt_ceiling_hours` | `Change Requests` | Tự động chuyển Asset sang `FROZEN_FOR_REFACTOR`; chặn tạo/duyệt CR `NORMAL` (trừ `is_refactor_only = true`). | `CR_BLOCKED_ASSET_FROZEN` |
| **Freeze Window** | `[scheduled_start, scheduled_end]` giao với `freeze_windows` (`is_active = true`) | `Change Requests` | Chặn duyệt CR loại `NORMAL` và `STANDARD`. `EMERGENCY` được phép đi qua. | `CR_IN_FREEZE_WINDOW` |
| **Change Request** | `rollback_plan` hoặc `post_deploy_test_plan` < 30 ký tự | `Change Requests` | Chặn chuyển `DRAFT -> PENDING_APPROVAL`. | `CR_MISSING_ROLLBACK_PLAN` |
| **Change Request** | `status === ROLLED_BACK` và thiếu `pir_report_url` | `Change Requests` | Chặn chuyển `ROLLED_BACK -> CLOSED`. | `CR_PIR_REPORT_REQUIRED` |
| **RBAC & SoD** | `approved_by === created_by` (CR) hoặc `approved_payoff_by === created_by` (Debt) | `CR` / `Tech Debt` / `JIT` | Chặn tuyệt đối ở mọi Role. | `SOD_SELF_APPROVAL_FORBIDDEN` |
| **JIT Break-Glass** | Quá 24h (`now() > post_hoc_review_due_at`) mà `post_hoc_reviewed_by IS NULL` | `Change Requests` | Chặn user đó tạo CR mới cho đến khi có người khác duyệt giải trình. | `JIT_BREAK_GLASS_REVIEW_OVERDUE` |
| **Handover Gate** | Bất kỳ item nào của Asset `CRITICAL` thiếu `dry_run_evidence_url` hoặc `!receiver_confirmed` | `Handover Gate` | Chặn chuyển sang `SIGNED_OFF`. | `HANDOVER_DRY_RUN_EVIDENCE_REQUIRED` |
| **Handover Gate** | Handover chuyển sang `COMPLETED` | `Tech Asset` & `JIT Access` | Đổi `primary_owner_id` sang người nhận + thu hồi mọi `access_grants` active/scheduled của người cũ trên Asset đó. | *(Tự động)* |
| **Deep Work Firewall** | `workspace_members.trust_score < 50` (trong thời hạn phạt 7 ngày) | `Interrupt Requests` | Chặn gửi yêu cầu có `is_override = true`. | `FIREWALL_TRUST_SCORE_LOW` |

---

## 3. 15 Edge Cases & Chiến lược Xử lý

1. **EC-01: Nợ tăng đúng lúc CR `NORMAL` đang mở màn hình duyệt** -> Trước khi chuyển `PENDING_APPROVAL -> APPROVED`, Transaction khóa `tech_assets` bằng `SELECT ... FOR UPDATE`, đọc lại `status` và từ chối ngay với `CR_BLOCKED_ASSET_FROZEN`.
2. **EC-02: Trả nợ xong nhưng còn khoản nợ `OPEN` khác khiến tổng nợ vẫn `>= ceiling`** -> Luôn tính lại `SUM(accrued_hours WHERE status = 'OPEN')`; chỉ mở khóa về `ACTIVE` khi tổng nợ thực sự `< debt_ceiling_hours`.
3. **EC-03: Lãi kép chạy trùng hoặc chạy lại do worker restart** -> BullMQ Job sử dụng `jobId` idempotent theo tuần (`interest-calc-${workspaceId}-${isoWeek}`) và kiểm tra unique `(debt_entry_id, week_index)` trên `debt_interest_logs`.
4. **EC-04: CR `NORMAL` sửa chính lỗi vượt trần nợ** -> Đánh dấu `is_refactor_only = true` kèm liên kết khoản nợ; Gate cho phép đi qua trạng thái `FROZEN_FOR_REFACTOR` (nhưng vẫn chịu kiểm tra Freeze Window và SoD).
5. **EC-05: CR `DEPLOYED` sớm hơn `expires_at` của JIT Grant** -> Khi CR chuyển `DEPLOYED` hoặc `ROLLED_BACK`, Transaction cập nhật `access_grants.status = 'REVOKED'` (`revoked_at = now()`) và hủy BullMQ Delayed Job tương ứng.
6. **EC-06: Thu hồi quyền thủ công (`Revoke Now`) đúng giây Delayed Job hết hạn chạy** -> Cả hai thao tác đều dùng `UPDATE ... WHERE status = 'ACTIVE'` và kiểm tra `version`; bên nào đến sau thấy trạng thái đã là `REVOKED`/`EXPIRED` sẽ thoát êm (idempotent).
7. **EC-07: User bị quá hạn giải trình Break-Glass 24h ở Workspace A** -> Cấm tạo CR mới trong Workspace A (`JIT_BREAK_GLASS_REVIEW_OVERDUE`); không khóa chéo sang Workspace B nếu Workspace B độc lập (trừ khi admin khóa tài khoản).
8. **EC-08: Bàn giao Asset hoàn tất khi chủ sở hữu cũ đang giữ `access_grants` loại `CR_BOUND` hoặc `BREAK_GLASS`** -> Transaction `COMPLETED` thu hồi tất cả `access_grants` có `user_id = from_user_id AND asset_id = asset_id AND status IN ('SCHEDULED', 'ACTIVE')`.
9. **EC-09: Hai người cùng cập nhật một `change_requests` hoặc `tech_debt_entries`** -> Bắt buộc truyền `version`; nếu `WHERE id = :id AND version = :expectedVersion` ảnh hưởng 0 dòng, trả về HTTP `409` (`CONFLICT_OPTIMISTIC_LOCK`).
10. **EC-10: Người nhận bàn giao chưa xác nhận (`receiver_confirmed = false`) nhưng Tech Lead bấm Sign-off** -> Chặn với `HANDOVER_RECEIVER_NOT_CONFIRMED`.
11. **EC-11: Đính kèm URL bằng chứng giả mạo không thuộc S3 bucket cấu hình** -> Backend chỉ chấp nhận `object_key` đã được cấp Presigned PUT URL cho đúng `workspace_id` và xác minh tồn tại qua `HeadObject` trước khi lưu.
12. **EC-12: Người gửi tự Flag Abuse chính mình hoặc Flag Abuse nhiều lần cho 1 Interrupt** -> Cấm `sender_id === target_user_id`; cột `abuse_flagged` là boolean khóa 1 lần (`if (abuse_flagged) throw CONFLICT`), tránh trừ 25 điểm nhiều lần cho cùng 1 request.
13. **EC-13: User đang `IN_FLOW` nhưng phiên hết hạn đúng lúc người gửi vừa tạo Interrupt** -> Kiểm tra `ends_at > now()` tại DB; nếu đã quá hạn, tự động chuyển session sang `AVAILABLE` và giao ngay lập tức.
14. **EC-14: Thay đổi Freeze Window làm các CR đang `APPROVED` rơi vào vùng đóng băng** -> Chỉ chặn tại thời điểm chuyển `PENDING_APPROVAL -> APPROVED` (hoặc cấu hình cảnh báo SSE cho CR đã duyệt trước đó).
15. **EC-15: Xóa mềm Tech Asset (`DECOMMISSIONED`) khi đang có CR `IN_PROGRESS` hoặc JIT `ACTIVE`** -> Chặn xóa/decommission nếu còn CR chưa đóng hoặc Grant chưa thu hồi (`ASSET_HAS_ACTIVE_DEPENDENCIES_OR_GRANTS`).

---

## 4. Chiến lược Transaction Locking

| Nghiệp vụ | Loại Lock | Đối tượng khóa | Lý do |
| :--- | :--- | :--- | :--- |
| Tính lãi kép & Cập nhật trần nợ | Pessimistic (`SELECT ... FOR UPDATE`) | `tech_assets` (row) | Ngăn race condition giữa worker tính lãi thứ Hai và thao tác trả nợ/duyệt CR đồng thời. |
| Duyệt CR (`APPROVED`) | Pessimistic (`SELECT ... FOR UPDATE`) | `tech_assets` (row) + `change_requests` (`version`) | Đảm bảo trạng thái Asset không bị đóng băng xen giữa lúc kiểm tra Gate và ghi `APPROVED`. |
| Hoàn tất Bàn giao (`COMPLETED`) | Pessimistic (`SELECT ... FOR UPDATE`) | `tech_assets` + `handover_checklists` | Đảm bảo đổi chủ và thu hồi Grant cũ diễn ra nguyên tử. |
| Flag Abuse & Trừ Trust Score | Atomic SQL Update + Optimistic Check | `interrupt_requests` (`abuse_flagged = false`) + `workspace_members` | Đảm bảo mỗi Interrupt chỉ bị trừ điểm đúng 1 lần (`trust_score = GREATEST(0, trust_score - 25)`). |
