@echo off
setlocal
cd /d "%~dp0"

tasklist /FI "IMAGENAME eq SPWorldGen.exe" 2>nul | find /I "SPWorldGen.exe" >nul
if not errorlevel 1 (
  echo [SPWorldGen] SPWorldGen.exe is already running.
  echo [SPWorldGen] Close the existing SPWorldGen window first to rebuild, or open http://127.0.0.1:5140/ in your browser.
  start "" "http://127.0.0.1:5140/"
  pause
  exit /b 0
)

echo [SPWorldGen] Building SPWorldGen (Release)...
dotnet build "SPWorldGen.csproj" -c Release -m:1 --nologo
if errorlevel 1 (
  echo.
  echo [SPWorldGen] Build failed! Check errors above.
  pause
  exit /b 1
)

echo [SPWorldGen] Starting http://127.0.0.1:5140/ ...
"bin\Release\net10.0\SPWorldGen.exe" --open
pause
