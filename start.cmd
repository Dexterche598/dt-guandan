@echo off
setlocal
cd /d "%~dp0"
set "RT=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies"
if exist "%RT%\node\bin\node.exe" set "PATH=%RT%\node\bin;%RT%\bin\fallback;%PATH%"
where node >nul 2>nul || (echo Install Node.js 24 first. & pause & exit /b 1)
if not exist node_modules\ws\package.json (
 call pnpm install --prod --frozen-lockfile --ignore-scripts
 if errorlevel 1 (pause & exit /b 1)
)
set "PORT=8788"
set "HOST=127.0.0.1"
echo Open http://127.0.0.1:8788 in your browser.
node src/local.js
pause
