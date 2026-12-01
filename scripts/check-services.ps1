# Verifica os serviços do Clyp sem depender do backend.
param(
    [string]$Ollama = "http://127.0.0.1:11434",
    [string]$ComfyUI = "http://127.0.0.1:8188"
)

function Check($name, [scriptblock]$test) {
    try { $detail = & $test; Write-Host ("[OK]   {0,-10} {1}" -f $name, $detail) -ForegroundColor Green }
    catch { Write-Host ("[FALHA] {0,-9} {1}" -f $name, $_.Exception.Message) -ForegroundColor Red }
}

Check "GPU" { (nvidia-smi --query-gpu=name,memory.total --format=csv,noheader) }
Check "FFmpeg" { (ffmpeg -hide_banner -version | Select-Object -First 1) }
Check "Docker" { $v = docker version --format '{{.Server.Version}}' 2>$null; if (-not $v) { throw "daemon parado (abra o Docker Desktop)" }; $v }
Check "Ollama" { (Invoke-RestMethod "$Ollama/api/version" -TimeoutSec 3).version }
Check "ComfyUI" { $null = Invoke-RestMethod "$ComfyUI/system_stats" -TimeoutSec 3; "online" }
