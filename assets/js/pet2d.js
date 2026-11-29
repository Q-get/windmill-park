/* =========================================================
   pet2d.js — 平面（SVG）宠物形象
   和原来的 pet3d.js 用同一套接口（window.Pet3D），
   页面里的 setModel / setMaterial / setAutoRotate 都不用改。
   不是 3D，是手绘风格的平面插画：侧视、有影子、能按毛色/花纹/项圈变。
   ========================================================= */
(function () {
  'use strict';

  var MATERIALS = {
    color: { tint: null, label: '彩色' },
    stone: { tint: '#EDE7DA', ink: '#B9AF9B', label: '石膏' },
    bronze: { tint: '#A9763F', ink: '#7C5327', label: '铜' }
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function shade(hex, k) {
    var h = String(hex || '#C9A87C').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); };
    return '#' + [f(r), f(g), f(b)].map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  /* 侧视的小动物：身体 / 头 / 耳 / 腿 / 尾 / 五官 / 花纹 / 项圈 */
  function petSvg(model) {
    var m = model || {};
    var species = m.species || 'cat';
    var coat = m.coat || '#C9A87C';
    var pattern = m.pattern || 'solid';
    var collar = m.collar || 'none';
    var mat = MATERIALS[m.material] || MATERIALS.color;
    var base = mat.tint || coat;
    var dark = shade(base, -0.18);
    var light = shade(base, 0.22);
    var ink = mat.ink || shade(base, -0.55);
    var uid = 'p' + Math.random().toString(36).slice(2, 7);

    /* 每种动物的小差异：耳、尾、比例 */
    var ear, tail, headR = 30, bodyRx = 52, bodyRy = 30, legH = 26;
    if (species === 'dog') {
      ear = '<path d="M-14,-18 C-24,-6 -22,14 -10,16 C-4,16 -2,6 -4,-6 Z" fill="' + dark + '"/>';
      tail = '<path d="M46,-6 C64,-14 70,-30 62,-38" stroke="' + dark + '" stroke-width="9" fill="none" stroke-linecap="round"/>';
      bodyRx = 56; bodyRy = 32;
    } else if (species === 'rabbit') {
      ear = '<ellipse cx="-10" cy="-32" rx="8" ry="24" fill="' + dark + '"/>';
      tail = '<circle cx="52" cy="-8" r="10" fill="' + light + '"/>';
      headR = 26; bodyRx = 44; bodyRy = 34; legH = 20;
    } else {
      ear = '<path d="M-16,-20 L-6,-38 L2,-20 Z" fill="' + dark + '"/>';
      tail = '<path d="M48,-10 C66,-18 66,-40 52,-44" stroke="' + dark + '" stroke-width="8" fill="none" stroke-linecap="round"/>';
    }

    /* 花纹：在身体和头上叠一层 */
    var marks = '';
    if (pattern === 'patch') {
      marks = '<ellipse cx="8" cy="-6" rx="22" ry="16" fill="' + shade(base, -0.35) + '" opacity=".75"/>' +
        '<circle cx="-24" cy="-4" r="11" fill="' + shade(base, -0.35) + '" opacity=".7"/>' +
        '<circle cx="16" cy="-22" r="9" fill="' + shade(base, -0.35) + '" opacity=".65"/>';
    } else if (pattern === 'tabby') {
      var stripes = '';
      for (var i = 0; i < 5; i++) {
        stripes += '<path d="M' + (-30 + i * 16) + ',-26 q6,14 0,28" stroke="' + shade(base, -0.4) +
          '" stroke-width="5" fill="none" opacity=".55"/>';
      }
      marks = stripes;
    } else if (pattern === 'socks') {
      marks = '<rect x="-34" y="4" width="10" height="' + legH + '" rx="4" fill="' + light + '"/>' +
        '<rect x="-12" y="4" width="10" height="' + legH + '" rx="4" fill="' + light + '"/>' +
        '<rect x="10" y="4" width="10" height="' + legH + '" rx="4" fill="' + light + '"/>' +
        '<rect x="30" y="4" width="10" height="' + legH + '" rx="4" fill="' + light + '"/>' +
        '<ellipse cx="-2" cy="8" rx="18" ry="12" fill="' + light + '" opacity=".9"/>';
    }

    var collarSvg = '';
    if (collar !== 'none') {
      collarSvg = '<rect x="-34" y="-6" width="18" height="9" rx="4" fill="' + (m.collarColor || '#C69B97') + '"/>';
      if (collar === 'bell') collarSvg += '<circle cx="-25" cy="4" r="4" fill="#AE8752"/>';
      if (collar === 'tag') collarSvg += '<rect x="-28" y="3" width="9" height="7" rx="2" fill="#AE8752"/>';
      if (collar === 'ribbon') collarSvg += '<path d="M-25,3 l-7,-6 l0,12 z" fill="#C69B97"/>';
    }

    return '' +
      '<svg viewBox="0 0 260 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="宠物形象">' +
      '<defs><clipPath id="' + uid + 'b"><ellipse cx="24" cy="-6" rx="' + bodyRx + '" ry="' + bodyRy + '"/></clipPath></defs>' +
      /* 内容是以原点为中心画的，整体挪到画布中间 */
      '<g transform="translate(126,116)">' +
      /* 影子 */
      '<ellipse cx="12" cy="' + (legH + 16) + '" rx="' + Math.round(bodyRx * 0.72) + '" ry="9" fill="#3C4658" opacity=".10"/>' +
      /* 腿 */
      '<g fill="' + dark + '">' +
      '<rect x="-34" y="4" width="11" height="' + legH + '" rx="5"/>' +
      '<rect x="-14" y="6" width="11" height="' + (legH - 2) + '" rx="5"/>' +
      '<rect x="12" y="4" width="11" height="' + legH + '" rx="5"/>' +
      '<rect x="32" y="6" width="11" height="' + (legH - 2) + '" rx="5"/>' +
      '</g>' +
      /* 尾巴 */
      tail +
      /* 身体 */
      '<ellipse cx="24" cy="-6" rx="' + bodyRx + '" ry="' + bodyRy + '" fill="' + base + '"/>' +
      '<g clip-path="url(#' + uid + 'b)">' + marks + '</g>' +
      collarSvg +
      /* 头 */
      '<g transform="translate(-44,-34)">' +
      ear +
      '<circle r="' + headR + '" fill="' + base + '"/>' +
      '<circle cx="0" cy="0" r="' + headR + '" fill="url(#none)" opacity="0"/>' +
      /* 口鼻 */
      '<ellipse cx="' + (headR - 8) + '" cy="6" rx="15" ry="11" fill="' + light + '"/>' +
      '<ellipse cx="' + (headR + 2) + '" cy="3" rx="5" ry="4" fill="' + ink + '"/>' +
      /* 眼 */
      '<circle cx="' + (headR - 14) + '" cy="-6" r="4.6" fill="' + ink + '"/>' +
      '<circle cx="' + (headR - 14) + '" cy="-6" r="1.6" fill="#fff" opacity=".85"/>' +
      (species === 'rabbit' ? '<ellipse cx="' + (headR - 8) + '" cy="7" rx="4" ry="3" fill="' + ink + '" opacity=".5"/>' : '') +
      '</g>' +
      '</g>' +
      '</svg>';
  }

  /* ---------- 与 pet3d 同名的接口 ---------- */
  function create(container, opts) {
    opts = opts || {};
    var host = container;
    if (host && host.tagName === 'CANVAS') {
      var parent = host.parentNode;
      /* 覆盖层要跟着 canvas 的框走，父元素必须是定位上下文 */
      if (parent && window.getComputedStyle(parent).position === 'static') {
        parent.style.position = 'relative';
      }
      var div = document.createElement('div');
      div.className = 'pet2d-host';
      div.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:10px;overflow:hidden';
      parent.insertBefore(div, host);
      /* 保留 canvas 占位（它撑着高度），只是看不见 */
      host.style.visibility = 'hidden';
      host = div;
    }
    var cur = null;
    var ASPECT = 260 / 220;

    /* 按容器实际尺寸算出 SVG 的像素大小（等比，留 16px 边距） */
    function sizeSvg() {
      var svg = host && host.querySelector('svg');
      if (!svg || !host) return;
      var r = host.getBoundingClientRect();
      var maxW = Math.max(40, (r.width - 16) * 0.82);
      var maxH = Math.max(40, (r.height - 16) * 0.82);
      var w = maxW, h = w / ASPECT;
      if (h > maxH) { h = maxH; w = h * ASPECT; }
      svg.setAttribute('width', Math.round(w));
      svg.setAttribute('height', Math.round(h));
      svg.style.width = Math.round(w) + 'px';
      svg.style.height = Math.round(h) + 'px';
      svg.style.display = 'block';
    }

    function paint() {
      if (!host) return;
      host.innerHTML = petSvg(cur);
      var svg = host.querySelector('svg');
      if (svg) {
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        svg.style.flex = '0 0 auto';
      }
      sizeSvg();
    }

    window.addEventListener('resize', sizeSvg);

    return {
      setModel: function (m) { cur = m; paint(); },
      setMaterial: function (mat) { cur = Object.assign({}, cur, { material: mat }); paint(); },
      setAutoRotate: function () { /* 平面没有自转：留空以兼容旧接口 */ },
      resetView: function () { paint(); },
      resize: function () {},
      destroy: function () { if (host) host.innerHTML = ''; }
    };
  }

  window.Pet3D = {
    supported: function () { return true; },
    create: create,
    petSvg: petSvg,
    DEFAULT_MODEL: { species: 'cat', body: 'medium', coat: '#C9A87C', pattern: 'solid', collar: 'none', material: 'color' }
  };
})();
