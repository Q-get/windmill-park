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
          <p class="lead">三十六块草地，三十六间写着名字的小屋。照片、影像和一座可以转动的三维模型，都放在它的家里。</p>
          <div class="hero__cta">
            <a class="btn btn--primary btn--lg" href="#/create">建一间小屋 ${ICO('arrow', 16)}</a>
            <a class="btn btn--ghost btn--lg" href="#/garden">走进乐园</a>
          </div>
        </div>
        <div class="hero__stats">
          <div class="hero__stat"><b>${St.PLOTS.length}</b><span>块草地与门牌</span></div>
          <div class="hero__stat"><b>${list.length}</b><span>间小屋亮着灯</span></div>
          <div class="hero__stat"><b>${freeCount}</b><span>块空地还等着</span></div>
          <div class="hero__stat"><b>${statueCount}</b><span>座三维模型</span></div>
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
            <h3>三维模型</h3>
            <p>用毛色、体型和花纹拼出一座三维模型，可以选彩色、石膏或者铜。拖一拖，就能从任何角度再看看它。</p>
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
              <a class="btn btn--ghost btn--block" style="margin-top:18px" href="#/park">走进公共草地</a>
              <a class="btn btn--primary btn--block" style="margin-top:10px" href="#/create">认领一块草地</a>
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
    /* 选过真实照片就用照片当主形象，没选过才显示 3D 雕像 */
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
              : `<canvas class="mem-stage__canvas" id="statue" aria-label="${esc(m.name)}的三维模型，可拖动旋转"></canvas>`}
            <div class="mem-stage__bar">
              ${usePhoto ? '' : `<div class="seg" id="matSeg">
                <button data-mat="color" class="${(model.material || 'stone') === 'color' ? 'is-on' : ''}">彩色</button>
                <button data-mat="stone" class="${(model.material || 'stone') === 'stone' ? 'is-on' : ''}">石膏</button>
                <button data-mat="bronze" class="${(model.material || 'stone') === 'bronze' ? 'is-on' : ''}">铜</button>
              </div>`}
              <span class="mem-stage__hint">${usePhoto ? '真实照片形象' : '拖动旋转 · 滚轮缩放'}</span>
              ${m.photoPetId ? `<button class="mem-stage__swap" data-swap-appearance type="button">${usePhoto ? '看 3D 雕像' : '看真实照片'}</button>` : ''}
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

        /* 真实照片形象（选过照片时替换 3D 雕像） */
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

        /* 3D 雕像 */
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
        /* 这间小屋保存过 AI 重建的网格就换成它 */
        if (viewer && model.scanId && St.getScan) {
          St.getScan(model.scanId).then(function (geo) {
            if (!geo) return;
            viewer.setRawGeo(geo, { dist: 3.2 });
            var hint = root.querySelector('.mem-stage__hint');
            if (hint) hint.textContent = '拖动旋转 · 滚轮缩放 · AI 重建';
          }).catch(function () {});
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
     雕像工坊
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
        <p class="lead">选物种、体型、毛色和花纹，生成一座低多边形模型。可以换成石膏或铜——像它真的站在草地上。</p>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        ${target ? `<div class="studio-banner">正在为 <b>${esc(target.name)}</b>（${esc(St.plotLabel(target.plot))}）调整模型 · <a href="#/memorial/${encodeURIComponent(target.id)}">回到小屋</a></div>` : ''}
        <div class="studio">
          <div class="stage reveal">
            <div class="stage__inner">
              <div class="stage__floor" aria-hidden="true"></div>
              <canvas id="studioCanvas" aria-label="宠物模型预览，可拖动旋转"></canvas>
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
                <b>AI 立体模型</b>
                <button class="photo-fit__btn" id="aiBtn" type="button">选照片</button>
              </div>
              <p class="fine" style="margin-top:6px" id="aiHint">用本机 GPU 从一张照片重建实体模型，约 10 秒。全身、侧一点、背景干净的照片效果最好。</p>
              <div class="photo-fit__out" id="aiOut"></div>
            </div>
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
              <p class="fine">低多边形雕像由程序生成，不是照片扫描。等你上传了足够多的正面、侧面照片，将来的版本可以把它们重建成真正的三维模型。</p>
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
        var scanGeo = null, scanActive = false;
        if (viewer) { viewer.setModel(model); viewer.setMaterial(model.material); }
        else {
          canvas.parentNode.innerHTML = '<div style="display:grid;place-items:center;height:100%;padding:30px">' +
            S.petBust(model.species, model.coat, { w: 240, h: 240 }) +
            '<p class="fine" style="margin-top:12px">当前浏览器不支持 WebGL，无法预览三维模型。</p></div>';
        }

        function sync() {
          if (viewer) {
            if (scanActive && scanGeo) viewer.setRawGeo(scanGeo);
            else { viewer.setModel(model); viewer.setMaterial(model.material); }
          }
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
            scanActive = false;   /* 调参数就回到程序化模型 */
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
            if (scanActive && scanGeo && St.saveScan) {
              St.saveScan(scanGeo).then(function (sid) { finish(sid); });
            } else finish(null);
          }
        });

        var custom = root.querySelector('#customCoat');
        if (custom) custom.addEventListener('input', function () { model.coat = custom.value; sync(); });

        /* ---- AI 立体模型（本地 Stable Fast 3D 服务，tools/sf3d/server.py） ---- */
        var aiBtn = root.querySelector('#aiBtn');
        var aiOut = root.querySelector('#aiOut');
        var aiHint = root.querySelector('#aiHint');
        var AI_BASE = 'http://127.0.0.1:8766';
        var aiReady = false;

        function b64ToF32(b64) {
          var bin = atob(b64);
          var u8 = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          return new Float32Array(u8.buffer);
        }

        fetch(AI_BASE + '/health').then(function (r) { return r.json(); }).then(function (j) {
          if (j && j.ok) {
            aiReady = true;
            if (aiHint) aiHint.textContent = '本地重建服务已就绪（' + (j.device || 'cpu') + '）。全身、侧一点、背景干净的照片效果最好，约 10 秒。';
          }
        }).catch(function () {
          if (aiHint) aiHint.textContent = '本地重建服务没启动：先双击 start-sf3d.cmd，再刷新本页。';
          if (aiBtn) aiBtn.disabled = true;
        });

        if (aiBtn) {
          var aiInput = document.createElement('input');
          aiInput.type = 'file';
          aiInput.accept = 'image/*';
          aiBtn.addEventListener('click', function () { aiInput.click(); });
          aiInput.onchange = function () {
            var f = aiInput.files && aiInput.files[0];
            if (!f) return;
            if (!aiReady) { UI.toast('本地重建服务没就绪。'); return; }
            var url = URL.createObjectURL(f);
            if (aiHint) aiHint.textContent = '重建中…（约 10 秒，别关页面）';
            aiBtn.disabled = true;
            fetch(AI_BASE + '/reconstruct', { method: 'POST', body: f })
              .then(function (r) { return r.json(); })
              .then(function (j) {
                if (!j || !j.ok) throw new Error((j && j.error) || '重建失败');
                scanGeo = { pos: b64ToF32(j.pos), nor: b64ToF32(j.nor), col: b64ToF32(j.col), count: j.count };
                scanActive = true;
                if (viewer) viewer.setRawGeo(scanGeo, { dist: 3.2 });
                if (aiOut) {
                  aiOut.classList.add('is-on');
                  aiOut.innerHTML = '<img src="' + url + '" alt="">' +
                    '<div style="display:flex;flex-wrap:wrap;gap:5px">' +
                    '<span class="chip">' + Math.round(j.count / 3).toLocaleString() + ' 面</span>' +
                    '<span class="chip">实体网格</span></div>';
                }
                if (aiHint) aiHint.textContent = '重建完成。点下面「保存到这间小屋」才会写进去。';
                aiBtn.disabled = false;
                UI.toast('立体模型已生成：' + Math.round(j.count / 3) + ' 个三角面');
              })
              .catch(function (err) {
                UI.toast('重建失败：' + err.message);
                if (aiHint) aiHint.textContent = '重建失败。换一张主体完整、背景干净的照片再试。';
                aiBtn.disabled = false;
              });
            aiInput.value = '';
          };
        }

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
        <p style="line-height:1.8;font-size:12px;color:var(--muted)">这是保留真实照片的 2.5D 形象，不是从单张照片还原完整三维身体。</p>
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
        var pickedBlob = null, pickedName = '', busy = false;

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
            status.textContent = '这是抠图预览。确认边缘和主体完整后再保存。';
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
            St.update(m.id, { photoPetId: meta.id, appearance: 'photo' });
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
  function play(route) {
    var m = St.get(route.id);
    if (!m) {
      return {
        html: `<section class="section"><div class="wrap center" style="padding:80px 0">
          <h2 class="h2">这片草地找不到了</h2>
          <p class="lead" style="margin-top:16px">也许小屋已经被移除。</p>
          <a class="btn btn--primary" style="margin-top:28px" href="#/garden">回到乐园</a></div></section>`
      };
    }
    var model = m.model || {
      species: m.species, coat: m.coat, pattern: m.pattern, body: m.body,
      collar: m.collar, collarColor: m.collarColor, material: 'color'
    };
    var usePhoto = m.appearance === 'photo' && !!m.photoPetId;
    var hintDefault = 'WASD / 方向键 走动 · Shift 跑 · 拖动转视角 · 点它／按钮互动';

    var html = `
    <section class="play">
      <div class="play__stage" id="playStage">
        <canvas id="yard" class="play__canvas" aria-label="${esc(m.name)}的草地，可以拖动视角、和它玩"></canvas>
        <img id="photoPet" class="photo-pet" alt="${esc(m.name)}的真实照片形象" hidden>
        <div class="play__vignette" aria-hidden="true"></div>

        <div class="play__top">
          <a class="play__back" href="#/memorial/${encodeURIComponent(m.id)}">${ICO('arrowLeft', 15)} 回到小屋</a>
          <div class="play__who"><b>${esc(m.name)}</b><span>${esc(St.plotLabel(m.plot))}</span></div>
          <div class="play__status" id="playStatus">正在走进草地…</div>
        </div>

        <div class="play__fx" id="playFx" aria-hidden="true"></div>
        <div class="play__hint" id="playHint">${hintDefault}</div>

        <div class="play__joy" id="playJoy" aria-hidden="true"><i></i></div>

        <div class="play__bar" role="toolbar" aria-label="和它玩">
          <button class="play__btn" data-act="ball" type="button">${ICO('ball', 19)}<span>扔球</span></button>
          <button class="play__btn" data-act="treat" type="button">${ICO('bone', 19)}<span>零食</span></button>
          <button class="play__btn" data-act="call" type="button">${ICO('arrow', 19)}<span>叫它过来</span></button>
          <button class="play__btn" data-act="pet" type="button">${ICO('paw', 19)}<span>摸摸它</span></button>
          <button class="play__btn" data-act="${usePhoto ? 'model' : 'photo'}" type="button">${ICO(usePhoto ? 'cube' : 'camera', 19)}<span>${usePhoto ? '卡通形象' : '真实照片'}</span></button>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var canvas = root.querySelector('#yard');
        var statusEl = root.querySelector('#playStatus');
        var hintEl = root.querySelector('#playHint');
        var fxEl = root.querySelector('#playFx');
        var photoEl = root.querySelector('#photoPet');
        var ballBtn = root.querySelector('[data-act="ball"]');
        var hintTimer = null;

        function fallback(msg) {
          if (!canvas) return;
          var box = document.createElement('div');
          box.className = 'play__fallback';
          box.innerHTML = `<div class="play__fallback-art">${S.petBust(m.species, m.coat, { w: 200, h: 200 })}</div>
            <h2 class="h2">这片草地需要 WebGL</h2>
            <p class="lead">${msg}</p>
            <a class="btn btn--primary" href="#/memorial/${encodeURIComponent(m.id)}">回到小屋看看它</a>`;
          canvas.parentNode.insertBefore(box, canvas);
          canvas.style.display = 'none';
          if (statusEl) statusEl.textContent = '无法进入草地';
        }

        if (!window.Garden3D || !window.Garden3D.supported()) {
          fallback('当前浏览器或显卡没有开启 3D 渲染，所以看不到这片草地。');
          return;
        }

        if (usePhoto && photoEl) {
          photoEl.onload = function () { photoEl.hidden = false; };
          photoEl.onerror = function () { photoEl.hidden = true; UI.toast('真实照片读取失败，已保留卡通形象。'); };
          St.mediaURL(m.photoPetId).then(function (url) {
            if (!url) { photoEl.hidden = true; UI.toast('没有找到已保存的真实照片，请重新上传。'); return; }
            photoEl.src = url;
          });
        }

        var yard = window.Garden3D.create(canvas, {
          model: model,
          photo: usePhoto ? photoEl : null,
          fx: fxEl,
          onStatus: function (s) { if (statusEl) statusEl.textContent = s; },
          onMode: function () {
            if (ballBtn) ballBtn.classList.remove('is-on');
            if (hintEl) hintEl.textContent = hintDefault;
          }
        });

        if (!yard) {
          fallback('3D 场景没能启动，可能是显卡驱动或浏览器限制。');
          return;
        }

        function setHint(text, ms) {
          if (hintEl) hintEl.textContent = text;
          clearTimeout(hintTimer);
          if (ms) hintTimer = setTimeout(function () { if (hintEl) hintEl.textContent = hintDefault; }, ms);
        }

        /* 摇杆（触屏） */
        var joy = root.querySelector('#playJoy');
        var knob = joy && joy.querySelector('i');
        var joyOn = false, joyId = null;
        function joySet(e) {
          var r = joy.getBoundingClientRect();
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          var dx = e.clientX - cx, dy = e.clientY - cy;
          var max = Math.max(20, r.width / 2 - 14);
          var d = Math.hypot(dx, dy) || 1;
          if (d > max) { dx = dx / d * max; dy = dy / d * max; }
          if (knob) knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
          yard.setMove(dx / max, -dy / max);
        }
        function joyEnd() {
          joyOn = false; joyId = null;
          if (knob) knob.style.transform = '';
          yard.setMove(0, 0);
        }
        if (joy) {
          joy.addEventListener('pointerdown', function (e) {
            e.preventDefault(); e.stopPropagation();
            joyOn = true; joyId = e.pointerId;
            try { joy.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            joySet(e);
          });
          joy.addEventListener('pointermove', function (e) {
            if (!joyOn || e.pointerId !== joyId) return;
            e.preventDefault(); e.stopPropagation();
            joySet(e);
          });
          ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
            joy.addEventListener(ev, function (e) {
              if (e.pointerId !== joyId) return;
              e.stopPropagation();
              joyEnd();
            });
          });
        }

        root.addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]');
          if (!b) return;
          var act = b.getAttribute('data-act');
          clearTimeout(hintTimer);
          if (act === 'photo') {
            if (m.photoPetId) { St.update(m.id, { appearance: 'photo' }); location.reload(); }
            else pickPhotoPet(m);
            return;
          }
          if (act === 'model') {
            St.update(m.id, { appearance: 'model' });
            location.reload();
            return;
          }
          if (act === 'ball') {
            yard.setMode('ball');
            b.classList.add('is-on');
            setHint('点一下草地，把球扔到那里', 9000);
            return;
          }
          if (ballBtn) ballBtn.classList.remove('is-on');
          if (act === 'treat') { yard.giveTreat(); setHint('零食丢在它脚边了', 3200); }
          if (act === 'call') { yard.callOver(); setHint('你叫了它一声', 3200); }
          if (act === 'pet') { yard.petIt(); setHint('它凑过来了', 3200); }
        });

        root._destroy = function () {
          var s = yard.stats();
          var n = (s.pet || 0) + (s.call || 0) + (s.ball || 0) + (s.treat || 0);
          if (n > 0) St.update(m.id, { playCount: (m.playCount || 0) + n, lastPlayed: Date.now() });
          yard.destroy();
        };
      }
    };
  }

  /* =========================================================
     公共草地 · 同一片空间里的多位访客
     ========================================================= */
  function park() {
    var houses = St.all().map(function (m) {
      return { plot: m.plot, name: m.name, id: m.id, coat: m.coat, species: m.species };
    });

    var MY_PET = 'windmillpark.mypet';
    function modelOf(m) {
      if (!m) return window.Pet3D.DEFAULT_MODEL;
      return m.model || {
        species: m.species, coat: m.coat, pattern: m.pattern, body: m.body,
        collar: m.collar, collarColor: m.collarColor, material: 'color'
      };
    }
    var chosenId = '';
    try { chosenId = localStorage.getItem(MY_PET) || ''; } catch (e) { /* ignore */ }
    var chosen = chosenId ? St.get(chosenId) : null;
    if (!chosen) {
      var mineList = St.all().filter(function (m) { return m.mine; });
      chosen = mineList[0] || St.all()[0] || null;
    }

    var html = `
    <section class="play">
      <div class="play__stage" id="parkStage">
        <canvas id="parkCanvas" class="play__canvas" aria-label="公共草地，可以走动，也可以去别人的小屋"></canvas>
        <div class="play__vignette" aria-hidden="true"></div>

        <div class="play__top">
          <a class="play__back" href="#/garden">${ICO('arrowLeft', 15)} 回到地图</a>
          <div class="play__who"><b>公共草地</b><span>三十六间小屋都在这一片</span></div>
          <div class="play__status" id="parkCount">园中只有你</div>
        </div>

        <div class="play__labels" id="parkLabels" aria-hidden="true"></div>
        <div class="play__fx" id="parkFx" aria-hidden="true"></div>
        <div class="play__hint" id="parkHint">WASD 走动 · 拖动转视角 · 1-5 给宠物下命令 · 走到小屋门口按 E 进去</div>

        <div class="play__prompt" id="parkPrompt" hidden>
          <span id="parkPromptText"></span>
          <button class="btn btn--primary btn--sm" id="parkEnter" type="button">进去看看</button>
        </div>

        <div class="park-tools">
          <button class="park-tool" data-act="swap" type="button">${ICO('paw', 14)} 换一只</button>
          <button class="park-tool" data-act="invite" type="button">${ICO('plus', 14)} 再开一位</button>
          <button class="park-tool" data-act="home" type="button">${ICO('pin', 14)} 回到入口</button>
        </div>

        <div class="play__joy" id="parkJoy" aria-hidden="true"><i></i></div>

        <div class="park-cmds" role="toolbar" aria-label="给宠物下命令">
          <span class="park-cmds__who" id="parkPetName"></span>
          <button class="cmd-btn" data-cmd="come" type="button">过来</button>
          <button class="cmd-btn" data-cmd="sit" type="button">坐下</button>
          <button class="cmd-btn" data-cmd="follow" type="button">跟着</button>
          <button class="cmd-btn" data-cmd="spin" type="button">转圈</button>
          <button class="cmd-btn" data-cmd="pet" type="button">摸摸</button>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var canvas = root.querySelector('#parkCanvas');
        var labels = root.querySelector('#parkLabels');
        var countEl = root.querySelector('#parkCount');
        var prompt = root.querySelector('#parkPrompt');
        var promptText = root.querySelector('#parkPromptText');
        var enterBtn = root.querySelector('#parkEnter');
        var hintEl = root.querySelector('#parkHint');
        var hintDefault = hintEl ? hintEl.textContent : '';
        var hintTimer = null;
        function setHint(text, ms) {
          if (!hintEl) return;
          hintEl.textContent = text;
          clearTimeout(hintTimer);
          if (ms) hintTimer = setTimeout(function () { hintEl.textContent = hintDefault; }, ms);
        }
        var curNear = null;

        function fallback(msg) {
          var box = document.createElement('div');
          box.className = 'play__fallback';
          box.innerHTML = `<h2 class="h2">这片草地需要 WebGL</h2><p class="lead">${msg}</p>
            <a class="btn btn--primary" href="#/garden">回到地图</a>`;
          canvas.parentNode.insertBefore(box, canvas);
          canvas.style.display = 'none';
        }
        if (!window.Garden3D || !window.Garden3D.supported()) {
          fallback('当前浏览器或显卡没有开启 3D 渲染。');
          return;
        }

        function enter(h) {
          if (!h) return;
          location.hash = '#/play/' + encodeURIComponent(h.id);
        }

        var fx = root.querySelector('#parkFx');
        var petNameEl = root.querySelector('#parkPetName');
        if (petNameEl) petNameEl.textContent = chosen ? chosen.name : '';

        var world = window.Garden3D.createPark(canvas, {
          houses: houses,
          labels: labels,
          fx: fx,
          petModel: modelOf(chosen),
          onNear: function (h) {
            curNear = h;
            if (!h) { prompt.hidden = true; return; }
            promptText.textContent = h.name + ' · ' + h.plot;
            prompt.hidden = false;
          },
          onEnter: enter,
          onCommand: function (name) {
            var map = {
              come: '它跑过来了', sit: '它坐下了', follow: '它跟在你后面',
              spin: '转了个圈', pet: '凑过来蹭你的手'
            };
            setHint((chosen ? chosen.name : '它') + ' ' + (map[name] || ''), 2400);
          }
        });

        if (!world) { fallback('3D 场景没能启动。'); return; }

        enterBtn.addEventListener('click', function () { enter(curNear); });

        /* 摇杆 */
        var joy = root.querySelector('#parkJoy');
        var knob = joy && joy.querySelector('i');
        var joyOn = false, joyId = null;
        function joySet(e) {
          var r = joy.getBoundingClientRect();
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          var dx = e.clientX - cx, dy = e.clientY - cy;
          var max = Math.max(20, r.width / 2 - 14);
          var d = Math.hypot(dx, dy) || 1;
          if (d > max) { dx = dx / d * max; dy = dy / d * max; }
          if (knob) knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
          world.setMove(dx / max, -dy / max);
        }
        function joyEnd() {
          joyOn = false; joyId = null;
          if (knob) knob.style.transform = '';
          world.setMove(0, 0);
        }
        if (joy) {
          joy.addEventListener('pointerdown', function (e) {
            e.preventDefault(); e.stopPropagation();
            joyOn = true; joyId = e.pointerId;
            try { joy.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
            joySet(e);
          });
          joy.addEventListener('pointermove', function (e) {
            if (!joyOn || e.pointerId !== joyId) return;
            e.preventDefault(); e.stopPropagation();
            joySet(e);
          });
          ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
            joy.addEventListener(ev, function (e) {
              if (e.pointerId !== joyId) return;
              e.stopPropagation();
              joyEnd();
            });
          });
        }

        root.addEventListener('click', function (e) {
          var c = e.target.closest('[data-cmd]');
          if (c) { world.command(c.getAttribute('data-cmd')); return; }

          var b = e.target.closest('[data-act]');
          if (!b) return;
          var act = b.getAttribute('data-act');

          if (act === 'invite') {
            var w = window.open(location.href, '_blank');
            if (!w) UI.toast('浏览器拦截了新标签页，可以手动再开一个。');
            else UI.toast('新开了一位访客，两边都能看到彼此。');
          }
          if (act === 'home') world.teleport();

          if (act === 'swap') {
            var list = St.all();
            UI.modal({
              title: '带上谁一起逛',
              body: '<p class="fine" style="margin-bottom:12px">选一只跟着你走。别的访客也会带着自己的那一只。</p>' +
                '<div class="park-pick">' + list.map(function (m) {
                  return '<button class="park-pick__item' + (chosen && chosen.id === m.id ? ' is-on' : '') + '" data-pick="' + esc(m.id) + '" type="button">' +
                    '<b>' + esc(m.name) + '</b><span>' + esc(m.plot) + ' · ' + esc(m.breed || S.SPECIES_LABEL[m.species] || '') + '</span></button>';
                }).join('') + '</div>',
              onMount: function (mr, close) {
                mr.addEventListener('click', function (ev) {
                  var btn = ev.target.closest('[data-pick]');
                  if (!btn) return;
                  var m = St.get(btn.getAttribute('data-pick'));
                  if (!m) return;
                  chosen = m;
                  try { localStorage.setItem(MY_PET, m.id); } catch (err) { /* ignore */ }
                  world.setPet(modelOf(m));
                  if (petNameEl) petNameEl.textContent = m.name;
                  close();
                  UI.toast('换成了 ' + m.name + '。');
                });
              }
            });
          }
        });

        var timer = setInterval(function () {
          var n = world.count();
          if (countEl) countEl.textContent = n > 0 ? '园中 ' + (n + 1) + ' 位访客' : '园中只有你（再开一个标签页试试）';
        }, 600);

        root._destroy = function () {
          clearInterval(timer);
          world.destroy();
        };
      }
    };
  }

  /* =========================================================
     关于
     ========================================================= */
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
            <li><b>三维模型</b><p>工坊里的模型是程序生成的低多边形形象：先选物种和体型，再挑毛色、花纹、项圈，最后选择彩色、石膏或铜。可以上传它的照片，从照片里读出主色和花纹，自动套到模型上——这不是三维重建，是把模型调到像它。</p></li>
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
              <li><b>三维重建</b><p>上传 20–40 张多角度照片，用摄影测量或 Gaussian Splatting 重建真实模型，替代现在的参数化形象。</p></li>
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
  window.Pages = {
    home: home,
    garden: garden,
    memorial: memorial,
    studio: studio,
    play: play,
    park: park,
    about: about,
    memCard: memCard,
    esc: esc
  };
})();
