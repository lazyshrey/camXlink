@echo off
:: ==============================================================================
:: camXlink Virtual Camera Renamer
:: This script renames the "OBS Virtual Camera" to "camXlink Camera" in the registry
:: so that it appears natively under this name in apps like Zoom, Teams, Discord, etc.
::
:: Requires Administrator privileges.
:: ==============================================================================

net session >nul 2>&1
if %errorLevel% neq 0 (
    echo Requesting Administrator privileges...
    powershell -Command "Start-Process '%~0' -Verb RunAs"
    exit /b
)

echo =====================================================
echo camXlink Virtual Camera Registration Script
echo =====================================================
echo.
:: Ensure the DLL is fully registered in Windows DirectShow first
echo Registering Virtual Camera DLL...
regsvr32 /s "%~dp0..\bin\virtualcam64.dll"

:: OBS Virtual Camera Filter CLSID
set CLSID={A3FCE0F5-3493-419F-958A-ABA1250EC20B}

:: Change the default value of the CLSID key to rename it system-wide
reg add "HKCR\CLSID\%CLSID%" /ve /d "camXlink Camera" /f

:: Update the DirectShow Video Capture Sources category name if it exists there
:: The DirectShow Video Capture category is {860BB310-5D01-11d0-BD3B-00A0C911CE86}
reg add "HKLM\SOFTWARE\Classes\CLSID\{860BB310-5D01-11d0-BD3B-00A0C911CE86}\Instance\%CLSID%" /v "FriendlyName" /d "camXlink Camera" /f

echo.
echo Registration Complete!
echo You may need to restart apps like Zoom or Discord for the new name to appear.
echo.
pause
