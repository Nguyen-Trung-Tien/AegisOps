# Reference: Quality Gate Commands

| Check | Directory | Command |
| :--- | :--- | :--- |
| Backend Typecheck | `backend/` | `npx tsc --noEmit` |
| Backend Tests (Vitest + Testcontainers) | `backend/` | `npm run test` |
| Frontend Typecheck | `frontend/` | `npx tsc --noEmit` |
| Frontend Lint & Format | `frontend/` | `npx biome check .` |
| Frontend Unit Tests | `frontend/` | `npm run test` |
| E2E Tests | `frontend/` | `npx playwright test` |
