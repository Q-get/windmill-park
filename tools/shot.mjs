/* 用 Chrome DevTools Protocol 截图 + 收集控制台错误
   用法: node tools/shot.mjs <url> <outPrefix> [width] [height] [scrollYs]
   依赖: 已用 --remote-debugging-port=9222 启动的 Chrome
*/
import fs from 'node:fs';
import path from 'node:path';

const [url, outPrefix, w = '1440', h = '950', scrolls = '0'] = process.argv.slice(2);
const W = Number(w), H = Number(h);
const YS = String(scrolls).split(',').map(Number);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const CDP = 'http://127.0.0.1:' + (process.env.CDP_PORT || '9222');
const res = await fetch(CDP + '/json/new?about:blank', { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);

  let id = 0;
  const pending = new Map();
  const logs = [];
  const errors = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push('EXCEPTION: ' + (d.exception?.description || d.text));
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const txt = msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
      logs.push(msg.params.type + ': ' + txt);
      if (msg.params.type === 'error') errors.push('CONSOLE: ' + txt);
    }
    if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      logs.push('LOG[' + e.level + '] ' + e.text + (e.url ? ' @' + e.url : ''));
      if (e.level === 'error' && !/favicon/i.test(e.text + (e.url || ''))) errors.push('LOG: ' + e.text + ' @' + (e.url || ''));
    }
  });

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const mid = ++id;
      pending.set(mid, { resolve, reject });
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  }

  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: W, height: H, deviceScaleFactor: 1, mobile: false
  });

  await send('Page.navigate', { url });
  await sleep(2200);

  const jsSteps = (process.argv[7] || '').split('|||').map((s) => s.trim()).filter(Boolean);
  const stepResults = [];
  for (const step of jsSteps) {
    const r = await send('Runtime.evaluate', { expression: step, returnByValue: true });
    stepResults.push({
      ok: !r.exceptionDetails,
      err: r.exceptionDetails ? (r.exceptionDetails.exception?.description || r.exceptionDetails.text) : undefined,
      value: r.result && r.result.value !== undefined ? r.result.value : r.result && r.result.description
    });
    await sleep(600);
  }

  const outDir = path.dirname(outPrefix);
  fs.mkdirSync(outDir, { recursive: true });

  const shots = [];
  for (let i = 0; i < YS.length; i++) {
    await send('Runtime.evaluate', { expression: 'window.scrollTo(0,' + YS[i] + ')' });
    await sleep(650);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const file = `${outPrefix}-${i}.png`;
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    shots.push(file);
  }

  // 诊断
  const diag = await send('Runtime.evaluate', {
    expression: `JSON.stringify((() => {
      const q = (s) => document.querySelectorAll(s).length;
      const bad = [];
      document.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height === 0 && el.children.length === 0 && el.textContent.trim()) {
          bad.push((el.tagName + '.' + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className)).slice(0, 60));
        }
      });
      const canvas = document.querySelector('canvas');
      let gl = null;
      if (canvas) { try { const ctx = canvas.getContext('webgl'); gl = ctx ? 'webgl' : 'none'; } catch(e) { gl = 'err'; } }
      return {
        title: document.title,
        hash: location.hash,
        h: document.documentElement.scrollHeight,
        w: document.documentElement.scrollWidth,
        memCards: q('.m-card'),
        plots: q('.plot'),
        sections: q('section'),
        canvas: canvas ? canvas.width + 'x' + canvas.height : null,
        gl,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        svgs: q('svg'),
        navActive: [...document.querySelectorAll('.nav__links a.is-active')].map(a => a.textContent),
        bodyBg: getComputedStyle(document.body).backgroundColor,
        zeroHeightText: bad.slice(0, 8)
      };
    })())`,
    returnByValue: true
  });

  console.log(JSON.stringify({
    url, shots,
    diag: JSON.parse(diag.result.value || '{}'),
    steps: stepResults,
    errors: [...new Set(errors)].slice(0, 20),
    logs: logs.slice(0, 25)
  }, null, 2));

  ws.close();
  await fetch(CDP + '/json/close/' + target.id, { method: 'PUT' }).catch(() => {});
}

main().catch((e) => { console.error('SHOT FAILED', e); process.exit(1); });
