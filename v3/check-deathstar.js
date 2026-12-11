// Проверка игры со Звездой смерти (src/deathstar.js).
//   node v3/check-deathstar.js          все проверки и снимки v3/shots/ds-*.png, около двух минут
//   node v3/check-deathstar.js quick    без долгих ожиданий (появление через 25 с, паузы без нажатий)
//   node v3/check-deathstar.js waits    только долгие ожидания
//   node v3/check-deathstar.js sweep    только место звезды: 4 размера окна по 8 загрузок
//   node v3/check-deathstar.js together только бой вместе с кораблём с видео и Sky
// Пока модуль не подключён в сборку, он подмешивается во временную копию mockup/advent-ru.html.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { BROWSER } = require('F:/Vibecoding/_Проекты/headless-shot/shot.js');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'shots');
const QUICK = process.argv[2] === 'quick';
const ONLY_WAITS = process.argv[2] === 'waits';
const ONLY_SWEEP = process.argv[2] === 'sweep';
const ONLY_TOGETHER = process.argv[2] === 'together';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0, total = 0;
const ok = (name, cond, info = '') => { total++; if (!cond) failed++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${info ? ': ' + info : ''}`); };

function testPage(dir) {
  let html = fs.readFileSync(path.join(ROOT, 'mockup', 'advent-ru.html'), 'utf8');
  const wired = html.includes('window.DeathStar');
  html = html.replace('<head>', `<head>\n<base href="${pathToFileURL(path.join(ROOT, 'mockup') + path.sep).href}">`);
  if (!wired) {
    const code = fs.readFileSync(path.join(ROOT, 'src', 'deathstar.js'), 'utf8');
    // в копии прячем фоновые пролёты: пока в flyby.js есть своя звезда, на снимке их было бы две
    const at = html.lastIndexOf('</body>');
    html = html.slice(0, at) + `<style>#flyby{display:none}</style>\n<script>\n${code}\n</script>\n` + html.slice(at);
  }
  console.log(wired ? 'страница: модуль уже в сборке' : 'страница: модуль подмешан во временную копию');
  const file = path.join(dir, 'advent-ds.html');
  fs.writeFileSync(file, html);
  return pathToFileURL(file).href;
}

let ws, seq = 0, errors = [], loaded = null, PAGE = '';
const waiting = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    waiting.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function open(query, w = 1440, h = 900) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  const done = new Promise((r) => { loaded = r; });
  await send('Page.navigate', { url: PAGE + query });
  await done;
  await ev('localStorage.clear()');   // как первый визит: на экране есть и подсказка под заголовком
  const again = new Promise((r) => { loaded = r; });
  await send('Page.reload');
  await again;
  await sleep(300);
}
async function snap(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
  console.log('снимок ' + name);
}
const st = () => ev('DeathStar.state()');
async function click(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
}
async function until(test, ms = 6000) {
  const end = Date.now() + ms;
  let s = await st();
  while (!test(s) && Date.now() < end) { await sleep(100); s = await st(); }
  return s;
}
// точка внутри станции, не закрытая кораблями
function freeStarPoint(s) {
  const { x, y, r } = s.star;
  const pts = [[0, 0]];
  for (const k of [.4, .75, .92]) for (let a = 0; a < 12; a++) pts.push([Math.cos(a / 12 * 2 * Math.PI) * k, Math.sin(a / 12 * 2 * Math.PI) * k]);
  for (const [dx, dy] of pts) {
    const px = x + dx * r, py = y + dy * r;
    if (!s.ships.some((o) => Math.hypot(o.x - px, o.y - py) <= o.r + 8)) return [px, py];
  }
  return null;
}
async function starTo(n) {
  for (let i = 0; i < 600; i++) {
    const s = await st();
    if (s.clicks >= n || !s.star) return s;
    const p = freeStarPoint(s);
    if (p) await click(p[0], p[1]); else await sleep(120);
  }
  return st();
}
// корабль, под нажатием по центру которого окажется именно он
const reachable = (s, o) => o.ready && !s.ships.some((m) => m !== o && m.z >= o.z && Math.hypot(m.x - o.x, m.y - o.y) <= m.r + 6);

async function killOne() {
  let id = null;
  const hps = [];
  for (let i = 0; i < 80 && hps.length < 3; i++) {
    const s = await st();
    const o = id === null ? s.ships.find((c) => c.hp === 3 && reachable(s, c)) : s.ships.find((c) => c.id === id);
    if (!o) { if (id !== null) break; await sleep(120); continue; }
    if (id !== null && !reachable(s, o)) { await sleep(120); continue; }
    id = o.id;
    await click(o.x, o.y);
    const after = await st();
    const left = after.ships.find((c) => c.id === id);
    const hp = left ? left.hp : 0;
    if (hp !== (hps.length ? hps[hps.length - 1] : 3)) hps.push(hp);
  }
  return hps;
}

const overflow = () => ev('Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth');
const textOverlap = (s) => ev(`(()=>{const c=${JSON.stringify(s.star)};const boxes=[];
  for(const id of ['title','lead','sub','hint','foot','dbg','music']){const e=document.getElementById(id);if(!e||e.hidden)continue;
    if(id==='music'){boxes.push(e.getBoundingClientRect());continue}const r=document.createRange();r.selectNodeContents(e);boxes.push(...r.getClientRects())}
  return boxes.filter(q=>q.width&&Math.hypot(Math.max(q.left-c.x,0,c.x-q.right),Math.max(q.top-c.y,0,c.y-q.bottom))<c.r).length})()`);

async function desktop() {
  errors = [];
  await open('?day=2026-12-20&fly=deathstar');
  let s = await until((v) => v.visible, 3000);
  ok('?fly=deathstar: звезда появляется сразу', s.visible);
  ok('десктоп: звезда не меньше 130 px', s.star.r * 2 >= 130, `${(s.star.r * 2).toFixed(0)} px`);
  ok('звезда не лежит на тексте и кнопке музыки', (await textOverlap(s)) === 0, `x ${s.star.x.toFixed(0)}, y ${s.star.y.toFixed(0)}`);
  const layer = await ev("(()=>{const c=getComputedStyle(document.getElementById('deathstar'));return [+c.zIndex,c.pointerEvents,+getComputedStyle(document.getElementById('music')).zIndex,+getComputedStyle(document.getElementById('overlay')).zIndex]})()");
  ok('слой под кнопкой музыки и окном подарка, клики не берёт', layer[0] < layer[2] && layer[0] < layer[3] && layer[1] === 'none', layer.join(' / '));
  await sleep(1000);

  s = await starTo(9);
  await sleep(500);
  s = await st();
  ok('9 нажатий: кораблей нет', s.clicks === 9 && s.ships.length === 0 && !s.fighting, `нажатий ${s.clicks}, кораблей ${s.ships.length}`);
  const p = freeStarPoint(s);
  await click(p[0], p[1]);
  await sleep(700);
  s = await st();
  ok('10-е нажатие: вылетают 6-10 кораблей', s.clicks === 10 && s.ships.length >= 6 && s.ships.length <= 10, `кораблей ${s.ships.length}`);
  ok('зона нажатия корабля не меньше 48 px', s.ships.every((o) => o.r * 2 >= 48), `мин ${Math.min(...s.ships.map((o) => o.r * 2)).toFixed(0)} px`);
  ok('во время боя двойной тап не увеличивает и не выделяет', await ev("getComputedStyle(document.body).touchAction==='manipulation' && getComputedStyle(document.getElementById('title')).userSelect==='none'"));

  s = await until((v) => v.shotsFired >= 3 && v.screenFlashes >= 2, 9000);
  ok('корабли стреляют, вспышки идут', s.shotsFired >= 3 && s.screenFlashes >= 2, `выстрелов ${s.shotsFired}, вспышек экрана ${s.screenFlashes}`);

  const hps = await killOne();
  ok('корабль гибнет ровно на третьем нажатии', hps.join(',') === '2,1,0', 'прочность ' + hps.join(' > '));
  s = await until((v) => v.ships.length >= 8, 6000);
  ok('сбитого заменяет новый', s.ships.length >= 6, `кораблей ${s.ships.length}`);

  await starTo(15);
  await sleep(2600);
  await until((v) => v.bolts >= 3, 4000);
  await sleep(350);
  await snap('ds-fight.png');

  const box = await ev(`(()=>{const ships=DeathStar.state().ships;for(const b of document.querySelectorAll('.box')){const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!ships.some(o=>Math.hypot(o.x-x,o.y-y)<=o.r+40)&&document.elementFromPoint(x,y)?.closest('.box')===b)return [x,y]}return null})()`);
  await ev("window.__tree=0;document.getElementById('scene').addEventListener('click',()=>window.__tree++,true)");
  if (box) await click(box[0], box[1]);
  await sleep(150);
  const reached = await ev('window.__tree');
  ok('нажатие мимо проходит к ели', !!box && reached === 1, `дошло ${reached}`);
  await ev("document.getElementById('overlay').hidden=true");
  s = await st();
  let before = await ev('window.__tree');
  const target = s.ships.find((o) => reachable(s, o));
  if (target) await click(target.x, target.y);
  await sleep(150);
  ok('нажатие по кораблю до ели не доходит', !!target && (await ev('window.__tree')) === before);

  await ev("document.getElementById('overlay').hidden=false");
  await sleep(150);
  const a = await st();
  await sleep(1500);
  const b = await st();
  ok('открыто окно подарка: бой на паузе', b.paused && b.shotsFired === a.shotsFired && JSON.stringify(b.ships) === JSON.stringify(a.ships));
  await ev("document.getElementById('overlay').hidden=true");
  await ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})");
  await sleep(150);
  const c = await st();
  await sleep(1200);
  const d = await st();
  ok('скрытая вкладка: пауза', d.paused && d.shotsFired === c.shotsFired && JSON.stringify(d.ships) === JSON.stringify(c.ships));
  await ev('delete document.hidden');

  for (const [n, level] of [[20, 2], [50, 5], [90, 9]]) {
    s = await starTo(n);
    ok(`${n} нажатий: повреждений ${level}`, s.clicks === n && s.damage === level, `нажатий ${s.clicks}, ступень ${s.damage}`);
  }
  await sleep(2200);
  await snap('ds-damaged.png');
  s = await starTo(99);
  ok('99 нажатий: звезда цела', s.visible && !s.destroyed, `нажатий ${s.clicks}`);
  s = await starTo(100);
  ok('100-е нажатие: звезда уничтожена', s.destroyed && !s.visible && s.pieces > 10, `осколков ${s.pieces}, частиц ${s.particles}`);
  await sleep(300);
  await snap('ds-boom.png');
  await sleep(5200);
  s = await st();
  ok('вспышки не чаще 2 в секунду и не ярче 35%', (s.minFlashGap === null || s.minFlashGap >= 500) && s.maxFlashAlpha <= .35 && s.maxFlashAlpha > .3, `мин. пауза ${s.minFlashGap?.toFixed(0)} мс, макс. ${s.maxFlashAlpha}`);
  ok('после взрыва: кораблей и осколков нет, холст остановлен', s.destroyed && !s.visible && s.ships.length === 0 && s.pieces === 0 && !s.active);
  await click(s.boom.x, s.boom.y);
  await sleep(600);
  s = await st();
  ok('уничтоженная звезда не возвращается', s.clicks === 100 && !s.visible && s.destroyed);
  ok('десктоп: нет горизонтальной прокрутки', (await overflow()) <= 0);
  ok('десктоп: нет ошибок консоли', errors.length === 0, errors.join(' | '));
}

async function phone() {
  errors = [];
  await open('?day=2026-12-20&fly=deathstar', 390, 844);
  let s = await until((v) => v.visible, 3000);
  ok('телефон: звезда не меньше 80 px и целиком на экране', s.visible && s.star.r * 2 >= 80 && s.star.x - s.star.r >= 0 && s.star.x + s.star.r <= 390, `${(s.star.r * 2).toFixed(0)} px, x ${s.star.x.toFixed(0)}, y ${s.star.y.toFixed(0)}`);
  ok('телефон: звезда не на тексте и кнопке', (await textOverlap(s)) === 0);
  await sleep(1000);
  await starTo(10);
  await sleep(900);
  s = await st();
  ok('телефон: 4-6 кораблей', s.ships.length >= 4 && s.ships.length <= 6, `кораблей ${s.ships.length}`);
  ok('телефон: зона нажатия не меньше 48 px', s.ships.every((o) => o.r * 2 >= 48));
  const hps = await killOne();
  ok('телефон: корабль гибнет на третьем нажатии', hps.join(',') === '2,1,0', hps.join(' > '));
  await starTo(32);
  await sleep(2400);
  await until((v) => v.bolts >= 2, 4000);
  await sleep(300);
  await snap('ds-phone.png');
  ok('телефон: нет горизонтальной прокрутки', (await overflow()) <= 0);
  ok('телефон: нет ошибок консоли', errors.length === 0, errors.join(' | '));
}

async function calm() {
  errors = [];
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open('?day=2026-12-20&fly=deathstar');
  await until((v) => v.visible, 3000);
  await starTo(10);
  const s = await until((v) => v.shotsFired >= 3, 9000);
  await sleep(1600);
  const e = await st();
  ok('reduced-motion: выстрелы есть, вспышек всего экрана нет', s.shotsFired >= 3 && e.screenFlashes === 0, `выстрелов ${e.shotsFired}, вспышек ${e.screenFlashes}`);
  ok('reduced-motion: нет ошибок консоли', errors.length === 0, errors.join(' | '));
  await send('Emulation.setEmulatedMedia', { features: [] });
}

// звезда не должна закрывать подарок: нажатие по ней перебивает нажатие по ели
async function sweep() {
  errors = [];
  for (const [w, h] of [[1440, 900], [390, 844], [360, 740], [360, 640]]) {
    let minD = 1e9, outside = 0, onText = 0, onBox = 0, gap = 1e9;
    for (let i = 0; i < 8; i++) {
      await open('?day=2026-12-20&fly=deathstar', w, h);
      const s = await until((v) => v.visible, 3000);
      const { x, y, r } = s.star;
      minD = Math.min(minD, r * 2);
      if (x - r < 0 || x + r > w || y - r < 0 || y + r > h) outside++;
      if (await textOverlap(s)) onText++;
      const near = await ev(`Math.min(...[...document.querySelectorAll('.box')].map(e=>{const q=e.getBoundingClientRect();return Math.hypot(q.left+q.width/2-${x},q.top+q.height/2-${y})}))`);
      gap = Math.min(gap, near - r);
      if (near < r + 8) onBox++;
    }
    ok(`${w}x${h}, 8 загрузок: звезда на экране, не на тексте и не на подарке`, minD >= (w < 600 ? 80 : 130) && !outside && !onText && !onBox,
      `мин. размер ${minD.toFixed(0)}, за краем ${outside}, на тексте ${onText}, на подарке ${onBox}, ближайший центр коробки в ${gap.toFixed(0)} px от края`);
  }
}

// бой, корабль с видео в иллюминаторе и Sky одновременно
async function together() {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    errors = [];
    await open('?day=2026-12-20&fly=deathstar&ship=now&sky=now', w, h);
    await until((v) => v.visible, 3000);
    await starTo(12);
    const video = () => ev('AdventShip.state()');
    await sleep(1500);
    const a = await video();
    await sleep(1500);
    const b = await video();
    ok(`${w}x${h}: во время боя корабль летит и видео играет`, a.flying && b.t > a.t && !b.video.paused && b.video.live && b.video.time !== a.video.time,
      `полёт ${a.flying}, путь ${a.t.toFixed(2)} > ${b.t.toFixed(2)}, видео ${a.video.time.toFixed(1)} > ${b.video.time.toFixed(1)} с, пауза ${b.video.paused}`);
    const sky = () => ev("(()=>{const b=document.querySelector('.skp-bubble');return {state:SkyPal.state(),said:b&&b.style.display!=='none'?b.querySelector('.skp-sr').textContent:''}})()");
    let k = await sky();
    for (let i = 0; i < 150 && !(k.state === 'sit' && k.said); i++) { await sleep(100); k = await sky(); }
    ok(`${w}x${h}: во время боя Sky прилетает и говорит`, k.state === 'sit' && !!k.said, `${k.state}, «${k.said}»`);
    await starTo(13);   // нажатие по звезде, чтобы бой не закончился
    let s = await st();
    ok(`${w}x${h}: бой идёт рядом с ними`, s.fighting && s.ships.length >= (w < 600 ? 4 : 6) && s.shotsFired > 0, `кораблей ${s.ships.length}, выстрелов ${s.shotsFired}`);
    if (w >= 600) await snap('ds-together.png');
    const hps = await killOne();
    ok(`${w}x${h}: истребитель сбивается, пока летят корабль и Sky`, hps.join(',') === '2,1,0', hps.join(' > '));
    ok(`${w}x${h}: вместе без ошибок консоли и прокрутки`, errors.length === 0 && (await overflow()) <= 0, errors.join(' | '));
  }
}

async function waits() {
  errors = [];
  await open('?day=2026-12-20');
  await sleep(18000);
  let s = await st();
  ok('без параметра: в первые 18 с звезды нет', !s.visible);
  s = await until((v) => v.visible, 11000);
  ok('без параметра: появляется примерно на 25-й секунде', s.visible);

  await open('?day=2026-12-20&fly=deathstar');
  await until((v) => v.visible, 3000);
  await sleep(1000);
  s = await starTo(12);
  const at = { ...s.star };
  await sleep(23000);
  ok('на 23-й секунде без нажатий бой ещё идёт', (await st()).fighting);
  s = await until((v) => !v.fighting, 6000);
  await sleep(300);
  s = await st();
  ok('25 с без нажатий: корабли улетели, счётчик цел, звезда на месте', !s.fighting && s.ships.length === 0 && s.clicks === 12 && s.visible && Math.hypot(s.star.x - at.x, s.star.y - at.y) < 1, `нажатий ${s.clicks}, ступень ${s.damage}, бой ${s.fighting}, кораблей ${s.ships.length}, видна ${s.visible}, сдвиг ${s.star && Math.hypot(s.star.x - at.x, s.star.y - at.y).toFixed(1)} px`);
  await click(s.star.x, s.star.y);
  await sleep(700);
  s = await st();
  ok('следующее нажатие возвращает бой', s.fighting && s.clicks === 13 && s.ships.length >= 6, `кораблей ${s.ships.length}`);
  await sleep(28000);
  ok('на 28-й секунде без нажатий звезда ещё на месте', (await st()).visible);
  await until((v) => !v.visible, 9000);
  await sleep(400);
  s = await st();
  ok('30 с без нажатий: звезда уплыла, повреждения сохранены', !s.visible && !s.destroyed && s.clicks === 13 && s.damage === 1 && s.ships.length === 0 && !s.active);
  ok('паузы: нет ошибок консоли', errors.length === 0, errors.join(' | '));
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-check-'));
  const pages = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-page-'));
  const proc = spawn(BROWSER, ['--remote-debugging-port=0', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  try {
    PAGE = testPage(pages);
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
    const all = !ONLY_WAITS && !ONLY_SWEEP && !ONLY_TOGETHER;
    if (all) { await desktop(); await phone(); await calm(); }
    if (all || ONLY_SWEEP) await sweep();
    if (all || ONLY_TOGETHER) await together();
    if ((all && !QUICK) || ONLY_WAITS) await waits();
    console.log(`итого: ${total - failed} из ${total}`);
  } catch (e) {
    failed++;
    console.log('FAIL проверка прервана: ' + e.stack + '\n' + errors.join(' | '));
  } finally {
    if (ws) ws.close();
    proc.kill();
    await sleep(600);
    for (const dir of [profile, pages]) { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { /* браузер ещё держит файлы */ } }
    process.exit(failed ? 1 : 0);
  }
})();
