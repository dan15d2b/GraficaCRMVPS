# Inicia o servidor de desenvolvimento do MetrikGraf CRM Integrado (PowerShell 5.1+)
$ErrorActionPreference = "Stop"

$scriptDir = $PSScriptRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $scriptDir)
$envLocalPath = Join-Path $repoRoot ".env.local"

if (-not (Test-Path $envLocalPath)) {
    Write-Host "[dev][ERRO] Arquivo .env.local nao encontrado em '$repoRoot'." -ForegroundColor Red
    Write-Host "Execute primeiro: .\scripts\windows\setup.ps1" -ForegroundColor Yellow
    exit 1
}

Push-Location $repoRoot
try {
    Write-Host "[dev] Iniciando Next.js dev server (npx pnpm dev)..." -ForegroundColor Cyan
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    & npx pnpm dev
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $prevPref
    exit $exitCode
} finally {
    Pop-Location
}
