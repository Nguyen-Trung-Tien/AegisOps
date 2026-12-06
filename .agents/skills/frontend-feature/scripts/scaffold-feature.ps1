# Script: Scaffold Frontend Feature Module (PowerShell)
param(
    [Parameter(Mandatory = $true)]
    [string]$FeatureName
)

$base = "frontend/src/features/$FeatureName"
$dirs = @("$base/components", "$base/hooks", "$base/schemas")
foreach ($dir in $dirs) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
}
Write-Output "Scaffolded frontend feature at $base"
