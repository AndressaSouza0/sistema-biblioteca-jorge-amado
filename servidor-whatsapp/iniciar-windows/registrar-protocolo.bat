@echo off
title Registrar Protocolo - Servidor WhatsApp
echo.
echo  =============================================
echo   Registrando protocolo do Servidor WhatsApp
echo  =============================================
echo.

set "LAUNCHER=%~dp0iniciar-protocolo.bat"

reg add "HKEY_CURRENT_USER\Software\Classes\biblioteca-server" /ve /d "URL:Biblioteca Server Protocol" /f >nul 2>&1
reg add "HKEY_CURRENT_USER\Software\Classes\biblioteca-server" /v "URL Protocol" /d "" /f >nul 2>&1
reg add "HKEY_CURRENT_USER\Software\Classes\biblioteca-server\shell\open\command" /ve /d "\"%LAUNCHER%\" \"%%1\"" /f >nul 2>&1

if %errorlevel%==0 (
    echo  Protocolo registrado com sucesso!
    echo.
    echo  Agora voce pode iniciar o servidor
    echo  pelo botao na tela de WhatsApp do sistema.
) else (
    echo  Erro ao registrar o protocolo.
    echo  Tente executar como administrador.
)
echo.
pause
