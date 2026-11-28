"""本地照片三维重建服务（TripoSR，CPU 也能跑）。

启动：
    python tools/recon/server.py            # 默认 127.0.0.1:8765
    PORT=8766 RES=160 python tools/recon/server.py

接口：
    GET  /health      -> {"ok":true,"ready":bool,"error":null}
    POST /reconstruct -> body 是图片字节；返回 {"ok":true,"pos":b64,"nor":b64,"col":b64,"count":N}

网格以「米」为单位输出：Y 轴向上、原点在脚底中心、整体高度 1.5，
和站点里 pet3d/garden3d 的世界尺度一致，前端 setRawGeo 直接吃。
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
sys.path.insert(0, os.path.join(BASE, 'TripoSR-main'))

import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402

PORT = int(os.environ.get('PORT', '8765'))
RES = int(os.environ.get('RES', '144'))
TARGET_FACES = int(os.environ.get('FACES', '24000'))
THRESHOLD = 25.0
HEIGHT = 1.5
DEVICE = 'cpu' if os.environ.get('DEVICE') == 'cpu' else ('cuda' if torch.cuda.is_available() else 'cpu')

model = None
load_error = None
busy = threading.Lock()


def load_model():
    global model, load_error
    try:
        from tsr.system import TSR
        _patch_mc()
        m = TSR.from_pretrained(os.path.join(BASE, 'weights'), 'config.yaml', 'model.ckpt')
        m.renderer.set_chunk_size(8192)
        m.to(DEVICE)
        m.eval()
        model = m
        print('[recon] 模型就绪', flush=True)
    except Exception:
        load_error = traceback.format_exc()
        print('[recon] 模型加载失败:\n' + load_error, flush=True)


SESSION = None


def cut_subject(pil_img):
    """rembg 抠出主体。TripoSR 的官方 demo 都先做这一步。"""
    global SESSION
    try:
        from rembg import remove, new_session
        if SESSION is None:
            SESSION = new_session('u2net')
        return remove(pil_img, session=SESSION)
    except Exception as e:
        print('[recon] 抠图失败，改用原图:', e, flush=True)
        return pil_img


def prepare_image(pil_img, ratio=0.85):
    """照官方 resize_foreground：按 alpha 裁到主体、补成方形、主体占 ratio，再白底合成。"""
    img = pil_img.convert('RGBA')
    a = np.array(img)
    alpha = a[..., 3] > 8
    if alpha.any():
        ys, xs = np.where(alpha)
        fg = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    else:
        fg = a
    h, w = fg.shape[:2]
    side = max(h, w)
    sq = np.zeros((side, side, 4), dtype=np.uint8)
    oy, ox = (side - h) // 2, (side - w) // 2
    sq[oy:oy + h, ox:ox + w] = fg

    target = int(round(side / ratio))
    out = np.zeros((target, target, 4), dtype=np.uint8)
    o2 = (target - side) // 2
    out[o2:o2 + side, o2:o2 + side] = sq

    im = Image.fromarray(out)
    bg = Image.new('RGBA', im.size, (255, 255, 255, 255))
    bg.alpha_composite(im)
    return bg.convert('RGB').resize((512, 512), Image.LANCZOS)


def model_colors(m, vs, codes):
    with torch.no_grad():
        col = m.renderer.query_triplane(
            m.decoder, torch.tensor(vs, dtype=torch.float32), codes[0]
        )['color'].cpu().numpy()
    return np.clip(col, 0.0, 1.0).astype(np.float32)


def photo_colors(pil_img, vs, vn):
    """把照片按主体包围盒投到顶点上：正面取原色，背面压暗。"""
    img = pil_img.convert('RGB')
    W, H = img.size
    a = np.asarray(img, dtype=np.float32) / 255.0

    # 主体包围盒：跟四边背景色差得多的像素
    edge = np.concatenate([a[0, :], a[-1, :], a[:, 0], a[:, -1]])
    bg = np.median(edge, axis=0)
    d = np.linalg.norm(a - bg, axis=2)
    m = d > 0.13
    ys, xs = np.where(m)
    if len(xs) < 200:
        x0, y0, x1, y1 = 0, 0, W - 1, H - 1
    else:
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())
    if x1 - x0 < 4 or y1 - y0 < 4:
        x0, y0, x1, y1 = 0, 0, W - 1, H - 1

    lo, hi = vs.min(axis=0), vs.max(axis=0)
    spanx = max(float(hi[0] - lo[0]), 1e-6)
    spany = max(float(hi[1] - lo[1]), 1e-6)
    u = (vs[:, 0] - lo[0]) / spanx * (x1 - x0) + x0
    v = (1.0 - (vs[:, 1] - lo[1]) / spany) * (y1 - y0) + y0
    ui = np.clip(u.astype(np.int32), 0, W - 1)
    vi = np.clip(v.astype(np.int32), 0, H - 1)
    c = a[vi, ui].copy()

    # 背面（法线朝 -z）压暗，侧面稍暗，做出体积感
    nz = vn[:, 2]
    shade = np.ones(len(c), dtype=np.float32)
    shade[nz < -0.35] = 0.72
    shade[(nz >= -0.35) & (nz < 0.15)] = 0.86
    c *= shade[:, None]
    return np.clip(c, 0.0, 1.0).astype(np.float32)


def _patch_mc():
    import tsr.system as sysmod

    class SkMC:
        points_range = (0.0, 1.0)

        def __init__(self, resolution):
            self.resolution = resolution
            self._grid = None

        @property
        def grid_vertices(self):
            if self._grid is None:
                lin = torch.linspace(0, 1, self.resolution)
                x, y, z = torch.meshgrid(lin, lin, lin, indexing='ij')
                self._grid = torch.stack([x, y, z], -1).reshape(-1, 3)
            return self._grid

        def __call__(self, level):
            from skimage import measure
            vol = (-level).view(self.resolution, self.resolution, self.resolution)
            vol = vol.detach().cpu().numpy()
            verts, faces, _, _ = measure.marching_cubes(vol, 0.0)
            # skimage 的顶点序就是 (i,j,k) = (x,y,z)，不需要 torchmcubes 那个 [2,1,0] 置换
            verts = np.ascontiguousarray(verts) / (self.resolution - 1.0)
            faces = np.ascontiguousarray(faces[:, ::-1])
            return (torch.tensor(verts, dtype=torch.float32),
                    torch.tensor(faces, dtype=torch.long))

    sysmod.MarchingCubeHelper = SkMC


def reconstruct(pil_img):
    from skimage import measure
    import trimesh

    # 抠出主体：模型输入保持 RGBA（TripoSR 内部转 RGB，和官方 demo 一致），
    # 顶点上色用白底合成图，避免黑底渗进颜色。
    cut = cut_subject(pil_img)
    color_img = prepare_image(cut)

    R = RES
    with torch.no_grad():
        codes = model([color_img], device=DEVICE)

    # 走官方 extract_mesh（marching cubes 已换成 skimage，轴向照官方 helper）
    meshes = model.extract_mesh(codes, has_vertex_color=False, resolution=R, threshold=THRESHOLD)
    mesh = meshes[0]

    if len(mesh.faces) > TARGET_FACES:
        try:
            mesh = mesh.simplify_quadric_decimation(
                face_count=TARGET_FACES, aggression=None)
        except Exception as e:  # trimesh 版本差异时退回比例参数
            try:
                mesh = mesh.simplify_quadric_decimation(1.0 - TARGET_FACES / max(len(mesh.faces), 1))
            except Exception as e2:
                print('[recon] 简化跳过:', e2, flush=True)

    vs = np.asarray(mesh.vertices, dtype=np.float32)
    fs = np.asarray(mesh.faces, dtype=np.int64)

    # 平滑法线（先算，后面投影上色要用）
    vn = np.zeros_like(vs)
    tri = vs[fs]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for i in range(3):
        np.add.at(vn, fs[:, i], fn)
    nn = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = vn / np.maximum(nn, 1e-8)

    # 顶点色：优先用原照片投影（保证毛色像它），模型自己的颜色只作补位
    try:
        col = photo_colors(color_img, vs, vn)
    except Exception as e:
        print('[recon] 照片投影失败，改用模型颜色:', e, flush=True)
        col = model_colors(model, vs, codes)

    # 归一化：Y 向上、脚底在 0、高度 1.5、x/z 居中
    lo = vs.min(axis=0)
    hi = vs.max(axis=0)
    h = max(float(hi[1] - lo[1]), 1e-6)
    s = HEIGHT / h
    vs = (vs - np.array([(hi[0] + lo[0]) / 2, lo[1], (hi[2] + lo[2]) / 2], dtype=np.float32)) * s

    idx = fs.reshape(-1)
    pos = np.ascontiguousarray(vs[idx], dtype=np.float32)
    nor = np.ascontiguousarray(vn[idx], dtype=np.float32)
    cols = np.ascontiguousarray(col[idx], dtype=np.float32)

    return {
        'pos': base64.b64encode(pos.tobytes()).decode(),
        'nor': base64.b64encode(nor.tobytes()).decode(),
        'col': base64.b64encode(cols.tobytes()).decode(),
        'count': int(pos.shape[0]),
        'faces': int(fs.shape[0]),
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
            self._json(200, {'ok': True, 'ready': model is not None,
                             'error': (load_error.splitlines()[-1] if load_error else None),
                             'res': RES, 'device': DEVICE})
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
            self._json(503, {'ok': False, 'error': '模型还没加载好' if not load_error else '模型加载失败：' + load_error.splitlines()[-1]})
            return
        if not busy.acquire(blocking=False):
            self._json(429, {'ok': False, 'error': '正在重建上一张，稍等'})
            return
        try:
            img = Image.open(io.BytesIO(data)).convert('RGB')
            out = reconstruct(img)
            out['ok'] = True
            print('[recon] 完成 %d 顶点 / %d 面' % (out['count'], out['faces']), flush=True)
            self._json(200, out)
        except Exception:
            tb = traceback.format_exc()
            print('[recon] 失败:\n' + tb, flush=True)
            self._json(500, {'ok': False, 'error': tb.splitlines()[-1]})
        finally:
            busy.release()

    def log_message(self, fmt, *args):
        pass


def main():
    print('[recon] 端口 %d，分辨率 %d，目标面数 %d' % (PORT, RES, TARGET_FACES), flush=True)
    threading.Thread(target=load_model, daemon=True).start()
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    print('[recon] 服务已启动 http://127.0.0.1:%d' % PORT, flush=True)
    srv.serve_forever()


if __name__ == '__main__':
    main()
