---
name: frontend-feature
description: Build Next.js App Router features with TanStack Query v5, nuqs, React Hook Form + Zod, openapi-fetch, and 3-tier components.
---

# Skill: Frontend Feature (Next.js App Router)

## When to Use
Use this skill when building any of the 6 core AegisOps screens (`/`, `/assets`, `/tech-debt`, `/change-requests`, `/jit-access`, `/firewall`) under `frontend/src/features/`.

## Mandatory Procedure
1. **3-Tier Component Separation:** Place primitives in `components/ui/`, cross-feature widgets (`RoleGate`, `AppShell`, `JsonDiffViewer`) in `components/shared/`, and domain code in `features/<feature>/`.
2. **Server State via TanStack Query v5:** Fetch and mutate exclusively with `openapi-fetch` + `useQuery`/`useMutation`. Never fetch inside `useEffect`.
3. **URL & Local State:** Use `nuqs` for filters, search, tabs, and pagination; use `zustand` strictly for Sidebar collapse and Minimal Focus UI state.
4. **Anti-Scroll & Zero Emojis:** Respect `h-dvh w-full overflow-x-clip flex` shell, `max-h-[90dvh]` drawers, and `lucide-react` icons only (zero emojis).
5. **i18n:** Read all labels and error messages via `next-intl` (`useTranslations`).
