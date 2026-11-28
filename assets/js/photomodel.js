/* =========================================================
   photomodel.js — 从照片里读毛色 / 花纹，拟合参数化模型
   · 纯前端：canvas 取像素 → 背景估计 → 掩膜 → 主色 + 花纹判定
   · 这不是三维重建（那需要多角度照片 + 服务端算法），
     它是"以照片为参考把模型调到像它"。
   window.PhotoModel
   ========================================================= */
(function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex2(r, g, b) {
    var f = function (x) { return clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'); };
    return '#' + f(r) + f(g) + f(b);
  }
  function dist(a, b) {
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
  }
  function lum(c) { return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }
  function median(list) {
    if (!list.length) return [180, 180, 180];
    var s = list.slice().sort(function (a, b) { return lum(a) - lum(b); });
    return s[Math.floor(s.length / 2)];
  }

  function analyzeSource(img, opts) {
    opts = opts || {};
    var N = 160;
    var cv = document.createElement('canvas');
    cv.width = N; cv.height = N;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    var iw = img.naturalWidth || img.width || 1;
    var ih = img.naturalHeight || img.height || 1;
    var sc = Math.min(N / iw, N / ih);
    var dw = Math.max(1, Math.round(iw * sc)), dh = Math.max(1, Math.round(ih * sc));
    var dx = Math.round((N - dw) / 2), dy = Math.round((N - dh) / 2);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, N, N);
    ctx.drawImage(img, dx, dy, dw, dh);
    var data;
    try { data = ctx.getImageData(0, 0, N, N).data; } catch (e) { return null; }

    function px(x, y) {
      var i = (y * N + x) * 4;
      return [data[i], data[i + 1], data[i + 2]];
    }

    /* 1. 背景色：取画面外圈 */
    var border = [];
    for (var x = dx; x < dx + dw; x += 2) {
      border.push(px(x, dy), px(x, dy + dh - 1));
    }
    for (var y = dy; y < dy + dh; y += 2) {
      border.push(px(dx, y), px(dx + dw - 1, y));
    }
    var bg = median(border);

    /* 2. 掩膜：中央椭圆内、且与背景差异够大的像素 */
    var cx = N / 2, cy = N * 0.52, rx = N * 0.44, ry = N * 0.46;
    var mask = new Uint8Array(N * N);
    var masked = [];
    for (var y2 = 0; y2 < N; y2++) {
      for (var x2 = 0; x2 < N; x2++) {
        if (x2 < dx || x2 >= dx + dw || y2 < dy || y2 >= dy + dh) continue;
        var ex = (x2 - cx) / rx, ey = (y2 - cy) / ry;
        if (ex * ex + ey * ey > 1) continue;
        var c = px(x2, y2);
        if (dist(c, bg) < 0.1) continue;
        mask[y2 * N + x2] = 1;
        masked.push(c);
      }
    }
    /* 掩膜太小 → 退回中央椭圆 */
    if (masked.length < N * N * 0.05) {
      masked = [];
      for (var y3 = 0; y3 < N; y3++) {
        for (var x3 = 0; x3 < N; x3++) {
          var ex2 = (x3 - cx) / rx, ey2 = (y3 - cy) / ry;
          if (ex2 * ex2 + ey2 * ey2 <= 1) { masked.push(px(x3, y3)); mask[y3 * N + x3] = 1; }
        }
      }
    }
    if (!masked.length) return null;

    /* 3. 主色：去掉最亮和最暗的各 20%，取中位 */
    var sorted = masked.slice().sort(function (a, b) { return lum(a) - lum(b); });
    var lo = Math.floor(sorted.length * 0.2), hi = Math.floor(sorted.length * 0.8);
    var core = sorted.slice(lo, Math.max(lo + 1, hi));
    var base = median(core);

    /* 4. 逐像素分类：离主色远的算“花纹”，亮的算“白色” */
    var isFar = new Uint8Array(N * N);
    var far = 0, white = 0, whiteLow = 0;
    var farPixels = [];
    for (var yy = 0; yy < N; yy++) {
      for (var xx = 0; xx < N; xx++) {
        var idx = yy * N + xx;
        if (!mask[idx]) continue;
        var cc = px(xx, yy);
        if (dist(cc, base) > 0.18) {
          isFar[idx] = 1; far++; farPixels.push(cc);
        }
        if (lum(cc) > 0.74) {
          white++;
          if (yy > cy) whiteLow++;
        }
      }
    }
    var farRatio = far / masked.length;
    var whiteRatio = white / masked.length;
    var sockScore = white ? whiteLow / white : 0;
    var secondary = farPixels.length ? median(farPixels) : base;

    /* 5. 花纹细节：数一数“花纹像素”在行方向上的连续长度
         细条（虎斑）→ 短；大块（奶牛）→ 长 */
    var runs = 0, runSum = 0;
    for (var ry2 = 0; ry2 < N; ry2++) {
      var run = 0;
      for (var rx2 = 0; rx2 < N; rx2++) {
        var id2 = ry2 * N + rx2;
        if (mask[id2] && isFar[id2]) {
          run++;
        } else if (run) {
          runs++; runSum += run; run = 0;
        }
      }
      if (run) { runs++; runSum += run; }
    }
    var avgRun = runs ? runSum / runs : 0;

    /* 6. 判定花纹 */
    var pattern = 'solid';
    if (whiteRatio > 0.12 && whiteRatio < 0.45 && sockScore > 0.58) pattern = 'socks';
    else if (farRatio < 0.12) pattern = 'solid';
    else if (avgRun < 15) pattern = 'tabby';
    else pattern = 'patch';

    /* 6. 照片偏暗时把主色提亮一点（只提亮，不压暗） */
    var l = lum(base);
    var gain = l < 0.34 ? 0.34 / l : 1;
    var coat = hex2(base[0] * gain, base[1] * gain, base[2] * gain);

    return {
      coat: coat,
      secondary: hex2(secondary[0], secondary[1], secondary[2]),
      pattern: pattern,
      farRatio: Math.round(farRatio * 100),
      whiteRatio: Math.round(whiteRatio * 100),
      base: hex2(base[0], base[1], base[2]),
      background: hex2(bg[0], bg[1], bg[2]),
      size: masked.length
    };
  }

  function analyzeFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var r = analyzeSource(img);
        URL.revokeObjectURL(url);
        if (r) { r.name = file.name; resolve(r); } else reject(new Error('这张照片读不出来'));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('这张照片读不出来')); };
      img.src = url;
    });
  }

  /** 多张照片取平均：毛色平均，花纹取众数 */
  function combine(results) {
    var list = results.filter(Boolean);
    if (!list.length) return null;
    if (list.length === 1) return list[0];

    var r = 0, g = 0, b = 0, r2 = 0, g2 = 0, b2 = 0;
    var votes = { solid: 0, patch: 0, tabby: 0, socks: 0 };
    list.forEach(function (x) {
      var c = hexToRgb(x.coat), c2 = hexToRgb(x.secondary);
      r += c.r; g += c.g; b += c.b;
      r2 += c2.r; g2 += c2.g; b2 += c2.b;
      votes[x.pattern] = (votes[x.pattern] || 0) + 1;
    });
    var best = 'solid', bestN = -1;
    Object.keys(votes).forEach(function (k) { if (votes[k] > bestN) { bestN = votes[k]; best = k; } });
    var n = list.length;
    return {
      coat: hex2(r / n, g / n, b / n),
      secondary: hex2(r2 / n, g2 / n, b2 / n),
      pattern: best,
      farRatio: Math.round(list.reduce(function (s2, x) { return s2 + x.farRatio; }, 0) / n),
      whiteRatio: Math.round(list.reduce(function (s2, x) { return s2 + x.whiteRatio; }, 0) / n),
      base: list[0].base,
      photos: n
    };
  }

  function hexToRgb(h) {
    var s = String(h).replace('#', '');
    var n = parseInt(s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  /** 把分析结果套进模型参数 */
  function apply(model, r) {
    if (!r) return model;
    var out = {};
    Object.keys(model || {}).forEach(function (k) { out[k] = model[k]; });
    out.coat = r.coat;
    out.secondary = r.secondary;
    out.pattern = r.pattern;
    return out;
  }

  window.PhotoModel = {
    analyzeSource: analyzeSource,
    analyzeFile: analyzeFile,
    combine: combine,
    apply: apply
  };
})();
