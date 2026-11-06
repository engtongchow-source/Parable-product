@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion

rem Parable 工作台安装器：把本目录注册成 DSH profile 的插件。
rem 用法：
rem   install.cmd                      装进 desktop profile
rem   install.cmd web                  装进 web profile
rem   install.cmd desktop "dsh.cmd 路径"
rem 只调用 DSH 自带的 dsh 命令行，不手改 profile 的 package.json。

set "PLUGIN_DIR=%~dp0"
if not exist "!PLUGIN_DIR!package.json" set "PLUGIN_DIR=%~dp0.."
for %%I in ("!PLUGIN_DIR!") do set "PLUGIN_DIR=%%~fI"
set "PLUGIN_LINK=!PLUGIN_DIR:\=/!"

set "PROFILE=%~1"
if not defined PROFILE set "PROFILE=desktop"

set "DSH_CLI="
if not "%~2"=="" (
  set "DSH_CLI=%~2"
) else if defined DSH_CLI_PATH (
  set "DSH_CLI=!DSH_CLI_PATH!"
)

if not defined DSH_CLI (
  for /f "delims=" %%P in ('where dsh 2^>nul') do if not defined DSH_CLI set "DSH_CLI=%%P"
)

if not defined DSH_CLI (
  for %%R in (
    "%LOCALAPPDATA%\Programs\DeepSeek Harness"
    "%LOCALAPPDATA%\DeepSeek Harness"
    "%ProgramFiles%\DeepSeek Harness"
    "%APPDATA%\DeepSeek Harness"
  ) do (
    if not defined DSH_CLI if exist "%%~R\resources\runtime\cli\bin\dsh.cmd" (
      set "DSH_CLI=%%~R\resources\runtime\cli\bin\dsh.cmd"
    )
  )
)

if not defined DSH_CLI goto :notfound
if not exist "!DSH_CLI!" goto :notfound

echo.
echo   Parable 工作台
echo   插件目录  !PLUGIN_DIR!
echo   profile   !PROFILE!
echo   启动器    !DSH_CLI!
echo.

"!DSH_CLI!" plugin --profile "!PROFILE!" add "link:!PLUGIN_LINK!"
if errorlevel 1 goto :failed

echo.
echo 安装完成。请完全退出并重新打开 DeepSeek Harness，左侧栏会出现 Parable 图标。
echo 访谈数据在 %USERPROFILE%\.dsh\parable\ 。
if /i not "%PARABLE_NOPAUSE%"=="1" pause
exit /b 0

:notfound
echo.
echo 找不到 DSH 的命令行启动器 dsh.cmd。
echo 请把它作为第二个参数传进来，例如：
echo   install.cmd desktop "D:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"
echo 也可以先设置环境变量 DSH_CLI_PATH。
if /i not "%PARABLE_NOPAUSE%"=="1" pause
exit /b 1

:failed
echo.
echo 安装失败：dsh plugin 返回了错误，请把上面的输出发给维护者。
if /i not "%PARABLE_NOPAUSE%"=="1" pause
exit /b 1
