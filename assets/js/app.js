/* =========================================================
   app.js — 路由、导航、启动
   ========================================================= */
(function () {
  'use strict';

  var view = document.getElementById('view');
  var nav = document.getElementById('nav');
  var navLinks = document.getElementById('navLinks');
  var burger = document.getElementById('burger');
  var destroyFn = null;
  var revealIO = null;

  /* ---------------- 路由解析 ---------------- */
  function parse() {
    var raw = (location.hash || '#/').replace(/^#/, '');
    var qi = raw.indexOf('?');
    var path = qi >= 0 ? raw.slice(0, qi) : raw;
    var qs = qi >= 0 ? raw.slice(qi + 1) : '';
    var seg = path.split('/').filter(Boolean);
    var query = {};
    if (qs) {
      qs.split('&').forEach(function (kv) {
        if (!kv) return;
        var i = kv.indexOf('=');
        var k = i >= 0 ? kv.slice(0, i) : kv;
        var v = i >= 0 ? kv.slice(i + 1) : '';
        try { query[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); }
        catch (e) { query[k] = v; }
      });
    }
    var name = seg[0] || 'home';
    var id = '';
    if (seg[1]) { try { id = decodeURIComponent(seg[1]); } catch (e) { id = seg[1]; } }
    return { name: name, id: id, query: query, path: path };
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    var r = parse();
    if (destroyFn) { try { destroyFn(); } catch (e) { console.warn(e); } destroyFn = null; }
    window.UI.closeModal();

    var page;
    try {
      if (r.name === 'home') page = window.Pages.home(r);
      else if (r.name === 'garden') page = window.Pages.garden(r);
      else if (r.name === 'memorial') page = window.Pages.memorial(r);
      else if (r.name === 'studio') page = window.Pages.studio(r);
      else if (r.name === 'play') page = window.Pages.play(r);
      else if (r.name === 'login') page = window.Pages.login(r);
      else if (r.name === 'start') page = window.Pages.start(r);
      else if (r.name === 'create') page = window.Wizard.create(r);
      else if (r.name === 'about') page = window.Pages.about(r);
      else page = notFound(r);
    } catch (e) {
      console.error(e);
      page = {
        html: '<section class="section"><div class="wrap center" style="padding:90px 0">' +
          '<h2 class="h2">页面出了点问题</h2><p class="lead" style="margin-top:16px">' + escapeHtml(e.message) + '</p>' +
          '<a class="btn btn--primary" style="margin-top:28px" href="#/">回到首页</a></div></section>'
      };
    }

    view.innerHTML = page.html;
    view._destroy = null;
    try {
      if (page.mount) page.mount(view);
    } catch (e) {
      console.error('[mount]', e);
    }
    destroyFn = view._destroy || null;

    // 导航高亮
    var activeMap = { home: 'home', garden: 'garden', memorial: 'garden', studio: 'studio', about: 'about', play: 'garden' };
    document.body.classList.toggle('is-play', r.name === 'play');
    var active = activeMap[r.name] || null;
    // 右上角：登录 / 昵称
    var navUser = document.getElementById('navUser');
    if (navUser) {
      var u = window.Store && window.Store.getUser ? window.Store.getUser() : null;
      navUser.textContent = u ? u.name : '登录';
      navUser.setAttribute('href', u ? '#/start' : '#/login');
      navUser.title = u ? '你好，' + u.name + '（点这里继续按照片生成）' : '登录 / 建档';
    }

    navLinks.querySelectorAll('a').forEach(function (a) {
      var route = a.getAttribute('data-route').replace('/', '') || 'home';
      a.classList.toggle('is-active', !!active && route === active);
    });
    navLinks.classList.remove('is-open');
    burger.setAttribute('aria-expanded', 'false');

    window.scrollTo(0, 0);
    observeReveals();
    document.title = titleOf(r);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function titleOf(r) {
    if (r.name === 'memorial') {
      var m = window.Store.get(r.id);
      if (m) return m.name + ' · 风车乐园';
    }
    var map = {
      home: '风车乐园 · 宠物乐园',
      garden: '乐园 · 风车乐园',
      studio: '模型工坊 · 风车乐园',
      play: '和它玩 · 风车乐园',

      create: '建一间小屋 · 风车乐园',
      login: '登录 · 风车乐园',
      start: '按照片生成形象 · 风车乐园',
      about: '关于 · 风车乐园'
    };
    return map[r.name] || '风车乐园 · 宠物乐园';
  }

  function notFound(r) {
    return {
      html: '<section class="section"><div class="wrap center" style="padding:100px 0">' +
        '<span class="eyebrow eyebrow--center">404</span>' +
        '<h2 class="h2" style="margin-top:18px">这里没有路</h2>' +
        '<p class="lead" style="margin-top:14px">你要找的页面不在乐园里。</p>' +
        '<a class="btn btn--primary" style="margin-top:30px" href="#/garden">回到乐园</a></div></section>'
    };
  }

  /* ---------------- 滚动出现 ---------------- */
  function observeReveals() {
    var items = document.querySelectorAll('.reveal:not(.is-in)');
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    if (!revealIO) {
      revealIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add('is-in');
            revealIO.unobserve(en.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    }
    items.forEach(function (el, i) {
      el.style.transitionDelay = Math.min(i * 60, 240) + 'ms';
      revealIO.observe(el);
    });
  }

  /* ---------------- 导航交互 ---------------- */
  burger.addEventListener('click', function () {
    var open = navLinks.classList.toggle('is-open');
    burger.setAttribute('aria-expanded', String(open));
  });

  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      nav.classList.toggle('is-scrolled', window.scrollY > 8);
      ticking = false;
    });
  }, { passive: true });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') window.UI.closeModal();
  });

  window.addEventListener('windmill:store-error', function () {
    window.UI.toast('保存失败：浏览器存储空间可能不足。请先到「关于 → 数据备份与恢复」导出备份。');
  });

  window.addEventListener('hashchange', render);

  /* ---------------- 启动 ---------------- */
  document.getElementById('year').textContent = new Date().getFullYear();

  if (location.protocol === 'file:') {
    var bar = document.createElement('div');
    bar.className = 'filebar';
    bar.innerHTML = '<b>文件模式</b><span>浏览器不允许这里保存照片和视频。请双击文件夹里的 start.cmd，用本地服务打开。</span>' +
      '<button class="filebar__x" type="button">知道了</button>';
    document.body.appendChild(bar);
    bar.querySelector('.filebar__x').onclick = function () { bar.remove(); };
  }

  try {
    var seeded = window.Store.seed();
    if (seeded && seeded.length) console.info('[风车乐园] 小屋 ' + seeded.length + ' 个');
  } catch (e) { console.warn('[seed]', e); }

  if (!location.hash) location.replace('#/');
  render();

  // WebGL 支持提示
  if (window.Pet3D && !window.Pet3D.supported()) {
    console.warn('[风车乐园] 当前浏览器不支持 WebGL，模型将以平面插画代替。');
  }
})();
