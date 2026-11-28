"""直接下 TripoSR 权重（绕开 huggingface_hub 的 xet 传输）。"""
import os
import sys
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
dst = os.path.join(BASE, 'weights', 'model.ckpt')
os.makedirs(os.path.dirname(dst), exist_ok=True)

# 清掉 hung 留下的半截文件
for f in os.listdir(os.path.dirname(dst)):
    if f.endswith('.incomplete') or f.endswith('.lock'):
        try:
            os.remove(os.path.join(os.path.dirname(dst), f))
        except OSError:
            pass

url = 'https://huggingface.co/stabilityai/TripoSR/resolve/main/model.ckpt'
print('GET', url, flush=True)
req = urllib.request.Request(url, headers={'User-Agent': 'python-urllib'})
with urllib.request.urlopen(req, timeout=120) as r, open(dst + '.part', 'wb') as f:
    total = int(r.headers.get('content-length') or 0)
    print('size %.1f MB' % (total / 2 ** 20), flush=True)
    n = 0
    mark = 0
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
print('DONE', dst, os.path.getsize(dst), flush=True)
