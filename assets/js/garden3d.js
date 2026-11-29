/* =========================================================
   garden3d.js — 可走动的草地（实体空间）+ 会自己活动的宠物
   · 手写 WebGL：低多边形场景 / 分部件骨骼式动画
   · 宠物自由漫步、睡觉、追球、吃零食、被摸
   window.Garden3D
   ========================================================= */
(function () {
  'use strict';

  var P3 = window.Pet3D;

  /* ---------------- 矩阵（列主序） ---------------- */
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm3(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

  function mid() {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  function mt(x, y, z) {
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  }
  function mrx(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  }
  function mry(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  }
  function mrz(a) {
    var c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  function mmul(out, a, b) {
    for (var i = 0; i < 4; i++) {
      var a0 = a[i], a1 = a[i + 4], a2 = a[i + 8], a3 = a[i + 12];
      out[i] = a0 * b[0] + a1 * b[1] + a2 * b[2] + a3 * b[3];
      out[i + 4] = a0 * b[4] + a1 * b[5] + a2 * b[6] + a3 * b[7];
      out[i + 8] = a0 * b[8] + a1 * b[9] + a2 * b[10] + a3 * b[11];
      out[i + 12] = a0 * b[12] + a1 * b[13] + a2 * b[14] + a3 * b[15];
    }
    return out;
  }
  function mpersp(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }
  function mlook(eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  /* ---------------- 颜色 / 几何 ---------------- */
  function hex(h) {
    var s = String(h || '#9CC684').replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16) || 0x9cc684;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function shade(h, amt) {
    var c = hex(h);
    var f = amt >= 0 ? function (v) { return v + (1 - v) * amt; } : function (v) { return v * (1 + amt); };
    return [f(c[0]), f(c[1]), f(c[2])];
  }

  function G() { this.p = []; this.n = []; this.c = []; }
  G.prototype.tri = function (a, b, c, col) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    var rgb = typeof col === 'string' ? hex(col) : col;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  };
  G.prototype.quad = function (a, b, c, d, col) {
    this.tri(a, b, c, col); this.tri(a, c, d, col);
  };
  G.prototype.done = function () {
    return { pos: new Float32Array(this.p), nor: new Float32Array(this.n), col: new Float32Array(this.c), count: this.p.length / 3 };
  };

  function box(g, cx, y0, cz, sx, sy, sz, col) {
    var x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, y1 = y0 + sy;
    var top = shade(col, 0.06), side = shade(col, -0.04), dark = shade(col, -0.1);
    g.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side);
    g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], dark);
    g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side);
    g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], dark);
  }

  function pyramid(g, cx, y0, cz, w, d, h, col) {
    var x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, apex = [cx, y0 + h, cz];
    g.tri([x0, y0, z1], [x1, y0, z1], apex, shade(col, 0.04));
    g.tri([x1, y0, z0], [x0, y0, z0], apex, shade(col, -0.08));
    g.tri([x1, y0, z1], [x1, y0, z0], apex, shade(col, -0.02));
    g.tri([x0, y0, z0], [x0, y0, z1], apex, shade(col, -0.05));
  }

  function disc(g, cx, y, cz, r, col, seg, up) {
    seg = seg || 24;
    var c = [cx, y, cz];
    for (var i = 0; i < seg; i++) {
      var a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      var p0 = [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r];
      var p1 = [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r];
      if (up === false) g.tri(c, p0, p1, col); else g.tri(c, p1, p0, col);
    }
  }

  function cylinder(g, cx, y0, cz, r, h, col, seg) {
    seg = seg || 12;
    var y1 = y0 + h;
    for (var i = 0; i < seg; i++) {
      var a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      var x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r;
      var x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      g.quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z1], [x1, y0, z1], shade(col, -0.05));
    }
    disc(g, cx, y1, cz, r, shade(col, 0.1), seg, true);
  }

  function ballGeo(r, col, seg) {
    var g = new G();
    seg = seg || 12;
    for (var j = 0; j < seg; j++) {
      var p0 = (j / seg) * Math.PI, p1 = ((j + 1) / seg) * Math.PI;
      for (var i = 0; i < seg; i++) {
        var t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
        var pt = function (p, t) {
          return [Math.sin(p) * Math.cos(t) * r, Math.cos(p) * r, Math.sin(p) * Math.sin(t) * r];
        };
        var a = pt(p0, t0), b = pt(p0, t1), c = pt(p1, t1), d = pt(p1, t0);
        var col2 = (i + j) % 3 === 0 ? shade(col, 0.12) : col;
        g.tri(a, b, c, col2); g.tri(a, c, d, col2);
      }
    }
    return g.done();
  }

  /* ---------------- 玩家模型（低多边形小人） ---------------- */
  var AVATAR = {
    skin: '#E7C1A3',
    hair: '#3A322C',
    top: '#7E9C82',
    bottom: '#4A5468',
    shoe: '#3A3A3B'
  };

  /* ---- 小人的几何工具：放样、锥形肢体、椭球，法线一律朝外 ---- */
  function triOut(g, a, b, c, col, o) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var cx = (a[0] + b[0] + c[0]) / 3 - o[0];
    var cy = (a[1] + b[1] + c[1]) / 3 - o[1];
    var cz = (a[2] + b[2] + c[2]) / 3 - o[2];
    if (nx * cx + ny * cy + nz * cz < 0) g.tri(a, c, b, col);
    else g.tri(a, b, c, col);
  }

  function ellip(g, x, y, z, rx, ry, rz, col, seg, rings) {
    seg = seg || 12; rings = rings || 8;
    var grid = [];
    for (var j = 0; j <= rings; j++) {
      var phi = (j / rings) * Math.PI;
      for (var i = 0; i <= seg; i++) {
        var th = (i / seg) * Math.PI * 2;
        grid.push([
          x + Math.sin(phi) * Math.cos(th) * rx,
          y + Math.cos(phi) * ry,
          z + Math.sin(phi) * Math.sin(th) * rz
        ]);
      }
    }
    function at(i, j) { return grid[j * (seg + 1) + i]; }
    var c = [x, y, z];
    for (var jj = 0; jj < rings; jj++) {
      for (var ii = 0; ii < seg; ii++) {
        var a = at(ii, jj), b = at(ii + 1, jj), cc = at(ii + 1, jj + 1), d = at(ii, jj + 1);
        triOut(g, a, b, cc, col, c);
        triOut(g, a, cc, d, col, c);
      }
    }
  }

  /** 分层放样：每层 {y, rx, rz}，圆角矩形近似成椭圆 */
  function loft(g, secs, col, seg) {
    seg = seg || 14;
    var rings = secs.map(function (s) {
      var ring = [];
      for (var i = 0; i < seg; i++) {
        var a = (i / seg) * Math.PI * 2;
        ring.push([Math.cos(a) * s.rx, s.y, Math.sin(a) * s.rz]);
      }
      return ring;
    });
    for (var k = 0; k < rings.length - 1; k++) {
      var o = [0, (secs[k].y + secs[k + 1].y) / 2, 0];
      for (var i = 0; i < seg; i++) {
        var j = (i + 1) % seg;
        var a1 = rings[k][i], b1 = rings[k][j], a2 = rings[k + 1][i], b2 = rings[k + 1][j];
        triOut(g, a1, a2, b2, col, o);
        triOut(g, a1, b2, b1, col, o);
      }
    }
    var y0 = secs[0].y, y1 = secs[secs.length - 1].y;
    var r0 = rings[0], r1 = rings[rings.length - 1];
    for (var m = 0; m < seg; m++) {
      var m2 = (m + 1) % seg;
      triOut(g, [0, y0, 0], r0[m], r0[m2], col, [0, y0 + 0.4, 0]);
      triOut(g, [0, y1, 0], r1[m2], r1[m], col, [0, y1 - 0.4, 0]);
    }
  }

  /** 锥形肢体：从 a 到 b，半径 r0 → r1 */
  function limb(g, a, b, r0, r1, col, seg) {
    seg = seg || 9;
    var ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    var len = Math.hypot(ax[0], ax[1], ax[2]) || 1;
    var dir = [ax[0] / len, ax[1] / len, ax[2] / len];
    var up0 = Math.abs(dir[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    var u = norm3(cross3(dir, up0));
    var v = cross3(dir, u);
    var rings = [];
    [[a, r0], [b, r1]].forEach(function (pr) {
      var p = pr[0], r = pr[1], ring = [];
      for (var i = 0; i < seg; i++) {
        var ang = (i / seg) * Math.PI * 2;
        ring.push([
          p[0] + u[0] * Math.cos(ang) * r + v[0] * Math.sin(ang) * r,
          p[1] + u[1] * Math.cos(ang) * r + v[1] * Math.sin(ang) * r,
          p[2] + u[2] * Math.cos(ang) * r + v[2] * Math.sin(ang) * r
        ]);
      }
      rings.push(ring);
    });
    var mid = [a[0], a[1], a[2]];
    for (var i2 = 0; i2 < seg; i2++) {
      var j2 = (i2 + 1) % seg;
      triOut(g, rings[0][i2], rings[1][i2], rings[1][j2], col, mid);
      triOut(g, rings[0][i2], rings[1][j2], rings[0][j2], col, mid);
    }
  }

  function weldPart(geo) {
    var pos = geo.pos, nor = geo.nor, n = pos.length;
    var map = {};
    var key = function (i) {
      return Math.round(pos[i] * 400) + '|' + Math.round(pos[i + 1] * 400) + '|' + Math.round(pos[i + 2] * 400);
    };
    for (var i = 0; i < n; i += 3) {
      var k = key(i);
      var e = map[k];
      if (!e) { e = [0, 0, 0]; map[k] = e; }
      e[0] += nor[i]; e[1] += nor[i + 1]; e[2] += nor[i + 2];
    }
    for (var j = 0; j < n; j += 3) {
      var v = map[key(j)];
      var l = Math.hypot(v[0], v[1], v[2]) || 1;
      nor[j] = v[0] / l; nor[j + 1] = v[1] / l; nor[j + 2] = v[2] / l;
    }
    return geo;
  }

  function partOf(name, pivot, fn) {
    var g = new G();
    fn(g);
    var p = g.p;
    for (var i = 0; i < p.length; i += 3) {
      p[i] -= pivot[0]; p[i + 1] -= pivot[1]; p[i + 2] -= pivot[2];
    }
    return { name: name, pivot: pivot, geo: weldPart(g.done()) };
  }

  function buildHumanParts(PAL) {
    var A = PAL || AVATAR;
    var parts = [];

    /* 躯干：胯 → 腰 → 胸 → 肩，分层放样 */
    parts.push(partOf('body', [0, 0.84, 0], function (g) {
      loft(g, [
        { y: 0.770, rx: 0.148, rz: 0.098 },
        { y: 0.900, rx: 0.138, rz: 0.093 },
        { y: 1.050, rx: 0.148, rz: 0.098 },
        { y: 1.200, rx: 0.176, rz: 0.106 },
        { y: 1.320, rx: 0.190, rz: 0.104 },
        { y: 1.385, rx: 0.130, rz: 0.088 }
      ], A.top, 16);
      loft(g, [
        { y: 1.352, rx: 0.142, rz: 0.096 },
        { y: 1.392, rx: 0.124, rz: 0.086 }
      ], shade(A.top, 0.16), 14);
      loft(g, [
        { y: 0.752, rx: 0.150, rz: 0.100 },
        { y: 0.792, rx: 0.149, rz: 0.099 }
      ], shade(A.top, -0.12), 14);
      limb(g, [0, 1.330, 0], [0, 1.455, 0], 0.052, 0.048, A.skin, 10);
    }));

    /* 头：略扁的球 + 头发壳 + 五官 */
    parts.push(partOf('head', [0, 1.40, 0], function (g) {
      ellip(g, 0, 1.552, 0.004, 0.118, 0.132, 0.124, A.skin, 18, 12);
      ellip(g, 0, 1.588, -0.030, 0.128, 0.130, 0.126, A.hair, 18, 11);
      ellip(g, 0, 1.598, 0.062, 0.088, 0.056, 0.058, A.hair, 14, 9);
      ellip(g, -0.116, 1.548, -0.004, 0.022, 0.034, 0.030, A.skin, 8, 6);
      ellip(g, 0.116, 1.548, -0.004, 0.022, 0.034, 0.030, A.skin, 8, 6);
      ellip(g, -0.044, 1.566, 0.110, 0.017, 0.019, 0.012, '#2A2620', 8, 6);
      ellip(g, 0.044, 1.566, 0.110, 0.017, 0.019, 0.012, '#2A2620', 8, 6);
      ellip(g, 0, 1.528, 0.120, 0.017, 0.013, 0.014, shade(A.skin, -0.14), 8, 6);
    }));

    /* 手臂：肩球 + 上臂 + 肘球 + 小臂 + 手 */
    [-1, 1].forEach(function (side) {
      parts.push(partOf(side < 0 ? 'armL' : 'armR', [side * 0.183, 1.315, 0], function (g) {
        var sh = [side * 0.183, 1.315, 0];
        var el = [side * 0.212, 1.070, 0.012];
        var wr = [side * 0.222, 0.848, 0.034];
        ellip(g, sh[0], sh[1], sh[2], 0.061, 0.061, 0.061, A.top, 12, 8);
        limb(g, sh, el, 0.057, 0.045, A.top, 10);
        ellip(g, el[0], el[1], el[2], 0.045, 0.045, 0.045, A.top, 10, 7);
        limb(g, el, wr, 0.045, 0.037, A.top, 10);
        ellip(g, wr[0], wr[1] - 0.022, wr[2] + 0.012, 0.042, 0.048, 0.040, A.skin, 10, 7);
      }));
    });

    /* 腿：胯球 + 大腿 + 膝球 + 小腿 + 鞋 */
    [-1, 1].forEach(function (side) {
      parts.push(partOf(side < 0 ? 'legL' : 'legR', [side * 0.093, 0.820, 0], function (g) {
        var hip = [side * 0.093, 0.820, 0];
        var knee = [side * 0.098, 0.450, 0.006];
        var ankle = [side * 0.100, 0.095, 0.000];
        ellip(g, hip[0], hip[1], hip[2], 0.080, 0.080, 0.080, A.bottom, 12, 8);
        limb(g, hip, knee, 0.076, 0.057, A.bottom, 10);
        ellip(g, knee[0], knee[1], knee[2], 0.057, 0.057, 0.057, A.bottom, 10, 7);
        limb(g, knee, ankle, 0.055, 0.044, A.bottom, 10);
        ellip(g, ankle[0], 0.052, ankle[2] + 0.048, 0.058, 0.052, 0.104, A.shoe, 12, 8);
      }));
    });

    return { parts: parts };
  }

  /* ---------------- 场景几何 ---------------- */
  function buildYard() {
    var g = new G();

    /* 草地：8×8 块，颜色轻微变化 */
    var N = 8, S = 30;
    for (var i = 0; i < N; i++) {
      for (var j = 0; j < N; j++) {
        var x0 = -S + (2 * S * i) / N, x1 = -S + (2 * S * (i + 1)) / N;
        var z0 = -S + (2 * S * j) / N, z1 = -S + (2 * S * (j + 1)) / N;
        var v = ((i * 7 + j * 13) % 5) / 5;
        var col = ['#A6C98C', '#A1C588', '#ABCE92', '#A3C78A', '#9FC287'][Math.floor(v * 5)];
        g.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], col);
      }
    }

    /* 中间的小路 */
    for (var k = 0; k < 7; k++) {
      var zz = -6.2 + k * 1.8;
      g.quad([-0.72, 0.012, zz + 1.8], [0.72, 0.012, zz + 1.8], [0.72, 0.012, zz], [-0.72, 0.012, zz], '#E6DBBC');
    }

    /* 池塘 */
    disc(g, -5.6, 0.02, 2.2, 2.1, '#C9DFD6', 28, true);
    disc(g, -5.6, 0.025, 2.2, 1.82, '#B7D5D0', 28, true);
    disc(g, -5.9, 0.03, 2.0, 0.7, '#AECFCB', 20, true);

    /* 小屋 */
    box(g, 0, 0, -7.6, 4.2, 2.5, 3.4, '#FBF5E4');
    pyramid(g, 0, 2.5, -7.6, 4.9, 4.1, 1.1, '#D08A6E');
    box(g, 0, 0, -5.86, 0.95, 1.5, 0.12, '#B87E5A');
    box(g, -1.3, 1.35, -5.9, 0.7, 0.7, 0.1, '#CFE0DA');
    box(g, 1.3, 1.35, -5.9, 0.7, 0.7, 0.1, '#CFE0DA');
    box(g, 0, 2.5, -7.6, 0.5, 0.85, 0.5, '#C9A47A');

    /* 长椅 */
    box(g, 5.4, 0.45, -2.6, 1.7, 0.1, 0.55, '#C9A47A');
    box(g, 5.4, 0.85, -2.86, 1.7, 0.42, 0.1, '#C9A47A');
    box(g, 4.7, 0, -2.6, 0.12, 0.45, 0.5, '#A98660');
    box(g, 6.1, 0, -2.6, 0.12, 0.45, 0.5, '#A98660');

    /* 树 */
    var trees = [[-7.6, -4.6, 1.15], [6.9, -3.2, 1.0], [-8.2, 4.9, 0.9], [7.4, 4.4, 1.05], [3.0, -8.6, 0.95]];
    trees.forEach(function (t) {
      var x = t[0], z = t[1], s = t[2];
      cylinder(g, x, 0, z, 0.16 * s, 1.5 * s, '#B39A72', 8);
      var cy = 1.5 * s;
      var pts = [[0, 0.55, 0], [-0.5, 0.25, 0.28], [0.5, 0.3, 0.1], [0.1, 0.3, -0.5]];
      pts.forEach(function (p, idx) {
        discGeoSphere(g, x + p[0] * s, cy + p[1] * s + 0.35 * s, z + p[2] * s, (0.85 - idx * 0.06) * s, idx % 2 ? '#93BA7C' : '#86B170', 9, 6);
      });
    });

    /* 栅栏 */
    var fx = 8.6, fz = 6.4;
    for (var px = -fx; px <= fx + 0.01; px += 1.72) {
      box(g, px, 0, -fz, 0.14, 0.95, 0.14, '#E4D5B8');
      box(g, px, 0, fz, 0.14, 0.95, 0.14, '#E4D5B8');
    }
    for (var pz = -fz + 1.72; pz < fz - 0.5; pz += 1.72) {
      box(g, -fx, 0, pz, 0.14, 0.95, 0.14, '#E4D5B8');
      box(g, fx, 0, pz, 0.14, 0.95, 0.14, '#E4D5B8');
    }
    box(g, 0, 0.62, -fz, fx * 2, 0.09, 0.07, '#EFE3C8');
    box(g, 0, 0.28, -fz, fx * 2, 0.09, 0.07, '#EFE3C8');
    box(g, 0, 0.62, fz, fx * 2, 0.09, 0.07, '#EFE3C8');
    box(g, 0, 0.28, fz, fx * 2, 0.09, 0.07, '#EFE3C8');
    box(g, -fx, 0.62, 0, 0.07, 0.09, fz * 2, '#EFE3C8');
    box(g, -fx, 0.28, 0, 0.07, 0.09, fz * 2, '#EFE3C8');
    box(g, fx, 0.62, 0, 0.07, 0.09, fz * 2, '#EFE3C8');
    box(g, fx, 0.28, 0, 0.07, 0.09, fz * 2, '#EFE3C8');

    /* 小花 */
    var seeds = [[-3.2, 5.1], [-2.4, 5.6], [1.9, 5.2], [2.7, 4.6], [-6.8, -1.6], [5.6, 1.2], [4.4, -5.2], [-1.4, 3.2]];
    seeds.forEach(function (s, i) {
      var c = ['#FBF3E0', '#F2D98C', '#E9C7C2', '#F6E7C8'][i % 4];
      for (var n = 0; n < 3; n++) {
        discGeoSphere(g, s[0] + n * 0.22 - 0.2, 0.07, s[1] + (n % 2) * 0.2, 0.06, c);
      }
    });

    return g.done();
  }

  function discGeoSphere(g, x, y, z, r, col, seg, rings) {
    seg = seg || 7; rings = rings || 5;
    for (var j = 0; j < rings; j++) {
      var p0 = (j / rings) * Math.PI, p1 = ((j + 1) / rings) * Math.PI;
      for (var i = 0; i < seg; i++) {
        var t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
        var pt = function (p, t) {
          return [x + Math.sin(p) * Math.cos(t) * r, y + Math.cos(p) * r, z + Math.sin(p) * Math.sin(t) * r];
        };
        g.tri(pt(p0, t0), pt(p0, t1), pt(p1, t1), col);
        g.tri(pt(p0, t0), pt(p1, t1), pt(p1, t0), col);
      }
    }
  }

  /* ---------------- 着色器 ---------------- */
  var VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNor;',
    'attribute vec3 aCol;',
    'uniform mat4 uProj;',
    'uniform mat4 uView;',
    'uniform mat4 uModel;',
    'varying vec3 vNorW;',
    'varying vec3 vNorV;',
    'varying vec3 vPosV;',
    'varying vec3 vCol;',
    'void main(){',
    '  vec4 wp = uModel * vec4(aPos, 1.0);',
    '  vec4 vp = uView * wp;',
    '  gl_Position = uProj * vp;',
    '  vNorW = normalize(mat3(uModel) * aNor);',
    '  vNorV = normalize(mat3(uView) * vNorW);',
    '  vPosV = vp.xyz;',
    '  vCol = aCol;',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'varying vec3 vNorW;',
    'varying vec3 vNorV;',
    'varying vec3 vPosV;',
    'varying vec3 vCol;',
    'uniform vec3 uLight;',
    'uniform vec3 uFog;',
    'uniform float uFlat;',
    'uniform vec3 uFlatColor;',
    'uniform float uAlpha;',
    'void main(){',
    '  if (uFlat > 0.5) { gl_FragColor = vec4(uFlatColor, uAlpha); return; }',
    '  vec3 n = normalize(vNorV);',
    '  float hemi = clamp(vNorW.y * 0.5 + 0.5, 0.0, 1.0);',
    '  vec3 amb = mix(vec3(0.30, 0.32, 0.28), vec3(0.62, 0.64, 0.60), hemi);',
    '  float diff = max(dot(n, uLight), 0.0);',
    '  vec3 v = normalize(-vPosV);',
    '  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.14;',
    '  vec3 col = vCol * (amb + diff * 0.48) + vCol * rim;',
    '  float d = length(vPosV);',
    '  col = mix(col, uFog, smoothstep(42.0, 92.0, d));',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('[garden] shader', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  /* ---------------- 场景实例 ---------------- */
  function create(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false })
      || canvas.getContext('experimental-webgl');
    if (!gl) return null;

    var prog = gl.createProgram();
    var vs = compile(gl, gl.VERTEX_SHADER, VS), fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var A = {
      pos: gl.getAttribLocation(prog, 'aPos'),
      nor: gl.getAttribLocation(prog, 'aNor'),
      col: gl.getAttribLocation(prog, 'aCol')
    };
    var U = {
      proj: gl.getUniformLocation(prog, 'uProj'),
      view: gl.getUniformLocation(prog, 'uView'),
      model: gl.getUniformLocation(prog, 'uModel'),
      light: gl.getUniformLocation(prog, 'uLight'),
      fog: gl.getUniformLocation(prog, 'uFog'),
      flat: gl.getUniformLocation(prog, 'uFlat'),
      flatColor: gl.getUniformLocation(prog, 'uFlatColor'),
      alpha: gl.getUniformLocation(prog, 'uAlpha')
    };

    var FOG = hex('#E8F1E2');
    var LIGHT = (function () {
      var v = [-0.45, 1, 0.55], l = Math.hypot(v[0], v[1], v[2]);
      return [v[0] / l, v[1] / l, v[2] / l];
    })();

    /* --- 缓冲 --- */
    function upload(geo) {
      var o = {
        bp: gl.createBuffer(), bn: gl.createBuffer(), bc: gl.createBuffer(), n: geo.count
      };
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bp); gl.bufferData(gl.ARRAY_BUFFER, geo.pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bn); gl.bufferData(gl.ARRAY_BUFFER, geo.nor, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bc); gl.bufferData(gl.ARRAY_BUFFER, geo.col, gl.STATIC_DRAW);
      return o;
    }
    function bindDraw(o) {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bp);
      gl.enableVertexAttribArray(A.pos); gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bn);
      gl.enableVertexAttribArray(A.nor); gl.vertexAttribPointer(A.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bc);
      gl.enableVertexAttribArray(A.col); gl.vertexAttribPointer(A.col, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, o.n);
    }

    var yard = upload(buildYard());
    var shadowGeo = (function () {
      var g = new G();
      disc(g, 0, 0, 0, 1, '#000', 22, true);
      return g.done();
    })();
    var shadowBuf = upload(shadowGeo);
    var ballBuf = upload(ballGeo(0.19, '#D98C74', 12));
    var treatBuf = upload(ballGeo(0.095, '#D9A05B', 8));

    /* --- 玩家部件 --- */
    var human = buildHumanParts();
    var hParts = human.parts.map(function (p) {
      return { name: p.name, pivot: p.pivot, buf: upload(p.geo), mat: mid() };
    });

    /* --- 宠物部件 --- */
    var modelCfg = opts.model || P3.DEFAULT_MODEL;
    var built = P3.buildParts(modelCfg);
    var parts = built.parts.map(function (p) {
      return {
        name: p.name,
        pivot: p.pivotScaled,
        buf: upload(p.geo),
        mat: mid()
      };
    });
    var k = built.scale;
    var PET_SCALE = 0.68;
    var petH = 1.55 * k * PET_SCALE;

    /* --- 状态 --- */
    var pet = {
      x: 1.6, z: 2.4, yaw: 1.9,
      state: 'idle', timer: 1.2,
      speed: 0, phase: 0, tailPhase: 0,
      target: null, headDown: 0, bob: 0, sitAmt: 0, happyT: 0, lookAt: null
    };
    var ball = { x: -3.4, z: 1.2, y: 0.19, vx: 0, vy: 0, vz: 0, alive: false };
    var treats = [];
    var player = { x: 0.6, z: 4.5, yaw: Math.PI, speed: 0, phase: 0 };
    var cam = { yaw: 0.22, pitch: 0.26, dist: 4.2, target: [player.x, 1.15, player.z], smooth: [player.x, 1.15, player.z] };
    var move = { x: 0, y: 0 };
    var keys = Object.create(null);
    var mode = 'call';
    var disposed = false;
    var playing = true;

    var BOUND = { x: 7.4, z: 5.4 };
    var POND = { x: -5.6, z: 2.2, r: 2.5 };

    var statusCb = opts.onStatus || function () {};
    var fxEl = opts.fx || null;
    var photoEl = opts.photo || null;
    var lastStatus = '';
    function setStatus(s) {
      if (s === lastStatus) return;
      lastStatus = s;
      statusCb(s);
    }
    function statusOf() {
      var st = pet.state;
      if (st === 'walk') return '在草地上慢慢走';
      if (st === 'run' || st === 'chase') return ball.alive ? '追着球跑！' : '跑起来了';
      if (st === 'come') return '朝你跑过来';
      if (st === 'sit') return '坐在你旁边';
      if (st === 'sleep') return '睡着了';
      if (st === 'eat') return '在啃零食';
      if (st === 'happy') return '开心得直摇尾巴';
      var near = Math.hypot(player.x - pet.x, player.z - pet.z) < 2.2;
      return near ? '在你脚边转来转去' : '在草地上发呆';
    }

    /* --- 行为 --- */
    function dist(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }
    function clampToYard(p) {
      p[0] = Math.max(-BOUND.x, Math.min(BOUND.x, p[0]));
      p[1] = Math.max(-BOUND.z, Math.min(BOUND.z, p[1]));
      return p;
    }
    function pickWander() {
      for (var i = 0; i < 12; i++) {
        var x = (Math.random() * 2 - 1) * BOUND.x;
        var z = (Math.random() * 2 - 1) * BOUND.z;
        if (dist(x, z, POND.x, POND.z) < POND.r) continue;
        if (dist(x, z, pet.x, pet.z) < 1.6) continue;
        return [x, z];
      }
      return [0, 0];
    }

    function goTo(x, z, state) {
      clampToYard([x, z]);
      pet.target = [x, z];
      pet.state = state || 'walk';
    }

    function petIt() {
      var ang = Math.atan2(pet.x - player.x, pet.z - player.z);
      goTo(player.x + Math.sin(ang) * 1.05, player.z + Math.cos(ang) * 1.05, 'come');
      pet.happyT = 2.4;
      hearts(6);
      stats.pet += 1;
    }

    function callTo(x, z) {
      goTo(x, z, 'come');
      pet.happyT = 0.7;
      stats.call += 1;
    }

    function throwBallTo(x, z) {
      clampToYard([x, z]);
      ball.x = pet.x + Math.sin(pet.yaw) * 0.5;
      ball.z = pet.z + Math.cos(pet.yaw) * 0.5;
      ball.y = 0.6;
      var d = dist(ball.x, ball.z, x, z);
      var t = Math.max(0.35, d / 9);
      ball.vx = (x - ball.x) / t;
      ball.vz = (z - ball.z) / t;
      ball.vy = 3.4;
      ball.alive = true;
      pet.state = 'chase';
      pet.target = [x, z];
      stats.ball += 1;
      if (mode === 'ball') { mode = 'call'; if (opts.onMode) opts.onMode('call'); }
      return ball;
    }

    function giveTreat() {
      var tx = pet.x + Math.sin(pet.yaw + 1.2) * 1.1;
      var tz = pet.z + Math.cos(pet.yaw + 1.2) * 1.1;
      clampToYard([tx, tz]);
      treats.push({ x: tx, z: tz, life: 22 });
      goTo(tx, tz, 'walk');
      pet.happyT = 0.8;
      stats.treat += 1;
    }

    var stats = { pet: 0, call: 0, ball: 0, treat: 0 };

    /* --- 玩家（第三人称） --- */
    function blocked(x, z) {
      if (Math.abs(x) > 8.0 || z > 6.0 || z < -5.4) return true;
      if (Math.hypot(x - POND.x, z - POND.z) < 2.35) return true;
      return false;
    }

    function updatePlayer(dt) {
      var f = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0) + move.y;
      var s = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0) + move.x;
      var len = Math.hypot(f, s);
      if (len > 1) { f /= len; s /= len; len = 1; }
      if (len > 0.08) {
        var fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
        var rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
        var dx = fx * f + rx * s, dz = fz * f + rz * s;
        var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        var want = Math.atan2(dx, dz);
        var diff = ((want - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        player.yaw += diff * Math.min(1, dt * 12);
        var sp = (keys['shift'] ? 3.5 : 1.75) * len;
        var nx = player.x + dx * sp * dt, nz = player.z + dz * sp * dt;
        if (!blocked(nx, nz)) { player.x = nx; player.z = nz; }
        else if (!blocked(nx, player.z)) { player.x = nx; }
        else if (!blocked(player.x, nz)) { player.z = nz; }
        player.speed = sp;
        player.phase += dt * sp * 3.4;
      } else {
        player.speed = 0;
        player.phase += dt * 1.2;
      }
    }

    function onKey(e, down) {
      var k = (e.key || '').toLowerCase();
      if (k === 'shift') { keys['shift'] = down; return; }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) < 0) return;
      keys[k] = down;
      e.preventDefault();
    }
    function kd(e) { onKey(e, true); }
    function ku(e) { onKey(e, false); }
    function kb() { keys = Object.create(null); }
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', kb);

    function hearts(n) {
      if (!fxEl) return;
      for (var i = 0; i < n; i++) {
        var s = document.createElement('span');
        s.className = 'play-heart';
        s.textContent = '❤';
        s.style.left = (petScreen.x + (Math.random() - 0.5) * 70) + 'px';
        s.style.top = (petScreen.y - 20 + (Math.random() - 0.5) * 30) + 'px';
        s.style.setProperty('--dx', ((Math.random() - 0.5) * 60).toFixed(0) + 'px');
        s.style.setProperty('--rot', ((Math.random() - 0.5) * 40).toFixed(0) + 'deg');
        s.style.animationDelay = (i * 0.09) + 's';
        fxEl.appendChild(s);
        (function (el) { setTimeout(function () { el.remove(); }, 2000); })(s);
      }
    }

    function updatePet(dt) {
      pet.timer -= dt;
      if (pet.lookAt != null && (pet.state === 'sit' || pet.state === 'idle')) {
        var ld = ((pet.lookAt - pet.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        pet.yaw += ld * Math.min(1, dt * 3.2);
        if (Math.abs(ld) < 0.03) pet.lookAt = null;
      }

      /* 你走远了，它会跟上来 */
      if (pet.state === 'idle' || pet.state === 'sit') {
        var pd = Math.hypot(player.x - pet.x, player.z - pet.z);
        if (pd > 3.6) {
          var fa = Math.atan2(pet.x - player.x, pet.z - player.z);
          goTo(player.x + Math.sin(fa) * 1.1, player.z + Math.cos(fa) * 1.1, 'come');
        }
      }
      pet.happyT = Math.max(0, pet.happyT - dt);

      if (pet.state === 'idle') {
        if (pet.timer <= 0) {
          var r = Math.random();
          if (r < 0.55) { goTo.apply(null, pickWander().concat('walk')); }
          else if (r < 0.82) { pet.state = 'sit'; pet.timer = 4 + Math.random() * 4; }
          else { pet.state = 'sleep'; pet.timer = 8 + Math.random() * 8; }
        }
      } else if (pet.state === 'walk' || pet.state === 'run' || pet.state === 'come') {
        var sp = pet.state === 'walk' ? 0.95 : 2.5;
        if (moveToward(pet.target[0], pet.target[1], sp, dt)) {
          if (pet.state === 'come') {
            pet.state = 'sit'; pet.timer = 6;
            pet.lookAt = Math.atan2(cam.smooth[0] - pet.x, cam.smooth[2] - pet.z);
          } else { pet.state = 'idle'; pet.timer = 1.4 + Math.random() * 2.6; }
        }
      } else if (pet.state === 'sit' || pet.state === 'sleep') {
        if (pet.timer <= 0) { pet.state = 'idle'; pet.timer = 1.2; }
      } else if (pet.state === 'chase') {
        if (!ball.alive) { pet.state = 'idle'; pet.timer = 1; }
        else if (moveToward(ball.x, ball.z, 2.9, dt)) {
          /* 撞到球：把它顶开 */
          var ang = pet.yaw + (Math.random() - 0.5) * 0.8;
          ball.vx += Math.sin(ang) * 2.1;
          ball.vz += Math.cos(ang) * 2.1;
          ball.vy = 1.5;
          pet.state = 'happy';
          pet.timer = 1.2;
          hearts(2);
        }
      } else if (pet.state === 'eat') {
        if (pet.timer <= 0) { pet.state = 'idle'; pet.timer = 1.6; }
        treats = treats.filter(function (t) { return dist(t.x, t.z, pet.x, pet.z) > 0.6; });
      } else if (pet.state === 'happy') {
        if (pet.timer <= 0) { pet.state = 'idle'; pet.timer = 1.2; }
      }
    }

    function moveToward(tx, tz, speed, dt) {
      var dx = tx - pet.x, dz = tz - pet.z;
      var d = Math.hypot(dx, dz);
      if (d < 0.22) { pet.speed = 0; return true; }
      var want = Math.atan2(dx, dz);
      var diff = ((want - pet.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      pet.yaw += diff * Math.min(1, dt * 7);
      var step = Math.min(d, speed * dt);
      var nx = pet.x + Math.sin(pet.yaw) * step;
      var nz = pet.z + Math.cos(pet.yaw) * step;
      /* 不进池塘 */
      if (dist(nx, nz, POND.x, POND.z) > POND.r * 0.92) { pet.x = nx; pet.z = nz; }
      pet.speed = speed;
      return false;
    }

    function updateBall(dt) {
      if (!ball.alive) return;
      ball.vy -= 9.8 * dt;
      ball.x += ball.vx * dt; ball.z += ball.vz * dt; ball.y += ball.vy * dt;
      if (ball.y < 0.19) { ball.y = 0.19; ball.vy *= -0.42; ball.vx *= 0.86; ball.vz *= 0.86; }
      ball.vx *= (1 - 0.9 * dt);
      ball.vz *= (1 - 0.9 * dt);
      var cl = clampToYard([ball.x, ball.z]);
      ball.x = cl[0]; ball.z = cl[1];
      if (Math.hypot(ball.vx, ball.vz) < 0.05 && ball.y <= 0.2) { ball.vx = 0; ball.vz = 0; }
    }

    /* --- 相机 / 交互 --- */
    var petScreen = { x: 0, y: 0, ok: false };
    var proj = null, view = null;

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      var h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
    }

    function cameraEye() {
      var cp = Math.cos(cam.pitch);
      return [
        cam.smooth[0] + Math.sin(cam.yaw) * cp * cam.dist,
        cam.smooth[1] + Math.sin(cam.pitch) * cam.dist,
        cam.smooth[2] + Math.cos(cam.yaw) * cp * cam.dist
      ];
    }

    function screenToGround(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      var nx = ((clientX - r.left) / r.width) * 2 - 1;
      var ny = -(((clientY - r.top) / r.height) * 2 - 1);
      var eye = cameraEye();
      var f = [cam.smooth[0] - eye[0], cam.smooth[1] - eye[1], cam.smooth[2] - eye[2]];
      var fl = Math.hypot(f[0], f[1], f[2]); f = [f[0] / fl, f[1] / fl, f[2] / fl];
      var rgt = [-f[2], 0, f[0]];
      var rl = Math.hypot(rgt[0], rgt[2]) || 1; rgt = [rgt[0] / rl, 0, rgt[2] / rl];
      var upv = [
        rgt[1] * f[2] - rgt[2] * f[1],
        rgt[2] * f[0] - rgt[0] * f[2],
        rgt[0] * f[1] - rgt[1] * f[0]
      ];
      var tan = Math.tan((38 * Math.PI / 180) / 2);
      var aspect = r.width / Math.max(1, r.height);
      var dir = [
        f[0] + rgt[0] * nx * tan * aspect + upv[0] * ny * tan,
        f[1] + rgt[1] * nx * tan * aspect + upv[1] * ny * tan,
        f[2] + rgt[2] * nx * tan * aspect + upv[2] * ny * tan
      ];
      if (dir[1] > -0.02) return null;
      var t = -eye[1] / dir[1];
      return [eye[0] + dir[0] * t, eye[2] + dir[2] * t];
    }

    function projectPet() {
      if (!proj || !view) return;
      var x = pet.x, y = 0.75 * k, z = pet.z;
      var m = view;
      var vx = m[0] * x + m[4] * y + m[8] * z + m[12];
      var vy = m[1] * x + m[5] * y + m[9] * z + m[13];
      var vz = m[2] * x + m[6] * y + m[10] * z + m[14];
      var vw = m[3] * x + m[7] * y + m[11] * z + m[15];
      var p = proj;
      var cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12] * vw;
      var cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13] * vw;
      var cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15] * vw;
      if (cw <= 0) { petScreen.ok = false; return; }
      var r = canvas.getBoundingClientRect();
      petScreen.x = (cx / cw * 0.5 + 0.5) * r.width;
      petScreen.y = (-cy / cw * 0.5 + 0.5) * r.height;
      petScreen.cw = cw;
      petScreen.ok = true;
    }

    function updatePhotoPet(bob) {
      if (!photoEl) return;
      var on = !photoEl.hidden && photoEl.complete && photoEl.naturalWidth > 0 && petScreen.ok;
      photoEl.style.opacity = on ? '1' : '0';
      if (!on) return;
      var r = canvas.getBoundingClientRect();
      var h = petH * proj[5] / Math.max(0.1, petScreen.cw) * r.height * 0.5;
      h = Math.max(54, Math.min(r.height * 0.62, h));
      var walk = Math.min(1, pet.speed / 2.7);
      var rock = Math.sin(pet.phase) * walk * 1.3;
      var sitScale = 1 - pet.sitAmt * 0.12;
      photoEl.style.left = petScreen.x.toFixed(1) + 'px';
      photoEl.style.top = (petScreen.y - bob * 60).toFixed(1) + 'px';
      photoEl.style.height = h.toFixed(1) + 'px';
      photoEl.style.transform = 'translate(-50%,-50%) rotate(' + rock.toFixed(2) + 'deg) scaleY(' + sitScale.toFixed(3) + ')';
    }

    var pointers = new Map();
    var drag = { active: false, moved: 0, x: 0, y: 0, t: 0 };
    var pinch = { start: 0, dist: 0 };

    function onDown(e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag.active = true; drag.moved = 0; drag.x = e.clientX; drag.y = e.clientY; drag.t = Date.now();
        try { canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        canvas.style.cursor = 'grabbing';
      } else if (pointers.size === 2) {
        var p = Array.from(pointers.values());
        pinch.start = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        pinch.dist = cam.dist;
      }
    }
    function onMove(e) {
      if (!pointers.has(e.pointerId)) return;
      var prev = pointers.get(e.pointerId);
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag.moved += Math.abs(dx) + Math.abs(dy);
        cam.yaw -= dx * 0.006;
        cam.pitch = Math.max(0.06, Math.min(1.2, cam.pitch + dy * 0.004));
      } else if (pointers.size === 2) {
        var p = Array.from(pointers.values());
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (pinch.start > 0) cam.dist = Math.max(2.6, Math.min(12, pinch.dist * (pinch.start / Math.max(1, d))));
      }
    }
    function onUp(e) {
      pointers.delete(e.pointerId);
      var wasDrag = drag.moved;
      var quick = Date.now() - drag.t < 500;
      drag.active = false;
      canvas.style.cursor = 'grab';
      if (pointers.size === 0 && wasDrag < 8 && quick) {
        handleClick(e.clientX, e.clientY);
      }
      pinch.start = 0;
    }
    function onWheel(e) {
      e.preventDefault();
      cam.dist = Math.max(2.6, Math.min(12, cam.dist * (1 + e.deltaY * 0.0011)));
    }

    function handleClick(cx, cy) {
      var r = canvas.getBoundingClientRect();
      var px = cx - r.left, py = cy - r.top;
      if (petScreen.ok) {
        var d = Math.hypot(px - petScreen.x, py - petScreen.y);
        if (d < Math.max(46, 72 * k * PET_SCALE)) { petIt(); return; }
      }
      var g = screenToGround(cx, cy);
      if (!g) return;
      if (mode === 'ball') throwBallTo(g[0], g[1]);
      else callTo(g[0], g[1]);
    }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(resize); ro.observe(canvas.parentElement || canvas); }
    window.addEventListener('resize', resize);

    var visible = true, io = null;
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(function (es) { es.forEach(function (en) { visible = en.isIntersecting; }); }, { threshold: 0 });
      io.observe(canvas);
    }

    /* --- 每帧 --- */
    var last = 0;
    var raf = 0;
    var scratch = mid();

    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (disposed) return;
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      if (!visible || !playing) return;

      /* 竖屏时相机拉远一点 */
      if (!cam.fitted) {
        cam.fitted = true;
        var ar = canvas.clientWidth / Math.max(1, canvas.clientHeight);
        if (ar < 0.95) cam.dist = 6.6;
        else if (ar < 1.3) cam.dist = 5.3;
      }

      updatePlayer(dt);

      /* 相机跟随玩家，同时把宠物稍微拉进画面 */
      var lerp = 1 - Math.pow(0.0015, dt);
      var fx2 = (pet.x - player.x) * 0.18, fz2 = (pet.z - player.z) * 0.18;
      var fl = Math.hypot(fx2, fz2);
      if (fl > 2.4) { fx2 = fx2 / fl * 2.4; fz2 = fz2 / fl * 2.4; }
      cam.smooth[0] += (player.x + fx2 - cam.smooth[0]) * lerp;
      cam.smooth[1] += (1.15 - cam.smooth[1]) * lerp;
      cam.smooth[2] += (player.z + fz2 - cam.smooth[2]) * lerp;

      updatePet(dt);
      updateBall(dt);
      treats.forEach(function (tr) { tr.life -= dt; });
      treats = treats.filter(function (tr) { return tr.life > 0; });

      /* 走到零食旁边就吃掉 */
      if (pet.state !== 'eat') {
        for (var i = 0; i < treats.length; i++) {
          if (dist(treats[i].x, treats[i].z, pet.x, pet.z) < 0.55) {
            pet.state = 'eat'; pet.timer = 1.6; pet.speed = 0;
            hearts(3);
            break;
          }
        }
      }

      /* 动画量 */
      var walkAmt = Math.min(1, pet.speed / 2.7);
      pet.phase += dt * (3.4 + pet.speed * 2.6);
      var swing = Math.sin(pet.phase) * 0.5 * walkAmt;
      var bob = Math.abs(Math.sin(pet.phase)) * 0.045 * walkAmt;
      var sitAmt = pet.state === 'sit' || pet.state === 'sleep' || pet.state === 'eat' ? 1 : 0;
      pet.sitAmt += (sitAmt - pet.sitAmt) * Math.min(1, dt * 6);
      var headTarget = pet.state === 'eat' ? 0.55 : pet.state === 'sleep' ? 0.42 : pet.state === 'sit' ? 0.12 : 0;
      pet.headDown += (headTarget - pet.headDown) * Math.min(1, dt * 5);
      pet.tailPhase += dt * (pet.state === 'happy' || pet.happyT > 0 ? 13 : 3 + walkAmt * 4);
      var tailSwing = Math.sin(pet.tailPhase) * (0.18 + walkAmt * 0.18 + (pet.happyT > 0 ? 0.2 : 0));

      var bodyY = -0.10 * pet.sitAmt;
      var rootM = mmul(tmpRoot, mt(pet.x, (bob + bodyY) * PET_SCALE, pet.z), mmul(tmpScl, mry(pet.yaw), mscl(PET_SCALE)));

      /* 各部件矩阵 */
      var legA = ['legFL', 'legFR', 'legBL', 'legBR'];
      var angles = { legFL: swing, legBR: swing, legFR: -swing, legBL: -swing };
      parts.forEach(function (p) {
        var m = mmul(p.mat, rootM, mt(p.pivot[0], p.pivot[1], p.pivot[2]));
        var rot = null;
        if (angles[p.name] != null) rot = mrx(angles[p.name + ''] || 0);
        if (p.name === 'head') rot = mrx(pet.headDown * 0.9);
        if (p.name === 'tail') rot = mrz(tailSwing);
        if (p.name === 'legBL' || p.name === 'legBR') {
          /* 后腿在前腿基础上稍作弯曲 */
          rot = mrx(angles[p.name] * 0.85);
        }
        if (rot) mmul(m, m, rot);
      });

      /* 玩家各部件矩阵 */
      var hWalk = Math.min(1, player.speed / 2.2);
      var hLeg = Math.sin(player.phase) * 0.62 * hWalk;
      var hArm = -Math.sin(player.phase) * 0.44 * hWalk;
      var hBob = Math.abs(Math.sin(player.phase * 2)) * 0.028 * hWalk;
      var hRoot = mmul(tmpScl, mt(player.x, hBob, player.z), mry(player.yaw));
      hParts.forEach(function (p) {
        var m = mmul(p.mat, hRoot, mt(p.pivot[0], p.pivot[1], p.pivot[2]));
        if (p.name === 'legL') mmul(m, m, mrx(hLeg));
        if (p.name === 'legR') mmul(m, m, mrx(-hLeg));
        if (p.name === 'armL') mmul(m, m, mrx(hArm));
        if (p.name === 'armR') mmul(m, m, mrx(-hArm));
        if (p.name === 'head') mmul(m, m, mrx(Math.sin(player.phase) * 0.03));
      });

      /* 绘制 */
      var aspect = canvas.width / Math.max(1, canvas.height);
      proj = mpersp((38 * Math.PI) / 180, aspect, 0.1, 140);
      var eye = cameraEye();
      view = mlook(eye, cam.smooth, [0, 1, 0]);
      var lv = [
        view[0] * LIGHT[0] + view[4] * LIGHT[1] + view[8] * LIGHT[2],
        view[1] * LIGHT[0] + view[5] * LIGHT[1] + view[9] * LIGHT[2],
        view[2] * LIGHT[0] + view[6] * LIGHT[1] + view[10] * LIGHT[2]
      ];

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);

      gl.uniformMatrix4fv(U.proj, false, proj);
      gl.uniformMatrix4fv(U.view, false, view);
      gl.uniform3fv(U.light, lv);
      gl.uniform3fv(U.fog, FOG);
      gl.uniform1f(U.flat, 0);
      gl.uniform1f(U.alpha, 1);

      /* 地面与道具 */
      gl.uniformMatrix4fv(U.model, false, IDENT);
      bindDraw(yard);

      /* 宠物：真实照片模式下隐藏程序化网格，由透明照片接管显示 */
      var photoOn = photoEl && !photoEl.hidden && photoEl.complete && photoEl.naturalWidth > 0;
      if (!photoOn) parts.forEach(function (p) {
        gl.uniformMatrix4fv(U.model, false, p.mat);
        bindDraw(p.buf);
      });

      /* 玩家 */
      hParts.forEach(function (p) {
        gl.uniformMatrix4fv(U.model, false, p.mat);
        bindDraw(p.buf);
      });

      /* 球 / 零食 */
      if (ball.alive) {
        gl.uniformMatrix4fv(U.model, false, mt(ball.x, ball.y, ball.z));
        bindDraw(ballBuf);
      }
      treats.forEach(function (tr) {
        gl.uniformMatrix4fv(U.model, false, mt(tr.x, 0.1, tr.z));
        bindDraw(treatBuf);
      });

      /* 影子 */
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(U.flat, 1);
      gl.uniform3fv(U.flatColor, [0.13, 0.18, 0.12]);
      var shadow = function (x, z, r, a) {
        gl.uniform1f(U.alpha, a);
        gl.uniformMatrix4fv(U.model, false, mscale(mt(x, 0.018, z), r, 1, r * 0.72));
        bindDraw(shadowBuf);
      };
      shadow(pet.x, pet.z, 0.46 * k * PET_SCALE, 0.12);
      shadow(pet.x, pet.z, 0.33 * k * PET_SCALE, 0.13);
      shadow(pet.x, pet.z, 0.21 * k * PET_SCALE, 0.14);
      shadow(player.x, player.z, 0.34, 0.12);
      shadow(player.x, player.z, 0.22, 0.13);
      if (ball.alive) shadow(ball.x, ball.z, 0.19, 0.17);
      treats.forEach(function (tr) { shadow(tr.x, tr.z, 0.1, 0.15); });

      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.uniform1f(U.flat, 0);

      projectPet();
      updatePhotoPet(bob);
      setStatus(statusOf());
    }

    var IDENT = mid();
    var tmpRoot = mid();
    var tmpScl = mid();
    function mscl(v) { return new Float32Array([v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0, 0, 0, 0, 1]); }
    function mscale(m, sx, sy, sz) {
      var o = new Float32Array(m);
      o[0] *= sx; o[1] *= sx; o[2] *= sx;
      o[4] *= sy; o[5] *= sy; o[6] *= sy;
      o[8] *= sz; o[9] *= sz; o[10] *= sz;
      return o;
    }

    resize();
    raf = requestAnimationFrame(frame);

    function callOver() {
      var ang = Math.atan2(pet.x - player.x, pet.z - player.z);
      goTo(player.x + Math.sin(ang) * 1.1, player.z + Math.cos(ang) * 1.1, 'come');
      pet.happyT = 0.8;
      stats.call += 1;
    }
    return {
      setPlaying: function (v) { playing = !!v; },
      setMode: function (m) { mode = m; },
      setMove: function (x, y) { move.x = Math.max(-1, Math.min(1, x || 0)); move.y = Math.max(-1, Math.min(1, y || 0)); },
      getMode: function () { return mode; },
      petIt: petIt,
      giveTreat: giveTreat,
      callOver: callOver,
      throwBall: function (x, z) { return throwBallTo(x, z); },
      stats: function () { return stats; },
      destroy: function () {
        disposed = true;
        cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        window.removeEventListener('resize', resize);
        window.removeEventListener('keydown', kd);
        window.removeEventListener('keyup', ku);
        window.removeEventListener('blur', kb);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('wheel', onWheel);
        var ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      }
    };
  }

  /* =========================================================
     公共草地：一片空间，多位访客
     ========================================================= */
  var PARK = {
    cols: [-15, -10, -5, 0, 5, 10],
    rows: { A: [-17, -12], B: [-5, 0], C: [7, 12] },
    spawn: [-8, 14.5],
    minX: -19.5, maxX: 17.5, minZ: -19.5, maxZ: 18.5,
    pond: { x: 14, z: 9, r: 3.1 }
  };

  function parkPos(sec, n) {
    var i = (n - 1) % 6, j = Math.floor((n - 1) / 6);
    return { x: PARK.cols[i], z: PARK.rows[sec][j] };
  }

  var PEER_NAMES = ['小满', '阿宁', '周周', '毛毛爸', '阿默', '豆花', '木木', '阿吉'];
  var PEER_PALETTES = [
    { top: '#C2916F', bottom: '#5A5148' },
    { top: '#7D8FB0', bottom: '#3F4A5C' },
    { top: '#B08BA8', bottom: '#4A4152' },
    { top: '#C9A44E', bottom: '#4A4A3C' }
  ];

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h;
  }

  function buildPark(state) {
    var g = new G();

    /* 草地 */
    var N = 12, S = 44;
    for (var i = 0; i < N; i++) {
      for (var j = 0; j < N; j++) {
        var x0 = -S + (2 * S * i) / N, x1 = -S + (2 * S * (i + 1)) / N;
        var z0 = -S + (2 * S * j) / N, z1 = -S + (2 * S * (j + 1)) / N;
        var col = ['#A6C98C', '#A1C588', '#ABCE92', '#A3C78A', '#9FC287'][(i * 3 + j * 5) % 5];
        g.quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], col);
      }
    }

    /* 两条横穿的小路 */
    [[-8.4, -6.2], [3.2, 5.4]].forEach(function (p) {
      g.quad([-22, 0.012, p[1]], [16, 0.012, p[1]], [16, 0.012, p[0]], [-22, 0.012, p[0]], '#E6DBBC');
    });

    /* 池塘 */
    disc(g, PARK.pond.x, 0.02, PARK.pond.z, PARK.pond.r, '#C9DFD6', 26, true);
    disc(g, PARK.pond.x, 0.03, PARK.pond.z, PARK.pond.r - 0.35, '#B7D5D0', 26, true);
    disc(g, PARK.pond.x - 0.6, 0.04, PARK.pond.z - 0.4, 0.9, '#AECFCB', 16, true);

    /* 树 */
    function tree(x, z, s) {
      cylinder(g, x, 0, z, 0.18 * s, 1.7 * s, '#B39A72', 8);
      var cy = 1.7 * s;
      discGeoSphere(g, x, cy + 0.6 * s, z, 1.15 * s, '#8FB878', 9, 6);
      discGeoSphere(g, x - 0.55 * s, cy + 0.35 * s, z + 0.2 * s, 0.75 * s, '#93BA7C', 8, 6);
      discGeoSphere(g, x + 0.55 * s, cy + 0.45 * s, z - 0.15 * s, 0.7 * s, '#86B170', 8, 6);
    }
    [[-19, -14], [-19, -4], [-19, 6], [-19, 16], [15, -14], [15, -4], [16, 15],
    [-12, -9.5], [8, -9.5], [-13, 4.3], [6, 4.3], [-15, 17.8], [14, 17.8]].forEach(function (t) {
      tree(t[0], t[1], 1);
    });

    /* 长椅 */
    function bench(x, z) {
      box(g, x, 0.42, z, 1.6, 0.09, 0.5, '#C9A47A');
      box(g, x, 0.8, z - 0.22, 1.6, 0.36, 0.09, '#C9A47A');
      box(g, x - 0.6, 0, z, 0.1, 0.42, 0.45, '#A98660');
      box(g, x + 0.6, 0, z, 0.1, 0.42, 0.45, '#A98660');
    }
    bench(-8, -6.9);
    bench(4, 4.1);

    /* 小屋 / 空地 */
    ['A', 'B', 'C'].forEach(function (sec) {
      for (var n = 1; n <= 12; n++) {
        var p = parkPos(sec, n);
        var key = sec + '-' + String(n).padStart(2, '0');
        var info = state[key];
        if (info) {
          var roof = info.coat ? String(info.coat) : '#D08A6E';
          box(g, p.x, 0, p.z, 2.9, 1.85, 2.3, '#FBF5E4');
          pyramid(g, p.x, 1.85, p.z, 3.5, 2.9, 0.95, roof);
          box(g, p.x, 0, p.z + 1.16, 0.85, 1.25, 0.08, '#B87E5A');
          box(g, p.x - 1.0, 0.95, p.z + 1.17, 0.52, 0.52, 0.06, '#CFE0DA');
          box(g, p.x + 1.0, 0.95, p.z + 1.17, 0.52, 0.52, 0.06, '#CFE0DA');
          box(g, p.x + 1.35, 0, p.z + 1.3, 0.06, 0.66, 0.06, '#B08D66');
          box(g, p.x + 1.35, 0.6, p.z + 1.3, 0.5, 0.26, 0.05, '#F2E7CE');
        } else {
          disc(g, p.x, 0.014, p.z, 1.4, '#B9D3A3', 14, true);
          cylinder(g, p.x - 0.55, 0, p.z + 0.35, 0.05, 0.5, '#C8B48C', 5);
          discGeoSphere(g, p.x + 0.5, 0.18, p.z - 0.3, 0.28, '#9CC486', 7, 5);
          discGeoSphere(g, p.x + 0.78, 0.13, p.z - 0.16, 0.19, '#A8CE93', 6, 4);
        }
      }
    });

    return g.done();
  }

  function createPark(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false })
      || canvas.getContext('experimental-webgl');
    if (!gl) return null;

    var prog = gl.createProgram();
    var vs = compile(gl, gl.VERTEX_SHADER, VS), fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var A = {
      pos: gl.getAttribLocation(prog, 'aPos'),
      nor: gl.getAttribLocation(prog, 'aNor'),
      col: gl.getAttribLocation(prog, 'aCol')
    };
    var U = {
      proj: gl.getUniformLocation(prog, 'uProj'),
      view: gl.getUniformLocation(prog, 'uView'),
      model: gl.getUniformLocation(prog, 'uModel'),
      light: gl.getUniformLocation(prog, 'uLight'),
      fog: gl.getUniformLocation(prog, 'uFog'),
      flat: gl.getUniformLocation(prog, 'uFlat'),
      flatColor: gl.getUniformLocation(prog, 'uFlatColor'),
      alpha: gl.getUniformLocation(prog, 'uAlpha')
    };

    var FOG = hex('#E8F1E2');
    var LIGHT = (function () { var v = [-0.45, 1, 0.55], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
    var IDENT = mid();
    var IDENT2 = mid();
    var tmpScl = mid();
    function mscl(v) { return new Float32Array([v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0, 0, 0, 0, 1]); }

    function upload(geo) {
      var o = { bp: gl.createBuffer(), bn: gl.createBuffer(), bc: gl.createBuffer(), n: geo.count };
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bp); gl.bufferData(gl.ARRAY_BUFFER, geo.pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bn); gl.bufferData(gl.ARRAY_BUFFER, geo.nor, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bc); gl.bufferData(gl.ARRAY_BUFFER, geo.col, gl.STATIC_DRAW);
      return o;
    }
    function bindDraw(o) {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bp);
      gl.enableVertexAttribArray(A.pos); gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bn);
      gl.enableVertexAttribArray(A.nor); gl.vertexAttribPointer(A.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, o.bc);
      gl.enableVertexAttribArray(A.col); gl.vertexAttribPointer(A.col, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, o.n);
    }

    var houses = (opts.houses || []).map(function (h) {
      var sec = String(h.plot).charAt(0);
      var n = parseInt(String(h.plot).slice(2), 10) || 1;
      var p = parkPos(sec, n);
      return { plot: h.plot, name: h.name, id: h.id, coat: h.coat, species: h.species, x: p.x, z: p.z };
    });
    var state = {};
    houses.forEach(function (h) { state[h.plot] = h; });

    var yardBuf = upload(buildPark(state));

    var SHADOW = (function () { var g = new G(); disc(g, 0, 0, 0, 1, '#000', 20, true); return g.done(); })();
    var shadowBuf = upload(SHADOW);

    /* 玩家 / 访客的模型（几套配色） */
    function partsOf(pal) {
      return buildHumanParts(pal).parts.map(function (p) {
        return { name: p.name, pivot: p.pivot, buf: upload(p.geo), mat: mid() };
      });
    }
    var playerParts = partsOf(null);
    var peerCache = {};

    /* ---------------- 跟着你的宠物 ---------------- */
    var PET_SCALE = 0.68;
    var petCache = {};

    function petPartsFor(model) {
      var sig = [model.species, model.coat, model.pattern, model.body, model.collar, model.collarColor].join('|');
      if (!petCache[sig]) {
        var b = P3.buildParts(model);
        petCache[sig] = {
          sig: sig,
          k: b.scale,
          parts: b.parts.map(function (p) {
            return { name: p.name, pivot: p.pivotScaled, buf: upload(p.geo), mat: mid() };
          })
        };
      }
      return petCache[sig];
    }

    function makePet(model, x, z) {
      var b = petPartsFor(model || P3.DEFAULT_MODEL);
      return {
        sig: b.sig, parts: b.parts, k: b.k,
        x: x, z: z, yaw: 0, phase: 0, speed: 0,
        cmd: 'follow', timer: 0, sitAmt: 0, tailPhase: 0
      };
    }

    var petModel = opts.petModel || P3.DEFAULT_MODEL;
    var myPet = makePet(petModel, PARK.spawn[0] + 1.4, PARK.spawn[1] + 1.4);

    function movePet(p, tx, tz, speed, dt) {
      var dx = tx - p.x, dz = tz - p.z;
      var d = Math.hypot(dx, dz);
      if (d < 0.3) { p.speed = 0; return true; }
      var want = Math.atan2(dx, dz);
      var diff = ((want - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      p.yaw += diff * Math.min(1, dt * 9);
      var step = Math.min(d, speed * dt);
      p.x += Math.sin(p.yaw) * step;
      p.z += Math.cos(p.yaw) * step;
      p.speed = speed;
      return false;
    }

    function updatePet(p, ox, oz, oyaw, dt) {
      p.tailPhase += dt * 4.5;
      var wantSit = p.cmd === 'sit' ? 1 : 0;
      p.sitAmt += (wantSit - p.sitAmt) * Math.min(1, dt * 6);

      if (p.cmd === 'sit') { p.speed = 0; return; }

      if (p.cmd === 'spin') {
        p.yaw += dt * 9;
        p.timer -= dt;
        p.speed = 0;
        if (p.timer <= 0) { p.cmd = 'follow'; p.yaw = p.yaw % (Math.PI * 2); }
        return;
      }

      if (p.cmd === 'come') {
        if (Math.hypot(p.x - ox, p.z - oz) < 1.25) { p.cmd = 'sit'; p.speed = 0; return; }
        movePet(p, ox, oz, 2.9, dt);
        p.phase += dt * 9;
        return;
      }

      /* 跟随：待在主人侧后方 */
      var bx = ox + Math.cos(oyaw) * 1.05 + Math.sin(oyaw) * 1.0;
      var bz = oz - Math.sin(oyaw) * 1.05 + Math.cos(oyaw) * 1.0;
      var d = Math.hypot(p.x - bx, p.z - bz);
      if (d > 0.55) {
        var far = d > 4.5;
        movePet(p, bx, bz, far ? 3.3 : 1.95, dt);
        p.phase += dt * (far ? 9.5 : 5.8);
      } else {
        p.speed = 0;
        var dy = ((oyaw - p.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        p.yaw += dy * Math.min(1, dt * 2.4);
      }
    }

    function posePet(p) {
      var walkAmt = Math.min(1, p.speed / 2.6) * (1 - p.sitAmt);
      var swing = Math.sin(p.phase) * 0.5 * walkAmt;
      var bob = Math.abs(Math.sin(p.phase)) * 0.045 * walkAmt;
      var bodyY = -0.10 * p.sitAmt;
      var root = mmul(tmpScl, mt(p.x, (bob + bodyY) * PET_SCALE, p.z), mmul(IDENT2, mry(p.yaw), mscl(PET_SCALE)));
      var angles = { legFL: swing, legBR: swing, legFR: -swing, legBL: -swing };
      p.parts.forEach(function (pt) {
        var m = mmul(pt.mat, root, mt(pt.pivot[0], pt.pivot[1], pt.pivot[2]));
        if (angles[pt.name] != null) mmul(m, m, mrx(angles[pt.name]));
        if (pt.name === 'head') mmul(m, m, mrx(p.sitAmt * 0.3));
        if (pt.name === 'tail') mmul(m, m, mrz(Math.sin(p.tailPhase) * (0.25 + walkAmt * 0.3)));
      });
    }

    var player = { x: PARK.spawn[0] + (Math.random() - 0.5) * 5, z: PARK.spawn[1] + (Math.random() - 0.5) * 3.4, yaw: Math.PI, speed: 0, phase: 0 };
    myPet.x = player.x - 1.25;
    myPet.z = player.z - 0.35;
    var cam = { yaw: 0.0, pitch: 0.3, dist: 4.6, smooth: [player.x, 1.15, player.z] };
    var keys = Object.create(null);
    var move = { x: 0, y: 0 };
    var disposed = false;
    var visible = true;

    /* 邻近小屋 */
    var near = null;

    /* 其他访客 */
    var myId = 'u' + Math.random().toString(36).slice(2, 8);
    var myName = PEER_NAMES[hashStr(myId) % PEER_NAMES.length];
    var peers = new Map();
    var ch = null;
    try { ch = ('BroadcastChannel' in window) ? new BroadcastChannel('windmillpark.presence') : null; } catch (e) { ch = null; }
    var lastSent = 0;

    function sendPresence(kind) {
      if (!ch) return;
      try {
        ch.postMessage({
          type: kind || 'pos', id: myId, name: myName,
          x: Math.round(player.x * 100) / 100,
          z: Math.round(player.z * 100) / 100,
          yaw: Math.round(player.yaw * 100) / 100,
          pet: petModel,
          t: Date.now()
        });
      } catch (e) { /* ignore */ }
    }
    if (ch) {
      ch.onmessage = function (ev) {
        var m = ev.data;
        if (!m || m.id === myId) return;
        if (m.type === 'bye') { peers.delete(m.id); return; }
        var p = peers.get(m.id);
        if (!p) {
          p = { id: m.id, name: m.name, x: m.x, z: m.z, yaw: m.yaw, tx: m.x, tz: m.z, seen: Date.now(), pal: null };
          peers.set(m.id, p);
        }
        p.name = m.name;
        p.tx = m.x; p.tz = m.z; p.yaw = m.yaw;
        p.seen = Date.now();
        if (m.pet) {
          var sig = [m.pet.species, m.pet.coat, m.pet.pattern, m.pet.body, m.pet.collar, m.pet.collarColor].join('|');
          if (!p.pet || p.petSig !== sig) {
            p.pet = makePet(m.pet, m.x + 1.1, m.z + 1.1);
            p.petSig = sig;
          }
        }
      };
      window.addEventListener('beforeunload', function () { sendPresence('bye'); });
      sendPresence('pos');
      var presTimer = setInterval(function () { sendPresence('pos'); }, 500);
    }

    function peerParts(p) {
      var idx = hashStr(p.id) % PEER_PALETTES.length;
      if (!peerCache[idx]) {
        var base = Object.assign({}, AVATAR, PEER_PALETTES[idx]);
        peerCache[idx] = partsOf(base);
      }
      return peerCache[idx];
    }

    /* 输入 */
    function blocked(x, z) {
      if (x < PARK.minX || x > PARK.maxX || z < PARK.minZ || z > PARK.maxZ) return true;
      if (Math.hypot(x - PARK.pond.x, z - PARK.pond.z) < PARK.pond.r * 0.92) return true;
      ['A', 'B', 'C'].forEach(function (s) {
        for (var n = 1; n <= 12; n++) {
          var q = parkPos(s, n);
          if (Math.abs(x - q.x) < 1.75 && Math.abs(z - q.z) < 1.5) { /* 房子可穿过门口，简化为不挡 */ }
        }
      });
      return false;
    }

    function updatePlayer(dt) {
      var f = (keys['w'] || keys['arrowup'] ? 1 : 0) - (keys['s'] || keys['arrowdown'] ? 1 : 0) + move.y;
      var s = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0) + move.x;
      var len = Math.hypot(f, s);
      if (len > 1) { f /= len; s /= len; len = 1; }
      if (len > 0.08) {
        var fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
        var rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
        var dx = fx * f + rx * s, dz = fz * f + rz * s;
        var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        var want = Math.atan2(dx, dz);
        var diff = ((want - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        player.yaw += diff * Math.min(1, dt * 12);
        var sp = (keys['shift'] ? 3.4 : 1.8) * len;
        var nx = player.x + dx * sp * dt, nz = player.z + dz * sp * dt;
        if (!blocked(nx, nz)) { player.x = nx; player.z = nz; }
        else if (!blocked(nx, player.z)) player.x = nx;
        else if (!blocked(player.x, nz)) player.z = nz;
        player.speed = sp;
        player.phase += dt * sp * 3.4;
      } else {
        player.speed = 0;
        player.phase += dt * 1.2;
      }
    }

    function onKey(e, down) {
      var k = (e.key || '').toLowerCase();
      if (k === 'shift') { keys['shift'] = down; return; }
      if (k === 'e') {
        if (down && near) { e.preventDefault(); if (opts.onEnter) opts.onEnter(near); }
        return;
      }
      var cmdMap = { '1': 'come', '2': 'sit', '3': 'follow', '4': 'spin', '5': 'pet' };
      if (cmdMap[k]) {
        if (down) { e.preventDefault(); doCommand(cmdMap[k]); }
        return;
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) < 0) return;
      keys[k] = down;
      e.preventDefault();
    }
    function kd(e) { onKey(e, true); }
    function ku(e) { onKey(e, false); }
    function kb() { keys = Object.create(null); }
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', kb);

    /* 相机 */
    function cameraEye() {
      var cp = Math.cos(cam.pitch);
      return [
        cam.smooth[0] + Math.sin(cam.yaw) * cp * cam.dist,
        cam.smooth[1] + Math.sin(cam.pitch) * cam.dist,
        cam.smooth[2] + Math.cos(cam.yaw) * cp * cam.dist
      ];
    }

    var pointers = new Map();
    var drag = { moved: 0, t: 0 };
    var pinch = { start: 0, dist: 0 };

    function onDown(e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag.moved = 0; drag.t = Date.now();
        try { canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        canvas.style.cursor = 'grabbing';
      } else if (pointers.size === 2) {
        var p = Array.from(pointers.values());
        pinch.start = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        pinch.dist = cam.dist;
      }
    }
    function onMove(e) {
      if (!pointers.has(e.pointerId)) return;
      var prev = pointers.get(e.pointerId);
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        drag.moved += Math.abs(dx) + Math.abs(dy);
        cam.yaw -= dx * 0.006;
        cam.pitch = Math.max(0.06, Math.min(1.15, cam.pitch + dy * 0.004));
      } else if (pointers.size === 2) {
        var p = Array.from(pointers.values());
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (pinch.start > 0) cam.dist = Math.max(2.8, Math.min(12, pinch.dist * (pinch.start / Math.max(1, d))));
      }
    }
    function onUp(e) {
      pointers.delete(e.pointerId);
      canvas.style.cursor = 'grab';
      pinch.start = 0;
    }
    function onWheel(e) {
      e.preventDefault();
      cam.dist = Math.max(2.8, Math.min(12, cam.dist * (1 + e.deltaY * 0.0011)));
    }
    function onClick(e) {
      if (drag.moved > 8) return;
      var r = canvas.getBoundingClientRect();
      var ps = project(myPet.x, 0.8, myPet.z);
      if (ps && Math.hypot(e.clientX - r.left - ps.x, e.clientY - r.top - ps.y) < 72) {
        doCommand('pet');
        return;
      }
      if (near && opts.onEnter) opts.onEnter(near);
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', function (e) { onUp(e); onClick(e); });
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(resize); ro.observe(canvas.parentElement || canvas); }
    window.addEventListener('resize', resize);
    var io = null;
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(function (es) { es.forEach(function (en) { visible = en.isIntersecting; }); }, { threshold: 0 });
      io.observe(canvas);
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      var h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
    }

    /* 屏幕投影 */
    var proj = null, view = null;
    function project(x, y, z) {
      if (!proj || !view) return null;
      var m = view;
      var vx = m[0] * x + m[4] * y + m[8] * z + m[12];
      var vy = m[1] * x + m[5] * y + m[9] * z + m[13];
      var vz = m[2] * x + m[6] * y + m[10] * z + m[14];
      var vw = m[3] * x + m[7] * y + m[11] * z + m[15];
      var p = proj;
      var cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12];
      var cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13];
      var cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
      if (cw <= 0.01) return null;
      var r = canvas.getBoundingClientRect();
      return { x: (cx / cw * 0.5 + 0.5) * r.width, y: (-cy / cw * 0.5 + 0.5) * r.height, z: cw };
    }

    /* DOM 标签 */
    var labelHost = opts.labels || null;
    var fxEl = opts.fx || null;

    function heartsAt(x, z, n) {
      if (!fxEl) return;
      var p = project(x, 0.7, z);
      if (!p) return;
      for (var i = 0; i < n; i++) {
        var s = document.createElement('span');
        s.className = 'play-heart';
        s.textContent = '❤';
        s.style.left = (p.x + (Math.random() - 0.5) * 54) + 'px';
        s.style.top = (p.y - 12 + (Math.random() - 0.5) * 26) + 'px';
        s.style.setProperty('--dx', ((Math.random() - 0.5) * 54).toFixed(0) + 'px');
        s.style.setProperty('--rot', ((Math.random() - 0.5) * 34).toFixed(0) + 'deg');
        s.style.animationDelay = (i * 0.07) + 's';
        fxEl.appendChild(s);
        (function (el) { setTimeout(function () { el.remove(); }, 2100); })(s);
      }
    }

    function doCommand(name) {
      if (!myPet) return;
      if (name === 'come') { myPet.cmd = 'come'; }
      else if (name === 'sit') { myPet.cmd = 'sit'; }
      else if (name === 'follow') { myPet.cmd = 'follow'; }
      else if (name === 'spin') { myPet.cmd = 'spin'; myPet.timer = 1.15; myPet.speed = 0; heartsAt(myPet.x, myPet.z, 3); }
      else if (name === 'pet') { myPet.cmd = 'sit'; heartsAt(myPet.x, myPet.z, 6); }
      if (opts.onCommand) opts.onCommand(name);
    }
    var houseEls = {};
    function getHouseLabel(key) {
      if (!labelHost) return null;
      if (!houseEls[key]) {
        var el = document.createElement('div');
        el.className = 'park-tag';
        labelHost.appendChild(el);
        houseEls[key] = el;
      }
      return houseEls[key];
    }
    var peerEls = {};

    function updateLabels() {
      if (!labelHost) return;
      var shown = 0;
      var list = [];
      houses.forEach(function (h) {
        var d = Math.hypot(h.x - player.x, h.z - player.z);
        if (d < 16) list.push({ h: h, d: d });
      });
      list.slice(0, 7).forEach(function (it) {
        var el = getHouseLabel(it.h.plot);
        if (!el) return;
        var p = project(it.h.x, 2.9, it.h.z);
        if (!p) { el.style.display = 'none'; return; }
        el.style.display = 'block';
        el.style.transform = 'translate(' + p.x.toFixed(0) + 'px,' + p.y.toFixed(0) + 'px) translate(-50%,-100%)';
        el.innerHTML = '<b>' + it.h.name + '</b><span>' + it.h.plot + '</span>';
        el.style.opacity = Math.max(0.35, 1 - it.d / 15);
        shown++;
      });
      Object.keys(houseEls).forEach(function (k) {
        var used = list.slice(0, 7).some(function (it) { return it.h.plot === k; });
        if (!used) houseEls[k].style.display = 'none';
      });
      /* 访客名字 */
      Object.keys(peerEls).forEach(function (id) {
        if (!peers.has(id)) { peerEls[id].remove(); delete peerEls[id]; }
      });
      peers.forEach(function (p2) {
        if (!peerEls[p2.id]) {
          var el = document.createElement('div');
          el.className = 'park-tag park-tag--peer';
          labelHost.appendChild(el);
          peerEls[p2.id] = el;
        }
        var el2 = peerEls[p2.id];
        var pp = project(p2.x, 2.0, p2.z);
        if (!pp) { el2.style.display = 'none'; return; }
        el2.style.display = 'block';
        el2.style.transform = 'translate(' + pp.x.toFixed(0) + 'px,' + pp.y.toFixed(0) + 'px) translate(-50%,-100%)';
        el2.innerHTML = '<b>' + p2.name + '</b>';
      });
    }

    /* 每帧 */
    var last = 0, raf = 0;
    var tmpMat = mid();

    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (disposed) return;
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      if (!visible) return;

      updatePlayer(dt);

      var lerp = 1 - Math.pow(0.0015, dt);
      cam.smooth[0] += (player.x - cam.smooth[0]) * lerp;
      cam.smooth[1] += (1.2 - cam.smooth[1]) * lerp;
      cam.smooth[2] += (player.z - cam.smooth[2]) * lerp;

      /* 最近的、有人住的小屋 */
      var best = null, bestD = 3.2;
      houses.forEach(function (h) {
        var d = Math.hypot(h.x - player.x, h.z - player.z);
        if (d < bestD) { bestD = d; best = h; }
      });
      if ((best && (!near || near.plot !== best.plot)) || (!best && near)) {
        near = best || null;
        if (opts.onNear) opts.onNear(near);
      }

      /* 访客插值 + 超时清理 */
      var now = Date.now();
      peers.forEach(function (p2, id) {
        p2.x += (p2.tx - p2.x) * Math.min(1, dt * 8);
        p2.z += (p2.tz - p2.z) * Math.min(1, dt * 8);
        if (now - p2.seen > 3200) peers.delete(id);
      });
      /* 位置广播放在定时器里：后台标签页的 rAF 会被暂停 */

      /* 玩家矩阵 */
      var hWalk = Math.min(1, player.speed / 2.2);
      var hLeg = Math.sin(player.phase) * 0.62 * hWalk;
      var hArm = -Math.sin(player.phase) * 0.44 * hWalk;
      var hBob = Math.abs(Math.sin(player.phase * 2)) * 0.028 * hWalk;
      var rootM = mmul(tmpMat, mt(player.x, hBob, player.z), mry(player.yaw));
      playerParts.forEach(function (p) {
        var m = mmul(p.mat, rootM, mt(p.pivot[0], p.pivot[1], p.pivot[2]));
        if (p.name === 'legL') mmul(m, m, mrx(hLeg));
        if (p.name === 'legR') mmul(m, m, mrx(-hLeg));
        if (p.name === 'armL') mmul(m, m, mrx(hArm));
        if (p.name === 'armR') mmul(m, m, mrx(-hArm));
      });

      /* 宠物：跟着每个人 */
      updatePet(myPet, player.x, player.z, player.yaw, dt);
      posePet(myPet);
      peers.forEach(function (p2) {
        if (!p2.pet) return;
        updatePet(p2.pet, p2.x, p2.z, p2.yaw, dt);
        posePet(p2.pet);
      });

      /* 访客矩阵 */
      var peerList = [];
      peers.forEach(function (p2) {
        var pp = peerParts(p2);
        var walk = Math.min(1, Math.hypot(p2.tx - p2.x, p2.tz - p2.z) * 4);
        var ph = (p2.id.length * 7 + now * 0.004) % 6.28;
        var rm = mmul(mid(), mt(p2.x, 0, p2.z), mry(p2.yaw));
        pp.forEach(function (p) {
          var m = mmul(p.mat, rm, mt(p.pivot[0], p.pivot[1], p.pivot[2]));
          if (p.name === 'legL') mmul(m, m, mrx(Math.sin(ph) * 0.5 * walk));
          if (p.name === 'legR') mmul(m, m, mrx(-Math.sin(ph) * 0.5 * walk));
          if (p.name === 'armL') mmul(m, m, mrx(-Math.sin(ph) * 0.35 * walk));
          if (p.name === 'armR') mmul(m, m, mrx(Math.sin(ph) * 0.35 * walk));
        });
        peerList.push({ parts: pp, x: p2.x, z: p2.z });
      });

      /* 绘制 */
      var aspect = canvas.width / Math.max(1, canvas.height);
      proj = mpersp((42 * Math.PI) / 180, aspect, 0.1, 180);
      var eye = cameraEye();
      view = mlook(eye, cam.smooth, [0, 1, 0]);
      var lv = [
        view[0] * LIGHT[0] + view[4] * LIGHT[1] + view[8] * LIGHT[2],
        view[1] * LIGHT[0] + view[5] * LIGHT[1] + view[9] * LIGHT[2],
        view[2] * LIGHT[0] + view[6] * LIGHT[1] + view[10] * LIGHT[2]
      ];

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.uniformMatrix4fv(U.proj, false, proj);
      gl.uniformMatrix4fv(U.view, false, view);
      gl.uniform3fv(U.light, lv);
      gl.uniform3fv(U.fog, FOG);
      gl.uniform1f(U.flat, 0);
      gl.uniform1f(U.alpha, 1);

      gl.uniformMatrix4fv(U.model, false, IDENT);
      bindDraw(yardBuf);

      playerParts.forEach(function (p) { gl.uniformMatrix4fv(U.model, false, p.mat); bindDraw(p.buf); });
      peerList.forEach(function (pr) {
        pr.parts.forEach(function (p) { gl.uniformMatrix4fv(U.model, false, p.mat); bindDraw(p.buf); });
      });

      /* 宠物 */
      myPet.parts.forEach(function (pt) { gl.uniformMatrix4fv(U.model, false, pt.mat); bindDraw(pt.buf); });
      peers.forEach(function (p2) {
        if (!p2.pet) return;
        p2.pet.parts.forEach(function (pt) { gl.uniformMatrix4fv(U.model, false, pt.mat); bindDraw(pt.buf); });
      });

      /* 影子 */
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(U.flat, 1);
      gl.uniform3fv(U.flatColor, [0.13, 0.18, 0.12]);
      function shadow(x, z, r, a) {
        gl.uniform1f(U.alpha, a);
        gl.uniformMatrix4fv(U.model, false, (function () {
          var o = mt(x, 0.018, z); o[0] *= r; o[1] *= r; o[2] *= r; o[8] *= r; o[9] *= r; o[10] *= r;
          return o;
        })());
        bindDraw(shadowBuf);
      }
      shadow(player.x, player.z, 0.34, 0.12);
      shadow(player.x, player.z, 0.22, 0.13);
      peerList.forEach(function (pr) { shadow(pr.x, pr.z, 0.34, 0.11); });
      shadow(myPet.x, myPet.z, 0.46 * myPet.k * PET_SCALE, 0.12);
      shadow(myPet.x, myPet.z, 0.3 * myPet.k * PET_SCALE, 0.13);
      peers.forEach(function (p2) {
        if (p2.pet) shadow(p2.pet.x, p2.pet.z, 0.46 * p2.pet.k * PET_SCALE, 0.11);
      });
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.uniform1f(U.flat, 0);

      updateLabels();
    }

    resize();
    raf = requestAnimationFrame(frame);

    return {
      setMove: function (x, y) { move.x = Math.max(-1, Math.min(1, x || 0)); move.y = Math.max(-1, Math.min(1, y || 0)); },
      command: doCommand,
      setPet: function (model) {
        petModel = model || P3.DEFAULT_MODEL;
        myPet = makePet(petModel, player.x + 1.1, player.z + 1.1);
        sendPresence('pos');
      },
      count: function () { return peers.size; },
      myName: function () { return myName; },
      nearHouse: function () { return near; },
      teleport: function () { player.x = PARK.spawn[0]; player.z = PARK.spawn[1]; },
      destroy: function () {
        disposed = true;
        cancelAnimationFrame(raf);
        if (presTimer) clearInterval(presTimer);
        if (ch) { sendPresence('bye'); try { ch.close(); } catch (e) { /* ignore */ } }
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        window.removeEventListener('resize', resize);
        window.removeEventListener('keydown', kd);
        window.removeEventListener('keyup', ku);
        window.removeEventListener('blur', kb);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('wheel', onWheel);
        var ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      }
    };
  }

  window.Garden3D = {
    create: create,
    createPark: createPark,
    PARK: PARK,
    parkPos: parkPos,
    supported: function () { return !!(window.Pet3D && window.Pet3D.supported()); }
  };
})();
