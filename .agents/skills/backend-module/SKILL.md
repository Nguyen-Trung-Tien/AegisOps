---
name: backend-module
description: Scaffold and implement NestJS v11+ Clean Architecture modules (domain, application, infrastructure, presentation) for AegisOps.
---

# Skill: Backend Module (NestJS Clean Architecture)

## When to Use
Use this skill when creating or refactoring any of the 12 core AegisOps backend modules under `backend/src/modules/<module>/`.

## Mandatory Procedure
1. **Create 4 Clean Layers:**
   - `domain/`: Pure entities, state transition guards, and domain error codes (zero NestJS/Drizzle imports).
   - `application/`: Use-case classes, port interfaces (`*Port`), and transaction orchestration.
   - `infrastructure/`: Drizzle ORM repositories (`workspace_id` scoped) and external adapters.
   - `presentation/`: NestJS Controllers with `nestjs-zod` DTOs, `@ApiTags`, `@RequireRoles`, and `JwtAuthGuard` + `WorkspaceMemberGuard`.
2. **Enforce Tenant & Audit Discipline:** Every mutating use-case must accept `workspaceId`, `actorId`, and `requestId`, and write an `audit_logs` entry inside the same transaction.
3. **Verify:** Run `tsc --noEmit` and unit tests before registering the module in `AppModule`.
