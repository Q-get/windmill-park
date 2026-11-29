/* =========================================================
   wizard.js — 建立 / 编辑纪念馆
   #/create            新建
   #/create?draft=id   继续编辑（含从工坊带过来的雕像）
   #/create?plot=A-05  指定小屋
   window.Wizard
   ========================================================= */
(function () {
  'use strict';

  var S = window.Scenery, St = window.Store, UI = window.UI, ICO = S.icon;
  var esc = window.Pages.esc;

  var SPECIES = { cat: '猫', dog: '犬', rabbit: '兔' };
  var BODY = { small: '小型', medium: '中型', large: '大型' };
  var PATTERN = { solid: '纯色', patch: '奶牛', tabby: '虎斑', socks: '白袜' };
  var MAT = { color: '彩色', stone: '石膏', bronze: '铜' };
  var COATS = ['#C79A63', '#E8E2D4', '#8A8F94', '#5A4A3E', '#C08A76', '#B9A98C', '#2F3436', '#D9C7A7'];

  function create(route) {
    var q = route.query || {};
    var existing = q.draft ? St.get(q.draft) : null;
    var fromStudio = q.from === 'studio';
    var isEdit = !!existing;

    var model = existing && existing.model ? Object.assign({}, existing.model) : Object.assign({}, window.Pet3D.DEFAULT_MODEL);
    if (!model.material) model.material = 'color';

    var plot = existing ? existing.plot
      : (q.plot && St.PLOTS.indexOf(q.plot) >= 0 ? q.plot : St.nextFreePlot());
    var species = existing ? existing.species : model.species;
    var pending = [];
    var step = 1;

    var html = `
    <section class="page-head">
      <div class="wrap">
        <div class="crumbs"><a href="#/">首页</a><span>/</span><span>${isEdit ? '编辑小屋' : '建一间小屋'}</span></div>
        <h1 class="h1">${isEdit ? '把它的样子，<br>再补完整一点。' : '给它在草地上，<br>留一间小屋。'}</h1>
        <p class="lead">三步就好。除了名字，其他都可以以后再补——位置和照片会一直留着。</p>
      </div>
    </section>

    <section class="section section--tight">
      <div class="wrap wiz">
        <div class="wiz__steps" id="steps">
          <div class="wiz__step is-on" data-step="1"><i>1</i><span>基本信息</span></div>
          <div class="wiz__bar"></div>
          <div class="wiz__step" data-step="2"><i>2</i><span>照片与影像</span></div>
          <div class="wiz__bar"></div>
          <div class="wiz__step" data-step="3"><i>3</i><span>模型与一句话</span></div>
        </div>

        <div class="wiz__pane is-on" data-pane="1">
          <h2 class="wiz__title">先说说它是谁</h2>
          <p class="wiz__sub">名字会写在门口的木牌上。不加姓也没关系，你们平时怎么叫，就怎么写。</p>
          <div class="wiz__body">
            <div class="field">
              <label for="fName">它的名字</label>
              <input class="input" id="fName" maxlength="12" placeholder="比如：豆豆" value="${existing ? esc(existing.name === '未命名' ? '' : existing.name) : ''}">
            </div>
            <div class="form-grid">
              <div class="field">
                <label>物种</label>
                <div class="opts" data-group="species">
                  ${Object.keys(SPECIES).map(function (k) {
                    return `<button class="opt ${species === k ? 'is-on' : ''}" data-v="${k}">${SPECIES[k]}</button>`;
                  }).join('')}
                </div>
              </div>
              <div class="field">
                <label for="fBreed">品种（可选）</label>
                <input class="input" id="fBreed" maxlength="20" placeholder="金毛寻回犬 / 中华田园猫" value="${existing ? esc(existing.breed || '') : ''}">
              </div>
              <div class="field">
                <label for="fBirth">生日</label>
                <input class="input" type="date" id="fBirth" value="${existing ? esc(existing.birth || '') : ''}">
              </div>
              <div class="field">
                <label for="fPassing">离开的日子</label>
                <input class="input" type="date" id="fPassing" value="${existing ? esc(existing.passing || '') : ''}">
              </div>
            </div>
            <div class="field">
              <label>小屋</label>
              <div class="plot-pick">
                <div>
                  <div class="plot-pick__no" id="plotNo">${esc(plot || '暂无空位')}</div>
                  <div class="plot-pick__t" id="plotName">${plot ? esc(St.plotLabel(plot)) + ' · 固定门牌' : '草地满了，请联系我们'}</div>
                </div>
                <button class="btn btn--ghost btn--sm" id="pickPlot">在乐园里换一个</button>
              </div>
            </div>
          </div>
          <div class="wiz__foot">
            <span class="fine">认领后门牌号不会改变。</span>
            <div class="right">
              <button class="btn btn--ghost" id="cancelBtn">取消</button>
              <button class="btn btn--primary" id="next1">下一步 ${ICO('arrow', 15)}</button>
            </div>
          </div>
        </div>

        <div class="wiz__pane" data-pane="2">
          <h2 class="wiz__title">放一些它的照片</h2>
          <p class="wiz__sub">照片会压缩到长边 1600 像素，视频保留原样。所有文件只保存在这台设备的浏览器里，不会上传到任何服务器。</p>
          <div class="wiz__body">
            <div class="drop" id="drop" tabindex="0" role="button">
              ${ICO('upload', 30)}
              <b>把照片或视频拖到这里</b>
              <span>或者点击选择文件 · 支持 jpg / png / webp / mp4 / mov</span>
            </div>
            <div class="up-list" id="upList"></div>
            <p class="fine">还没有照片也不要紧，可以先跳过，之后再补。</p>
          </div>
          <div class="wiz__foot">
            <button class="btn btn--ghost" id="prev2">${ICO('arrowLeft', 15)} 上一步</button>
            <div class="right">
              <button class="btn btn--ghost" id="next2">下一步 ${ICO('arrow', 15)}</button>
            </div>
          </div>
        </div>

        <div class="wiz__pane" data-pane="3">
          <h2 class="wiz__title">做一座模型，写一句话</h2>
          <p class="wiz__sub">模型可以随时回工坊再调。那句话不用很长，一句就够。</p>
          <div class="wiz__body">
            <div class="wiz3">
              <div class="wiz3__stage">
                <div class="wiz3__floor" aria-hidden="true"></div>
                <canvas id="wizCanvas" aria-label="模型预览"></canvas>
                <div class="wiz3__tag" id="wizTag">彩色</div>
              </div>
              <div class="wiz3__ctrl">
                <div class="ctrl">
                  <div class="ctrl__label">物种</div>
                  <div class="opts" data-group="wSpecies">
                    ${Object.keys(SPECIES).map(function (k) { return `<button class="opt ${model.species === k ? 'is-on' : ''}" data-v="${k}">${SPECIES[k]}</button>`; }).join('')}
                  </div>
                </div>
                <div class="ctrl">
                  <div class="ctrl__label">体型</div>
                  <div class="opts" data-group="wBody">
                    ${Object.keys(BODY).map(function (k) { return `<button class="opt ${model.body === k ? 'is-on' : ''}" data-v="${k}">${BODY[k]}</button>`; }).join('')}
                  </div>
                </div>
                <div class="ctrl">
                  <div class="ctrl__label">毛色</div>
                  <div class="swatches" data-group="wCoat">
                    ${COATS.map(function (c) { return `<button class="swatch ${model.coat.toLowerCase() === c.toLowerCase() ? 'is-on' : ''}" data-v="${c}" style="background:${c};width:26px;height:26px" aria-label="毛色"></button>`; }).join('')}
                    <label class="swatch swatch--custom" style="width:26px;height:26px"><input type="color" id="wCustom" value="${model.coat}"></label>
                  </div>
                </div>
                <div class="ctrl">
                  <div class="ctrl__label">花纹</div>
                  <div class="opts" data-group="wPattern">
                    ${Object.keys(PATTERN).map(function (k) { return `<button class="opt ${model.pattern === k ? 'is-on' : ''}" data-v="${k}">${PATTERN[k]}</button>`; }).join('')}
                  </div>
                </div>
                <div class="ctrl">
                  <div class="ctrl__label">材质</div>
                  <div class="opts" data-group="wMaterial">
                    ${Object.keys(MAT).map(function (k) { return `<button class="opt ${model.material === k ? 'is-on' : ''}" data-v="${k}">${MAT[k]}</button>`; }).join('')}
                  </div>
                </div>
              </div>
            </div>

            <div class="photo-fit" style="margin-bottom:6px">
              <div class="photo-fit__head">
                <b>用照片生成</b>
                <button class="photo-fit__btn" id="photoFit" type="button">用已上传的照片</button>
              </div>
              <p class="fine" style="margin-top:6px">从第二步的照片里取毛色和花纹，套到下面的模型参数上。</p>
            </div>

            <div class="field">
              <label for="fEpitaph">想对它说的一句话</label>
              <input class="input" id="fEpitaph" maxlength="60" placeholder="一句挂在门口的话" value="${existing ? esc(existing.epitaph || '') : ''}">
              <span class="hint">不超过 60 个字。可以以后再改。</span>
            </div>
            <div class="field">
              <label for="fStory">它的故事</label>
              <textarea class="textarea" id="fStory" rows="6" placeholder="第一次见面那天、它最爱吃的零食、最后一次散步……一段一段地写，空行分段。">${existing && existing.story ? esc(existing.story.join('\n\n')) : ''}</textarea>
            </div>
          </div>
          <div class="wiz__foot">
            <button class="btn btn--ghost" id="prev3">${ICO('arrowLeft', 15)} 上一步</button>
            <div class="right">
              <button class="btn btn--primary" id="save">${isEdit ? '保存修改' : '建好这间小屋'} ${ICO('check', 15)}</button>
            </div>
          </div>
        </div>
      </div>
    </section>`;

    return {
      html: html,
      mount: function (root) {
        var viewer = null;

        function pane(n) {
          step = n;
          root.querySelectorAll('.wiz__pane').forEach(function (p) {
            p.classList.toggle('is-on', p.getAttribute('data-pane') === String(n));
          });
          root.querySelectorAll('.wiz__step').forEach(function (s) {
            var k = Number(s.getAttribute('data-step'));
            s.classList.toggle('is-on', k === n);
            s.classList.toggle('done', k < n);
          });
          if (n === 3) {
            ensureViewer();
            pane3Sync();
          }
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        /* ---------- 小屋选择 ---------- */
        root.querySelector('#pickPlot').addEventListener('click', function () {
          var state = St.plotState();
          if (plot) state[plot] = null;
          var body = `<p class="fine" style="margin-bottom:12px">点击一块空地，把它留下。${plot ? '当前：' + esc(St.plotLabel(plot)) : ''}</p>
            <div id="pickMap" style="border:1px solid #E1DACA;border-radius:3px;overflow:hidden">${S.gardenMap(state)}</div>`;
          UI.modal({
            title: '在乐园里选一块草地',
            body: body,
            onMount: function (mr, close) {
              mr.querySelector('#pickMap').addEventListener('click', function (e) {
                var g = e.target.closest('.plot');
                if (!g) return;
                if (g.classList.contains('plot--taken')) { UI.toast('这块草地已经有小家伙住下了。'); return; }
                plot = g.getAttribute('data-plot');
                root.querySelector('#plotNo').textContent = plot;
                root.querySelector('#plotName').textContent = St.plotLabel(plot) + ' · 固定门牌';
                close();
                UI.toast('已选定 ' + St.plotLabel(plot));
              });
            }
          });
        });

        /* ---------- 步骤 1 → 2 ---------- */
        root.querySelector('#next1').addEventListener('click', function () {
          var name = root.querySelector('#fName').value.trim();
          if (!name) { root.querySelector('#fName').focus(); UI.toast('先写下它的名字吧。'); return; }
          var birth = root.querySelector('#fBirth').value;
          var passing = root.querySelector('#fPassing').value;
          if (birth && passing && passing < birth) {
            root.querySelector('#fPassing').focus();
            UI.toast('离开的日子不能早于生日，请再检查一下。');
            return;
          }
          pane(2);
        });
        root.querySelector('#prev2').addEventListener('click', function () { pane(1); });
        root.querySelector('#next2').addEventListener('click', function () { pane(3); });
        root.querySelector('#prev3').addEventListener('click', function () { pane(2); });

        /* ---------- 取消 ---------- */
        root.querySelector('#cancelBtn').addEventListener('click', function () {
          if (isEdit) { location.hash = '#/memorial/' + encodeURIComponent(existing.id); return; }
          if (existing && fromStudio) {
            St.remove(existing.id);
            UI.toast('已取消，空地已释放。');
            location.hash = '#/garden';
            return;
          }
          location.hash = '#/garden';
        });

        /* ---------- 上传 ---------- */
        var listEl = root.querySelector('#upList');
        function renderUp() {
          var all = (existing ? existing.media || [] : []).concat(pending);
          listEl.innerHTML = all.map(function (x) {
            var isPending = pending.indexOf(x) >= 0;
            if (x.kind === 'video') {
              return `<div class="up-item up-item--video" data-id="${esc(x.id)}"><span>${ICO('film', 20)}</span><span>视频${x.duration ? ' · ' + Math.round(x.duration) + 's' : ''}</span><button class="up-item__x" data-rm="${esc(x.id)}" aria-label="移除">×</button></div>`;
            }
            if (x.kind === 'card') {
              return `<div class="up-item" data-id="${esc(x.id)}">${S.memoryTile(x.motif, model.coat, 3, x.label || '', model.species)}<button class="up-item__x" data-rm="${esc(x.id)}" aria-label="移除">×</button></div>`;
            }
            return `<div class="up-item" data-id="${esc(x.id)}"><img data-mid="${esc(x.id)}" alt=""><button class="up-item__x" data-rm="${esc(x.id)}" aria-label="移除">×</button></div>`;
          }).join('');
          window.UI.hydrate(listEl);
        }
        renderUp();

        listEl.addEventListener('click', function (e) {
          var b = e.target.closest('[data-rm]');
          if (!b) return;
          var id = b.getAttribute('data-rm');
          var i = pending.findIndex(function (x) { return x.id === id; });
          if (i >= 0) { pending.splice(i, 1); }
          else if (existing) { St.removeMedia(existing.id, id); }
          renderUp();
        });

        var drop = root.querySelector('#drop');
        var fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*,video/*';
        fileInput.multiple = true;
        fileInput.onchange = function () { addFiles(Array.prototype.slice.call(fileInput.files || [])); };

        function addFiles(files) {
          if (!files.length) return;
          UI.toast('正在保存 ' + files.length + ' 个文件…');
          var chain = Promise.resolve();
          files.forEach(function (f) {
            chain = chain.then(function () {
              return St.addMedia(f).then(function (meta) {
                pending.push(meta);
                if (existing) St.addMediaTo(existing.id, [meta]);
                renderUp();
              });
            });
          });
          chain.then(function () { UI.toast('已存入 ' + files.length + ' 个文件。'); })
            .catch(function () { UI.toast('有文件保存失败，可能是空间不足。'); });
        }
        drop.addEventListener('click', function () { fileInput.click(); });
        drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
        ['dragenter', 'dragover'].forEach(function (ev) {
          drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-drag'); });
        });
        ['dragleave', 'drop'].forEach(function (ev) {
          drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-drag'); });
        });
        drop.addEventListener('drop', function (e) {
          addFiles(Array.prototype.slice.call(e.dataTransfer.files || []));
        });

        /* ---------- 步骤 3：雕像 ---------- */
        function ensureViewer() {
          var cv = root.querySelector('#wizCanvas');
          if (!cv || viewer) return;
          if (!window.Pet3D.supported()) {
            cv.parentNode.innerHTML = '<div style="display:grid;place-items:center;height:100%">' +
              S.petBust(model.species, model.coat, { w: 200, h: 200 }) + '</div>';
            return;
          }
          viewer = window.Pet3D.create(cv, { autoRotate: true });
          if (viewer) { viewer.setModel(model); viewer.setMaterial(model.material); }
        }
        function pane3Sync() {
          if (viewer) { viewer.setModel(model); viewer.setMaterial(model.material); }
          var tag = root.querySelector('#wizTag');
          if (tag) tag.textContent = MAT[model.material];
          root.querySelectorAll('.wiz3__ctrl [data-group]').forEach(function (g) {
            var key = g.getAttribute('data-group');
            var val = key === 'wSpecies' ? model.species : key === 'wBody' ? model.body : key === 'wCoat' ? model.coat : key === 'wPattern' ? model.pattern : model.material;
            g.querySelectorAll('.opt[data-v],.swatch[data-v]').forEach(function (b) {
              b.classList.toggle('is-on', b.getAttribute('data-v').toLowerCase() === String(val).toLowerCase());
            });
          });
        }

        root.addEventListener('click', function (e) {
          var b = e.target.closest('.wiz3__ctrl .opt[data-v],.wiz3__ctrl .swatch[data-v]');
          if (!b) return;
          var g = b.closest('[data-group]').getAttribute('data-group');
          var v = b.getAttribute('data-v');
          if (g === 'wSpecies') model.species = v;
          if (g === 'wBody') model.body = v;
          if (g === 'wCoat') model.coat = v;
          if (g === 'wPattern') model.pattern = v;
          if (g === 'wMaterial') model.material = v;
          pane3Sync();
        });
        var wc = root.querySelector('#wCustom');
        if (wc) wc.addEventListener('input', function () { model.coat = wc.value; pane3Sync(); });

        /* ---- 用已上传的照片生成 ---- */
        var pfBtn = root.querySelector('#photoFit');
        if (pfBtn) {
          pfBtn.addEventListener('click', function () {
            var first = pending[0] || (existing && existing.media ? existing.media[0] : null);
            if (!first || first.kind === 'card') { UI.toast('先在第二步上传一张照片。'); return; }
            if (!window.PhotoModel) { UI.toast('照片分析脚本没加载。'); return; }
            UI.toast('正在看照片…');
            St.mediaBlob(first.id).then(function (blob) {
              if (!blob) { UI.toast('照片读不出来。'); return; }
              var url = URL.createObjectURL(blob);
              var img = new Image();
              img.onload = function () {
                var r = window.PhotoModel.analyzeSource(img);
                URL.revokeObjectURL(url);
                if (!r) { UI.toast('这张照片没读出内容。'); return; }
                model.coat = r.coat;
                model.secondary = r.secondary;
                model.pattern = r.pattern;
                pane3Sync();
                UI.toast('已按照片调成：' + ({ solid: '纯色', patch: '奶牛', tabby: '虎斑', socks: '白袜' }[r.pattern] || '纯色'));
              };
              img.onerror = function () { URL.revokeObjectURL(url); UI.toast('照片读不出来。'); };
              img.src = url;
            });
          });
        }

        /* ---------- 保存 ---------- */
        root.querySelector('#save').addEventListener('click', function () {
          var name = root.querySelector('#fName').value.trim();
          if (!name) { pane(1); root.querySelector('#fName').focus(); UI.toast('名字还是空的。'); return; }
          if (!plot) { UI.toast('没有可用的空地了。'); return; }
          var occupied = St.plotState()[plot];
          if (occupied && (!isEdit || occupied.id !== existing.id)) {
            pane(1);
            UI.toast('这个门牌刚刚被认领了，请换一块空地。');
            return;
          }
          var data = {
            name: name,
            species: model.species,
            breed: root.querySelector('#fBreed').value.trim(),
            birth: root.querySelector('#fBirth').value,
            passing: root.querySelector('#fPassing').value,
            plot: plot,
            coat: model.coat,
            pattern: model.pattern,
            body: model.body,
            model: Object.assign({}, model),
            epitaph: root.querySelector('#fEpitaph').value.trim(),
            story: root.querySelector('#fStory').value.split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean)
          };
          var m;
          if (isEdit) {
            m = St.update(existing.id, data);
            UI.toast('已保存。');
          } else {
            m = St.create(data);
            if (pending.length) St.addMediaTo(m.id, pending);
            UI.toast('小屋建好了，' + St.plotLabel(m.plot) + '。');
          }
          location.hash = '#/memorial/' + encodeURIComponent(m.id);
        });

        root._destroy = function () { if (viewer) viewer.destroy(); };
      }
    };
  }

  window.Wizard = { create: create };
})();
