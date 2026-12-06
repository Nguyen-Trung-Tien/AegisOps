# Script: Scan Repository for Forbidden Patterns (PowerShell)
$patterns = @('axios', 'TODO', '\[TBD\]')
foreach ($pattern in $patterns) {
    $matches = Select-String -Path "backend/src/**/*","frontend/src/**/*" -Pattern $pattern -ErrorAction SilentlyContinue
    if ($matches) {
        Write-Warning "Found pattern '$pattern': $($matches.Count) matches"
    }
}
Write-Output "Security & hygiene scan complete."
