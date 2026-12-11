'use strict';
// Приёмка и замеры версии 3: node v3/check.js [accept|rules|music|shots|fps|aliens]   (без аргумента всё)
const fs = require('fs');
const os = require('os');
const http = require('http');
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
  for (const [w, h] of [[1440, 900], [390, 844], [360, 740], [360, 640]]) {
    await open(url('advent-ru.html', '?day=2026-12-20'), w, h);
    const m = await ev(`(()=>{const b=[...document.querySelectorAll('.box')].map(e=>e.getBoundingClientRect());
      let over=0;for(let i=0;i<b.length;i++)for(let j=i+1;j<b.length;j++){const x=Math.min(b[i].right,b[j].right)-Math.max(b[i].left,b[j].left),y=Math.min(b[i].bottom,b[j].bottom)-Math.max(b[i].top,b[j].top);if(x>0&&y>0)over=Math.max(over,Math.min(x,y));}
      return {n:b.length,min:Math.min(...b.map(r=>Math.min(r.width,r.height))),inside:b.every(r=>r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=document.documentElement.scrollHeight),
      bottom:Math.max(...b.map(r=>r.bottom)),over,hs:document.documentElement.scrollWidth,
      hit:[...document.querySelectorAll('.box')].filter(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height*.62);return !t||t.closest('.box')!==e&&r.top+r.height*.62<innerHeight}).length}})()`);
    ok(`${w}x${h}: 18 ячеек целиком`, m.n === 18 && m.inside, `низ ${m.bottom.toFixed(0)}px`);
    ok(`${w}x${h}: зона нажатия не меньше 41px`, m.min >= 40.99, `мин ${m.min.toFixed(1)}px`);
    ok(`${w}x${h}: ячейки не накрывают друг друга`, m.over <= 6, `перекрытие зон ${m.over.toFixed(1)}px`);
    ok(`${w}x${h}: центр ячейки нажимается`, m.hit === 0, `перекрытых ${m.hit}`);
    ok(`${w}x${h}: нет горизонтальной прокрутки`, m.hs <= w, `scrollWidth ${m.hs}`);
  }
  await send('Emulation.setEmulatedMedia', { features: [] });
  const sizes = await ev(`(()=>{const o=[...document.querySelectorAll('.box[data-model]')];const w=o.map(e=>parseFloat(e.closest('.slot').style.height));return {n:o.length,hang:o.filter(e=>e.dataset.hang).length,egg:o.filter(e=>e.dataset.egg).map(e=>e.dataset.egg+':'+e.dataset.model).sort().join(),models:[...new Set(o.map(e=>e.dataset.model))],min:Math.min(...w),max:Math.max(...w)}})()`);
  ok('игрушки разных моделей и размеров', sizes.models.length >= 7, `${sizes.n} шт, моделей ${sizes.models.join(',')}`);
  ok('12 игрушек: 6 висят на ели, 6 парят; секреты в gong, sh10, sh15', sizes.n === 12 && sizes.hang === 6 && sizes.egg === '0:gong,1:sh10,2:sh15', `${sizes.n}, висят ${sizes.hang}, секреты ${sizes.egg}`);
  ok('украшений без подарка не осталось', await ev("document.querySelectorAll('.orn:not(.box)').length === 0 && document.querySelectorAll('.box').length === 18"));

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
  const tag = await ev(`(()=>{document.querySelectorAll('.box[data-model]').forEach(e=>e.click());return {tags:document.querySelectorAll('.tag,.rig [role=status]').length,text:document.querySelector('.stage').textContent.trim()}})()`);
  ok('тап по игрушке: подписи нет', tag.tags === 0 && tag.text === '', JSON.stringify(tag));
  await open(url('advent-ru.html', '?day=2026-12-20'));
  ok('aria-label ячеек берётся из TEXT', await ev("[...document.querySelectorAll('.box')].every(e=>[LANG.TEXT.boxLabel,LANG.TEXT.boxEmpty].includes(e.getAttribute('aria-label')))"));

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
  ok('открытый подарок называется по дате', await ev(`document.querySelector('.box[data-slot="${slot}"]').getAttribute('aria-label') === LANG.TEXT.giftFor.replace('{date}', '20 декабря')`));
  ok('крышка осталась открытой',await ev(`document.querySelector('.box[data-slot="${slot}"]').classList.contains('open')`));
  await open(url('advent-ru.html', '?day=2026-12-20'), 1440, 900, { clear: false });
  ok('после перезагрузки открыта только забранная коробка', JSON.stringify(await openSlots()) === JSON.stringify([slot]), JSON.stringify(await openSlots()));
  await clickBox(slot);
  await sleep(1100);
  ok('после перезагрузки пришелец не повторяется', (await dialogCode()) === 'KOSMO20');
  await open(url('advent-ru.html', '?day=2026-12-21'), 1440, 900, { clear: false });
  ok('21 декабря: забранная вчера открыта, остальные закрыты', JSON.stringify(await openSlots()) === JSON.stringify([slot]), JSON.stringify(await openSlots()));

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

  const triple = (n) => ev(`(()=>{const o=document.querySelector('.box[data-egg="${n}"]');o.click();o.click();o.click();return true})()`);
  for (const [n, code] of [[0, 'KOSMOSEC5'], [1, 'KOSMOSURPRISE'], [2, 'KOSMOLESSON']]) {
    await open(url('advent-ru.html', '?day=2026-12-19'));
    await triple(n);
    await sleep(900);
    ok(`тройной тап по висящей игрушке: секрет ${n + 1}`, (await dialogCode()) === code, await dialogCode());
  }
  await open(url('advent-ru.html', '?day=2026-12-10'));
  await triple(0);
  await sleep(900);
  ok('до начала акции секрет не открывается', (await dialogCode()) === '');
  await open(url('advent-ru.html', '?day=2026-12-19'));
  await ev(`new Promise(done=>{const o=document.querySelector('.box[data-egg="0"]');o.click();setTimeout(()=>{o.click();setTimeout(()=>{o.click();done()},800)},800)})`);
  await sleep(900);
  ok('медленные тапы секрет не открывают', (await dialogCode()) === '');
  // секрет доступен и в тот день, когда подарок этой же ячейки сегодняшний
  const eggDay = await ev(`LANG.GIFTS[${ORDER}[+document.querySelector('.box[data-egg="0"]').dataset.slot]].date`);
  await open(url('advent-ru.html', '?day=' + eggDay));
  await ev(`new Promise(done=>{const o=document.querySelector('.box[data-egg="0"]');o.click();setTimeout(()=>{o.click();setTimeout(()=>{o.click();done()},200)},200)})`);
  await sleep(1000);
  ok('в свой день тройной тап всё равно даёт секрет', (await dialogCode()) === 'KOSMOSEC5', eggDay + ' ' + await dialogCode());
  await open(url('advent-ru.html', '?day=' + eggDay));
  await ev(`document.querySelector('.box[data-egg="0"]').click()`);
  await sleep(1200);
  ok('в свой день один тап открывает подарок дня', (await dialogCode()) === 'KOSMO' + eggDay.slice(8), eggDay + ' ' + await dialogCode());

  // пришелец занимает только свою ячейку
  await open(url('advent-ru.html', '?day=2026-12-19'));
  const busyAlien = await slotOfDay(23), busyOther = await slotOfDay(19);
  await clickBox(busyAlien);
  await sleep(400);
  ok('пришелец в одной ячейке идёт', await ev(`!!document.querySelector('.box[data-slot="${busyAlien}"] .aln')`));
  await ev(SPY);
  ok('повторный тап по той же ячейке игнорируется', (await heard(`document.querySelector('.box[data-slot="${busyAlien}"]').click()`)).length === 0);
  await clickBox(busyOther);
  await sleep(1000);
  ok('во время пришельца другая ячейка срабатывает', (await dialogCode()) === 'KOSMO19', await dialogCode());
  await open(url('advent-ru.html', '?day=2026-12-19'));
  await clickBox(busyAlien);
  await clickBox(await slotOfDay(26));
  await sleep(500);
  ok('два пришельца идут одновременно', (await ev("document.querySelectorAll('.box .aln').length")) === 2);
  await sleep(2600);
  ok('оба убрались, ячейки свободны', (await ev("document.querySelectorAll('.box .aln').length")) === 0 && (await ev("[...document.querySelectorAll('.slot')].every(s=>!s.style.zIndex)")));

  ok('клавиатура: все ячейки это кнопки', await ev("[...document.querySelectorAll('.box')].every(e=>e.tagName==='BUTTON'&&e.tabIndex===0&&e.getAttribute('aria-label'))"));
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

const ORDER = '[9,3,17,0,12,5,7,14,1,10,4,16,2,13,8,6,15,11]';
const SCALE = [196, 220, 233.08, 261.63, 293.66, 311.13, 349.23, 392, 440, 466.16, 523.25, 587.33, 622.25, 698.46, 783.99];
const openSlots = () => ev("[...document.querySelectorAll('.box.open')].map(e=>e.dataset.slot)");
const slotOfDay = (day) => ev(`${ORDER}.findIndex(g=>LANG.GIFTS[g].date==='2026-12-${day}')`);
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, ...extra });
async function realClick(selector) { // настоящее нажатие мышью: для браузера это жест пользователя
  const p = typeof selector === 'string' ? await ev(`(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`) : selector;
  await mouse('mouseMoved', p[0], p[1]);
  await mouse('mousePressed', p[0], p[1], { button: 'left', clickCount: 1 });
  await mouse('mouseReleased', p[0], p[1], { button: 'left', clickCount: 1 });
}
const calm = (on) => send('Emulation.setEmulatedMedia', { features: on ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : [] });
// запись частот: первая доля каждой ноты стартует с частоты * 1.012
const SPY = `window.__f=[];(()=>{const p=AudioParam.prototype,f=p.setValueAtTime;p.setValueAtTime=function(v,t){const i=${JSON.stringify(SCALE)}.findIndex(n=>Math.abs(v-n*1.012)<.05);if(i>=0)__f.push(i);return f.call(this,v,t)}})()`;
const heard = (expr) => ev(`(()=>{__f.length=0;${expr};return __f.slice()})()`);

async function rules() {
  errors = [];
  // интервалы фоновых объектов читаются из собранной страницы
  const built = fs.readFileSync(path.join(ROOT, 'mockup', 'advent-ru.html'), 'utf8');
  ok('корабль-пасхалка: первый через 15 с, пауза 30-60 с', built.includes('param ? 100 : 15000)') && built.includes('setTimeout(next, rnd(30000, 60000))'));
  ok('падающие звёзды: первая через 4-6 с, потом раз в 8-15 с', built.includes(': 4000 + Math.random() * 2000)') && built.includes(': 8000 + Math.random() * 7000)'));
  ok('спутник: цикл 100 с, пролёт 30 с', built.includes('((t + 7000) % 100000) / 30000'));
  // 1. ёлка не реагирует на курсор и наклон телефона
  await open(url('advent-ru.html', '?day=2026-12-20'));
  await ev("window.__p=[];(()=>{const f=Space.frame;Space.frame=function(t,x,y){__p.push([x,y]);return f.apply(this,arguments)}})()");
  for (const [x, y] of [[5, 5], [1430, 890], [5, 890], [1430, 5]]) { await mouse('mouseMoved', x, y); await sleep(250); }
  await ev("window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{beta:80,gamma:25}))");
  await sleep(300);
  const par = await ev('({n:__p.length,moved:__p.filter(a=>a[0]||a[1]).length})');
  ok('курсор и гироскоп не сдвигают сцену', par.n > 5 && par.moved === 0, JSON.stringify(par));
  await calm(true);
  await open(url('advent-ru.html', '?day=2026-12-20'));
  const RECTS = "JSON.stringify([Station.rig().style.transform,...[...document.querySelectorAll('.box .body,.box .lid,.slot,.star')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height]})])";
  await mouse('mouseMoved', 5, 5);
  const before = await ev(RECTS);
  let moved = 0, hovered = 0;
  for (const sel of ['.box[data-slot="3"]', '.box[data-slot="9"]', '.box[data-slot="13"]', '.star']) {
    const p = await ev(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height*.6]})()`);
    await mouse('mouseMoved', p[0], p[1]); await sleep(300);
    hovered += await ev(`document.querySelector('${sel}').matches(':hover')`) ? 1 : 0;
    if ((await ev(RECTS)) !== before) moved++;
  }
  ok('наведение мыши ничего на ели не двигает', moved === 0 && hovered === 4, `сдвигов ${moved}, под курсором ${hovered} из 4`);

  // 5. пятнадцать нот соль минора
  ok('звукоряд: 15 нот соль минора от G3 до G5', JSON.stringify(await ev('Advent.scale')) === JSON.stringify(SCALE));
  const items = await ev("[...document.querySelectorAll('.box')].map(e=>{const r=e.getBoundingClientRect();return {n:+e.dataset.note,x:r.left+r.width/2,y:r.top+r.height/2}})");
  const distinct = new Set(items.map((i) => i.n));
  ok('у открывающихся предметов 15 разных нот', distinct.size === 15, `разных ${distinct.size} на ${items.length}`);
  const same = items.filter((a) => items.filter((b) => b !== a).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)).slice(0, 2).some((b) => b.n === a.n));
  ok('соседние предметы звучат по-разному', same.length === 0, `совпадений ${same.length}`);
  await calm(false);
  await open(url('advent-ru.html', '?day=2026-12-10'));
  await ev("localStorage.setItem('kosmo-advent-music','0')");
  await open(url('advent-ru.html', '?day=2026-12-10'), 1440, 900, { clear: false });
  await ev(SPY);
  const wrong = [], played = new Set();
  const quiet = await ev(`[...Array(18).keys()].filter(i=>![15,17,20,23,26,29].includes(+LANG.GIFTS[${ORDER}[i]].date.slice(8)))`);
  const targets = quiet.map((i) => `.box[data-slot="${i}"]`);
  for (const sel of targets) {
    const want = await ev(`+document.querySelector('${sel}').dataset.note`);
    const got = await heard(`const e=document.querySelector('${sel}');e.click();e.click()`);
    if (got.length !== 2 || got.some((g) => g !== want)) wrong.push(`${sel}: ждали ${want}, звучало ${got}`);
    got.forEach((g) => played.add(g));
  }
  ok('нажатие звучит своей постоянной нотой', wrong.length === 0, wrong.slice(0, 3).join('; ') || `${targets.length} предметов, разных нот ${played.size}`);

  // ноты предметов и арпеджио не идут в эхо
  await ev("window.__echo=0;(()=>{const c=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d){if(d instanceof DelayNode)__echo++;return c.apply(this,arguments)}})()");
  await ev(`document.querySelector('${targets[0]}').click();document.querySelector('${targets[1]}').click();document.querySelector('.star').click()`);
  ok('ноты ячеек и звезды без эха', (await ev('__echo')) === 0 && (await ev('__f.length')) > 0, `подключений к эху ${await ev('__echo')}`);

  // 2. всё закрыто, пока подарок не забран
  for (const day of ['2026-12-10', '2026-12-14', '2026-12-20', '2027-01-05']) {
    await open(url('advent-ru.html', '?day=' + day));
    const c = await ev("({open:document.querySelectorAll('.box.open').length,lids:[...document.querySelectorAll('.box .lid')].filter(l=>l.style.transform||(!l.getAnimations().length&&getComputedStyle(l).transform!=='none')).length})"); // подглядывание чудика не в счёт
    ok(`${day}: все крышки закрыты`, c.open === 0 && c.lids === 0, JSON.stringify(c));
  }
  await open(url('advent-ru.html', '?day=2026-12-20'));
  const mark = await ev("(()=>{const b=document.querySelector('.box.today');return {text:b.textContent.trim(),glow:getComputedStyle(b.querySelector('.hop')).filter,spark:getComputedStyle(b.querySelector('.spark')).display,sway:getComputedStyle(b.querySelector('.bx')).animationName}})()");
  ok('сегодняшняя: только искры и покачивание, без даты и свечения', mark.text === '' && mark.glow === 'none' && mark.spark === 'block' && mark.sway === 'wobble', JSON.stringify(mark));

  // 3. чудик подглядывает только из коробок, где он сидит
  await open(url('advent-ru.html', '?day=2026-12-14'));
  const days = await ev(`[...document.querySelectorAll('.box.haunted')].map(e=>+LANG.GIFTS[${ORDER}[e.dataset.slot]].date.slice(8)).sort((a,b)=>a-b).join()`);
  ok('шевелятся только коробки с чудиком', days === '15,17,20,23,26,29', days);
  const auto = await ev(`new Promise(done=>{const seen=new Set(),other=[];let most=0;const t0=performance.now(),id=setInterval(()=>{let now=0;document.querySelectorAll('.box').forEach(b=>{if(+getComputedStyle(b.querySelector('.peek')).opacity>.5){now++;seen.add(b.dataset.slot);if(!b.classList.contains('haunted'))other.push(b.dataset.slot)}});most=Math.max(most,now);if(performance.now()-t0>11000){clearInterval(id);done({seen:seen.size,other:other.length,most})}},60)})`);
  ok('за 11 с подглядывают сами и по одному', auto.seen >= 4 && auto.other === 0 && auto.most === 1, JSON.stringify(auto));
  // 20 с наблюдения: сколько длятся глаза, сколько их разом и что остаётся в покое
  const watch = await ev(`new Promise(done=>{const boxes=[...document.querySelectorAll('.box')],since=new Map(),t0=performance.now();let most=0,longest=0,quiet=0,n=0,dirty=0;
    const id=setInterval(()=>{const t=performance.now();let now=0;boxes.forEach(b=>{const eye=b.querySelector('.peek'),lid=b.querySelector('.lid'),o=+getComputedStyle(eye).opacity;
      if(o>0){now++;if(!since.has(b))since.set(b,t)}else if(since.has(b)){longest=Math.max(longest,t-since.get(b));since.delete(b)}
      if(!lid.getAnimations().length&&(o>0||getComputedStyle(lid).transform!=='none'))dirty++});
      most=Math.max(most,now);n++;if(!now)quiet++;if(t-t0>20000){clearInterval(id);done({most,longest:Math.round(longest),quiet:Math.round(quiet/n*100),dirty})}},40)})`);
  ok('глаза не дольше 1 с, не больше одного разом, в покое щелей нет', watch.most === 1 && watch.longest > 200 && watch.longest <= 1000 && watch.dirty === 0 && watch.quiet >= 50, `разом ${watch.most}, дольше всего ${watch.longest} мс, без глаз ${watch.quiet}% времени, в покое со щелью ${watch.dirty}`);
  const s15 = await slotOfDay(15);
  const pk = await ev(`new Promise(done=>{const b=document.querySelector('.box[data-slot="${s15}"]'),lid=b.querySelector('.lid'),eye=b.querySelector('.peek'),y=()=>{const m=getComputedStyle(lid).transform;return m==='none'?0:new DOMMatrix(m).m42},o=()=>+getComputedStyle(eye).opacity;
    document.querySelectorAll('.box').forEach(x=>Station.haunt(+x.dataset.slot,false));Station.peek(${s15});setTimeout(()=>{const mid={y:y(),o:o()};setTimeout(()=>done({mid,end:{y:y(),o:o()}}),800)},500)})`);
  ok('крышка приподнялась на щёлочку, глаза видны, потом захлопнулась', pk.mid.y <= -4 && pk.mid.o > .9 && Math.abs(pk.end.y) < .5 && pk.end.o === 0, JSON.stringify(pk));
  await open(url('advent-ru.html', '?day=2026-12-20'));
  const s20 = await slotOfDay(20);
  await clickBox(s20);
  await sleep(2800);
  ok('чудик выскочил: сегодняшняя коробка больше не подглядывает', await ev(`!document.querySelector('.box[data-slot="${s20}"]').classList.contains('haunted')`));
  await calm(true);
  await open(url('advent-ru.html', '?day=2026-12-14'));
  ok('reduced-motion: коробки не подглядывают', await ev(`Station.peek(${await slotOfDay(15)}) === false`));
  await calm(false);

  // 4. звезда
  for (const [w, h] of [[1440, 900], [360, 740]]) {
    await open(url('advent-ru.html', '?day=2026-12-20'), w, h);
    const st = await ev(`(()=>{const s=document.querySelector('.star').getBoundingClientRect();const hit=[...document.querySelectorAll('.box')].filter(e=>{const r=e.getBoundingClientRect();return r.left<s.right&&r.right>s.left&&r.top<s.bottom&&r.bottom>s.top}).length;
      return {w:Math.round(s.width),hit,top:document.elementFromPoint(s.left+s.width/2,s.top+s.height/2).className}})()`);
    ok(`${w}x${h}: звезда нажимается и не накрывает подарки`, st.w >= 40 && st.hit === 0 && st.top === 'star', JSON.stringify(st));
  }
  await ev(SPY);
  const arp = await heard("document.querySelector('.star').click()");
  ok('звезда: арпеджио', arp.length >= 6, arp.join());
  await sleep(500);
  ok('звезда: волна расходится', (await ev("document.querySelectorAll('.fx').length")) >= 3);
  ok('правила без ошибок в консоли', errors.length === 0, errors.join(' | '));
}

// 6. фоновая музыка из файла mockup/music.m4a: с диска и по http
async function music() {
  // свой сервер: delay задерживает файл музыки, gone отдаёт на него 404
  const net = { delay: 0, gone: false };
  const srv = http.createServer((q, res) => {
    const name = path.basename(new URL(q.url, 'http://x').pathname);
    const isMusic = name === 'music.m4a';
    setTimeout(() => fs.readFile(path.join(ROOT, 'mockup', name), (e, d) => {
      if (e || (isMusic && net.gone)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': isMusic ? 'audio/mp4' : 'text/html; charset=utf-8', 'content-length': d.length, 'cache-control': 'no-store' });
      res.end(d);
    }), isMusic ? net.delay : 0);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const page = `http://localhost:${srv.address().port}/advent-ru.html?day=2026-12-20`;
  const state = () => ev('Advent.music()');
  const until = async (test, ms = 15000) => { for (let t = 0; t < ms; t += 250) { if (test(await state())) return true; await sleep(250); } return false; };
  const fileOnly = (s) => s.playing && !s.melody && s.time > 0;
  const stored = () => ev("localStorage.getItem('kosmo-advent-music')");
  const hide = (h) => ev(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>${h}});document.dispatchEvent(new Event('visibilitychange'))`);
  try {
    for (const [where, address] of [['file://', url('advent-ru.html', '?day=2026-12-20')], ['http', page]]) {
      await open(address);
      const m0 = await state();
      ok(`${where}: music.m4a, до касания тишина и файл не грузится`, m0.file === 'music.m4a' && !m0.on && !m0.playing && !m0.loaded && !m0.melody, JSON.stringify(m0));
      await realClick([20, 600]);
      ok(`${where}: первое нажатие по странице включает`, (await state()).on);
      ok(`${where}: файл заиграл по кругу, своя мелодия молчит`, await until(fileOnly) && (await state()).loop, JSON.stringify(await state()));
      const t1 = (await state()).time;
      await sleep(1500);
      const t2 = (await state()).time;
      ok(`${where}: звук идёт (currentTime растёт)`, t2 > t1 + .5, `${t1.toFixed(2)} -> ${t2.toFixed(2)}`);
      await ev(SPY);
      ok(`${where}: ноты предметов звучат и при музыке из файла`, (await heard(`document.querySelector('.box[data-slot="13"]').click()`)).length === 1);
      await hide(true);
      await sleep(800);
      const h = await state();
      ok(`${where}: свёрнутая вкладка молчит`, h.on && !h.playing && !h.melody, JSON.stringify(h));
      await hide(false);
      ok(`${where}: вкладка вернулась: файл играет дальше`, await until(fileOnly));
      await realClick('#music');
      await sleep(500);
      const off = await state();
      await sleep(700);
      ok(`${where}: кнопка выключает, выбор записан`, !off.on && !off.playing && !off.melody && (await state()).time === off.time && (await stored()) === '0', JSON.stringify(off));
      await open(address, 1440, 900, { clear: false });
      await realClick([20, 600]);
      await sleep(800);
      ok(`${where}: выключенная сама не включается после перезагрузки`, !(await state()).on && !(await state()).playing);
      await realClick('#music');
      ok(`${where}: кнопка включает обратно`, (await state()).on && (await stored()) === '1' && await until(fileOnly));
      await open(address);
      await realClick('#music');
      ok(`${where}: первое нажатие сразу по кнопке включает, а не выключает`, (await state()).on && await until(fileOnly));
    }
    for (const [w, h] of [[1440, 900], [390, 844], [360, 640]]) {
      await open(page, w, h);
      for (const on of [false, true]) {
        if (on) { await realClick('#music'); await sleep(300); }
        const b = await ev(`(()=>{const m=document.querySelector('#music'),r=m.getBoundingClientRect(),t=document.querySelector('#musicTxt').getBoundingClientRect(),vis=e=>getComputedStyle(e).display!=='none';
          return {w:r.width,h:r.height,text:Math.max(t.width,t.height),eq:vis(m.querySelector('.m-eq')),slash:vis(m.querySelector('.slash')),aria:m.getAttribute('aria-label'),pressed:m.getAttribute('aria-pressed')}})()`);
        ok(`${w}x${h}: кнопка музыки 44x44, только значок, ${on ? 'нота целая' : 'нота перечёркнута'}`, b.w === 44 && b.h === 44 && b.text <= 1 && !b.eq && b.slash === !on && !!b.aria && b.pressed === String(on), JSON.stringify(b));
      }
    }
    await noFile(page, net, state, until, fileOnly);
  } finally {
    srv.closeAllConnections();
    srv.close();
  }
}

// файл не загрузился или грузится долго: играет своя мелодия, но не вместе с файлом
async function noFile(page, net, state, until, fileOnly) {
  const click = async () => { await open(page); await ev(SPY); await realClick([20, 600]); };

  net.gone = true;
  await click();
  ok('файла нет: своя мелодия сразу', await until((s) => s.failed && s.melody && !s.playing, 2000) && (await ev('__f.length')) > 0, JSON.stringify(await state()));
  await realClick('#music');
  await sleep(500);
  const n = await ev('__f.length');
  await sleep(1500);
  ok('кнопка выключает свою мелодию', !(await state()).on && !(await state()).melody && (await ev('__f.length')) === n);
  await realClick('#music');
  await sleep(500);
  ok('кнопка снова включает: мелодия вернулась', (await state()).on && (await state()).melody);
  net.gone = false;

  net.delay = 7000;
  await click();
  await ev('window.__both=0;setInterval(()=>{const m=Advent.music();if(m.playing&&m.melody)__both++},20)');
  await sleep(2500);
  ok('файл грузится: первые секунды ждём его', (await state()).on && !(await state()).melody && !(await state()).playing);
  await sleep(2500);
  const slow = await state();
  ok('файл грузится дольше 4 с: пока играет своя мелодия', slow.melody && !slow.playing && !slow.failed && (await ev('__f.length')) > 0, JSON.stringify(slow));
  ok('файл догрузился: мелодия замолкает, вместе не звучали', await until(fileOnly) && (await ev('__both')) === 0, JSON.stringify(await state()));

  net.delay = 3000;
  await click();
  await sleep(500);
  await realClick('#music');
  await sleep(5000);
  const quit = await state();
  ok('выключили, пока файл грузился: тишина и после загрузки', !quit.on && !quit.playing && !quit.melody && !quit.failed, JSON.stringify(quit));
  net.delay = 0;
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
    if (!mode || mode === 'rules') await rules();
    if (!mode || mode === 'music') await music();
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
