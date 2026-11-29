/* =========================================================
   views.js — 页面渲染
   window.Pages / window.UI
   ========================================================= */
(function () {
  'use strict';

  var S = window.Scenery, St = window.Store;
  var ICO = S.icon;

  /* ---------------- 小工具 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function has(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
  function daysWord(n) { return n > 0 ? n + ' 天' : '今天'; }

  var UI = {};
  var toastTimer = null;
  UI.toast = function (msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  };

  var modalPrev = null;
  UI.modal = function (opts) {
    var root = document.getElementById('modal');
    var ov = document.getElementById('overlay');
    if (!root || !ov) return;
    root.innerHTML = `<div class="modal__head"><h3 id="modalTitle">${esc(opts.title || '')}</h3>
      <button class="modal__x" aria-label="关闭">${ICO('close', 18)}</button></div>
      <div class="modal__body">${opts.body || ''}</div>`;
    root.setAttribute('aria-labelledby', 'modalTitle');
    root.hidden = false; ov.hidden = false;
    modalPrev = document.activeElement;
    document.body.style.overflow = 'hidden';
    var close = function () { UI.closeModal(); if (opts.onClose) opts.onClose(); };
    root.querySelector('.modal__x').onclick = close;
    ov.onclick = close;
    var x = root.querySelector('[data-close]');
    if (x) x.onclick = close;
    var f = root.querySelector('input,textarea,select,button:not(.modal__x)');
    if (f) setTimeout(function () { f.focus(); }, 60);
    root.onkeydown = function (e) {
      if (e.key !== 'Tab') return;
      var items = Array.prototype.slice.call(root.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'));
      if (!items.length) { e.preventDefault(); return; }
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    if (opts.onMount) opts.onMount(root, close);
    return root;
  };
  UI.closeModal = function () {
    var root = document.getElementById('modal');
    var ov = document.getElementById('overlay');
    if (root) { root.hidden = true; root.innerHTML = ''; root.onkeydown = null; }
    if (ov) { ov.hidden = true; ov.onclick = null; }
    document.body.style.overflow = '';
    if (modalPrev && modalPrev.focus) modalPrev.focus();
    modalPrev = null;
  };

  /** 异步填充照片 / 视频地址 */
  function hydrate(root, scope) {
    (root || document).querySelectorAll('[data-mid]').forEach(function (el) {
      var id = el.getAttribute('data-mid');
      St.mediaURL(id).then(function (url) {
        if (!url) return;
        if (el.tagName === 'VIDEO') { el.src = url; try { el.load(); } catch (e) {} }
        else {
          el.onload = function () { el.classList.add('is-loaded'); };
          el.src = url;
          if (el.complete) el.classList.add('is-loaded');
        }
      });
    });
  }
  UI.hydrate = hydrate;

  /* ---------------- 通用组件 ---------------- */
  function plotTag(m) {
    return `<span class="m-card__plot">${esc(St.plotLabel(m.plot))}</span>`;
  }

  function memCard(m) {
    var life = '';
    if (m.birth && m.passing) life = St.fmtDate(m.birth) + ' — ' + St.fmtDate(m.passing);
    else if (m.passing) life = '— ' + St.fmtDate(m.passing);
    return `<a class="m-card" href="#/memorial/${encodeURIComponent(m.id)}">
      <div class="m-card__art">
        ${plotTag(m)}
        ${S.portrait(m.species, m.coat, m.id.length * 13)}
      </div>
      <div class="m-card__body">
        <div class="m-card__name">${esc(m.name)}<small>${esc(m.breed || S.SPECIES_LABEL[m.species] || '')}</small></div>
        <div class="m-card__meta">${esc(life)}</div>
        <div class="m-card__foot">
          <span>${ICO('flower', 13)}${m.flowers || 0}</span>
          <span>${ICO('candle', 13)}${m.candles || 0}</span>
        </div>
      </div>
    </a>`;
  }

  function mediaTile(m, item) {
    if (item.kind === 'card') {
      return `<figure class="media-item">${S.memoryTile(item.motif, m.coat, m.id.length + (item.label || '').length, item.label || '', m.species)}
        <figcaption class="media-item__cap">${esc(item.label || '记忆卡')}</figcaption></figure>`;
    }
    if (item.kind === 'video') {
      return `<figure class="media-item media-item--video">
        <video data-mid="${esc(item.id)}" controls playsinline preload="metadata" style="background:#E4DCCB"></video>
        <span class="play-tri" aria-hidden="true"></span>
        <figcaption class="media-item__cap">视频${item.duration ? ' · ' + Math.round(item.duration) + 's' : ''}</figcaption></figure>`;
    }
    return `<figure class="media-item">
      <img data-mid="${esc(item.id)}" alt="${esc(m.name)}的照片" loading="lazy">
      <figcaption class="media-item__cap">${esc(item.caption || '照片')}</figcaption></figure>`;
  }

  /* =========================================================
     首页
     ========================================================= */
  function home() {
    var list = St.all().slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    var featured = list.slice(0, 4);
    var mediaCount = 0, statueCount = 0;
    list.forEach(function (m) {
      mediaCount += (m.media || []).filter(function (x) { return x.kind !== 'card'; }).length;
      if (m.model) statueCount++;
    });
    var plotState = St.plotState();
    var freeCount = St.PLOTS.filter(function (p) { return !plotState[p]; }).length;

    var html = `
    <section class="hero">
      <div class="hero__art">${S.parkScene()}</div>
      <div class="hero__veil"></div>
      <div class="hero__inner">
        <div class="hero__copy">
          <span class="eyebrow">宠物乐园 · Pet Paradise</span>
          <h1>让它在草地上，<br><em>再跑一次</em>。</h1>
          <p class="lead">三十六块草地，三十六间写着名字的小屋。照片、影像和一张能换成本尊的插画，都放在它的家里。</p>
          <div class="hero__cta">
            <a class="btn btn--primary btn--lg" href="#/create">建一间小屋 ${ICO('arrow', 16)}</a>
            <a class="btn btn--ghost btn--lg" href="#/garden">走进乐园</a>
          </div>
        </div>
        <div class="hero__stats">
          <div class="hero__stat"><b>${St.PLOTS.length}</b><span>块草地与门牌</span></div>
          <div class="hero__stat"><b>${list.length}</b><span>间小屋亮着灯</span></div>
          <div class="hero__stat"><b>${freeCount}</b><span>块空地还等着</span></div>
          <div class="hero__stat"><b>${statueCount}</b><span>张形象插画</span></div>
        </div>
      </div>
      <div class="hero__scroll" aria-hidden="true"></div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="sec-head reveal">
          <span class="eyebrow">三种方式，留住它</span>
          <h2 class="h2">不是忘记，是换一种<br>可以随时回去的方式。</h2>
        </div>
        <div class="features reveal">
          <article class="feature">
            <span class="feature__no">01 / 位置</span>
            <div class="feature__icon">${ICO('pin', 44)}</div>
            <h3>固定的家</h3>
            <p>乐园里有三十六块草地，每块草地上一间小屋，门口挂着一块写着它名字的木牌。认领之后，门牌号不会再变。</p>
            <a class="feature__link" href="#/garden">看看还有哪些空地 ${ICO('arrow', 14)}</a>
          </article>
          <article class="feature">
            <span class="feature__no">02 / 影像</span>
            <div class="feature__icon">${ICO('camera', 44)}</div>
            <h3>照片与视频</h3>
            <p>生前的照片、手机里那几段晃动的视频，都存进它的小屋。不会因为换手机而丢失，也不会被时间冲淡。</p>
            <a class="feature__link" href="#/create">上传第一张照片 ${ICO('arrow', 14)}</a>
          </article>
          <article class="feature">
            <span class="feature__no">03 / 模型</span>
            <div class="feature__icon">${ICO('cube', 44)}</div>
            <h3>平面形象</h3>
            <p>用毛色、体型和花纹画一张它的插画，可以选彩色、石膏或者铜。也可以直接上传照片，让形象换成它本来的样子。</p>
            <a class="feature__link" href="#/studio">去模型工坊 ${ICO('arrow', 14)}</a>
          </article>
        </div>
      </div>
    </section>

    <section class="section section--paper2">
      <div class="wrap garden-band">
        <div class="garden-band__art reveal">${S.gardenMap(plotState)}</div>
        <div class="garden-band__copy reveal">
          <span class="eyebrow">草 地 导 览</span>
          <h2 class="h2">走进乐园</h2>
          <p>三片草地，三十六间小屋。南坡草地的太阳最久，风车草坡的风最舒服，小溪草地夏天最凉快。每间小屋门口挂着一块木牌，上面是它的名字。</p>
          <ul class="garden-band__list">
            ${St.SECTIONS.map(function (s) {
              var n = St.PLOTS.filter(function (p) { return p[0] === s.key; }).length;
              return `<li><b>${esc(s.name)} · ${s.key}</b><span>${esc(s.note)} · ${n} 席</span></li>`;
            }).join('')}
          </ul>
          <a class="btn btn--ghost" style="margin-top:26px" href="#/garden">查看完整乐园地图 ${ICO('arrow', 15)}</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="sec-head sec-head--row reveal">
          <div>
            <span class="eyebrow">最近被想起的</span>
            <h2 class="h2">它们还在草地上</h2>
          </div>
          <a class="btn btn--quiet" href="#/garden">全部小屋 ${ICO('arrow', 14)}</a>
        </div>
        <div class="mem-grid">
          ${featured.map(memCard).join('')}
        </div>
      </div>
    </section>

    <section class="cta-band">
      <div class="cta-band__art">${S.ctaRings()}</div>
      <div class="wrap cta-band__inner">
        <div>
          <h2>如果还没准备好道别，<br>先存一张照片也好。</h2>
          <p>也可以直接进草地坐一会儿——它会自己走过来，在你旁边坐下。</p>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <a class="btn btn--lg btn--primary" href="#/create">开始建一间 ${ICO('arrow', 16)}</a>
          <a class="btn btn--lg" style="border-color:rgba(247,243,234,.42);color:#F7F3EA" href="#/garden">去草地看看</a>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) { hydrate(root); }
    };
  }

  /* =========================================================
     乐园
     ========================================================= */
  function garden(route) {
    var list = St.all();
    var state = St.plotState();
    var occupied = Object.keys(state).length;
    var free = St.PLOTS.length - occupied;
    var sorted = list.slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    var html = `
    <section class="page-head">
      <div class="wrap">
        <div class="crumbs"><a href="#/">首页</a><span>/</span><span>乐园</span></div>
        <h1 class="h1">三十六间小屋，<br>门都开着。</h1>
        <p class="lead">位置是固定的：认领之后，门牌号不会改变。点小屋进去看看它，或者点一块空地，给还没搬来的小家伙留个家。</p>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="garden-layout">
          <div class="map-card reveal">
            <div class="map-card__head">
              <h3>风车乐园 · 小屋分布图</h3>
              <span class="tiny">共 ${St.PLOTS.length} 座 · 已入住 ${occupied} · 空地 ${free}</span>
            </div>
            <div id="mapHost">${S.gardenMap(state)}</div>
          </div>
          <aside class="garden-side">
            <div class="side-panel reveal">
              <h4>图例</h4>
              <ul class="legend">
                <li><i class="taken"></i>已入住 · 点击进入小屋</li>
                <li><i class="free"></i>空地 · 点击认领</li>
                <li><i class="mine"></i>你建的小屋 · 屋顶有小旗</li>
                <li><i class="path"></i>小径、风车与小溪</li>
              </ul>
              <div class="empty-note">门牌号一经认领便固定不变。当前数据只保存在本机，请定期导出完整备份。</div>
            </div>
            <div class="side-panel reveal">
              <h4>已入住 · ${occupied}</h4>
              <div class="plot-list">
                ${sorted.map(function (m) {
                  return `<a href="#/memorial/${encodeURIComponent(m.id)}">
                    <span class="pno">${esc(m.plot)}</span>
                    <span class="pname">${esc(m.name)}</span>
                    <span class="pdot"></span></a>`;
                }).join('')}
              </div>
              <a class="btn btn--primary btn--block" style="margin-top:10px" href="#/start">认领一块草地</a>
            </div>
          </aside>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var host = root.querySelector('#mapHost');
        var tip = document.createElement('div');
        tip.className = 'map-tip';
        tip.setAttribute('aria-hidden', 'true');
        document.body.appendChild(tip);

        function showTip(e, g) {
          var plot = g.getAttribute('data-plot');
          var mid = g.getAttribute('data-mid');
          var m = mid ? St.get(mid) : null;
          tip.innerHTML = m
            ? `<b>${esc(m.name)}</b><span>${esc(St.plotLabel(plot))}</span>
               <span class="map-tip__d">${esc(St.fmtDate(m.birth))} — ${esc(St.fmtDate(m.passing))}</span>`
            : `<b>${esc(plot)}</b><span class="map-tip__free">空地，可以认领</span>`;
          tip.classList.add('is-on');
          var x = e.clientX, y = e.clientY;
          var w = tip.offsetWidth || 180;
          tip.style.left = Math.min(window.innerWidth - w - 12, x + 14) + 'px';
          tip.style.top = Math.max(8, y - 12) + 'px';
        }
        host.addEventListener('mousemove', function (e) {
          var g = e.target.closest('.plot');
          if (!g) { tip.classList.remove('is-on'); return; }
          showTip(e, g);
        });
        host.addEventListener('mouseleave', function () { tip.classList.remove('is-on'); });
        host.addEventListener('click', function (e) {
          var g = e.target.closest('.plot');
          if (!g) return;
          var mid = g.getAttribute('data-mid');
          if (mid) location.hash = '#/memorial/' + encodeURIComponent(mid);
          else location.hash = '#/create?plot=' + encodeURIComponent(g.getAttribute('data-plot'));
        });
        host.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          var g = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.plot') : null;
          if (!g) return;
          e.preventDefault();
          g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        hydrate(root);
      }
    };
  }

  /* =========================================================
     纪念馆
     ========================================================= */
  function memorial(route) {
    var m = St.get(route.id);
    if (!m) {
      return {
        html: `<section class="section"><div class="wrap center" style="padding:80px 0">
          <h2 class="h2">这个纪念馆找不到了</h2>
          <p class="lead" style="margin-top:16px">也许它已经被移除，或者链接有误。</p>
          <a class="btn btn--primary" style="margin-top:28px" href="#/garden">回到乐园</a></div></section>`
      };
    }

    var life = St.lifespan(m.birth, m.passing);
    var gone = St.daysSince(m.passing);
    var ann = St.anniversary(m.passing);
    var media = m.media || [];
    var model = m.model || { species: m.species, coat: m.coat, pattern: m.pattern, body: m.body, collar: m.collar, collarColor: m.collarColor, material: 'color' };
    var story = (m.story || []).filter(Boolean);
    var messages = m.messages || [];
    /* 选过真实照片就用照片当主形象，没选过才显示插画 */
    var usePhoto = m.appearance === 'photo' && !!m.photoPetId;

    var html = `
    <section class="mem-top">
      <div class="wrap">
        <div class="crumbs">
          <a href="#/">首页</a><span>/</span><a href="#/garden">乐园</a><span>/</span>
          <span>${esc(St.sectionOf(m.plot).name)}</span><span>/</span><span>${esc(m.plot)}</span>
        </div>

        <div class="mem-hero">
          <div class="mem-stage reveal${usePhoto ? ' mem-stage--photo' : ''}">
            <div class="mem-stage__floor" aria-hidden="true"></div>
            ${usePhoto
              ? `<img class="mem-stage__photo" id="memPhoto" alt="${esc(m.name)}的真实照片形象">`
              : `<canvas class="mem-stage__canvas" id="statue" aria-label="${esc(m.name)}的形象插画"></canvas>`}
            <div class="mem-stage__bar">
              ${usePhoto ? '' : `<div class="seg" id="matSeg">
                <button data-mat="color" class="${(model.material || 'stone') === 'color' ? 'is-on' : ''}">彩色</button>
                <button data-mat="stone" class="${(model.material || 'stone') === 'stone' ? 'is-on' : ''}">石膏</button>
                <button data-mat="bronze" class="${(model.material || 'stone') === 'bronze' ? 'is-on' : ''}">铜</button>
              </div>`}
              <span class="mem-stage__hint">${usePhoto ? '真实照片形象' : '平面插画 · 按参数变化'}</span>
              ${m.photoPetId ? `<button class="mem-stage__swap" data-swap-appearance type="button">${usePhoto ? '看插画' : '看真实照片'}</button>` : ''}
            </div>
          </div>

          <div class="mem-info reveal">
            <span class="eyebrow">${esc(S.SPECIES_LABEL[m.species] || '')} · ${esc(m.breed || '')}</span>
            <h1>${esc(m.name)}</h1>
            <div class="mem-info__sub">
              <span class="tag">${ICO('pin', 13)} ${esc(St.plotLabel(m.plot))} · 固定门牌</span>
              ${life ? `<span>相伴 ${esc(life)}</span>` : ''}
            </div>
            <div class="mem-info__dates">
              <span>${esc(St.fmtDate(m.birth) || '——')}</span><i>—</i><span>${esc(St.fmtDate(m.passing) || '——')}</span>
            </div>
            <div class="mem-info__since">
              ${gone > 0 ? `离开我们 ${gone} 天` : '今天还在'}${ann ? ` · 纪念日 ${ann.date}${ann.days ? '（还有 ' + daysWord(ann.days) + '）' : '（就是今天）'}` : ''}${m.playCount ? ` · 一起玩过 ${m.playCount} 次` : ''}
            </div>
            ${m.epitaph ? `<blockquote class="epitaph">${esc(m.epitaph)}</blockquote>` : '<blockquote class="epitaph">还没有写下想对它说的话。可以慢慢想，它不会催你。</blockquote>'}
            <div class="mem-info__acts">
              <a class="btn btn--primary" href="#/play/${encodeURIComponent(m.id)}">${ICO('paw', 16)} 去草地和它玩</a>
              <button class="btn btn--ghost" data-photo-pet type="button">${ICO('camera', 16)} 真实照片进草地</button>
              <button class="btn btn--ghost" data-tribute="flower">${ICO('flower', 16)} 送一束花</button>
              <button class="btn btn--ghost" data-tribute="candle">${ICO('candle', 16)} 点一盏灯</button>
              ${m.mine ? `<a class="btn btn--quiet" href="#/create?draft=${encodeURIComponent(m.id)}">${ICO('edit', 15)} 编辑资料</a>` : ''}
              <a class="btn btn--quiet" href="#/studio?for=${encodeURIComponent(m.id)}">${ICO('cube', 15)} 调整模型</a>
            </div>

            <div class="cert">
              <div class="cert__seal">小屋<br>门牌</div>
              <div>
                <div class="cert__t">门牌号</div>
                <div class="cert__v">${esc(St.plotLabel(m.plot))}</div>
                <div class="cert__d">${esc(St.fmtDate(m.passing))} 入住 · 固定门牌</div>
              </div>
            </div>
          </div>
        </div>

        <div class="mem-body">
          <div>
            <section class="block">
              <div class="block__head"><h2>它的一生</h2><span class="tiny">${story.length ? story.length + ' 段记忆' : ''}</span></div>
              ${story.length
                ? `<div class="story">${story.map(function (p, i) { return `<p class="${i === 0 ? 'first' : ''}">${esc(p)}</p>`; }).join('')}</div>`
                : `<div class="story"><p class="muted">还没有写下它的故事。可以在「编辑资料」里补上——第一次见面那天、它最爱吃的零食、最后一次散步。</p></div>`}
            </section>

            <section class="block">
              <div class="block__head">
                <h2>照片与影像</h2>
                <span class="tiny">${media.filter(function (x) { return x.kind !== 'card'; }).length ? media.filter(function (x) { return x.kind !== 'card'; }).length + ' 个文件' : '还没有上传'}</span>
              </div>
              <div class="media-grid" id="mediaGrid">
                ${media.map(function (x) { return mediaTile(m, x); }).join('')}
                <button class="media-more" data-upload>
                  <span>${ICO('upload', 22)}</span>
                  <span>上传照片或视频<br><span class="muted" style="font-size:11px">支持 jpg / png / mp4，存在本机</span></span>
                </button>
              </div>
            </section>
          </div>

          <aside class="mem-rail">
            <div class="side-panel">
              <h4>想它的时候</h4>
              <div class="tribute">
                <div class="tribute__row">
                  <button class="tribute-btn" data-tribute="flower">
                    <span class="tribute-btn__ico">${ICO('flower', 34)}</span>
                    <span><b>送花</b><span id="cntFlower">${m.flowers || 0} 束</span></span>
                  </button>
                  <button class="tribute-btn" data-tribute="candle">
                    <span class="tribute-btn__ico">${ICO('candle', 34)}</span>
                    <span><b>点灯</b><span id="cntCandle">${m.candles || 0} 盏</span></span>
                  </button>
                </div>
                <p class="fine">送花和点灯只是留个记号。真正被记住的，是你们之间那些没什么用的小事。</p>
              </div>
            </div>

            <div class="side-panel" style="margin-top:18px">
              <h4>留言 · ${messages.length}</h4>
              <div class="msg-list">
                ${messages.slice(0, 6).map(function (x) {
                  return `<div class="msg">
                    <div class="msg__head"><span class="msg__from">${esc(x.from)}</span><span class="msg__time">${esc(St.relTime(x.at))}</span></div>
                    <div class="msg__text">${esc(x.text)}</div></div>`;
                }).join('') || '<div class="msg"><div class="msg__text muted">还没有人留言。你可以第一个。</div></div>'}
              </div>
              <form class="msg-form" id="msgForm">
                <input class="input" name="from" placeholder="怎么称呼你" maxlength="16" autocomplete="off">
                <textarea class="textarea" name="text" placeholder="想对它说点什么…" maxlength="240" required style="min-height:86px"></textarea>
                <button class="btn btn--primary btn--block" type="submit">写下这句话</button>
              </form>
            </div>

            ${m.mine ? `<div class="side-panel" style="margin-top:18px">
              <h4>管理</h4>
              <p class="fine" style="margin-top:10px">这间小屋建立于 ${esc(St.fmtDate(new Date(m.createdAt).toISOString()))}。</p>
              <button class="btn btn--ghost btn--block" style="margin-top:12px" data-del>删除这间小屋</button>
            </div>` : ''}
          </aside>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        hydrate(root);

        /* 真实照片形象（选过照片时替换插画） */
        var photoEl = root.querySelector('#memPhoto');
        if (photoEl && m.photoPetId) {
          St.mediaURL(m.photoPetId).then(function (url) {
            if (!url) return;
            photoEl.onload = function () { photoEl.classList.add('is-on'); };
            photoEl.onerror = function () { photoEl.remove(); };
            photoEl.src = url;
          }).catch(function () {});
        }
        var swapBtn = root.querySelector('[data-swap-appearance]');
        if (swapBtn) {
          swapBtn.addEventListener('click', function () {
            St.update(m.id, { appearance: usePhoto ? 'model' : 'photo' });
            location.reload();
          });
        }

        /* 形象插画 */
        var canvas = root.querySelector('#statue');
        var viewer = null;
        if (canvas && window.Pet3D && window.Pet3D.supported()) {
          viewer = window.Pet3D.create(canvas, { autoRotate: true });
          if (viewer) {
            viewer.setModel(model);
            viewer.setMaterial(model.material || 'stone');
          }
        }
        if (!viewer && canvas) {
          canvas.style.display = 'none';
          var fallback = document.createElement('div');
          fallback.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;padding:20px';
          fallback.innerHTML = S.petBust(m.species, m.coat, { w: 220, h: 220 });
          canvas.parentNode.insertBefore(fallback, canvas.nextSibling);
        }
        var seg = root.querySelector('#matSeg');
        if (seg) {
          seg.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-mat]');
            if (!b) return;
            seg.querySelectorAll('button').forEach(function (x) { x.classList.remove('is-on'); });
            b.classList.add('is-on');
            var mat = b.getAttribute('data-mat');
            if (viewer) viewer.setMaterial(mat);
            if (m.mine) {
              m.model = m.model || {}; m.model.material = mat;
              St.update(m.id, { model: m.model });
            }
          });
        }

        /* 献花 / 点烛 */
        root.addEventListener('click', function (e) {
          var t = e.target.closest('[data-tribute]');
          if (t) {
            e.preventDefault();
            var kind = t.getAttribute('data-tribute');
            var nm = St.addTribute(m.id, kind);
            if (kind === 'flower') {
              var cf = root.querySelector('#cntFlower');
              if (cf) cf.textContent = nm.flowers + ' 束';
              petals(t);
              UI.toast('已在门口放了一束花。');
            } else {
              var cc = root.querySelector('#cntCandle');
              if (cc) cc.textContent = nm.candles + ' 盏';
              glow(t);
              UI.toast('给它点了一盏小灯。');
            }
            return;
          }
          if (e.target.closest('[data-photo-pet]')) {
            pickPhotoPet(m);
            return;
          }
          if (e.target.closest('[data-upload]')) {
            pickFiles(root, m);
            return;
          }
          if (e.target.closest('[data-del]')) {
            UI.modal({
              title: '删除纪念馆',
              body: `<p style="line-height:1.95">删除后，${esc(m.name)} 的照片、影像、留言和这块草地都会一并移除，且无法恢复。这块草地会重新变成空地。</p>
                <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:26px">
                  <button class="btn btn--ghost" data-close>再想想</button>
                  <button class="btn btn--primary" id="doDel">确认删除</button>
                </div>`,
              onMount: function (mr, close) {
                mr.querySelector('#doDel').onclick = function () {
                  St.remove(m.id);
                  close();
                  UI.toast('小屋已移除。');
                  location.hash = '#/garden';
                };
              }
            });
          }
        });

        /* 留言 */
        var form = root.querySelector('#msgForm');
        if (form) {
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var from = form.from.value.trim() || '一位来访者';
            var text = form.text.value.trim();
            if (!text) return;
            St.addMessage(m.id, { from: from, text: text });
            form.text.value = '';
            UI.toast('已写下。');
            var rail = root.querySelector('.mem-rail');
            var box = rail.querySelector('.msg-list');
            var node = document.createElement('div');
            node.className = 'msg';
            node.innerHTML = `<div class="msg__head"><span class="msg__from">${esc(from)}</span><span class="msg__time">刚刚</span></div><div class="msg__text">${esc(text)}</div>`;
            if (box.querySelector('.muted')) box.innerHTML = '';
            box.insertBefore(node, box.firstChild);
          });
        }

        root._viewer = viewer;
        root._destroy = function () { if (viewer) viewer.destroy(); };
      },
      destroy: function () {}
    };
  }

  function petals(anchor) {
    var r = anchor.getBoundingClientRect();
    for (var i = 0; i < 7; i++) {
      var p = document.createElement('span');
      p.className = 'petal';
      p.style.left = (r.left + r.width / 2 + (Math.random() - 0.5) * 40) + 'px';
      p.style.top = (r.top + window.scrollY + 10) + 'px';
      p.style.setProperty('--dx', ((Math.random() - 0.5) * 90).toFixed(0) + 'px');
      p.style.setProperty('--rot', (Math.random() * 360).toFixed(0) + 'deg');
      p.style.animationDelay = (i * 0.06) + 's';
      document.body.appendChild(p);
      setTimeout(function (el) { return function () { el.remove(); }; }(p), 5600);
    }
  }
  function glow(anchor) {
    anchor.classList.add('is-glow');
    setTimeout(function () { anchor.classList.remove('is-glow'); }, 1200);
  }

  function pickFiles(root, m) {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*,video/*';
    inp.multiple = true;
    inp.onchange = function () {
      var files = Array.prototype.slice.call(inp.files || []);
      if (!files.length) return;
      UI.toast('正在保存 ' + files.length + ' 个文件…');
      var chain = Promise.resolve(), done = [];
      files.forEach(function (f) {
        chain = chain.then(function () {
          return St.addMedia(f).then(function (meta) { done.push(meta); });
        });
      });
      chain.then(function () {
        St.addMediaTo(m.id, done);
        UI.toast('已保存 ' + done.length + ' 个文件。');
        _reroute();
      }).catch(function (e) {
        console.warn(e);
        UI.toast('保存失败，可能是浏览器空间不足。');
      });
    };
    inp.click();
  }
  function _reroute() {
    var h = location.hash;
    location.hash = '#/garden';
    setTimeout(function () { location.hash = h; }, 0);
  }
  UI.reroute = function () {
    var h = location.hash;
    location.hash = '#/garden';
    setTimeout(function () { location.hash = h; }, 0);
  };

  /* =========================================================
     形象工坊
     ========================================================= */
  function studio(route) {
    var forId = route.query.for || '';
    var target = forId ? St.get(forId) : null;
    var base = target && target.model ? target.model : (target ? {
      species: target.species, coat: target.coat, pattern: target.pattern,
      body: target.body, collar: target.collar, collarColor: target.collarColor, material: 'stone'
    } : Object.assign({}, window.Pet3D.DEFAULT_MODEL));

    var model = Object.assign({}, base);
    if (!model.material) model.material = 'stone';

    var COATS = ['#C79A63', '#E8E2D4', '#8A8F94', '#5A4A3E', '#C08A76', '#B9A98C', '#2F3436', '#D9C7A7'];
    var COLLARS = ['#C69B97', '#AE8752', '#41604D', '#7C6A55'];

    var html = `
    <section class="page-head">
      <div class="wrap">
        <div class="crumbs"><a href="#/">首页</a><span>/</span><span>模型工坊</span></div>
        <h1 class="h1">把它做出来，<br>再好好看一次。</h1>
        <p class="lead">选物种、体型、毛色和花纹，画一张它的平面插画。可以换成石膏或铜的色调，也可以上传照片取色。</p>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        ${target ? `<div class="studio-banner">正在为 <b>${esc(target.name)}</b>（${esc(St.plotLabel(target.plot))}）调整模型 · <a href="#/memorial/${encodeURIComponent(target.id)}">回到小屋</a></div>` : ''}
        <div class="studio">
          <div class="stage reveal">
            <div class="stage__inner">
              <div class="stage__floor" aria-hidden="true"></div>
              <canvas id="studioCanvas" aria-label="宠物形象预览"></canvas>
              <div class="stage__top">
                <span class="tag tag--gold" id="stageLabel">汉白玉</span>
                <span class="tag tag--plain" id="stageSpecies">猫 · 中型</span>
              </div>
            </div>
            <div class="stage__bottom">
              <div class="seg" id="matSeg">
                <button data-mat="color" class="${model.material === 'color' ? 'is-on' : ''}">彩色</button>
                <button data-mat="stone" class="${model.material === 'stone' ? 'is-on' : ''}">石膏</button>
                <button data-mat="bronze" class="${model.material === 'bronze' ? 'is-on' : ''}">铜</button>
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn btn--quiet btn--sm" id="spin" aria-pressed="true">${ICO('refresh', 14)} 自动旋转</button>
                <button class="btn btn--quiet btn--sm" id="resetView">视角复位</button>
              </div>
            </div>
          </div>

          <aside class="studio-panel reveal">
            <div class="photo-fit">
              <div class="photo-fit__head">
                <b>用照片生成</b>
                <button class="photo-fit__btn" id="photoBtn" type="button">选照片</button>
              </div>
              <p class="fine" style="margin-top:6px">从照片里取毛色和花纹，套到模型上。最多 3 张，只在本地处理。</p>
              <div class="photo-fit__out" id="photoOut"></div>
            </div>
            <div class="ctrl">
              <div class="ctrl__label">物种 <b id="lbSpecies">猫</b></div>
              <div class="opts" data-group="species">
                <button class="opt" data-v="cat">猫</button>
                <button class="opt" data-v="dog">犬</button>
                <button class="opt" data-v="rabbit">兔</button>
              </div>
            </div>
            <div class="ctrl">
              <div class="ctrl__label">体型 <b id="lbBody">中型</b></div>
              <div class="opts" data-group="body">
                <button class="opt" data-v="small">小型</button>
                <button class="opt" data-v="medium">中型</button>
                <button class="opt" data-v="large">大型</button>
              </div>
            </div>
            <div class="ctrl">
              <div class="ctrl__label">毛色 <b id="lbCoat">—</b></div>
              <div class="swatches" data-group="coat">
                ${COATS.map(function (c) { return `<button class="swatch" data-v="${c}" style="background:${c}" aria-label="毛色 ${c}"></button>`; }).join('')}
                <label class="swatch swatch--custom" title="自定义颜色">
                  <input type="color" id="customCoat" value="${model.coat}">
                </label>
              </div>
            </div>
            <div class="ctrl">
              <div class="ctrl__label">花纹 <b id="lbPattern">纯色</b></div>
              <div class="opts" data-group="pattern">
                <button class="opt" data-v="solid">纯色</button>
                <button class="opt" data-v="patch">奶牛</button>
                <button class="opt" data-v="tabby">虎斑</button>
                <button class="opt" data-v="socks">白袜</button>
              </div>
            </div>
            <div class="ctrl">
              <div class="ctrl__label">项圈 <b id="lbCollar">无</b></div>
              <div class="opts" data-group="collar">
                <button class="opt" data-v="none">无</button>
                <button class="opt" data-v="tag">名牌</button>
                <button class="opt" data-v="bell">铃铛</button>
                <button class="opt" data-v="ribbon">蝴蝶结</button>
              </div>
              <div class="swatches" data-group="collarColor" style="margin-top:4px">
                ${COLLARS.map(function (c) { return `<button class="swatch" data-v="${c}" style="background:${c};width:22px;height:22px" aria-label="项圈颜色 ${c}"></button>`; }).join('')}
              </div>
            </div>
            <div class="panel-foot">
              <p class="fine">形象是程序按参数画的平面插画，不是照片扫描。上传照片可以读出毛色和花纹，自动套到插画上。</p>
              <button class="btn btn--primary btn--block" id="saveModel">${target ? '保存到这间小屋' : '用这个模型建一间小屋'}</button>
              ${target ? `<a class="btn btn--ghost btn--block" href="#/memorial/${encodeURIComponent(target.id)}">回到小屋</a>` : ''}
            </div>
          </aside>
        </div>
      </div>
    </section>`;

    var LABEL = {
      species: { cat: '猫', dog: '犬', rabbit: '兔' },
      body: { small: '小型', medium: '中型', large: '大型' },
      pattern: { solid: '纯色', patch: '奶牛', tabby: '虎斑', socks: '白袜' },
      collar: { none: '无', tag: '名牌', bell: '铃铛', ribbon: '蝴蝶结' }
    };
    var MATNAME = { color: '彩色', stone: '石膏', bronze: '铜' };

    return {
      html: html,
      mount: function (root) {
        var canvas = root.querySelector('#studioCanvas');
        var viewer = window.Pet3D.supported() ? window.Pet3D.create(canvas, { autoRotate: true }) : null;
        if (viewer) { viewer.setModel(model); viewer.setMaterial(model.material); }
        else {
          canvas.parentNode.innerHTML = '<div style="display:grid;place-items:center;height:100%;padding:30px">' +
            S.petBust(model.species, model.coat, { w: 240, h: 240 }) +
            '<p class="fine" style="margin-top:12px">当前浏览器不支持画布渲染，无法预览形象。</p></div>';
        }

        function sync() {
          if (viewer) { viewer.setModel(model); viewer.setMaterial(model.material); }
          root.querySelector('#lbSpecies').textContent = LABEL.species[model.species];
          root.querySelector('#lbBody').textContent = LABEL.body[model.body];
          root.querySelector('#lbCoat').textContent = model.coat.toUpperCase();
          root.querySelector('#lbPattern').textContent = LABEL.pattern[model.pattern];
          root.querySelector('#lbCollar').textContent = LABEL.collar[model.collar];
          root.querySelector('#stageLabel').textContent = MATNAME[model.material];
          root.querySelector('#stageSpecies').textContent = LABEL.species[model.species] + ' · ' + LABEL.body[model.body];
          root.querySelectorAll('[data-group]').forEach(function (g) {
            var key = g.getAttribute('data-group');
            g.querySelectorAll('.swatch[data-v],.opt[data-v]').forEach(function (b) {
              b.classList.toggle('is-on', b.getAttribute('data-v').toLowerCase() === String(model[key]).toLowerCase());
            });
          });
        }
        sync();

        root.addEventListener('click', function (e) {
          var opt = e.target.closest('.opt[data-v],.swatch[data-v]');
          if (opt) {
            var group = opt.closest('[data-group]').getAttribute('data-group');
            model[group] = opt.getAttribute('data-v');
            sync();
            return;
          }
          var matBtn = e.target.closest('button[data-mat]');
          if (matBtn) {
            model.material = matBtn.getAttribute('data-mat');
            root.querySelectorAll('#matSeg button').forEach(function (b) { b.classList.remove('is-on'); });
            matBtn.classList.add('is-on');
            if (viewer) viewer.setMaterial(model.material);
            root.querySelector('#stageLabel').textContent = MATNAME[model.material];
            return;
          }
          if (e.target.closest('#spin')) {
            var btn = e.target.closest('#spin');
            var on = btn.getAttribute('aria-pressed') !== 'true';
            btn.setAttribute('aria-pressed', String(on));
            btn.style.opacity = on ? '1' : '.55';
            if (viewer) viewer.setAutoRotate(on);
            return;
          }
          if (e.target.closest('#resetView')) { if (viewer) viewer.resetView(); return; }
          if (e.target.closest('#saveModel')) {
            var finish = function (scanId) {
              if (scanId) model.scanId = scanId;
              if (target) {
                target.model = Object.assign({}, model);
                target.coat = model.coat;
                target.pattern = model.pattern;
                target.species = model.species;
                target.body = model.body;
                St.update(target.id, {
                  model: target.model, coat: target.coat, pattern: target.pattern,
                  species: target.species, body: target.body
                });
                UI.toast(scanId ? '立体模型已保存到这间小屋。' : '模型已保存。');
              } else {
                var m = St.create({
                  name: '未命名',
                  species: model.species,
                  coat: model.coat,
                  pattern: model.pattern,
                  body: model.body,
                  model: Object.assign({}, model)
                });
                UI.toast('已留下一块空地，接着补充资料吧。');
                location.hash = '#/create?draft=' + encodeURIComponent(m.id);
              }
            };
            finish(null);
          }
        });

        var custom = root.querySelector('#customCoat');
        if (custom) custom.addEventListener('input', function () { model.coat = custom.value; sync(); });

        /* ---- 用照片生成 ---- */
        var photoBtn = root.querySelector('#photoBtn');
        var photoOut = root.querySelector('#photoOut');
        var PF = { solid: '纯色', patch: '奶牛', tabby: '虎斑', socks: '白袜' };
        var fileIn = document.createElement('input');
        fileIn.type = 'file';
        fileIn.accept = 'image/*';
        fileIn.multiple = true;
        if (photoBtn) {
          photoBtn.addEventListener('click', function () { fileIn.click(); });
          fileIn.onchange = function () {
            var files = Array.prototype.slice.call(fileIn.files || []).slice(0, 3);
            if (!files.length) return;
            if (!window.PhotoModel) { UI.toast('照片分析脚本没加载。'); return; }
            UI.toast('正在看照片…');
            Promise.all(files.map(function (f) {
              return window.PhotoModel.analyzeFile(f).catch(function () { return null; });
            })).then(function (list) {
              var r = window.PhotoModel.combine(list.filter(Boolean));
              if (!r) { UI.toast('这张照片没读出内容，换一张正面一点的。'); return; }
              model.coat = r.coat;
              model.secondary = r.secondary;
              model.pattern = r.pattern;
              sync();
              if (photoOut) {
                photoOut.classList.add('is-on');
                photoOut.innerHTML =
                  '<img src="' + URL.createObjectURL(files[0]) + '" alt="">' +
                  '<div style="display:flex;flex-wrap:wrap;gap:5px">' +
                  '<span class="chip"><i style="background:' + r.coat + '"></i>毛色 ' + r.coat.toUpperCase() + '</span>' +
                  (r.pattern !== 'solid' ? '<span class="chip"><i style="background:' + r.secondary + '"></i>花纹色 ' + r.secondary.toUpperCase() + '</span>' : '') +
                  '<span class="chip">' + PF[r.pattern] + '</span></div>';
              }
              UI.toast('已按照片调成：' + PF[r.pattern] + '，毛色 ' + r.coat.toUpperCase());
            });
            fileIn.value = '';
          };
        }

        root._destroy = function () { if (viewer) viewer.destroy(); };
      }
    };
  }

  /* =========================================================
     真实照片宠物 · 单图本地抠图，进入私人草地
     ========================================================= */
  function pickPhotoPet(m) {
    UI.modal({
      title: '把真实的小猫养在草地上',
      body: `<p style="line-height:1.9">选择一张主体完整、背景简单的照片。浏览器会在本地抠图，不会上传图片。</p>
        <p style="line-height:1.8;font-size:12px;color:var(--muted)">这是保留真实照片的平面形象，草地和访客也都是平面的。</p>
        <input id="petPhotoFile" type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <label class="photo-pet-drop" for="petPhotoFile">
          ${ICO('upload', 25)}<b>${m.photoPetId ? '换一张真实照片' : '选择小猫照片'}</b>
          <span>支持 JPG / PNG / WebP · 不超过 20 MB<br>正面或侧面、四肢尽量完整的效果更好</span>
        </label>
        <div class="photo-pet-preview ${m.photoPetId ? 'is-on' : ''}" id="petPhotoPreview">
          ${m.photoPetId ? `<img data-mid="${esc(m.photoPetId)}" alt="当前真实照片形象">` : ''}
        </div>
        <p id="petPhotoStatus" style="min-height:24px;margin-top:12px;font-size:12px;color:var(--muted);line-height:1.7">${m.photoPetId ? '当前已保存一张真实照片。选择新照片后会替换它。' : '还没有选择照片。'}</p>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px">
          <button class="btn btn--ghost" data-close type="button">取消</button>
          <button class="btn btn--primary" id="savePhotoPet" type="button" disabled>保存并进入草地</button>
        </div>`,
      onMount: function (mr, close) {
        hydrate(mr);
        var input = mr.querySelector('#petPhotoFile');
        var preview = mr.querySelector('#petPhotoPreview');
        var status = mr.querySelector('#petPhotoStatus');
        var save = mr.querySelector('#savePhotoPet');
        var pickedBlob = null, pickedName = '', busy = false, pickedAnalysis = null;

        input.addEventListener('change', function () {
          var file = input.files && input.files[0];
          if (!file) return;
          if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024) {
            UI.toast('请选择 20 MB 以内的 JPG、PNG 或 WebP 图片。');
            input.value = '';
            return;
          }
          pickedBlob = null; save.disabled = true;
          preview.classList.remove('is-on'); preview.innerHTML = '';
          status.textContent = '正在本地识别小猫并清理背景…';
          var url = URL.createObjectURL(file);
          var img = new Image();
          img.onload = function () {
            var canvas = null;
            try { canvas = window.Photogram && window.Photogram.cutout(img, 512); } catch (err) { canvas = null; }
            URL.revokeObjectURL(url);
            if (!canvas) {
              status.textContent = '没有清楚识别出主体。请换一张背景更简单、小猫更完整的照片。';
              preview.classList.remove('is-on');
              return;
            }
            preview.innerHTML = ''; preview.appendChild(canvas); preview.classList.add('is-on');
            var analysis = null;
            try { analysis = window.PhotoModel ? window.PhotoModel.analyzeSource(canvas) : null; } catch (err2) { analysis = null; }
            pickedAnalysis = analysis;
            if (analysis) {
              var PNAME = { solid: '纯色', patch: '奶牛', tabby: '虎斑', socks: '白袜' };
              status.innerHTML = '从照片读到：毛色 <b style="color:' + analysis.coat + '">' + analysis.coat.toUpperCase() + '</b>'
                + (analysis.pattern !== 'solid' ? ' · 花纹 <b style="color:' + analysis.secondary + '">' + analysis.secondary.toUpperCase() + '</b>' : '')
                + ' · ' + (PNAME[analysis.pattern] || '纯色')
                + '<br><span style="color:var(--muted)">保存后卡通形象也会换成这个毛色和花纹。</span>';
            } else {
              status.textContent = '这是抠图预览。确认边缘和主体完整后再保存。';
            }
            canvas.toBlob(function (blob) {
              if (!blob) { status.textContent = '透明图片生成失败，请换一张照片再试。'; return; }
              pickedBlob = blob; pickedName = file.name; save.disabled = false;
            }, 'image/png');
          };
          img.onerror = function () {
            URL.revokeObjectURL(url);
            status.textContent = '这张图片无法读取，请换一张照片。';
          };
          img.src = url;
        });

        save.onclick = function () {
          if (!pickedBlob || busy) return;
          busy = true; save.disabled = true; save.textContent = '正在保存…';
          St.addCutout(pickedBlob, pickedName).then(function (meta) {
            var oldId = m.photoPetId;
            var baseModel = m.model || {
              species: m.species, body: m.body, coat: m.coat,
              pattern: m.pattern, collar: m.collar, collarColor: m.collarColor
            };
            var nextModel = Object.assign({}, baseModel);
            if (pickedAnalysis) {
              nextModel.coat = pickedAnalysis.coat;
              nextModel.secondary = pickedAnalysis.secondary;
              nextModel.pattern = pickedAnalysis.pattern;
            }
            St.update(m.id, {
              photoPetId: meta.id,
              appearance: 'photo',
              model: nextModel,
              coat: nextModel.coat,
              pattern: nextModel.pattern
            });
            if (oldId && oldId !== meta.id) St.deleteCutout(oldId).catch(function () {});
            close();
            UI.toast('真实照片形象已保存。');
            var target = '#/play/' + encodeURIComponent(m.id);
            if (location.hash === target) UI.reroute(); else location.hash = target;
          }).catch(function () {
            busy = false; save.disabled = false; save.textContent = '保存并进入草地';
            status.textContent = '保存失败。请检查浏览器的本地存储权限后再试。';
          });
        };
      }
    });
  }

  /* =========================================================
     草地 · 可走动的实体空间
     ========================================================= */
  /* =========================================================
     和它玩（Talking Tom 式：一个会学你说话的宠物）
     ========================================================= */
  function play(route) {
    var m = St.get(route.id);
    if (!m) {
      return {
        html: `<section class="section"><div class="wrap center" style="padding:80px 0">
          <h2 class="h2">这个小家伙找不到了</h2>
          <p class="lead" style="margin-top:16px">也许小屋已经被移除，或者链接有误。</p>
          <a class="btn btn--primary" style="margin-top:28px" href="#/garden">回到乐园</a></div></section>`
      };
    }
    var model = m.model || {
      species: m.species, coat: m.coat, pattern: m.pattern, body: m.body,
      collar: m.collar, collarColor: m.collarColor
    };
    var usePhoto = m.appearance === 'photo' && !!m.photoPetId;

    var html = `
    <section class="tom">
      <div class="tom__stage" id="tomStage">
        <div class="tom__top">
          <a class="play__back" href="#/memorial/${encodeURIComponent(m.id)}">${ICO('arrowLeft', 15)} 回到小屋</a>
          <div class="tom__who"><b>${esc(m.name)}</b><span>${esc(St.plotLabel(m.plot))}</span></div>
          <div class="tom__status" id="tomStatus">摸摸它，或者按住麦克风说句话，它会用怪声音学一遍</div>
        </div>

        <div class="tom__bar" role="toolbar" aria-label="和它互动">
          <button class="tom__btn tom__btn--mic" data-tom="talk" type="button" aria-label="按住说话">
            <span class="tom__mic-dot"></span><b>按住说话</b>
          </button>
          <button class="tom__btn" data-tom="pat" type="button">${ICO('paw', 19)}<span>摸摸</span></button>
          <button class="tom__btn" data-tom="feed" type="button">${ICO('bone', 19)}<span>喂食</span></button>
          <button class="tom__btn" data-tom="sleep" type="button">${ICO('candle', 19)}<span>睡觉</span></button>
          <button class="tom__btn" data-tom="photo" type="button">${ICO('camera', 19)}<span>${usePhoto ? '卡通形象' : '真实照片'}</span></button>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var stage = root.querySelector('#tomStage');
        var statusEl = root.querySelector('#tomStatus');
        var hintDefault = '摸摸它，或者按住麦克风说句话，它会用怪声音学一遍';

        if (!window.PetPlay) {
          if (stage) stage.innerHTML = '<div class="play__fallback">互动组件没加载，刷新一下页面。</div>';
          return;
        }

        var pet = window.PetPlay.create(stage, { model: model, mode: usePhoto ? 'photo' : 'model' });
        pet.setModel(model);

        var photoImg = null;
        if (m.photoPetId) {
          St.mediaURL(m.photoPetId).then(function (url) {
            if (!url) return;
            var img = new Image();
            img.onload = function () {
              photoImg = img;
              pet.setPhoto(img);
              if (usePhoto) pet.setMode('photo');
            };
            img.src = url;
          }).catch(function () {});
        }

        function say(text, ms) {
          if (!statusEl) return;
          statusEl.textContent = text;
          clearTimeout(say._t);
          if (ms) say._t = setTimeout(function () { statusEl.textContent = hintDefault; }, ms);
        }

        var micBtn = root.querySelector('[data-tom="talk"]');
        var recording = false;

        function startRec(e) {
          if (e) e.preventDefault();
          if (recording) return;
          recording = true;
          if (micBtn) micBtn.classList.add('is-on');
          say('正在听…松开就学给你听');
          pet.startTalking().catch(function (err) {
            recording = false;
            if (micBtn) micBtn.classList.remove('is-on');
            say('麦克风打不开：' + (err && err.message ? err.message : '检查一下浏览器权限'), 4000);
          });
        }

        function stopRec(e) {
          if (e) e.preventDefault();
          if (!recording) return;
          recording = false;
          if (micBtn) micBtn.classList.remove('is-on');
          pet.stopTalking().then(function (okPlayed) {
            say(okPlayed ? '它在学你说话…' : '这句没录到，再试一次', 2600);
          });
        }

        if (micBtn) {
          micBtn.addEventListener('pointerdown', startRec);
          micBtn.addEventListener('pointerup', stopRec);
          micBtn.addEventListener('pointerleave', function (e) { if (recording) stopRec(e); });
          micBtn.addEventListener('pointercancel', stopRec);
          micBtn.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') startRec(e); });
          micBtn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') stopRec(e); });
        }

        root.addEventListener('click', function (e) {
          var btn = e.target.closest('[data-tom]');
          if (!btn || btn === micBtn) return;
          var act = btn.getAttribute('data-tom');
          if (act === 'pat') { pet.pat(); say('它被摸得很舒服', 2200); }
          else if (act === 'feed') { pet.feed(); say('它埋头吃起来了', 2400); }
          else if (act === 'sleep') { pet.sleep(); say('它趴下睡了（再点一次叫醒）', 2600); }
          else if (act === 'photo') {
            if (!m.photoPetId) { pickPhotoPet(m); return; }
            var nextPhoto = !(m.appearance === 'photo');
            m.appearance = nextPhoto ? 'photo' : 'model';
            St.update(m.id, { appearance: m.appearance });
            pet.setMode(nextPhoto ? 'photo' : 'model');
            btn.querySelector('span').textContent = nextPhoto ? '卡通形象' : '真实照片';
            say(nextPhoto ? '换成它的真实照片了' : '回到插画形象', 2200);
          }
        });

        /* 键盘：空格 = 摸摸 */
        function onKey(e) {
          if (e.code === 'Space' && !recording) {
            e.preventDefault();
            pet.pat();
          }
        }
        window.addEventListener('keydown', onKey);

        var origDestroy = root.__destroy;
        root.__cleanup = function () {
          window.removeEventListener('keydown', onKey);
          pet.destroy();
        };
      }
    };
  }

  function about() {
    var html = `
    <section class="page-head">
      <div class="wrap">
        <div class="crumbs"><a href="#/">首页</a><span>/</span><span>关于</span></div>
        <h1 class="h1">关于风车乐园</h1>
        <p class="lead">它更像一处很大的草地：有风车、有小溪、有三十六间小屋。每间屋子里，住着一只不在你身边的小家伙。</p>
      </div>
    </section>

    <section class="section section--tight">
      <div class="wrap about-grid">
        <div>
          <p class="quote-block">我们养过的动物，大多不会说话。它们只是每天在门口等你，把一生中最长的时间用来陪伴。所以当它们不在了，我们连一句“谢谢”都没能说出口。</p>

          <div class="about-list" style="margin-top:44px">
            <li><b>为什么是乐园</b><p>比起“安放”，我们更愿意用“搬家”。它没有消失，只是搬去了一个更大的草地：那里有它的房子、它的名字、它的玩具，和一群同样被爱着的小家伙。这个说法更容易接受，也更适合常常去看看。</p></li>
            <li><b>固定的门牌</b><p>乐园分三片草地，共三十六间小屋。每间小屋认领时绑定的门牌号（比如 A-03）此后不会变动——不会因为时间、续费或者系统迁移被换到别处。编号本身就是一种承诺。</p></li>
            <li><b>照片与影像</b><p>照片压到长边 1600 像素后保存，视频保留原文件。它们存在浏览器的 IndexedDB 里，不上传、不二次压缩，也不需要登录。</p></li>
            <li><b>平面形象</b><p>整站都是平面的：草地、小屋、宠物、访客，全部是 Canvas 和 SVG 画的，没有 3D 渲染。工坊里先选物种和体型，再挑毛色、花纹、项圈和色调，就能得到一张它的插画；上传照片还能读出主色和花纹自动套上去。</p></li>
            <li><b>送花与点灯</b><p>送一束花、点一盏灯、留一句话，都只是给自己留个记号。我们不做排行榜，也不提醒你“该去看看了”——想去的时候去就好。</p></li>
          </div>
        </div>

        <aside class="about-aside">
          <div class="side-panel">
            <h4>这个版本</h4>
            <ul class="about-list" style="margin-top:14px;border-top:0">
              <li style="padding-top:0"><b>纯前端原型</b><p>没有服务器，没有账号。小屋、照片、视频、留言全部保存在你这台电脑的浏览器里。清除站点数据或换浏览器，就看不到它们了。</p></li>
              <li><b>不上传任何东西</b><p>包括照片。它们从未离开这台设备。</p></li>
              <li><b>可以清理</b><p>在小屋底部或浏览器设置里删除数据即可，没有云端副本。</p></li>
            </ul>
          </div>
          <div class="side-panel" style="margin-top:18px" id="dataSafety">
            <h4>数据备份与恢复</h4>
            <p class="fine" style="margin-top:10px">完整备份包含小屋资料、留言、照片、视频、真实照片宠物的透明图和已生成的重建网格。换电脑或清理浏览器前，请先导出。</p>
            <div class="data-actions">
              <button class="btn btn--primary" id="exportBackup" type="button">导出完整备份</button>
              <button class="btn btn--ghost" id="restoreBackup" type="button">恢复备份</button>
            </div>
            <input id="restoreFile" type="file" accept="application/json,.json" hidden>
            <p class="fine" id="backupStatus" role="status" style="margin-top:10px">备份文件只在你选择的保存位置生成，不会上传到网络。</p>
          </div>
          <div class="side-panel" style="margin-top:18px">
            <ul class="about-list" style="margin-top:14px;border-top:0">
              <li style="padding-top:0"><b>需要后端</b><p>账号体系、对象存储（照片/视频）、门牌登记与实名管理、纪念日提醒。</p></li>
              <li><b>更多形象模板</b><p>现在的插画是按物种+体型生成的几套底稿；以后可以按品种细化（柯基、布偶、垂耳兔……），也支持上传照片当主形象。</p></li>
              <li><b>实体延伸</b><p>门口的木牌、纪念相册、周年那天的草地小聚。</p></li>
            </ul>
          </div>
          <div class="side-panel" style="margin-top:18px">
            <h4>项目与反馈</h4>
            <p class="fine" style="margin-top:10px">这是一个开源原型。可以在 GitHub 查看源码、提交问题或提出改进建议。</p>
            <a class="btn btn--ghost btn--block" style="margin-top:14px" href="https://github.com/Q-get/windmill-park/issues" target="_blank" rel="noopener noreferrer">在 GitHub 反馈</a>
          </div>
        </aside>
      </div>
    </section>

    <section class="cta-band">
      <div class="cta-band__art">${S.ctaRings()}</div>
      <div class="wrap cta-band__inner">
        <div>
          <h2>想先去看看，也可以。</h2>
          <p>草地上现在住着几位小家伙，你可以先去坐一会儿，再决定要不要为它留一间小屋。</p>
        </div>
        <a class="btn btn--lg btn--primary" href="#/garden">走进乐园 ${ICO('arrow', 16)}</a>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        hydrate(root);
        var exportBtn = root.querySelector('#exportBackup');
        var restoreBtn = root.querySelector('#restoreBackup');
        var fileInput = root.querySelector('#restoreFile');
        var status = root.querySelector('#backupStatus');
        if (!exportBtn || !restoreBtn || !fileInput) return;

        exportBtn.addEventListener('click', function () {
          exportBtn.disabled = true;
          exportBtn.textContent = '正在整理备份…';
          status.textContent = '正在读取本地影像。文件较多时，可能需要等待一会儿。';
          St.exportBackup().then(function (blob) {
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = '风车乐园完整备份_' + new Date().toISOString().slice(0, 10) + '.json';
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
            status.textContent = '备份已生成，大小约 ' + (blob.size / 1024 / 1024).toFixed(2) + ' MB。请把它保存在可靠的位置。';
            UI.toast('完整备份已生成。');
          }).catch(function (e) {
            console.warn(e);
            status.textContent = '备份失败：' + (e.message || '浏览器无法读取本地数据');
            UI.toast('备份失败，请检查浏览器存储权限。');
          }).finally(function () {
            exportBtn.disabled = false;
            exportBtn.textContent = '导出完整备份';
          });
        });

        restoreBtn.addEventListener('click', function () { fileInput.click(); });
        fileInput.addEventListener('change', function () {
          var file = fileInput.files && fileInput.files[0];
          fileInput.value = '';
          if (!file) return;
          file.text().then(function (text) { return JSON.parse(text); }).then(function (payload) {
            UI.modal({
              title: '恢复完整备份',
              body: '<p style="line-height:1.95">恢复会替换当前浏览器里的全部小屋资料，并写入备份中的影像。建议先导出当前数据作为备份。</p><p class="fine" style="margin-top:12px">备份文件：' + esc(file.name) + '</p><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:26px"><button class="btn btn--ghost" data-close>取消</button><button class="btn btn--primary" id="confirmRestore">确认恢复</button></div>',
              onMount: function (mr, close) {
                var confirm = mr.querySelector('#confirmRestore');
                confirm.addEventListener('click', function () {
                  confirm.disabled = true; confirm.textContent = '正在恢复…';
                  St.importBackup(payload).then(function (count) {
                    close();
                    UI.toast('已恢复 ' + count + ' 间小屋。');
                    location.hash = '#/';
                  }).catch(function (e) {
                    console.warn(e);
                    confirm.disabled = false; confirm.textContent = '重新尝试';
                    UI.toast(e.message || '恢复失败，当前资料未被替换。');
                  });
                });
              }
            });
          }).catch(function (e) {
            console.warn(e);
            UI.toast('无法读取这个备份文件，请选择由风车乐园导出的 JSON 文件。');
          });
        });
      }
    };
  }

  window.UI = UI;
  /* =========================================================
     登录 / 建档（本地，无后端）
     ========================================================= */
  function login(route) {
    var u = St.getUser() || {};
    var html = `
    <section class="section auth">
      <div class="wrap auth__wrap">
        <div class="auth__card reveal">
          <span class="eyebrow">开始之前</span>
          <h1 class="auth__title">先留个名字</h1>
          <p class="auth__lead">这些资料只保存在你这台电脑的浏览器里，不会上传到任何服务器。</p>

          <div class="auth__avatar-row">
            <button class="auth__avatar" id="auAvatar" type="button" aria-label="上传头像">
              ${u.avatar ? `<img src="${esc(u.avatar)}" alt="头像">` : ICO('upload', 22)}
            </button>
            <div class="auth__avatar-hint">
              <b>头像（可选）</b>
              <span>给对方认个脸，只在本地</span>
            </div>
          </div>

          <label class="auth__label" for="auName">你的名字 <i>必填</i></label>
          <input class="auth__input" id="auName" type="text" maxlength="24" placeholder="比如：小满" value="${esc(u.name || '')}" autocomplete="nickname">

          <label class="auth__label" for="auContact">想让人怎么找到你 <i>可选</i></label>
          <input class="auth__input" id="auContact" type="text" maxlength="60" placeholder="邮箱 / 微信 / 一句话介绍" value="${esc(u.contact || '')}">

          <button class="btn btn--primary btn--block auth__submit" id="auSubmit" type="button">保存并开始</button>
          <p class="auth__fine">之后随时可以在导航右上角改。</p>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var nameEl = root.querySelector('#auName');
        var contactEl = root.querySelector('#auContact');
        var avatarBtn = root.querySelector('#auAvatar');
        var submit = root.querySelector('#auSubmit');
        var avatarData = u.avatar || null;

        var file = document.createElement('input');
        file.type = 'file';
        file.accept = 'image/*';
        file.style.display = 'none';
        root.appendChild(file);
        avatarBtn.addEventListener('click', function () { file.click(); });
        file.onchange = function () {
          var f = file.files && file.files[0];
          if (!f) return;
          St.compressAvatar(f).then(function (dataUrl) {
            avatarData = dataUrl;
            avatarBtn.innerHTML = '<img src="' + dataUrl + '" alt="头像">';
          }).catch(function () { UI.toast('这张图读不出来。'); });
          file.value = '';
        };

        function submitNow() {
          var name = (nameEl.value || '').trim();
          if (!name) { UI.toast('先填个名字吧。'); nameEl.focus(); return; }
          var ok = St.setUser({
            name: name,
            contact: (contactEl.value || '').trim(),
            avatar: avatarData,
            createdAt: (St.getUser() && St.getUser().createdAt) || new Date().toISOString()
          });
          if (!ok) { UI.toast('浏览器存储写不进去，换个浏览器试试。'); return; }
          UI.toast('记住了，' + name + '。');
          location.hash = '#/start';
        }
        submit.addEventListener('click', submitNow);
        nameEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') submitNow(); });
        setTimeout(function () { nameEl.focus(); }, 60);
      }
    };
  }

  /* =========================================================
     按照片生成形象 → 建小屋
     ========================================================= */
  function start(route) {
    var u = St.getUser();
    if (!u) { location.hash = '#/login'; return { html: '<section class="section"></section>' }; }

    var html = `
    <section class="section auth">
      <div class="wrap">
        <div class="auth__head reveal">
          <span class="eyebrow">你好，${esc(u.name)}</span>
          <h1 class="auth__title">先传一张它的照片</h1>
          <p class="auth__lead">浏览器会在这台电脑上读出它的毛色和花纹，生成一张它的平面形象；不满意随时可以换。</p>
        </div>

        <div class="start2">
          <div class="start2__left reveal">
            <button class="start2__drop" id="startDrop" type="button">
              ${ICO('upload', 26)}<b>选择一张照片</b>
              <span>JPG / PNG / WebP · 主体完整、背景简单效果最好</span>
            </button>
            <p class="start2__status" id="startStatus">还没有选照片。没有照片就生不出形象。</p>

            <div class="start2__species" id="startSpecies" hidden>
              <span class="start2__species-label">它是</span>
              <button class="opt" data-species="cat" type="button">猫</button>
              <button class="opt" data-species="dog" type="button">犬</button>
              <button class="opt" data-species="rabbit" type="button">兔</button>
            </div>
          </div>
          <div class="start2__right reveal">
            <div class="start2__preview" id="startPreview">
              <div class="start2__empty">照片放上来后，这里会出现它的形象</div>
            </div>
            <button class="btn btn--primary btn--block" id="startGo" type="button" disabled>用它建一间小屋</button>
          </div>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var drop = root.querySelector('#startDrop');
        var statusEl = root.querySelector('#startStatus');
        var preview = root.querySelector('#startPreview');
        var go = root.querySelector('#startGo');
        var speciesRow = root.querySelector('#startSpecies');
        var picked = null;   // { model, blob, name, cut }

        var file = document.createElement('input');
        file.type = 'file';
        file.accept = 'image/*';
        file.style.display = 'none';
        root.appendChild(file);
        drop.addEventListener('click', function () { file.click(); });

        function drawPair() {
          if (!picked) return;
          var wrap = document.createElement('div');
          wrap.className = 'start2__pair';
          var svgHost = document.createElement('div');
          svgHost.className = 'start2__card';
          svgHost.id = 'startSvgHost';
          svgHost.innerHTML = window.Pet3D ? window.Pet3D.petSvg(picked.model) : '';
          var cutHost = document.createElement('div');
          cutHost.className = 'start2__card start2__card--cut';
          cutHost.appendChild(picked.cut);
          wrap.appendChild(svgHost);
          wrap.appendChild(cutHost);
          preview.innerHTML = '';
          preview.appendChild(wrap);
          var svg = svgHost.querySelector('svg');
          if (svg) {
            svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
            svg.style.width = '100%';
            svg.style.height = '100%';
          }
        }

        function markSpecies(sp) {
          speciesRow.querySelectorAll('[data-species]').forEach(function (b) {
            b.classList.toggle('is-on', b.getAttribute('data-species') === sp);
          });
        }

        if (speciesRow) {
          speciesRow.addEventListener('click', function (e) {
            var b = e.target.closest('[data-species]');
            if (!b || !picked) return;
            picked.model.species = b.getAttribute('data-species');
            markSpecies(picked.model.species);
            drawPair();
          });
        }

        file.onchange = function () {
          var f = file.files && file.files[0];
          if (!f) return;
          statusEl.textContent = '正在本地抠图并读颜色…';
          var url = URL.createObjectURL(f);
          var img = new Image();
          img.onload = function () {
            URL.revokeObjectURL(url);
            var cut = null;
            try { cut = window.Photogram && window.Photogram.cutout(img, 512); } catch (e) { cut = null; }
            if (!cut) {
              statusEl.textContent = '没认出主体。换一张背景更简单、主体更完整的照片。';
              go.disabled = true;
              return;
            }
            var analysis = null;
            try { analysis = window.PhotoModel ? window.PhotoModel.analyzeSource(cut) : null; } catch (e2) { analysis = null; }

            var model = {
              species: (picked && picked.model && picked.model.species) || 'cat',
              body: 'medium', coat: '#C9A87C', pattern: 'solid',
              collar: 'none', collarColor: '#C69B97', material: 'color'
            };
            if (analysis) {
              model.coat = analysis.coat;
              model.secondary = analysis.secondary;
              model.pattern = analysis.pattern;
            }
            picked = { model: model, blob: null, name: f.name, cut: cut };
            speciesRow.hidden = false;
            markSpecies(model.species);

            cut.toBlob(function (blob) {
              if (!blob) { statusEl.textContent = '透明图生成失败，换一张试试。'; go.disabled = true; return; }
              picked.blob = blob;
              drawPair();
              go.disabled = false;
              var PNAME = { solid: '纯色', patch: '奶牛', tabby: '虎斑', socks: '白袜' };
              statusEl.innerHTML = '读到：毛色 <b style="color:' + model.coat + '">' + model.coat.toUpperCase() + '</b>'
                + ' · ' + (PNAME[model.pattern] || '纯色')
                + '<br><span style="color:var(--muted)">左边是按照片生成的平面形象，右边是抠出来的透明图。物种不对可以在上面改。</span>';
            }, 'image/png');
          };
          img.onerror = function () { URL.revokeObjectURL(url); statusEl.textContent = '这张图读不出来，换一张试试。'; };
          img.src = url;
          file.value = '';
        };

        go.addEventListener('click', function () {
          if (!picked || !picked.blob) return;
          go.disabled = true;
          go.textContent = '正在建小屋…';
          var m = St.create({
            name: '未命名',
            species: picked.model.species,
            coat: picked.model.coat,
            pattern: picked.model.pattern,
            body: picked.model.body,
            model: picked.model
          });
          St.addCutout(picked.blob, picked.name).then(function (meta) {
            St.update(m.id, {
              photoPetId: meta.id,
              appearance: 'photo',
              model: picked.model,
              coat: picked.model.coat,
              pattern: picked.model.pattern
            });
            location.hash = '#/create?draft=' + encodeURIComponent(m.id);
          }).catch(function () {
            location.hash = '#/create?draft=' + encodeURIComponent(m.id);
          });
        });
      }
    };
  }

  window.Pages = {
    home: home,
    garden: garden,
    memorial: memorial,
    studio: studio,
    play: play,
    about: about,
    login: login,
    start: start,
    memCard: memCard,
    esc: esc
  };
})();
