'use strict';
// Независимая проверка кадров версии 3: node v3/check-views.js
// Только читает страницы и снимает экран; src/ и mockup/ не меняет.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { BROWSER } = require('F:/Vibecoding/_Проекты/headless-shot/shot.js');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = (file, q = '') => pathToFileURL(path.join(ROOT, 'mockup', file)).href + q;

let ws, seq = 0, errors = [], loaded = null;
const waiting = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
function waitLoad() {
  return Promise.race([
    new Promise((r) => { loaded = r; }),
    sleep(15000).then(() => { throw new Error('страница не загрузилась за 15 с'); }),
  ]);
}
// Открыть страницу с чистым localStorage; при сбое повторить до 3 раз
async function open(address, w, h, wait = 2500) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      errors = [];
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
      const first = waitLoad();
      await send('Page.navigate', { url: address });
      await first;
      await ev('localStorage.clear()');
      const again = waitLoad();
      await send('Page.reload');
      await again;
      await sleep(wait);
      return;
    } catch (e) {
      console.log(`повтор открытия ${attempt}: ${e.message}`);
      await sleep(1000);
    }
  }
  throw new Error('страница не открылась после 3 попыток: ' + address);
}
async function snap(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
  console.log('снимок ' + name);
}

// Замеры в странице: коробки, окно, прокрутка, пересечения
const METRICS = `(() => {
  const vw = innerWidth, vh = innerHeight;
  const lab = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).join('.') : '') + ' "' + (e.textContent || '').trim().slice(0, 22) + '"';
  const boxes = [...document.querySelectorAll('.box')];
  const outside = boxes.filter((b) => { const r = b.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > vw || r.bottom > vh; }).map((b) => b.dataset.slot);
  const minLayout = Math.min(...boxes.map((b) => Math.min(b.offsetWidth, b.offsetHeight)));
  const minRect = Math.min(...boxes.map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  const toys = [...document.querySelectorAll('.box[data-model]')];
  const gifts = boxes.filter((b) => !b.dataset.model);
  const music = [...document.querySelectorAll('[id*="music"],[class*="music"]')].filter((e) => e.getClientRects().length);
  const texts = [...document.querySelectorAll('body *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const rel = (a, b) => a === b || a.contains(b) || b.contains(a);
  const inter = (a, b) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > 2 && y > 2 ? Math.round(x) + 'x' + Math.round(y) : null; };
  const pairs = [];
  const check = (A, B, nameA, nameB) => { for (const a of A) for (const b of B) { if (rel(a, b)) continue; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); const s = inter(ra, rb); if (s) pairs.push(nameA + ' ' + lab(a) + ' x ' + nameB + ' ' + lab(b) + ' = ' + s); } };
  const textOut = texts.filter((t) => !boxes.some((b) => b.contains(t)));
  check(textOut, boxes, 'текст', 'коробка');
  check(textOut, toys, 'текст', 'игрушка');
  check(textOut, music, 'текст', 'музыка');
  check(music, boxes, 'музыка', 'коробка');
  check(toys, gifts, 'игрушка', 'коробка');
  check(music, toys, 'музыка', 'игрушка');
  for (let i = 0; i < textOut.length; i++) for (let j = i + 1; j < textOut.length; j++) { const a = textOut[i], b = textOut[j]; if (rel(a, b)) continue; const s = inter(a.getBoundingClientRect(), b.getBoundingClientRect()); if (s) pairs.push('текст ' + lab(a) + ' x текст ' + lab(b) + ' = ' + s); }
  return {
    boxes: boxes.length, slots: boxes.map((b) => b.dataset.slot).join(','),
    outside, minLayout, minRect: Math.round(minRect),
    scrollW: document.documentElement.scrollWidth, innerW: vw, hScroll: document.documentElement.scrollWidth > vw,
    toys: toys.length, music: music.length, today: (document.querySelector('.box.today') || {}).dataset ? document.querySelector('.box.today').dataset.slot : null,
    slotGift: typeof SLOT_GIFT !== 'undefined' ? JSON.stringify(SLOT_GIFT) : 'нет в глобальной области',
    overlaps: pairs.length, pairs: pairs.slice(0, 12),
  };
})()`;

async function measure(label) {
  const m = await ev(METRICS);
  return { label, metrics: m, errors: [...errors] };
}

const results = [];
const frames = [
  { n: 1, name: 'ru-360x640-day20', file: 'advent-ru.html', q: '?day=2026-12-20', w: 360, h: 640 },
  { n: 2, name: 'ru-1280x650-day20', file: 'advent-ru.html', q: '?day=2026-12-20', w: 1280, h: 650 },
  { n: 3, name: 'ru-768x1024-day20', file: 'advent-ru.html', q: '?day=2026-12-20', w: 768, h: 1024 },
  { n: 4, name: 'en-390x844-day20', file: 'advent-en.html', q: '?day=2026-12-20', w: 390, h: 844 },
  { n: 5, name: 'ru-1440x900-before', file: 'advent-ru.html', q: '?day=2026-12-10', w: 1440, h: 900 },
  { n: 6, name: 'ru-1440x900-after', file: 'advent-ru.html', q: '?day=2027-01-05', w: 1440, h: 900 },
];

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-views-'));
  const proc = spawn(BROWSER, ['--remote-debugging-port=0', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
    await sleep(200);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) {
        const w = waiting.get(m.id); waiting.delete(m.id);
        if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result);
      } else if (m.method === 'Page.loadEventFired') { if (loaded) loaded(); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
    };
    await send('Page.enable');
    await send('Runtime.enable');

    for (const f of frames) {
      await open(url(f.file, f.q), f.w, f.h);
      results.push({ frame: f.n, ...(await measure(f.name)) });
      await snap(`view-${String(f.n).padStart(2, '0')}-${f.name}.png`);
    }

    // Кадр 7: sky=now, снимок через 9 с после загрузки
    await open(url('advent-ru.html', '?day=2026-12-20&sky=now'), 390, 844, 9000);
    results.push({ frame: 7, ...(await measure('ru-390x844-sky-now-9s')) });
    await snap('view-07-ru-390x844-sky-now-9s.png');

    // Кадр 8: нажать коробку сегодняшнего дня, пришелец через 0,9 с, второй клик через 3 с, снимок окна подарка
    await open(url('advent-ru.html', '?day=2026-12-20'), 390, 844);
    const todaySlot = await ev("(document.querySelector('.box.today')||{dataset:{}}).dataset.slot");
    await ev(`document.querySelector('.box.today').click()`);
    await sleep(900);
    results.push({ frame: '8a', ...(await measure('ru-390x844-alien-0.9s')) });
    await snap('view-08a-alien.png');
    await sleep(2100);
    await ev(`document.querySelector('.box.today').click()`);
    await sleep(900);
    results.push({ frame: '8b', ...(await measure('ru-390x844-gift-window')) });
    await snap('view-08b-gift.png');
    console.log('сегодняшняя коробка (data-slot): ' + todaySlot);
  } finally {
    proc.kill();
    await sleep(600);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { /* временная папка */ }
  }
  fs.writeFileSync(path.join(SHOTS, 'check-views.json'), JSON.stringify(results, null, 2));
  for (const r of results) console.log(JSON.stringify(r));
})().catch((e) => { console.error(e); process.exit(2); });
