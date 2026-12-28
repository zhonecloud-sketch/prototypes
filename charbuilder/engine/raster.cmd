@echo off
setlocal
set "vswhere=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "vs="
for /f "delims=" %%i in ('"%vswhere%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath') do set "vs=%%i"
if not defined vs (
    echo Install Visual Studio Build Tools with Desktop development with C++.
    exit /b 1
)
call "%vs%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
cd /d "%~dp0__pycache__" || exit /b 1
cl /nologo /O2 /std:c++17 /EHsc /LD ..\raster.cpp /link /EXPORT:raster
