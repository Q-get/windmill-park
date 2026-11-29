"""从 ModelScope 镜像下 SF3D 权重（HF 上是 gated，这个不用授权）。"""
import os
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
W = os.path.join(BASE, 'weights')
os.makedirs(W, exist_ok=True)

MIRROR = 'https://modelscope.cn/models/AI-ModelScope/stable-fast-3d/resolve/master/'


def dl(name):
    dst = os.path.join(W, name)
    if os.path.exists(dst) and os.path.getsize(dst) > 1024:
        print('skip', name, os.path.getsize(dst), flush=True)
        return True
    url = MIRROR + name
    print('GET', url, flush=True)
    req = urllib.request.Request(url, headers={'User-Agent': 'sf3d-setup'})
    try:
        with urllib.request.urlopen(req, timeout=180) as r, open(dst + '.part', 'wb') as f:
            total = int(r.headers.get('content-length') or 0)
            print('  size %.1f MB' % (total / 2 ** 20), flush=True)
            n, mark = 0, 0
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
                n += len(chunk)
                if n - mark >= 100 << 20:
                    mark = n
                    print('  %.0f MB' % (n / 2 ** 20), flush=True)
        os.replace(dst + '.part', dst)
        print('done', name, os.path.getsize(dst), flush=True)
        return True
    except Exception as e:
        print('FAIL', name, type(e).__name__, e, flush=True)
        return False


for f in ('config.yaml', 'model.safetensors'):
    dl(f)

print('WEIGHTS DONE', flush=True)
