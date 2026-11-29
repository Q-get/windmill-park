/* =========================================================
   garden2d.js — 平面场景（俯视、纯 Canvas 2D）
   和原来的 garden3d.js 用同一套接口（window.Garden3D）：
     create(canvas, opts)      私人院子
     createPark(canvas, opts)  公共草地
   没有 WebGL、没有透视，全部是平面图形：草地、树、小屋、池塘、宠物、访客。
   ========================================================= */
(function () {
  'use strict';

  var PARK = {
    cols: [-15, -10, -5, 0, 5, 10],
    rows: { A: [-17, -12], B: [-5, 0], C: [7, 12] },
    spawn: [-8, 14.5],
    pond: { x: 14, z: 9, r: 3.1 }
  };

  function parkPos(sec, n) {
    var row = PARK.rows[sec];
    if (!row) return { x: 0, z: 0 };
    var cols = PARK.cols;
    var i = typeof n === 'number' ? n : 0;
    return { x: cols[i % cols.length], z: row[Math.floor(i / cols.length) % row.length] };
  }

  function shade(hex, k) {
    var h = String(hex || '#C9A87C').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); };
    return '#' + [f(r), f(g), f(b)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ---------------- 画一只俯视的宠物 ---------------- */
  function drawPet(ctx, x, y, yaw, model, pose, t, img) {
    var m = model || {};
    var coat = m.coat || '#C9A87C';
    var dark = shade(coat, -0.2);
    var light = shade(coat, 0.2);
    var scale = m.body === 'small' ? 0.85 : m.body === 'large' ? 1.2 : 1;
    var size = 16 * scale;

    var sit = pose === 'sit' || pose === 'sleep';
    var bob = pose === 'walk' || pose === 'run' ? Math.sin(t * (pose === 'run' ? 14 : 9)) * 1.6 : Math.sin(t * 2) * 0.6;
    var squash = pose === 'sleep' ? 0.72 : 1;

    ctx.save();
    ctx.translate(x, y);

    // 影子
    ctx.fillStyle = 'rgba(60,70,88,.18)';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.55, size * 1.05, size * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 照片宠物：直接画透明图
    if (img && img.complete && img.naturalWidth) {
      var h = size * 4.2, w = h * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.translate(0, -h * 0.42 + bob * 0.5);
      if (Math.cos(yaw) < 0) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, 0, w, h);
      ctx.restore();
      ctx.restore();
      return;
    }

    ctx.rotate(yaw + Math.PI / 2);   // 朝向：把 -y 当作前方
    ctx.scale(1, squash);

    // 尾巴
    ctx.strokeStyle = dark;
    ctx.lineWidth = size * 0.32;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, size * 1.05);
    var wag = Math.sin(t * 6) * (pose === 'happy' ? 0.5 : 0.22);
    ctx.quadraticCurveTo(size * 0.7 * wag, size * 1.6, size * 1.1 * wag, size * 2.0);
    ctx.stroke();

    // 身体
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.ellipse(0, size * 0.15 + bob * 0.3, size * 0.92, size * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 花纹
    if (m.pattern === 'patch') {
      ctx.fillStyle = shade(coat, -0.38);
      ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.ellipse(size * 0.3, size * 0.1, size * 0.42, size * 0.5, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-size * 0.35, size * 0.7, size * 0.22, size * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (m.pattern === 'tabby') {
      ctx.strokeStyle = shade(coat, -0.42);
      ctx.lineWidth = size * 0.16;
      ctx.globalAlpha = 0.6;
      for (var i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-size * 0.55, size * (0.1 + i * 0.45));
        ctx.lineTo(size * 0.55, size * (0.1 + i * 0.45));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (m.pattern === 'socks') {
      ctx.fillStyle = light;
      [[-0.55, -0.75], [0.55, -0.75], [-0.55, 0.85], [0.55, 0.85]].forEach(function (p) {
        ctx.beginPath();
        ctx.ellipse(size * p[0], size * p[1], size * 0.24, size * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 腿（走路时前后摆）
    var swing = pose === 'walk' || pose === 'run' ? Math.sin(t * (pose === 'run' ? 14 : 9)) : 0;
    ctx.strokeStyle = dark;
    ctx.lineWidth = size * 0.26;
    [[-0.6, -0.45 + swing * 0.18], [0.6, -0.45 - swing * 0.18], [-0.6, 0.75 - swing * 0.18], [0.6, 0.75 + swing * 0.18]]
      .forEach(function (p) {
        ctx.beginPath();
        ctx.moveTo(size * p[0] * 0.9, size * p[1]);
        ctx.lineTo(size * p[0], size * (p[1] + 0.3));
        ctx.stroke();
      });

    // 头
    var hx = 0, hy = -size * 0.95 + bob * 0.4;
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.arc(hx, hy, size * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // 耳朵
    ctx.fillStyle = dark;
    if (m.species === 'rabbit') {
      ctx.beginPath(); ctx.ellipse(-size * 0.3, hy + size * 0.05, size * 0.2, size * 0.62, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(size * 0.3, hy + size * 0.05, size * 0.2, size * 0.62, -0.25, 0, Math.PI * 2); ctx.fill();
    } else if (m.species === 'dog') {
      ctx.beginPath(); ctx.ellipse(-size * 0.62, hy - size * 0.1, size * 0.26, size * 0.4, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(size * 0.62, hy - size * 0.1, size * 0.26, size * 0.4, -0.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(-size * 0.62, hy - size * 0.2); ctx.lineTo(-size * 0.28, hy - size * 0.78); ctx.lineTo(-size * 0.1, hy - size * 0.2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(size * 0.62, hy - size * 0.2); ctx.lineTo(size * 0.28, hy - size * 0.78); ctx.lineTo(size * 0.1, hy - size * 0.2); ctx.closePath(); ctx.fill();
    }

    // 五官（俯视看得到鼻子和前额）
    ctx.fillStyle = shade(coat, 0.35);
    ctx.beginPath();
    ctx.ellipse(0, hy - size * 0.55, size * 0.3, size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2A2620';
    ctx.beginPath();
    ctx.ellipse(0, hy - size * 0.68, size * 0.13, size * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // 项圈
    if (m.collar && m.collar !== 'none') {
      ctx.strokeStyle = m.collarColor || '#C69B97';
      ctx.lineWidth = size * 0.2;
      ctx.beginPath();
      ctx.arc(hx, hy + size * 0.55, size * 0.6, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }

    // 睡觉的 Z
    if (pose === 'sleep') {
      ctx.fillStyle = 'rgba(70,80,95,.5)';
      ctx.font = '600 12px serif';
      ctx.fillText('z', size * 0.9, -size * 1.5 + Math.sin(t * 2) * 2);
    }
    ctx.restore();
  }

  /* ---------------- 访客（俯视小人） ---------------- */
  function drawHuman(ctx, x, y, yaw, pal, label, t) {
    var p = pal || { body: '#7E9C82', head: '#E7C1A3', hair: '#3A322C' };
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(60,70,88,.18)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(yaw + Math.PI / 2);

    // 身体
    ctx.fillStyle = p.body;
    ctx.beginPath();
    ctx.ellipse(0, 3.5, 11, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // 头
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(0, -7, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.head;
    ctx.beginPath();
    ctx.arc(0, -9, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (label) {
      ctx.save();
      ctx.font = '600 11px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      var w = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(42,64,52,.86)';
      var rr = 9;
      var bx = x - w / 2, by = y - 34;
      ctx.beginPath();
      ctx.moveTo(bx + rr, by);
      ctx.arcTo(bx + w, by, bx + w, by + 18, rr);
      ctx.arcTo(bx + w, by + 18, bx, by + 18, rr);
      ctx.arcTo(bx, by + 18, bx, by, rr);
      ctx.arcTo(bx, by, bx + w, by, rr);
      ctx.fill();
      ctx.fillStyle = '#F7F3EA';
      ctx.fillText(label, x, by + 13);
      ctx.restore();
    }
  }

  /* ---------------- 场景底座 ---------------- */
  function Scene(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.t = 0;
    this.raf = 0;
    this.key = {};
    this.move = { x: 0, y: 0 };
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    var self = this;
    this.resize();
    this.onResize = function () { self.resize(); };
    window.addEventListener('resize', this.onResize);
    this.onKeyDown = function (e) {
      var k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) >= 0) {
        self.key[k] = true;
        if (e.key.indexOf('Arrow') === 0) e.preventDefault();
      }
    };
    this.onKeyUp = function (e) { self.key[e.key.toLowerCase()] = false; };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  Scene.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.w = w;
    this.h = h;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  Scene.prototype.setMove = function (x, y) {
    this.move.x = clamp(x || 0, -1, 1);
    this.move.y = clamp(y || 0, -1, 1);
  };

  Scene.prototype.input = function () {
    var x = this.move.x, y = this.move.y;
    if (this.key.a || this.key.arrowleft) x -= 1;
    if (this.key.d || this.key.arrowright) x += 1;
    if (this.key.w || this.key.arrowup) y -= 1;
    if (this.key.s || this.key.arrowdown) y += 1;
    var l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x: x, y: y };
  };

  Scene.prototype.start = function (frame) {
    var self = this;
    var last = performance.now();
    function loop(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      self.t += dt;
      frame(dt);
      self.raf = requestAnimationFrame(loop);
    }
    this.raf = requestAnimationFrame(loop);
  };

  Scene.prototype.destroy = function () {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  };

  /* 世界坐标 → 屏幕坐标（相机跟随） */
  Scene.prototype.cam = function (wx, wz) {
    var zoom = this.zoom || 22;
    return {
      x: this.w / 2 + (wx - this.cx) * zoom,
      y: this.h / 2 + (wz - this.cz) * zoom,
      z: zoom
    };
  };

  /* ---------------- 私人院子 ---------------- */
  function create(canvas, opts) {
    opts = opts || {};
    var s = new Scene(canvas, opts);
    var state = {
      player: { x: 0, z: 4, yaw: Math.PI },
      pet: { x: 1.4, z: 3.2, yaw: Math.PI, pose: 'idle', tx: 1.4, tz: 3.2, speed: 0, mode: 'follow', timer: 0 },
      ball: { x: 0, z: 0, vx: 0, vz: 0, active: false },
      treats: [],
      hearts: [],
      pets: 0,
      ballThrows: 0
    };
    var model = opts.model || {};
    var photoImg = opts.photo || null;
    var onStatus = opts.onStatus || function () {};

    var trees = [
      { x: -9, z: -6, r: 1.6 }, { x: 8, z: -7, r: 1.3 },
      { x: -7.5, z: 7, r: 1.1 }, { x: 9, z: 6.5, r: 1.5 }
    ];
    var bushes = [
      { x: -5.6, z: 2.2, r: 0.75 }, { x: 6.2, z: 3.0, r: 0.6 },
      { x: -2.4, z: 7.9, r: 0.7 }, { x: 4.2, z: -3.2, r: 0.55 },
      { x: -8.4, z: 0.6, r: 0.65 }, { x: 2.4, z: 8.4, r: 0.5 }
    ];
    var flowers = [];
    for (var fi = 0; fi < 14; fi++) {
      flowers.push({
        x: -10 + ((fi * 7.3) % 20),
        z: -8 + ((fi * 4.7) % 16),
        c: ['#E8B4B8', '#F0D59E', '#D9C3E8', '#F2C6A0'][fi % 4]
      });
    }
    var doghouse = { x: -7.2, z: -2.2 };
    var pond = { x: -3.5, z: -5.5, r: 2.6 };

    var lastLabel = '';
    function status(text) { onStatus(text); }

    s.zoom = 46;
    s.start(function (dt) {
      var inp = s.input();
      var p = state.player;
      var speed = 4.2;
      if (inp.x || inp.y) {
        p.x += inp.x * speed * dt;
        p.z += inp.y * speed * dt;
        p.yaw = Math.atan2(inp.x, -inp.y);
        p.x = clamp(p.x, -11, 11);
        p.z = clamp(p.z, -9, 9);
      }

      // 宠物跟随
      var pet = state.pet;
      if (pet.mode === 'follow') {
        var dx = p.x - pet.x, dz = p.z - pet.z;
        var d = Math.hypot(dx, dz);
        if (d > 2.0) {
          pet.tx = p.x - (dx / d) * 1.5;
          pet.tz = p.z - (dz / d) * 1.5;
          pet.pose = d > 5 ? 'run' : 'walk';
        } else {
          pet.pose = 'idle';
        }
      } else if (pet.mode === 'come') {
        var cdx = p.x - pet.x, cdz = p.z - pet.z;
        var cd = Math.hypot(cdx, cdz);
        if (cd < 1.1) { pet.mode = 'follow'; pet.pose = 'sit'; pet.timer = 2.4; }
        else { pet.tx = p.x; pet.tz = p.z; pet.pose = 'run'; }
      } else if (pet.mode === 'sit') {
        pet.pose = 'sit';
      } else if (pet.mode === 'ball') {
        var bx = state.ball.x - pet.x, bz = state.ball.z - pet.z;
        var bd = Math.hypot(bx, bz);
        if (bd < 0.8) {
          state.ball.vx = 0; state.ball.vz = 0; state.ball.active = false;
          pet.mode = 'follow'; pet.pose = 'happy'; pet.timer = 1.6;
          status(model.name || '它' + ' 把球叼回来了');
        } else {
          pet.tx = state.ball.x; pet.tz = state.ball.z; pet.pose = 'run';
        }
      }

      if (pet.timer > 0) {
        pet.timer -= dt;
        if (pet.timer <= 0) pet.pose = 'idle';
      }

      var mx = pet.tx - pet.x, mz = pet.tz - pet.z;
      var md = Math.hypot(mx, mz);
      if (md > 0.05 && pet.pose !== 'sit') {
        var sp = pet.pose === 'run' ? 5.6 : 2.6;
        var step = Math.min(sp * dt, md);
        pet.x += (mx / md) * step;
        pet.z += (mz / md) * step;
        pet.yaw = Math.atan2(mx, -mz);
      }

      // 球
      var ball = state.ball;
      if (ball.active) {
        ball.x += ball.vx * dt;
        ball.z += ball.vz * dt;
        ball.vx *= 0.985; ball.vz *= 0.985;
        ball.x = clamp(ball.x, -11, 11);
        ball.z = clamp(ball.z, -9, 9);
      }

      // 零食被吃掉
      state.treats = state.treats.filter(function (tr) {
        tr.life -= dt;
        var td = Math.hypot(pet.x - tr.x, pet.z - tr.z);
        if (td < 0.8 && tr.life > 0) {
          tr.life = 0;
          pet.pose = 'eat'; pet.timer = 1.2;
          status('它把零食吃掉了');
          return false;
        }
        return tr.life > 0;
      });

      // 心心
      state.hearts = state.hearts.filter(function (h) {
        h.life -= dt;
        return h.life > 0;
      });

      /* ---- 绘制 ---- */
      var ctx = s.ctx;
      s.cx = lerp(s.cx == null ? p.x : s.cx, p.x, 1 - Math.pow(0.001, dt));
      s.cz = lerp(s.cz == null ? p.z : s.cz, p.z, 1 - Math.pow(0.001, dt));

      // 草地
      ctx.fillStyle = '#A8C49A';
      ctx.fillRect(0, 0, s.w, s.h);

      var zoom = s.zoom;
      // 草地纹理（稀疏小点，随相机移动）
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      for (var gx = -40; gx <= 40; gx += 3.5) {
        for (var gz = -40; gz <= 40; gz += 3.5) {
          var pt = s.cam(gx + ((gz * 7) % 3) * 0.4, gz);
          if (pt.x < -20 || pt.x > s.w + 20 || pt.y < -20 || pt.y > s.h + 20) continue;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, 1.6, 1.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 池塘
      var pc = s.cam(pond.x, pond.z);
      ctx.fillStyle = '#9CC3D5';
      ctx.beginPath(); ctx.ellipse(pc.x, pc.y, pond.r * zoom, pond.r * zoom * 0.86, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
      ctx.stroke();

      // 栅栏
      var fence = 11.4;
      ctx.strokeStyle = '#C9B79A'; ctx.lineWidth = 4;
      ctx.strokeRect(s.cam(-fence, -9.4).x, s.cam(0, -9.4).y, fence * 2 * zoom, 18.8 * zoom);

      // 小径
      var g1 = s.cam(0, 9.4), g2 = s.cam(0, -1);
      ctx.strokeStyle = 'rgba(232,222,200,.85)';
      ctx.lineWidth = 0.95 * zoom;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.stroke();

      // 花
      flowers.forEach(function (f) {
        var c = s.cam(f.x, f.z);
        ctx.fillStyle = f.c;
        for (var k = 0; k < 4; k++) {
          var a = k * Math.PI / 2 + 0.4;
          ctx.beginPath();
          ctx.arc(c.x + Math.cos(a) * 3, c.y + Math.sin(a) * 3, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#E8C766';
        ctx.beginPath(); ctx.arc(c.x, c.y, 1.8, 0, Math.PI * 2); ctx.fill();
      });

      // 狗屋
      var dh = s.cam(doghouse.x, doghouse.z);
      var dw = 2.2 * zoom, dhh = 1.9 * zoom;
      ctx.fillStyle = 'rgba(60,70,58,.18)';
      ctx.beginPath(); ctx.ellipse(dh.x + 3, dh.y + dhh * 0.42, dw * 0.55, dhh * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#D8CDB8';
      ctx.fillRect(dh.x - dw / 2, dh.y - dhh / 2, dw, dhh);
      ctx.fillStyle = '#B99A73';
      ctx.beginPath();
      ctx.moveTo(dh.x - dw / 2 - 4, dh.y - dhh / 2);
      ctx.lineTo(dh.x, dh.y - dhh / 2 - dhh * 0.55);
      ctx.lineTo(dh.x + dw / 2 + 4, dh.y - dhh / 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8C7A60';
      ctx.beginPath();
      ctx.arc(dh.x, dh.y + dhh * 0.18, dw * 0.22, Math.PI, 0);
      ctx.lineTo(dh.x + dw * 0.22, dh.y + dhh * 0.5);
      ctx.lineTo(dh.x - dw * 0.22, dh.y + dhh * 0.5);
      ctx.closePath(); ctx.fill();

      // 灌木
      bushes.forEach(function (b) {
        var c = s.cam(b.x, b.z);
        ctx.fillStyle = 'rgba(60,70,58,.14)';
        ctx.beginPath(); ctx.ellipse(c.x + 2, c.y + b.r * zoom * 0.5, b.r * zoom, b.r * zoom * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6F9569';
        ctx.beginPath(); ctx.arc(c.x, c.y, b.r * zoom, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#83A87C';
        ctx.beginPath(); ctx.arc(c.x - b.r * zoom * 0.2, c.y - b.r * zoom * 0.22, b.r * zoom * 0.6, 0, Math.PI * 2); ctx.fill();
      });

      // 树
      trees.forEach(function (tr) {
        var c = s.cam(tr.x, tr.z);
        ctx.fillStyle = 'rgba(60,70,58,.16)';
        ctx.beginPath(); ctx.ellipse(c.x + 4, c.y + 6, tr.r * zoom * 0.9, tr.r * zoom * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5C7F5A';
        ctx.beginPath(); ctx.arc(c.x, c.y, tr.r * zoom, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6E9569';
        ctx.beginPath(); ctx.arc(c.x - tr.r * zoom * 0.25, c.y - tr.r * zoom * 0.25, tr.r * zoom * 0.62, 0, Math.PI * 2); ctx.fill();
      });

      // 零食
      state.treats.forEach(function (tr) {
        var c = s.cam(tr.x, tr.z);
        ctx.fillStyle = '#C99A5E';
        ctx.beginPath(); ctx.ellipse(c.x, c.y, 5, 3.4, 0, 0, Math.PI * 2); ctx.fill();
      });

      // 球
      if (state.ball.active) {
        var bc = s.cam(state.ball.x, state.ball.z);
        ctx.fillStyle = '#D9A05B';
        ctx.beginPath(); ctx.arc(bc.x, bc.y, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#B27F3F'; ctx.lineWidth = 1.5; ctx.stroke();
      }

      // 状态提示（只在变化时更新，避免每帧刷 DOM）
      var label = pet.pose === 'run' ? '小跑着跟过来'
        : pet.pose === 'walk' ? '正走过来'
        : pet.pose === 'sit' ? '坐下了'
        : pet.pose === 'sleep' ? '睡着了'
        : pet.pose === 'happy' ? '很开心'
        : pet.pose === 'eat' ? '在吃零食'
        : '在你旁边待着';
      if (label !== lastLabel) { lastLabel = label; status((model.name || '它') + ' ' + label); }

      // 宠物 & 玩家
      var ppx = s.cam(pet.x, pet.z);
      drawPet(ctx, ppx.x, ppx.y, pet.yaw, model, pet.pose, s.t, photoImg);
      var pcx = s.cam(p.x, p.z);
      drawHuman(ctx, pcx.x, pcx.y, p.yaw, null, null, s.t);

      // 心心
      state.hearts.forEach(function (h) {
        var c = s.cam(h.x, h.z);
        ctx.save();
        ctx.globalAlpha = Math.min(1, h.life * 1.6);
        ctx.fillStyle = '#D08A8A';
        var s2 = 7 + (1 - h.life) * 6;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y + s2 * 0.3);
        ctx.bezierCurveTo(c.x - s2, c.y - s2 * 0.6, c.x, c.y - s2 * 1.3, c.x, c.y - s2 * 0.7);
        ctx.bezierCurveTo(c.x, c.y - s2 * 1.3, c.x + s2, c.y - s2 * 0.6, c.x, c.y + s2 * 0.3);
        ctx.fill();
        ctx.restore();
      });
    });

    return {
      setMove: function (x, y) { s.setMove(x, y); },
      setMode: function (mode) {
        if (mode === 'ball') {
          var p = state.player;
          var dir = state.pet.yaw || 0;
          state.ball.x = p.x + Math.sin(dir) * 2;
          state.ball.z = p.z - Math.cos(dir) * 2;
          state.ball.vx = Math.sin(dir) * 6 + 2;
          state.ball.vz = -Math.cos(dir) * 6;
          state.ball.active = true;
          state.pet.mode = 'ball';
          state.pet.pose = 'run';
          state.ballThrows++;
          status('球扔出去了，它冲过去了');
        }
      },
      giveTreat: function () {
        var p = state.player;
        state.treats.push({ x: p.x + 0.8, z: p.z + 0.6, life: 6 });
        state.pet.pose = 'walk';
        state.pet.tx = p.x + 0.8;
        state.pet.tz = p.z + 0.6;
      },
      callOver: function () {
        state.pet.mode = 'come';
        state.pet.pose = 'run';
      },
      petIt: function () {
        state.pets++;
        state.hearts.push({ x: state.pet.x, z: state.pet.z - 0.3, life: 1.4 });
        state.pet.pose = 'happy';
        state.pet.timer = 1.8;
        state.pet.mode = 'follow';
      },
      stats: function () {
        return { pets: state.pets, throws: state.ballThrows, distance: 0 };
      },
      destroy: function () { s.destroy(); }
    };
  }

  /* ---------------- 公共草地 ---------------- */
  function createPark(canvas, opts) {
    opts = opts || {};
    var s = new Scene(canvas, opts);
    var houses = opts.houses || [];
    var onNear = opts.onNear || function () {};
    var onEnter = opts.onEnter || function () {};
    var me = 'p' + Math.random().toString(36).slice(2, 8);
    var myName = opts.name || '访客';
    var specters = {};
    var near = null;
    var spawn = PARK.spawn;

    var player = { x: spawn[0], z: spawn[1], yaw: Math.PI };
    var pet = { x: spawn[0] + 1, z: spawn[1] - 0.6, yaw: Math.PI, pose: 'idle', tx: spawn[0] + 1, tz: spawn[1] - 0.6, mode: 'follow' };
    var petModel = opts.petModel || {};

    s.zoom = 48;

    /* 同名玩家广播（同一浏览器） */
    var ch = null;
    try {
      ch = new BroadcastChannel('windmillpark.presence2d');
      ch.onmessage = function (e) {
        var d = e.data || {};
        if (!d.id || d.id === me) return;
        specters[d.id] = {
          x: d.x, z: d.z, yaw: d.yaw || 0, name: d.name || '访客',
          pet: d.pet || null, petX: d.petX, petZ: d.petZ, t: performance.now()
        };
      };
    } catch (err) { ch = null; }

    var sendTimer = setInterval(function () {
      if (!ch) return;
      try {
        ch.postMessage({
          id: me, x: player.x, z: player.z, yaw: player.yaw, name: myName,
          pet: petModel, petX: pet.x, petZ: pet.z
        });
      } catch (err) { /* ignore */ }
    }, 400);

    s.start(function (dt) {
      var inp = s.input();
      var speed = 5.2;
      if (inp.x || inp.y) {
        player.x += inp.x * speed * dt;
        player.z += inp.y * speed * dt;
        player.yaw = Math.atan2(inp.x, -inp.y);
      }

      var dx = player.x - pet.x, dz = player.z - pet.z;
      var d = Math.hypot(dx, dz);
      if (pet.mode === 'follow' && d > 2.2) {
        pet.tx = player.x - (dx / d) * 1.5;
        pet.tz = player.z - (dz / d) * 1.5;
        pet.pose = d > 5 ? 'run' : 'walk';
      } else if (pet.mode === 'come') {
        if (d < 1.1) { pet.mode = 'follow'; pet.pose = 'sit'; } else { pet.tx = player.x; pet.tz = player.z; pet.pose = 'run'; }
      } else if (pet.mode === 'sit') {
        pet.pose = 'sit';
      } else if (!d || d <= 2.2) {
        if (pet.pose !== 'sit') pet.pose = 'idle';
      }
      var mx = pet.tx - pet.x, mz = pet.tz - pet.z;
      var md = Math.hypot(mx, mz);
      if (md > 0.05 && pet.pose !== 'sit') {
        var sp = pet.pose === 'run' ? 6.2 : 2.8;
        var step = Math.min(sp * dt, md);
        pet.x += (mx / md) * step;
        pet.z += (mz / md) * step;
        pet.yaw = Math.atan2(mx, -mz);
      }

      // 靠近小屋
      var best = null, bestD = 3.2;
      houses.forEach(function (h) {
        var dd = Math.hypot(player.x - h.x, player.z - h.z);
        if (dd < bestD) { bestD = dd; best = h; }
      });
      if (best !== near) { near = best; onNear(near); }

      /* 绘制 */
      var ctx = s.ctx;
      s.cx = lerp(s.cx == null ? player.x : s.cx, player.x, 1 - Math.pow(0.001, dt));
      s.cz = lerp(s.cz == null ? player.z : s.cz, player.z, 1 - Math.pow(0.001, dt));
      var zoom = s.zoom;

      ctx.fillStyle = '#AAC79B';
      ctx.fillRect(0, 0, s.w, s.h);

      // 小路
      ctx.strokeStyle = 'rgba(230,220,198,.85)';
      ctx.lineWidth = 3.2 * zoom;
      ctx.beginPath();
      var a = s.cam(-20, -20), b = s.cam(20, -20), c2 = s.cam(0, 20);
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.moveTo(c2.x, c2.y - 40 * zoom); ctx.lineTo(c2.x, c2.y + 40 * zoom);
      ctx.stroke();

      // 池塘
      var pc = s.cam(PARK.pond.x, PARK.pond.z);
      ctx.fillStyle = '#9CC3D5';
      ctx.beginPath(); ctx.ellipse(pc.x, pc.y, PARK.pond.r * zoom, PARK.pond.r * zoom * 0.86, 0, 0, Math.PI * 2); ctx.fill();

      // 小屋
      houses.forEach(function (h) {
        var c = s.cam(h.x, h.z);
        if (c.x < -120 || c.x > s.w + 120 || c.y < -120 || c.y > s.h + 120) return;
        var w = 3.4 * zoom, hh = 2.6 * zoom;
        ctx.fillStyle = 'rgba(60,70,58,.18)';
        ctx.beginPath(); ctx.ellipse(c.x + 3, c.y + hh * 0.34, w * 0.55, hh * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = h.coat ? shade(h.coat, 0.45) : '#D8CDB8';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(c.x - w / 2, c.y - hh / 2, w, hh, 6) : ctx.rect(c.x - w / 2, c.y - hh / 2, w, hh);
        ctx.fill();
        ctx.fillStyle = h.coat ? shade(h.coat, -0.15) : '#B99A73';
        ctx.beginPath();
        ctx.moveTo(c.x - w / 2 - 3, c.y - hh / 2);
        ctx.lineTo(c.x, c.y - hh / 2 - hh * 0.5);
        ctx.lineTo(c.x + w / 2 + 3, c.y - hh / 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(74,84,104,.85)';
        ctx.fillRect(c.x - w * 0.1, c.y + hh * 0.05, w * 0.2, hh * 0.3);
        ctx.font = '600 11px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(42,64,52,.75)';
        ctx.fillText((h.name || '') + ' · ' + (h.plot || ''), c.x, c.y + hh * 0.78);
      });

      // 其他访客
      Object.keys(specters).forEach(function (id) {
        var sp = specters[id];
        if (performance.now() - sp.t > 3200) { delete specters[id]; return; }
        var c = s.cam(sp.x, sp.z);
        if (sp.pet) drawPet(ctx, c.x + 18, c.y + 10, sp.yaw || 0, sp.pet, 'idle', s.t, null);
        drawHuman(ctx, c.x, c.y, sp.yaw || 0, null, sp.name, s.t);
      });

      // 自己 + 自己的宠物
      var petc = s.cam(pet.x, pet.z);
      drawPet(ctx, petc.x, petc.y, pet.yaw, petModel, pet.pose, s.t, opts.photo || null);
      var pcx = s.cam(player.x, player.z);
      drawHuman(ctx, pcx.x, pcx.y, player.yaw, null, myName, s.t);
    });

    return {
      setMove: function (x, y) { s.setMove(x, y); },
      setPet: function (m) { petModel = m || {}; },
      command: function (name) {
        if (name === 'come') { pet.mode = 'come'; pet.pose = 'run'; }
        else if (name === 'sit') { pet.mode = 'sit'; pet.pose = 'sit'; }
        else if (name === 'follow') { pet.mode = 'follow'; pet.pose = 'idle'; }
        else if (name === 'spin' || name === 'pet') { pet.pose = 'happy'; setTimeout(function () { pet.pose = 'idle'; }, 1200); }
        if (opts.onCommand) opts.onCommand(name);
      },
      teleport: function () {
        player.x = PARK.spawn[0];
        player.z = PARK.spawn[1];
        pet.x = player.x + 1;
        pet.z = player.z - 0.6;
      },
      count: function () { return 1 + Object.keys(specters).length; },
      destroy: function () {
        clearInterval(sendTimer);
        try { if (ch) ch.close(); } catch (e) { /* ignore */ }
        s.destroy();
      }
    };
  }

  window.Garden3D = {
    supported: function () { return true; },
    create: create,
    createPark: createPark,
    PARK: PARK,
    parkPos: parkPos
  };
})();
