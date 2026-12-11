// Проверка пролетающего корабля: node v3/check-ship.js (после python build.py). Браузер без звука.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { BROWSER } = require('F:/Vibecoding/_Проекты/headless-shot/shot.js');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = (file, q = '', dir = path.join(ROOT, 'mockup')) => pathToFileURL(path.join(dir, file)).href + q;
const results = [];
const ok = (name, cond, info = '') => { results.push(!!cond); console.log((cond ? 'ok   ' : 'FAIL ') + name + (info ? '  [' + info + ']' : '')); };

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
async function open(address, w, h, wait = 1500) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  const done = new Promise((r) => { loaded = r; });
  await send('Page.navigate', { url: address });
  await done;
  await sleep(wait);
}
async function snap(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
  console.log('снимок ' + name);
}
const state = () => ev('window.AdventShip ? AdventShip.state() : null');

// доля пролёта, на которой центр иллюминатора на экране и не закрыт ёлкой, игрушками, коробками, текстом, кнопкой
const VISIBLE = `(() => {
  const cvs = [...document.querySelectorAll('#scene canvas')];
  const solid = (x, y) => cvs.some((c) => {
    const r = c.getBoundingClientRect();
    if (!c.width || !r.width || x < r.left || x >= r.right || y < r.top || y >= r.bottom) return false;
    if (getComputedStyle(c).opacity === '0') return false;
    return c.getContext('2d').getImageData((x - r.left) / r.width * c.width, (y - r.top) / r.height * c.height, 1, 1).data[3] > 140;
  });
  const boxes = [...document.querySelectorAll('.head > *, .foot > *, #music')].map((n) => n.getBoundingClientRect()).filter((r) => r.width);
  let seen = 0, all = 0, big = 0, maxW = 0, maxD = 0;
  for (let t = .02; t < .99; t += .02) {
    AdventShip.seek(t);
    const s = AdventShip.state(), p = s.porthole;
    const pts = [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]];
    const free = pts.filter(([dx, dy]) => {
      const x = p.x + dx * p.r, y = p.y + dy * p.r;
      return x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && !solid(x, y) && !boxes.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
    }).length;
    all++; if (free >= 3) seen++;
    if (s.width > maxW) { maxW = s.width; maxD = p.r * 2; }
    if (free >= 3 && s.scale > .8) big++;
  }
  return { seen: seen / all, big: big / all, maxW, maxD };
})()`;
// момент, когда корабль близко и иллюминатор свободен: на телефоне это бока от верхушки, а не середина пути
const NEAR = `(() => { AdventShip.seek(innerWidth < 900 ? .34 : .5); return AdventShip.state(); })()`;

async function viewport(label, w, h, shot, limits) {
  errors = [];
  await open(url('advent-ru.html', '?day=2026-12-20&ship=now'), w, h, 2500);
  const a = await state();
  ok(`${label}: корабль летит и виден`, a && a.flying && await ev(`getComputedStyle(document.querySelector('.ship')).display !== 'none'`), a && `t=${a.t.toFixed(3)} dur=${a.dur.toFixed(1)}`);
  ok(`${label}: пролёт без разгонов 51-60 с`, a.dur >= 51 && a.dur <= 60, a.dur.toFixed(1));
  ok(`${label}: видео muted, играет, показано`, a.video.src === 'porthole.mp4' && a.video.muted && !a.video.paused && a.video.live, JSON.stringify(a.video));

  const scales = [], engines = new Set(), times = [];
  let overflow = false, prevEngine = null, switches = 0;
  const t0 = await state(), clock0 = Date.now();
  for (let i = 0; i < 44; i++) {
    const s = await state();
    scales.push(s.scale); engines.add(s.engine); times.push(s.video.time);
    if (prevEngine !== null && prevEngine !== s.engine) switches++;
    prevEngine = s.engine;
    overflow = overflow || await ev('document.documentElement.scrollWidth > document.documentElement.clientWidth');
    await sleep(500);
  }
  const t1 = await state(), full = (Date.now() - clock0) / 1000 / (t1.t - t0.t);
  ok(`${label}: пролёт по замеру темпа 43-61 с`, full >= 43 && full <= 61, `${full.toFixed(1)} с`);
  ok(`${label}: звук выключен, а видео идёт (currentTime растёт)`, times[6] > times[0] + 1, `${times[0].toFixed(2)} -> ${times[6].toFixed(2)}`);
  ok(`${label}: масштаб меняется`, Math.max(...scales) - Math.min(...scales) > .08, `${Math.min(...scales).toFixed(2)} .. ${Math.max(...scales).toFixed(2)}`);
  ok(`${label}: двигатели бывают и включены, и выключены`, engines.has(true) && engines.has(false), `переключений за 22 с: ${switches}`);

  const v = await ev(VISIBLE);
  ok(`${label}: иллюминатор виден большую часть пролёта`, v.seen >= .6, `${Math.round(v.seen * 100)}% всего, крупным ${Math.round(v.big * 100)}%`);
  ok(`${label}: размеры вблизи`, limits(v), `корабль ${v.maxW.toFixed(0)} px, стекло ${v.maxD.toFixed(0)} px`);
  for (const t of [.1, .35, .5, .65, .9]) {
    await ev(`AdventShip.seek(${t})`);
    overflow = overflow || await ev('document.documentElement.scrollWidth > document.documentElement.clientWidth');
  }
  ok(`${label}: нет горизонтальной прокрутки`, !overflow);

  // клики проходят насквозь: ставим корабль поверх игрушки и жмём по ней настоящей мышью
  // hidden останавливает цикл полёта, иначе следующий кадр увёл бы корабль из-под мыши
  await ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})`);
  const hit = await ev(`(() => {
    AdventShip.seek(.5);
    const toys = [...document.querySelectorAll('#scene .orn, #scene .box')];
    const layer = document.getElementById('shipLayer');
    const at = (n) => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * .6 }; };
    let blocked = 0, total = 0, target = null;
    for (const n of toys) {
      const p = at(n), e = document.elementFromPoint(p.x, p.y);
      if (layer.contains(e)) blocked++; total++;
      if (!target && n.contains(e)) target = n;
    }
    const p = AdventShip.state().porthole, e = document.elementFromPoint(p.x, p.y);
    const { x, y } = at(target);
    document.querySelector('.ship').style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    window.__clicked = 0; target.addEventListener('click', () => window.__clicked++);
    return { blocked, total, onShip: layer.contains(e), x, y, top: target.contains(document.elementFromPoint(x, y)), z: getComputedStyle(layer).zIndex, pe: getComputedStyle(layer).pointerEvents };
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hit.x, y: hit.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hit.x, y: hit.y, button: 'left', clickCount: 1 });
  await sleep(200);
  const clicked = await ev('window.__clicked');
  await ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>false})`);
  ok(`${label}: клики по ели проходят сквозь корабль`, !hit.blocked && !hit.onShip && hit.top && clicked === 1 && hit.pe === 'none' && hit.z === '0', JSON.stringify({ ...hit, clicked }));

  // скрытая вкладка
  const hide = (v2) => ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${v2}});document.dispatchEvent(new Event('visibilitychange'))`);
  await hide(true); await sleep(400);
  const h1 = await state(); await sleep(900); const h2 = await state();
  ok(`${label}: свёрнутая вкладка: видео и полёт стоят`, h2.video.paused && h2.t === h1.t && h2.video.time === h1.video.time, `t ${h1.t.toFixed(4)} / ${h2.t.toFixed(4)}`);
  await hide(false); await sleep(900);
  const h3 = await state();
  ok(`${label}: вкладка вернулась: летит и играет дальше`, !h3.video.paused && h3.t > h2.t);

  // снимок вблизи; настоящий пролёт с двигателями
  await open(url('advent-ru.html', '?day=2026-12-20&ship=now'), w, h, 2000);
  for (let i = 0; i < 24 && !(await state()).engine; i++) await sleep(500);
  await sleep(1200);
  await ev(NEAR);
  await sleep(700);
  await snap(shot);
  ok(`${label}: нет ошибок консоли`, !errors.length, errors.join(' | '));
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-ship-'));
  const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-ship-novideo-'));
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

    await viewport('компьютер 1440x900', 1440, 900, 'ship-desktop.png', (v) => v.maxW >= 270 && v.maxW <= 320 && v.maxD >= 120);
    await viewport('телефон 390x844', 390, 844, 'ship-phone.png', (v) => v.maxW <= 190.5 && v.maxW >= 160 && v.maxD >= 74 && v.maxD <= 86);

    // другие размеры окна: только видимость и размеры
    for (const [w, h, ship] of [[1366, 768, 300], [1024, 768, 300], [768, 1024, 240], [360, 640, 176]]) {
      errors = [];
      await open(url('advent-ru.html', '?day=2026-12-20&ship=now'), w, h, 2000);
      const v = await ev(VISIBLE);
      const wide = await ev('document.documentElement.scrollWidth > document.documentElement.clientWidth');
      ok(`${w}x${h}: иллюминатор виден не меньше 60% пролёта`, v.seen >= .6, `${Math.round(v.seen * 100)}% всего, крупным ${Math.round(v.big * 100)}%`);
      ok(`${w}x${h}: корабль до ${ship} px, без прокрутки и ошибок`, v.maxW <= ship + .5 && v.maxW >= ship * .85 && !wide && !errors.length, `корабль ${v.maxW.toFixed(0)} px, стекло ${v.maxD.toFixed(0)} px ${errors.join(' | ')}`);
      await ev(NEAR);
      await sleep(500);
      await snap(`ship-${w}x${h}.png`);
    }

    // первый пролёт через 5 с, видео не грузится заранее
    errors = [];
    await open(url('advent-en.html', '?day=2026-12-20'), 1440, 900, 800);
    const a = await state();
    ok('без ?ship=now: сразу корабля нет и видео не грузится', a && !a.flying && !a.video.src, a && `ждать ${a.wait.toFixed(1)} с`);
    await sleep(5500);
    const b = await state();
    ok('первый пролёт начался примерно через 5 с', b.flying && b.flights === 1 && b.video.src === 'porthole.mp4', `t=${b.t.toFixed(3)}`);
    await ev('AdventShip.seek(.999)');
    await sleep(600);
    const c = await state();
    ok('после пролёта пауза 20-40 с, видео стоит', !c.flying && c.wait > 18 && c.wait <= 40 && c.video.paused, `пауза ${c.wait.toFixed(1)} с`);
    await ev('AdventShip.seek(.46)');
    await sleep(900);
    const r = await state();
    ok('следующий пролёт идёт обратно, носом влево, видео играет', r.flights === 2 && r.dir === -1 && !r.video.paused && r.video.live);
    await snap('ship-back.png');
    ok('английская страница: нет ошибок консоли', !errors.length, errors.join(' | '));

    // меньше движения
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await open(url('advent-ru.html', '?day=2026-12-20&ship=now'), 1440, 900);
    ok('prefers-reduced-motion: корабля нет, видео не грузится', await ev(`!window.AdventShip && !document.querySelector('.ship, #shipLayer video')`));
    await send('Emulation.setEmulatedMedia', { features: [] });

    // нет файла видео
    fs.copyFileSync(path.join(ROOT, 'mockup', 'advent-ru.html'), path.join(bare, 'advent-ru.html'));
    errors = [];
    await open(url('advent-ru.html', '?day=2026-12-20&ship=now', bare), 1440, 900, 2500);
    const d = await state();
    ok('нет porthole.mp4: летит с тёмным стеклом, без ошибок скрипта', d.flying && !d.video.live && !errors.some((e) => /ship/i.test(e)), errors.join(' | '));
    await ev('AdventShip.seek(.5)');
    await sleep(500);
    await snap('ship-novideo.png');
  } finally {
    proc.kill();
    await sleep(600);
    for (const d of [profile, bare]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* профиль ещё занят */ } }
    const passed = results.filter(Boolean).length;
    console.log(`\nпройдено ${passed} из ${results.length}`);
    process.exitCode = passed === results.length && results.length ? 0 : 1;
  }
})();
