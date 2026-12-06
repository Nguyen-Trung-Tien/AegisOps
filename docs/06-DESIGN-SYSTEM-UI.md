# 06 — Design System, UI/UX Architecture & i18n Spec

> **Phong cách chủ đạo:** Bento Grid + Dark Elevation 3 tầng + Modern Minimalism (chuẩn Linear / Vercel / Raycast).  
> **Quy tắc tuyệt đối:** Cấm hoàn toàn emoji trong giao diện người dùng (chỉ dùng `lucide-react`). Mọi thành phần tương tác tôn trọng `prefers-reduced-motion`.

---

## 1. Design Tokens

### 1.1. Bảng màu (Dark Elevation 3 tầng & Light Minimalism)

| Token | Dark Mode (Mặc định) | Light Mode | Vai trò |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#09090B` (Zinc 950) | `#FAFAFA` (Zinc 50) | Nền ứng dụng cấp 0 |
| `--bg-surface` | `#111114` | `#FFFFFF` | Card, Sidebar, Bento Cell cấp 1 |
| `--bg-elevated` | `#18181B` (Zinc 900) | `#F4F4F5` (Zinc 100) | Modal, Drawer, Popover, Command Palette cấp 2 |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | `rgba(9, 9, 11, 0.08)` | Viền phân tách tinh tế 1px |
| `--text-primary` | `#FAFAFA` | `#09090B` | Tiêu đề, số liệu KPI |
| `--text-secondary` | `#A1A1AA` | `#52525B` | Nhãn phụ, metadata |
| `--accent-primary` | `#3B82F6` (Blue 500) | `#2563EB` (Blue 600) | Hành động chính, focus ring |
| `--status-active` | `#10B981` (Emerald 500) | `#059669` | `ACTIVE`, Gate Pass, `IN_FLOW` |
| `--status-warning` | `#F59E0B` (Amber 500) | `#D97706` | SPOF Warning, `PENDING_APPROVAL` |
| `--status-danger` | `#EF4444` (Red 500) | `#DC2626` | `FROZEN_FOR_REFACTOR`, Break-Glass, Gate Blocked |

### 1.2. Typography & Motion
- **Font UI:** `Inter` (`next/font/google`), bảng số liệu kích hoạt `tabular-nums`.
- **Font Code / ID / Countdown:** `JetBrains Mono` cho mã CR (`CR-2026-0042`), Asset Code (`PAY-CORE`), đồng hồ đếm ngược JIT/Focus, và JSON Diff Viewer.
- **Motion (`motion`):**
  - Spring chuẩn cho Drawer/Modal: `{ type: "spring", stiffness: 380, damping: 32 }`.
  - Bắt buộc bọc hoặc đọc `useReducedMotion()`; khi bật giảm chuyển động, chuyển sang fade tức thì `duration: 0.01`.

---

## 2. App Shell & Anti-Scroll Rules

- **Khung gốc (`AppShell`):** `h-dvh w-full overflow-x-clip flex`.
- **Sidebar (`z-30`):** Rộng `240px` (mở rộng) / `64px` (thu gọn), chuyển thành Sheet/Drawer trên màn hình `< 768px`.
- **Topbar (`z-20`):** Cao `56px`, chứa:
  - Nút mở **Command Palette (`Cmd+K`)** (`cmdk`) tìm nhanh Asset, CR, hoặc chuyển màn hình.
  - **Focus Status Pill** (hiển thị trạng thái `IN_FLOW` / `AVAILABLE` và bộ đếm ngược nếu đang Focus).
  - Bộ chuyển đổi ngôn ngữ (`vi` / `en`) và Theme Toggle (`next-themes`).
- **Main Canvas:** `flex-1 min-w-0 overflow-y-auto p-4 md:p-6` — **duy nhất 1 thanh cuộn dọc** toàn ứng dụng.
- **Modal & Slide-over Drawer (`vaul` / Radix Dialog):** `max-h-[90dvh] flex flex-col`, phần thân cuộn nội bộ `overflow-y-auto`.
- **Responsive:** Hoạt động mượt từ `360px` (Mobile) tới `2560px+` (Ultrawide).
- **Phím tắt toàn cục (`react-hotkeys-hook`):**
  - `Cmd+K` / `Ctrl+K`: Mở Command Palette.
  - `C`: Mở nhanh Drawer tạo Change Request (khi không focus vào input).
  - `F`: Bật/tắt nhanh chế độ Deep Work Focus (`IN_FLOW`).
  - `G` rồi `D`: Điều hướng nhanh về Governance Dashboard (`/`).

---

## 3. Đặc tả 6 Màn hình & Tương tác Nâng cao

### 3.1. Governance Bento Dashboard (`/`)
- **Bố cục 12 cột (`grid-cols-1 lg:grid-cols-12 gap-4`):**
  - **Hàng 1 (4 KPI Cards x 3 cols):** Active Assets & SPOF Count, Open Tech Debt Hours, Pending/Blocked CRs, Active JIT Grants.
  - **Hàng 2 — Interactive Tech Debt Simulator (8 cols):** Biểu đồ Recharts `AreaChart` hiển thị đường cong tích lũy lãi kép hiện tại + đường tham chiếu ngang `debt_ceiling_hours`. Đi kèm thanh trượt (Slider) `1 - 12 tuần` mô phỏng tức thì bằng `decimal.js` thời điểm Asset sẽ chạm trần và chuyển sang `FROZEN_FOR_REFACTOR`.
  - **Hàng 2 — Live Active JIT & Focus Panel (4 cols):** Danh sách quyền JIT đang chạy với bộ đếm ngược từng giây (`JetBrains Mono`, `tabular-nums`) cập nhật qua SSE, kèm nút `Revoke Now`.
  - **Hàng 3 (12 cols):** TanStack Table v8 hiển thị Pending CRs và cảnh báo SPOF cần xử lý, hỗ trợ lọc URL qua `nuqs`.

### 3.2. Asset Registry & Blast Radius (`/assets`)
- **Chế độ Tab (`Table` | `Dependency Graph`):**
  - Tab **Table:** Hiển thị `code`, `name`, `type`, `criticality`, `status` badge (`ACTIVE` / `FROZEN_FOR_REFACTOR`), huy hiệu `SPOF` (icon `ShieldAlert` từ `lucide-react`), `current_debt_hours / debt_ceiling_hours`.
  - Tab **Dependency Graph (`@xyflow/react` + `dagre`):** Tự động dàn trang đồ thị hướng trái-phải. Khi bấm vào một node Asset, tự động làm nổi bật (highlight) toàn bộ chuỗi phụ thuộc `HARD`/`SOFT` (Blast Radius) và tô viền đỏ nếu có node đang `FROZEN_FOR_REFACTOR`.

### 3.3. Tech Debt Ledger (`/tech-debt`)
- **Bảng khoản vay:** Hiển thị `title`, `asset`, `principal_hours`, `weekly_interest_rate`, `accrued_hours`, `status`.
- **Slide-over Drawer chi tiết:** Hiển thị lịch sử biến động lãi kép hàng tuần từ `debt_interest_logs` (bất biến), liên kết `pr_url`, và nút `Approve Payoff` (bọc `RoleGate` chỉ bật cho `TECH_LEAD`/`ADMIN_SECURITY` và tự vô hiệu hóa kèm tooltip giải thích SoD nếu người dùng hiện tại là `created_by`).

### 3.4. Change Requests (`/change-requests`)
- **Split-pane Drawer:**
  - Cột trái: Trực quan hóa State Machine hiện tại (`DRAFT` -> `CLOSED`), thông tin `rollback_plan`, `post_deploy_test_plan`, và **JSON Diff Viewer** (`diff`) so sánh `before_state` / `after_state` từ Audit Logs.
  - Cột phải (**Policy Gates Checklist**): Hiển thị 4 đèn trạng thái xanh/đỏ (`CheckCircle2` / `XCircle` từ `lucide-react`) cho: (1) Rollback & Test Plan >= 30 ký tự, (2) Asset Debt Ceiling (`ACTIVE` hoặc `is_refactor_only`), (3) Freeze Window, (4) SoD Check (`approved_by !== created_by`).

### 3.5. JIT Access & Break-Glass (`/jit-access`)
- **Danh sách Grant:** Live countdown theo `expires_at`, phân biệt rõ badge `CR_BOUND` và `BREAK_GLASS`.
- **Optimistic Revoke:** Bấm `Revoke Now` cập nhật trạng thái UI ngay lập tức (`REVOKED`) và rollback kèm `sonner` toast lỗi nếu API thất bại.
- **Kích hoạt Break-Glass:** Sử dụng nút **Hold-to-Confirm 1.5s** (thanh tiến trình chạy quanh nút khi giữ chuột/phím) -> mở modal nhập lý do khẩn cấp và mã **TOTP 2FA 6 số**.

### 3.6. Deep Work Firewall (`/firewall`)
- **Minimal Focus Mode:** Khi bật `IN_FLOW`, giao diện làm mờ Sidebar (`opacity-40 pointer-events-none` trừ nút thoát Focus), hiển thị đồng hồ đếm ngược phiên tập trung và danh sách **Digest Queue** đang được giữ lại.
- **Interrupt Requests & Trust Score:** Danh sách yêu cầu ngắt quãng đã nhận/gửi; mỗi yêu cầu `is_override = true` có nút `Flag Abuse` (1 lần duy nhất) để trừ `25` điểm `trust_score` của người gửi và hiển thị cảnh báo nếu người gửi bị khóa override 7 ngày.

---

## 4. Kiến trúc Component 3 Tầng & i18n

```text
frontend/src/
├── components/
│   ├── ui/        # Tầng 1: shadcn/ui primitives (Button, Dialog, Drawer, Table, Badge)
│   └── shared/    # Tầng 2: AppShell, CommandPalette, RoleGate, HoldToConfirmButton, JsonDiffViewer, SseStatusPill
└── features/      # Tầng 3: Business modules (dashboard, assets, tech-debt, change-requests, jit-access, firewall)
```

### Namespace `next-intl` (`messages/{locale}/`)
- `common.json`: Điều hướng, nút bấm chung, trạng thái hệ thống, phím tắt.
- `errors.json`: Map **1-1** toàn bộ `error.code` từ Backend (ví dụ `CR_BLOCKED_ASSET_FROZEN`, `SOD_SELF_APPROVAL_FORBIDDEN`, `JIT_BREAK_GLASS_REVIEW_OVERDUE`, `FIREWALL_TRUST_SCORE_LOW`).
- `dashboard.json`, `assets.json`, `techDebt.json`, `changeRequests.json`, `jitAccess.json`, `firewall.json`.
