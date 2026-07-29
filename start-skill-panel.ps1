param(
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Url = "http://127.0.0.1:4177/"

function Test-PanelPort {
  param([int]$Port)
  $connection = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $connection
}

function Start-PanelService {
  param(
    [string]$Name,
    [string]$ScriptName
  )

  $logPath = Join-Path $Root "$Name.log"
  $command = "set NO_PROXY=127.0.0.1,localhost&& npm run $ScriptName >> `"$logPath`" 2>>&1"
  Start-Process -FilePath "cmd.exe" -ArgumentList @("/c", $command) -WorkingDirectory $Root -WindowStyle Hidden
}

if (-not (Test-PanelPort 4178)) {
  Start-PanelService -Name "skill-panel-api" -ScriptName "api"
}

if (-not (Test-PanelPort 4177)) {
  Start-PanelService -Name "skill-panel-ui" -ScriptName "ui"
}

$deadline = (Get-Date).AddSeconds(20)
while ((Get-Date) -lt $deadline) {
  if ((Test-PanelPort 4177) -and (Test-PanelPort 4178)) {
    break
  }
  Start-Sleep -Milliseconds 500
}

if (-not $NoBrowser) {
  Start-Process $Url
}
