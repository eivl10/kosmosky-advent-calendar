/* Игра, тексты, звук, окно подарка, общий цикл кадров. */
(function () {
'use strict';

/* Код ролика YouTube (11 символов из адреса после v=). Пусто: играет встроенная мелодия. Для рамки на Vigbo нужно allow="autoplay" у iframe. */
var MUSIC_YOUTUBE_ID = 'waa9jgYRH3Y';

var L = window.LANG, TEXT = L.TEXT, GIFTS = L.GIFTS, EGGS = L.EGGS;
var ASSETS = window.ASSETS || { orn: {}, sky: {} };
/* Какая коробка (слева направо, сверху вниз) прячет какой подарок из списка GIFTS (номер с нуля). Порядок фиксированный. */
var SLOT_GIFT = [9,3,17,0,12,5, 7,14,1,10,4,16, 2,13,8,6,15,11];
/* Дни декабря, в коробках которых живёт пришелец. */
var ALIEN_DAYS = [15, 17, 20, 23, 26, 29];
/* Звукоряд: натуральный соль минор, 15 нот от G3 до G5. */
var SCALE = [196.00,220.00,233.08,261.63,293.66,311.13,349.23,392.00,440.00,466.16,523.25,587.33,622.25,698.46,783.99];
var BASS = [98.00, 77.78, 87.31, 73.42];
/* Постоянная нота каждой коробки и открывающейся игрушки: слоты 0-5 на ветках, 6-17 под елью. Соседи не совпадают. */
var SLOT_NOTE = [11,12,14,7,9,13, 4,6,2,0,3,1, 10,8,5,2,0,4];
/* арпеджио: открытый подарок, секретный приз, звезда */
var ARP_OPEN = [0,2,4,7,9,11,14], ARP_EGG = [4,7,9,11,14], ARP_STAR = [0,4,7,9,11,14,11,14];

var RM = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function $(id) { return document.getElementById(id); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function rnd(a, b) { return a + Math.random() * (b - a); }

/* Дата: часы посетителя; ?day=ГГГГ-ММ-ДД подменяет её для проверки. */
var fm = /[?&]day=(\d{4}-\d{2}-\d{2})(?:[&#]|$)/.exec(location.search);
var FORCED = (fm && !isNaN(Date.parse(fm[1]))) ? fm[1] : null;
var SKY_NOW = /[?&]sky=now(?:[&#]|$)/.test(location.search);
function todayKey() {
  if (FORCED) return FORCED;
  var d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
var dates = GIFTS.map(function (g) { return g.date; }).sort();
var FIRST = dates[0], LAST = dates[dates.length - 1];
function phase(key) { return key < FIRST ? 'before' : (key > LAST ? 'after' : 'active'); }
function dateLabel(iso) { return TEXT.dateFmt.replace('{d}', +iso.slice(8, 10)).replace('{m}', TEXT.months[+iso.slice(5, 7) - 1]); }
function tpl(s, date) { return s.replace('{date}', date); }

var shownKey = null, cur = null, lastFocus = null, toastT = null, busy = false, flashed = false, tap = { i: -1, n: 0, t: 0 };

/* ---------- звук ---------- */
var AC = null, master = null, echo = null, sfxBus = null, musicBus = null, noiseBuf = null, musicOn = false, mTimer = null, mNext = 0, mStep = 0, mIdx = 7;
function audio() {
  if (AC) return AC;
  var C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  try { AC = new C(); } catch (e) { AC = null; return null; }
  var comp = AC.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4;
  master = AC.createGain(); master.gain.value = .7;
  master.connect(comp); comp.connect(AC.destination);
  echo = AC.createDelay(2); echo.delayTime.value = .46;
  var lp = AC.createBiquadFilter(), fb = AC.createGain(), wet = AC.createGain();
  lp.type = 'lowpass'; lp.frequency.value = 2100; fb.gain.value = .4; wet.gain.value = .55;
  echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(master);
  sfxBus = AC.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
  musicBus = AC.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
  var nb = AC.createBuffer(1, Math.floor(AC.sampleRate * .06), AC.sampleRate), data = nb.getChannelData(0);
  for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  noiseBuf = nb;
  return AC;
}
/* Одна нота: мягкий удар по язычку, затухание около 2,6 с. */
function pluck(freq, t, vel, dest, send, deep) {
  if (!AC) return;
  var out = AC.createGain();
  out.connect(dest);
  if (send) { var sg = AC.createGain(); sg.gain.value = send; out.connect(sg); sg.connect(echo); }
  var parts = deep ? [[1, 1, 3.4], [2.0, .22, 1.6]] : [[1, 1, 2.7], [2.01, .3, 1.5], [3.03, .1, .8], [4.2, .035, .4]];
  parts.forEach(function (p) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * p[0] * 1.012, t);
    o.frequency.exponentialRampToValueAtTime(freq * p[0], t + .06);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(vel * p[1], t + .005);
    g.gain.exponentialRampToValueAtTime(.0001, t + p[2]);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + p[2] + .05);
  });
  if (!deep && noiseBuf) {
    var ns = AC.createBufferSource(), bp = AC.createBiquadFilter(), ng = AC.createGain();
    ns.buffer = noiseBuf; bp.type = 'bandpass'; bp.frequency.value = Math.min(5000, freq * 4); bp.Q.value = 1.1;
    ng.gain.value = vel * .35;
    ns.connect(bp); bp.connect(ng); ng.connect(out); ns.start(t);
  }
}
function playIndex(i) {
  if (!audio()) return;
  if (AC.state !== 'running') AC.resume();
  i = Math.max(0, Math.min(SCALE.length - 1, i));
  pluck(SCALE[i], AC.currentTime + .005, .34, sfxBus, .3);
}
/* для Sky: x в координатах сцены 760, слева ниже, справа выше */
function playNote(x) { playIndex(Math.floor((x - 60) / 640 * SCALE.length) + (Math.random() < .35 ? (Math.random() < .5 ? -1 : 1) : 0)); }
function playArp(seq) {
  if (!audio()) return;
  if (AC.state !== 'running') AC.resume();
  var t = AC.currentTime + .01;
  seq.forEach(function (n, k) { pluck(SCALE[n], t + k * .13, .26, sfxBus, .35); });
}
var STEP = .74;
function musicTick() {
  if (!musicOn || !AC) return;
  while (mNext < AC.currentTime + 1.6) {
    var t = mNext;
    if (mStep % 8 === 0) pluck(BASS[(mStep / 8 | 0) % BASS.length], t, .2, musicBus, .25, true);
    if (Math.random() < .64) {
      mIdx = Math.max(0, Math.min(SCALE.length - 1, mIdx + [-2, -1, -1, 0, 1, 1, 2][Math.random() * 7 | 0]));
      pluck(SCALE[mIdx], t + Math.random() * .03, .13 + Math.random() * .06, musicBus, .65);
      if (Math.random() < .2) pluck(SCALE[Math.min(SCALE.length - 1, mIdx + 2)], t + STEP * .5, .08, musicBus, .65);
    }
    mNext += STEP; mStep++;
  }
}
/* YouTube встраивается только по http и https; открытая с диска страница играет свою мелодию. */
var YT_ON = !!MUSIC_YOUTUBE_ID && /^https?:$/.test(location.protocol);
var yt = null, ytReady = false, ytPlaying = false, ytStarted = false, ytWant = false, ytFailed = false, fallbackT = null;
var FALLBACK_MS = 4000; /* ролик не заиграл за это время: звучит своя мелодия (YouTube открывается не везде) */
/* плеер создаётся заранее: на iPhone playVideo должен прозвучать внутри самого касания */
function ytLoad() {
  var box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;left:-300px;top:0;width:200px;height:200px;opacity:0;pointer-events:none';
  var inner = document.createElement('div'); inner.id = 'ytplayer'; box.appendChild(inner); document.body.appendChild(box);
  window.onYouTubeIframeAPIReady = function () {
    yt = new window.YT.Player('ytplayer', {
      width: '200', height: '200', videoId: MUSIC_YOUTUBE_ID,
      playerVars: { autoplay: 0, controls: 0, loop: 1, playlist: MUSIC_YOUTUBE_ID, playsinline: 1, rel: 0 },
      events: {
        onReady: function (e) { ytReady = true; e.target.getIframe().tabIndex = -1; e.target.setVolume(55); if (ytWant) e.target.playVideo(); },
        onStateChange: function (e) {
          ytPlaying = e.data === 1;
          if (ytPlaying) {
            ytStarted = true; ytFailed = false; clearTimeout(fallbackT);
            if (ytWant) melody(false); else e.target.pauseVideo(); /* ролик пошёл: своя мелодия замолкает */
          }
          if (e.data === 0 && ytWant) { e.target.seekTo(0); e.target.playVideo(); } /* по кругу */
        },
        onError: function () { ytFailed = true; ytPlaying = false; clearTimeout(fallbackT); if (musicOn) melody(true); }
      }
    });
  };
  var sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc);
}
function ytToggle(on) {
  ytWant = on;
  if (!ytReady) return; /* плеер ещё грузится: onReady посмотрит на ytWant */
  if (on) yt.playVideo(); else yt.pauseVideo();
}
function setMusic(on) {
  musicOn = on;
  $('music').setAttribute('aria-pressed', on ? 'true' : 'false');
  $('musicTxt').textContent = on ? TEXT.musicOn : TEXT.musicOff;
  if (!YT_ON) { melody(on); return; }
  clearTimeout(fallbackT);
  ytToggle(on);
  if (!on) { melody(false); return; }
  if (audio() && AC.state !== 'running') AC.resume(); /* звук отпирается внутри жеста, мелодия может понадобиться позже */
  if (ytFailed) melody(true);
  else if (!ytPlaying) fallbackT = setTimeout(function () { if (musicOn && !ytPlaying) melody(true); }, FALLBACK_MS);
}
/* своя мелодия соль минор */
function melody(on) {
  if (on ? !!mTimer : !mTimer) return;
  if (!audio()) return;
  var now = AC.currentTime;
  if (on) {
    if (AC.state !== 'running') AC.resume();
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(1, now, .4);
    mNext = now + .15; mStep = 0;
    mTimer = setInterval(musicTick, 300); musicTick();
  } else {
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(0, now, .35);
    clearInterval(mTimer); mTimer = null;
  }
}
/* музыка начинается с первого касания, клика или Enter по странице: без жеста браузер звук не даёт */
var GESTURES = ['click', 'touchend', 'keydown'];
function musicLive() { return YT_ON ? ytStarted : !!AC && AC.state === 'running'; }
function dropGesture() { GESTURES.forEach(function (n) { document.removeEventListener(n, firstGesture, true); }); }
function firstGesture(e) {
  if (e.target && e.target.closest && e.target.closest('#music')) return; /* кнопка решает сама */
  if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
  if (musicLive()) { dropGesture(); return; }
  if (!musicOn) setMusic(true);
  else {
    if (YT_ON) ytToggle(true); /* не заиграло с первого раза: пробуем внутри следующего касания */
    if (AC && AC.state !== 'running') AC.resume();
  }
}
function musicButton() { /* выключает и ролик, и свою мелодию */
  dropGesture();
  setMusic(!musicOn);
  store('kosmo-advent-music', musicOn ? '1' : '0');
}

/* ---------- состояние страницы ---------- */
function store(key, val) {
  try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) {}
  return null;
}
var memAlien = null;
function alienSeen(key) { return memAlien === key || store('kosmo-advent-alien') === key; }
function firstVisit() {
  if (store('kosmo-advent-seen')) return false;
  store('kosmo-advent-seen', '1');
  return true;
}
var showHint = firstVisit();
/* забранные подарки: открыты только их коробки, и это переживает перезагрузку */
var takenMem = {};
function takenList() {
  try { var a = JSON.parse(store('kosmo-advent-taken') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function isTaken(date) { return !!takenMem[date] || takenList().indexOf(date) >= 0; }
function markTaken(date) {
  takenMem[date] = true;
  var a = takenList();
  if (a.indexOf(date) < 0) { a.push(date); store('kosmo-advent-taken', JSON.stringify(a)); }
}
function renderText() {
  var key = todayKey(), ph = phase(key), lead, sub;
  if (ph === 'before') { lead = tpl(TEXT.leadBefore, dateLabel(FIRST)); sub = TEXT.subBefore; }
  else if (ph === 'after') { lead = TEXT.leadAfter; sub = tpl(TEXT.subAfter, dateLabel(LAST)); }
  else { lead = TEXT.leadActive; sub = tpl(TEXT.subActive, dateLabel(key)); }
  document.title = TEXT.pageTitle;
  $('title').textContent = TEXT.pageTitle;
  $('lead').textContent = lead;
  $('sub').textContent = sub;
  $('hint').textContent = TEXT.hint;
  $('hint').hidden = !(showHint && ph === 'active');
  $('foot').textContent = TEXT.foot;
  $('dbg').textContent = tpl(TEXT.dbg, FORCED || '');
  $('dbg').hidden = !FORCED;
  $('scene').setAttribute('aria-label', TEXT.sceneLabel);
  $('music').setAttribute('aria-label', TEXT.musicAria);
  $('musicTxt').textContent = musicOn ? TEXT.musicOn : TEXT.musicOff;
}
function boxState(i) {
  var key = todayKey(), ph = phase(key), g = GIFTS[SLOT_GIFT[i]];
  if (g.date <= key && isTaken(g.date)) return 'opened';
  if (ph === 'before') return 'future';
  if (ph === 'after') return 'past';
  return g.date < key ? 'past' : (g.date > key ? 'future' : 'today');
}
function renderBoxes() {
  for (var i = 0; i < SLOT_GIFT.length; i++) {
    var st = boxState(i), g = GIFTS[SLOT_GIFT[i]], alien = alienVariant(g) >= 0, gone = st === 'today' && alienSeen(todayKey());
    Station.setBox(i, st, st === 'past' ? TEXT.boxEmpty : TEXT.boxLabel);
    if (alien && gone) Station.box(i).el.classList.add('waiting');
    Station.haunt(i, alien && st !== 'opened' && !gone); /* чудик подглядывает, пока сидит внутри */
  }
}
function refresh() { shownKey = todayKey(); renderText(); renderBoxes(); }

function toast(msg) {
  var el = $('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(function () { el.classList.remove('show'); }, 2800);
}

/* ---------- окно подарка ---------- */
function openDialog(label, item) {
  lastFocus = document.activeElement;
  cur = item;
  $('dLabel').textContent = label;
  $('dTitle').textContent = item.title;
  $('dDesc').textContent = item.desc;
  $('dCodeLabel').textContent = TEXT.codeLabel;
  $('dCode').textContent = item.code;
  $('dCopy').textContent = TEXT.copy;
  $('dMsg').textContent = '';
  $('dShop').textContent = TEXT.shop;
  $('dShop').href = L.SHOP_URL;
  $('dClose').textContent = TEXT.close;
  $('overlay').hidden = false;
  $('dCopy').focus();
}
function closeDialog() {
  $('overlay').hidden = true;
  if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
}
function selectCode() {
  var r = document.createRange(); r.selectNodeContents($('dCode'));
  var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
}
function legacyCopy(t) {
  var ta = document.createElement('textarea'), ok = false;
  ta.value = t; ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
  try { ok = document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
  return ok;
}
var copyT = null;
function copyDone(ok) {
  var btn = $('dCopy');
  clearTimeout(copyT);
  if (ok) {
    btn.textContent = TEXT.copied; $('dMsg').textContent = '';
    copyT = setTimeout(function () { btn.textContent = TEXT.copy; }, 2000);
  } else {
    $('dMsg').textContent = TEXT.copyFail; selectCode();
  }
}
function copyCode() {
  if (!cur) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(cur.code).then(function () { copyDone(true); }, function () { copyDone(legacyCopy(cur.code)); });
  } else copyDone(legacyCopy(cur.code));
}

/* ---------- коробки и пришельцы ---------- */
function alienVariant(g) { var n = ALIEN_DAYS.indexOf(+g.date.slice(8, 10)); return n < 0 ? -1 : n % 3; }
function showGift(g) { openDialog(tpl(TEXT.giftFor, dateLabel(g.date)), g); }
function maybeFlash() {
  if (flashed || RM || Math.random() > .4) return;
  flashed = true;
  var f = $('flash');
  $('flashText').textContent = TEXT.alienFlash;
  f.hidden = false;
  setTimeout(function () { f.hidden = true; }, 1850);
}
function popAlien(i, variant, done) {
  var node = Station.box(i).el, finished = false;
  busy = true;
  Station.calm(i);
  Station.popLid(i, true);
  var closeT = null;
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(closeT);
    Station.popLid(i, false);
    busy = false;
    done();
    maybeFlash();
  }
  setTimeout(function () {
    var p = null;
    try { if (window.Alien) p = window.Alien.pop(node, { variant: variant, reducedMotion: RM }); } catch (e) { p = null; }
    /* крышка закрывается чуть раньше конца: пришелец будто утягивает её за собой */
    if (p && !RM) closeT = setTimeout(function () { Station.closeLid(i); }, (window.Alien.DURATION || 2050) - 200);
    if (p && p.then) { p.then(finish, finish); setTimeout(finish, 4500); }
    else setTimeout(finish, 1800);
  }, RM ? 0 : 160);
}
function onBox(i) {
  if (busy) return;
  var key = todayKey(), ph = phase(key), g = GIFTS[SLOT_GIFT[i]], b = Station.box(i);
  var variant = alienVariant(g), isToday = ph === 'active' && g.date === key, isOpen = b.el.classList.contains('open');
  function usual() {
    if (ph === 'before') { Station.shake(i); toast(tpl(TEXT.toastBefore, dateLabel(FIRST))); return; }
    if (ph === 'after') { toast(TEXT.toastAfter); return; }
    if (g.date < key) { toast(TEXT.toastPast); return; }
    Station.shake(i); toast(tpl(TEXT.toastFuture, dateLabel(g.date)));
  }
  Station.calm(i);
  playIndex(SLOT_NOTE[i]);
  if (variant >= 0 && !(isOpen || (isToday && alienSeen(key)))) {
    popAlien(i, variant, function () {
      if (!isToday) { usual(); return; }
      memAlien = key; store('kosmo-advent-alien', key);
      Station.haunt(i, false);
      toast(TEXT.alienAgain); Station.waiting(i);
    });
    return;
  }
  if (!isToday) { usual(); return; }
  if (isOpen) { showGift(g); return; }
  markTaken(g.date);
  Station.openBox(i, TEXT.boxLabel);
  playArp(ARP_OPEN);
  setTimeout(function () { showGift(g); }, RM ? 0 : 650);
}
/* украшение на ели: чем больше инструмент, тем ниже; диаметры от 46 до 84 */
function ornNote(d) { return Math.round((84 - d) / 38 * (SCALE.length - 1)); }
function onStar() {
  playArp(ARP_STAR);
  Station.starWave();
}
function onOrn(i) {
  var o = Station.orn(i), now = Date.now();
  Station.swing(i);
  Station.tag(i);
  Station.ripple(o.x, o.y, o.d / 2);
  if (tap.i === i && now - tap.t < 700) tap.n++; else { tap.i = i; tap.n = 1; }
  tap.t = now;
  var note = ornNote(o.d);
  if (tap.n < 3) { playIndex(note); return; }
  tap.n = 0; tap.i = -1;
  if (o.egg < 0 || phase(todayKey()) !== 'active') { playIndex(note); return; }
  playArp(ARP_EGG);
  Station.pulse(i);
  Station.burst(o.x, o.y, 18);
  setTimeout(function () { openDialog(TEXT.eggLabel, EGGS[o.egg]); }, RM ? 0 : 450);
}

/* ---------- размеры и цикл кадров ---------- */
var spaceOn = false, SW = 0, SH = 0, raf = 0, last = 0, lastSpace = 0;
function layout() {
  var vw = document.documentElement.clientWidth, vh = window.innerHeight, k;
  if (vw >= 900) k = Math.min((vh - 26) / 1070, $('scene').clientWidth / 790);
  else { // сцена это 1056 единиц: ель, игрушки под ней и подпись должны войти в окно
    var top = $('scene').getBoundingClientRect().top + window.pageYOffset;
    var avail = vh - top - document.querySelector('.foot').offsetHeight - 30; // отступы подписи и запас на крен
    k = Math.min(vw / 760, Math.max(.47, avail / 1070));
  }
  k = Math.max(.4, Math.min(1.15, k));
  Station.layout(k, window.devicePixelRatio || 1, vw < 900);
  if (spaceOn && (Math.abs(SW - vw) > 1 || Math.abs(SH - vh) > 140)) {
    SW = vw; SH = vh;
    window.Space.resize(vw, vh, Math.min(1.5, window.devicePixelRatio || 1));
    window.Space.frame(performance.now(), 0, 0);
  }
}
function loop(ts) {
  raf = requestAnimationFrame(loop);
  var dt = Math.min(.05, Math.max(.001, (ts - (last || ts)) / 1000));
  last = ts;
  Station.update(ts / 1000, dt);
  if (spaceOn && ts - lastSpace > 30) {
    lastSpace = ts;
    window.Space.frame(ts, 0, 0); /* без курсора и гироскопа: сдвиг звёзд читался как движение ели */
  }
}
function run(on) {
  if (raf) cancelAnimationFrame(raf);
  raf = 0; last = 0;
  if (on && !RM) raf = requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange', function () {
  run(!document.hidden);
  if (!AC) return;
  if (document.hidden) AC.suspend();
  else AC.resume().then(function () { if (musicOn) mNext = AC.currentTime + .1; });
});
/* ---------- запуск ---------- */
Station.init($('scene'), { assets: ASSETS, lang: L.htmlLang, reducedMotion: RM, starLabel: TEXT.starLabel });
SLOT_NOTE.forEach(function (n, i) { Station.box(i).el.setAttribute('data-note', n); });
Array.prototype.forEach.call(Station.rig().querySelectorAll('.orn'), function (el) {
  el.setAttribute('data-note', ornNote(Station.orn(+el.getAttribute('data-orn')).d));
});
if (ASSETS.orn.nw15) $('dEmblem').src = ASSETS.orn.nw15.src;
refresh();
if (window.Space) { spaceOn = true; window.Space.init($('space'), { reducedMotion: RM }); }
layout();
run(true);
if (window.SkyPal) {
  window.SkyPal.init({
    flightLayer: $('flight'), perchHost: Station.rig(), getPerch: Station.perch,
    lines: L.SKY_LINES, reducedMotion: RM, sprites: ASSETS.sky, onSound: function () { playNote(520); }
  });
  if (SKY_NOW) window.SkyPal.now(); else window.SkyPal.plan();
}

Station.rig().addEventListener('click', function (e) {
  if (e.target.closest('.star')) { onStar(); return; }
  var box = e.target.closest('.box');
  if (box) { onBox(+box.getAttribute('data-slot')); return; }
  var o = e.target.closest('.orn');
  if (o) onOrn(+o.getAttribute('data-orn'));
});
$('music').addEventListener('click', musicButton);
if (YT_ON) ytLoad();
if (store('kosmo-advent-music') !== '0') GESTURES.forEach(function (n) { document.addEventListener(n, firstGesture, true); });
/* для проверок: звукоряд и состояние музыки, только чтение */
window.Advent = {
  scale: SCALE.slice(),
  music: function () { return { on: musicOn, youtube: YT_ON, ready: ytReady, playing: ytPlaying, melody: !!mTimer, id: MUSIC_YOUTUBE_ID }; }
};
$('dCopy').addEventListener('click', copyCode);
$('dClose').addEventListener('click', closeDialog);
$('overlay').addEventListener('click', function (e) { if (e.target === this) closeDialog(); });
document.addEventListener('keydown', function (e) {
  if ($('overlay').hidden) return;
  if (e.key === 'Escape') { closeDialog(); return; }
  if (e.key !== 'Tab') return;
  var f = [$('dCopy'), $('dShop'), $('dClose')], i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  else if (i < 0) { e.preventDefault(); f[0].focus(); }
});
var rsT = null;
window.addEventListener('resize', function () { clearTimeout(rsT); rsT = setTimeout(layout, 150); });
/* страница могла простоять открытой до полуночи */
setInterval(function () { if (!FORCED && todayKey() !== shownKey) refresh(); }, 60000);
})();
