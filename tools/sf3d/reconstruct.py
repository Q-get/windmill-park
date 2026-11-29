"""Stable Fast 3D 单图重建（跳过贴图烘焙，用照片给顶点上色）。

    python tools/sf3d/reconstruct.py 照片.png 输出.npz

输出 npz：pos / nor / col（三角形汤），坐标系和站点一致：Y 向上、脚底在 0、高 1.5。
"""
import os
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE, 'lib'))
sys.path.insert(0, os.path.join(BASE, 'stable-fast-3d-main'))

import numpy as np
import torch
from PIL import Image

WEIGHTS = os.path.join(BASE, 'weights')
HEIGHT = 1.5


def load_model(device='cuda'):
    from omegaconf import OmegaConf
    from safetensors.torch import load_model as load_safetensors
    from sf3d.system import SF3D

    cfg = OmegaConf.load(os.path.join(WEIGHTS, 'config.yaml'))
    OmegaConf.resolve(cfg)
    m = SF3D(cfg)
    # 材质估计器的权重我们不加载（config 里已置空），所以 strict=False
    load_safetensors(m, os.path.join(WEIGHTS, 'model.safetensors'), strict=False)
    m.to(device)
    m.eval()
    return m


def prepare_rgba(img):
    """用 rembg 抠出主体；rembg 不可用时退回本地简单抠图。"""
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    try:
        from rembg import remove, new_session
        global _REMBG
        try:
            _REMBG
        except NameError:
            _REMBG = new_session('u2net')
        out = remove(img, session=_REMBG)
        if out.mode != 'RGBA':
            out = out.convert('RGBA')
        return out
    except Exception as e:
        print('rembg 不可用（%s），退回本地抠图' % e, flush=True)
        from cutout import cutout
        return cutout(img)


def reconstruct(model, img, device='cuda'):
    img = prepare_rgba(img)
    mask_cond, rgb_cond = model.prepare_image(img)

    c2w = model.cfg.default_distance
    from sf3d.utils import create_intrinsic_from_fov_deg, default_cond_c2w
    c2w_cond = default_cond_c2w(c2w).to(device)
    intrinsic, intrinsic_normed = create_intrinsic_from_fov_deg(
        model.cfg.default_fovy_deg, model.cfg.cond_image_size, model.cfg.cond_image_size)

    batch = {
        'rgb_cond': rgb_cond[None],
        'mask_cond': mask_cond[None],
        'c2w_cond': c2w_cond.view(1, 1, 4, 4),
        'intrinsic_cond': intrinsic.to(device).view(1, 1, 3, 3),
        'intrinsic_normed_cond': intrinsic_normed.to(device).view(1, 1, 3, 3),
    }
    batch['rgb_cond'] = model.image_processor(batch['rgb_cond'], model.cfg.cond_image_size)
    batch['mask_cond'] = model.image_processor(batch['mask_cond'], model.cfg.cond_image_size)

    with torch.no_grad():
        scene_codes, _ = model.get_scene_codes(batch)
        mesh = model.triplane_to_meshes(scene_codes)[0]

    v = mesh.v_pos.detach().cpu().numpy().astype(np.float32)
    f = mesh.t_pos_idx.detach().cpu().numpy().astype(np.int64)

    # 模型自己的颜色（albedo 头是 sigmoid 输出，比投影照片好看得多）
    albedo = None
    try:
        with torch.no_grad():
            pts = torch.tensor(v, device=scene_codes.device)
            vals = model.query_triplane(pts, scene_codes[0])
            dec = model.decoder(vals, exclude=['density', 'vertex_offset'])
        albedo = dec['features'].detach().cpu().numpy().reshape(-1, 3).astype(np.float32)
    except Exception as e:
        print('取模型颜色失败，退回照片投影:', e, flush=True)

    # SF3D 内部是 Z-up，官方导出前做了这两步旋转；我们跳过导出，得自己补
    import trimesh
    v = trimesh.transform_points(v, trimesh.transformations.rotation_matrix(np.radians(-90), [1, 0, 0]))
    v = trimesh.transform_points(v, trimesh.transformations.rotation_matrix(np.radians(90), [0, 1, 0]))
    return v, f, albedo


def photo_colors(img, vs, vn):
    """把照片按主体包围盒投到顶点上：正面取原色，背面压暗。

    img 最好是抠好的 RGBA —— 透明区域的像素不参与取色，避免把背景颜色贴到模型上。
    """
    rgba = img.convert('RGBA')
    W, H = rgba.size
    arr = np.asarray(rgba, dtype=np.float32) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3] > 0.5

    if alpha.any():
        ys, xs = np.where(alpha)
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())
        opaque_mean = rgb[alpha].mean(axis=0)
    else:
        x0, y0, x1, y1 = 0, 0, W - 1, H - 1
        opaque_mean = np.array([0.6, 0.55, 0.5], dtype=np.float32)
    if x1 - x0 < 4 or y1 - y0 < 4:
        x0, y0, x1, y1 = 0, 0, W - 1, H - 1

    lo, hi = vs.min(axis=0), vs.max(axis=0)
    spanx = max(float(hi[0] - lo[0]), 1e-6)
    spany = max(float(hi[1] - lo[1]), 1e-6)
    u = (vs[:, 0] - lo[0]) / spanx * (x1 - x0) + x0
    v = (1.0 - (vs[:, 1] - lo[1]) / spany) * (y1 - y0) + y0
    ui = np.clip(u.astype(np.int32), 0, W - 1)
    vi = np.clip(v.astype(np.int32), 0, H - 1)
    c = rgb[vi, ui].copy()
    # 投到透明区域就用主体平均色兜底
    hit = alpha[vi, ui]
    c[~hit] = opaque_mean

    nz = vn[:, 2]
    shade = np.ones(len(c), dtype=np.float32)
    shade[nz < -0.35] = 0.72
    shade[(nz >= -0.35) & (nz < 0.15)] = 0.86
    c *= shade[:, None]
    return np.clip(c, 0, 1).astype(np.float32)


def normalize_and_flatten(v, f, img, albedo=None):
    # 拉普拉斯平滑：marching tetrahedra 出来的面很块状，磨两遍圆润很多
    try:
        import trimesh
        tm = trimesh.Trimesh(vertices=v, faces=f, process=False)
        trimesh.smoothing.filter_laplacian(tm, lamb=0.45, iterations=3)
        v = np.asarray(tm.vertices, dtype=np.float32)
    except Exception as e:
        print('平滑跳过:', e, flush=True)

    # 平滑法线
    vn = np.zeros_like(v)
    tri = v[f]
    fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    for i in range(3):
        np.add.at(vn, f[:, i], fn)
    nn = np.linalg.norm(vn, axis=1, keepdims=True)
    vn = vn / np.maximum(nn, 1e-8)

    if albedo is not None and len(albedo) == len(v):
        # 模型 albedo 偏灰白，照片投影有真实毛色和五官细节 —— 各取一半
        a = np.clip(np.power(np.clip(albedo, 0, 1), 1.0 / 1.45), 0, 1).astype(np.float32)
        p = photo_colors(img, v, vn)
        col = np.clip(0.45 * a + 0.55 * p, 0, 1).astype(np.float32)
    else:
        col = photo_colors(img, v, vn)

    # Y 向上、脚底 0、高度 1.5、x/z 居中
    lo, hi = v.min(axis=0), v.max(axis=0)
    span_y = max(float(hi[1] - lo[1]), 1e-6)
    s = HEIGHT / span_y
    v = (v - np.array([(hi[0] + lo[0]) / 2, lo[1], (hi[2] + lo[2]) / 2], dtype=np.float32)) * s

    idx = f.reshape(-1)
    return (np.ascontiguousarray(v[idx], dtype=np.float32),
            np.ascontiguousarray(vn[idx], dtype=np.float32),
            np.ascontiguousarray(col[idx], dtype=np.float32))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else os.path.join(BASE, 'scan.npz')
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'

    print('加载模型…', flush=True)
    model = load_model(dev)
    raw = Image.open(src)
    print('抠图中…', flush=True)
    img = prepare_rgba(raw)
    from cutout import resize_foreground
    img = resize_foreground(img, 0.85)
    img.save(os.path.join(BASE, 'last-cut.png'))
    print('重建中（%s）…' % dev, flush=True)
    v, f, albedo = reconstruct(model, img, dev)
    print('网格: %d 顶点 / %d 面' % (len(v), len(f)), flush=True)
    pos, nor, col = normalize_and_flatten(v, f, img, albedo)
    np.savez_compressed(dst, pos=pos, nor=nor, col=col)
    print('保存', dst, pos.shape, flush=True)


if __name__ == '__main__':
    main()
