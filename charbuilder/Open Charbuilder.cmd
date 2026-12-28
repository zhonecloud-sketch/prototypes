@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "python=.venv\Scripts\python.exe"
set "ENGINE=%~dp0engine"
set "OMP_NUM_THREADS=2"
set "OPENBLAS_NUM_THREADS=1"
if not exist "%python%" (
    uv venv --python 3.14 .venv || goto failed
)
uv pip install --python "%python%" --only-binary :all: -r engine\requirements.txt || goto failed
if not exist engine\node_modules\sculta-3d\package.json (
    call npm ci --prefix engine --ignore-scripts --no-fund --no-audit || goto failed
)
node --version || goto failed
"%python%" engine\models.py || goto failed
"%python%" -c "import sys; sys.path.insert(0,'engine'); import projection; projection.compiler()" || goto failed
echo Keep this window open while using Charbuilder. Press Ctrl+C to stop.
"%python%" tools\local.py --port 8765 --open || goto failed
exit /b 0

:failed
echo Charbuilder could not start. See README.md for setup and troubleshooting.
pause
exit /b 1
