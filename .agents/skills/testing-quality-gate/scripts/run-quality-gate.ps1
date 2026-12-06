# Script: Run Full Quality Gate (PowerShell)
$ErrorActionPreference = 'Stop'

Push-Location backend
npx tsc --noEmit
npm run test
Pop-Location

Push-Location frontend
npx tsc --noEmit
npx biome check .
npm run test
Pop-Location

Write-Output "All Quality Gates passed."
