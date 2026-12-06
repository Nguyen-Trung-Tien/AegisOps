---
name: qa-security-audit
description: Audit RBAC, SoD, workspace_id tenant isolation, Argon2/TOTP/S3 security, and secret hygiene in AegisOps.
---

# Skill: QA & Security Audit

## When to Use
Use this skill before completing any security-sensitive feature (Auth, RBAC, Handover S3 Upload, Break-Glass TOTP, CR Gates, Firewall Trust Score).

## Mandatory Procedure
1. **Tenant Isolation Check:** Confirm every DB query filters by `workspace_id` from `WorkspaceMemberGuard`, never trusting unvalidated body/query tenant IDs.
2. **SoD Verification:** Verify `approved_by !== created_by`, `approved_payoff_by !== created_by`, `post_hoc_reviewed_by !== user_id`, and `from_user_id !== to_user_id`.
3. **Auth & Secrets:** Verify `argon2` hashing, `HttpOnly` refresh cookies, Redis `@nestjs/throttler`, `otplib` TOTP verification on Break-Glass, and zero hardcoded secrets.
4. **S3 Evidence Verification:** Confirm `HeadObject` validation on workspace-scoped S3 keys before storing `dry_run_evidence_url` or `pir_report_url`.
