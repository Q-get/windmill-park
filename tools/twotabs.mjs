/* 开两个标签页，验证公共草地里的跨标签页同步 */
import fs from 'node:fs';

const CDP = 'http://127.0.0.1:' + (process.env.CDP_PORT || '9226');
const URL = process.env.PARK_URL || 'http://127.0.0.1:8791/#/park';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openTab(label) {
  const r = await fetch(CDP + '/json/new?about:blank', { method: 'PUT' });
  const t = await r.json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  const send = (method, params = {}) => new Promise((res) => {
    const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 950, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL });
  return { ws, send, target: t, errors, label };
}

const A = await openTab('A');
const B = await openTab('B');
await sleep(3500);

// A 走动
await A.send('Runtime.evaluate', { expression: "window.dispatchEvent(new KeyboardEvent('keydown',{key:'w'}))" });
await sleep(2600);
await A.send('Runtime.evaluate', { expression: "window.dispatchEvent(new KeyboardEvent('keyup',{key:'w'}))" });
await sleep(600);

const read = async (t) => {
  const res = await t.send('Runtime.evaluate', {
    expression: "JSON.stringify({count: document.querySelector('#parkCount').textContent, peers: document.querySelectorAll('.park-tag--peer').length})",
    returnByValue: true
  });
  return JSON.parse(res.result.value || '{}');
};

console.log('A:', JSON.stringify(await read(A)), 'errors', A.errors.length);
console.log('B:', JSON.stringify(await read(B)), 'errors', B.errors.length);

const shot = await B.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('.shots/twotabs.png', Buffer.from(shot.data, 'base64'));

for (const t of [A, B]) {
  await fetch(CDP + '/json/close/' + t.target.id, { method: 'PUT' }).catch(() => {});
  t.ws.close();
}
