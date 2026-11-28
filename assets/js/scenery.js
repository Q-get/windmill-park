/* =========================================================
   scenery.js — 程序化插画（全站不使用外链图片）
   window.Scenery
   ========================================================= */
(function () {
  'use strict';

  var uidN = 0;
  function uid(p) { uidN += 1; return (p || 'g') + uidN; }

  /* ---------- 颜色工具 ---------- */
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function hexToRgb(hex) {
    var h = String(hex).replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return { r: 200, g: 180, b: 150 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    function f(x) { return clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'); }
    return '#' + f(r) + f(g) + f(b);
  }
  function shade(hex, amt) {
    var c = hexToRgb(hex);
    if (amt >= 0) return rgbToHex(c.r + (255 - c.r) * amt, c.g + (255 - c.g) * amt, c.b + (255 - c.b) * amt);
    return rgbToHex(c.r * (1 + amt), c.g * (1 + amt), c.b * (1 + amt));
  }
  function mix(a, b, t) {
    var A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A.r + (B.r - A.r) * t, A.g + (B.g - A.g) * t, A.b + (B.b - A.b) * t);
  }
  function lum(hex) { var c = hexToRgb(hex); return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255; }
  function onColor(hex) { return lum(hex) > 0.62 ? '#2A4034' : '#F7F3EA'; }

  /* ---------- 简易可复现随机 ---------- */
  function rnd(seed) {
    var s = seed || 1;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  /* =========================================================
     1. 首页 hero —— 有风的草地
     ========================================================= */
  function parkScene() {
    var R = rnd(20260101);
    var idSky = uid('sk'), idSun = uid('su'), idSoft = uid('sf'), idWat = uid('wa');

    function rd(v) { return Math.round(v); }

    function cloud(x, y, s, o) {
      return '<g class="cloud" opacity="' + o + '" style="animation-duration:' + rd(70 + R() * 50) + 's;animation-delay:-' + rd(R() * 50) + 's">' +
        '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rd(76 * s) + '" ry="' + rd(24 * s) + '" fill="#fff"/>' +
        '<ellipse cx="' + rd(x - 44 * s) + '" cy="' + rd(y + 7 * s) + '" rx="' + rd(42 * s) + '" ry="' + rd(17 * s) + '" fill="#fff"/>' +
        '<ellipse cx="' + rd(x + 48 * s) + '" cy="' + rd(y + 8 * s) + '" rx="' + rd(46 * s) + '" ry="' + rd(18 * s) + '" fill="#fff"/>' +
        '<ellipse cx="' + rd(x + 8 * s) + '" cy="' + rd(y - 15 * s) + '" rx="' + rd(40 * s) + '" ry="' + rd(22 * s) + '" fill="#fff"/></g>';
    }

    function tree(x, base, r, col) {
      return '<g><rect x="' + (x - 3) + '" y="' + (base - r * 1.5) + '" width="6" height="' + rd(r * 1.5) + '" fill="#B2A183"/>' +
        '<circle cx="' + x + '" cy="' + (base - r * 1.6) + '" r="' + r + '" fill="' + col + '"/>' +
        '<circle cx="' + (x - r * 0.55) + '" cy="' + (base - r * 1.25) + '" r="' + rd(r * 0.66) + '" fill="' + col + '"/>' +
        '<circle cx="' + (x + r * 0.58) + '" cy="' + (base - r * 1.3) + '" r="' + rd(r * 0.62) + '" fill="' + col + '"/></g>';
    }

    function cyp(x, base, h, w, col) {
      return '<path d="M' + x + ' ' + (base - h) + ' C ' + (x - w) + ' ' + (base - h * 0.6) + ' ' + (x - w) + ' ' + (base - h * 0.15) + ' ' + x + ' ' + base +
        ' C ' + (x + w) + ' ' + (base - h * 0.15) + ' ' + (x + w) + ' ' + (base - h * 0.6) + ' ' + x + ' ' + (base - h) + ' Z" fill="' + col + '"/>';
    }

    function mill(x, base, h, w) {
      var hubY = base - h * 0.88;
      var len = h * 0.5;
      var arm = 'M -6 -8 L 9 -8 L 20 -' + rd(len) + ' L -9 -' + rd(len * 0.9) + ' Z';
      var blades = '';
      for (var i = 0; i < 4; i++) {
        blades += '<g transform="rotate(' + (i * 90) + ')"><path d="' + arm + '" fill="#FBF7EA" stroke="#CFC3A6" stroke-width="1.2"/>' +
          '<path d="M 0 -22 L 4 -' + rd(len * 0.84) + '" stroke="#E6DCC0" stroke-width="1.6"/></g>';
      }
      return '<g>' +
        '<path d="M' + (x - w / 2) + ' ' + base + ' L' + (x - w * 0.3) + ' ' + (base - h) + ' L' + (x + w * 0.3) + ' ' + (base - h) + ' L' + (x + w / 2) + ' ' + base + ' Z" fill="#F5EFDD" stroke="#DACFB4" stroke-width="1.4"/>' +
        '<path d="M' + (x - w * 0.36) + ' ' + (base - h) + ' L' + x + ' ' + (base - h - 26) + ' L' + (x + w * 0.36) + ' ' + (base - h) + ' Z" fill="#C98B6B"/>' +
        '<rect x="' + (x - 7) + '" y="' + (base - 26) + '" width="14" height="26" rx="7" fill="#D9C9A6"/>' +
        '<circle cx="' + x + '" cy="' + (base - h * 0.52) + '" r="6" fill="#DCD2B6"/>' +
        '<g class="mill-blades" transform="translate(' + x + ',' + hubY + ')">' + blades + '<circle r="7" fill="#C09A6E"/></g>' +
        '</g>';
    }

    function house(x, base, w, h, roof, wall) {
      return '<g>' +
        '<ellipse cx="' + x + '" cy="' + base + '" rx="' + rd(w * 0.62) + '" ry="6" fill="#6E9660" opacity=".28"/>' +
        '<path d="M' + (x - w / 2) + ' ' + (base - h * 0.42) + ' L' + x + ' ' + (base - h) + ' L' + (x + w / 2) + ' ' + (base - h * 0.42) + ' Z" fill="' + roof + '"/>' +
        '<rect x="' + (x - w * 0.36) + '" y="' + (base - h * 0.44) + '" width="' + rd(w * 0.72) + '" height="' + rd(h * 0.44) + '" rx="2" fill="' + wall + '" stroke="#DED3BA" stroke-width="1"/>' +
        '<rect x="' + (x - 6) + '" y="' + (base - h * 0.26) + '" width="12" height="' + rd(h * 0.26) + '" rx="6" fill="' + shade(roof, -0.18) + '"/>' +
        '<rect x="' + (x - w * 0.24) + '" y="' + (base - h * 0.34) + '" width="9" height="9" rx="1" fill="#DCEAE3" stroke="#CFC3A6" stroke-width=".8"/>' +
        '<rect x="' + (x + w * 0.12) + '" y="' + (base - h * 0.34) + '" width="9" height="9" rx="1" fill="#DCEAE3" stroke="#CFC3A6" stroke-width=".8"/>' +
        '</g>';
    }

    function dogSil(x, y, s, col) {
      return '<g transform="translate(' + x + ',' + y + ') scale(' + s + ')" fill="' + col + '">' +
        '<ellipse cx="-6" cy="-22" rx="30" ry="13"/><ellipse cx="2" cy="-16" rx="24" ry="10"/>' +
        '<circle cx="24" cy="-36" r="11"/>' +
        '<path d="M17 -44 l-3 -11 l11 4 z"/>' +
        '<path d="M34 -38 q13 -1 15 5 q-10 5 -15 1 z"/>' +
        '<path d="M-32 -25 q-15 -7 -17 -19 q10 2 15 10" fill="none" stroke="' + col + '" stroke-width="6.5" stroke-linecap="round"/>' +
        '<rect x="-26" y="-13" width="7" height="19" rx="3.5"/><rect x="-14" y="-13" width="7" height="16" rx="3.5"/>' +
        '<rect x="6" y="-13" width="7" height="19" rx="3.5"/><rect x="17" y="-13" width="7" height="16" rx="3.5"/>' +
        '</g>';
    }

    function catSil(x, y, s, col) {
      return '<g transform="translate(' + x + ',' + y + ') scale(' + s + ')" fill="' + col + '">' +
        '<ellipse cx="0" cy="-12" rx="17" ry="20"/>' +
        '<circle cx="1" cy="-40" r="12"/>' +
        '<path d="M-11 -47 l-3 -13 l11 7 z"/><path d="M13 -47 l3 -13 l-11 7 z"/>' +
        '<path d="M15 -12 q24 -10 19 -38" fill="none" stroke="' + col + '" stroke-width="5" stroke-linecap="round"/>' +
        '</g>';
    }

    function flower(x, y, r, col) {
      return '<g><circle cx="' + rd(x) + '" cy="' + rd(y) + '" r="' + r + '" fill="' + col + '"/>' +
        '<circle cx="' + rd(x + r * 0.9) + '" cy="' + rd(y - r * 0.8) + '" r="' + rd(r * 0.8) + '" fill="' + col + '" opacity=".85"/></g>';
    }

    var blades = '';
    for (var i = 0; i < 80; i++) {
      var bx = R() * 1600, bh = 16 + R() * 36, lean = (R() - 0.5) * 18;
      var by = 800 + R() * 100;
      blades += '<path d="M' + rd(bx) + ' ' + rd(by) + ' q ' + rd(lean * 0.4) + ' ' + rd(-bh * 0.55) + ' ' + rd(lean) + ' ' + rd(-bh) +
        '" stroke="' + (i % 4 === 0 ? '#6E9C5C' : '#7CA969') + '" stroke-width="' + (1 + R() * 0.7).toFixed(1) +
        '" fill="none" opacity="' + (0.3 + R() * 0.4).toFixed(2) + '"/>';
    }
    var flowers = '';
    for (var f = 0; f < 34; f++) {
      flowers += flower(80 + R() * 1480, 790 + R() * 95, 1.6 + R() * 2.2, R() > 0.55 ? '#FBF6E4' : R() > 0.5 ? '#F2D98C' : '#E9C7C2');
    }
    var flies = '';
    for (var b = 0; b < 5; b++) {
      var fx = 760 + R() * 700, fy = 560 + R() * 180;
      flies += '<g class="fly" style="animation-duration:' + (6 + R() * 4).toFixed(1) + 's;animation-delay:-' + (R() * 5).toFixed(1) + 's">' +
        '<path d="M' + rd(fx) + ' ' + rd(fy) + ' q -6 -7 -11 -2 q 6 6 11 2" fill="#F5E2B0" opacity=".9"/>' +
        '<path d="M' + rd(fx) + ' ' + rd(fy) + ' q 6 -7 11 -2 q -6 6 -11 2" fill="#F5E2B0" opacity=".9"/></g>';
    }

    return '' +
      '<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="' + idSky + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#E7F1ED"/><stop offset=".52" stop-color="#F2F2E2"/><stop offset="1" stop-color="#F7F4E4"/></linearGradient>' +
      '<radialGradient id="' + idSun + '" cx=".5" cy=".5" r=".5">' +
      '<stop offset="0" stop-color="#FFF8DC" stop-opacity="1"/><stop offset=".42" stop-color="#FDF3CE" stop-opacity=".5"/><stop offset="1" stop-color="#FDF3CE" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + idWat + '" x1="0" y1="0" x2=".5" y2="1">' +
      '<stop offset="0" stop-color="#CFE6E2"/><stop offset="1" stop-color="#AFD3D2"/></linearGradient>' +
      '<filter id="' + idSoft + '" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="12"/></filter>' +
      '</defs>' +
      '<rect width="1600" height="900" fill="url(#' + idSky + ')"/>' +
      '<circle cx="1250" cy="188" r="300" fill="url(#' + idSun + ')"/>' +
      '<circle cx="1250" cy="188" r="54" fill="#FFF6D4"/>' +
      cloud(300, 168, 1.15, '.85') + cloud(790, 108, .8, '.7') + cloud(1180, 250, .95, '.6') + cloud(560, 268, .7, '.5') +
      // 远山
      '<path d="M0 430 C 236 372 404 408 620 428 C 856 450 1010 372 1244 392 C 1400 406 1512 392 1600 400 L1600 900 L0 900 Z" fill="#D4E4C9"/>' +
      '<path d="M0 452 C 250 400 430 436 660 456 C 880 476 1040 406 1268 424 C 1420 436 1530 426 1600 432 L1600 900 L0 900 Z" fill="#C7DBBA"/>' +
      // 中景草地
      '<path d="M0 512 C 300 470 520 506 760 524 C 1000 542 1180 486 1380 500 C 1490 508 1560 502 1600 506 L1600 900 L0 900 Z" fill="#B9D5A4"/>' +
      // 树与风车
      tree(742, 520, 34, '#A8C792') + tree(930, 512, 26, '#B2CD9C') + cyp(872, 516, 74, 15, '#9BBE8E') +
      mill(1268, 596, 214, 62) +
      tree(1490, 610, 46, '#9DC189') + tree(1394, 588, 30, '#A8C792') +
      // 近景草地
      '<path d="M0 596 C 320 552 560 596 812 616 C 1064 636 1260 578 1440 592 C 1520 598 1570 596 1600 598 L1600 900 L0 900 Z" fill="#A5CB90"/>' +
      // 小径
      '<path d="M560 900 C 700 800 860 750 1010 712 C 1150 676 1220 650 1300 640" stroke="#F2EAD2" stroke-width="58" fill="none" stroke-linecap="round" opacity=".95"/>' +
      '<path d="M560 900 C 700 800 860 750 1010 712 C 1150 676 1220 650 1300 640" stroke="#E4D8B8" stroke-width="58" fill="none" stroke-linecap="round" stroke-dasharray="2 26" opacity=".6"/>' +
      // 水池
      '<g><ellipse cx="286" cy="706" rx="188" ry="64" fill="url(#' + idWat + ')"/>' +
      '<ellipse cx="286" cy="706" rx="188" ry="64" fill="none" stroke="#9CC3C2" stroke-width="1.4"/>' +
      '<ellipse cx="250" cy="692" rx="96" ry="26" fill="none" stroke="#fff" stroke-width="1.4" opacity=".55"/>' +
      '<ellipse cx="330" cy="722" rx="58" ry="14" fill="none" stroke="#fff" stroke-width="1.2" opacity=".4"/></g>' +
      // 小屋
      house(1146, 690, 92, 58, '#D08A6E', '#FBF6E9') +
      house(1352, 716, 78, 48, '#8FA9C4', '#FBF6E9') +
      house(1042, 664, 68, 42, '#D8B36C', '#FBF6E9') +
      // 玩耍的小家伙
      dogSil(962, 726, 0.62, '#C0AA8F') +
      catSil(432, 704, 0.5, '#B7A79A') +
      // 玩具
      '<circle cx="880" cy="742" r="15" fill="#D98C74" stroke="#C4795F" stroke-width="1.4"/>' +
      '<path d="M868 734 q12 8 24 2" stroke="#F0C0AE" stroke-width="2.4" fill="none" opacity=".7"/>' +
      '<ellipse cx="1206" cy="756" rx="24" ry="8" fill="none" stroke="#E4B369" stroke-width="4" opacity=".85"/>' +
      // 前景
      '<path d="M0 742 C 340 700 600 744 880 764 C 1160 784 1400 724 1600 744 L1600 900 L0 900 Z" fill="#93BE7C"/>' +
      '<path d="M0 822 C 360 786 620 826 900 836 C 1180 846 1400 800 1600 818 L1600 900 L0 900 Z" fill="#84B26C"/>' +
      '<g>' + blades + '</g>' +
      '<g>' + flowers + '</g>' +
      '<g>' + flies + '</g>' +
      '</svg>';
  }
  /* =========================================================
     2. 宠物胸像（卡片 / 头像）
     ========================================================= */
  var SPECIES_LABEL = { cat: '猫', dog: '犬', rabbit: '兔' };

  function earsMarkup(sp, c, dark) {
    if (sp === 'rabbit') {
      return '<g>' +
        '<ellipse cx="72" cy="46" rx="15" ry="46" fill="' + c + '" transform="rotate(-9 72 46)"/>' +
        '<ellipse cx="128" cy="46" rx="15" ry="46" fill="' + c + '" transform="rotate(9 128 46)"/>' +
        '<ellipse cx="72" cy="50" rx="7.5" ry="32" fill="' + dark + '" opacity=".55" transform="rotate(-9 72 50)"/>' +
        '<ellipse cx="128" cy="50" rx="7.5" ry="32" fill="' + dark + '" opacity=".55" transform="rotate(9 128 50)"/>' +
        '</g>';
    }
    if (sp === 'dog') {
      return '<g>' +
        '<path d="M56 78 C 34 92 30 132 44 152 C 56 168 74 166 78 148 L 82 96 Z" fill="' + c + '"/>' +
        '<path d="M144 78 C 166 92 170 132 156 152 C 144 168 126 166 122 148 L 118 96 Z" fill="' + c + '"/>' +
        '<path d="M60 92 C 46 104 44 132 54 146" stroke="' + dark + '" stroke-width="3" fill="none" opacity=".4" stroke-linecap="round"/>' +
        '<path d="M140 92 C 154 104 156 132 146 146" stroke="' + dark + '" stroke-width="3" fill="none" opacity=".4" stroke-linecap="round"/>' +
        '</g>';
    }
    return '<g>' +
      '<path d="M64 82 L 58 30 L 104 66 Z" fill="' + c + '"/>' +
      '<path d="M136 82 L 142 30 L 96 66 Z" fill="' + c + '"/>' +
      '<path d="M71 76 L 68 44 L 96 66 Z" fill="' + dark + '" opacity=".5"/>' +
      '<path d="M129 76 L 132 44 L 104 66 Z" fill="' + dark + '" opacity=".5"/>' +
      '</g>';
  }

  function faceMarkup(sp, c, dark) {
    var eyeY = sp === 'rabbit' ? 108 : 112;
    var eyes = '<path d="M76 ' + eyeY + ' q 10 8 20 0" stroke="#2C3A31" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M104 ' + eyeY + ' q 10 8 20 0" stroke="#2C3A31" stroke-width="3" fill="none" stroke-linecap="round"/>';
    var nose = sp === 'dog'
      ? '<ellipse cx="100" cy="132" rx="10" ry="8" fill="#334036"/>'
      : sp === 'rabbit'
        ? '<path d="M94 128 L106 128 L100 136 Z" fill="#C0837E"/>'
        : '<path d="M94 126 L106 126 L100 134 Z" fill="#C0837E"/>';
    var mouth = sp === 'dog'
      ? '<path d="M100 140 v6 M100 146 q -7 6 -13 0 M100 146 q 7 6 13 0" stroke="#3A473D" stroke-width="2.4" fill="none" opacity=".7" stroke-linecap="round"/>'
      : '<path d="M100 134 q -6 7 -12 3 M100 134 q 6 7 12 3" stroke="#3A473D" stroke-width="2.2" fill="none" opacity=".65" stroke-linecap="round"/>';
    var whisk = sp === 'rabbit' ? '' :
      '<g stroke="' + dark + '" stroke-width="1.4" opacity=".45" stroke-linecap="round">' +
      '<path d="M74 134 L 40 128"/><path d="M74 140 L 42 142"/>' +
      '<path d="M126 134 L 160 128"/><path d="M126 140 L 158 142"/></g>';
    var muzzle = sp === 'dog'
      ? '<ellipse cx="100" cy="136" rx="27" ry="21" fill="' + shade(c, 0.28) + '" opacity=".92"/>'
      : sp === 'cat'
        ? '<ellipse cx="100" cy="132" rx="18" ry="13" fill="' + shade(c, 0.3) + '" opacity=".8"/>'
        : '';
    return muzzle + eyes + nose + mouth + whisk;
  }

  function bust(sp, coat, opts) {
    opts = opts || {};
    var c = coat || '#C9A87C';
    var dark = shade(c, -0.22);
    var line = shade(c, -0.38);
    var s = opts.scale || 1;
    return '<g transform="translate(' + (opts.x || 0) + ',' + (opts.y || 0) + ') scale(' + s + ')">' +
      // 肩胸
      '<path d="M40 200 C 46 168 70 156 100 156 C 130 156 154 168 160 200 Z" fill="' + c + '"/>' +
      '<path d="M40 200 C 46 168 70 156 100 156 C 130 156 154 168 160 200 Z" fill="url(#shadeBust)" opacity=".25"/>' +
      earsMarkup(sp, c, dark) +
      '<ellipse cx="100" cy="112" rx="58" ry="52" fill="' + c + '"/>' +
      '<ellipse cx="100" cy="104" rx="52" ry="44" fill="' + shade(c, 0.08) + '" opacity=".55"/>' +
      faceMarkup(sp, c, dark) +
      '<ellipse cx="100" cy="86" rx="30" ry="16" fill="#fff" opacity=".13"/>' +
      '</g>';
  }

  /** 头像：给定物种与毛色，返回一个 200×200 的 SVG 字符串 */
  function petBust(sp, coat, opts) {
    opts = opts || {};
    var id = uid('bs');
    return '<svg viewBox="0 0 200 200" width="' + (opts.w || 200) + '" height="' + (opts.h || 200) + '" aria-hidden="true">' +
      '<defs><linearGradient id="shadeBust" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>' +
      '<g id="' + id + '">' + bust(sp, coat, { x: 0, y: 0, scale: 1 }) + '</g></svg>';
  }

  /** 卡片肖像：带渐变底、光晕、胸像 */
  function portrait(sp, coat, seed) {
    var R = rnd(seed || 7);
    var id = uid('pt');
    var c = coat || '#C9A87C';
    var bgA = mix(c, '#FBF7EC', 0.82);
    var bgB = mix(c, '#EDE4D0', 0.55);
    var halo = mix(c, '#FFFDF7', 0.72);
    var rot = (-6 + R() * 12).toFixed(1);
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="' + id + 'a" x1="0" y1="0" x2=".6" y2="1">' +
      '<stop offset="0" stop-color="' + bgA + '"/><stop offset="1" stop-color="' + bgB + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'b" cx=".5" cy=".42" r=".5">' +
      '<stop offset="0" stop-color="' + halo + '" stop-opacity=".95"/><stop offset="1" stop-color="' + halo + '" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="shadeBust" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>' +
      '</defs>' +
      '<rect width="400" height="300" fill="url(#' + id + 'a)"/>' +
      '<circle cx="200" cy="140" r="150" fill="url(#' + id + 'b)"/>' +
      '<circle cx="200" cy="150" r="96" fill="none" stroke="' + halo + '" stroke-width="1" opacity=".55"/>' +
      '<g opacity=".5"><path d="M0 236 C 90 214 150 244 230 240 C 300 236 350 250 400 238 L400 300 L0 300 Z" fill="' + mix(c, '#F7F3EA', 0.55) + '"/></g>' +
      '<g transform="translate(58,16) scale(1.42)">' +
      bust(sp, c, { x: 0, y: 0, scale: 1 }) +
      '</g>' +
      '</svg>';
  }

  /* =========================================================
     3. 记忆卡（示例纪念馆的插画影像）
     ========================================================= */
  var MOTIFS = {
    sea: function (ink) {
      return '<circle cx="300" cy="90" r="34" fill="' + ink + '" opacity=".28"/>' +
        '<path d="M180 168 q 22 -14 44 0 t 44 0 t 44 0" stroke="' + ink + '" stroke-width="2.4" fill="none" opacity=".7"/>' +
        '<path d="M168 196 q 26 -16 52 0 t 52 0 t 52 0" stroke="' + ink + '" stroke-width="2.2" fill="none" opacity=".52"/>' +
        '<path d="M156 224 q 30 -18 60 0 t 60 0 t 60 0" stroke="' + ink + '" stroke-width="2" fill="none" opacity=".36"/>';
    },
    window: function (ink) {
      return '<rect x="186" y="44" width="200" height="214" fill="none" stroke="' + ink + '" stroke-width="2.2" opacity=".6"/>' +
        '<path d="M286 54 V254 M196 154 H376" stroke="' + ink + '" stroke-width="1.4" opacity=".3"/>' +
        '<g stroke="' + ink + '" stroke-width="1.6" opacity=".4">' +
        '<path d="M216 72 l -10 26"/><path d="M244 66 l -12 30"/><path d="M320 74 l -9 24"/><path d="M348 84 l -11 28"/></g>';
    },
    meadow: function (ink) {
      return '<g stroke="' + ink + '" fill="none" stroke-linecap="round" opacity=".5">' +
        '<path d="M210 250 q -6 -60 6 -96" stroke-width="2"/>' +
        '<path d="M216 154 q -22 -8 -30 -26 M216 154 q 18 -10 26 -30 M216 158 q -4 -20 6 -34" stroke-width="1.6"/>' +
        '<path d="M290 250 q -8 -46 4 -78" stroke-width="2"/>' +
        '<path d="M294 172 q -18 -6 -24 -22 M294 172 q 14 -8 20 -26" stroke-width="1.6"/></g>' +
        '<circle cx="216" cy="122" r="5" fill="' + ink + '" opacity=".3"/>';
    },
    path: function (ink) {
      return '<path d="M188 268 C 236 216 216 178 262 150 C 300 126 320 100 328 62" stroke="' + ink + '" stroke-width="10" fill="none" opacity=".18" stroke-linecap="round"/>' +
        '<path d="M188 268 C 236 216 216 178 262 150 C 300 126 320 100 328 62" stroke="' + ink + '" stroke-width="1.6" fill="none" opacity=".4" stroke-dasharray="4 7"/>' +
        '<g opacity=".34" fill="' + ink + '"><ellipse cx="176" cy="120" rx="16" ry="34"/><ellipse cx="360" cy="188" rx="14" ry="28"/></g>';
    }
  };

  function memoryTile(motif, coat, seed, label, species) {
    var id = uid('mt');
    var c = coat || '#C9A87C';
    var bgA = mix(c, '#FBF7EC', 0.86);
    var bgB = mix(c, '#E9DFC8', 0.6);
    var ink = mix(c, '#3C4A3E', 0.78);
    var R = rnd(seed || 3);
    var h = 240 + Math.floor(R() * 120);
    var m = (MOTIFS[motif] || MOTIFS.meadow)(ink, c);
    return '<svg viewBox="0 0 400 ' + h + '" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + (label || '记忆卡') + '">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2=".7" y2="1">' +
      '<stop offset="0" stop-color="' + bgA + '"/><stop offset="1" stop-color="' + bgB + '"/></linearGradient></defs>' +
      '<rect width="400" height="' + h + '" fill="url(#' + id + ')"/>' +
      '<g opacity=".18"><circle cx="' + (60 + R() * 300).toFixed(0) + '" cy="' + (30 + R() * 60).toFixed(0) + '" r="70" fill="#fff"/></g>' +
      (species ? '<g opacity=".13" transform="translate(200 ' + Math.round(h * 0.94) + ') scale(1.45) translate(-100 -200)">' + bust(species, c, { x: 0, y: 0, scale: 1 }) + '</g>' : '') +
      m +
      '<text x="24" y="' + (h - 20) + '" font-size="12" letter-spacing="2.4" fill="' + ink + '" opacity=".78" font-family="Noto Sans SC,sans-serif">' + (label || '') + '</text>' +
      '</svg>';
  }

  /* =========================================================
     4. 乐园地图
     ========================================================= */
  var SECTIONS = [
    { key: 'A', name: '南坡草地', note: '坡缓，晒得到整个下午的太阳' },
    { key: 'B', name: '风车草坡', note: '风车转起来时，草一起倒向一边' },
    { key: 'C', name: '小溪草地', note: '有水，有石头，夏天最凉快' }
  ];

  var MAP = {
    A: { x: 44, y: 66, cols: 6, rows: 2, dx: 71, dy: 80, w: 50, h: 58 },
    B: { x: 548, y: 66, cols: 6, rows: 2, dx: 70, dy: 80, w: 50, h: 58 },
    C: { x: 44, y: 322, cols: 6, rows: 2, dx: 71, dy: 80, w: 50, h: 58 }
  };

  function plotPos(sec, n) {
    var m = MAP[sec];
    var i = (n - 1) % m.cols, j = Math.floor((n - 1) / m.cols);
    return { x: m.x + i * m.dx, y: m.y + j * m.dy, w: m.w, h: m.h };
  }

  function gardenMap(state, opts) {
    opts = opts || {};
    var R = rnd(4242);
    var idW = uid('wt'), idBg = uid('bgm');
    var out = '';
    var small = !!opts.small;

    out += '<defs>' +
      '<linearGradient id="' + idBg + '" x1="0" y1="0" x2=".4" y2="1">' +
      '<stop offset="0" stop-color="#F8FAEE"/><stop offset=".55" stop-color="#F2F6E6"/><stop offset="1" stop-color="#EAF1DA"/></linearGradient>' +
      '<linearGradient id="' + idW + '" x1="0" y1="0" x2=".6" y2="1">' +
      '<stop offset="0" stop-color="#D8EAE3"/><stop offset="1" stop-color="#BBDAD4"/></linearGradient>' +
      '</defs>' +
      '<rect width="1000" height="620" fill="url(#' + idBg + ')"/>';

    /* 草地 */
    out += '<g opacity=".7">' +
      '<ellipse cx="250" cy="140" rx="300" ry="122" fill="#E3EEDA"/>' +
      '<ellipse cx="760" cy="140" rx="300" ry="122" fill="#DFEBD5"/>' +
      '<ellipse cx="250" cy="398" rx="300" ry="122" fill="#E5EFD9"/>' +
      '<ellipse cx="750" cy="400" rx="240" ry="140" fill="#DDECDD"/>' +
      '</g>';

    /* 小溪与池塘 */
    out += '<g>' +
      '<ellipse cx="792" cy="432" rx="152" ry="80" fill="url(#' + idW + ')"/>' +
      '<ellipse cx="792" cy="432" rx="152" ry="80" fill="none" stroke="#A7C9C5" stroke-width="1"/>' +
      '<ellipse cx="754" cy="414" rx="80" ry="36" fill="none" stroke="#fff" stroke-width="1" opacity=".55"/>' +
      '<ellipse cx="828" cy="452" rx="50" ry="21" fill="none" stroke="#fff" stroke-width="1" opacity=".4"/>' +
      '<path d="M700 470 q 26 -8 52 0" stroke="#fff" stroke-width="1.2" fill="none" opacity=".35"/>' +
      /* 小鸭子 */
      '<g opacity=".9"><ellipse cx="742" cy="446" rx="9" ry="6" fill="#FCF8EC"/><circle cx="734" cy="439" r="4" fill="#FCF8EC"/><path d="M730 439 l-5 1 l5 2 z" fill="#E0A85F"/></g>' +
      '<g opacity=".75"><ellipse cx="772" cy="458" rx="6.5" ry="4.5" fill="#FCF8EC"/><circle cx="766" cy="453" r="3" fill="#FCF8EC"/><path d="M763 453 l-4 1 l4 1.4 z" fill="#E0A85F"/></g>' +
      '</g>';

    /* 小路 */
    out += '<g>' +
      '<path d="M0 246 C 180 240 300 252 470 248 L470 288 C 300 292 180 280 0 286 Z" fill="#F3EBD6"/>' +
      '<path d="M470 0 L512 0 L512 620 L470 620 Z" fill="#F3EBD6"/>' +
      '<path d="M512 306 C 588 316 646 338 686 362" stroke="#F3EBD6" stroke-width="32" fill="none" stroke-linecap="round"/>' +
      '<path d="M0 246 C 180 240 300 252 470 248" stroke="#E5DAC0" stroke-width="1" fill="none"/>' +
      '<path d="M0 286 C 180 280 300 292 470 288" stroke="#E5DAC0" stroke-width="1" fill="none"/>' +
      '<path d="M470 0 L470 620" stroke="#E5DAC0" stroke-width="1" fill="none"/>' +
      '<path d="M512 0 L512 620" stroke="#E5DAC0" stroke-width="1" fill="none"/>' +
      '</g>';

    /* 树、灌木、风车、长椅 */
    function cyp(x, base, h, w, col, op) {
      return '<path d="M' + x + ' ' + (base - h) + ' C ' + (x - w) + ' ' + (base - h * .62) + ' ' + (x - w) + ' ' + (base - h * .16) + ' ' + x + ' ' + base +
        ' C ' + (x + w) + ' ' + (base - h * .16) + ' ' + (x + w) + ' ' + (base - h * .62) + ' ' + x + ' ' + (base - h) + ' Z" fill="' + col + '" opacity="' + op + '"/>';
    }
    function roundTree(x, y, r, col) {
      return '<g opacity=".92"><rect x="' + (x - 2) + '" y="' + y + '" width="4" height="' + Math.round(r * 1.05) + '" fill="#B7A98C"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '"/>' +
        '<circle cx="' + (x - r * .55) + '" cy="' + (y + r * .28) + '" r="' + Math.round(r * .62) + '" fill="' + col + '"/>' +
        '<circle cx="' + (x + r * .55) + '" cy="' + (y + r * .24) + '" r="' + Math.round(r * .58) + '" fill="' + col + '"/></g>';
    }
    function bush(x, y, r, col) {
      return '<g opacity=".9"><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '"/>' +
        '<circle cx="' + (x + r * .8) + '" cy="' + (y + r * .25) + '" r="' + Math.round(r * .7) + '" fill="' + col + '"/>' +
        '<circle cx="' + (x - r * .75) + '" cy="' + (y + r * .2) + '" r="' + Math.round(r * .6) + '" fill="' + col + '"/></g>';
    }
    function mill(x, base, h, w) {
      var hubY = base - h * 0.86;
      var len = h * 0.5;
      var arm = 'M -3 -5 L 6 -5 L 12 -' + Math.round(len) + ' L -6 -' + Math.round(len * 0.9) + ' Z';
      var blades = '';
      for (var i = 0; i < 4; i++) blades += '<g transform="rotate(' + (i * 90) + ')"><path d="' + arm + '" fill="#FDFAF0" stroke="#BFB08C" stroke-width="1.1"/></g>';
      return '<g>' +
        '<path d="M' + (x - w / 2) + ' ' + base + ' L' + (x - w * .3) + ' ' + (base - h) + ' L' + (x + w * .3) + ' ' + (base - h) + ' L' + (x + w / 2) + ' ' + base +
        ' Z" fill="#FCF7E7" stroke="#C6B896" stroke-width="1.2"/>' +
        '<path d="M' + (x - w * .38) + ' ' + (base - h) + ' L' + x + ' ' + (base - h - 12) + ' L' + (x + w * .38) + ' ' + (base - h) + ' Z" fill="#D08A6E" stroke="#B9784F" stroke-width=".8"/>' +
        '<rect x="' + (x - 4) + '" y="' + (base - 12) + '" width="8" height="12" rx="4" fill="#D9C9A6"/>' +
        '<circle cx="' + x + '" cy="' + (hubY + 7) + '" r="2.4" fill="#DCD2B6"/>' +
        '<g class="mill-blades" transform="translate(' + x + ',' + hubY + ')">' + blades + '<circle r="3" fill="#B98D62"/></g>' +
        '</g>';
    }
    function bench(x, y) {
      return '<g opacity=".9"><rect x="' + (x - 20) + '" y="' + (y - 8) + '" width="40" height="4" rx="2" fill="#C9A47A"/>' +
        '<rect x="' + (x - 20) + '" y="' + (y - 1) + '" width="40" height="3.5" rx="1.7" fill="#C9A47A"/>' +
        '<rect x="' + (x - 15) + '" y="' + (y + 2) + '" width="3" height="9" fill="#B08D66"/>' +
        '<rect x="' + (x + 12) + '" y="' + (y + 2) + '" width="3" height="9" fill="#B08D66"/></g>';
    }

    out += '<g>' +
      cyp(932, 80, 70, 12, '#9DC28C', '.95') + cyp(966, 68, 48, 9, '#A9CB98', '.9') +
      roundTree(238, 214, 20, '#B5D0A2') + roundTree(408, 214, 16, '#BFD7AC') +
      roundTree(596, 214, 17, '#B5D0A2') + roundTree(918, 214, 19, '#B5D0A2') +
      roundTree(560, 268, 15, '#BBD4A8') + roundTree(470, 566, 22, '#B0CE9E') +
      roundTree(940, 540, 21, '#B0CE9E') + roundTree(626, 556, 17, '#BCD5A9') +
      bush(520, 322, 10, '#BCD6A8') + bush(880, 306, 9, '#C2DAB0') + bush(430, 490, 10, '#C2DAB0') +
      bush(120, 528, 12, '#C4DBAE') + bush(206, 556, 9, '#CBE0B6') + roundTree(300, 566, 18, '#B6D2A4') +
      bush(846, 578, 11, '#C4DBAE') +
      mill(708, 342, 82, 26) + bench(592, 486) +
      '</g>';

    /* 蜜蜂 / 蝴蝶点缀 */
    var flies = '';
    for (var b = 0; b < 4; b++) {
      var fx = 540 + R() * 400, fy = 300 + R() * 230;
      flies += '<g class="fly" style="animation-duration:' + (6 + R() * 4).toFixed(1) + 's;animation-delay:-' + (R() * 5).toFixed(1) + 's">' +
        '<path d="M' + fx + ' ' + fy + ' q -5 -6 -9 -1 q 5 5 9 1" fill="#EFD79A"/>' +
        '<path d="M' + fx + ' ' + fy + ' q 5 -6 9 -1 q -5 5 -9 1" fill="#EFD79A"/></g>';
    }
    out += '<g opacity=".85">' + flies + '</g>';

    /* 分区标签 */
    out += '<g class="map-label">' +
      '<text x="44" y="52">南坡草地 · A</text>' +
      '<text x="548" y="52">风车草坡 · B</text>' +
      '<text x="44" y="308">小溪草地 · C</text>' +
      '</g>';

    /* 小屋 */
    function houseMark(p, key, info) {
      var cx = p.x + p.w / 2, top = p.y;
      if (info) {
        var roof = mix(info.coat || '#C98B6B', '#B9784F', 0.42);
        var door = shade(roof, -0.22);
        return '<g class="plot plot--taken" data-plot="' + key + '" data-mid="' + (info.id || '') + '" tabindex="0" role="button" aria-label="' + key + ' ' + (info.name || '') + '，进入小屋">' +
          '<ellipse cx="' + cx + '" cy="' + (top + p.h - 2) + '" rx="' + Math.round(p.w * 0.42) + '" ry="4.5" fill="#6E9660" opacity=".26"/>' +
          '<path class="roof" d="M' + (p.x + 1) + ' ' + (top + 21) + ' L' + cx + ' ' + (top + 3) + ' L' + (p.x + p.w - 1) + ' ' + (top + 21) + ' Z" fill="' + roof + '"/>' +
          '<rect class="wall" x="' + (p.x + 5) + '" y="' + (top + 20) + '" width="' + (p.w - 10) + '" height="' + (p.h - 22) + '" rx="2" fill="#FBF6E9" stroke="#DCD2BC" stroke-width=".9"/>' +
          '<text class="pname" x="' + cx + '" y="' + (top + 41) + '">' + (info.name || '') + '</text>' +
          (info.mine ? '<g><path d="M' + (p.x + p.w - 9) + ' ' + (top + 17) + ' v-11" stroke="#8A6A38" stroke-width="1"/><path d="M' + (p.x + p.w - 9) + ' ' + (top + 6) + ' l7 2.5 l-7 2.5 z" fill="#C9A46A"/></g>' : '') +
          '<path class="door" d="M' + (cx - 5) + ' ' + (top + p.h - 1) + ' v-8 a5 5 0 0 1 10 0 v8 z" fill="' + door + '"/>' +
          '</g>';
      }
      return '<g class="plot plot--free" data-plot="' + key + '" tabindex="0" role="button" aria-label="' + key + ' 空地，可以认领">' +
        '<rect class="wall" x="' + (p.x + 5) + '" y="' + (top + 14) + '" width="' + (p.w - 10) + '" height="' + (p.h - 16) + '" rx="3" fill="rgba(255,255,255,.28)" stroke="#C6BFA8" stroke-width="1" stroke-dasharray="3 4"/>' +
        '<g class="plus"><path d="M' + cx + ' ' + (top + 32) + ' v 12 M' + (cx - 6) + ' ' + (top + 38) + ' h 12" stroke="#3E6B4F" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>' +
        '</g>';
    }

    var g = '';
    ['A', 'B', 'C'].forEach(function (s) {
      for (var n = 1; n <= 12; n++) {
        var p = plotPos(s, n);
        var key = s + '-' + String(n).padStart(2, '0');
        g += houseMark(p, key, state && state[key]);
      }
    });
    out += '<g>' + g + '</g>';

    out += '<rect x=".5" y=".5" width="999" height="619" fill="none" stroke="#D8E0C8" stroke-width="1" opacity=".7"/>';

    return '<svg viewBox="0 0 1000 620" class="map-svg" role="group" aria-label="乐园小屋分布图" ' +
      (small ? 'preserveAspectRatio="xMidYMid slice"' : '') + '>' + out + '</svg>';
  }
  /* =========================================================
     5. 装饰图形 + 图标
     ========================================================= */
  function ctaRings() {
    var id = uid('cr');
    var rings = '';
    for (var i = 0; i < 7; i++) {
      rings += '<circle cx="330" cy="120" r="' + (40 + i * 34) + '" fill="none" stroke="#D9BE92" stroke-width="' + (i % 2 ? 1 : 1.6) + '" opacity="' + (0.5 - i * 0.05).toFixed(2) + '"/>';
    }
    var leaves = '';
    for (var l = 0; l < 9; l++) {
      var a = (l / 9) * Math.PI * 2;
      leaves += '<ellipse cx="' + (330 + Math.cos(a) * (40 + (l % 3) * 34)).toFixed(0) + '" cy="' + (120 + Math.sin(a) * (40 + (l % 3) * 34)).toFixed(0) +
        '" rx="7" ry="3.4" fill="#D9BE92" opacity=".5" transform="rotate(' + ((a * 180) / Math.PI).toFixed(0) + ' 330 120)"/>';
    }
    return '<svg viewBox="0 0 700 260" aria-hidden="true"><g>' + rings + leaves + '</g></svg>';
  }

  function leafSprig(color) {
    var c = color || 'currentColor';
    return '<svg viewBox="0 0 60 40" aria-hidden="true"><g fill="none" stroke="' + c + '" stroke-width="1.2">' +
      '<path d="M6 34 C 22 30 40 22 54 8"/></g><g fill="' + c + '">' +
      '<ellipse cx="18" cy="28" rx="7" ry="3" transform="rotate(-28 18 28)" opacity=".85"/>' +
      '<ellipse cx="32" cy="20" rx="7" ry="3" transform="rotate(-34 32 20)" opacity=".7"/>' +
      '<ellipse cx="44" cy="12" rx="6.5" ry="2.8" transform="rotate(-40 44 12)" opacity=".55"/>' +
      '</g></svg>';
  }

  var ICONS = {
    paw: '<path d="M12 20c-2.6 0-4.4-1.9-4.4-4.3 0-2.3 2-3.6 4.4-3.6s4.4 1.3 4.4 3.6C16.4 18.1 14.6 20 12 20Z"/><ellipse cx="7.2" cy="11.4" rx="1.7" ry="2.1"/><ellipse cx="16.8" cy="11.4" rx="1.7" ry="2.1"/><ellipse cx="10" cy="7.6" rx="1.6" ry="2"/><ellipse cx="14" cy="7.6" rx="1.6" ry="2"/>',
    camera: '<path d="M4 8.5h3l1.4-2h7.2L17 8.5h3v10H4z"/><circle cx="12" cy="13.2" r="3.1"/>',
    film: '<rect x="3" y="5.5" width="18" height="13" rx="1.6"/><path d="M8 5.5v13M16 5.5v13M3 9.6h5M3 14.4h5M16 9.6h5M16 14.4h5"/>',
    cube: '<path d="M12 3.2 20 7.6v8.8L12 20.8 4 16.4V7.6z"/><path d="M4 7.6 12 12l8-4.4M12 12v8.8"/>',
    pin: '<path d="M12 21s6.5-6.1 6.5-11a6.5 6.5 0 0 0-13 0C5.5 14.9 12 21 12 21Z"/><circle cx="12" cy="9.6" r="2.4"/>',
    flower: '<circle cx="12" cy="12" r="2.2"/><g><ellipse cx="12" cy="6.6" rx="2.4" ry="3.2"/><ellipse cx="12" cy="17.4" rx="2.4" ry="3.2"/><ellipse cx="6.6" cy="12" rx="3.2" ry="2.4"/><ellipse cx="17.4" cy="12" rx="3.2" ry="2.4"/></g>',
    candle: '<path d="M12 3.4c1.6 1.9 2.2 3.1 2.2 4.2 0 1.2-.9 2.1-2.2 2.1s-2.2-.9-2.2-2.1c0-1.1.6-2.3 2.2-4.2Z"/><rect x="8.4" y="11" width="7.2" height="9.4" rx="1.2"/><path d="M6 20.4h12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    play: '<path d="M9 6.5v11l9-5.5z"/>',
    edit: '<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M14.5 5.5 18.5 9.5"/>',
    check: '<path d="M5 12.5 9.5 17 19 7"/>',
    leaf: '<path d="M4 20C4 11 10 4 20 4c0 10-7 16-16 16Z"/><path d="M4 20C8 14 12 10 17 7.5"/>',
    map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>',
    heart: '<path d="M12 20s-7-4.3-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 15.7 12 20 12 20Z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="1.6"/><circle cx="8.6" cy="10" r="1.6"/><path d="M4 16.5 9.5 12l4 3.2 3-2.4 3.5 3.2"/>',
    sphere: '<circle cx="12" cy="12" r="8.4"/><ellipse cx="12" cy="12" rx="8.4" ry="3.4"/><path d="M12 3.6v16.8"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v4h-4"/>',
    sparkle: '<path d="M12 3.5 13.6 9l5.5 1.6-5.5 1.6L12 17.7l-1.6-5.5L4.9 10.6 10.4 9z"/>',
    quote: '<path d="M9.5 6.5C6.5 8 5 10.4 5 13.2c0 1.6.9 2.6 2.3 2.6 1.3 0 2.2-.9 2.2-2.1 0-1.2-.8-2-1.9-2-.2 0-.4 0-.6.1.3-1.3 1.2-2.4 2.7-3.3zM18 6.5c-3 1.5-4.5 3.9-4.5 6.7 0 1.6.9 2.6 2.3 2.6 1.3 0 2.2-.9 2.2-2.1 0-1.2-.8-2-1.9-2-.2 0-.4 0-.6.1.3-1.3 1.2-2.4 2.7-3.3z"/>',
    bell: '<path d="M6.5 17h11c-1.3-1.5-1.7-2.6-1.7-4.6V10a3.8 3.8 0 0 0-7.6 0v2.4c0 2-.4 3.1-1.7 4.6Z"/><path d="M10.5 19.5a1.7 1.7 0 0 0 3 0"/>',
    clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.5V12l3 1.8"/>',
    ball: '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6c3.2 3.4 3.2 13.4 0 16.8M3.6 12c3.4-3.2 13.4-3.2 16.8 0"/>',
    bone: '<path d="M8.6 15.4 15.4 8.6"/><circle cx="6.9" cy="17.1" r="2.1"/><circle cx="9.1" cy="19.3" r="2.1"/><circle cx="17.1" cy="6.9" r="2.1"/><circle cx="14.9" cy="4.7" r="2.1"/><path d="M8.4 15.6 15.6 8.4"/>'
  };

  function icon(name, size) {
    var p = ICONS[name];
    if (!p) return '';
    var s = size || 20;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" ' +
      'stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  window.Scenery = {
    parkScene: parkScene,
    petBust: petBust,
    portrait: portrait,
    memoryTile: memoryTile,
    gardenMap: gardenMap,
    plotPos: plotPos,
    SECTIONS: SECTIONS,
    ctaRings: ctaRings,
    leafSprig: leafSprig,
    icon: icon,
    icons: ICONS,
    shade: shade,
    mix: mix,
    lum: lum,
    onColor: onColor,
    hexToRgb: hexToRgb,
    SPECIES_LABEL: SPECIES_LABEL
  };
})();
