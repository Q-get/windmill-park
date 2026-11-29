/* =========================================================
   photogram.js — 多视图视觉外壳重建（Visual Hull）
   环绕照片（正面 / 右侧 / 背面 / 左侧）→ 体素求交 →
   Surface Nets 网格 → 用照片采样顶点色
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

  /** 把一组 {img, yaw} 变成可求交的视图 */
  function buildViews(list) {
    var views = [];
    list.forEach(function (v) {
      var sil = silhouette(v.img, 128);
      if (!sil) return;
      var yaw = v.yaw || 0;
      var hw = ((sil.x1 - sil.x0) / (sil.y1 - sil.y0)) * 0.5;
      views.push({
        sil: sil,
        yaw: yaw,
        halfW: hw * 1.02,
        hx: Math.cos(yaw), hz: -Math.sin(yaw),
        dx: Math.sin(yaw), dz: Math.cos(yaw)
      });
    });
    return views;
  }

  /** 多视图求交：每个视图把自己的轮廓柱体投到体素场上 */
  function hull(views, N) {
    var maxHalf = 0;
    views.forEach(function (v) { if (v.halfW > maxHalf) maxHalf = v.halfW; });
    var half = maxHalf;
    var occ = new Uint8Array(N * N * N);

    for (var k = 0; k < N; k++) {
      var z = -half + ((k + 0.5) / N) * 2 * half;
      for (var j = 0; j < N; j++) {
        var y = 1 - ((j + 0.5) / N);
        for (var i = 0; i < N; i++) {
          var x = -half + ((i + 0.5) / N) * 2 * half;
          var ok = true;
          for (var vi = 0; vi < views.length && ok; vi++) {
            var v = views[vi];
            var u = x * v.hx + z * v.hz;
            if (Math.abs(u) > v.halfW) { ok = false; break; }
            var s = v.sil;
            var col = ((u / v.halfW) * 0.5 + 0.5) * (s.x1 - s.x0) + s.x0;
            var row = (1 - y) * (s.y1 - s.y0) + s.y0;
            var cx2 = Math.round(col), cy2 = Math.round(row);
            if (cx2 < 0 || cy2 < 0 || cx2 >= s.size || cy2 >= s.size || !s.mask[cy2 * s.size + cx2]) ok = false;
          }
          if (ok) occ[i + j * N + k * N * N] = 1;
        }
      }
    }

    /* 闭运算：补掉细连接处的断点 */
    function morph(src, dilate) {
      var out = new Uint8Array(N * N * N);
      for (var kk = 0; kk < N; kk++) {
        for (var jj = 0; jj < N; jj++) {
          for (var ii = 0; ii < N; ii++) {
            var any = 0, all = 1;
            for (var dk = -1; dk <= 1; dk++) {
              for (var dj = -1; dj <= 1; dj++) {
                for (var di = -1; di <= 1; di++) {
                  var a = ii + di, b = jj + dj, c = kk + dk;
                  var sv = 0;
                  if (a >= 0 && b >= 0 && c >= 0 && a < N && b < N && c < N) sv = src[a + b * N + c * N * N];
                  if (sv) any = 1; else all = 0;
                }
              }
            }
            out[ii + jj * N + kk * N * N] = dilate ? any : all;
          }
        }
      }
      return out;
    }
    occ = morph(morph(occ, true), false);

    return { occ: occ, N: N, half: half };
  }

  /** Surface Nets：每个跨界体素放一个顶点，跨边连四边形 */
  function surface(H, scaleY) {
    var N = H.N, occ = H.occ;
    var half = H.half;
    var sx = half * 2, sz = half * 2, sy = scaleY || 1.5;

    function O(i, j, k) {
      if (i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= N) return 0;
      return occ[i + j * N + k * N * N];
    }

    var cellV = new Int32Array(N * N * N).fill(-1);
    var pos = [];
    var CORN = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    var EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

    for (var k = 0; k < N; k++) {
      for (var j = 0; j < N; j++) {
        for (var i = 0; i < N; i++) {
          var cs = [
            O(i, j, k), O(i + 1, j, k), O(i, j + 1, k), O(i + 1, j + 1, k),
            O(i, j, k + 1), O(i + 1, j, k + 1), O(i, j + 1, k + 1), O(i + 1, j + 1, k + 1)
          ];
          var s = 0;
          for (var q = 0; q < 8; q++) s += cs[q];
          if (s === 0 || s === 8) continue;
          var ax = 0, ay = 0, az = 0, cnt = 0;
          for (var e = 0; e < EDGE.length; e++) {
            var a = EDGE[e][0], b = EDGE[e][1];
            if ((cs[a] > 0) === (cs[b] > 0)) continue;
            var A = CORN[a], B = CORN[b];
            ax += (A[0] + B[0]) / 2; ay += (A[1] + B[1]) / 2; az += (A[2] + B[2]) / 2; cnt++;
          }
          if (!cnt) continue;
          cellV[i + j * N + k * N * N] = pos.length;
          pos.push([i + ax / cnt, j + ay / cnt, k + az / cnt]);
        }
      }
    }

    function V(i, j, k) {
      if (i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= N) return -1;
      return cellV[i + j * N + k * N * N];
    }

    var tris = [];
    function quad(a, b, c, d, solidDir) {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      var A = pos[a], B = pos[b], C = pos[c];
      var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      var vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      var dot = nx * solidDir[0] + ny * solidDir[1] + nz * solidDir[2];
      if (dot >= 0) tris.push(a, b, c, a, c, d);
      else tris.push(a, c, b, a, d, c);
    }

    for (var k2 = 0; k2 < N; k2++) {
      for (var j2 = 0; j2 < N; j2++) {
        for (var i2 = 0; i2 < N; i2++) {
          var v0 = O(i2, j2, k2);
          if (i2 + 1 < N && (v0 > 0) !== (O(i2 + 1, j2, k2) > 0)) {
            quad(V(i2, j2 - 1, k2 - 1), V(i2, j2, k2 - 1), V(i2, j2, k2), V(i2, j2 - 1, k2), [v0 > 0 ? -1 : 1, 0, 0]);
          }
          if (j2 + 1 < N && (v0 > 0) !== (O(i2, j2 + 1, k2) > 0)) {
            quad(V(i2 - 1, j2, k2 - 1), V(i2, j2, k2 - 1), V(i2, j2, k2), V(i2 - 1, j2, k2), [0, v0 > 0 ? -1 : 1, 0]);
          }
          if (k2 + 1 < N && (v0 > 0) !== (O(i2, j2, k2 + 1) > 0)) {
            quad(V(i2 - 1, j2 - 1, k2), V(i2, j2 - 1, k2), V(i2, j2, k2), V(i2 - 1, j2, k2), [0, 0, v0 > 0 ? -1 : 1]);
          }
        }
      }
    }

    /* 世界坐标 */
    var vp = new Float32Array(pos.length * 3);
    for (var p = 0; p < pos.length; p++) {
      vp[p * 3] = (pos[p][0] / N - 0.5) * sx;
      vp[p * 3 + 1] = (1 - pos[p][1] / N) * sy;
      vp[p * 3 + 2] = (pos[p][2] / N - 0.5) * sz;
    }

    /* 拉普拉斯平滑：磨掉体素台阶 */
    for (var it = 0; it < 2; it++) {
      var sum = new Float32Array(vp.length);
      var cnt2 = new Float32Array(pos.length);
      for (var t3 = 0; t3 < tris.length; t3 += 3) {
        for (var e3 = 0; e3 < 3; e3++) {
          var a4 = tris[t3 + e3], b4 = tris[t3 + (e3 + 1) % 3];
          sum[a4 * 3] += vp[b4 * 3]; sum[a4 * 3 + 1] += vp[b4 * 3 + 1]; sum[a4 * 3 + 2] += vp[b4 * 3 + 2]; cnt2[a4]++;
          sum[b4 * 3] += vp[a4 * 3]; sum[b4 * 3 + 1] += vp[a4 * 3 + 1]; sum[b4 * 3 + 2] += vp[a4 * 3 + 2]; cnt2[b4]++;
        }
      }
      var snap = new Float32Array(vp);
      for (var v2 = 0; v2 < pos.length; v2++) {
        if (!cnt2[v2]) continue;
        for (var d2 = 0; d2 < 3; d2++) {
          vp[v2 * 3 + d2] = snap[v2 * 3 + d2] * 0.5 + (sum[v2 * 3 + d2] / cnt2[v2]) * 0.5;
        }
      }
    }

    /* 平滑法线 */
    var vn = new Float32Array(pos.length * 3);
    for (var t = 0; t < tris.length; t += 3) {
      var a3 = tris[t] * 3, b3 = tris[t + 1] * 3, c3 = tris[t + 2] * 3;
      var ux2 = vp[b3] - vp[a3], uy2 = vp[b3 + 1] - vp[a3 + 1], uz2 = vp[b3 + 2] - vp[a3 + 2];
      var vx2 = vp[c3] - vp[a3], vy2 = vp[c3 + 1] - vp[a3 + 1], vz2 = vp[c3 + 2] - vp[a3 + 2];
      var nx2 = uy2 * vz2 - uz2 * vy2, ny2 = uz2 * vx2 - ux2 * vz2, nz2 = ux2 * vy2 - uy2 * vx2;
      vn[a3] += nx2; vn[a3 + 1] += ny2; vn[a3 + 2] += nz2;
      vn[b3] += nx2; vn[b3 + 1] += ny2; vn[b3 + 2] += nz2;
      vn[c3] += nx2; vn[c3 + 1] += ny2; vn[c3 + 2] += nz2;
    }
    for (var v3 = 0; v3 < vn.length; v3 += 3) {
      var l = Math.hypot(vn[v3], vn[v3 + 1], vn[v3 + 2]) || 1;
      vn[v3] /= l; vn[v3 + 1] /= l; vn[v3 + 2] /= l;
    }
    return { pos: vp, nor: vn, idx: tris, vcount: pos.length, triCount: tris.length / 3 };
  }

  /** 顶点色：挑正对的那个视图，把照片像素采下来 */
  function paint(mesh, views, H) {
    var N = H.N;
    var cols = new Float32Array(mesh.vcount * 3);
    for (var v = 0; v < mesh.vcount; v++) {
      var x = mesh.pos[v * 3], y = mesh.pos[v * 3 + 1], z = mesh.pos[v * 3 + 2];
      var nx = mesh.nor[v * 3], ny = mesh.nor[v * 3 + 1], nz = mesh.nor[v * 3 + 2];
      var best = null, bestDot = -2;
      for (var i = 0; i < views.length; i++) {
        var vw = views[i];
        var d = nx * vw.dx + nz * vw.dz;
        if (d > bestDot) { bestDot = d; best = vw; }
      }
      if (!best) continue;
      var u = x * best.hx + z * best.hz;
      var s = best.sil;
      var col = ((u / best.halfW) * 0.5 + 0.5) * (s.x1 - s.x0) + s.x0;
      var row = (1 - y / 1.5) * (s.y1 - s.y0) + s.y0;
      var cx = Math.max(s.x0, Math.min(s.x1, Math.round(col)));
      var cy = Math.max(s.y0, Math.min(s.y1, Math.round(row)));
      var idx = (cy * s.size + cx) * 4;
      var rr = s.data[idx] / 255, gg = s.data[idx + 1] / 255, bb = s.data[idx + 2] / 255;
      /* 背光面压暗一点，立体感更强 */
      var shade = bestDot < 0.15 ? 0.72 : bestDot < 0.5 ? 0.88 : 1;
      cols[v * 3] = rr * shade;
      cols[v * 3 + 1] = gg * shade;
      cols[v * 3 + 2] = bb * shade;
    }
    return cols;
  }

  function flatten(mesh, cols) {
    var n = mesh.idx.length;
    var pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (var t = 0; t < n; t++) {
      var v = mesh.idx[t];
      pos[t * 3] = mesh.pos[v * 3]; pos[t * 3 + 1] = mesh.pos[v * 3 + 1]; pos[t * 3 + 2] = mesh.pos[v * 3 + 2];
      nor[t * 3] = mesh.nor[v * 3]; nor[t * 3 + 1] = mesh.nor[v * 3 + 1]; nor[t * 3 + 2] = mesh.nor[v * 3 + 2];
      col[t * 3] = cols[v * 3]; col[t * 3 + 1] = cols[v * 3 + 1]; col[t * 3 + 2] = cols[v * 3 + 2];
    }
    return { pos: pos, nor: nor, col: col, count: n };
  }

  /**
   * 主入口
   * views: [{ img, yaw }]，yaw=0 是正面，Math.PI/2 是右侧，Math.PI 是背面
   */
  function reconstruct(views, opts) {
    opts = opts || {};
    var N = opts.resolution || 56;
    var vs = buildViews(views || []);
    if (vs.length < 2) {
      return { error: '至少要两张能抠出主体的照片（正面 + 一个侧面）。' };
    }
    var H = hull(vs, N);
    var mesh = surface(H, 1.5);
    if (!mesh.triCount) return { error: '这些照片对不上，重建出来是空的。' };
    var cols = paint(mesh, vs, H);
    return {
      geo: flatten(mesh, cols),
      info: {
        tris: mesh.triCount,
        verts: mesh.vcount,
        views: vs.length,
        width: +(H.half * 2).toFixed(2),
        resolution: N
      }
    };
  }

  /** 单张照片抠图：保留真实像素，输出带透明通道的裁剪画布 */
  function cutout(img, size) {
    var sil = silhouette(img, size || 256, 0.15);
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
    reconstruct: reconstruct,
    silhouette: silhouette,
    cutout: cutout,
    _surface: surface,
    _hull: hull
  };
})();
