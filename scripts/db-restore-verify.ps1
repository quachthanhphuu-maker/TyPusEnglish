<#
.SYNOPSIS
  Non-destructive PostgreSQL backup & restore verification script (Task 11-002).
.DESCRIPTION
  Verifies:
  1. Backup file exists and is non-empty.
  2. SHA-256 checksum matches its .sha256 sidecar.
  3. pg_restore --list successfully reads the archive table-of-contents (non-destructive).
  4. Optionally restores into an isolated scratch/staging database ONLY when -VerifyTargetDatabaseUrl
     is explicitly supplied (NEVER touches production DATABASE_URL).
.EXAMPLE
  .\scripts\db-restore-verify.ps1 -BackupFile ".\backups\typus_scheduled_20261207_120000Z.dump"
#>

[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile,

  [string]$VerifyTargetDatabaseUrl = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path -Path $BackupFile -PathType Leaf)) {
  Write-Error "Backup file not found: $BackupFile"
  exit 1
}

$fileInfo = Get-Item -Path $BackupFile
if ($fileInfo.Length -le 0) {
  Write-Error "Backup file is empty: $BackupFile"
  exit 1
}

$checksumFile = "${BackupFile}.sha256"
$actualHash = (Get-FileHash -Path $BackupFile -Algorithm SHA256).Hash.ToLowerInvariant()

if (Test-Path -Path $checksumFile -PathType Leaf) {
  $expectedLine = (Get-Content -Path $checksumFile -Raw).Trim()
  $expectedHash = ($expectedLine -split '\s+')[0].ToLowerInvariant()
  if ($actualHash -ne $expectedHash) {
    Write-Error "SHA-256 checksum mismatch! Expected=$expectedHash Actual=$actualHash"
    exit 1
  }
  Write-Host "[db-restore-verify] SHA-256 checksum verified: $actualHash"
} else {
  Write-Warning "[db-restore-verify] No .sha256 sidecar found; computed SHA-256=$actualHash"
}

$pgRestore = Get-Command pg_restore -ErrorAction SilentlyContinue
if (-not $pgRestore) {
  Write-Error "pg_restore was not found on PATH. Install PostgreSQL client tools."
  exit 1
}

Write-Host "[db-restore-verify] Inspecting archive table-of-contents (non-destructive)..."
$toc = & $pgRestore.Source --list "$BackupFile"
if ($LASTEXITCODE -ne 0) {
  Write-Error "pg_restore --list failed with exit code $LASTEXITCODE. Archive may be corrupted."
  exit $LASTEXITCODE
}

$tableEntries = @($toc | Where-Object { $_ -match '\bTABLE\s+DATA\b' }).Count
Write-Host "[db-restore-verify] Archive TOC valid. TABLE DATA entries: $tableEntries"

if (-not [string]::IsNullOrWhiteSpace($VerifyTargetDatabaseUrl)) {
  if ($env:DATABASE_URL -and $VerifyTargetDatabaseUrl -eq $env:DATABASE_URL) {
    Write-Error "Safety guard: VerifyTargetDatabaseUrl must NOT equal live DATABASE_URL."
    exit 1
  }

  Write-Host "[db-restore-verify] Running isolated restore verification against scratch target..."
  & $pgRestore.Source --clean --if-exists --no-owner --no-privileges --dbname="$VerifyTargetDatabaseUrl" "$BackupFile"
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Isolated pg_restore verification failed with exit code $LASTEXITCODE."
    exit $LASTEXITCODE
  }
  Write-Host "[db-restore-verify] Isolated restore completed cleanly."
}

Write-Host "[db-restore-verify] Restore verification PASSED."
