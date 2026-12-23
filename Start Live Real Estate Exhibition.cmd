@echo off
setlocal
cd /d "%~dp0"
set "runtime=node.exe"
for /f "delims=" %%P in ('powershell.exe -NoProfile -Command "(Get-AppxPackage -Name OpenAI.CodexPrimaryRuntime*).InstallLocation"') do if exist "%%P\dependencies\node\bin\node.exe" set "runtime=%%P\dependencies\node\bin\node.exe"
if /i "%~1"=="--test" (
  "%runtime%" tools/check.mjs && "%runtime%" tools/interactions.mjs && "%runtime%" --test tools/catalogue.test.mjs tools/service.test.mjs tools/visitors.test.mjs tools/loading.test.mjs
  if errorlevel 1 exit /b 1
  exit /b 0
)
echo Live Real Estate Exhibition
echo Close this window to stop the local server.
"%runtime%" server/start.mjs --open
if errorlevel 1 pause
