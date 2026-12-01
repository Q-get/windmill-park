/* =========================================================
   voicerepeat.js — 按住说话、变声复读（Talking Tom 式）
   纯 WebAudio + MediaRecorder，不依赖任何外部资源。
   ========================================================= */
(function () {
  'use strict';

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
    g.gain.linearRampToValueAtTime(gain == null ? 0.07 : gain, c.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (dur || 0.2));
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + (dur || 0.2) + 0.02);
  }

  function create(opts) {
    opts = opts || {};
    var onState = opts.onState || function () {};
    var recorder = null, chunks = [], stream = null, playing = null, cancelled = false;

    function startTalking() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        return Promise.reject(new Error('这个浏览器不支持录音'));
      }
      chunks = [];
      cancelled = false;
      var gum = navigator.mediaDevices.getUserMedia({ audio: true });
      var timeout = new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('没拿到麦克风，检查一下浏览器权限')); }, 10000);
      });
      return Promise.race([gum, timeout]).then(function (s) {
        if (cancelled) {
          try { s.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          return false;
        }
        stream = s;
        recorder = new MediaRecorder(s);
        recorder.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        recorder.start();
        onState('recording');
        return true;
      });
    }

    function stopTalking() {
      return new Promise(function (resolve) {
        if (!recorder) { cancelled = true; onState('idle'); return resolve(false); }
        var rec = recorder;
        recorder = null;
        var settled = false;
        function done(ok) { if (!settled) { settled = true; resolve(ok); } }
        var watchdog = setTimeout(function () {
          try { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          onState('idle'); done(false);
        }, 4000);
        rec.onstop = function () {
          clearTimeout(watchdog);
          try { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
          var blob = new Blob(chunks, { type: chunks[0] ? chunks[0].type : 'audio/webm' });
          if (!blob.size) { onState('idle'); return done(false); }
          blob.arrayBuffer().then(function (buf) {
            var c = ac();
            if (!c) { onState('idle'); return done(false); }
            c.decodeAudioData(buf.slice(0), function (audioBuf) {
              var src = c.createBufferSource();
              src.buffer = audioBuf;
              src.playbackRate.value = 1.55;      // 变声：升高音调
              var g = c.createGain();
              g.gain.value = 1.0;
              src.connect(g); g.connect(c.destination);
              onState('talking');
              src.onended = function () { playing = null; onState('idle'); };
              playing = src;
              src.start();
              done(true);
            }, function () { onState('idle'); done(false); });
          }).catch(function () { onState('idle'); done(false); });
        };
        try {
          if (rec.state === 'recording') rec.requestData();
          rec.stop();
        } catch (e) { clearTimeout(watchdog); onState('idle'); done(false); }
      });
    }

    return {
      start: startTalking,
      stop: stopTalking,
      isPlaying: function () { return !!playing; },
      blip: blip,
      destroy: function () {
        try { if (stream) stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
        try { if (playing) playing.stop(); } catch (e) {}
      }
    };
  }

  window.VoiceRepeat = { create: create, blip: blip };
})();
