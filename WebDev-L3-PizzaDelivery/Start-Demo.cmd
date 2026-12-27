@echo off
setlocal
cd /d "%~dp0"
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd install
  if errorlevel 1 goto failed
)
call npm.cmd run demo
if errorlevel 1 goto failed
exit /b 0
:failed
echo Check the error above. Node.js 22.13 or newer and an internet connection are required for installation.
pause
exit /b 1
