/* =========================================================
   store.js — 数据层
   · 纪念馆结构数据 → localStorage
   · 照片 / 视频二进制 → IndexedDB（失败时退化为内存）
   window.Store
   ========================================================= */
(function () {
  'use strict';

  var KEY = 'windmillpark.v2';
  var SECTIONS = [
    { key: 'A', name: '南坡草地', note: '坡缓，晒得到整个下午的太阳' },
    { key: 'B', name: '风车草坡', note: '风车转起来时，草一起倒向一边' },
    { key: 'C', name: '小溪草地', note: '有水，有石头，夏天最凉快' }
  ];

  var PLOTS = [];
  SECTIONS.forEach(function (s) {
    for (var i = 1; i <= 12; i++) PLOTS.push(s.key + '-' + String(i).padStart(2, '0'));
  });

  function sectionOf(plot) {
    var k = String(plot || '').charAt(0).toUpperCase();
    return SECTIONS.filter(function (s) { return s.key === k; })[0] || SECTIONS[0];
  }
  function plotLabel(plot) {
    var s = sectionOf(plot);
    return s.name + ' ' + plot;
  }
  function houseLabel(plot) {
    return plot + ' 号小屋';
  }

  /* ---------- 基础读写 ---------- */
  var cache = null;
  function load() {
    if (cache) return cache;
    try {
      var raw = localStorage.getItem(KEY);
      cache = raw ? JSON.parse(raw) : null;
    } catch (e) { cache = null; }
    if (!cache || !Array.isArray(cache.memorials)) {
      cache = { version: 1, memorials: [] };
    }
    return cache;
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(load()));
      return true;
    } catch (e) {
      console.warn('[store] 保存失败', e);
      window.dispatchEvent(new CustomEvent('windmill:store-error'));
      return false;
    }
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  }

  /* ---------- IndexedDB ---------- */
  var DB = null, idbOk = true, memMedia = new Map(), urlCache = new Map();

  function openDB() {
    return new Promise(function (resolve) {
      if (DB) return resolve(DB);
      if (!idbOk || !window.indexedDB) { idbOk = false; return resolve(null); }
      var req;
      try { req = indexedDB.open('windmillpark', 2); }
      catch (e) { idbOk = false; return resolve(null); }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('scans')) db.createObjectStore('scans', { keyPath: 'id' });
      };
      req.onsuccess = function () { DB = req.result; resolve(DB); };
      req.onerror = function () { idbOk = false; resolve(null); };
      setTimeout(function () { if (!DB) resolve(null); }, 1200);
    });
  }

  function idbPut(rec) {
    return openDB().then(function (db) {
      if (!db) { memMedia.set(rec.id, rec); return rec.id; }
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('media', 'readwrite');
          tx.objectStore('media').put(rec);
          tx.oncomplete = function () { resolve(rec.id); };
          tx.onerror = function () { memMedia.set(rec.id, rec); resolve(rec.id); };
        } catch (e) { memMedia.set(rec.id, rec); resolve(rec.id); }
      });
    });
  }

  function idbGet(id) {
    if (memMedia.has(id)) return Promise.resolve(memMedia.get(id));
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('media', 'readonly');
          var rq = tx.objectStore('media').get(id);
          rq.onsuccess = function () { resolve(rq.result || null); };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }

  function idbDel(id) {
    memMedia.delete(id);
    var u = urlCache.get(id);
    if (u) { URL.revokeObjectURL(u); urlCache.delete(id); }
    return openDB().then(function (db) {
      if (!db) return;
      try {
        var tx = db.transaction('media', 'readwrite');
        tx.objectStore('media').delete(id);
      } catch (e) { /* ignore */ }
    });
  }

  /* ---------- 重建网格（仅用于旧数据和备份，当前没有功能再生产它们） ---------- */
  function saveScan(geo) {
    var id = uid('sc');
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('scans', 'readwrite');
          tx.objectStore('scans').put({ id: id, pos: geo.pos, nor: geo.nor, col: geo.col });
          tx.oncomplete = function () { resolve(id); };
          tx.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }

  function getScan(id) {
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('scans', 'readonly');
          var rq = tx.objectStore('scans').get(id);
          rq.onsuccess = function () {
            var r = rq.result;
            if (!r || !r.pos) return resolve(null);
            resolve({ pos: r.pos, nor: r.nor, col: r.col, count: r.pos.length / 3 });
          };
          rq.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }

  /* ---------- 图片压缩 ---------- */
  function shrink(file) {
    return new Promise(function (resolve) {
      if (!/^image\//.test(file.type) || file.type === 'image/gif') {
        return resolve({ blob: file, w: 0, h: 0 });
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || 1200, h = img.naturalHeight || 900;
        var max = 1600, s = Math.min(1, max / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
        try {
          var cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
          cv.toBlob(function (b) {
            URL.revokeObjectURL(url);
            resolve({ blob: b || file, w: cw, h: ch });
          }, 'image/jpeg', 0.86);
        } catch (e) {
          URL.revokeObjectURL(url);
          resolve({ blob: file, w: w, h: h });
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve({ blob: file, w: 0, h: 0 }); };
      img.src = url;
    });
  }

  function videoMeta(file) {
    return new Promise(function (resolve) {
      var v = document.createElement('video');
      var url = URL.createObjectURL(file);
      var done = false;
      function fin(r) { if (done) return; done = true; URL.revokeObjectURL(url); resolve(r); }
      v.preload = 'metadata';
      v.onloadedmetadata = function () { fin({ w: v.videoWidth, h: v.videoHeight, duration: v.duration || 0 }); };
      v.onerror = function () { fin({ w: 0, h: 0, duration: 0 }); };
      setTimeout(function () { fin({ w: 0, h: 0, duration: 0 }); }, 4000);
      v.src = url;
    });
  }

  /** 把一个 File 收进本地库，返回媒体元信息 */
  function addMedia(file) {
    var kind = /^video\//.test(file.type) ? 'video' : 'photo';
    var prep = kind === 'video'
      ? videoMeta(file).then(function (m) { return { blob: file, w: m.w, h: m.h, duration: m.duration }; })
      : shrink(file);
    return prep.then(function (r) {
      var id = uid('md');
      return idbPut({ id: id, blob: r.blob, kind: kind, name: file.name || '', type: (r.blob && r.blob.type) || file.type }).then(function () {
        return { id: id, kind: kind, w: r.w, h: r.h, duration: r.duration || 0, name: file.name || '', caption: '' };
      });
    });
  }

  /** 保存已经抠好的透明 PNG，不再转成 JPEG，避免丢失透明背景 */
  function addCutout(blob, name) {
    var id = uid('pet');
    return idbPut({ id: id, blob: blob, kind: 'pet-cutout', name: name || '', type: 'image/png' }).then(function () {
      return { id: id, kind: 'pet-cutout', name: name || '' };
    });
  }

  function deleteCutout(id) {
    if (!id) return Promise.resolve();
    var oldURL = urlCache.get(id);
    if (oldURL) { URL.revokeObjectURL(oldURL); urlCache.delete(id); }
    return idbDel(id);
  }

  function mediaURL(id) {
    if (!id) return Promise.resolve('');
    if (urlCache.has(id)) return Promise.resolve(urlCache.get(id));
    return idbGet(id).then(function (rec) {
      if (!rec || !rec.blob) return '';
      var u = URL.createObjectURL(rec.blob);
      urlCache.set(id, u);
      return u;
    });
  }

  function mediaBlob(id) {
    return idbGet(id).then(function (r) { return r && r.blob ? r.blob : null; });
  }

  /* ---------- 完整备份与恢复 ---------- */
  function blobToDataURL(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error || new Error('读取影像失败')); };
      reader.readAsDataURL(blob);
    });
  }

  function dataURLToBlob(value) {
    var match = /^data:([^;]+);base64,(.+)$/.exec(String(value || ''));
    if (!match) throw new Error('备份中的影像格式不正确');
    var binary = atob(match[2]);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: match[1] || 'application/octet-stream' });
  }

  function putScanRecord(rec) {
    return openDB().then(function (db) {
      if (!db) throw new Error('当前浏览器无法保存重建网格');
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('scans', 'readwrite');
        tx.objectStore('scans').put(rec);
        tx.oncomplete = function () { resolve(rec.id); };
        tx.onerror = function () { reject(tx.error || new Error('重建网格保存失败')); };
      });
    });
  }

  function exportBackup() {
    var data = JSON.parse(JSON.stringify(load()));
    var payload = {
      format: 'windmill-park-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: data,
      media: [],
      scans: []
    };
    var mediaIds = [], scanIds = [];
    data.memorials.forEach(function (m) {
      (m.media || []).forEach(function (x) {
        if (x.kind !== 'card' && x.id && mediaIds.indexOf(x.id) < 0) mediaIds.push(x.id);
      });
      if (m.photoPetId && mediaIds.indexOf(m.photoPetId) < 0) mediaIds.push(m.photoPetId);
      var scanId = m.model && m.model.scanId;
      if (scanId && scanIds.indexOf(scanId) < 0) scanIds.push(scanId);
    });
    var chain = Promise.resolve();
    mediaIds.forEach(function (id) {
      chain = chain.then(function () {
        return idbGet(id).then(function (rec) {
          if (!rec || !rec.blob) return;
          return blobToDataURL(rec.blob).then(function (dataURL) {
            payload.media.push({ id: id, kind: rec.kind, name: rec.name || '', type: rec.type || rec.blob.type, dataURL: dataURL });
          });
        });
      });
    });
    scanIds.forEach(function (id) {
      chain = chain.then(function () {
        return getScan(id).then(function (geo) {
          if (!geo) return;
          payload.scans.push({ id: id, pos: Array.from(geo.pos), nor: Array.from(geo.nor), col: Array.from(geo.col) });
        });
      });
    });
    return chain.then(function () {
      return new Blob([JSON.stringify(payload)], { type: 'application/json;charset=utf-8' });
    });
  }

  function validateBackup(payload) {
    if (!payload || payload.format !== 'windmill-park-backup' || payload.version !== 1 || !payload.data || !Array.isArray(payload.data.memorials)) {
      throw new Error('这不是风车乐园的完整备份文件');
    }
    if (!Array.isArray(payload.media || []) || !Array.isArray(payload.scans || [])) throw new Error('备份内容不完整');
    var ids = {}, plots = {};
    payload.data.memorials.forEach(function (m) {
      if (!m || typeof m.id !== 'string' || !m.id || ids[m.id]) throw new Error('备份里有重复或无效的小屋编号');
      if (typeof m.name !== 'string' || PLOTS.indexOf(m.plot) < 0 || plots[m.plot]) throw new Error('备份里有重复或无效的门牌');
      ids[m.id] = true; plots[m.plot] = true;
    });
    return payload;
  }

  function importBackup(payload) {
    validateBackup(payload);
    var chain = Promise.resolve();
    (payload.media || []).forEach(function (item) {
      chain = chain.then(function () {
        if (!item || !item.id) throw new Error('备份里有无效的影像记录');
        return idbPut({ id: item.id, blob: dataURLToBlob(item.dataURL), kind: item.kind, name: item.name || '', type: item.type || '' });
      });
    });
    (payload.scans || []).forEach(function (item) {
      chain = chain.then(function () {
        if (!item || !item.id || !Array.isArray(item.pos) || !Array.isArray(item.nor) || !Array.isArray(item.col)) throw new Error('备份里的重建网格不完整');
        return putScanRecord({ id: item.id, pos: new Float32Array(item.pos), nor: new Float32Array(item.nor), col: new Float32Array(item.col) });
      });
    });
    return chain.then(function () {
      var restored = JSON.parse(JSON.stringify(payload.data));
      restored.version = 1;
      restored.seeded = true;
      cache = restored;
      if (!save()) throw new Error('浏览器存储空间不足，恢复未完成');
      return restored.memorials.length;
    });
  }

  /* ---------- 纪念馆 ---------- */
  function all() { return load().memorials.slice(); }
  function get(id) { return load().memorials.filter(function (m) { return m.id === id; })[0] || null; }

  function nextFreePlot() {
    var used = {};
    load().memorials.forEach(function (m) { used[m.plot] = 1; });
    for (var i = 0; i < PLOTS.length; i++) if (!used[PLOTS[i]]) return PLOTS[i];
    return null;
  }

  function plotState() {
    var st = {};
    load().memorials.forEach(function (m) {
      if (!m.plot) return;
      st[m.plot] = { id: m.id, name: m.name, species: m.species, coat: m.coat, mine: !!m.mine };
    });
    return st;
  }

  function create(data) {
    var db = load();
    var m = {
      id: uid('mem'),
      createdAt: Date.now(),
      name: '未命名',
      species: 'cat',
      breed: '',
      coat: '#C9A87C',
      pattern: 'solid',
      body: 'medium',
      collar: 'none',
      collarColor: '#C69B97',
      birth: '',
      passing: '',
      plot: nextFreePlot() || 'A-01',
      epitaph: '',
      story: [],
      model: null,
      media: [],
      cover: null,
      flowers: 0,
      candles: 0,
      messages: [],
      mine: true
    };
    Object.keys(data || {}).forEach(function (k) { m[k] = data[k]; });
    if (!m.model) m.model = { species: m.species, coat: m.coat, pattern: m.pattern, body: m.body, collar: m.collar, collarColor: m.collarColor, material: 'color' };
    db.memorials.unshift(m);
    save();
    return m;
  }

  function update(id, patch) {
    var m = get(id);
    if (!m) return null;
    Object.keys(patch || {}).forEach(function (k) { m[k] = patch[k]; });
    save();
    return m;
  }

  function remove(id) {
    var db = load();
    var m = get(id);
    if (!m) return;
    (m.media || []).forEach(function (x) { idbDel(x.id); });
    if (m.photoPetId) idbDel(m.photoPetId);
    db.memorials = db.memorials.filter(function (x) { return x.id !== id; });
    save();
  }

  function addTribute(id, kind) {
    var m = get(id);
    if (!m) return null;
    if (kind === 'flower') m.flowers = (m.flowers || 0) + 1;
    if (kind === 'candle') m.candles = (m.candles || 0) + 1;
    save();
    return m;
  }

  function addMessage(id, msg) {
    var m = get(id);
    if (!m) return null;
    m.messages = m.messages || [];
    m.messages.unshift({ id: uid('ms'), from: msg.from || '一位来访者', text: msg.text, at: Date.now() });
    save();
    return m;
  }

  function addMediaTo(id, metas) {
    var m = get(id);
    if (!m) return null;
    m.media = (m.media || []).concat(metas);
    if (!m.cover && metas.length) m.cover = metas[0].id;
    save();
    return m;
  }

  function removeMedia(id, mediaId) {
    var m = get(id);
    if (!m) return;
    m.media = (m.media || []).filter(function (x) { return x.id !== mediaId; });
    if (m.cover === mediaId) m.cover = m.media.length ? m.media[0].id : null;
    idbDel(mediaId);
    save();
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) { /* noop */ }
    cache = null;
  }

  /* ---------- 示例数据 ---------- */
  function seed() {
    var data = load();
    if (data.memorials.length) {
      if (!data.seeded) { data.seeded = true; save(); }
      return data.memorials;
    }
    if (data.seeded) return data.memorials;

    var day = 86400000;
    var seeds = [
      {
        name: '豆豆', species: 'dog', breed: '金毛寻回犬', coat: '#C79A63', pattern: 'solid', body: 'large',
        birth: '2010-04-12', passing: '2024-11-03', plot: 'A-03',
        epitaph: '它把十四年都用来等我回家。现在换我等它，在一棵松树下面。',
        story: [
          '豆豆是毕业那年从救助站带回来的。它那时已经一岁多，怕打雷，怕扫地机器人，唯独不怕我。',
          '后来它学会了很多事：在我加班到家时叼拖鞋，在我哭的时候把头搁在我膝盖上，在每一个周末的清晨准时用鼻子顶开卧室门。',
          '最后那半年，它走得很慢。我们还是每天去同一片草地，它闻一会儿，就趴下晒太阳。我知道它是在陪我练习告别。'
        ],
        model: { species: 'dog', coat: '#C79A63', pattern: 'solid', body: 'large', collar: 'tag', collarColor: '#8C6A3F', material: 'color' },
        flowers: 128, candles: 96,
        media: [
          { kind: 'card', motif: 'sea', label: '2019 · 第一次看海' },
          { kind: 'card', motif: 'meadow', label: '2021 · 后山的草地' }
        ],
        messages: [
          { from: '小满', text: '豆豆，今年院子里的桂花又开了。你以前总在树下打滚，一身花。', at: Date.now() - day * 3 },
          { from: '妈妈', text: '它走的那天我煮了排骨，它闻了闻，还是努力站起来吃了一块。', at: Date.now() - day * 26 }
        ]
      },
      {
        name: '芝麻', species: 'cat', breed: '布偶猫', coat: '#E7DFD0', pattern: 'patch', body: 'medium',
        birth: '2014-06-01', passing: '2025-02-18', plot: 'B-07',
        epitaph: '你总在窗台上看雨。如今雨落在你身上，也不会淋湿你了。',
        story: [
          '芝麻来家里的第一天，躲在沙发底下八个小时。半夜它自己跳上床，在我枕边睡了。',
          '它喜欢一切温暖的地方：晒过的被子、路由器、刚洗完澡的浴室地垫。它从不叫，只有在饿的时候，会用额头顶我的手背。',
          '二月的那个清晨，它在我怀里慢慢安静下来。窗外下着小雨，很像它小时候看雨的那个下午。'
        ],
        model: { species: 'cat', coat: '#E7DFD0', pattern: 'patch', body: 'medium', collar: 'bell', collarColor: '#C69B97', material: 'color' },
        flowers: 214, candles: 173,
        media: [
          { kind: 'card', motif: 'window', label: '2020 · 窗台上的雨' }
        ],
        messages: [
          { from: '阿默', text: '芝麻，我又把被子晒了。只晒了你那一侧。', at: Date.now() - day * 1 },
          { from: '邻居李奶奶', text: '它每天下午都在窗台上跟我打招呼，我很想它。', at: Date.now() - day * 12 }
        ]
      },
      {
        name: '团子', species: 'rabbit', breed: '荷兰垂耳兔', coat: '#A9805A', pattern: 'solid', body: 'small',
        birth: '2016-09-20', passing: '2024-12-25', plot: 'C-02',
        epitaph: '你胆子那么小，却总在半夜跳上床，把脸埋进我的手心。',
        story: [
          '团子是圣诞节前被人放在纸箱里送到宠物医院的，箱子上写着「请好好照顾它」。',
          '它花了三个月才肯让我摸。后来它会在听到冰箱门的声音时跑过来，因为它知道里面有生菜。',
          '最后一个月，它不太吃东西了。我把它抱到阳台上晒太阳，它把下巴搁在我手腕上，一直没动。'
        ],
        model: { species: 'rabbit', coat: '#A9805A', pattern: 'solid', body: 'small', collar: 'ribbon', collarColor: '#B98A7E', material: 'color' },
        flowers: 76, candles: 58,
        media: [
          { kind: 'card', motif: 'meadow', label: '2022 · 阳台上的蒲公英' }
        ],
        messages: [
          { from: '小周', text: '团子，今天的生菜很新鲜。放在你碗里了。', at: Date.now() - day * 5 }
        ]
      },
      {
        name: '阿福', species: 'dog', breed: '中华田园犬', coat: '#B8875A', pattern: 'socks', body: 'medium',
        birth: '2008-03-15', passing: '2023-08-09', plot: 'A-09',
        epitaph: '它没学会握手，但学会了在我难过的时候，把头搁在我膝盖上。',
        story: [
          '阿福是外婆家的狗，我小时候放假就去外婆家，它是我整个童年的玩伴。',
          '它一辈子没进过城，没见过海，但它守着一整个村子，也守着我长大。',
          '外婆走后，它也老得很快。现在它住在外婆家后山的桃树下，那年桃子结得特别好。'
        ],
        model: { species: 'dog', coat: '#B8875A', pattern: 'socks', body: 'medium', collar: 'none', collarColor: '#8C6A3F', material: 'bronze' },
        flowers: 342, candles: 289,
        media: [
          { kind: 'card', motif: 'path', label: '2009 · 回外婆家的路' }
        ],
        messages: [
          { from: '阿宁', text: '阿福，后山的桃子又熟了。外婆要是知道你也在那儿，应该会高兴。', at: Date.now() - day * 40 }
        ]
      },
      {
        name: '布丁', species: 'cat', breed: '英国短毛猫', coat: '#9AA3A8', pattern: 'tabby', body: 'medium',
        birth: '2012-01-22', passing: '2025-06-30', plot: 'B-11',
        epitaph: '你走的那天阳光很好。我想你只是找了一个更暖的地方晒太阳。',
        story: [
          '布丁是这个家里脾气最差的成员，也是唯一一个会在我进门时坐在玄关等我的。',
          '它有个坏习惯，喜欢把桌上的笔推下去，然后看着我去捡。这件事它做了十三年。',
          '现在桌上很整齐，没有笔掉下来了。我反而有点不习惯。'
        ],
        model: { species: 'cat', coat: '#9AA3A8', pattern: 'tabby', body: 'medium', collar: 'tag', collarColor: '#AE8752', material: 'color' },
        flowers: 189, candles: 141,
        media: [
          { kind: 'card', motif: 'window', label: '2023 · 桌上的笔' }
        ],
        messages: []
      }
    ];

    seeds.forEach(function (s, i) {
      var m = Object.assign({}, s);
      m.id = 'mem_seed' + (i + 1);
      m.createdAt = Date.now() - day * (42 + i * 17);
      m.mine = false;
      m.media = (s.media || []).map(function (x, j) {
        return { id: 'card_' + (i + 1) + '_' + j, kind: 'card', motif: x.motif, label: x.label, w: 400, h: 300 };
      });
      m.cover = m.media.length ? m.media[0].id : null;
      m.messages = (s.messages || []).map(function (x, j) {
        return { id: 'msg_' + (i + 1) + '_' + j, from: x.from, text: x.text, at: x.at };
      });
      m.story = s.story || [];
      data.memorials.push(m);
    });
    data.seeded = true;
    save();
    return data.memorials;
  }

  /* ---------- 时间工具 ---------- */
  function daysBetween(a, b) {
    var d1 = new Date(a), d2 = new Date(b);
    return Math.round((d2 - d1) / 86400000);
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
  }
  function lifespan(birth, passing) {
    if (!birth || !passing) return '';
    var b = new Date(birth), p = new Date(passing);
    if (isNaN(b) || isNaN(p) || p < b) return '';
    var months = (p.getFullYear() - b.getFullYear()) * 12 + (p.getMonth() - b.getMonth());
    if (p.getDate() < b.getDate()) months -= 1;
    var y = Math.floor(months / 12), mo = months % 12;
    if (y <= 0) return mo + ' 个月';
    return y + ' 年' + (mo ? ' ' + mo + ' 个月' : '');
  }
  function daysSince(iso) {
    if (!iso) return 0;
    var d = new Date(iso), now = new Date();
    if (isNaN(d)) return 0;
    var a = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((b - a) / 86400000);
  }
  function relTime(ts) {
    var d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return '刚刚';
    if (d < 3600) return Math.floor(d / 60) + ' 分钟前';
    if (d < 86400) return Math.floor(d / 3600) + ' 小时前';
    if (d < 86400 * 30) return Math.floor(d / 86400) + ' 天前';
    var dt = new Date(ts);
    return (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日';
  }
  function anniversary(passing) {
    if (!passing) return null;
    var parts = String(passing).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var next = new Date(today.getFullYear(), parts[1] - 1, parts[2]);
    if (next < today) next = new Date(today.getFullYear() + 1, parts[1] - 1, parts[2]);
    return { days: Math.round((next - today) / 86400000), date: parts[1] + ' 月 ' + parts[2] + ' 日' };
  }

  /* ---------- 本地账号（没有后端，只存在这台浏览器） ---------- */
  var USER_KEY = 'windmillpark.user';

  function getUser() {
    try {
      var raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function setUser(u) {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(u));
      return true;
    } catch (e) { return false; }
  }

  function clearUser() {
    try { localStorage.removeItem(USER_KEY); } catch (e) { /* ignore */ }
  }

  /** 头像压成 200px 的 dataURL，直接塞进 user 对象 */
  function compressAvatar(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = 200;
        var cv = document.createElement('canvas');
        cv.width = s; cv.height = s;
        var ctx = cv.getContext('2d');
        var side = Math.min(img.naturalWidth, img.naturalHeight);
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, s, s);
        URL.revokeObjectURL(url);
        try { resolve(cv.toDataURL('image/jpeg', 0.82)); } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片读不出来')); };
      img.src = url;
    });
  }

  window.Store = {
    SECTIONS: SECTIONS,
    PLOTS: PLOTS,
    sectionOf: sectionOf,
    plotLabel: plotLabel,
    houseLabel: houseLabel,
    all: all,
    get: get,
    create: create,
    update: update,
    remove: remove,
    nextFreePlot: nextFreePlot,
    plotState: plotState,
    addMedia: addMedia,
    addCutout: addCutout,
    deleteCutout: deleteCutout,
    mediaURL: mediaURL,
    saveScan: saveScan,
    getScan: getScan,
    mediaBlob: mediaBlob,
    exportBackup: exportBackup,
    importBackup: importBackup,
    addMediaTo: addMediaTo,
    removeMedia: removeMedia,
    addTribute: addTribute,
    addMessage: addMessage,
    reset: reset,
    seed: seed,
    fmtDate: fmtDate,
    lifespan: lifespan,
    daysSince: daysSince,
    daysBetween: daysBetween,
    relTime: relTime,
    anniversary: anniversary,
    uid: uid,
    getUser: getUser,
    setUser: setUser,
    clearUser: clearUser,
    compressAvatar: compressAvatar,
    idbSupported: function () { return idbOk; }
  };
})();
