---
name: testing-quality-gate
description: Execute Vitest, Supertest, @testcontainers/postgresql, React Testing Library, Playwright E2E, Biome, and TypeScript strict checks.
---

# Skill: Testing & Quality Gate

## When to Use
Use this skill to run the full verification suite before marking any task or phase complete.

## Mandatory Procedure
1. **TypeScript Strict Check:** Run `tsc --noEmit` in both `backend/` and `frontend/`.
2. **Biome Lint & Format:** Run `npx biome check .` in `frontend/`.
3. **Backend Unit & Integration Tests:** Run Vitest unit tests (`decimal.js` precision, state machines) and `@testcontainers/postgresql` integration tests (`SELECT ... FOR UPDATE`, partial indexes, RBAC/SoD).
4. **Frontend Unit & Playwright E2E:** Run Vitest + RTL component tests and Playwright E2E tests for Cross-module Gates.
5. **Report Exact Scope:** Only report tests as passing after running them post-final-edit with zero skipped assertions.
