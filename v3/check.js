'use strict';
// Приёмка и замеры версии 3: node v3/check.js [accept|shots|fps|aliens]   (без аргумента всё)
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
const results = [];
const ok = (name, cond, info = '') => { results.push(!!cond); console.log((cond ? 'OK   ' : 'FAIL ') + name + (info ? ' :: ' + info : '')); };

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
async function open(address, w = 1440, h = 900, { clear = true, wait = 1500 } = {}) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  if (clear) await send('Storage.clearDataForOrigin', { origin: 'file://', storageTypes: 'local_storage' }).catch(() => {});
  const done = new Promise((r) => { loaded = r; });
  await send('Page.navigate', { url: address });
  await done;
  if (clear) { // file:// не всегда чистится протоколом: чистим из страницы и грузим заново
    await ev('localStorage.clear()');
    const again = new Promise((r) => { loaded = r; });
    await send('Page.reload');
    await again;
  }
  await sleep(wait);
}
async function snap(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
  console.log('снимок ' + name);
}
const dialogCode = () => ev("document.getElementById('overlay').hidden ? '' : document.getElementById('dCode').textContent");
const todaySlot = () => ev("(document.querySelector('.box.today')||{getAttribute:()=>null}).getAttribute('data-slot')");
const clickBox = (i) => ev(`document.querySelector('.box[data-slot="${i}"]').click()`);

async function accept() {
  for (const lang of ['ru', 'en']) {
    errors = [];
    await open(url(`advent-${lang}.html`, '?day=2026-12-20'));
    ok(`страница ${lang} без ошибок в консоли`, errors.length === 0, errors.join(' | '));
  }
  // геометрия меряется без крена и покачивания, иначе рамки повёрнутых кнопок завышены
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const [w, h] of [[1440, 900], [390, 844], [360, 740]]) {
    await open(url('advent-ru.html', '?day=2026-12-20'), w, h);
    const m = await ev(`(()=>{const b=[...document.querySelectorAll('.box')].map(e=>e.getBoundingClientRect());
      let over=0;for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){const x=Math.min(b[i].right,b[j].right)-Math.max(b[i].left,b[j].left),y=Math.min(b[i].bottom,b[j].bottom)-Math.max(b[i].top,b[j].top);if(x>0&&y>0)over=Math.max(over,Math.min(x,y));}
      return {n:b.length,min:Math.min(...b.map(r=>Math.min(r.width,r.height))),inside:b.every(r=>r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=document.documentElement.scrollHeight),
      bottom:Math.max(...b.map(r=>r.bottom)),over,hs:document.documentElement.scrollWidth,
      hit:[...document.querySelectorAll('.box')].filter(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height*.62);return !t||t.closest('.box')!==e&&r.top+r.height*.62<innerHeight}).length}})()`);
    ok(`${w}x${h}: 18 коробок целиком`, m.n === 18 && m.inside, `низ ${m.bottom.toFixed(0)}px`);
    ok(`${w}x${h}: зона нажатия не меньше 40px`, m.min >= 40, `мин ${m.min.toFixed(1)}px`);
    ok(`${w}x${h}: коробки не накрывают друг друга`, m.over <= 6, `перекрытие зон ${m.over.toFixed(1)}px`);
    ok(`${w}x${h}: центр коробки нажимается`, m.hit === 0, `перекрытых ${m.hit}`);
    ok(`${w}x${h}: нет горизонтальной прокрутки`, m.hs <= w, `scrollWidth ${m.hs}`);
  }
  await send('Emulation.setEmulatedMedia', { features: [] });
  const sizes = await ev(`(()=>{const o=[...document.querySelectorAll('.orn,.box[data-model]')];const w=o.map(e=>parseFloat(e.closest('.slot')?e.closest('.slot').style.height:e.style.height));return {n:o.length,models:[...new Set(o.map(e=>e.dataset.model))],min:Math.min(...w),max:Math.max(...w)}})()`);
  ok('игрушки разных моделей и размеров', sizes.models.length >= 7, `${sizes.n} шт, моделей ${sizes.models.join(',')}`);

  // до и после календаря
  for (const [day, leadKey, toastKey] of [['2026-12-10', 'leadBefore', 'toastBefore'], ['2027-01-05', 'leadAfter', 'toastAfter']]) {
    errors = [];
    await open(url('advent-ru.html', '?day=' + day));
    const plain = await ev("[...Array(18).keys()].find(i=>![15,17,20,23,26,29].includes(+LANG.GIFTS[[9,3,17,0,12,5,7,14,1,10,4,16,2,13,8,6,15,11][i]].date.slice(8)))");
    await clickBox(plain);
    await sleep(500);
    const r = await ev(`({lead:document.getElementById('lead').textContent.startsWith(LANG.TEXT.${leadKey}.split('{date}')[0]),toast:document.getElementById('toast').textContent,want:LANG.TEXT.${toastKey}.split('{date}')[0]})`);
    ok(`${day}: текст страницы и подсказка коробки, без ошибок`, r.lead && r.toast.startsWith(r.want) && errors.length === 0, r.toast + ' ' + errors.join(' | '));
  }
  await open(url('advent-ru.html', '?day=2026-12-20'));
  const tag = await ev(`(()=>{const o=document.querySelector('.orn[data-model="oceanic"]');o.click();return (document.querySelector('.tag')||{}).textContent})()`);
  ok('тап по игрушке: подпись с моделью', tag === 'Oceanic', tag);

  // сегодняшняя коробка с пришельцем
  errors = [];
  await open(url('advent-ru.html', '?day=2026-12-20'));
  let slot = await todaySlot();
  await clickBox(slot);
  await sleep(700);
  const alien = await ev(`!!document.querySelector('.box[data-slot="${slot}"] svg')`);
  ok('20 декабря: из коробки вылез пришелец', alien);
  ok('20 декабря: окно ещё закрыто', (await dialogCode()) === '');
  await sleep(2300);
  const t = await ev("document.getElementById('toast').textContent");
  ok('20 декабря: подсказка «нажми ещё раз»', t === await ev('LANG.TEXT.alienAgain'), t);
  ok('пришелец убран из коробки', await ev(`!document.querySelector('.box[data-slot="${slot}"] svg')`));
  ok('запомнено в localStorage', (await ev("localStorage.getItem('kosmo-advent-alien')")) === '2026-12-20');
  await clickBox(slot);
  await sleep(1100);
  ok('второе нажатие открывает подарок с кодом', (await dialogCode()) === 'KOSMO20', await dialogCode());
  await ev("document.getElementById('dClose').click()");
  ok('крышка осталась открытой', await ev(`document.querySelector('.box[data-slot="${slot}"]').classList.contains('open')`));
  await open(url('advent-ru.html', '?day=2026-12-20'), 1440, 900, { clear: false });
  await ev("localStorage.setItem('kosmo-advent-alien','2026-12-20')");
  slot = await todaySlot();
  await clickBox(slot);
  await sleep(1100);
  ok('после перезагрузки пришелец не повторяется', (await dialogCode()) === 'KOSMO20');

  await open(url('advent-ru.html', '?day=2026-12-19'));
  await clickBox(await todaySlot());
  await sleep(1100);
  ok('19 декабря открывается сразу', (await dialogCode()) === 'KOSMO19', await dialogCode());

  // чужая коробка с пришельцем (23 декабря, ещё рано)
  await open(url('advent-ru.html', '?day=2026-12-19'));
  const future = await ev("[...Array(18).keys()].find(i=>LANG.GIFTS[[9,3,17,0,12,5,7,14,1,10,4,16,2,13,8,6,15,11][i]].date==='2026-12-23')");
  await clickBox(future);
  await sleep(2900);
  const ft = await ev("document.getElementById('toast').textContent");
  ok('будущая коробка: пришелец, потом «ещё рано»', ft.startsWith('Ещё рано'), ft);

  const egg = await ev(`(()=>{const o=document.querySelector('.orn[data-model="gong"]');o.click();o.click();o.click();return true})()`);
  await sleep(900);
  ok('тройной тап по игрушке с пасхалкой', egg && (await dialogCode()) === 'KOSMOSEC5', await dialogCode());
  ok('клавиатура: коробки и игрушки это кнопки', await ev("[...document.querySelectorAll('.box,.orn')].every(e=>e.tagName==='BUTTON'&&e.tabIndex===0&&e.getAttribute('aria-label'))"));
  ok('игра без ошибок в консоли', errors.length === 0, errors.join(' | '));

  errors = [];
  await open(url('advent-ru.html', '?day=2026-12-20&sky=now'), 1440, 900, { wait: 8000 });
  const sky = await ev("window.SkyPal ? SkyPal.state() : 'нет модуля'");
  ok('?sky=now сажает Sky', sky === 'sit', 'состояние ' + sky);
  await snap('scene-sky.png');
  await open(url('advent-ru.html', '?day=2026-12-20&sky=now'), 390, 844, { wait: 8000 });
  await snap('scene-sky-390.png');
  ok('Sky без ошибок в консоли', errors.length === 0, errors.join(' | '));

  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open(url('advent-ru.html', '?day=2026-12-20'), 1440, 900, { wait: 3500 });
  ok('reduced-motion: платформа не кренится', (await ev("Station.rig().style.transform")) === '');
  await send('Emulation.setEmulatedMedia', { features: [] });
}

async function shots() {
  await open(url('advent-ru.html', '?day=2026-12-20'), 1440, 900, { wait: 1800 });
  await snap('scene-desktop.png');
  await ev('Station.fire()');
  await sleep(420);
  const st = await ev('JSON.stringify(Station.state())');
  ok('сопло включается', JSON.parse(st).firing.some(Boolean), st);
  await snap('scene-burn.png');
  await open(url('advent-ru.html', '?day=2026-12-20'), 390, 844, { wait: 1800 });
  await snap('scene-mobile.png');
  await ev('Station.fire()');
  await sleep(420);
  await snap('scene-mobile-burn.png');
  await open(url('advent-ru.html', '?day=2026-12-20'), 1440, 900);
  await clickBox(await todaySlot());
  await sleep(850);
  await snap('scene-alien.png');
  // насколько отклоняется платформа и сколько раз включаются двигатели за 25 секунд
  await open(url('advent-ru.html', '?day=2026-12-20'), 1440, 900);
  const p = await ev(`new Promise(done=>{let th=0,x=0,n=0,was=false,t0=performance.now();const id=setInterval(()=>{const s=Station.state();th=Math.max(th,Math.abs(s.th));x=Math.max(x,Math.abs(s.x));const f=s.mode==='burn';if(f&&!was)n++;was=f;if(performance.now()-t0>25000){clearInterval(id);done({th:+th.toFixed(2),x:+x.toFixed(1),n})}},100)})`);
  ok('крен до 5 градусов, снос до 14px, включения за 25 с', p.th <= 5 && p.x <= 15 && p.n >= 2, JSON.stringify(p));
}

const METER = (ms) => `new Promise(done=>{let n=0,slow=0,worst=0,last=performance.now(),t0=last;const f=t=>{n++;const d=t-last;if(d>50)slow++;worst=Math.max(worst,d);last=t;if(t-t0<${ms})requestAnimationFrame(f);else done({fps:+(n*1000/(t-t0)).toFixed(1),slow,worst:Math.round(worst)})};requestAnimationFrame(f)})`;
async function fps() {
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    // спокойная сцена: версии 2 и 3 в одинаковых условиях
    for (const [name, file] of [['v2', 'v2/advent-ru.html'], ['v3', 'advent-ru.html']]) {
      for (const [mode, q] of [['спокойно', ''], ['с Sky', '&sky=now']]) {
        await send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await open(url(file, '?day=2026-12-20' + q), w, h, { wait: q ? 300 : 2000 });
        await send('Emulation.setCPUThrottlingRate', { rate: 4 });
        if (name === 'v3' && !q) await ev('Station.fire()');
        const r = await ev(METER(q ? 9000 : 6000));
        console.log(`замер x4 ${w}x${h} ${name} ${mode}: ${r.fps} кадр/с, дольше 50 мс: ${r.slow}, худший ${r.worst} мс`);
      }
    }
  }
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
}
// три пришельца на собранной странице, в том числе в крайних коробках и верхнем ряду
async function aliens() {
  const order = '[9,3,17,0,12,5,7,14,1,10,4,16,2,13,8,6,15,11]';
  for (const [w, h] of [[1440, 900], [360, 740]]) {
    await open(url('advent-ru.html', '?day=2026-12-14'), w, h);
    for (const day of [15, 17, 20, 23, 26, 29]) {
      const slot = await ev(`${order}.findIndex(g=>LANG.GIFTS[g].date==='2026-12-${day}')`);
      if (day === 20 && w === 1440) {
        const s = await ev(`new Promise(done=>{const box=document.querySelector('.box[data-slot="${slot}"]'),lid=box.querySelector('.lid'),log=[],t0=performance.now();box.click();
          const id=setInterval(()=>{const t=performance.now()-t0;log.push({t:Math.round(t),a:!!box.querySelector('.aln'),open:/scale\\(0?\\.9\\)/.test(lid.style.transform)});if(t>2800){clearInterval(id);done(log)}},25)})`);
        const opened = s.filter((x) => x.a && x.open), closing = s.filter((x) => x.a && !x.open && x.t > 1000);
        ok('крышка откинута, потом закрывается, пока пришелец ещё внутри', opened.length > 0 && closing.length > 0, `откинута ${opened.length} замеров, закрывается при пришельце ${closing.length}, с ${closing[0] && closing[0].t} мс`);
        await open(url('advent-ru.html', '?day=2026-12-14'), w, h);
      }
      await clickBox(slot);
      await sleep(900);
      const m = await ev(`(()=>{const box=document.querySelector('.box[data-slot="${slot}"]'),a=box.querySelector('.aln');if(!a)return null;const r=a.getBoundingClientRect(),svg=a.querySelector('svg').getBoundingClientRect();
        const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height*.7);return {l:Math.round(r.left),r:Math.round(r.right),t:Math.round(r.top),w:Math.round(r.width),vw:innerWidth,front:getComputedStyle(box.parentNode).zIndex}})()`);
      ok(`пришелец ${day}.12 ${w}x${h} в кадре и поверх соседей`, m && m.l >= -8 && m.r <= m.vw + 8 && m.t >= 0 && m.front === '8', JSON.stringify(m) + ' коробка ' + slot);
      await snap(`scene-alien-${w}-${day}.png`);
      await sleep(1800);
    }
  }
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-check-'));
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
    const mode = process.argv[2];
    if (!mode || mode === 'accept') await accept();
    if (!mode || mode === 'shots') await shots();
    if (!mode || mode === 'fps') await fps();
    if (!mode || mode === 'aliens') await aliens();
    console.log(`итог: ${results.filter(Boolean).length} из ${results.length}`);
  } finally {
    proc.kill();
    await sleep(600);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { /* профиль во временной папке */ }
  }
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
