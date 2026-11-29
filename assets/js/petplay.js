/* =========================================================
   petplay.js — "会学你说话"的宠物互动舞台（纯平面 / Canvas 2D）
   点击不同部位有不同反应；按住麦克风说话，松开它用变声重复一遍。
   没有外部素材：所有形状是代码画的，所有声音是 WebAudio 合成的。
   ========================================================= */
(function () {
  'use strict';

  function shade(hex, k) {
    var h = String(hex || '#C9A87C').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); };
    return '#' + [f(r), f(g), f(b)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------------- 声音：全部合成，不用音频文件 ---------------- */
  function Audio() {
    var ctx = null;
    function ac() {
      if (!ctx) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ctx = new C();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function blip(freq, dur, type, gain) {
      var c = ac();
      if (!c) return;
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, c.currentTime);
      g.gain.linearRampToValueAtTime(gain == null ? 0.08 : gain, c.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (dur || 0.2));
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + (dur || 0.2) + 0.02);
    }
    return {
      ctx: ac,
      purr: function () { blip(140, 0.4, 'sine', 0.05); setTimeout(function () { blip(120, 0.35, 'sine', 0.04); }, 160); },
      giggle: function () { blip(520, 0.12, 'triangle', 0.07); setTimeout(function () { blip(660, 0.12, 'triangle', 0.06); }, 110); },
      munch: function () { blip(180, 0.09, 'square', 0.05); setTimeout(function () { blip(150, 0.09, 'square', 0.045); }, 120); },
      pop: function () { blip(880, 0.1, 'sine', 0.06); },
      zzz: function () { blip(320, 0.5, 'sine', 0.03); }
    };
  }

  /* ---------------- 主舞台 ---------------- */
  function create(container, opts) {
    opts = opts || {};
    var cv = document.createElement('canvas');
    cv.className = 'tom__canvas';
    cv.setAttribute('role', 'img');
    var ctx = cv.getContext('2d');
    container.appendChild(cv);

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = 1, H = 1;
    var t = 0, raf = 0, last = 0;

    var model = opts.model || {};
    var photo = opts.photo || null;
    var mode = opts.mode === 'photo' && photo ? 'photo' : 'model';

    var state = {
      mood: 'idle',      // idle | happy | laugh | eat | sleep | talk
      timer: 0,
      blink: 0,
      hearts: [],
      food: null,
      mouth: 0,
      head: { x: 0, y: 0, vx: 0, vy: 0 },
      bodySquash: 1,
      tailWag: 0,
      soundOn: true
    };

    var audio = Audio();

    function resize() {
      var r = container.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px';
      cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    /* ---------- 画宠物（正面坐着） ---------- */
    function petGeometry() {
      var s = Math.min(W * 0.62, H * 0.78) * 0.34;   // 基准尺寸
      return { cx: W / 2, cy: H * 0.58, s: s };
    }

    function drawPet() {
      var g = petGeometry();
      var cx = g.cx, cy = g.cy + state.head.y, s = g.s;
      var coat = model.coat || '#C9A87C';
      var dark = shade(coat, -0.18);
      var light = shade(coat, 0.25);
      var ink = shade(coat, -0.62);
      var squash = state.bodySquash;
      var breathe = Math.sin(t * 2.2) * (state.mood === 'sleep' ? 0.012 : 0.02);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, squash + breathe);

      /* 影子 */
      ctx.fillStyle = 'rgba(60,70,88,.13)';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.92, s * 0.95, s * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();

      /* 照片模式 */
      if (mode === 'photo' && photo && photo.complete && photo.naturalWidth) {
        var ph = s * 2.5, pw = ph * (photo.naturalWidth / photo.naturalHeight);
        ctx.drawImage(photo, -pw / 2, -ph * 0.78, pw, ph);
        ctx.restore();
        return;
      }

      /* 尾巴 */
      var wag = Math.sin(t * (state.mood === 'happy' || state.mood === 'laugh' ? 10 : 4)) * 0.3;
      ctx.strokeStyle = dark;
      ctx.lineWidth = s * 0.30;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s * 0.62, s * 0.55);
      ctx.quadraticCurveTo(s * (1.15 + wag * 0.2), s * (0.35 + wag * 0.3), s * (1.05 + wag * 0.5), s * 0.08);
      ctx.stroke();

      /* 身体 */
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.30, s * 0.86, s * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      /* 花纹 */
      if (model.pattern === 'patch') {
        ctx.fillStyle = shade(coat, -0.38);
        ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.ellipse(s * 0.34, s * 0.28, s * 0.34, s * 0.40, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (model.pattern === 'tabby') {
        ctx.strokeStyle = shade(coat, -0.42);
        ctx.lineWidth = s * 0.10;
        ctx.globalAlpha = 0.5;
        for (var i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-s * 0.5, s * (0.1 + i * 0.28));
          ctx.lineTo(s * 0.1, s * (0.1 + i * 0.28));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (model.pattern === 'socks') {
        ctx.fillStyle = light;
        ctx.beginPath(); ctx.ellipse(-s * 0.42, s * 0.85, s * 0.26, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.42, s * 0.85, s * 0.26, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      }

      /* 前爪 */
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.ellipse(-s * 0.44, s * 0.82, s * 0.24, s * 0.17, -0.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.44, s * 0.82, s * 0.24, s * 0.17, 0.1, 0, Math.PI * 2); ctx.fill();

      /* 项圈 */
      if (model.collar && model.collar !== 'none') {
        ctx.strokeStyle = model.collarColor || '#C69B97';
        ctx.lineWidth = s * 0.11;
        ctx.beginPath();
        ctx.arc(0, -s * 0.16, s * 0.5, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }

      /* 头 */
      var hy = -s * 0.55 + state.head.y * 0.4;
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.arc(0, hy, s * 0.68, 0, Math.PI * 2);
      ctx.fill();

      /* 耳朵 */
      ctx.fillStyle = dark;
      if (model.species === 'rabbit') {
        ctx.beginPath(); ctx.ellipse(-s * 0.28, hy - s * 0.55, s * 0.16, s * 0.5, 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.28, hy - s * 0.55, s * 0.16, s * 0.5, -0.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = light;
        ctx.beginPath(); ctx.ellipse(-s * 0.28, hy - s * 0.55, s * 0.07, s * 0.34, 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.28, hy - s * 0.55, s * 0.07, s * 0.34, -0.1, 0, Math.PI * 2); ctx.fill();
      } else if (model.species === 'dog') {
        ctx.beginPath(); ctx.ellipse(-s * 0.6, hy + s * 0.12, s * 0.20, s * 0.34, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(s * 0.6, hy + s * 0.12, s * 0.20, s * 0.34, -0.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-s * 0.55, hy - s * 0.22);
        ctx.lineTo(-s * 0.32, hy - s * 0.78);
        ctx.lineTo(-s * 0.08, hy - s * 0.24);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * 0.55, hy - s * 0.22);
        ctx.lineTo(s * 0.32, hy - s * 0.78);
        ctx.lineTo(s * 0.08, hy - s * 0.24);
        ctx.closePath(); ctx.fill();
      }

      /* 眼睛（会眨） */
      var blink = state.blink > 0 ? 0.12 : 1;
      var eyeY = hy - s * 0.04;
      var openY = s * 0.10 * blink * (state.mood === 'sleep' ? 0.05 : 1);
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(-s * 0.22, eyeY, s * 0.075, Math.max(1, openY), 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.22, eyeY, s * 0.075, Math.max(1, openY), 0, 0, Math.PI * 2); ctx.fill();
      if (state.mood !== 'sleep' && blink > 0.5) {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.arc(-s * 0.20, eyeY - s * 0.03, s * 0.022, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s * 0.24, eyeY - s * 0.03, s * 0.022, 0, Math.PI * 2); ctx.fill();
      }

      /* 口鼻 */
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.ellipse(0, hy + s * 0.20, s * 0.30, s * 0.20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(0, hy + s * 0.12, s * 0.085, s * 0.06, 0, 0, Math.PI * 2); ctx.fill();

      /* 嘴：说话/笑/吃 会张 */
      var open = state.mood === 'talk' ? (0.4 + Math.abs(Math.sin(t * 16)) * 0.6)
        : state.mood === 'laugh' ? 0.7
          : state.mood === 'eat' ? (0.3 + Math.abs(Math.sin(t * 10)) * 0.5)
            : 0;
      if (open > 0.05) {
        ctx.fillStyle = '#7A4B45';
        ctx.beginPath();
        ctx.ellipse(0, hy + s * 0.28, s * 0.13, s * 0.05 + s * 0.09 * open, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = ink;
        ctx.lineWidth = s * 0.035;
        ctx.beginPath();
        ctx.arc(-s * 0.06, hy + s * 0.24, s * 0.075, 0.2, Math.PI - 0.2);
        ctx.arc(s * 0.06, hy + s * 0.24, s * 0.075, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }

      /* 睡觉的 Z */
      if (state.mood === 'sleep') {
        ctx.fillStyle = 'rgba(70,80,95,.55)';
        ctx.font = '600 ' + Math.round(s * 0.34) + 'px serif';
        ctx.fillText('z', s * 0.6, hy - s * 0.75 + Math.sin(t * 1.6) * s * 0.06);
        ctx.font = '600 ' + Math.round(s * 0.24) + 'px serif';
        ctx.fillText('z', s * 0.9, hy - s * 1.05 + Math.sin(t * 1.6 + 1) * s * 0.06);
      }

      ctx.restore();
    }

    function drawFood() {
      if (!state.food) return;
      var f = state.food;
      var g = petGeometry();
      ctx.save();
      ctx.translate(g.cx + f.x, g.cy + f.y);
      ctx.rotate(f.rot || 0);
      ctx.fillStyle = '#C99A5E';
      ctx.beginPath(); ctx.ellipse(0, 0, 26, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#B4844C';
      ctx.beginPath(); ctx.ellipse(0, -3, 18, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawHearts() {
      state.hearts.forEach(function (h) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, h.life * 1.5);
        ctx.fillStyle = '#D08A8A';
        var s2 = 9 + (1 - h.life) * 8;
        ctx.beginPath();
        ctx.moveTo(h.x, h.y + s2 * 0.3);
        ctx.bezierCurveTo(h.x - s2, h.y - s2 * 0.6, h.x, h.y - s2 * 1.3, h.x, h.y - s2 * 0.7);
        ctx.bezierCurveTo(h.x, h.y - s2 * 1.3, h.x + s2, h.y - s2 * 0.6, h.x, h.y + s2 * 0.3);
        ctx.fill();
        ctx.restore();
      });
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (!last) last = now;
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      if (state.blink > 0) state.blink -= dt;
      else if (Math.random() < 0.006) state.blink = 0.16;

      if (state.timer > 0) {
        state.timer -= dt;
        if (state.timer <= 0 && state.mood !== 'sleep') state.mood = 'idle';
      }

      state.head.y += (0 - state.head.y) * Math.min(1, dt * 8);
      state.bodySquash += (1 - state.bodySquash) * Math.min(1, dt * 9);

      if (state.food) {
        state.food.life -= dt;
        state.food.x += (0 - state.food.x) * Math.min(1, dt * 4);
        state.food.y += (0 - state.food.y) * Math.min(1, dt * 4);
        state.food.rot += dt * 6;
        if (state.food.life <= 0) state.food = null;
      }
      state.hearts = state.hearts.filter(function (h) {
        h.life -= dt; h.y -= dt * 40;
        return h.life > 0;
      });

      /* 背景 */
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#F3ECDC');
      bg.addColorStop(1, '#E4DAC4');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      /* 地面 */
      ctx.fillStyle = 'rgba(122,145,110,.18)';
      ctx.beginPath();
      ctx.ellipse(W / 2, H * 0.92, W * 0.55, H * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      drawPet();
      drawFood();
      drawHearts();
    }
    raf = requestAnimationFrame(frame);

    /* ---------- 交互 ---------- */
    function hit(x, y) {
      var g = petGeometry();
      var dx = x - g.cx, dy = y - g.cy;
      var s = g.s;
      if (Math.hypot(dx, dy + s * 0.55) < s * 0.72) return 'head';
      if (Math.abs(dx) < s * 0.9 && dy > s * 0.15 && dy < s * 0.75) return 'belly';
      if (Math.hypot(dx + s * 0.44, dy - s * 0.82) < s * 0.3) return 'paw';
      if (Math.hypot(dx - s * 0.44, dy - s * 0.82) < s * 0.3) return 'paw';
      if (dx > s * 0.5 && dy < s * 0.6) return 'tail';
      return 'body';
    }

    function react(zone) {
      if (state.mood === 'sleep') {
        state.mood = 'idle';
        state.timer = 0;
        if (audio && state.soundOn) audio.zzz();
        return zone;
      }
      if (zone === 'head') {
        state.head.y = -10;
        state.mood = 'happy';
        state.timer = 1.2;
        if (state.soundOn) audio.purr();
      } else if (zone === 'belly') {
        state.bodySquash = 0.86;
        state.mood = 'laugh';
        state.timer = 1.4;
        if (state.soundOn) audio.giggle();
      } else if (zone === 'paw') {
        state.head.y = -6;
        state.mood = 'laugh';
        state.timer = 1.0;
        if (state.soundOn) audio.giggle();
      } else if (zone === 'tail') {
        state.head.y = -4;
        state.mood = 'happy';
        state.timer = 0.9;
        if (state.soundOn) audio.pop();
      } else {
        state.mood = 'happy';
        state.timer = 1.0;
        if (state.soundOn) audio.purr();
      }
      var g = petGeometry();
      for (var i = 0; i < 3; i++) {
        state.hearts.push({
          x: g.cx + (Math.random() - 0.5) * g.s * 0.9,
          y: g.cy - g.s * 1.35,
          life: 1 + Math.random() * 0.5
        });
      }
      return zone;
    }

    cv.addEventListener('pointerdown', function (e) {
      var r = cv.getBoundingClientRect();
      react(hit(e.clientX - r.left, e.clientY - r.top));
    });

    /* ---------- 变声复读 ---------- */
    var recorder = null, chunks = [], stream = null, playing = null;
    var cancelled = false;   // 用户还没等麦克风就绪就松手了

    function startTalking() {
      var c = audio.ctx();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        return Promise.reject(new Error('这个浏览器不支持录音'));
      }
      chunks = [];
      cancelled = false;
      var gum = navigator.mediaDevices.getUserMedia({ audio: true });
      /* 有些环境（无麦克风 / 权限弹窗被挡）会一直挂住，加个超时 */
      var timeout = new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('没拿到麦克风，检查一下浏览器权限')); }, 10000);
      });
      return Promise.race([gum, timeout]).then(function (s) {
        /* 松手太早：立刻关掉麦克风，别让它一直开着 */
        if (cancelled) {
          try { s.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          return false;
        }
        stream = s;
        recorder = new MediaRecorder(s);
        recorder.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        recorder.start();
        state.mood = 'talk';
        state.timer = 0;
        return true;
      });
    }

    function stopTalking() {
      return new Promise(function (resolve) {
        if (!recorder) { cancelled = true; state.mood = 'idle'; return resolve(false); }
        var rec = recorder;
        recorder = null;
        var settled = false;
        function done(ok) {
          if (settled) return;
          settled = true;
          resolve(ok);
        }
        /* 有些浏览器 onstop 不触发，兜底 */
        var watchdog = setTimeout(function () {
          state.mood = 'idle';
          try { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          done(false);
        }, 4000);
        rec.onstop = function () {
          clearTimeout(watchdog);
          try { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          var blob = new Blob(chunks, { type: chunks[0] ? chunks[0].type : 'audio/webm' });
          if (!blob.size) { state.mood = 'idle'; return done(false); }
          blob.arrayBuffer().then(function (buf) {
            var c = audio.ctx();
            if (!c) { state.mood = 'idle'; return done(false); }
            c.decodeAudioData(buf.slice(0), function (audioBuf) {
              var src = c.createBufferSource();
              src.buffer = audioBuf;
              src.playbackRate.value = 1.55;          // 变声：调高音调
              var g = c.createGain();
              g.gain.value = 1.0;
              src.connect(g); g.connect(c.destination);
              state.mood = 'talk';
              src.onended = function () { state.mood = 'idle'; playing = null; };
              playing = src;
              src.start();
              done(true);
            }, function () { state.mood = 'idle'; done(false); });
          }).catch(function () { state.mood = 'idle'; done(false); });
        };
        try {
          if (rec.state === 'recording') rec.requestData();
          rec.stop();
        } catch (e) { clearTimeout(watchdog); state.mood = 'idle'; done(false); }
      });
    }

    return {
      setModel: function (m) { model = m || {}; },
      setPhoto: function (img) { photo = img; },
      setMode: function (m) { mode = (m === 'photo' && photo) ? 'photo' : 'model'; },
      setSound: function (on) { state.soundOn = !!on; },
      pat: function () { return react('head'); },
      poke: function (zone) { return react(zone || 'body'); },
      feed: function () {
        state.food = { x: -W * 0.3, y: -H * 0.1, life: 0.9, rot: 0 };
        if (state.soundOn) audio.munch();
        state.mood = 'eat';
        state.timer = 2.2;
      },
      sleep: function () {
        if (state.mood === 'sleep') { state.mood = 'idle'; state.timer = 0; }
        else { state.mood = 'sleep'; state.timer = 0; if (state.soundOn) audio.zzz(); }
      },
      startTalking: startTalking,
      stopTalking: stopTalking,
      isTalking: function () { return !!playing || !!recorder; },
      destroy: function () {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
        try { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
        if (cv.parentNode) cv.parentNode.removeChild(cv);
      }
    };
  }

  window.PetPlay = { create: create };
})();
