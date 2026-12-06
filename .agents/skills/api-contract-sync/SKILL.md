---
name: api-contract-sync
description: Synchronize Backend nestjs-zod + Swagger OpenAPI 3.1 schema with Frontend openapi-typescript and openapi-fetch client.
---

# Skill: API Contract Sync (OpenAPI Codegen)

## When to Use
Use this skill whenever adding or modifying Backend REST endpoints, Zod DTOs, or Frontend API calls.

## Mandatory Procedure
1. **Define DTOs with `nestjs-zod`:** Use `createZodDto(schema)` and annotate controllers with `@nestjs/swagger` (`@ApiResponse`, `@ApiTags`).
2. **Export OpenAPI Spec:** Generate `backend/openapi.json` from the NestJS Swagger document (served via `@scalar/nestjs-api-reference`).
3. **Generate Frontend Types:** Run `openapi-typescript` to overwrite `frontend/src/lib/api/schema.d.ts`.
4. **Consume via `openapi-fetch`:** Never use `axios` and never write manual API TypeScript interfaces in `frontend/`.
5. **Verify Error Codes:** Ensure all `error.code` values match `docs/05-API-CONTRACT-ERRORS.md`.
