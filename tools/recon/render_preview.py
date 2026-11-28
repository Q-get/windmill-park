"""把重建结果（scan.npz）用软件光栅化成 PNG，方便不看浏览器也能检查形状。"""
import os
import sys

import numpy as np
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))


def render(npz_path, png_path, size=(640, 480), yaw=0.6, pitch=0.28):
    d = np.load(npz_path)
    pos = d['pos'].reshape(-1, 3, 3)  # 三角形汤 -> (F,3,3)
    nor = d['nor'].reshape(-1, 3, 3)
    col = d['col'].reshape(-1, 3, 3)

    cy, sy = np.cos(yaw), np.sin(yaw)
    cp, sp = np.cos(pitch), np.sin(pitch)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    R = rx @ ry

    v = pos.reshape(-1, 3)
    c = np.array([0, 0.75, 0])
    v = (v - c) @ R.T
    v = v.reshape(-1, 3, 3)
    n = (nor.reshape(-1, 3) @ R.T).reshape(-1, 3, 3)

    W, H = size
    scale = H / 1.9
    xy = v[:, :, :2] * scale
    xy[:, :, 0] += W / 2
    xy[:, :, 1] = H / 2 - xy[:, :, 1] * 1.0
    z = v[:, :, 2]

    img = np.ones((H, W, 3), dtype=np.float32) * 0.93
    zbuf = np.full((H, W), 1e9, dtype=np.float32)

    light = np.array([0.4, 0.8, 0.45])
    light /= np.linalg.norm(light)

    for f in range(len(xy)):
        x0, x1, x2 = xy[f]
        z0, z1, z2 = z[f]
        sh = 0.35 + 0.65 * max(0.0, float(np.mean(n[f] @ light)))
        cc = col[f].mean(axis=0) * sh
        minx = max(int(np.floor(min(x0[0], x1[0], x2[0]))), 0)
        maxx = min(int(np.ceil(max(x0[0], x1[0], x2[0]))), W - 1)
        miny = max(int(np.floor(min(x0[1], x1[1], x2[1]))), 0)
        maxy = min(int(np.ceil(max(x0[1], x1[1], x2[1]))), H - 1)
        if maxx < minx or maxy < miny:
            continue
        d00 = (x1[1] - x2[1]) * (x0[0] - x2[0]) + (x2[0] - x1[0]) * (x0[1] - x2[1])
        if abs(d00) < 1e-9:
            continue
        for py in range(miny, maxy + 1):
            for px in range(minx, maxx + 1):
                a = ((x1[1] - x2[1]) * (px - x2[0]) + (x2[0] - x1[0]) * (py - x2[1])) / d00
                b = ((x2[1] - x0[1]) * (px - x2[0]) + (x0[0] - x2[0]) * (py - x2[1])) / d00
                g = 1 - a - b
                if a < 0 or b < 0 or g < 0:
                    continue
                zz = a * z0 + b * z1 + g * z2
                if zz < zbuf[py, px]:
                    zbuf[py, px] = zz
                    img[py, px] = cc

    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(png_path)
    print('saved', png_path)


if __name__ == '__main__':
    npz = sys.argv[1] if len(sys.argv) > 1 else os.path.join(BASE, 'scan.npz')
    png = sys.argv[2] if len(sys.argv) > 2 else os.path.join(BASE, 'scan_preview.png')
    render(npz, png)
