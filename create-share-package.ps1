$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ReleaseDir = Join-Path $Root "release"
$PackageDir = Join-Path $ReleaseDir "skill-panel-local"
$ZipPath = Join-Path $ReleaseDir "skill-panel-local.zip"

New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null
if (Test-Path $PackageDir) {
  Remove-Item -LiteralPath $PackageDir -Recurse -Force
}
if (Test-Path $ZipPath) {
  Remove-Item -LiteralPath $ZipPath -Force
}

New-Item -ItemType Directory -Force -Path $PackageDir | Out-Null

$include = @(
  "server",
  "src",
  "index.html",
  "package.json",
  "package-lock.json",
  "vite.config.js",
  "start-skill-panel.ps1",
  "install-local.ps1",
  "README-FRIEND.md",
  "LICENSE",
  "CHANGELOG.md"
)

foreach ($item in $include) {
  $source = Join-Path $Root $item
  if (-not (Test-Path $source)) {
    continue
  }
  $target = Join-Path $PackageDir $item
  Copy-Item -LiteralPath $source -Destination $target -Recurse
}

Compress-Archive -Path (Join-Path $PackageDir "*") -DestinationPath $ZipPath
Write-Host "Created $ZipPath"
