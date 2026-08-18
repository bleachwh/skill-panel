@echo off
setlocal

set "ROOT=%~dp0"
set "LAUNCH_LOG=%ROOT%skill-panel-launch.log"

rem Wait for the local service before asking Windows to open the browser.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%start-skill-panel.ps1" -NoBrowser > "%LAUNCH_LOG%" 2>&1
if errorlevel 1 (
  start "" notepad.exe "%LAUNCH_LOG%"
  exit /b 1
)

start "" "http://127.0.0.1:4178/"
exit /b 0
