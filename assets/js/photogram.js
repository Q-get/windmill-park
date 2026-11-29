/* =========================================================
   photogram.js — 单张照片抠图（真实照片宠物）
   外圈估背景 → 从边缘泛洪 → 取最大连通主体 → 柔化轮廓一圈
   输出带透明通道的画布，直接当 2.5D 照片宠物用。
   纯前端、纯 CPU，不依赖任何库。window.Photogram
   ========================================================= */
(function () {
  'use strict';

  function distRGB(a, b) {
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
  }
  function lum(c) { return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }

  function drawTo(img, size) {
    var cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    var iw = img.naturalWidth || img.width || 1;
    var ih = img.naturalHeight || img.height || 1;
    var s = Math.min(size / iw, size / ih);
    var dw = Math.max(1, Math.round(iw * s)), dh = Math.max(1, Math.round(ih * s));
    var dx = Math.round((size - dw) / 2), dy = Math.round((size - dh) / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, dx, dy, dw, dh);
    var data;
    try { data = ctx.getImageData(0, 0, size, size).data; } catch (e) { return null; }
    return { size: size, data: data, dx: dx, dy: dy, dw: dw, dh: dh };
  }

  /** 抠轮廓：外圈估背景 → 从边缘泛洪 → 剩下的就是主体 */
  function silhouette(img, size, tol) {
    var C = drawTo(img, size || 128);
    if (!C) return null;
    var N = C.size, data = C.data;
    tol = tol || 0.13;

    function px(x, y) {
      var i = (y * N + x) * 4;
      return [data[i], data[i + 1], data[i + 2]];
    }
    function inDraw(x, y) {
      return x >= C.dx && x < C.dx + C.dw && y >= C.dy && y < C.dy + C.dh;
    }

    var ring = [];
    for (var x = C.dx; x < C.dx + C.dw; x++) { ring.push(px(x, C.dy), px(x, C.dy + C.dh - 1)); }
    for (var y = C.dy; y < C.dy + C.dh; y++) { ring.push(px(C.dx, y), px(C.dx + C.dw - 1, y)); }
    ring.sort(function (a, b) { return lum(a) - lum(b); });
    var bg = ring[Math.floor(ring.length / 2)];

    var visited = new Uint8Array(N * N);
    var stack = [];
    for (var x2 = 0; x2 < N; x2++) {
      for (var y2 = 0; y2 < N; y2++) {
        if (!inDraw(x2, y2)) continue;
        var edge = (x2 <= C.dx + 1 || x2 >= C.dx + C.dw - 2 || y2 <= C.dy + 1 || y2 >= C.dy + C.dh - 2);
        if (!edge) continue;
        if (distRGB(px(x2, y2), bg) < tol) { visited[y2 * N + x2] = 1; stack.push(y2 * N + x2); }
      }
    }
    while (stack.length) {
      var id = stack.pop();
      var cx = id % N, cy = (id / N) | 0;
      var nb = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]];
      for (var n = 0; n < 4; n++) {
        var nx = nb[n][0], ny = nb[n][1];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        var nid = ny * N + nx;
        if (visited[nid] || !inDraw(nx, ny)) continue;
        if (distRGB(px(nx, ny), bg) < tol) { visited[nid] = 1; stack.push(nid); }
      }
    }

    var mask = new Uint8Array(N * N);
    var x0 = N, y0 = N, x1 = -1, y1 = -1, count = 0;
    for (var y3 = 0; y3 < N; y3++) {
      for (var x3 = 0; x3 < N; x3++) {
        if (!inDraw(x3, y3) || visited[y3 * N + x3]) continue;
        mask[y3 * N + x3] = 1; count++;
        if (x3 < x0) x0 = x3;
        if (x3 > x1) x1 = x3;
        if (y3 < y0) y0 = y3;
        if (y3 > y1) y1 = y3;
      }
    }
    if (count < N * N * 0.012 || x1 <= x0 || y1 <= y0) return null;
    return { mask: mask, size: N, data: data, x0: x0, y0: y0, x1: x1, y1: y1, count: count, bg: bg };
  }

  /** 单张照片抠图：保留真实像素，输出带透明通道的裁剪画布 */
  /** 裁掉四周大片均匀色块（手机截图的上下黑边、白边） */
  function trimBorders(img, tol) {
    tol = tol || 0.07;
    var W = img.naturalWidth || img.width || 1;
    var H = img.naturalHeight || img.height || 1;
    var pw = 160, ph = Math.max(1, Math.round(H / W * pw));
    var cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return img;
    ctx.drawImage(img, 0, 0, pw, ph);
    var d;
    try { d = ctx.getImageData(0, 0, pw, ph).data; } catch (e) { return img; }

    function px(x, y) { var i = (y * pw + x) * 4; return [d[i], d[i + 1], d[i + 2]]; }
    function d2(a, b) {
      var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
      return Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
    }
    var ref = px(1, 1);
    function lineUniform(y) {
      for (var x = 0; x < pw; x += 2) if (d2(px(x, y), ref) > tol) return false;
      return true;
    }
    function colUniform(x) {
      for (var y = 0; y < ph; y += 2) if (d2(px(x, y), ref) > tol) return false;
      return true;
    }

    var top = 0, bottom = ph - 1, left = 0, right = pw - 1;
    while (top < bottom && lineUniform(top)) top++;
    while (bottom > top && lineUniform(bottom)) bottom--;
    while (left < right && colUniform(left)) left++;
    while (right > left && colUniform(right)) right--;
    /* 裁得太多说明没有明显边框，保持原图 */
    if (top > ph * 0.42 || bottom < ph * 0.58) return img;
    if (left > pw * 0.42 || right < pw * 0.58) return img;
    if (top === 0 && bottom === ph - 1 && left === 0 && right === pw - 1) return img;

    var sx = left / pw, sy = top / ph, sw = (right - left + 1) / pw, sh = (bottom - top + 1) / ph;
    var out = document.createElement('canvas');
    var oW = Math.round(W * sw), oH = Math.round(H * sh);
    out.width = oW; out.height = oH;
    var octx = out.getContext('2d');
    if (!octx) return img;
    octx.drawImage(img, W * sx, H * sy, oW, oH, 0, 0, oW, oH);
    return out;
  }

  function cutout(img, size) {
    var sil = silhouette(trimBorders(img), size || 256, 0.15);
    if (!sil) return null;
    var N = sil.size;
    /* 去掉孤立噪点。面积与背景色差异一起参与评分，避免选中大片渐变背景。 */
    var labels = new Int32Array(N * N);
    var label = 0, bestLabel = 0, bestSize = 0, bestScore = 0;
    for (var start = 0; start < N * N; start++) {
      if (!sil.mask[start] || labels[start]) continue;
      label++;
      var stack = [start], sizeOfPart = 0, distSum = 0;
      labels[start] = label;
      while (stack.length) {
        var id = stack.pop(), cx = id % N, cy = (id / N) | 0;
        sizeOfPart++;
        var di2 = id * 4;
        distSum += distRGB([sil.data[di2], sil.data[di2 + 1], sil.data[di2 + 2]], sil.bg);
        var nb = [id - 1, id + 1, id - N, id + N];
        for (var ni = 0; ni < 4; ni++) {
          var next = nb[ni];
          if (next < 0 || next >= N * N) continue;
          if (ni === 0 && cx === 0 || ni === 1 && cx === N - 1) continue;
          if (sil.mask[next] && !labels[next]) { labels[next] = label; stack.push(next); }
        }
      }
      var avgDist = distSum / Math.max(1, sizeOfPart);
      var score = sizeOfPart * avgDist * avgDist;
      if (score > bestScore) { bestScore = score; bestSize = sizeOfPart; bestLabel = label; }
    }
    if (!bestLabel || bestSize < N * N * 0.008) return null;
    var clean = new Uint8Array(N * N);
    var x0 = N, y0 = N, x1 = -1, y1 = -1;
    for (var pi = 0; pi < N * N; pi++) {
      if (labels[pi] !== bestLabel) continue;
      clean[pi] = 1;
      var px = pi % N, py = (pi / N) | 0;
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
    sil.mask = clean; sil.x0 = x0; sil.y0 = y0; sil.x1 = x1; sil.y1 = y1; sil.count = bestSize;
    var full = document.createElement('canvas');
    full.width = N; full.height = N;
    var ctx = full.getContext('2d');
    var out = ctx.createImageData(N, N);
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var at = y * N + x, di = at * 4;
        var alpha = 0;
        /* 只柔化轮廓附近的一圈像素，主体内部保持清晰 */
        if (sil.mask[at]) {
          alpha = 255;
          var edge = false;
          for (var oy = -1; oy <= 1 && !edge; oy++) for (var ox = -1; ox <= 1; ox++) {
            var nx = x + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= N || ny >= N || !sil.mask[ny * N + nx]) { edge = true; break; }
          }
          if (edge) {
            var sum = 0, count = 0;
            for (var yy = -1; yy <= 1; yy++) for (var xx = -1; xx <= 1; xx++) {
              var sx = x + xx, sy = y + yy;
              if (sx < 0 || sy < 0 || sx >= N || sy >= N) continue;
              sum += sil.mask[sy * N + sx] ? 1 : 0; count++;
            }
            alpha = Math.round(255 * sum / Math.max(1, count));
          }
        }
        out.data[di] = sil.data[di]; out.data[di + 1] = sil.data[di + 1]; out.data[di + 2] = sil.data[di + 2]; out.data[di + 3] = alpha;
      }
    }
    ctx.putImageData(out, 0, 0);
    var pad = 5;
    var x0 = Math.max(0, sil.x0 - pad), y0 = Math.max(0, sil.y0 - pad);
    var x1 = Math.min(N - 1, sil.x1 + pad), y1 = Math.min(N - 1, sil.y1 + pad);
    var cropped = document.createElement('canvas');
    cropped.width = x1 - x0 + 1; cropped.height = y1 - y0 + 1;
    cropped.getContext('2d').drawImage(full, x0, y0, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
    return cropped;
  }

  window.Photogram = {
    cutout: cutout
  };
})();
