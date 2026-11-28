@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 风车乐园 · 本地预览

echo.
echo   风车乐园 · Pet Paradise
echo   ------------------------------------
echo   浏览器会自动打开；关掉这个窗口即停止。
echo.

where node >nul 2>nul
if %errorlevel%==0 (
  node serve.mjs --open
  goto end
)

where python >nul 2>nul
if %errorlevel%==0 (
  echo   使用 Python 启动：http://127.0.0.1:8791/
  echo.
  start "" cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8791/"
  python -m http.server 8791 --bind 127.0.0.1
  goto end
)

echo   没有找到 Node.js 或 Python，无法启动本地服务。
echo   你可以安装 Node.js，或把整个文件夹放到任意静态服务器上。
echo.
pause

:end
echo.
echo   本地服务已停止。
pause
