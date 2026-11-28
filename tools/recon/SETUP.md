# 在另一台机器上装本地重建服务

仓库里只有代码，模型权重和依赖（约 6.8 GB）不入库。按下面几步在自己机器上装。

需要：Python 3.10+、约 8 GB 磁盘；有 NVIDIA 显卡更好（8G 显存够）。

## 1. 依赖装进 `tools/recon/lib`（不污染系统 Python）

```bash
cd tools/recon
mkdir -p lib

pip install --target lib transformers==4.40.2 tokenizers==0.19.1 huggingface_hub==0.24.5 \
    trimesh omegaconf einops scikit-image fast_simplification rembg onnxruntime

# 有 CUDA 显卡时装这个（约 2.5G）
pip install --target lib --no-deps --index-url https://download.pytorch.org/whl/cu121 torch
# 没显卡就用系统自带的 CPU 版 torch
```

## 2. 源码与权重

```bash
python fetch_weights.py        # TripoSR 权重 1.6G → weights/model.ckpt
python fetch.py                # 源码 zip + config.yaml
```

或者手动：

```bash
curl -L https://github.com/VAST-AI-Research/TripoSR/archive/refs/heads/main.zip -o triposr.zip
unzip triposr.zip            # 解出 TripoSR-main/
curl -L https://huggingface.co/stabilityai/TripoSR/resolve/main/config.yaml -o weights/config.yaml
curl -L https://huggingface.co/stabilityai/TripoSR/resolve/main/model.ckpt  -o weights/model.ckpt
```

## 3. 启动

```bash
# 环境变量都写在仓库根目录的 start-recon.cmd 里（Windows）
./start-recon.cmd

# 或者手动
RES=256 DEVICE=cuda python server.py
```

`GET /health` 返回 `{"ok":true,"ready":true,"device":"cuda"}` 就算好了。
站点里的模型工坊会自动探测它。

## 踩过的坑（Windows）

| 现象 | 原因 | 处理 |
|---|---|---|
| `pip` 报 `PermissionError: ...\pip-unpack-...` | `tempfile.mkdtemp` 用 0o700 建目录，受限环境下写不进去 | 用 `tools/pyfix/sitecustomize.py`（`PYTHONPATH` 指过去） |
| HF 下载失败 | 默认缓存落在无写权限的目录 | `HF_HOME` 指到工程内 |
| 权重下载卡住 / TLS 报错 | huggingface 的 xet 传输走 rustls | `HF_HUB_DISABLE_XET=1`，或直接用 `fetch_weights.py`（urllib） |
| `load_state_dict` 一堆 missing keys | transformers 5.x 改了 DINOv2 模块名 | 固定 4.40.2 |
| 重建出来是"一团" | 没抠背景 | 已接 rembg |
| marching cubes 报 negative strides | skimage 返回的 faces 是反向视图 | `np.ascontiguousarray` |

## 已知问题

单图重建目前会塌成**薄浮雕**（实测两张输入都是 0.33:1:0.97 左右）。
还在查：疑似 `torchmcubes` 与 `skimage` 等值面语义差异，或 256 分辨率下阈值要重调。
换了更好的模型（Stable Fast 3D / Hunyuan3D-2mini）也可以直接替换 `server.py` 里的 `reconstruct()`。
