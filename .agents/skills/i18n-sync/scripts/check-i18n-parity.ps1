# Script: Check i18n Key Parity Between vi and en (PowerShell)
$viFiles = Get-ChildItem -Path "frontend/messages/vi" -Filter "*.json"
foreach ($file in $viFiles) {
    $enPath = Join-Path "frontend/messages/en" $file.Name
    if (-not (Test-Path $enPath)) {
        Write-Error "Missing English namespace file: $enPath"
        exit 1
    }
    $viKeys = (Get-Content $file.FullName -Raw | ConvertFrom-Json).PSObject.Properties.Name | Sort-Object
    $enKeys = (Get-Content $enPath -Raw | ConvertFrom-Json).PSObject.Properties.Name | Sort-Object
    $diff = Compare-Object $viKeys $enKeys
    if ($diff) {
        Write-Error "Key mismatch in $($file.Name): $($diff | Out-String)"
        exit 1
    }
}
Write-Output "All vi/en i18n namespace keys match 100%."
