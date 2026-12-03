@echo off
cd /d "%~dp0.."

netstat -ano 2>nul | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    exit
)

for /f "tokens=5" %%p in ('netstat -ano 2^>nul ^| findstr ":3000 " ^| findstr "TIME_WAIT CLOSE_WAIT"') do (
    taskkill /PID %%p /F >nul 2>&1
)

start "Servidor WhatsApp - Biblioteca" node bot.js
