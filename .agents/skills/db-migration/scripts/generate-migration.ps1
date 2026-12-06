# Script: Generate and Verify Drizzle Migration (PowerShell)
Set-Location backend
npx drizzle-kit generate
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Output "Migration generated. Inspect drizzle/ output before running migrate."
