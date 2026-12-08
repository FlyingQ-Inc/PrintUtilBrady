@echo off
setlocal enabledelayedexpansion

set "APP_DIR=%~dp0.."
if "%PRINTUTILBRADY_HOST%"=="" if not "%M211_HOST%"=="" set "PRINTUTILBRADY_HOST=%M211_HOST%"
if "%PRINTUTILBRADY_PORT%"=="" if not "%M211_PORT%"=="" set "PRINTUTILBRADY_PORT=%M211_PORT%"
if "%PRINTUTILBRADY_HOST%"=="" set "PRINTUTILBRADY_HOST=127.0.0.1"
if "%PRINTUTILBRADY_PORT%"=="" set "PRINTUTILBRADY_PORT=41211"
set "URL=http://%PRINTUTILBRADY_HOST%:%PRINTUTILBRADY_PORT%"

where node >nul 2>&1
if errorlevel 1 (
  echo PrintUtilBrady: Node.js 18+ is required. Install from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "%APP_DIR%\node_modules\@bradycorporation\brady-web-sdk\dist\bundle.js" (
  echo Installing dependencies...
  pushd "%APP_DIR%"
  call npm install --no-audit --no-fund
  popd
)

curl -fsS --max-time 1 "%URL%/api/health" >nul 2>&1
if errorlevel 1 (
  start "" /B node "%APP_DIR%\server.mjs" > "%TEMP%\PrintUtilBrady-server.log" 2>&1
  for /L %%i in (1,1,30) do (
    curl -fsS --max-time 1 "%URL%/api/health" >nul 2>&1
    if not errorlevel 1 goto :launch
    ping -n 1 -w 150 127.0.0.1 >nul
  )
)

:launch
set "BROWSER="
for %%B in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do (
  if exist %%~B if not defined BROWSER set "BROWSER=%%~B"
)

if defined BROWSER (
  start "" "%BROWSER%" --app="%URL%" --window-size=1400,880
) else (
  start "" "%URL%"
)
endlocal
