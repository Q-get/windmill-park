@echo off
chcp 65001 >nul
cd /d "%~dp0"
setlocal

rem DSH 沙箱下 tempfile.mkdtemp 会写出受限 DACL，补丁让 pip/rembg 能正常建目录
set PYTHONPATH=%~dp0tools\pyfix;%PYTHONPATH%
set TMP=%~dp0tools\tmp
set TEMP=%~dp0tools\tmp
set TMPDIR=%~dp0tools\tmp

rem 模型和缓存都放工程里，避免写到工作区外
set HF_HOME=%~dp0tools\recon\hf
set HF_HUB_CACHE=%~dp0tools\recon\hf\hub
set TRANSFORMERS_CACHE=%~dp0tools\recon\hf\hub
set HF_HUB_DISABLE_XET=1
set U2NET_HOME=%~dp0tools\recon\u2net

set PORT=8765
set RES=256
set FACES=24000
if not defined DEVICE set DEVICE=cuda

echo 启动照片三维重建服务  http://127.0.0.1:%PORT%
echo 首次启动加载模型约 40 秒，之后每张照片约 15 秒（CPU）。
cd /d "%~dp0"
python tools\recon\server.py
