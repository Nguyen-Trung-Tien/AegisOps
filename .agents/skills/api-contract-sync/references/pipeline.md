# Reference: OpenAPI Typegen Pipeline

```text
Backend (nestjs-zod + @nestjs/swagger)
  -> backend/openapi.json (@scalar/nestjs-api-reference)
  -> npx openapi-typescript ../backend/openapi.json -o frontend/src/lib/api/schema.d.ts
  -> frontend/src/lib/api/client.ts (createClient<paths>)
  -> TanStack Query v5 hooks
```
