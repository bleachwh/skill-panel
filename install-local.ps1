param(
  [switch]$NoStart
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ShortcutPath = Join-Path ([Environment]::GetFolderPath("Desktop")) "Skill Panel.lnk"
$StartScript = Join-Path $Root "start-skill-panel.ps1"
$Launcher = Join-Path $Root "launch-skill-panel.cmd"

function Assert-Command {
  param(
    [string]$Name,
    [string]$InstallHint
  )

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "$Name 未安装。$InstallHint"
  }
}

Assert-Command -Name "node" -InstallHint "请先安装 Node.js LTS：https://nodejs.org/"
Assert-Command -Name "npm" -InstallHint "npm 会随 Node.js 一起安装。"

Set-Location $Root

if (-not (Test-Path (Join-Path $Root "node_modules"))) {
  npm install
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($ShortcutPath)
$shortcut.TargetPath = "$env:SystemRoot\System32\cmd.exe"
$shortcut.Arguments = ('/c ""{0}""' -f $Launcher)
$shortcut.WorkingDirectory = $Root
$shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,220"
$shortcut.Save()

if (-not $NoStart) {
  & $StartScript
}
