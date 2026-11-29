"""下载 Stable Fast 3D 源码与权重（走 urllib，绕开 git/xet）。"""
import os
import sys
import urllib.request
import zipfile

BASE = os.path.dirname(os.path.abspath(__file__))


def dl(url, dst, ua='sf3d-setup'):
    if os.path.exists(dst) and os.path.getsize(dst) > 1024:
        print('skip', dst, os.path.getsize(dst), flush=True)
        return True
    print('GET', url, flush=True)
    req = urllib.request.Request(url, headers={'User-Agent': ua})
    try:
        with urllib.request.urlopen(req, timeout=120) as r, open(dst + '.part', 'wb') as f:
            total = int(r.headers.get('content-length') or 0)
            n, mark = 0, 0
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
                n += len(chunk)
                if n - mark >= 100 << 20:
                    mark = n
                    print('  %.0f MB%s' % (n / 2 ** 20, (' / %.0f' % (total / 2 ** 20)) if total else ''), flush=True)
        os.replace(dst + '.part', dst)
        print('done', dst, os.path.getsize(dst), flush=True)
        return True
    except Exception as e:
        print('FAIL', url, type(e).__name__, e, flush=True)
        return False


src = os.path.join(BASE, 'sf3d.zip')
if dl('https://github.com/Stability-AI/stable-fast-3d/archive/refs/heads/main.zip', src):
    with zipfile.ZipFile(src) as z:
        z.extractall(BASE)
    print('extracted', flush=True)

w = os.path.join(BASE, 'weights')
os.makedirs(w, exist_ok=True)
for name in ('config.yaml', 'model.safetensors'):
    dl('https://huggingface.co/stabilityai/stable-fast-3d/resolve/main/' + name,
       os.path.join(w, name))

print('ALL DONE', flush=True)
