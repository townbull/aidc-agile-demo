@echo off
chcp 65001 >nul
title SMARTCONTROL 演示系统
if not exist "%~dp0tools\windows.ps1" (
  echo 请先把压缩包完整解压，再双击这个文件。
  pause
  exit /b 1
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\windows.ps1" shell
if errorlevel 1 pause
