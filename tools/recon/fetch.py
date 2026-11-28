"""下载 TripoSR 源码与权重。断点续传，日志写到 fetch.log。"""
import os
import sys
import zipfile
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE, 'lib'))


def log(*a):
    print(*a, flush=True)


def dl(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 1024:
        log('skip', dst, os.path.getsize(dst))
        return True
    log('GET', url)
    try:
        with urllib.request.urlopen(url, timeout=60) as r, open(dst + '.part', 'wb') as f:
            total = int(r.headers.get('content-length') or 0)
            n = 0
            step = 100 << 20
            mark = 0
            while True:
                chunk = r.read(1 << 20)
                if not chunk:
                    break
                f.write(chunk)
                n += len(chunk)
                if n - mark >= step:
                    mark = n
                    log('  %.0f MB%s' % (n / 2 ** 20, (' / %.0f MB' % (total / 2 ** 20)) if total else ''))
        os.replace(dst + '.part', dst)
        log('done', dst, os.path.getsize(dst))
        return True
    except Exception as e:
        log('FAIL', url, type(e).__name__, e)
        return False


src_zip = os.path.join(BASE, 'triposr.zip')
if dl('https://github.com/VAST-AI-Research/TripoSR/archive/refs/heads/main.zip', src_zip):
    with zipfile.ZipFile(src_zip) as z:
        z.extractall(BASE)
    log('extracted src')

try:
    from huggingface_hub import hf_hub_download
    p = hf_hub_download('stabilityai/TripoSR', 'model.ckpt', local_dir=os.path.join(BASE, 'weights'))
    log('weights', p, os.path.getsize(p))
except Exception as e:
    log('weights FAILED', type(e).__name__, e)
    dl('https://huggingface.co/stabilityai/TripoSR/resolve/main/model.ckpt',
       os.path.join(BASE, 'weights', 'model.ckpt'))

log('ALL DONE')
