# Modo desenvolvimento: Next.js com hot reload + app Electron (que sobe o backend e os motores).
$root = Split-Path $PSScriptRoot -Parent
$next = Start-Process npm -ArgumentList "run", "dev" -WorkingDirectory "$root\frontend" -PassThru -WindowStyle Minimized
try {
    while (-not (Test-NetConnection 127.0.0.1 -Port 3000 -InformationLevel Quiet -WarningAction SilentlyContinue)) { Start-Sleep 1 }
    $env:CLYP_DEV_URL = "http://localhost:3000"
    & "$root\desktop\node_modules\electron\dist\electron.exe" "$root\desktop"
} finally {
    taskkill /pid $next.Id /T /F | Out-Null
}
