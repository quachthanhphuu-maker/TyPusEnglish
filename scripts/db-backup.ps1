<#
.SYNOPSIS
  Non-destructive PostgreSQL database backup script for TyPusEnglish (Task 11-001).
.DESCRIPTION
  Uses pg_dump in custom format (-Fc) to create a timestamped logical backup
  outside the application public/ directory and writes a SHA-256 checksum sidecar.
  Reads DATABASE_URL from the current process environment (NEVER prints secrets).
.EXAMPLE
  $env:DATABASE_URL = "postgresql://..."
  .\scripts\db-backup.ps1 -OutputDir ".\backups" -Label "nightly"
#>

[CmdletBinding()]
param(
  [string]$OutputDir = (Join-Path (Get-Location) "backups"),
  [string]$Label = "scheduled",
  [int]$RetentionDays = 14
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not $env:DATABASE_URL -or [string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
  Write-Error "DATABASE_URL environment variable is required. Export DATABASE_URL before running db-backup.ps1."
  exit 1
}

$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if (-not $pgDump) {
  Write-Error "pg_dump was not found on PATH. Install PostgreSQL client tools before running backups."
  exit 1
}

$resolvedOut = [System.IO.Path]::GetFullPath($OutputDir)
if ($resolvedOut -match '[\\/]public([\\/]|$)') {
  Write-Error "Refusing to store database backups inside a public/ directory."
  exit 1
}

if (-not (Test-Path $resolvedOut)) {
  New-Item -ItemType Directory -Path $resolvedOut -Force | Out-Null
}

$safeLabel = ($Label -replace '[^a-zA-Z0-9_-]', '_').ToLowerInvariant()
$timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmssZ")
$dumpFile = Join-Path $resolvedOut "typus_${safeLabel}_${timestamp}.dump"
$checksumFile = "${dumpFile}.sha256"

Write-Host "[db-backup] Starting non-destructive pg_dump to $dumpFile ..."
& $pgDump.Source --format=custom --no-owner --no-privileges --file="$dumpFile" "$env:DATABASE_URL"
if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_dump failed with exit code $LASTEXITCODE."
  exit $LASTEXITCODE
}

$hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
$fileInfo = Get-Item -Path $dumpFile
"$hash  $($fileInfo.Name)" | Set-Content -Path $checksumFile -Encoding UTF8

Write-Host "[db-backup] Backup completed successfully."
Write-Host "[db-backup] File      : $($fileInfo.FullName)"
Write-Host "[db-backup] SizeBytes : $($fileInfo.Length)"
Write-Host "[db-backup] SHA-256   : $hash"

if ($RetentionDays -gt 0) {
  $cutoff = (Get-Date).AddDays(-$RetentionDays)
  Get-ChildItem -Path $resolvedOut -Filter "typus_*.dump" | Where-Object { $_.LastWriteTime -lt $cutoff } | ForEach-Object {
    Write-Host "[db-backup] Pruning expired backup: $($_.Name)"
    Remove-Item -Path $_.FullName -Force -ErrorAction SilentlyContinue
    Remove-Item -Path "$($_.FullName).sha256" -Force -ErrorAction SilentlyContinue
  }
}
