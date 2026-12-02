# Gera o instalador do Clyp: desktop\release\Clyp Setup <versão>.exe
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

Write-Host "1/4 Frontend (export estático)"
Push-Location "$root\frontend"; npm run build; if ($LASTEXITCODE) { throw "build do frontend falhou" }; Pop-Location

Write-Host "2/4 Backend (PyInstaller)"
Push-Location "$root\backend"
uv run pyinstaller --noconfirm --clean --name clyp-backend --onedir --collect-submodules uvicorn --hidden-import python_multipart run.py
if ($LASTEXITCODE) { throw "PyInstaller falhou" }
Pop-Location

Write-Host "3/4 FFmpeg embutido"
$ff = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source
if (-not $ff) { throw "FFmpeg não encontrado no PATH (winget install Gyan.FFmpeg)" }
$vendor = "$root\desktop\vendor\ffmpeg"
New-Item -ItemType Directory -Force $vendor | Out-Null
Copy-Item (Join-Path (Split-Path $ff) "ffmpeg.exe"), (Join-Path (Split-Path $ff) "ffprobe.exe") $vendor -Force

Write-Host "4/4 Instalador (electron-builder)"
Push-Location "$root\desktop"; npm run dist; if ($LASTEXITCODE) { throw "electron-builder falhou" }; Pop-Location

Get-ChildItem "$root\desktop\release\*.exe" | Select-Object Name, @{n = "MB"; e = { [math]::Round($_.Length / 1MB) } }
