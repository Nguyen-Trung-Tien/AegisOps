# Rule 01: Code Standards & Precision

1. **TypeScript Strictness:** Both `backend/` and `frontend/` must enforce `"strict": true` and `"noUncheckedIndexedAccess": true` in `tsconfig.json`. Never use `any` or `@ts-ignore` to silence type errors.
2. **Financial & Debt Math Precision:**
   - **FORBIDDEN:** JavaScript `Number` (`float`/`double`) arithmetic for `principal_hours`, `weekly_interest_rate`, `accrued_hours`, `interest_added`, `current_debt_hours`, or `debt_ceiling_hours`.
   - **MANDATORY:** Use `decimal.js` with `Decimal.ROUND_HALF_UP` rounded to 2 decimal places (`toFixed(2)`), backed by PostgreSQL `numeric(10,2)` / `numeric(5,4)`.
3. **Result Pattern & Error Codes:**
   - Domain and Application layers should return typed Results or throw typed DomainExceptions carrying an `error.code` from `docs/05-API-CONTRACT-ERRORS.md` and structured `params`.
   - **FORBIDDEN:** Hardcoding user-facing error message strings in Backend responses or Frontend components. Every error code must map 1:1 to `messages/{locale}/errors.json`.
4. **Zero Hardcoded Secrets:** Never hardcode passwords, JWT secrets, TOTP encryption keys, S3 credentials, or API keys anywhere in code, tests, seeds, or documentation. Read all configuration from `.env` via validated config schemas.
5. **Formatting & Linting:** Frontend uses Biome (`npx biome check .`). Backend uses strict ESLint/Biome rules aligned with NestJS v11+ SWC.
6. **Observability:** Every HTTP request and background job must propagate `requestId` through `nestjs-pino` logs and record `audit_logs.request_id`.
