<#
.SYNOPSIS
    Builds AICount UI on Windows and deploys the production dist/ bundle to the Linux VPS.

.EXAMPLE
    .\deploy.ps1
    .\deploy.ps1 -VpsHost "194.164.151.17" -VpsUser "root" -KeyPath "$HOME\.ssh\id_ed25519"
    .\deploy.ps1 -SkipPull -UploadOnly
#>
[CmdletBinding()]
param(
    [string]$VpsHost = "194.164.151.17",
    [string]$VpsUser = "root",
    [int]$SshPort = 22,
    [string]$KeyPath = "",
    [string]$RemoteStagingDir = "/tmp/aicount-ui-dist",
    [string]$WebRoot = "/var/www/aicount-ui",
    [switch]$SkipPull,
    [switch]$SkipBuild,
    [switch]$UploadOnly
)

$ErrorActionPreference = "Stop"

function Assert-LastExitCode {
    param([string]$StepName)
    if ($LASTEXITCODE -ne 0) {
        throw "$StepName failed with exit code $LASTEXITCODE."
    }
}

$ProjectDir = $PSScriptRoot
if (-not $ProjectDir) {
    $ProjectDir = (Get-Location).Path
}

Write-Host "==> Project directory: $ProjectDir" -ForegroundColor Cyan
Set-Location $ProjectDir

if (-not (Test-Path (Join-Path $ProjectDir "package.json"))) {
    throw "package.json not found in $ProjectDir."
}

# 1. Pull latest main branch
if (-not $SkipPull) {
    Write-Host "==> Pulling latest origin/main..." -ForegroundColor Cyan
    git pull origin main
    Assert-LastExitCode "git pull origin main"
}

# 2. Install dependencies & build production bundle
if (-not $SkipBuild) {
    Write-Host "==> Installing dependencies (npm install)..." -ForegroundColor Cyan
    npm install
    Assert-LastExitCode "npm install"

    Write-Host "==> Typechecking (npm run lint)..." -ForegroundColor Cyan
    npm run lint
    Assert-LastExitCode "npm run lint"

    Write-Host "==> Building production bundle (npm run build)..." -ForegroundColor Cyan
    npm run build
    Assert-LastExitCode "npm run build"
}

$DistDir = Join-Path $ProjectDir "dist"
$DistIndex = Join-Path $DistDir "index.html"
if (-not (Test-Path $DistIndex)) {
    throw "Production build output not found at $DistIndex. Run 'npm run build' first."
}

# Build common SSH / SCP arguments
$SshBaseArgs = @("-p", "$SshPort")
$ScpBaseArgs = @("-P", "$SshPort", "-r")
if ($KeyPath) {
    if (-not (Test-Path $KeyPath)) {
        throw "SSH key not found at: $KeyPath"
    }
    $SshBaseArgs += @("-i", $KeyPath)
    $ScpBaseArgs += @("-i", $KeyPath)
}

$RemoteTarget = "${VpsUser}@${VpsHost}"

# 3. Prepare staging folder on VPS and upload dist contents via SCP
Write-Host "==> Preparing staging directory on $RemoteTarget ($RemoteStagingDir)..." -ForegroundColor Cyan
& ssh @SshBaseArgs $RemoteTarget "rm -rf '$RemoteStagingDir' && mkdir -p '$RemoteStagingDir'"
Assert-LastExitCode "Remote staging directory preparation"

Write-Host "==> Uploading dist/ contents to ${RemoteTarget}:${RemoteStagingDir}/ ..." -ForegroundColor Cyan
$DistItems = Get-ChildItem -Path $DistDir | ForEach-Object { $_.FullName }
& scp @ScpBaseArgs @DistItems "${RemoteTarget}:${RemoteStagingDir}/"
Assert-LastExitCode "SCP upload"

if ($UploadOnly) {
    Write-Host "==> Upload complete (-UploadOnly specified)." -ForegroundColor Green
    Write-Host "Run on your VPS to finish deploying:" -ForegroundColor Yellow
    Write-Host "  bash deploy-vps.sh '$RemoteStagingDir' '$WebRoot'"
    exit 0
}

# 4. Run Linux VPS deployment script remotely over SSH
$VpsScriptPath = Join-Path $ProjectDir "deploy-vps.sh"
if (-not (Test-Path $VpsScriptPath)) {
    throw "Linux deployment script not found at $VpsScriptPath."
}

Write-Host "==> Executing deploy-vps.sh on $RemoteTarget..." -ForegroundColor Cyan
# Normalize CRLF -> LF before streaming to bash on Linux
$VpsScriptContent = (Get-Content -Path $VpsScriptPath -Raw) -replace "`r`n", "`n"
$VpsScriptContent | & ssh @SshBaseArgs $RemoteTarget "bash -s -- '$RemoteStagingDir' '$WebRoot'"
Assert-LastExitCode "Remote VPS deployment"

Write-Host "==> Deployment completed successfully!" -ForegroundColor Green
