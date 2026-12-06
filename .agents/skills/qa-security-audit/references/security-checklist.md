# Reference: Security Audit Checklist

- [ ] `JwtAuthGuard -> WorkspaceMemberGuard -> RolesGuard` applied on all workspace endpoints
- [ ] `workspace_id` enforced in every Drizzle `WHERE` clause
- [ ] SoD self-approval blocked across all 4 roles (including `ADMIN_SECURITY`)
- [ ] `argon2` password hashing & `HttpOnly` refresh token rotation
- [ ] `otplib` TOTP 2FA verified before issuing 60-min `BREAK_GLASS` grant
- [ ] No hardcoded passwords, JWT secrets, S3 keys, or error message prose
