# Rule 02: UI/UX & Interactive Standards

1. **Zero Emojis in UI:** Never render Unicode emojis anywhere in JSX, labels, badges, toasts, or i18n JSON files. Use `lucide-react` icons exclusively.
2. **App Shell & Anti-Scroll Discipline:**
   - Root container: `h-dvh w-full overflow-x-clip flex`.
   - Sidebar (`z-30`): `240px` expanded / `64px` collapsed; Sheet/Drawer below `768px`.
   - Topbar (`z-20`): `56px` height containing Command Palette trigger (`Cmd+K`), Focus Status Pill, `vi`/`en` switcher, and `next-themes` toggle.
   - Main Canvas: `flex-1 min-w-0 overflow-y-auto` — the **only** vertical scrollbar at app level.
   - Modals & Drawers (`vaul` / Radix): `max-h-[90dvh]` with internal scroll only. Must support `360px` to Ultrawide without horizontal overflow.
3. **Design Tokens & Typography:**
   - Dark mode 3-tier elevation (`#09090B` canvas, `#111114` surface, `#18181B` elevated) + Light minimalism.
   - `Inter` for UI (`tabular-nums` on KPIs/tables); `JetBrains Mono` for CR codes, Asset codes, live countdowns, and JSON Diffs.
4. **State & Data Fetching:**
   - **FORBIDDEN:** Fetching server data inside `useEffect`. Use TanStack Query v5 (`@tanstack/react-query`) backed by `openapi-fetch`.
   - Use `nuqs` for URL filter/pagination/tab state, TanStack Table v8 for data grids, React Hook Form + Zod for forms, and `zustand` **only** for local Sidebar/Minimal Focus UI state.
5. **Motion & Keyboard Shortcuts:**
   - Use `motion` with spring physics while strictly respecting `useReducedMotion()`.
   - Implement global shortcuts via `react-hotkeys-hook`: `Cmd+K` (Command Palette), `C` (New CR Drawer), `F` (Toggle Focus Mode), `G+D` (Go to Dashboard).
   - Break-Glass action must require a **1.5s Hold-to-Confirm** button before opening the TOTP 2FA modal.
