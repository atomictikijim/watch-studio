@echo off
setlocal
title Watch Studio - one-time Windows setup
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed on this PC.
  echo.
  echo 1. Open https://nodejs.org in your browser.
  echo 2. Download the LTS version for Windows and install it with the default options.
  echo 3. Close this window, then double-click SETUP-WINDOWS.bat again.
  echo.
  pause
  exit /b 1
)

echo Node.js found:
node --version
echo.

if not exist node_modules (
  echo Step 1 of 2 - downloading the app's build tools. This takes a few minutes...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :failed
) else (
  echo Step 1 of 2 - build tools already present.
)
echo.

echo Step 2 of 2 - building the Windows installer...
call npm run dist
if errorlevel 1 goto :failed

echo.
echo Done. The installer is in the dist folder next to this file:
for %%f in ("dist\Watch-Studio-Setup-*.exe") do echo   %%~nxf
echo.
echo Opening that folder for you. Double-click the Setup file, then follow the wizard.
start "" "%~dp0dist"
pause
exit /b 0

:failed
echo.
echo Something went wrong above. The last lines usually say why.
echo Copy the text from this window and send it to me.
pause
exit /b 1
