# 02 — Ma trận Phân quyền RBAC, SoD & Multi-Tenant Scope

> **Nguyên tắc tối cao:** Phân quyền được thực thi cứng tại tầng Backend (`JwtAuthGuard` -> `WorkspaceMemberGuard` -> `RolesGuard` -> `PolicyGateService`). Frontend chỉ sử dụng `RoleGate` để tối ưu UX (ẩn/khóa nút bấm), tuyệt đối không thay thế kiểm tra bảo mật ở Backend.

---

## 1. Mô hình Multi-Tenant & Cô lập Dữ liệu

1. **Identity (`users`):** Lưu trữ định danh toàn cục (`id`, `email`, `password_hash`, `totp_secret_encrypted`, `totp_enabled`).
2. **Tenant Membership (`workspace_members`):** Liên kết `(workspace_id, user_id)` kèm `role` (`ADMIN_SECURITY | TECH_LEAD | DEVELOPER | QA_PM`), `trust_score` (mặc định `100`), và `override_blocked_until`.
3. **Rule cô lập bắt buộc:**
   - Mọi bảng nghiệp vụ đều chứa cột `workspace_id` (`NOT NULL`).
   - Mọi truy vấn Repository bắt buộc nhận `workspaceId` từ ngữ cảnh đã xác thực (`req.workspaceContext.workspaceId`) và đưa vào mệnh đề `WHERE workspace_id = :workspaceId`.
   - Cấm tin tưởng `workspace_id` gửi từ request body nếu không khớp với `:workspaceId` trên route hoặc membership hợp lệ của `user_id` hiện tại.
   - Bảng cá nhân như `focus_sessions` gắn `user_id` và `workspace_id` để bảo đảm trạng thái tập trung và điểm tin cậy không rò rỉ giữa các Workspace khác nhau.

---

## 2. Ma trận Quyền theo Vai trò (Action x 4 Roles)

Ký hiệu:

- `Y`: Cho phép toàn quyền trong Workspace.
- `O`: Cho phép với điều kiện sở hữu (`Owner` / `Creator` / `Target`).
- `S`: Cho phép nhưng chịu ràng buộc **SoD** (cấm tự duyệt) hoặc điều kiện phụ.
- `-`: Từ chối (`HTTP 403 AUTH_FORBIDDEN_ROLE`).

| Module                | Hành động (Action)                                                      |             `ADMIN_SECURITY`             |           `TECH_LEAD`            |           `DEVELOPER`            |                 `QA_PM`                 |
| :-------------------- | :---------------------------------------------------------------------- | :--------------------------------------: | :------------------------------: | :------------------------------: | :-------------------------------------: |
| **Workspace**         | Tạo / Cấu hình Workspace & Mời thành viên                               |                    Y                     |                -                 |                -                 |                    -                    |
| **Workspace**         | Đổi vai trò thành viên / Xem danh sách thành viên                       |                    Y                     |               Xem                |               Xem                |                   Xem                   |
| **Auth / Session**    | Thu hồi phiên của chính mình                                            |                    Y                     |                Y                 |                Y                 |                    Y                    |
| **Auth / Session**    | Thu hồi phiên của thành viên khác trong Workspace                       |                    Y                     |                -                 |                -                 |                    -                    |
| **Tech Assets**       | Tạo / Cập nhật Tech Asset & Dependency Graph                            |                    Y                     |                Y                 |                Y                 |                    -                    |
| **Tech Assets**       | Xóa mềm (`DECOMMISSIONED`) / Thay đổi `debt_ceiling_hours`              |                    Y                     |                Y                 |                -                 |                    -                    |
| **Handover Gate**     | Khởi tạo bàn giao (`INITIATED`)                                         |                    Y                     |                Y                 |           O (Primary)            |                    -                    |
| **Handover Gate**     | Upload bằng chứng Dry-run (`DRY_RUN_SUBMITTED`)                         |                    Y                     |                Y                 |       O (Sender/Receiver)        |                    -                    |
| **Handover Gate**     | Xác nhận nhận bàn giao (`receiver_confirmed`)                           |                    -                     |           O (Receiver)           |           O (Receiver)           |                    -                    |
| **Handover Gate**     | Ký duyệt hoàn tất (`SIGNED_OFF` -> `COMPLETED`)                         |                    Y                     | S (Không tự duyệt nếu là Sender) |                -                 |                    -                    |
| **Tech Debt**         | Ghi nhận khoản nợ mới (`OPEN`)                                          |                    Y                     |                Y                 |                Y                 |                    Y                    |
| **Tech Debt**         | Đánh dấu đang trả (`PAYING_OFF`)                                        |                    Y                     |                Y                 |        O (Creator/Owner)         |                    -                    |
| **Tech Debt**         | Duyệt hoàn tất trả nợ (`PAID`) hoặc Miễn trừ (`WAIVED`)                 |                    S                     |                S                 |                -                 |                    -                    |
| **Change Request**    | Tạo CR (`DRAFT`) & Gửi duyệt (`PENDING_APPROVAL`)                       |                    Y                     |                Y                 |                Y                 |                    Y                    |
| **Change Request**    | Duyệt / Từ chối CR (`APPROVED` / `REJECTED`)                            | S (Chỉ `EMERGENCY` hoặc khi có ủy quyền) |                S                 |                -                 | S (Chỉ `STANDARD`/`NORMAL` theo policy) |
| **Change Request**    | Chuyển trạng thái triển khai (`IN_PROGRESS`, `DEPLOYED`, `ROLLED_BACK`) |                    Y                     |                Y                 |       O (Creator/Assignee)       |                    -                    |
| **Change Request**    | Đính kèm PIR & Đóng CR (`CLOSED`)                                       |                    Y                     |                Y                 |                -                 |                    Y                    |
| **Freeze Window**     | Tạo / Bật / Tắt `freeze_windows`                                        |                    Y                     |                Y                 |                -                 |                    -                    |
| **JIT Access**        | Kích hoạt Break-Glass (TOTP 2FA)                                        |                    Y                     |                Y                 | Y (Nếu được cấp phép trên Asset) |                    -                    |
| **JIT Access**        | Thu hồi quyền đang hoạt động (`Revoke Now`)                             |                    Y                     |                Y                 |      O (Chỉ quyền của mình)      |                    -                    |
| **JIT Access**        | Duyệt giải trình Break-Glass sau sự cố (`post_hoc_review`)              |            S (Khác người mở)             |        S (Khác người mở)         |                -                 |                    -                    |
| **Firewall**          | Bật/Tắt phiên `IN_FLOW` cá nhân & cấu hình Quota                        |                    Y                     |                Y                 |                Y                 |                    Y                    |
| **Firewall**          | Gửi `Interrupt Request` / `Emergency Override`                          |                    Y                     |                Y                 |                Y                 |                    Y                    |
| **Firewall**          | Bấm `Flag Abuse` trừ `trust_score`                                      |                O (Target)                |            O (Target)            |            O (Target)            |               O (Target)                |
| **Audit & Dashboard** | Xem Governance Dashboard & KPI Bento                                    |                    Y                     |                Y                 |                Y                 |                    Y                    |
| **Audit & Dashboard** | Truy xuất `audit_logs` & JSON Diff                                      |                    Y                     |                Y                 |                -                 |          Y (Chỉ đọc CR/Asset)           |

---

## 3. Luật Phân tách Nhiệm vụ (Separation of Duties — SoD)

Các luật SoD sau là **bất biến ở mọi Role** (kể cả `ADMIN_SECURITY`):

1. **CR Self-Approval Prohibition:**
   - Điều kiện: `change_requests.approved_by === change_requests.created_by`.
   - Kết quả: Chặn tuyệt đối với HTTP `403`, `error.code = SOD_SELF_APPROVAL_FORBIDDEN`.
2. **Tech Debt Payoff Self-Approval Prohibition:**
   - Điều kiện: `tech_debt_entries.approved_payoff_by === tech_debt_entries.created_by`.
   - Kết quả: Chặn tuyệt đối với HTTP `403`, `error.code = SOD_SELF_APPROVAL_FORBIDDEN`.
3. **Break-Glass Post-Hoc Self-Review Prohibition:**
   - Điều kiện: `access_grants.post_hoc_reviewed_by === access_grants.user_id`.
   - Kết quả: Người mở Break-Glass không được tự ký duyệt giải trình 24h của chính mình (`SOD_SELF_APPROVAL_FORBIDDEN`).
4. **Handover Two-Way Separation:**
   - Điều kiện: `from_user_id === to_user_id` bị cấm ngay khi khởi tạo (`HANDOVER_SAME_USER_FORBIDDEN`). Khi ký `SIGNED_OFF`, người nhận (`to_user_id`) phải xác nhận `receiver_confirmed = true` trước khi `TECH_LEAD`/`ADMIN_SECURITY` hoàn tất.

---

## 4. Chuỗi Kiểm tra Guard tại Backend

Mọi Request tới API bảo vệ đi qua đúng thứ tự sau:

1. `JwtAuthGuard`: Giải mã Bearer JWT, kiểm tra chữ ký, kiểm tra phiên chưa bị thu hồi trong Redis/DB.
2. `WorkspaceMemberGuard`: Đọc `:workspaceId`, truy vấn `workspace_members`, gắn `WorkspaceContext` (`role`, `trust_score`, `override_blocked_until`).
3. `RolesGuard`: Đối chiếu `@RequireRoles(...)` trên Controller/Handler với `WorkspaceContext.role`.
4. `PolicyGateService` (trong Application UseCase): Thực thi các luật SoD, Cross-module Gates (`FROZEN_FOR_REFACTOR`, `freeze_windows`, `JIT_BREAK_GLASS_REVIEW_OVERDUE`, `FIREWALL_TRUST_SCORE_LOW`) trong Transaction an toàn.

admin@aegisops.local
AegisOpsDevPassword123!
