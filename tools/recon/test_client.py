"""调用本地重建服务，把结果存成 npz（供 render_preview.py 预览）。"""
import base64
import json
import os
import sys
import time
import urllib.request

import numpy as np

BASE = os.path.dirname(os.path.abspath(__file__))
PORT = os.environ.get('PORT', '8765')
URL = 'http://127.0.0.1:%s' % PORT


def health():
    with urllib.request.urlopen(URL + '/health', timeout=10) as r:
        return json.loads(r.read())


def f32(b64):
    raw = base64.b64decode(b64)
    return np.frombuffer(raw, dtype=np.float32)


def main():
    img_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        BASE, 'TripoSR-main', 'examples', 'horse.png')
    out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(BASE, 'scan.npz')

    for _ in range(120):
        h = health()
        if h.get('ready'):
            break
        print('等待模型加载…', h.get('error') or '', flush=True)
        time.sleep(5)
    else:
        print('模型一直没就绪')
        return

    data = open(img_path, 'rb').read()
    print('POST', img_path, len(data), 'bytes', flush=True)
    t0 = time.time()
    req = urllib.request.Request(URL + '/reconstruct', data=data,
                                 headers={'Content-Type': 'image/png'})
    with urllib.request.urlopen(req, timeout=1800) as r:
        j = json.loads(r.read())
    if not j.get('ok'):
        print('失败:', j.get('error'))
        return

    pos, nor, col = f32(j['pos']), f32(j['nor']), f32(j['col'])
    print('用时 %.1fs  顶点 %d  面 %d' % (time.time() - t0, j['count'], j['faces']))
    np.savez_compressed(out_path, pos=pos, nor=nor, col=col)
    print('保存', out_path)


if __name__ == '__main__':
    main()
