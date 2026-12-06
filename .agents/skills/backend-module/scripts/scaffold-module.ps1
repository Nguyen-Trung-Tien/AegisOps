# Script: Scaffold Backend Module Directories (PowerShell)
param(
    [Parameter(Mandatory = $true)]
    [string]$ModuleName
)

$base = "backend/src/modules/$ModuleName"
$dirs = @(
    "$base/domain",
    "$base/application/use-cases",
    "$base/application/ports",
    "$base/infrastructure/repositories",
    "$base/presentation/dto"
)

foreach ($dir in $dirs) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
}
Write-Output "Scaffolded Clean Architecture layers at $base"
