# Bootstrap local do MetrikGraf CRM Integrado (PowerShell 5.1+)
$ErrorActionPreference = "Stop"

$scriptDir = $PSScriptRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $scriptDir)

function Write-Step {
    param([string]$Message)
    Write-Host "[setup] $Message" -ForegroundColor Cyan
}

function Fail-Setup {
    param([string]$Message)
    Write-Host "[setup][ERRO] $Message" -ForegroundColor Red
    exit 1
}

function Invoke-NativeChecked {
    param(
        [string]$Label,
        [scriptblock]$Command
    )
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $Command
        $exitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ($exitCode -ne 0) {
        Fail-Setup "$Label falhou com codigo $exitCode."
    }
}

function New-RandomHex32 {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    } finally {
        $rng.Dispose()
    }
    return ([System.BitConverter]::ToString($bytes) -replace "-", "").ToLowerInvariant()
}

function Get-JsonPropValue {
    param(
        [object]$Obj,
        [string[]]$Names
    )
    if ($null -eq $Obj) {
        return $null
    }
    foreach ($name in $Names) {
        $prop = $Obj.PSObject.Properties[$name]
        if ($null -ne $prop -and -not [string]::IsNullOrWhiteSpace([string]$prop.Value)) {
            return ([string]$prop.Value).Trim()
        }
    }
    return $null
}

function Get-SupabaseLocalCredentials {
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $rawJson = (& npx supabase status -o json 2>$null | Out-String).Trim()
    $jsonExit = $LASTEXITCODE
    $ErrorActionPreference = $prevPref

    $apiUrl = $null
    $anonKey = $null
    $serviceKey = $null

    if ($jsonExit -eq 0 -and -not [string]::IsNullOrWhiteSpace($rawJson)) {
        $firstBrace = $rawJson.IndexOf("{")
        $lastBrace = $rawJson.LastIndexOf("}")
        if ($firstBrace -ge 0 -and $lastBrace -gt $firstBrace) {
            $jsonCandidate = $rawJson.Substring($firstBrace, ($lastBrace - $firstBrace) + 1)
            try {
                $parsed = $jsonCandidate | ConvertFrom-Json
                $apiUrl = Get-JsonPropValue -Obj $parsed -Names @("API_URL", "api_url", "ApiUrl")
                $anonKey = Get-JsonPropValue -Obj $parsed -Names @("ANON_KEY", "anon_key", "AnonKey", "PUBLISHABLE_KEY", "publishable_key")
                $serviceKey = Get-JsonPropValue -Obj $parsed -Names @("SERVICE_ROLE_KEY", "service_role_key", "ServiceRoleKey", "SECRET_KEY", "secret_key")
            } catch {
                Write-Host "[setup] Aviso: falha ao ler JSON do supabase status; tentando fallback texto." -ForegroundColor Yellow
            }
        }
    }

    if ([string]::IsNullOrWhiteSpace($apiUrl) -or [string]::IsNullOrWhiteSpace($anonKey) -or [string]::IsNullOrWhiteSpace($serviceKey)) {
        $prevPref2 = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        $rawText = (& npx supabase status 2>&1 | Out-String)
        $textExit = $LASTEXITCODE
        $ErrorActionPreference = $prevPref2

        if ($textExit -ne 0 -or [string]::IsNullOrWhiteSpace($rawText)) {
            Fail-Setup "Nao foi possivel obter status do Supabase local."
        }

        if ([string]::IsNullOrWhiteSpace($apiUrl) -and $rawText -match "(?im)API URL\s*:\s*(\S+)") {
            $apiUrl = $Matches[1].Trim()
        }
        if ([string]::IsNullOrWhiteSpace($anonKey) -and $rawText -match "(?im)(?:anon|publishable)\s+key\s*:\s*(\S+)") {
            $anonKey = $Matches[1].Trim()
        }
        if ([string]::IsNullOrWhiteSpace($serviceKey) -and $rawText -match "(?im)(?:service_role|secret)\s+key\s*:\s*(\S+)") {
            $serviceKey = $Matches[1].Trim()
        }
    }

    if ([string]::IsNullOrWhiteSpace($apiUrl) -or [string]::IsNullOrWhiteSpace($anonKey) -or [string]::IsNullOrWhiteSpace($serviceKey)) {
        Fail-Setup "Nao foi possivel extrair API_URL, ANON_KEY e SERVICE_ROLE_KEY de 'npx supabase status'."
    }

    return @{
        Url = $apiUrl
        AnonKey = $anonKey
        ServiceRoleKey = $serviceKey
    }
}

function Update-EnvLocalFile {
    param(
        [string]$EnvPath,
        [hashtable]$Credentials
    )

    $existingValues = @{}
    $existingLines = @()

    if (Test-Path $EnvPath) {
        $existingLines = Get-Content -Path $EnvPath -Encoding UTF8
        foreach ($line in $existingLines) {
            if ($line -match "^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$") {
                $k = $Matches[1].Trim()
                $v = $Matches[2].Trim()
                $existingValues[$k] = $v
            }
        }
    }

    $appUrl = "http://localhost:3000"
    if ($existingValues.ContainsKey("NEXT_PUBLIC_APP_URL") -and -not [string]::IsNullOrWhiteSpace($existingValues["NEXT_PUBLIC_APP_URL"])) {
        $appUrl = $existingValues["NEXT_PUBLIC_APP_URL"]
    }

    $internalSecret = $null
    if ($existingValues.ContainsKey("INTERNAL_SECRET") -and -not [string]::IsNullOrWhiteSpace($existingValues["INTERNAL_SECRET"])) {
        $internalSecret = $existingValues["INTERNAL_SECRET"]
    } else {
        $internalSecret = New-RandomHex32
    }

    $localWaSim = "true"
    if ($existingValues.ContainsKey("MG_ALLOW_LOCAL_WHATSAPP_SIMULATION") -and -not [string]::IsNullOrWhiteSpace($existingValues["MG_ALLOW_LOCAL_WHATSAPP_SIMULATION"])) {
        $localWaSim = $existingValues["MG_ALLOW_LOCAL_WHATSAPP_SIMULATION"]
    }

    $managedValues = [ordered]@{
        "NEXT_PUBLIC_SUPABASE_URL" = $Credentials.Url
        "NEXT_PUBLIC_SUPABASE_ANON_KEY" = $Credentials.AnonKey
        "SUPABASE_SERVICE_ROLE_KEY" = $Credentials.ServiceRoleKey
        "NEXT_PUBLIC_APP_URL" = $appUrl
        "INTERNAL_SECRET" = $internalSecret
        "MG_ALLOW_LOCAL_WHATSAPP_SIMULATION" = $localWaSim
    }

    $outputLines = New-Object System.Collections.Generic.List[string]
    $writtenKeys = @{}

    if ($existingLines.Count -gt 0) {
        foreach ($line in $existingLines) {
            if ($line -match "^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=") {
                $k = $Matches[1].Trim()
                if ($managedValues.Contains($k)) {
                    $outputLines.Add("$k=$($managedValues[$k])")
                    $writtenKeys[$k] = $true
                    continue
                }
            }
            $outputLines.Add($line)
        }
    } else {
        $outputLines.Add("# Gerado por scripts/windows/setup.ps1 para desenvolvimento local")
        $outputLines.Add("# Chaves opcionais (ex.: OPENROUTER_API_KEY, OPENAI_API_KEY) podem ser adicionadas abaixo.")
    }

    foreach ($k in $managedValues.Keys) {
        if (-not $writtenKeys.ContainsKey($k)) {
            $outputLines.Add("$k=$($managedValues[$k])")
        }
    }

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllLines($EnvPath, $outputLines.ToArray(), $utf8NoBom)
}

Push-Location $repoRoot
try {
    Write-Step "Validando Node.js..."
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Fail-Setup "Node.js nao encontrado no PATH. Instale Node.js 22+ antes de continuar."
    }
    Invoke-NativeChecked -Label "node -v" -Command { & node -v }

    Write-Step "Validando pnpm via npx..."
    if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
        Fail-Setup "npx nao encontrado no PATH."
    }
    Invoke-NativeChecked -Label "npx pnpm -v" -Command { & npx pnpm -v }

    Write-Step "Validando Docker Desktop..."
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Host ""
        Write-Host "Docker Desktop nao esta instalado ou nao esta no PATH." -ForegroundColor Yellow
        Write-Host "Instale e inicie o Docker Desktop: https://www.docker.com/products/docker-desktop/" -ForegroundColor Yellow
        exit 1
    }

    $prevDockerPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    & docker info 2>&1 | Out-Null
    $dockerExit = $LASTEXITCODE
    $ErrorActionPreference = $prevDockerPref
    if ($dockerExit -ne 0) {
        Write-Host ""
        Write-Host "Docker Desktop nao esta em execucao (docker info falhou)." -ForegroundColor Yellow
        Write-Host "Abra o Docker Desktop (https://www.docker.com/products/docker-desktop/) e aguarde ficar ativo." -ForegroundColor Yellow
        exit 1
    }

    Write-Step "Instalando dependencias (npx pnpm install)..."
    Invoke-NativeChecked -Label "npx pnpm install" -Command { & npx pnpm install }

    Write-Step "Subindo Supabase local (npx supabase start)..."
    Invoke-NativeChecked -Label "npx supabase start" -Command { & npx supabase start }

    Write-Step "Lendo credenciais locais do Supabase..."
    $creds = Get-SupabaseLocalCredentials

    $envLocalPath = Join-Path $repoRoot ".env.local"
    Write-Step "Atualizando .env.local preservando chaves opcionais..."
    Update-EnvLocalFile -EnvPath $envLocalPath -Credentials $creds

    Write-Step "Aplicando migrations (npx supabase migration up)..."
    Invoke-NativeChecked -Label "npx supabase migration up" -Command { & npx supabase migration up }

    $seedScript = Join-Path $repoRoot "scripts\seed-mg-presets.ts"
    if (Test-Path $seedScript) {
        Write-Step "Executando seed de presets MetrikGraf..."
        Invoke-NativeChecked -Label "npx tsx scripts/seed-mg-presets.ts" -Command { & npx tsx scripts/seed-mg-presets.ts }
    } else {
        Write-Step "scripts/seed-mg-presets.ts ainda nao existe; pulando seed."
    }

    Write-Host ""
    Write-Host "[setup] Ambiente pronto! Execute .\scripts\windows\dev.ps1 para iniciar o app." -ForegroundColor Green
} finally {
    Pop-Location
}
