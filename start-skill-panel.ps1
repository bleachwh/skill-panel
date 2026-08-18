param(
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Port = 4178
$Url = "http://127.0.0.1:$Port/"

function Test-PanelPort {
  param([int]$Port)
  $connection = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
  return $null -ne $connection
}

function Test-PanelHealth {
  if (-not (Test-PanelPort $Port)) {
    return $false
  }
  try {
    $health = curl.exe --noproxy 127.0.0.1 -s --max-time 2 "http://127.0.0.1:$Port/api/health"
    return $health -match '"name":"skill-panel"'
  } catch {
    return $false
  }
}

function Start-PanelService {
  $logPath = Join-Path $Root "skill-panel.log"
  $command = "set NO_PROXY=127.0.0.1,localhost&& set SKILL_PANEL_API_PORT=$Port&& npm run build && npm run start >> `"$logPath`" 2>>&1"
  Start-Process -FilePath "cmd.exe" -ArgumentList @("/c", $command) -WorkingDirectory $Root -WindowStyle Hidden
}

if (-not (Test-PanelPort $Port)) {
  Start-PanelService
} elseif (-not (Test-PanelHealth)) {
  throw "127.0.0.1:$Port is occupied by another process. Close it and try again."
}

$deadline = (Get-Date).AddSeconds(20)
while ((Get-Date) -lt $deadline) {
  if (Test-PanelHealth) {
    break
  }
  Start-Sleep -Milliseconds 500
}

if (-not (Test-PanelHealth)) {
  throw "Skill Panel did not start within the allowed time. See skill-panel.log."
}

if (-not $NoBrowser) {
  Start-Process $Url
}
