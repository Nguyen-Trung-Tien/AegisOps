# 01 — Product Requirements Document (PRD): AegisOps

> **Phiên bản:** 1.0.0 (Production Baseline)  
> **Trạng thái:** Đã khóa đặc tả (Locked)  
> **Ngôn ngữ giao diện mặc định:** `vi` (hỗ trợ chuyển đổi `vi` <-> `en` qua `next-intl`)

---

## 1. Tầm nhìn & Bối cảnh Sản phẩm

**AegisOps** (*Engineering Governance & Discipline Operating System*) là hệ điều hành quản trị quy trình kỹ thuật, rủi ro vận hành và sự tập trung cho đội ngũ phát triển phần mềm (IT Engineering Teams).

Khác với các công cụ quản lý công việc truyền thống chỉ dừng ở mức ghi nhận trạng thái thụ động, giá trị cốt lõi của AegisOps là cơ chế **Cross-module Gates** (cổng kiểm soát liên phân hệ): trạng thái rủi ro của phân hệ này (nợ kỹ thuật vượt trần, thiếu người dự phòng, cửa sổ đóng băng, quá hạn giải trình Break-Glass, hoặc điểm tin cậy thấp) sẽ **tự động khóa hoặc mở quyền thực thi** ở phân hệ khác tại tầng Backend.

### 1.1. Bốn trụ cột nghiệp vụ
1. **Resilience & Ownership (Bus-Factor):** Xóa bỏ điểm đơn lỗi con người (SPOF) qua bàn giao có bằng chứng kiểm thử (`dry_run_evidence_url`) và xác nhận hai chiều.
2. **Technical Debt Accountability (Lãi kép Nợ kỹ thuật):** Định lượng nợ kỹ thuật bằng giờ công (`numeric(10,2)`), tính lãi kép hàng tuần bằng `decimal.js`, và tự động đóng băng thay đổi tính năng khi chạm trần nợ (`FROZEN_FOR_REFACTOR`).
3. **Controlled Change & Ephemeral Privilege (ITIL + JIT):** Mọi thay đổi đều phải có kế hoạch Rollback & kiểm thử sau triển khai, tuân thủ Separation of Duties (SoD), và chỉ cấp quyền thực thi tạm thời (JIT) gắn với vòng đời Change Request hoặc Break-Glass có TOTP 2FA.
4. **Deep Work Protection:** Bảo vệ trạng thái tập trung sâu (`IN_FLOW`) bằng tường lửa gián đoạn, gom thông báo mức thấp vào Digest Queue, và kiểm soát lạm dụng quyền khẩn cấp qua `trust_score`.

---

## 2. Personas & Vai trò Hệ thống (4 Roles)

| Role Code | Tên vai trò | Trách nhiệm chính |
| :--- | :--- | :--- |
| `ADMIN_SECURITY` | Quản trị An ninh & Hệ thống | Quản trị Workspace, Freeze Windows, giám sát Break-Glass Post-hoc Review, thu hồi phiên/quyền khẩn cấp, kiểm tra Audit Logs. |
| `TECH_LEAD` | Trưởng nhóm Kỹ thuật | Duyệt trả nợ kỹ thuật (`PAID`), duyệt Change Request (`NORMAL`/`EMERGENCY`), xác nhận bàn giao (`COMPLETED`), cấu hình trần nợ Asset. |
| `DEVELOPER` | Kỹ sư Phần mềm | Đăng ký/bảo trì Tech Asset, ghi nhận khoản nợ kỹ thuật, tạo CR, thực hiện Dry-run bàn giao, sử dụng Deep Work Firewall & JIT Access. |
| `QA_PM` | Đảm bảo Chất lượng / Quản lý Dự án | Đánh giá rủi ro phát hành, xác nhận `post_deploy_test_plan`, theo dõi chỉ số SPOF/Debt/CR trên Dashboard, gửi Interrupt Request. |

---

## 3. Yêu cầu Chức năng Chi tiết (12 Module MVP)

### Module 1: `Auth & Session`
- **Mô tả:** Xác thực người dùng đa phiên an toàn với JWT Access Token (ngắn hạn, gửi qua Authorization Bearer) và Refresh Token (lưu trong `HttpOnly`, `Secure`, `SameSite=Lax` cookie, xoay vòng khi refresh). Mật khẩu băm bằng `argon2`. Hỗ trợ TOTP 2FA (`otplib`) bắt buộc cho luồng Break-Glass.
- **User Stories:**
  - *US-01.1:* Là người dùng, tôi có thể đăng nhập bằng email/mật khẩu và nhận phiên làm việc được bảo vệ bởi Refresh Token rotation.
  - *US-01.2:* Là người dùng hoặc `ADMIN_SECURITY`, tôi có thể xem danh sách phiên đang hoạt động và thu hồi (`revoke`) một hoặc toàn bộ phiên ngay lập tức.
  - *US-01.3:* Là người dùng có quyền thực thi khẩn cấp, tôi có thể kích hoạt và xác thực TOTP 2FA để mở khóa tính năng Break-Glass.
- **Acceptance Criteria:**
  - AC-01.1: Mật khẩu không bao giờ được lưu dạng plain-text; xác thực sử dụng `argon2.verify`.
  - AC-01.2: Refresh Token bị thu hồi hoặc tái sử dụng trái phép phải vô hiệu hóa toàn bộ chuỗi phiên liên quan (`AUTH_SESSION_REVOKED`).
  - AC-01.3: Thiết lập giới hạn tốc độ đăng nhập qua `@nestjs/throttler` lưu trữ trên Redis/Valkey.

### Module 2: `Workspace & Team Management`
- **Mô tả:** Cô lập dữ liệu đa khách hàng (Multi-tenant) ở mức logic bằng `workspace_id`. Một người dùng (`users`) có thể tham gia nhiều Workspace thông qua bảng `workspace_members` với vai trò (`role`) và điểm tin cậy (`trust_score`) riêng biệt cho từng Workspace.
- **User Stories:**
  - *US-02.1:* Là `ADMIN_SECURITY`, tôi có thể tạo Workspace mới, mời thành viên và gán 1 trong 4 vai trò chuẩn.
  - *US-02.2:* Là thành viên, tôi có thể chuyển đổi Workspace đang làm việc và mọi truy vấn dữ liệu đều tự động lọc theo `workspace_id` hiện tại.
- **Acceptance Criteria:**
  - AC-02.1: Mọi API nghiệp vụ (trừ Auth cá nhân và `/health`) đều yêu cầu ngữ cảnh `workspace_id` hợp lệ và xác minh bản ghi `workspace_members` đang hoạt động.
  - AC-02.2: Truy cập tài nguyên thuộc `workspace_id` khác trả về HTTP `403` (`WORKSPACE_ACCESS_DENIED`) hoặc `404` nhất quán, không rò rỉ dữ liệu liên tenant.

### Module 3: `RBAC & SoD Engine`
- **Mô tả:** Kiểm soát truy cập theo vai trò (RBAC) thực thi cứng tại Backend Guard kết hợp với Luật Phân tách nhiệm vụ (Separation of Duties — SoD) chống tự phê duyệt ở mọi cấp độ.
- **User Stories:**
  - *US-03.1:* Là hệ thống, tôi chặn mọi yêu cầu gọi API vượt quá quyền của vai trò trong `workspace_members` ngay tại NestJS Guard.
  - *US-03.2:* Là hệ thống, tôi chặn tuyệt đối việc người tạo CR tự duyệt CR của chính mình, hoặc người tạo khoản nợ tự duyệt hoàn tất trả nợ.
- **Acceptance Criteria:**
  - AC-03.1: `approved_by === created_by` trên `change_requests` luôn trả về HTTP `403` với `error.code = SOD_SELF_APPROVAL_FORBIDDEN` bất kể vai trò (kể cả `ADMIN_SECURITY` hay `TECH_LEAD`).
  - AC-03.2: `approved_payoff_by === created_by` trên `tech_debt_entries` luôn bị từ chối với `SOD_SELF_APPROVAL_FORBIDDEN`.

### Module 4: `Tech Asset Registry`
- **Mô tả:** Danh mục tài sản kỹ thuật (`SERVICE`, `REPO`, `DATABASE`, `CLOUD_ACCOUNT`, `SECRET_GROUP`) kèm mức độ trọng yếu (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), ngưỡng trần nợ (`debt_ceiling_hours`), chủ sở hữu chính/dự phòng (`primary_owner_id`, `backup_owner_id`) và đồ thị phụ thuộc (`asset_dependencies` với `HARD`/`SOFT`).
- **User Stories:**
  - *US-04.1:* Là `DEVELOPER` hoặc `TECH_LEAD`, tôi có thể đăng ký Asset với `code` duy nhất trong Workspace và khai báo các liên kết phụ thuộc để phân tích Blast Radius.
  - *US-04.2:* Là người dùng, tôi có thể xem đồ thị phụ thuộc trực quan và làm nổi bật chuỗi ảnh hưởng khi một Asset bị `FROZEN_FOR_REFACTOR`.
- **Acceptance Criteria:**
  - AC-04.1: `code` là duy nhất trong phạm vi `(workspace_id)` với các bản ghi chưa bị xóa mềm (`WHERE deleted_at IS NULL`).
  - AC-04.2: Ngăn chặn tạo cạnh phụ thuộc tự trỏ (`source_asset_id === target_asset_id`) và phát hiện chu trình phụ thuộc trực tiếp.

### Module 5: `Bus-Factor & Handover Gate`
- **Mô tả:** Tự động phát hiện Single Point of Failure (`is_spof`) và điều phối quy trình bàn giao trách nhiệm sở hữu Asset qua 5 bước có kiểm chứng bằng chứng Dry-run và ký xác nhận hai chiều.
- **User Stories:**
  - *US-05.1:* Là hệ thống, tôi đánh dấu `is_spof = true` nếu Asset có `criticality IN (CRITICAL, HIGH)` và (`backup_owner_id IS NULL` hoặc `now() - last_backup_verified_at > 90 days`).
  - *US-05.2:* Là người bàn giao/nhận bàn giao, tôi phải tải lên bằng chứng chạy thử (`dry_run_evidence_url` qua S3 Presigned URL) cho mọi item của Asset `CRITICAL` và xác nhận `receiver_confirmed = true` trước khi ký `SIGNED_OFF`.
- **Acceptance Criteria:**
  - AC-05.1: Cấm chuyển `handover_checklists` sang `SIGNED_OFF` nếu thiếu bằng chứng hoặc xác nhận của người nhận (`HANDOVER_DRY_RUN_EVIDENCE_REQUIRED`).
  - AC-05.2: Khi chuyển sang `COMPLETED`, trong cùng một DB Transaction phải: cập nhật `tech_assets.primary_owner_id` sang người nhận, cập nhật `last_backup_verified_at`, ghi `audit_logs`, và thu hồi toàn bộ `access_grants` đang `ACTIVE` hoặc `SCHEDULED` của chủ sở hữu cũ trên Asset đó.

### Module 6: `Tech Debt Ledger`
- **Mô tả:** Sổ cái ghi nhận các khoản vay nợ kỹ thuật gắn với Asset và PR nguồn, sử dụng kiểu số thập phân chính xác (`numeric(10,2)`, `numeric(5,4)`) và sổ cái biến động lãi suất bất biến (`debt_interest_logs`, append-only).
- **User Stories:**
  - *US-06.1:* Là `DEVELOPER`, tôi có thể khai báo khoản nợ kỹ thuật với `principal_hours > 0`, `weekly_interest_rate` (ví dụ `0.1000` = 10%/tuần) và `pr_url`.
  - *US-06.2:* Là `TECH_LEAD`, tôi có thể duyệt trả nợ (`PAID`) sau khi kiểm tra `refactor_pr_url`, hoặc miễn trừ (`WAIVED`) với lý do ghi nhận trong Audit Log.
- **Acceptance Criteria:**
  - AC-06.1: `debt_interest_logs` chỉ cho phép `INSERT`, nghiêm cấm `UPDATE`/`DELETE` ở tầng ứng dụng.
  - AC-06.2: Duyệt `PAID` bắt buộc có `refactor_pr_url` hợp lệ và tuân thủ SoD (`approved_payoff_by !== created_by`).

### Module 7: `Compounding Interest & Debt Ceiling Gate`
- **Mô tả:** Động cơ tính lãi kép định kỳ hàng tuần và cổng tự động đóng băng Asset khi tổng nợ vượt trần.
- **User Stories:**
  - *US-07.1:* Là hệ thống, vào `00:00 UTC` thứ Hai hàng tuần, BullMQ Repeatable Job tính lãi kép bằng `decimal.js` (làm tròn `ROUND_HALF_UP`, 2 chữ số thập phân) cho tất cả `tech_debt_entries` có `status = 'OPEN'`.
  - *US-07.2:* Là hệ thống, khi `tech_assets.current_debt_hours >= tech_assets.debt_ceiling_hours`, tôi khóa Asset sang `FROZEN_FOR_REFACTOR` và phát cảnh báo SSE theo thời gian thực.
- **Acceptance Criteria:**
  - AC-07.1: Công thức bắt buộc: `interest_added = accrued_hours * weekly_interest_rate`; `new_total_hours = accrued_hours + interest_added`; `current_debt_hours = SUM(accrued_hours WHERE status = 'OPEN')`.
  - AC-07.2: Mọi cập nhật `current_debt_hours` và trạng thái `FROZEN_FOR_REFACTOR` / mở khóa về `ACTIVE` (khi trả nợ xong và `current_debt_hours < debt_ceiling_hours`) phải thực hiện dưới khóa `SELECT ... FOR UPDATE` trên dòng `tech_assets`.

### Module 8: `IT Change & Release Management (ITIL)`
- **Mô tả:** Quản lý vòng đời Change Request (`STANDARD`, `NORMAL`, `EMERGENCY`) từ `DRAFT` đến `CLOSED`, tích hợp kiểm tra kế hoạch Rollback, kiểm thử sau triển khai và Post-Incident Review (PIR) khi thất bại.
- **User Stories:**
  - *US-08.1:* Là `DEVELOPER`, tôi phải cung cấp `rollback_plan` (>= 30 ký tự) và `post_deploy_test_plan` (>= 30 ký tự) trước khi gửi duyệt CR.
  - *US-08.2:* Là `TECH_LEAD` hoặc `QA_PM`, nếu CR bị `ROLLED_BACK`, tôi phải đính kèm `pir_report_url` trước khi đóng CR (`CLOSED`).
- **Acceptance Criteria:**
  - AC-08.1: Chuyển `DRAFT -> PENDING_APPROVAL` thất bại với `CR_MISSING_ROLLBACK_PLAN` nếu bất kỳ kế hoạch nào dưới 30 ký tự (sau khi trim).
  - AC-08.2: Chuyển `ROLLED_BACK -> CLOSED` thất bại với `CR_PIR_REPORT_REQUIRED` nếu `pir_report_url` rỗng.

### Module 9: `Freeze Window & Cross-Gate Policy`
- **Mô tả:** Quản lý lịch đóng băng triển khai (`freeze_windows`) và bộ quy tắc liên phân hệ chặn CR vi phạm chính sách.
- **User Stories:**
  - *US-09.1:* Là `ADMIN_SECURITY` hoặc `TECH_LEAD`, tôi có thể tạo các khoảng thời gian đóng băng (`start_at`, `end_at`, `is_active`).
  - *US-09.2:* Là hệ thống, tôi tự động chặn CR loại `NORMAL` (không phải `is_refactor_only`) nếu Asset đang `FROZEN_FOR_REFACTOR`, hoặc thời gian triển khai giao với `freeze_windows` đang kích hoạt.
- **Acceptance Criteria:**
  - AC-09.1: Vi phạm trần nợ trả về `CR_BLOCKED_ASSET_FROZEN` (HTTP `409`).
  - AC-09.2: Giao với cửa sổ đóng băng trả về `CR_IN_FREEZE_WINDOW` (HTTP `409`).
  - AC-09.3: CR loại `EMERGENCY` được phép vượt qua `CR_BLOCKED_ASSET_FROZEN` và `CR_IN_FREEZE_WINDOW` nhưng vẫn bị khóa bởi `SOD_SELF_APPROVAL_FORBIDDEN` và `CR_MISSING_ROLLBACK_PLAN`. CR loại `STANDARD` tự động duyệt khi đạt mẫu chuẩn nhưng vẫn chịu kiểm tra Asset Frozen (trừ `is_refactor_only`) và Freeze Window.

### Module 10: `JIT Access & Break-Glass Engine`
- **Mô tả:** Cấp quyền truy cập tạm thời theo thời gian sống (TTL) gắn liền với CR hoặc cơ chế Break-Glass khẩn cấp có xác thực TOTP 2FA.
- **User Stories:**
  - *US-10.1:* Là hệ thống, khi CR chuyển sang `APPROVED`, tôi tự động tạo `access_grants` (`CR_BOUND`, TTL tối đa 4 giờ) và đặt lịch BullMQ Delayed Job thu hồi chính xác tại giây `expires_at`, hoặc thu hồi ngay khi CR chuyển `DEPLOYED`/`ROLLED_BACK`.
  - *US-10.2:* Là `DEVELOPER` hoặc `TECH_LEAD` gặp sự cố, tôi có thể kích hoạt Break-Glass (Hold-to-Confirm 1.5s + TOTP 2FA) để nhận quyền `ADMIN` trong 60 phút, đồng thời hệ thống đặt hạn giải trình `post_hoc_review_due_at = now() + 24h`.
- **Acceptance Criteria:**
  - AC-10.1: Kích hoạt Break-Glass thiếu hoặc sai TOTP trả về `JIT_TOTP_INVALID` (HTTP `403`), đồng thời bắn SSE + React Email cảnh báo đỏ tới `ADMIN_SECURITY` và `TECH_LEAD` khi thành công.
  - AC-10.2: Nếu quá 24 giờ mà `post_hoc_reviewed_by IS NULL`, người dùng kích hoạt Break-Glass bị chặn tạo CR mới với mã lỗi `JIT_BREAK_GLASS_REVIEW_OVERDUE` (HTTP `403`).

### Module 11: `Deep Work Firewall`
- **Mô tả:** Bảo vệ thời gian tập trung sâu của kỹ sư thông qua phiên `IN_FLOW`, hàng đợi tổng hợp (Digest Queue), giới hạn lượt xuyên tường lửa (`daily_interrupt_quota = 2`) và cơ chế phạt điểm tin cậy (`trust_score`).
- **User Stories:**
  - *US-11.1:* Là người dùng đang bật `IN_FLOW`, các yêu cầu mức `LOW`/`MEDIUM` được đưa vào `QUEUED_FOR_DIGEST` và chỉ giao khi phiên kết thúc thông qua BullMQ Digest Batch.
  - *US-11.2:* Là người nhận thông báo `is_override = true` không hợp lý, tôi có thể bấm `Flag Abuse` để trừ `25` điểm `trust_score` của người gửi; nếu điểm dưới `50`, người gửi bị khóa quyền `is_override` trong 7 ngày.
- **Acceptance Criteria:**
  - AC-11.1: Gửi `is_override = true` khi `trust_score < 50` (hoặc đang trong thời hạn khóa 7 ngày) trả về `FIREWALL_TRUST_SCORE_LOW` (HTTP `403`).
  - AC-11.2: Vượt quá `daily_interrupt_quota` của người nhận khi không phải `CRITICAL` override hợp lệ trả về `FIREWALL_QUOTA_EXCEEDED` (HTTP `429`).

### Module 12: `Immutable Audit Logs & Governance Dashboard`
- **Mô tả:** Nhật ký kiểm toán bất biến (Append-only `audit_logs` lưu `before_state` / `after_state` dạng JSONB phục vụ JSON Diff Viewer), bảng điều khiển KPI Bento thời gian thực, và endpoint `/health` kiểm tra kết nối PostgreSQL + Redis/Valkey.
- **User Stories:**
  - *US-12.1:* Là `ADMIN_SECURITY` hoặc `TECH_LEAD`, tôi có thể lọc Audit Logs theo đối tượng, hành động, người thực hiện và xem khác biệt JSON (`before` vs `after`).
  - *US-12.2:* Là hệ thống giám sát, tôi có thể gọi `GET /health` để kiểm tra sức khỏe DB và Redis qua `@nestjs/terminus`.
- **Acceptance Criteria:**
  - AC-12.1: Mọi hành động thay đổi trạng thái ở 11 module còn lại đều phải ghi `audit_logs` trong cùng Transaction nghiệp vụ.
  - AC-12.2: `audit_logs` không có API cập nhật hoặc xóa.

---

## 4. Yêu cầu Phi chức năng (Non-Functional Requirements)

| Nhóm | Chỉ tiêu / Ràng buộc | Tiêu chuẩn áp dụng |
| :--- | :--- | :--- |
| **Bảo mật** | Băm mật khẩu & 2FA | `argon2` cho mật khẩu; `otplib` (TOTP) cho Break-Glass; `helmet` HTTP headers; `@nestjs/throttler` lưu trên Redis/Valkey. |
| **Chính xác toán học** | Tính lãi kép & công nợ | Cấm `float`/`double` JS (`Number`); bắt buộc dùng `decimal.js` (`ROUND_HALF_UP`, 2 chữ số) + PostgreSQL `numeric(10,2)` / `numeric(5,4)`. |
| **Đồng thời & Toàn vẹn** | Tránh Race Condition | `SELECT ... FOR UPDATE` trên `tech_assets` khi cập nhật nợ/trạng thái; kiểm tra cột `version` (Optimistic Locking) trên các bản ghi trạng thái. |
| **Hiệu năng** | Độ trễ API & Realtime | API REST p95 < 200ms (với truy vấn có Index); độ trễ đẩy sự kiện SSE < 500ms từ lúc commit transaction. |
| **Khả năng quan sát** | Logging & Tracing | `nestjs-pino` gắn `requestId` mọi log; OpenTelemetry (`@opentelemetry/sdk-node`) trace HTTP/DB/BullMQ; `/health` qua `@nestjs/terminus`. |
| **Quốc tế hóa (i18n)** | Đa ngôn ngữ | Mặc định `vi`, hỗ trợ `en`. Backend chỉ trả về `error.code` chuẩn hóa; Frontend dịch 100% qua `messages/{locale}/*.json`. |
| **Giao diện & Trải nghiệm** | Responsive & Accessibility | Hỗ trợ 360px -> Ultrawide; không cuộn ngang; tối đa 1 thanh cuộn dọc trên Main Canvas; tôn trọng `prefers-reduced-motion`; cấm emoji. |
