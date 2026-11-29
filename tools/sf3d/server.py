"""本地单图三维重建服务（Stable Fast 3D，GPU）。

    python tools/sf3d/server.py          # 默认 127.0.0.1:8766

接口：
    GET  /health      -> {"ok":true,"ready":bool,"device":"cuda"}
    POST /reconstruct -> body 是图片字节；返回 {"ok":true,"pos":b64,"nor":b64,"col":b64,"count":N}

输出是三角形汤，坐标系与站点一致：Y 向上、脚底在 0、整体高 1.5。
"""
import base64
import io
import json
import os
import sys
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE, 'lib'))
sys.path.insert(0, os.path.join(BASE, 'stable-fast-3d-main'))
sys.path.insert(0, BASE)

os.environ.setdefault('HF_HOME', os.path.join(BASE, 'hf'))
os.environ.setdefault('U2NET_HOME', os.path.join(BASE, 'u2net'))

import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402

import reconstruct as R  # noqa: E402

PORT = int(os.environ.get('PORT', '8766'))
DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'

model = None
load_error = None
_lock = threading.Lock()


def load():
    global model, load_error
    try:
        model = R.load_model(DEVICE)
        print('[sf3d] 模型就绪（%s）' % DEVICE, flush=True)
    except Exception:
        load_error = traceback.format_exc()
        print('[sf3d] 加载失败:\n' + load_error, flush=True)


def do_reconstruct(data):
    img = Image.open(io.BytesIO(data))
    cut = R.prepare_rgba(img)
    from cutout import resize_foreground
    cut = resize_foreground(cut, 0.85)
    v, f, albedo = R.reconstruct(model, cut, DEVICE)
    pos, nor, col = R.normalize_and_flatten(v, f, cut, albedo)
    return {
        'pos': base64.b64encode(pos.tobytes()).decode(),
        'nor': base64.b64encode(nor.tobytes()).decode(),
        'col': base64.b64encode(col.tobytes()).decode(),
        'count': int(pos.shape[0]),
        'faces': int(f.shape[0]),
    }


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header('Content-Length', '0')
        self.end_headers()

    def do_GET(self):
        if self.path.startswith('/health'):
            self._json(200, {
                'ok': True,
                'ready': model is not None,
                'device': DEVICE,
                'error': (load_error.splitlines()[-1] if load_error else None),
            })
        else:
            self._json(404, {'ok': False, 'error': 'not found'})

    def do_POST(self):
        if not self.path.startswith('/reconstruct'):
            self._json(404, {'ok': False, 'error': 'not found'})
            return
        n = int(self.headers.get('Content-Length') or 0)
        data = self.rfile.read(n) if n else b''
        if not data:
            self._json(400, {'ok': False, 'error': '没有收到图片'})
            return
        if model is None:
            self._json(503, {'ok': False, 'error': '模型还没就绪' if not load_error else '模型加载失败'})
            return
        if not _lock.acquire(blocking=False):
            self._json(429, {'ok': False, 'error': '正在重建上一张，稍等'})
            return
        try:
            out = do_reconstruct(data)
            out['ok'] = True
            print('[sf3d] 完成 %d 面' % out['faces'], flush=True)
            self._json(200, out)
        except Exception:
            tb = traceback.format_exc()
            print('[sf3d] 失败:\n' + tb, flush=True)
            self._json(500, {'ok': False, 'error': tb.splitlines()[-1]})
        finally:
            _lock.release()

    def log_message(self, fmt, *args):
        pass


def main():
    print('[sf3d] 端口 %d，设备 %s' % (PORT, DEVICE), flush=True)
    threading.Thread(target=load, daemon=True).start()
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()


if __name__ == '__main__':
    main()
