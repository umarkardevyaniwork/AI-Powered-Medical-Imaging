# start-local.ps1
# Starts all 3 services in separate PowerShell windows
# Run from the project root: .\start-local.ps1

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting MedScan AI - All Services" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan

# ── Python AI Model ──────────────────────────────────────────────
Write-Host "[1/3] Starting Python AI service on port 5001..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command",
    "Set-Location '$root\model'; Write-Host 'AI Model Service' -ForegroundColor Cyan; python app.py"

Start-Sleep -Seconds 2

# ── Node.js Backend ──────────────────────────────────────────────
Write-Host "[2/3] Starting Node.js backend on port 5000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command",
    "Set-Location '$root\server'; Write-Host 'Node.js Backend' -ForegroundColor Yellow; npm run dev"

Start-Sleep -Seconds 2

# ── React Frontend ───────────────────────────────────────────────
Write-Host "[3/3] Starting React frontend on port 3000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-Command",
    "Set-Location '$root\client'; Write-Host 'React Frontend' -ForegroundColor Magenta; npm start"

Write-Host ""
Write-Host "All services starting!" -ForegroundColor Green
Write-Host "  React    -> http://localhost:3000" -ForegroundColor Magenta
Write-Host "  Backend  -> http://localhost:5000" -ForegroundColor Yellow
Write-Host "  AI Model -> http://localhost:5001" -ForegroundColor Cyan
Write-Host ""
Write-Host "Close the individual windows to stop services." -ForegroundColor Gray
