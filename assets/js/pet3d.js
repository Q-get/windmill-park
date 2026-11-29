/* =========================================================
   pet3d.js — 宠物纪念雕像（无依赖 WebGL 渲染器）
   低多边形 · 平面着色 · 逐面配色（毛色 / 花纹 / 项圈）
   window.Pet3D
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- 向量 / 矩阵 ---------------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function norm(v) {
    var l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  /** 返回 { m: mat4, right, up, forward, eye } */
  function lookAt(eye, center, up) {
    var f = norm(sub(center, eye));            // forward (+)
    var r = norm(cross(f, up));
    var u = cross(r, f);
    var m = new Float32Array([
      r[0], u[0], -f[0], 0,
      r[1], u[1], -f[1], 0,
      r[2], u[2], -f[2], 0,
      -dot(r, eye), -dot(u, eye), dot(f, eye), 1
    ]);
    return { m: m, right: r, up: u, forward: f, eye: eye };
  }

  function rot3(e, v) {
    var cx = Math.cos(e[0]), sx = Math.sin(e[0]);
    var cy = Math.cos(e[1]), sy = Math.sin(e[1]);
    var cz = Math.cos(e[2]), sz = Math.sin(e[2]);
    var x = v[0], y = v[1], z = v[2];
    // Rx
    var y1 = y * cx - z * sx, z1 = y * sx + z * cx;
    // Ry
    var x1 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    // Rz
    var x2 = x1 * cz - y1 * sz, y2 = x1 * sz + y1 * cz;
    return [x2, y2, z2];
  }

  function rgbOf(hex) {
    var h = String(hex || '#C9A87C').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) n = 0xc9a87c;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function mixHex(a, b, t) {
    var A = rgbOf(a), B = rgbOf(b);
    function f(i) { return Math.round((A[i] + (B[i] - A[i]) * t) * 255).toString(16).padStart(2, '0'); }
    return '#' + f(0) + f(1) + f(2);
  }
  function shadeHex(hex, amt) {
    var c = rgbOf(hex);
    var r = amt >= 0 ? c[0] + (1 - c[0]) * amt : c[0] * (1 + amt);
    var g = amt >= 0 ? c[1] + (1 - c[1]) * amt : c[1] * (1 + amt);
    var b = amt >= 0 ? c[2] + (1 - c[2]) * amt : c[2] * (1 + amt);
    function f(x) { return Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0'); }
    return '#' + f(r) + f(g) + f(b);
  }

  /* ---------------- 几何构建 ---------------- */
  function Geo() { this.p = []; this.n = []; this.c = []; this.k = 1; this.seed = 7; }
  Geo.prototype.rnd = function () {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  };
  Geo.prototype.tri = function (a, b, c, hex) {
    var n = norm(cross(sub(b, a), sub(c, a)));
    var col = rgbOf(hex);
    var j = 0.965 + this.rnd() * 0.07;
    col = [col[0] * j, col[1] * j, col[2] * j];
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(n[0], n[1], n[2], n[0], n[1], n[2], n[0], n[1], n[2]);
    this.c.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]);
  };
  Geo.prototype.finish = function () {
    return {
      pos: new Float32Array(this.p),
      nor: new Float32Array(this.n),
      col: new Float32Array(this.c),
      count: this.p.length / 3
    };
  };

  /** 加一个旋转椭球；paint 回调给每个面返回颜色 */
  function ellipsoid(geo, o, paint) {
    var k = geo.k;
    var c = [o.c[0] * k, o.c[1] * k, o.c[2] * k];
    var r = [o.r[0] * k, o.r[1] * k, o.r[2] * k];
    var e = o.rot || [0, 0, 0];
    var seg = o.seg || 16, rings = o.rings || 10;
    var grid = [];
    for (var j = 0; j <= rings; j++) {
      var phi = (j / rings) * Math.PI;
      for (var i = 0; i <= seg; i++) {
        var th = (i / seg) * Math.PI * 2;
        var v = [Math.sin(phi) * Math.cos(th) * r[0], Math.cos(phi) * r[1], Math.sin(phi) * Math.sin(th) * r[2]];
        v = rot3(e, v);
        grid.push([c[0] + v[0], c[1] + v[1], c[2] + v[2]]);
      }
    }
    function at(i, j) { return grid[j * (seg + 1) + i]; }
    for (var jj = 0; jj < rings; jj++) {
      for (var ii = 0; ii < seg; ii++) {
        var a = at(ii, jj), b = at(ii + 1, jj), cc = at(ii + 1, jj + 1), d = at(ii, jj + 1);
        var quad = [[a, b, cc], [a, cc, d]];
        for (var q = 0; q < 2; q++) {
          var t = quad[q];
          var cen = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
          var nrm = cross(sub(t[1], t[0]), sub(t[2], t[0]));
          var outward = dot(nrm, sub(cen, c)) >= 0;
          var hex = paint(o.zone || 'body', cen, o, outward);
          if (outward) geo.tri(t[0], t[1], t[2], hex);
          else geo.tri(t[0], t[2], t[1], hex);
        }
      }
    }
  }

  /** 圆锥：base 中心，dir 指向尖端 */
  function cone(geo, o, paint) {
    var k = geo.k;
    var base = [o.base[0] * k, o.base[1] * k, o.base[2] * k];
    var dir = norm(o.dir);
    var h = o.h * k, r = o.r * k;
    var apex = add(base, mul(dir, h));
    var up = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    var u = norm(cross(dir, up));
    var v = cross(dir, u);
    var seg = o.seg || 10;
    var ring = [];
    for (var i = 0; i < seg; i++) {
      var th = (i / seg) * Math.PI * 2;
      ring.push(add(base, add(mul(u, Math.cos(th) * r), mul(v, Math.sin(th) * r))));
    }
    for (var j = 0; j < seg; j++) {
      var a = ring[j], b = ring[(j + 1) % seg];
      var cen = [(a[0] + b[0] + apex[0]) / 3, (a[1] + b[1] + apex[1]) / 3, (a[2] + b[2] + apex[2]) / 3];
      var nrm = cross(sub(b, a), sub(apex, a));
      var hex = paint(o.zone || 'ear', cen, o, dot(nrm, sub(cen, base)) >= 0);
      if (dot(nrm, sub(cen, base)) >= 0) geo.tri(a, b, apex, hex);
      else geo.tri(a, apex, b, hex);
    }
    // 底面（封口，防止看穿）
    for (var m = 1; m < seg - 1; m++) {
      geo.tri(ring[0], ring[m + 1], ring[m], paint(o.zone || 'ear', base, o, false));
    }
  }

  /** 圆环（项圈） */
  function torus(geo, o, paint) {
    var k = geo.k;
    var c = [o.c[0] * k, o.c[1] * k, o.c[2] * k];
    var R = o.R * k, r = o.r * k;
    var e = o.rot || [0, 0, 0];
    var seg = o.seg || 26, tube = o.tube || 7;
    var grid = [];
    for (var i = 0; i <= seg; i++) {
      var u = (i / seg) * Math.PI * 2;
      for (var j = 0; j <= tube; j++) {
        var v = (j / tube) * Math.PI * 2;
        var x = (R + r * Math.cos(v)) * Math.cos(u);
        var z = (R + r * Math.cos(v)) * Math.sin(u);
        var y = r * Math.sin(v);
        var p = rot3(e, [x, y, z]);
        grid.push([c[0] + p[0], c[1] + p[1], c[2] + p[2]]);
      }
    }
    function at(i, j) { return grid[i * (tube + 1) + j]; }
    for (var ii = 0; ii < seg; ii++) {
      for (var jj = 0; jj < tube; jj++) {
        var a = at(ii, jj), b = at(ii + 1, jj), cc = at(ii + 1, jj + 1), d = at(ii, jj + 1);
        var cen = [(a[0] + cc[0]) / 2, (a[1] + cc[1]) / 2, (a[2] + cc[2]) / 2];
        var nrm = cross(sub(b, a), sub(cc, a));
        var hex = paint(o.zone || 'collar', cen, o, true);
        if (dot(nrm, sub(cen, c)) >= 0) { geo.tri(a, b, cc, hex); geo.tri(a, cc, d, hex); }
        else { geo.tri(a, cc, b, hex); geo.tri(a, d, cc, hex); }
      }
    }
  }

  /** 沿曲线扫出的锥形管（尾巴） */
  function tube(geo, pts, radii, paint, zone, seg) {
    var k = geo.k;
    seg = seg || 10;
    var rings = [];
    for (var i = 0; i < pts.length; i++) {
      var p = [pts[i][0] * k, pts[i][1] * k, pts[i][2] * k];
      var t = i === 0 ? sub(pts[1], pts[0])
        : i === pts.length - 1 ? sub(pts[i], pts[i - 1])
          : sub(pts[i + 1], pts[i - 1]);
      t = norm([t[0], t[1], t[2]]);
      var up = Math.abs(t[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
      var u = norm(cross(t, up));
      var v = cross(t, u);
      var r = radii[i] * k;
      var ring = [];
      for (var j = 0; j < seg; j++) {
        var a = (j / seg) * Math.PI * 2;
        var ca = Math.cos(a) * r, sa = Math.sin(a) * r;
        ring.push([
          p[0] + u[0] * ca + v[0] * sa,
          p[1] + u[1] * ca + v[1] * sa,
          p[2] + u[2] * ca + v[2] * sa
        ]);
      }
      rings.push({ ring: ring, c: p });
    }
    for (var q = 0; q < rings.length - 1; q++) {
      var A = rings[q], B = rings[q + 1];
      for (var j2 = 0; j2 < seg; j2++) {
        var a1 = A.ring[j2], b1 = A.ring[(j2 + 1) % seg];
        var a2 = B.ring[j2], b2 = B.ring[(j2 + 1) % seg];
        var cen = [(a1[0] + b2[0]) / 2, (a1[1] + b2[1]) / 2, (a1[2] + b2[2]) / 2];
        var nrm = cross(sub(b1, a1), sub(a2, a1));
        var out = dot(nrm, sub(cen, A.c)) >= 0;
        var hex = paint(zone, cen, {}, out);
        if (out) { geo.tri(a1, b1, b2, hex); geo.tri(a1, b2, a2, hex); }
        else { geo.tri(a1, b2, b1, hex); geo.tri(a1, a2, b2, hex); }
      }
    }
    // 封住尾端
    var last = rings[rings.length - 1];
    for (var m = 0; m < seg; m++) {
      geo.tri(last.c, last.ring[m], last.ring[(m + 1) % seg], paint(zone, last.c, {}, true));
    }
  }

  /** 一只猫 / 狗 / 兔 */
  /** 把同一位置的顶点法线平均，得到平滑着色 */
  function weldNormals(geo) {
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
  }

  /**
   * 把模型拆成可动的部件：身体 / 头 / 四条腿 / 尾巴
   * 每个部件的顶点以「枢轴」为原点，方便绕关节旋转。
   */
  function buildPetParts(cfgModel) {
    var cfg = {
      species: cfgModel.species || 'cat',
      coat: cfgModel.coat || '#C9A87C',
      pattern: cfgModel.pattern || 'solid',
      body: cfgModel.body || 'medium',
      collar: cfgModel.collar || 'none',
      collarColor: cfgModel.collarColor || '#C69B97',
      secondary: cfgModel.secondary || ''
    };
    var base = cfg.coat;
    var k = cfg.body === 'small' ? 0.86 : cfg.body === 'large' ? 1.1 : 1;
    var parts = [];
    var cur = null;
    var seedN = 11;

    function use(name, pivot) {
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].name === name) { cur = parts[i].geo; return cur; }
      }
      var g = new Geo();
      g.k = k;
      g.seed = seedN++;
      parts.push({ name: name, pivot: pivot || [0, 0, 0], geo: g });
      cur = g;
      return g;
    }

    var patchC = cfg.secondary || mixHex(base, '#7C8886', 0.66);

    function paint(zone, p, o, outward) {
      if (zone === 'eye') return '#232923';
      if (zone === 'nose') return cfg.species === 'rabbit' ? '#C2837E' : '#37403A';
      if (zone === 'collar') return cfg.collarColor;
      if (zone === 'metal') return '#C9A46A';
      if (zone === 'puff') return shadeHex(base, 0.62);

      var c = base;
      if (cfg.pattern === 'patch') {
        var n = Math.sin(p[0] * 5.1 + 1.2) * Math.cos(p[2] * 4.4 + 0.5) + Math.sin(p[1] * 3.9 + p[2] * 2.1) * 0.55;
        if (n > 0.12) c = patchC;
      } else if (cfg.pattern === 'tabby') {
        var s = Math.sin(p[2] * 15 + Math.sin(p[0] * 6.5) * 1.5 + p[1] * 2.2);
        if (s > 0.32) c = cfg.secondary || shadeHex(base, -0.3);
        else if (s < -0.62) c = shadeHex(base, 0.1);
      } else if (cfg.pattern === 'socks') {
        if (zone === 'paw' || (zone === 'leg' && p[1] < 0.34 * k)) c = shadeHex(base, 0.74);
        else if (zone === 'tail' || zone === 'puff') c = shadeHex(base, 0.58);
        else if (zone === 'chest') c = shadeHex(base, 0.5);
      }
      if (zone === 'muzzle' && cfg.species === 'dog') c = shadeHex(c, 0.2);
      var ao = 0.9 + 0.1 * Math.min(1, Math.max(0, p[1] / (1.25 * k)));
      var rgb = rgbOf(c);
      return '#' + [0, 1, 2].map(function (i) {
        return Math.round(Math.min(1, rgb[i] * ao) * 255).toString(16).padStart(2, '0');
      }).join('');
    }

    function E(o) { ellipsoid(cur, o, paint); }
    function C(o) { cone(cur, o, paint); }
    function T(o) { torus(cur, o, paint); }

    if (cfg.species === 'dog') {
      use('body', [0, 0.66, 0]);
      E({ c: [0, 0.66, -0.02], r: [0.42, 0.40, 0.70], zone: 'body', seg: 18, rings: 12 });
      E({ c: [0, 0.62, -0.52], r: [0.34, 0.33, 0.30], zone: 'body' });
      E({ c: [0, 0.70, 0.42], r: [0.38, 0.38, 0.32], zone: 'chest' });
      E({ c: [0, 0.86, 0.62], r: [0.26, 0.26, 0.24], zone: 'body' });

      use('head', [0, 0.98, 0.66]);
      E({ c: [0, 1.07, 0.74], r: [0.315, 0.305, 0.315], zone: 'head', seg: 18, rings: 12 });
      E({ c: [0, 0.965, 0.99], r: [0.132, 0.112, 0.165], zone: 'muzzle', seg: 14, rings: 10 });
      E({ c: [0, 0.958, 1.165], r: [0.055, 0.05, 0.055], zone: 'nose', seg: 10, rings: 7 });
      E({ c: [-0.288, 1.045, 0.72], r: [0.07, 0.18, 0.125], rot: [0.3, 0.2, 0.46], zone: 'ear', seg: 12, rings: 9 });
      E({ c: [0.288, 1.045, 0.72], r: [0.07, 0.18, 0.125], rot: [0.3, -0.2, -0.46], zone: 'ear', seg: 12, rings: 9 });
      E({ c: [-0.122, 1.105, 1.012], r: [0.04, 0.03, 0.02], zone: 'eye', seg: 8, rings: 6 });
      E({ c: [0.122, 1.105, 1.012], r: [0.04, 0.03, 0.02], zone: 'eye', seg: 8, rings: 6 });

      var dogLegs = [['legFL', -0.24, 0.38], ['legFR', 0.24, 0.38], ['legBL', -0.26, -0.38], ['legBR', 0.26, -0.38]];
      dogLegs.forEach(function (L) {
        use(L[0], [L[1], 0.54, L[2]]);
        E({ c: [L[1], 0.40, L[2]], r: [0.105, 0.19, 0.105], zone: 'leg', seg: 10, rings: 8 });
        E({ c: [L[1], 0.17, L[2] + 0.01], r: [0.072, 0.145, 0.072], zone: 'leg', seg: 10, rings: 8 });
        E({ c: [L[1], 0.05, L[2] + 0.025], r: [0.092, 0.055, 0.122], zone: 'paw', seg: 10, rings: 7 });
      });

      use('tail', [0, 0.74, -0.78]);
      (function () {
        var pts = [], rad = [];
        for (var i = 0; i < 14; i++) {
          var t = i / 13;
          pts.push([0, 0.74 - 0.30 * t + 0.46 * t * t, -0.78 - 0.50 * t]);
          rad.push(0.085 * (1 - 0.75 * t));
        }
        tube(cur, pts, rad, paint, 'tail', 9);
      })();
    } else if (cfg.species === 'rabbit') {
      use('body', [0, 0.40, 0]);
      E({ c: [0, 0.40, -0.02], r: [0.34, 0.31, 0.42], zone: 'body', seg: 16, rings: 11 });
      E({ c: [0, 0.26, -0.30], r: [0.30, 0.24, 0.26], zone: 'body' });
      E({ c: [0, 0.56, 0.22], r: [0.26, 0.25, 0.24], zone: 'chest' });
      E({ c: [0, 0.34, -0.46], r: [0.10, 0.10, 0.10], zone: 'puff', seg: 10, rings: 8 });

      use('head', [0, 0.60, 0.30]);
      E({ c: [0, 0.74, 0.30], r: [0.28, 0.26, 0.26], zone: 'head', seg: 18, rings: 12 });
      E({ c: [0, 0.68, 0.49], r: [0.13, 0.11, 0.11], zone: 'muzzle' });
      E({ c: [0, 0.695, 0.585], r: [0.045, 0.035, 0.03], zone: 'nose', seg: 8, rings: 6 });
      E({ c: [-0.11, 1.06, 0.22], r: [0.075, 0.30, 0.055], rot: [-0.24, 0, -0.14], zone: 'ear', seg: 12, rings: 10 });
      E({ c: [0.11, 1.06, 0.22], r: [0.075, 0.30, 0.055], rot: [-0.24, 0, 0.14], zone: 'ear', seg: 12, rings: 10 });
      E({ c: [-0.11, 1.06, 0.235], r: [0.042, 0.22, 0.02], rot: [-0.24, 0, -0.14], zone: 'ear', seg: 8, rings: 6 });
      E({ c: [0.11, 1.06, 0.235], r: [0.042, 0.22, 0.02], rot: [-0.24, 0, 0.14], zone: 'ear', seg: 8, rings: 6 });
      E({ c: [-0.115, 0.79, 0.50], r: [0.05, 0.035, 0.03], zone: 'eye', seg: 8, rings: 6 });
      E({ c: [0.115, 0.79, 0.50], r: [0.05, 0.035, 0.03], zone: 'eye', seg: 8, rings: 6 });

      use('legBL', [-0.24, 0.40, -0.10]);
      E({ c: [-0.24, 0.22, -0.10], r: [0.15, 0.19, 0.24], zone: 'leg', seg: 10, rings: 8 });
      use('legBR', [0.24, 0.40, -0.10]);
      E({ c: [0.24, 0.22, -0.10], r: [0.15, 0.19, 0.24], zone: 'leg', seg: 10, rings: 8 });
      use('legFL', [-0.15, 0.20, 0.28]);
      E({ c: [-0.15, 0.10, 0.28], r: [0.075, 0.10, 0.075], zone: 'paw', seg: 8, rings: 6 });
      use('legFR', [0.15, 0.20, 0.28]);
      E({ c: [0.15, 0.10, 0.28], r: [0.075, 0.10, 0.075], zone: 'paw', seg: 8, rings: 6 });
    } else {
      use('body', [0, 0.62, 0]);
      E({ c: [0, 0.62, -0.03], r: [0.38, 0.38, 0.62], zone: 'body', seg: 18, rings: 12 });
      E({ c: [0, 0.58, -0.44], r: [0.34, 0.34, 0.30], zone: 'body' });
      E({ c: [0, 0.66, 0.34], r: [0.33, 0.35, 0.28], zone: 'chest' });
      E({ c: [0, 0.82, 0.50], r: [0.24, 0.24, 0.22], zone: 'body' });

      use('head', [0, 0.92, 0.56]);
      E({ c: [0, 0.99, 0.66], r: [0.315, 0.30, 0.30], zone: 'head', seg: 18, rings: 12 });
      E({ c: [0, 0.928, 0.895], r: [0.142, 0.108, 0.095], zone: 'muzzle', seg: 14, rings: 9 });
      E({ c: [0, 0.94, 0.985], r: [0.045, 0.035, 0.032], zone: 'nose', seg: 8, rings: 6 });
      C({ base: [-0.155, 1.20, 0.62], dir: [-0.34, 1, -0.15], h: 0.32, r: 0.152, zone: 'ear', seg: 10 });
      C({ base: [0.155, 1.20, 0.62], dir: [0.34, 1, -0.15], h: 0.32, r: 0.152, zone: 'ear', seg: 10 });
      E({ c: [-0.155, 1.255, 0.65], r: [0.055, 0.09, 0.035], rot: [-0.2, 0, -0.3], zone: 'ear', seg: 8, rings: 6 });
      E({ c: [0.155, 1.255, 0.65], r: [0.055, 0.09, 0.035], rot: [-0.2, 0, 0.3], zone: 'ear', seg: 8, rings: 6 });
      E({ c: [-0.132, 1.035, 0.938], r: [0.05, 0.042, 0.022], zone: 'eye', seg: 8, rings: 6 });
      E({ c: [0.132, 1.035, 0.938], r: [0.05, 0.042, 0.022], zone: 'eye', seg: 8, rings: 6 });

      use('legFL', [-0.19, 0.57, 0.37]);
      E({ c: [-0.19, 0.30, 0.37], r: [0.085, 0.27, 0.085], zone: 'leg', seg: 10, rings: 8 });
      E({ c: [-0.19, 0.065, 0.40], r: [0.095, 0.06, 0.115], zone: 'paw', seg: 10, rings: 7 });
      use('legFR', [0.19, 0.57, 0.37]);
      E({ c: [0.19, 0.30, 0.37], r: [0.085, 0.27, 0.085], zone: 'leg', seg: 10, rings: 8 });
      E({ c: [0.19, 0.065, 0.40], r: [0.095, 0.06, 0.115], zone: 'paw', seg: 10, rings: 7 });
      use('legBL', [-0.22, 0.52, -0.34]);
      E({ c: [-0.22, 0.26, -0.34], r: [0.10, 0.26, 0.10], zone: 'leg', seg: 10, rings: 8 });
      E({ c: [-0.23, 0.06, -0.32], r: [0.10, 0.06, 0.12], zone: 'paw', seg: 10, rings: 7 });
      use('legBR', [0.22, 0.52, -0.34]);
      E({ c: [0.22, 0.26, -0.34], r: [0.10, 0.26, 0.10], zone: 'leg', seg: 10, rings: 8 });
      E({ c: [0.23, 0.06, -0.32], r: [0.10, 0.06, 0.12], zone: 'paw', seg: 10, rings: 7 });

      use('tail', [0, 0.55, -0.72]);
      (function () {
        var pts = [], rad = [];
        for (var j = 0; j < 16; j++) {
          var tt = j / 15;
          pts.push([0, 0.55 + 0.82 * Math.pow(tt, 1.3), -0.72 - 0.40 * Math.sin(tt * Math.PI * 0.85)]);
          rad.push(0.10 * (1 - 0.82 * tt));
        }
        tube(cur, pts, rad, paint, 'tail', 10);
      })();
    }

    /* 项圈挂在身体上 */
    if (cfg.collar && cfg.collar !== 'none') {
      use('body');
      var ky = cfg.species === 'rabbit' ? 0.62 : cfg.species === 'dog' ? 0.84 : 0.80;
      var kz = cfg.species === 'rabbit' ? 0.42 : cfg.species === 'dog' ? 0.60 : 0.50;
      var kr = cfg.species === 'rabbit' ? 0.25 : cfg.species === 'dog' ? 0.28 : 0.265;
      T({ c: [0, ky, kz], R: kr, r: 0.028, rot: [Math.PI / 2 - 0.35, 0, 0], zone: 'collar', seg: 26, tube: 6 });
      if (cfg.collar === 'tag' || cfg.collar === 'bell') {
        E({ c: [0, ky - 0.13, kz + kr * 0.72], r: [0.05, 0.058, 0.035], zone: 'metal', seg: 10, rings: 7 });
      } else if (cfg.collar === 'ribbon') {
        E({ c: [-0.075, ky + 0.02, kz - kr - 0.03], r: [0.075, 0.05, 0.03], rot: [0, 0.5, 0.5], zone: 'collar', seg: 8, rings: 6 });
        E({ c: [0.075, ky + 0.02, kz - kr - 0.03], r: [0.075, 0.05, 0.03], rot: [0, -0.5, -0.5], zone: 'collar', seg: 8, rings: 6 });
      }
    }

    /* 收尾：把顶点搬到以枢轴为原点的局部坐标 */
    parts.forEach(function (p) {
      var g = p.geo.finish();
      var px = p.pivot[0] * k, py = p.pivot[1] * k, pz = p.pivot[2] * k;
      for (var i = 0; i < g.pos.length; i += 3) {
        g.pos[i] -= px; g.pos[i + 1] -= py; g.pos[i + 2] -= pz;
      }
      p.geo = g;
      p.pivotScaled = [px, py, pz];
      weldNormals(g);
    });

    return { parts: parts, scale: k, targetY: 0.62 * k, dist: 4.05 * k + 0.5 };
  }

  /** 静态模型：把部件合回一个整体（纪念馆 / 工坊用） */
  function buildPet(cfgModel) {
    var r = buildPetParts(cfgModel);
    var pos = [], nor = [], col = [];
    r.parts.forEach(function (p) {
      var g = p.geo, px = p.pivotScaled[0], py = p.pivotScaled[1], pz = p.pivotScaled[2];
      for (var i = 0; i < g.pos.length; i += 3) {
        pos.push(g.pos[i] + px, g.pos[i + 1] + py, g.pos[i + 2] + pz);
        nor.push(g.nor[i], g.nor[i + 1], g.nor[i + 2]);
        col.push(g.col[i], g.col[i + 1], g.col[i + 2]);
      }
    });
    return {
      geo: { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), count: pos.length / 3 },
      scale: r.scale, targetY: r.targetY, dist: r.dist
    };
  }

  /* ---------------- 着色器 ---------------- */
  var VS = [
    'attribute vec3 aPos;',
    'attribute vec3 aNor;',
    'attribute vec3 aCol;',
    'uniform mat4 uProj;',
    'uniform mat4 uView;',
    'varying vec3 vNorW;',
    'varying vec3 vNorV;',
    'varying vec3 vPosV;',
    'varying vec3 vCol;',
    'void main(){',
    '  vec4 vp = uView * vec4(aPos, 1.0);',
    '  gl_Position = uProj * vp;',
    '  vNorW = aNor;',
    '  vNorV = mat3(uView) * aNor;',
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
    'uniform float uMode;',
    'uniform float uSpec;',
    'void main(){',
    '  vec3 c = vCol;',
    '  float lum = dot(c, vec3(0.299, 0.587, 0.114));',
    '  if (uMode > 1.5) {',
    '    c = mix(vec3(0.15, 0.125, 0.10), vec3(0.56, 0.45, 0.30), smoothstep(0.02, 0.85, lum));',
    '  } else if (uMode > 0.5) {',
    '    c = mix(vec3(0.30, 0.295, 0.275), vec3(0.95, 0.94, 0.90), smoothstep(0.03, 0.86, lum));',
    '  }',
    '  vec3 n = normalize(vNorV);',
    '  float hemi = clamp(vNorW.y * 0.5 + 0.5, 0.0, 1.0);',
    '  vec3 amb = mix(vec3(0.42, 0.40, 0.35), vec3(0.86, 0.87, 0.83), hemi);',
    '  float diff = max(dot(n, uLight), 0.0);',
    '  vec3 v = normalize(-vPosV);',
    '  vec3 h = normalize(uLight + v);',
    '  float spec = pow(max(dot(n, h), 0.0), 26.0) * uSpec;',
    '  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.20;',
    '  vec3 col = c * (amb * 0.95 + diff * 0.85) + vec3(spec) + c * rim;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('[pet3d] 着色器编译失败', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function supported() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  /* ---------------- 查看器 ---------------- */
  function create(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true })
      || canvas.getContext('experimental-webgl', { antialias: true, alpha: true });
    if (!gl) return null;

    var prog = gl.createProgram();
    var vs = compile(gl, gl.VERTEX_SHADER, VS);
    var fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[pet3d] 程序链接失败', gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);

    var A = {
      pos: gl.getAttribLocation(prog, 'aPos'),
      nor: gl.getAttribLocation(prog, 'aNor'),
      col: gl.getAttribLocation(prog, 'aCol')
    };
    var U = {
      proj: gl.getUniformLocation(prog, 'uProj'),
      view: gl.getUniformLocation(prog, 'uView'),
      light: gl.getUniformLocation(prog, 'uLight'),
      mode: gl.getUniformLocation(prog, 'uMode'),
      spec: gl.getUniformLocation(prog, 'uSpec')
    };

    var bufP = gl.createBuffer(), bufN = gl.createBuffer(), bufC = gl.createBuffer();
    var vertCount = 0, current = null;

    var state = {
      yaw: opts.yaw != null ? opts.yaw : 0.42,
      pitch: opts.pitch != null ? opts.pitch : 0.16,
      dist: 4.6,
      auto: opts.autoRotate !== false,
      mode: 0.0,
      target: 0.62,
      dragging: false
    };

    var LIGHT = norm([-0.42, 0.86, 0.46]);

    function upload(geo) {
      gl.bindBuffer(gl.ARRAY_BUFFER, bufP);
      gl.bufferData(gl.ARRAY_BUFFER, geo.pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufN);
      gl.bufferData(gl.ARRAY_BUFFER, geo.nor, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufC);
      gl.bufferData(gl.ARRAY_BUFFER, geo.col, gl.STATIC_DRAW);
      vertCount = geo.count;
    }

    function setModel(model) {
      current = buildPet(model || {});
      state.dist = current.dist;
      state.target = current.targetY;
      upload(current.geo);
      if (gl.isContextLost && gl.isContextLost()) return;
      requestDraw();
    }

    function setMaterial(m) {
      state.mode = m === 'stone' ? 1.0 : m === 'bronze' ? 2.0 : 0.0;
      requestDraw();
    }
    function setAutoRotate(v) { state.auto = !!v; requestDraw(); }
    function resetView() {
      state.yaw = 0.42; state.pitch = 0.16;
      state.dist = current ? current.dist : 4.6;
      requestDraw();
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      var h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w; canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      requestDraw();
    }

    var needDraw = true;
    function requestDraw() { needDraw = true; }

    var last = 0;
    function frame(t) {
      raf = requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      if (!visible) return;
      if (state.auto && !state.dragging) state.yaw += dt * 0.22;
      if (!needDraw && !state.auto && !state.dragging) return;
      needDraw = false;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      var aspect = canvas.width / Math.max(1, canvas.height);
      var proj = perspective((opts.fov || 30) * Math.PI / 180, aspect, 0.1, 60);
      var cp = Math.cos(state.pitch);
      var eye = [
        Math.sin(state.yaw) * cp * state.dist,
        state.target + Math.sin(state.pitch) * state.dist,
        Math.cos(state.yaw) * cp * state.dist
      ];
      var cam = lookAt(eye, [0, state.target, 0], [0, 1, 0]);
      var lightView = [
        dot(LIGHT, cam.right),
        dot(LIGHT, cam.up),
        -dot(LIGHT, cam.forward)
      ];

      gl.uniformMatrix4fv(U.proj, false, proj);
      gl.uniformMatrix4fv(U.view, false, cam.m);
      gl.uniform3fv(U.light, lightView);
      gl.uniform1f(U.mode, state.mode);
      gl.uniform1f(U.spec, state.mode === 1 ? 0.30 : state.mode === 2 ? 0.26 : 0.12);

      gl.bindBuffer(gl.ARRAY_BUFFER, bufP);
      gl.enableVertexAttribArray(A.pos);
      gl.vertexAttribPointer(A.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufN);
      gl.enableVertexAttribArray(A.nor);
      gl.vertexAttribPointer(A.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufC);
      gl.enableVertexAttribArray(A.col);
      gl.vertexAttribPointer(A.col, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, vertCount);
    }

    /* --- 交互 --- */
    var pointers = new Map();
    var pinchStart = 0, pinchDist = 0;

    function down(e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        state.dragging = true;
        canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = 'grabbing';
      } else if (pointers.size === 2) {
        var p = Array.from(pointers.values());
        pinchStart = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        pinchDist = state.dist;
      }
    }
    function move(e) {
      if (!pointers.has(e.pointerId)) return;
      var prev = pointers.get(e.pointerId);
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        state.yaw -= dx * 0.008;
        state.pitch = Math.max(-0.25, Math.min(0.85, state.pitch + dy * 0.005));
        requestDraw();
      } else if (pointers.size === 2) {
        var p = Array.from(pointers.values());
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (pinchStart > 0) {
          state.dist = Math.max(2.0, Math.min(9, pinchDist * (pinchStart / Math.max(1, d))));
          requestDraw();
        }
      }
    }
    function up(e) {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        state.dragging = false;
        canvas.style.cursor = 'grab';
      }
      pinchStart = 0;
    }
    function wheel(e) {
      e.preventDefault();
      state.dist = Math.max(2.0, Math.min(9, state.dist * (1 + e.deltaY * 0.0011)));
      requestDraw();
    }

    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', up);
    canvas.addEventListener('wheel', wheel, { passive: false });

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { resize(); });
      ro.observe(canvas.parentElement || canvas);
    }
    window.addEventListener('resize', resize);

    var visible = true;
    var io = null;
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(function (es) {
        es.forEach(function (en) { visible = en.isIntersecting; if (visible) requestDraw(); });
      }, { threshold: 0 });
      io.observe(canvas);
    }

    var raf = requestAnimationFrame(frame);
    resize();

    return {
      setModel: setModel,
      /* 直接喂一份网格（AI 重建的结果）：{pos,nor,col,count} */
      setRawGeo: function (geo, o) {
        o = o || {};
        current = { geo: geo, scale: 1, targetY: o.targetY || 0.75, dist: o.dist || 3.4 };
        state.target = current.targetY;
        state.dist = current.dist;
        upload(geo);
        requestDraw();
      },
      setMaterial: setMaterial,
      setAutoRotate: setAutoRotate,
      resetView: resetView,
      resize: resize,
      destroy: function () {
        cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        if (io) io.disconnect();
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', down);
        canvas.removeEventListener('pointermove', move);
        canvas.removeEventListener('pointerup', up);
        canvas.removeEventListener('pointercancel', up);
        canvas.removeEventListener('pointerleave', up);
        canvas.removeEventListener('wheel', wheel);
        var ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      }
    };
  }

  window.Pet3D = {
    create: create,
    supported: supported,
    build: buildPet,
    buildParts: buildPetParts,
    DEFAULT_MODEL: {
      species: 'cat', coat: '#C9A87C', pattern: 'solid', body: 'medium',
      collar: 'none', collarColor: '#C69B97', material: 'color'
    }
  };
})();
