# Rule 03: Security, RBAC, SoD & Multi-Tenancy

1. **Backend-First Enforcement:** Every protected route must pass `JwtAuthGuard -> WorkspaceMemberGuard -> RolesGuard`. Frontend `RoleGate` is purely cosmetic UX and never replaces backend checks.
2. **Strict Tenant Isolation (`workspace_id`):**
   - Every business table and query must scope by `workspace_id` derived from `req.workspaceContext.workspaceId` (verified against `workspace_members`).
   - Never trust a `workspace_id` from request body/query if it conflicts with the authenticated route/membership context.
3. **Immutable Separation of Duties (SoD):**
   - `change_requests.approved_by === change_requests.created_by` -> `403 SOD_SELF_APPROVAL_FORBIDDEN`.
   - `tech_debt_entries.approved_payoff_by === tech_debt_entries.created_by` -> `403 SOD_SELF_APPROVAL_FORBIDDEN`.
   - `access_grants.post_hoc_reviewed_by === access_grants.user_id` -> `403 SOD_SELF_APPROVAL_FORBIDDEN`.
   - `handover_checklists.from_user_id === handover_checklists.to_user_id` -> `400 HANDOVER_SAME_USER_FORBIDDEN`.
4. **Authentication & Secrets:**
   - Hash passwords with `argon2` (Argon2id). Store refresh tokens in `HttpOnly`, `Secure`, `SameSite=Lax` cookies with rotation and revocation tracking in `sessions`.
   - Encrypt `users.totp_secret_encrypted` using `ENCRYPTION_KEY` from `.env`.
   - Enforce Redis-backed rate limiting (`@nestjs/throttler`) and `helmet` headers.
5. **Evidence & Attachments:** Never accept arbitrary external URLs as S3 evidence. Issue workspace-scoped S3 Presigned PUT URLs (`@aws-sdk/s3-request-presigner`) and verify object existence via `HeadObject` before persisting `dry_run_evidence_url` or `pir_report_url`.
