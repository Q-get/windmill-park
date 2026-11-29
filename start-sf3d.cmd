@echo off
chcp 65001 >nul
cd /d "%~dp0"
setlocal

rem DSH 沙箱下 tempfile.mkdtemp 会写出受限 DACL，补丁让 pip/rembg 能正常建目录
set PYTHONPATH=%~dp0tools\pyfix;%PYTHONPATH%
set TMP=%~dp0tools\tmp
set TEMP=%~dp0tools\tmp
set TMPDIR=%~dp0tools\tmp

rem 模型与缓存都放工程里
set HF_HOME=%~dp0tools\sf3d\hf
set HF_HUB_DISABLE_XET=1
set U2NET_HOME=%~dp0tools\sf3d\u2net

set PORT=8766

echo 启动三维重建服务  http://127.0.0.1:%PORT%
echo 首次启动加载模型约 30 秒，之后每张照片约 10 秒。
python tools\sf3d\server.py
