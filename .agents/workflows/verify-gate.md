# Workflow: Verify Gate (`/verify-gate`)

Run this verification checklist before completing any feature or PR in AegisOps:

1. **Static Type & Lint Check:**
   - Backend: `cd backend; npx tsc --noEmit` (must pass with `strict` and `noUncheckedIndexedAccess`).
   - Frontend: `cd frontend; npx tsc --noEmit; npx biome check .`.
2. **OpenAPI & i18n Parity Check:**
   - Confirm `frontend/src/lib/api/schema.d.ts` matches the latest Backend OpenAPI JSON.
   - Confirm every `error.code` in `backend/` exists in both `frontend/messages/vi/errors.json` and `frontend/messages/en/errors.json`.
3. **Security & Precision Audit:**
   - Search for forbidden patterns: `axios`, `Number(` in debt/interest math, hardcoded secrets/passwords, or Unicode emojis in `frontend/src`.
4. **Automated Test Execution:**
   - Backend Unit & Integration: `cd backend; npm run test` (Vitest + Supertest + Testcontainers).
   - Frontend Unit & E2E: `cd frontend; npm run test; npx playwright test`.
5. **Health Check Verification:**
   - Ensure `GET /health` returns HTTP `200` with PostgreSQL 17 and Redis/Valkey up.
