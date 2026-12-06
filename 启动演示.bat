@echo off
chcp 65001 >nul
title 认知引力 · 一键启动演示
cd /d "%~dp0"

echo.
echo   ============================================
echo      认知引力 Cognitive Gravity
echo      演示环境 · 一键启动
echo   ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  [错误] 没有检测到 Node.js
  echo.
  echo  请先安装 Node.js 18 或更高版本： https://nodejs.org/
  echo  安装完重新双击本文件即可。
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo  [1/3] 首次运行，正在安装依赖，大约需要几分钟，请耐心等...
  echo.
  call npm install-scripts approve esbuild >nul 2>nul
  call npm install
  if errorlevel 1 (
    echo  [错误] 依赖安装失败，检查一下网络再重试
    pause
    exit /b 1
  )
) else (
  echo  [1/3] 依赖已就绪
)

if not exist ".env.local" (
  echo  [错误] 缺少 AI 配置文件 .env.local
  echo  这个文件应该和本 bat 在同一个文件夹里，不要把 .env.local 删掉。
  pause
  exit /b 1
)

echo  [2/3] 正在启动本地服务...
echo  [3/3] 5 秒后自动打开浏览器 http://localhost:5173
echo.
echo  --------------------------------------------
echo   录制过程中请保持这个黑窗口开着
echo   录完之后，按 Ctrl+C 停掉服务即可
echo  --------------------------------------------
echo.

start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 5; Start-Process 'http://localhost:5173'"
call npm run dev -- --port 5173 --strictPort

pause
