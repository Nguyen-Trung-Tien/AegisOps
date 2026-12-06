# Workflow: Sync API Types (`/sync-api-types`)

Follow this sequence whenever Backend DTOs, controllers, or response envelopes change:

1. **Update Backend Contract:**
   - Update `nestjs-zod` schema and `@nestjs/swagger` decorators in `backend/src/modules/<module>/presentation/`.
   - Ensure error codes match `docs/05-API-CONTRACT-ERRORS.md`.
2. **Export OpenAPI 3.1 Specification:**
   - Run `cd backend; npm run openapi:export` to generate `backend/openapi.json` (or fetch from running `/api/docs-json`).
3. **Generate Frontend TypeScript Types:**
   - Run `cd frontend; npx openapi-typescript ../backend/openapi.json -o src/lib/api/schema.d.ts`.
4. **Verify Frontend Compatibility:**
   - Run `cd frontend; npx tsc --noEmit` to catch any breaking contract changes in `openapi-fetch` calls and TanStack Query hooks.
5. **Sync i18n Error Keys:**
   - Add any new `error.code` keys to `frontend/messages/vi/errors.json` and `frontend/messages/en/errors.json`.
