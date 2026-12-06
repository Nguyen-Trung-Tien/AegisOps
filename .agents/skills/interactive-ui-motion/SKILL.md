---
name: interactive-ui-motion
description: Implement Bento grids, Recharts Debt Simulator, xyflow + dagre Blast Radius graph, Hold-to-Confirm 1.5s, and motion springs.
---

# Skill: Interactive UI & Motion

## When to Use
Use this skill when implementing advanced interactive visualizations, keyboard shortcuts, or physics-based motion in AegisOps.

## Mandatory Procedure
1. **Motion Foundation & Accessibility:** Wrap root providers in `<MotionConfig reducedMotion="user">`, import presets (`SPRING_SNAPPY`, `SPRING_SMOOTH`, `EASE_OUT_EXPO`) from `@/lib/motion`, use primitives from `@/components/shared/motion` (`PageTransition`, `StaggerList`, `AnimatedTabs`, `HoldToConfirmButton`, `StatusPulse`), and animate GPU-only properties (`transform`, `opacity`, `clip-path` — never `width`, `top`, `left`, or `margin`).
2. **Interactive Tech Debt Simulator:** Render Recharts `AreaChart` with a `1-12` week slider computing projections via `decimal.js` (`ROUND_HALF_UP`) against `debt_ceiling_hours`.
3. **Blast Radius Dependency Graph:** Use `@xyflow/react` + `dagre` LR layout; clicking a node highlights upstream/downstream `HARD`/`SOFT` dependencies and flags `FROZEN_FOR_REFACTOR`.
4. **Break-Glass Hold-to-Confirm:** Use `HoldToConfirmButton` (`scaleX: 0 -> 1` over `1500ms`, early-release spring-back + shake) before unlocking the TOTP 2FA modal or sending an Emergency Override.
5. **Global Hotkeys:** Wire `Cmd+K` (`cmdk`), `C`, `F`, and `G+D` using `react-hotkeys-hook`.
