# Desenvolvimento em localhost: backend (:8000, auto-reload) + interface Next.js (:3000).
# Abra http://localhost:3000 no navegador. Ctrl+C encerra os dois.
$root = Split-Path $PSScriptRoot -Parent
$backend = Start-Process "$root\backend\.venv\Scripts\python.exe" `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload", "--reload-dir", "app" `
    -WorkingDirectory "$root\backend" -PassThru -NoNewWindow
try {
    Push-Location "$root\frontend"
    npm run dev -- --port 3000
} finally {
    Pop-Location
    taskkill /pid $backend.Id /T /F | Out-Null
}
