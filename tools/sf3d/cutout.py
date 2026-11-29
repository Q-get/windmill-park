"""简单的本地抠图：边框估色 → 泛洪 → 取最大连通主体。SF3D 需要 RGBA 输入。"""
from collections import deque

import numpy as np
from PIL import Image


def _flood_bg(mask_bg, h, w):
    seen = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if mask_bg[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if mask_bg[y, x] and not seen[y, x]:
                seen[y, x] = True
                q.append((x, y))
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and mask_bg[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                q.append((nx, ny))
    return seen


def _largest_component(mask):
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    best_label, best_size = 0, 0
    label = 0
    for sy in range(h):
        for sx in range(w):
            if not mask[sy, sx] or labels[sy, sx]:
                continue
            label += 1
            q = deque([(sx, sy)])
            labels[sy, sx] = label
            size = 0
            while q:
                x, y = q.popleft()
                size += 1
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not labels[ny, nx]:
                        labels[ny, nx] = label
                        q.append((nx, ny))
            if size > best_size:
                best_size, best_label = size, label
    return labels == best_label if best_label else mask


def cutout(img, work=256, tol=0.15):
    """返回 RGBA Image，alpha 为主体掩膜。"""
    rgba = img.convert('RGB')
    small = rgba.resize((work, work), Image.LANCZOS)
    a = np.asarray(small, dtype=np.float32) / 255.0
    h = w = work

    ring = np.concatenate([a[0, :], a[-1, :], a[:, 0], a[:, -1]])
    bg = np.median(ring, axis=0)
    dist = np.linalg.norm(a - bg, axis=2)
    bg_like = dist < tol
    is_bg = _flood_bg(bg_like, h, w)
    subj = ~is_bg
    subj = _largest_component(subj)

    ys, xs = np.where(subj)
    if len(xs) < work * work * 0.01:
        subj = np.ones((h, w), dtype=bool)

    alpha = Image.fromarray((subj * 255).astype(np.uint8), mode='L')
    alpha = alpha.resize(rgba.size, Image.LANCZOS)

    out = rgba.convert('RGBA')
    out.putalpha(alpha)
    return out


def resize_foreground(img, ratio=0.85):
    """裁到主体、补成方形、主体占 ratio（照官方实现）。"""
    a = np.asarray(img)
    alpha = a[..., 3] > 8
    if not alpha.any():
        return img
    ys, xs = np.where(alpha)
    fg = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = fg.shape[:2]
    side = max(h, w)
    sq = np.zeros((side, side, 4), dtype=np.uint8)
    oy, ox = (side - h) // 2, (side - w) // 2
    sq[oy:oy + h, ox:ox + w] = fg
    target = int(round(side / ratio))
    out = np.zeros((target, target, 4), dtype=np.uint8)
    o2 = (target - side) // 2
    out[o2:o2 + side, o2:o2 + side] = sq
    return Image.fromarray(out)
