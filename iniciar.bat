@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale o Node.js 22.4 ou superior.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo npm nao foi encontrado. Reinstale o Node.js com o npm incluido.
  pause
  exit /b 1
)

if not exist package.json (
  echo package.json nao foi encontrado nesta pasta.
  pause
  exit /b 1
)

call npm ls --depth=0 >nul 2>&1
if errorlevel 1 (
  echo Dependencias ausentes ou incompletas. Instalando...
  if exist package-lock.json (
    call npm ci
  ) else (
    call npm install
  )
  if errorlevel 1 (
    echo A instalacao das dependencias falhou.
    pause
    exit /b 1
  )
)


node index.js
set "BOT_EXIT_CODE=%ERRORLEVEL%"
echo.
echo O bot foi encerrado com codigo %BOT_EXIT_CODE%.
pause
exit /b %BOT_EXIT_CODE%
