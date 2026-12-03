param(
  [switch]$Seed
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$appDir = Join-Path $root 'src\frontend'
if (-not (Test-Path $appDir)) {
  throw "Application directory not found: $appDir"
}

function Import-EnvFile {
  param([string]$Path)
  if (-not (Test-Path $Path)) { return }
  Get-Content $Path | ForEach-Object {
    if ($_ -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
      $key = $matches[1]
      $val = $matches[2].Trim().Trim('"').Trim("'")
      if (-not [Environment]::GetEnvironmentVariable($key, 'Process')) {
        [Environment]::SetEnvironmentVariable($key, $val, 'Process')
      }
    }
  }
}

function Test-TcpPort {
  param(
    [string]$TargetHost,
    [int]$Port,
    [int]$TimeoutMs = 1500
  )
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect($TargetHost, $Port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
      $client.EndConnect($iar)
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Test-DockerReady {
  cmd /c "docker info >nul 2>&1"
  return ($LASTEXITCODE -eq 0)
}

# Load .env.local first, then .env as fallback (without overwriting existing env vars)
Import-EnvFile (Join-Path $appDir '.env.local')
Import-EnvFile (Join-Path $appDir '.env')

$dbHost = '127.0.0.1'
$dbPort = 5433
$dbUrl = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Process')
if ($dbUrl -and $dbUrl -match '^postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+):(\d+)/([^?]+)') {
  if (-not [Environment]::GetEnvironmentVariable('POSTGRES_USER', 'Process')) {
    [Environment]::SetEnvironmentVariable('POSTGRES_USER', $matches[1], 'Process')
  }
  if (-not [Environment]::GetEnvironmentVariable('POSTGRES_PASSWORD', 'Process')) {
    [Environment]::SetEnvironmentVariable('POSTGRES_PASSWORD', $matches[2], 'Process')
  }
  $dbHost = $matches[3]
  $dbPort = [int]$matches[4]
  if (-not [Environment]::GetEnvironmentVariable('POSTGRES_DB', 'Process')) {
    [Environment]::SetEnvironmentVariable('POSTGRES_DB', $matches[5], 'Process')
  }
}

$wslKeepAlive = $null

try {
  $totalSteps = if ($Seed) { 4 } else { 3 }
  $step = 1

  Write-Host "$step/$totalSteps Checking PostgreSQL (${dbHost}:${dbPort})..." -ForegroundColor Cyan

  if (Test-DockerReady) {
    Write-Host '  -> Docker daemon detected. Starting PostgreSQL via Docker Compose...' -ForegroundColor DarkCyan
    docker compose up -d postgres --wait
    if ($LASTEXITCODE -ne 0) {
      throw 'Failed to start PostgreSQL via Docker Compose. If port 5433 is already bound (e.g. by netsh portproxy), free the port or stop the conflicting service.'
    }
  } else {
    Write-Host '  -> Docker daemon is not running. Checking WSL Ubuntu PostgreSQL fallback...' -ForegroundColor Yellow
    cmd /c "wsl -d Ubuntu -e test -x /usr/sbin/service >nul 2>&1"
    if ($LASTEXITCODE -ne 0) {
      throw 'Neither Docker Desktop nor WSL Ubuntu PostgreSQL is available. Please start Docker Desktop and re-run .\start.ps1.'
    }

    $wslKeepAlive = Start-Process -FilePath 'wsl.exe' -ArgumentList '-d', 'Ubuntu', '-e', 'sleep', 'infinity' -WindowStyle Hidden -PassThru
    wsl -d Ubuntu -u root sh -c "/usr/sbin/service postgresql status >/dev/null 2>&1 || /usr/sbin/service postgresql start"
    if ($LASTEXITCODE -ne 0) {
      throw 'Failed to start PostgreSQL inside WSL Ubuntu.'
    }

    if (-not (Test-TcpPort -TargetHost $dbHost -Port $dbPort)) {
      $wslIp = (wsl -d Ubuntu hostname -I).Trim().Split(' ')[0]
      if ($wslIp) {
        Write-Host "  -> Updating Windows portproxy ${dbHost}:${dbPort} -> ${wslIp}:5432..." -ForegroundColor DarkCyan
        cmd /c "netsh interface portproxy delete v4tov4 listenaddress=$dbHost listenport=$dbPort >nul 2>&1"
        cmd /c "netsh interface portproxy add v4tov4 listenaddress=$dbHost listenport=$dbPort connectaddress=$wslIp connectport=5432 >nul 2>&1"
      }
      if (-not (Test-TcpPort -TargetHost $dbHost -Port $dbPort)) {
        throw "WSL PostgreSQL is running at ${wslIp}:5432 but ${dbHost}:${dbPort} is not reachable. Run PowerShell as Administrator to forward port ${dbPort} -> ${wslIp}:5432, or start Docker Desktop."
      }
    }
    Write-Host "  -> WSL PostgreSQL ready at ${dbHost}:${dbPort}." -ForegroundColor Green
  }

  $step++
  if (-not (Test-Path (Join-Path $appDir 'node_modules'))) {
    Write-Host 'Installing dependencies in src/frontend...' -ForegroundColor Cyan
    pnpm --dir $appDir install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw 'pnpm install failed.' }
  }

  Write-Host "$step/$totalSteps Generating Prisma client and applying migrations..." -ForegroundColor Cyan
  pnpm --dir $appDir exec prisma generate
  if ($LASTEXITCODE -ne 0) { throw 'prisma generate failed.' }

  pnpm --dir $appDir exec prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy failed.' }

  if ($Seed) {
    $step++
    Write-Host "$step/$totalSteps Seeding local test accounts..." -ForegroundColor Cyan
    node (Join-Path $appDir 'scripts\seed-accounts.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'seed-accounts.mjs failed.' }
  }

  $step++
  Write-Host "$step/$totalSteps Starting TyPusEnglish (FE + BE) on http://localhost:3000 ..." -ForegroundColor Cyan
  pnpm --dir $appDir dev
} finally {
  if ($wslKeepAlive -and -not $wslKeepAlive.HasExited) {
    Stop-Process -Id $wslKeepAlive.Id -Force -ErrorAction SilentlyContinue
  }
}
