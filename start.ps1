$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$envFile = Join-Path $root 'frontend\.env.local'
if (Test-Path $envFile) {
  Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#=\s]+)\s*=\s*(.*)\s*$') {
      $val = $matches[2].Trim().Trim('"').Trim("'")
      [Environment]::SetEnvironmentVariable($matches[1], $val, 'Process')
    }
  }
}

Write-Host '1/3 Starting PostgreSQL via Docker Compose...' -ForegroundColor Cyan
docker compose up -d postgres --wait

Write-Host '2/3 Applying Prisma migrations...' -ForegroundColor Cyan
pnpm --dir frontend exec prisma migrate deploy

Write-Host '3/3 Starting TyPusEnglish frontend on http://localhost:3000 ...' -ForegroundColor Cyan
pnpm --dir frontend dev
