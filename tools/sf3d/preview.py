"""把 scan.npz 渲染成四视图 PNG，肉眼检查形体。"""
import os
import sys

import numpy as np
from PIL import Image

BASE = os.path.dirname(os.path.abspath(__file__))


def render(npz, out, size=(380, 380), yaws=(0.0, 1.5708, 3.1416, 4.7124), pitch=0.12):
    d = np.load(npz)
    pos = d['pos'].reshape(-1, 3, 3)
    nor = d['nor'].reshape(-1, 3, 3)
    col = d['col'].reshape(-1, 3, 3)

    W, H = size
    light = np.array([0.4, 0.85, 0.35])
    light /= np.linalg.norm(light)
    views = []
    for yaw in yaws:
        cy, sy = np.cos(yaw), np.sin(yaw)
        cp, sp = np.cos(pitch), np.sin(pitch)
        ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
        rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
        R = rx @ ry

        v = (pos.reshape(-1, 3) - np.array([0, 0.75, 0])) @ R.T
        v = v.reshape(-1, 3, 3)
        n = (nor.reshape(-1, 3) @ R.T).reshape(-1, 3, 3)
        c = col

        scale = H / 1.9
        xy = v[:, :, :2] * scale
        xy[:, :, 0] += W / 2
        xy[:, :, 1] = H / 2 - xy[:, :, 1]
        z = v[:, :, 2]

        img = np.ones((H, W, 3), dtype=np.float32)
        zbuf = np.full((H, W), 1e9, dtype=np.float32)
        for f in range(len(xy)):
            x0, x1, x2 = xy[f]
            z0, z1, z2 = z[f]
            sh = 0.35 + 0.65 * max(0.0, float(np.mean(n[f] @ light)))
            cc = np.clip(c[f].mean(axis=0), 0, 1) * sh
            minx = max(int(np.floor(min(x0[0], x1[0], x2[0]))), 0)
            maxx = min(int(np.ceil(max(x0[0], x1[0], x2[0]))), W - 1)
            miny = max(int(np.floor(min(x0[1], x1[1], x2[1]))), 0)
            maxy = min(int(np.ceil(max(x0[1], x1[1], x2[1]))), H - 1)
            if maxx < minx or maxy < miny:
                continue
            det = (x1[1] - x2[1]) * (x0[0] - x2[0]) + (x2[0] - x1[0]) * (x0[1] - x2[1])
            if abs(det) < 1e-9:
                continue
            for py in range(miny, maxy + 1):
                for px in range(minx, maxx + 1):
                    a = ((x1[1] - x2[1]) * (px - x2[0]) + (x2[0] - x1[0]) * (py - x2[1])) / det
                    b = ((x2[1] - x0[1]) * (px - x2[0]) + (x0[0] - x2[0]) * (py - x2[1])) / det
                    g = 1 - a - b
                    if a < 0 or b < 0 or g < 0:
                        continue
                    zz = a * z0 + b * z1 + g * z2
                    if zz < zbuf[py, px]:
                        zbuf[py, px] = zz
                        img[py, px] = cc
        views.append(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)))

    sheet = Image.new('RGB', (W * 2, H * 2), 'white')
    for i, im in enumerate(views):
        sheet.paste(im, ((i % 2) * W, (i // 2) * H))
    sheet.save(out)
    print('saved', out)


if __name__ == '__main__':
    npz = sys.argv[1] if len(sys.argv) > 1 else os.path.join(BASE, 'scan.npz')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(BASE, 'preview.png')
    render(npz, out)
