# Script: Sync OpenAPI Types to Frontend (PowerShell)
Set-Location backend
npm run openapi:export
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Set-Location ../frontend
npx openapi-typescript ../backend/openapi.json -o src/lib/api/schema.d.ts
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npx tsc --noEmit
