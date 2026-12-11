/* Игра со Звездой смерти: 10 нажатий выпускают истребители, 100 нажатий взрывают станцию.
   Модуль самостоятельный: свой холст, свои стили, свои рисунки. Подключать после main.js.
   Для проверок: window.DeathStar.state(). */
(function () {
'use strict';
if (window.DeathStar) return;

var doc = document, TAU = Math.PI * 2;
var rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
var param = new URLSearchParams(location.search).get('fly');
function rnd(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/* ---------- холст и стили ---------- */

var style = doc.createElement('style');
style.textContent =
  '#deathstar{position:fixed;left:0;top:0;width:100%;height:100%;z-index:4;pointer-events:none;display:none}' +
  /* пока идёт игра: двойной тап не увеличивает страницу, тапы не выделяют текст */
  'html.ds-touch,html.ds-touch body,html.ds-touch body *{touch-action:manipulation!important;-webkit-user-select:none!important;user-select:none!important}';
doc.head.appendChild(style);
var cv = doc.createElement('canvas');
cv.id = 'deathstar'; cv.setAttribute('aria-hidden', 'true');
doc.body.appendChild(cv);
var g = cv.getContext('2d');

var W = 0, H = 0, dpr = 1, phone = false;
function resize() {
  W = doc.documentElement.clientWidth; H = window.innerHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  phone = Math.min(W, H) < 600 || W < 700;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (star) { star.x = clamp(star.x, star.d / 2 + 4, W - star.d / 2 - 4); star.y = clamp(star.y, star.d / 2 + 4, H - star.d / 2 - 4); star.x0 = star.x1 = star.x; star.y0 = star.y1 = star.y; }
}

/* ---------- состояние ---------- */

var clicks = 0, level = 0, destroyed = false;
var star = null, waitLeft = param === 'deathstar' ? .4 : 25;
var battle = false, idle = 0, spawnCd = 0, shotCd = 0, nextId = 1;
var ships = [], bolts = [], parts = [], bits = [], spots = [], rings = [], later = [];
var shotsFired = 0, screenFlashes = 0, lastFlash = -1e9, minFlashGap = null, maxFlashAlpha = 0;
var flash = null, shake = 0, boomT = -1, boomFlash = false, boomAt = null;

/* ---------- мазки: заранее нарисованные пятна огня, дыма и света ---------- */

function canvas(w, h) { var c = doc.createElement('canvas'); c.width = w; c.height = h; return c; }
function puff(stops) {
  var c = canvas(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (var i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]);
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return c;
}
var FIRE = puff([0, 'rgba(255,246,205,1)', .28, 'rgba(255,186,70,.9)', .62, 'rgba(226,92,22,.42)', 1, 'rgba(150,40,10,0)']);
var SMOKE = puff([0, 'rgba(150,146,152,.75)', .55, 'rgba(98,96,108,.45)', 1, 'rgba(60,60,72,0)']);
var BOLT = puff([0, 'rgba(235,255,235,1)', .22, 'rgba(120,255,130,.95)', .5, 'rgba(40,220,90,.4)', 1, 'rgba(20,160,60,0)']);
var WHITE = puff([0, 'rgba(255,255,255,1)', .3, 'rgba(255,240,200,.85)', 1, 'rgba(255,200,120,0)']);
function dab(img, x, y, r, a) { if (a <= 0 || r <= 0) return; g.globalAlpha = Math.min(1, a); g.drawImage(img, x - r, y - r, r * 2, r * 2); }

/* ---------- рисунок станции ---------- */

var SPR = 512, SR = 236;                 // холст станции и радиус шара на нём
function seeded(n) { return function () { n = (n * 16807) % 2147483647; return (n - 1) / 2147483646; }; }
function poly(x, pts) { x.beginPath(); pts.forEach(function (p, i) { if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); }
/* точка на шаре: широта и долгота в радианах, чуть наклонённая ось */
function globe(lat, lon) {
  var X = Math.cos(lat) * Math.sin(lon), Y = Math.sin(lat), Z = Math.cos(lat) * Math.cos(lon), t = .16;
  return [X * SR, (Y * Math.cos(t) + Z * Math.sin(t)) * SR, Z * Math.cos(t) - Y * Math.sin(t)];
}
var DISH = { u: .36, v: -.4, r: .27 };

function drawBase() {
  var c = canvas(SPR, SPR), x = c.getContext('2d'), R = SR, R01 = seeded(7);
  x.translate(SPR / 2, SPR / 2);
  var gr = x.createRadialGradient(R * .36, -R * .42, R * .05, R * .05, -R * .05, R * 1.18);
  gr.addColorStop(0, '#e1e5ee'); gr.addColorStop(.42, '#a2a9b9'); gr.addColorStop(.78, '#6a7184'); gr.addColorStop(1, '#363b4c');
  x.fillStyle = gr; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
  x.save(); x.beginPath(); x.arc(0, 0, R, 0, TAU); x.clip();
  /* обшивка: тысячи плит по широтам */
  var la, lo, step = .075;
  for (la = -1.55; la < 1.55; la += step) {
    for (lo = -1.9; lo < 1.9;) {
      var w = .04 + R01() * .13, a = globe(la, lo), b = globe(la, lo + w), d = globe(la + step, lo + w), e = globe(la + step, lo);
      lo += w;
      if (a[2] < 0 && d[2] < 0) continue;
      var q = R01();
      poly(x, [a, b, d, e]);
      x.fillStyle = q < .5 ? 'rgba(8,10,22,' + (q * .46).toFixed(3) + ')' : 'rgba(235,240,255,' + ((q - .5) * .2).toFixed(3) + ')';
      x.fill();
      if (q > .83) { x.strokeStyle = 'rgba(12,14,28,.45)'; x.lineWidth = 1.2; x.stroke(); }
    }
  }
  /* меридианы и широты */
  x.strokeStyle = 'rgba(20,24,42,.5)'; x.lineWidth = 1.6;
  [-1.05, -.7, -.36, .36, .7, 1.05].forEach(function (l) {
    x.beginPath(); for (var o = -1.9, first = true; o <= 1.9; o += .1) { var p = globe(l, o); if (p[2] < 0) continue; if (first) x.moveTo(p[0], p[1]); else x.lineTo(p[0], p[1]); first = false; } x.stroke();
  });
  /* экваториальный жёлоб */
  function band(l0, l1, color) {
    var top = [], bot = [], o, p;
    for (o = -1.75; o <= 1.751; o += .125) { p = globe(l0, o); top.push(p); p = globe(l1, o); bot.unshift(p); }
    poly(x, top.concat(bot)); x.fillStyle = color; x.fill();
  }
  band(-.055, .045, '#262a3a'); band(.045, .068, '#c9cfdd'); band(-.075, -.055, '#50576b'); band(-.014, .006, '#0d0f1a');
  var i, p;
  for (i = 0; i < 70; i++) { p = globe(-.045 + R01() * .08, -1.55 + R01() * 3.1); x.fillStyle = R01() < .6 ? '#ffe3a1' : '#cfe4ff'; x.fillRect(p[0], p[1], 2 + R01() * 4, 2); }
  /* огни городов, на теневой стороне заметнее */
  for (i = 0; i < 520; i++) {
    p = globe(Math.asin(R01() * 2 - 1), -1.6 + R01() * 3.2);
    if (p[2] < 0) continue;
    var dark = clamp((p[1] - p[0]) / R * .6 + .35, .1, 1);
    x.fillStyle = 'rgba(255,' + (214 + (R01() * 40 | 0)) + ',160,' + (dark * (.35 + R01() * .65)).toFixed(2) + ')';
    x.fillRect(p[0], p[1], 2.4, 2.4);
  }
  /* тарелка главного орудия */
  var dx = DISH.u * R, dy = DISH.v * R, dr = DISH.r * R;
  x.save(); x.translate(dx, dy); x.rotate(.75); x.scale(.86, 1);
  x.fillStyle = '#d5dae6'; x.beginPath(); x.arc(0, 0, dr + 7, 0, TAU); x.fill();
  var dg = x.createRadialGradient(-dr * .35, dr * .25, dr * .05, 0, 0, dr);
  dg.addColorStop(0, '#b9c0d0'); dg.addColorStop(.55, '#747b8f'); dg.addColorStop(1, '#2b2f40');
  x.fillStyle = dg; x.beginPath(); x.arc(0, 0, dr, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(14,16,30,.65)'; x.lineWidth = 2.2;
  [.74, .46].forEach(function (k) { x.beginPath(); x.arc(0, 0, dr * k, 0, TAU); x.stroke(); });
  for (i = 0; i < 8; i++) { var an = i / 8 * TAU; x.beginPath(); x.moveTo(Math.cos(an) * dr * .16, Math.sin(an) * dr * .16); x.lineTo(Math.cos(an) * dr * .96, Math.sin(an) * dr * .96); x.stroke(); }
  x.fillStyle = '#1c2030'; x.beginPath(); x.arc(0, 0, dr * .17, 0, TAU); x.fill();
  x.fillStyle = '#9dffb0'; x.beginPath(); x.arc(0, 0, dr * .07, 0, TAU); x.fill();
  x.restore();
  /* тень снизу слева и тонкий свет по краю */
  var sh = x.createLinearGradient(R * .55, -R * .65, -R * .75, R * .8);
  sh.addColorStop(.34, 'rgba(5,7,18,0)'); sh.addColorStop(.74, 'rgba(5,7,18,.48)'); sh.addColorStop(1, 'rgba(5,7,18,.82)');
  x.fillStyle = sh; x.fillRect(-R, -R, R * 2, R * 2);
  x.restore();
  x.strokeStyle = 'rgba(214,226,255,.75)'; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, R - 1.5, -1.9, .35); x.stroke();
  x.strokeStyle = 'rgba(120,150,220,.4)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, R - 1, .35, 4.4); x.stroke();
  return c;
}

/* ---------- повреждения: по одному на каждые 10 нажатий ---------- */

function jag(u, v, r, n, R01, k) {
  var pts = [];
  for (var i = 0; i < n; i++) { var a = i / n * TAU, m = r * (1 - k + R01() * k * 2) * SR; pts.push([u * SR + Math.cos(a) * m, v * SR + Math.sin(a) * m]); }
  return pts;
}
/* пробоина: копоть, раскалённая кромка, тёмное нутро с балками */
function hole(x, u, v, r, R01, core) {
  var cx = u * SR, cy = v * SR, rr = r * SR;
  var soot = x.createRadialGradient(cx, cy, rr * .6, cx, cy, rr * 1.9);
  soot.addColorStop(0, 'rgba(8,6,10,.9)'); soot.addColorStop(1, 'rgba(8,6,10,0)');
  x.fillStyle = soot; x.beginPath(); x.arc(cx, cy, rr * 1.9, 0, TAU); x.fill();
  var pts = jag(u, v, r, 17, R01, .28);
  poly(x, pts);
  var inner = x.createRadialGradient(cx, cy, 0, cx, cy, rr);
  if (core) { inner.addColorStop(0, '#fff6c8'); inner.addColorStop(.3, '#ffab34'); inner.addColorStop(.7, '#9a2c0c'); inner.addColorStop(1, '#2a0d08'); }
  else { inner.addColorStop(0, '#6b2208'); inner.addColorStop(.5, '#24100c'); inner.addColorStop(1, '#0a070b'); }
  x.fillStyle = inner; x.fill();
  x.save(); x.clip(); x.strokeStyle = core ? 'rgba(40,16,10,.85)' : 'rgba(120,128,150,.55)'; x.lineWidth = core ? 5 : 3;
  for (var i = 0; i < 4; i++) { x.beginPath(); x.moveTo(cx - rr * 1.2, cy + (R01() * 2 - 1) * rr); x.lineTo(cx + rr * 1.2, cy + (R01() * 2 - 1) * rr); x.stroke(); }
  x.restore();
  poly(x, pts); x.strokeStyle = '#ff8a2a'; x.lineWidth = 4; x.stroke();
  x.strokeStyle = '#ffe39a'; x.lineWidth = 1.4; x.stroke();
}
function crack(x, from, to, R01, w) {
  var pts = [from], n = 9, i;
  for (i = 1; i <= n; i++) { var k = i / n; pts.push([from[0] + (to[0] - from[0]) * k + (R01() - .5) * .13 * (i < n ? 1 : 0), from[1] + (to[1] - from[1]) * k + (R01() - .5) * .13 * (i < n ? 1 : 0)]); }
  function path() { x.beginPath(); pts.forEach(function (p, j) { if (j) x.lineTo(p[0] * SR, p[1] * SR); else x.moveTo(p[0] * SR, p[1] * SR); }); }
  x.lineJoin = 'miter';
  path(); x.strokeStyle = 'rgba(8,5,8,.92)'; x.lineWidth = w * 2.6; x.stroke();
  path(); x.strokeStyle = '#ff7d1f'; x.lineWidth = w; x.stroke();
  path(); x.strokeStyle = '#ffe9ac'; x.lineWidth = w * .35; x.stroke();
  return pts;
}
/* выломанный кусок края */
function bite(x, angle, size, R01) {
  var u = Math.cos(angle), v = Math.sin(angle), pts = jag(u * 1.04, v * 1.04, size, 13, R01, .34);
  x.save(); x.beginPath(); x.arc(0, 0, SR + 4, 0, TAU); x.clip();
  x.lineJoin = 'miter';
  poly(x, pts); x.strokeStyle = 'rgba(10,6,10,.9)'; x.lineWidth = 34; x.stroke();
  poly(x, pts); x.strokeStyle = '#ff8a2a'; x.lineWidth = 12; x.stroke();
  poly(x, pts); x.strokeStyle = '#ffe39a'; x.lineWidth = 5; x.stroke();
  x.globalCompositeOperation = 'destination-out'; poly(x, pts); x.fillStyle = '#000'; x.fill();
  x.restore();
}
var DAMAGE = [
  function (x, r) { hole(x, -.45, -.38, .17, r); },
  function (x, r) { var a = crack(x, [.3, .16], [.9, .34], r, 4); crack(x, a[3], [.52, .72], r, 3); crack(x, a[2], [.5, -.12], r, 2.5); },
  function (x, r) { hole(x, .06, .52, .19, r); },
  function (x, r) {
    x.save(); poly(x, [[-.82, -.05], [-.66, -.14], [-.48, -.08], [-.3, -.13], [-.18, .02], [-.33, .15], [-.5, .09], [-.68, .17]].map(function (p) { return [p[0] * SR, p[1] * SR]; }));
    x.fillStyle = '#0c0810'; x.fill(); x.strokeStyle = '#ff8a2a'; x.lineWidth = 4; x.stroke(); x.clip();
    x.strokeStyle = 'rgba(150,158,180,.6)'; x.lineWidth = 3;
    for (var i = 0; i < 9; i++) { x.beginPath(); x.moveTo((-.84 + i * .08) * SR, -.2 * SR); x.lineTo((-.78 + i * .08) * SR, .2 * SR); x.stroke(); }
    x.restore();
  },
  function (x, r) { bite(x, .22, .34, r); },
  function (x, r) {
    hole(x, DISH.u, DISH.v, .14, r);
    for (var i = 0; i < 5; i++) { var a = i / 5 * TAU + .4; crack(x, [DISH.u + Math.cos(a) * .1, DISH.v + Math.sin(a) * .1], [DISH.u + Math.cos(a) * .36, DISH.v + Math.sin(a) * .36], r, 2.5); }
  },
  function (x, r) { var a = crack(x, [-.92, .36], [.78, -.62], r, 8); crack(x, a[4], [-.05, -.9], r, 4); crack(x, a[5], [.2, .42], r, 4); },
  function (x, r) { bite(x, 2.25, .4, r); crack(x, [-.52, .64], [-.12, .18], r, 4); },
  function (x, r) {
    hole(x, .34, .18, .35, r, true);
    bite(x, -1.9, .25, r);
    crack(x, [.34, -.17], [.14, -.82], r, 5); crack(x, [.0, .2], [-.6, .34], r, 5); crack(x, [.45, .5], [.38, .96], r, 5);
  }
];
/* откуда идут огонь и дым после каждой ступени: точка, сила огня, сила дыма */
var EMIT = [[-.45, -.38, 0, 3], null, [.06, .52, 7, 2], [-.5, .02, 6, 2], [.86, .19, 5, 4], [DISH.u, DISH.v, 8, 3], [-.1, -.1, 4, 3], [-.55, .66, 8, 5], [.34, .18, 18, 7]];

var BASE = null, SHOWN = null;
function drawDamaged() {
  if (!BASE) BASE = drawBase();
  var c = canvas(SPR, SPR), x = c.getContext('2d');
  x.drawImage(BASE, 0, 0);
  x.translate(SPR / 2, SPR / 2);
  x.globalCompositeOperation = 'source-atop';
  for (var i = 0; i < level; i++) {
    var r = seeded(101 + i * 37);
    x.save();
    if (i === 4 || i === 7 || i === 8) x.globalCompositeOperation = 'source-over';
    DAMAGE[i](x, r);
    x.restore();
    x.globalCompositeOperation = 'source-atop';
  }
  SHOWN = c;
}

/* ---------- рисунок истребителя: шестигранные крылья и круглая кабина ---------- */

function drawFighter(damage) {
  var c = canvas(280, 240), x = c.getContext('2d');
  x.translate(140, 120); x.lineJoin = 'round';
  function wing(cx, hw, hh, tilt, lit) {
    var hex = [[cx + tilt, -hh], [cx + hw, -hh * .5], [cx + hw - tilt * .4, hh * .52], [cx - tilt, hh], [cx - hw, hh * .5], [cx - hw + tilt * .4, -hh * .52]];
    poly(x, hex);
    var gr = x.createLinearGradient(cx - hw, -hh, cx + hw, hh);
    gr.addColorStop(0, lit ? '#313a56' : '#222940'); gr.addColorStop(.5, '#141928'); gr.addColorStop(1, '#0b0e19');
    x.fillStyle = gr; x.fill();
    x.strokeStyle = 'rgba(122,138,176,.5)'; x.lineWidth = 1.5;
    for (var k = .36; k < .9; k += .22) { poly(x, hex.map(function (p) { return [cx + (p[0] - cx) * k, p[1] * k]; })); x.stroke(); }
    x.strokeStyle = '#8d95aa'; x.lineWidth = 4;
    hex.forEach(function (p) { x.beginPath(); x.moveTo(cx, 0); x.lineTo(p[0], p[1]); x.stroke(); });
    poly(x, hex); x.strokeStyle = lit ? '#cdd3e2' : '#a3abbf'; x.lineWidth = 9; x.stroke();
    poly(x, hex); x.strokeStyle = 'rgba(20,24,40,.7)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#b9c0d2'; x.beginPath(); x.ellipse(cx, 0, hw * .34, hh * .2, 0, 0, TAU); x.fill();
  }
  wing(-90, 30, 104, 9, false);
  function strut(a, b, h0, h1) {
    poly(x, [[a, -h0], [b, -h1], [b, h1], [a, h0]]);
    var gr = x.createLinearGradient(0, -h0, 0, h0); gr.addColorStop(0, '#dde2ee'); gr.addColorStop(.5, '#8f97ab'); gr.addColorStop(1, '#474e63');
    x.fillStyle = gr; x.fill();
  }
  strut(-88, -34, 8, 19); strut(88, 34, 8, 19);
  wing(92, 34, 110, -6, true);
  var body = x.createRadialGradient(12, -18, 4, 0, 0, 50);
  body.addColorStop(0, '#eef1f8'); body.addColorStop(.5, '#9ba3b8'); body.addColorStop(1, '#3c4257');
  x.fillStyle = body; x.beginPath(); x.arc(0, 0, 46, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(24,28,44,.6)'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 38, 0, TAU); x.stroke();
  /* круглое окно с переплётом */
  var win = x.createRadialGradient(6, -8, 2, 0, 0, 29);
  win.addColorStop(0, '#7fd9a0'); win.addColorStop(.35, '#1f5b45'); win.addColorStop(1, '#07140f');
  x.fillStyle = win; x.beginPath(); x.arc(0, -3, 28, 0, TAU); x.fill();
  x.strokeStyle = '#c3c9d9'; x.lineWidth = 4; x.stroke();
  x.lineWidth = 2.6;
  for (var i = 0; i < 8; i++) { var a = i / 8 * TAU + .39; x.beginPath(); x.moveTo(Math.cos(a) * 9, -3 + Math.sin(a) * 9); x.lineTo(Math.cos(a) * 28, -3 + Math.sin(a) * 28); x.stroke(); }
  x.beginPath(); x.arc(0, -3, 9, 0, TAU); x.stroke();
  [-15, 15].forEach(function (px) { x.fillStyle = '#2a3044'; x.fillRect(px - 5, 34, 10, 16); x.fillStyle = '#6dff84'; x.beginPath(); x.arc(px, 49, 4, 0, TAU); x.fill(); });

  function wound(px, py, r, R01) {
    var s = x.createRadialGradient(px, py, 0, px, py, r * 2);
    s.addColorStop(0, 'rgba(6,4,8,.95)'); s.addColorStop(1, 'rgba(6,4,8,0)');
    x.fillStyle = s; x.beginPath(); x.arc(px, py, r * 2, 0, TAU); x.fill();
    var pts = []; for (var j = 0; j < 11; j++) { var an = j / 11 * TAU, m = r * (.55 + R01() * .8); pts.push([px + Math.cos(an) * m, py + Math.sin(an) * m]); }
    poly(x, pts); x.fillStyle = '#220b05'; x.fill(); x.strokeStyle = '#ff9a30'; x.lineWidth = 4; x.stroke(); x.strokeStyle = '#ffe7a8'; x.lineWidth = 1.5; x.stroke();
  }
  function cut(pts) { x.save(); x.globalCompositeOperation = 'destination-out'; poly(x, pts); x.fill(); x.restore(); poly(x, pts.slice(1, -1)); x.save(); x.globalCompositeOperation = 'source-atop'; x.strokeStyle = '#ff9a30'; x.lineWidth = 10; x.stroke(); x.restore(); }
  var R01 = seeded(11);
  if (damage >= 1) {
    wound(-88, -34, 21, R01);
    cut([[-130, 18], [-100, 30], [-82, 48], [-104, 62], [-130, 76]]);
    x.strokeStyle = '#ffd07a'; x.lineWidth = 3; x.beginPath(); x.moveTo(-88, -34); x.lineTo(-58, -12); x.lineTo(-52, 4); x.lineTo(-30, 12); x.stroke();
  }
  if (damage >= 2) {
    cut([[58, -125], [76, -66], [98, -52], [94, -30], [140, -46], [140, -125]]);
    wound(88, 38, 20, R01); wound(18, -20, 15, R01);
  }
  return c;
}
var FIGHTER = null;
function fighters() { if (!FIGHTER) FIGHTER = [drawFighter(0), drawFighter(1), drawFighter(2)]; return FIGHTER; }

/* ---------- где повесить станцию: подальше от ели, текста и кнопки ---------- */

function hull(pts) {
  pts.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  function half(list) { var h = []; list.forEach(function (p) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); }); h.pop(); return h; }
  return half(pts).concat(half(pts.slice().reverse()));
}
function inside(pts, x, y) {
  var r = false;
  for (var i = 0, j = pts.length - 1; i < pts.length; j = i++)
    if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) r = !r;
  return r;
}
function obstacles() {
  var rects = [], pts = [];
  ['title', 'lead', 'sub', 'hint', 'foot', 'dbg'].forEach(function (id) {
    var el = doc.getElementById(id);
    if (!el || el.hidden) return;
    var range = doc.createRange(); range.selectNodeContents(el);
    Array.prototype.forEach.call(range.getClientRects(), function (r) { if (r.width) rects.push(r); });
  });
  var m = doc.getElementById('music');
  if (m) rects.push(m.getBoundingClientRect());
  Array.prototype.forEach.call(doc.querySelectorAll('#scene .slot, #scene .star'), function (el) {
    var r = el.getBoundingClientRect();
    if (r.width) pts.push([r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]);
  });
  return { rects: rects, tree: pts.length > 2 ? hull(pts) : [] };
}
/* доля круга, залезающая на занятое */
function busy(o, cx, cy, r) {
  var n = 0, all = 0, rr = r + 6;
  for (var dy = -3; dy <= 3; dy++) for (var dx = -3; dx <= 3; dx++) {
    if (dx * dx + dy * dy > 10) continue;
    var x = cx + dx / 3 * rr, y = cy + dy / 3 * rr; all++;
    if (x < 0 || x > W || y < 0 || y > H) { n += 2; continue; }
    if (o.tree.length && inside(o.tree, x, y)) { n++; continue; }
    for (var i = 0; i < o.rects.length; i++) { var q = o.rects[i]; if (x > q.left - 6 && x < q.right + 6 && y > q.top - 6 && y < q.bottom + 6) { n += 1.5; break; } }
  }
  return n / all;
}
function findSpot() {
  var o = obstacles();
  var sizes = phone ? [92, 80] : [clamp(W * .125, 140, 188), 130];
  var best = null;
  for (var s = 0; s < sizes.length; s++) {
    var d = sizes[s], r = d / 2, free = [], x, y;
    for (y = r + 8; y <= H - r - 8; y += 18) for (x = r + 8; x <= W - r - 8; x += 18) {
      var b = busy(o, x, y, r);
      if (b === 0) free.push([x, y]);
      if (!best || b < best.b) best = { b: b, x: x, y: y, d: d };
    }
    if (free.length) {
      var p = free[Math.random() * free.length | 0];
      var ends = free.filter(function (q) {
        var l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        return l > 40 && l < 220 && busy(o, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, r) === 0;
      });
      var q = ends.length ? ends[Math.random() * ends.length | 0] : p;
      return { x: p[0], y: p[1], x1: q[0], y1: q[1], d: d };
    }
  }
  return { x: best.x, y: best.y, x1: best.x, y1: best.y, d: best.d };
}

/* ---------- появление и уход станции ---------- */

function appear() {
  resize();
  var s = findSpot();
  if (!SHOWN) drawDamaged();
  fighters();
  star = { x: s.x, y: s.y, x0: s.x, y0: s.y, x1: s.x1, y1: s.y1, d: s.d, age: 0, touched: false, out: -1, jx: 0, jy: 0, pop: 0, emit: [] };
  idle = 0;
  wake();
}
function leave() { if (star && star.out < 0) star.out = 0; }

/* ---------- частицы ---------- */

function limit() { return phone ? 260 : 460; }
function part(img, x, y, vx, vy, life, r0, r1, a, add, drag) {
  if (parts.length >= limit()) parts.shift();
  parts.push({ img: img, x: x, y: y, vx: vx, vy: vy, t: 0, life: life, r0: r0, r1: r1, a: a, add: add, drag: drag || 1 });
}
function burst(x, y, n, speed, r, life) {
  for (var i = 0; i < n; i++) {
    var a = rnd(0, TAU), v = rnd(.15, 1) * speed;
    part(FIRE, x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(.45, 1) * life, r * rnd(.5, 1), r * rnd(1.2, 2.2), 1, true, 2.2);
  }
}
function sparks(x, y, n, speed) {
  for (var i = 0; i < n; i++) {
    var a = rnd(0, TAU), v = rnd(.35, 1) * speed;
    part(WHITE, x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(.2, .55), rnd(2, 3.6), .5, 1, true, 3);
  }
}
function smoke(x, y, n, r) { for (var i = 0; i < n; i++) part(SMOKE, x + rnd(-r, r), y + rnd(-r, r), rnd(-14, 14), rnd(-30, -6), rnd(1, 2.2), r * .7, r * 2.4, .75, false, .6); }
/* обломок: многоугольник, вырезанный из готового рисунка */
function piece(img, pts, k, x, y, vx, vy, spin, life, grow) {
  var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
  var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys), w = Math.ceil(Math.max.apply(null, xs) - x0), h = Math.ceil(Math.max.apply(null, ys) - y0);
  if (w < 2 || h < 2) return;
  var c = canvas(w, h), q = c.getContext('2d');
  poly(q, pts.map(function (p) { return [p[0] - x0, p[1] - y0]; })); q.save(); q.clip(); q.drawImage(img, -x0, -y0); q.restore();
  q.globalCompositeOperation = 'source-atop'; q.strokeStyle = '#ff8a2a'; q.lineWidth = 6; q.stroke();
  bits.push({ cv: c, w: w * k, h: h * k, x: x + (x0 + w / 2 - img.width / 2) * k, y: y + (y0 + h / 2 - img.height / 2) * k, vx: vx, vy: vy, a: 0, va: spin, t: 0, life: life, grow: grow, trail: 0 });
}

/* ---------- вспышки ---------- */

function screenFlash(alpha, dur, rgb) {
  var now = performance.now();
  if (rmq.matches || now - lastFlash < 500) return false;
  if (screenFlashes) { var gap = now - lastFlash; if (minFlashGap === null || gap < minFlashGap) minFlashGap = gap; }
  lastFlash = now; screenFlashes++;
  flash = { a: Math.min(.35, alpha), t: 0, dur: dur, rgb: rgb };
  if (flash.a > maxFlashAlpha) maxFlashAlpha = flash.a;
  return true;
}

/* ---------- бой ---------- */

function wanted() { return phone ? 5 : 8; }
function alive() { var n = 0; ships.forEach(function (s) { if (!s.flee) n++; }); return n; }
function waypoint(s) {
  var m = phone ? 38 : 64, best = null, score = -1;
  for (var i = 0; i < 7; i++) {
    var x = rnd(m, W - m), y = rnd(m + (phone ? 20 : 10), H - m), near = 1e9;
    ships.forEach(function (o) { if (o !== s) near = Math.min(near, Math.hypot(o.tx - x, o.ty - y)); });
    if (star) near = Math.min(near, Math.hypot(star.x - x, star.y - y) - star.d * .35);
    if (x > W - 90 && y < 90) near = -1;   // угол кнопки музыки
    if (near > score) { score = near; best = [x, y]; }
  }
  s.tx = best[0]; s.ty = best[1]; s.tz = rnd(.35, 1); s.turn = rnd(1.3, 3.2);
}
function spawn(delay) {
  var a = rnd(0, TAU), v = phone ? rnd(150, 240) : rnd(240, 420);
  var s = { id: nextId++, x: star.x + Math.cos(a) * star.d * .15, y: star.y + Math.sin(a) * star.d * .15, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
    z: .03, tx: 0, ty: 0, tz: 1, turn: 1, hp: 3, age: -(delay || 0), fire: rnd(.9, 2.8), hit: 0, roll: 0, spin: 0, flee: false, ph: rnd(0, TAU), die: -1 };
  ships.push(s);
  waypoint(s);
}
function width(s) { return (phone ? 74 : 124) * (.3 + .7 * s.z); }
function radius(s) { return Math.max(26, width(s) * .5); }

function startBattle() {
  battle = true; spawnCd = 1.4;
  var need = wanted() - alive();
  for (var i = 0; i < need; i++) spawn(i * .07);
  burst(star.x, star.y, 14, star.d * .9, star.d * .09, .6);
}
function endBattle() {
  battle = false; bolts.length = 0;
  ships.forEach(function (s) {
    var dx = s.x - W / 2, dy = s.y - H / 2, l = Math.hypot(dx, dy) || 1;
    s.flee = true; s.tx = W / 2 + dx / l * (W + H); s.ty = H / 2 + dy / l * (W + H); s.tz = .15;
  });
}
function explodeShip(s) {
  var i = ships.indexOf(s);
  if (i < 0) return;
  ships.splice(i, 1);
  var w = width(s), k = w / 250, img = fighters()[2], sp = w * 1.9;
  [[[0, 0], [78, 0], [96, 118], [70, 240], [0, 240], -1, -.4], [[188, 0], [280, 0], [280, 240], [204, 240], [180, 120], 1, -.25],
   [[78, 60], [150, 66], [136, 130], [92, 164], [70, 120], -.35, .8], [[150, 66], [204, 90], [196, 176], [136, 130], [150, 100], .45, .6]].forEach(function (c) {
    piece(img, c.slice(0, 5), k, s.x, s.y, c[5] * sp * rnd(.7, 1.3), c[6] * sp * rnd(.7, 1.3), rnd(-9, 9), rnd(.6, 1), .5);
  });
  burst(s.x, s.y, 16, w * 1.6, w * .22, .75);
  sparks(s.x, s.y, 16, w * 4);
  smoke(s.x, s.y, 4, w * .18);
  spots.push({ x: s.x, y: s.y, r: w * 1.1, t: 0, dur: .28, img: WHITE, a: .8 });
}
function hitShip(s, x, y) {
  idle = 0;
  s.hp--; s.hit = .16; s.vx *= .3; s.vy *= .3; s.spin = rnd(5, 8) * (Math.random() < .5 ? -1 : 1);
  sparks(x, y, 10, 260);
  spots.push({ x: x, y: y, r: Math.max(18, width(s) * .35), t: 0, dur: .18, img: WHITE, a: .9 });
  if (s.hp <= 0) explodeShip(s);
  else burst(x, y, 5, 70, width(s) * .12, .45);
}

function hitStar(x, y) {
  idle = 0;
  star.touched = true;
  clicks = Math.min(100, clicks + 1);
  var r = star.d / 2, dx = star.x - x, dy = star.y - y, l = Math.hypot(dx, dy) || 1;
  if (!rmq.matches) { star.jx = dx / l * (phone ? 5 : 8); star.jy = dy / l * (phone ? 5 : 8); star.pop = 1; }
  sparks(x, y, 9, r * 3);
  burst(x, y, 3, r * .6, r * .09, .4);
  spots.push({ x: x, y: y, r: r * .36, t: 0, dur: .2, img: WHITE, a: .95 });
  var lv = Math.min(9, Math.floor(clicks / 10));
  if (lv > level) {
    level = lv; drawDamaged();
    var e = EMIT[lv - 1] || [0, 0], ex = star.x + e[0] * r, ey = star.y + e[1] * r;
    burst(ex, ey, 18, r * 1.5, r * .16, .9);
    sparks(ex, ey, 20, r * 5);
    smoke(ex, ey, 5, r * .12);
    shards(5, ex, ey, r);
    rings.push({ x: ex, y: ey, t: 0, dur: .45, max: r * .9, w: 5, flat: 1 });
  }
  if (clicks >= 100) { explodeStar(); return; }
  if (clicks >= 10 && !battle) startBattle();
}
function shards(n, x, y, r) {
  for (var i = 0; i < n; i++) {
    var cx = rnd(150, 360), cy = rnd(150, 360), s = rnd(16, 34), pts = [];
    for (var j = 0; j < 4; j++) { var a = j / 4 * TAU + rnd(-.5, .5); pts.push([cx + Math.cos(a) * s * rnd(.5, 1), cy + Math.sin(a) * s * rnd(.5, 1)]); }
    var an = rnd(0, TAU), v = rnd(.8, 2.4) * r;
    piece(SHOWN, pts, r / SR, x - (cx - 256) * r / SR, y - (cy - 256) * r / SR, Math.cos(an) * v, Math.sin(an) * v, rnd(-7, 7), rnd(.6, 1.1), .3);
  }
}

/* ---------- большой взрыв ---------- */

function explodeStar() {
  var x = star.x, y = star.y, r = star.d / 2, k = r / SR;
  destroyed = true; battle = false; bolts.length = 0; boomT = 0; boomFlash = true; boomAt = { x: x, y: y, r: r };
  /* станция раскалывается на куски из собственного рисунка */
  var n = 11, an = [], i;
  for (i = 0; i < n; i++) an.push(i / n * TAU + rnd(-.18, .18));
  for (i = 0; i < n; i++) {
    var a0 = an[i], a1 = i + 1 < n ? an[i + 1] : an[0] + TAU, mid = (a0 + a1) / 2, cut0 = SR * rnd(.4, .7), cut1 = SR * rnd(.4, .7);
    var P = function (a, d) { return [256 + Math.cos(a) * d, 256 + Math.sin(a) * d]; };
    [[P(a0, 6), P(a0, cut0), P(mid, (cut0 + cut1) / 2 * rnd(.8, 1.2)), P(a1, cut1), P(a1, 6)],
     [P(a0, cut0), P(a0, SR + 6), P(mid, SR + 6), P(a1, SR + 6), P(a1, cut1), P(mid, (cut0 + cut1) / 2)]].forEach(function (pts, ring) {
      var v = r * (ring ? rnd(2.2, 3.8) : rnd(.9, 2));
      piece(SHOWN, pts, k, x, y, Math.cos(mid) * v, Math.sin(mid) * v, rnd(-4, 4), rnd(1.8, 3), rnd(.15, .8));
    });
  }
  burst(x, y, phone ? 55 : 90, r * 4.4, r * .34, 1.5);
  burst(x, y, 24, r * 1.2, r * .6, 1.1);
  sparks(x, y, phone ? 60 : 120, r * 10);
  smoke(x, y, 22, r * .42);
  spots.push({ x: x, y: y, r: r * 3.4, t: 0, dur: .9, img: WHITE, a: rmq.matches ? .35 : .85 });
  var far = Math.max(W, H);
  rings.push({ x: x, y: y, t: 0, dur: 1.5, max: far * .95, w: 16, flat: 1 });
  rings.push({ x: x, y: y, t: -.12, dur: 1.7, max: far * .8, w: 11, flat: .26 });
  rings.push({ x: x, y: y, t: -.4, dur: 1.2, max: r * 5, w: 8, flat: 1 });
  [.28, .6, .95].forEach(function (t) {
    later.push({ t: t, fn: function () {
      var px = x + rnd(-1.6, 1.6) * r, py = y + rnd(-1.6, 1.6) * r;
      burst(px, py, 20, r * 1.8, r * .24, .9); sparks(px, py, 18, r * 5);
      spots.push({ x: px, y: py, r: r * .9, t: 0, dur: .35, img: WHITE, a: .85 });
    } });
  });
  ships.forEach(function (s, j) { s.die = .25 + j * .17; });
  if (!rmq.matches) shake = 14;
  star = null;
}

/* ---------- шаг ---------- */

/* dt: шаг движения, не больше 50 мс. real: настоящее время для сроков, чтобы на медленном телефоне 25 и 30 с не растягивались */
function update(dt, real) {
  var i, s, r;
  if (star) {
    star.age += real;
    idle += real;
    if (star.out >= 0) {
      star.out += real;
      if (star.out > 3) { star = null; waitLeft = rnd(90, 150); }
    } else if (!star.touched) {
      var u = clamp(star.age / 60, 0, 1);
      star.x = star.x0 + (star.x1 - star.x0) * u; star.y = star.y0 + (star.y1 - star.y0) * u + Math.sin(star.age * .7) * 3;
      if (star.age >= 60) leave();
    } else if (idle >= 30) leave();
    if (battle && idle >= 25) endBattle();
  }
  if (star) {
    r = star.d / 2;
    star.jx *= Math.pow(.0005, dt); star.jy *= Math.pow(.0005, dt); star.pop *= Math.pow(.002, dt);
    if (star.out < 0) for (i = 0; i < level; i++) {
      var e = EMIT[i];
      if (!e) continue;
      var ex = star.x + e[0] * r, ey = star.y + e[1] * r;
      if (Math.random() < e[2] * 1.8 * dt) part(FIRE, ex + rnd(-.07, .07) * r, ey + rnd(-.07, .07) * r, rnd(-10, 10), rnd(-.7, -.2) * r, rnd(.4, .85), r * .19, r * .04, .95, true);
      if (Math.random() < e[3] * 1.5 * dt) part(SMOKE, ex, ey, rnd(-.1, .22) * r, rnd(-.6, -.25) * r, rnd(1.6, 2.8), r * .12, r * .46, .85, false);
    }
  }

  /* истребители */
  if (battle && star) {
    spawnCd -= dt;
    if (spawnCd <= 0 && alive() < wanted()) { spawn(0); spawnCd = 1.2; }
  }
  var maxV = phone ? 130 : 230;
  for (i = ships.length - 1; i >= 0; i--) {
    s = ships[i];
    if (s.die >= 0) { s.die -= dt; if (s.die < 0) { explodeShip(s); continue; } }
    s.age += dt;
    if (s.age < 0) continue;
    s.hit = Math.max(0, s.hit - dt);
    s.roll += s.spin * dt; s.spin -= s.roll * 40 * dt; s.spin *= Math.pow(.01, dt); s.roll *= Math.pow(.2, dt);
    s.turn -= dt;
    if (s.turn <= 0 && !s.flee) waypoint(s);
    s.vx += ((s.tx - s.x) * (s.flee ? .5 : 1.5) - s.vx * 1.7) * dt;
    s.vy += ((s.ty - s.y) * (s.flee ? .5 : 1.5) - s.vy * 1.7) * dt;
    var v = Math.hypot(s.vx, s.vy), cap = s.flee ? maxV * 3 : s.age < .8 ? maxV * 2 : maxV;
    if (v > cap) { s.vx *= cap / v; s.vy *= cap / v; }
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.z += (s.tz - s.z) * Math.min(1, dt * 1.1);
    if (!s.flee) { r = width(s) * .45; s.x = clamp(s.x, r, W - r); s.y = clamp(s.y, r, H - r); }
    else if (s.x < -90 || s.x > W + 90 || s.y < -90 || s.y > H + 90) { ships.splice(i, 1); continue; }
    if (s.hp < 3 && Math.random() < (3 - s.hp) * 9 * dt) part(SMOKE, s.x - width(s) * .25, s.y, rnd(-8, 8), rnd(-24, -6), rnd(.5, 1), width(s) * .06, width(s) * .2, .85, false);
    if (s.hp < 2 && Math.random() < 14 * dt) part(FIRE, s.x + rnd(.05, .35) * width(s), s.y + rnd(.05, .2) * width(s), rnd(-10, 10), rnd(-30, -6), rnd(.2, .45), width(s) * .12, 1, .95, true);
    /* выстрел прямо в экран */
    if (battle && !s.flee && s.die < 0 && s.age > .8) {
      s.fire -= dt;
      if (s.fire <= 0 && shotCd <= 0 && bolts.length < (phone ? 4 : 7)) {
        var x0 = s.x, y0 = s.y + width(s) * .17;
        bolts.push({ x0: x0, y0: y0, x1: clamp(x0 + rnd(-.2, .2) * W, 20, W - 20), y1: clamp(y0 + rnd(-.1, .24) * H, 40, H - 30),
          t: 0, dur: rnd(1, 1.35), w: width(s) });
        s.fire = rnd(1.8, 3.8); shotCd = phone ? .5 : .4; shotsFired++;
        spots.push({ x: x0, y: y0, r: width(s) * .3, t: 0, dur: .12, img: BOLT, a: 1 });
      }
    }
  }
  shotCd -= dt;
  for (i = bolts.length - 1; i >= 0; i--) {
    var b = bolts[i];
    b.t += dt;
    if (b.t < b.dur) continue;
    bolts.splice(i, 1);
    var R = phone ? 68 : 112;
    spots.push({ x: b.x1, y: b.y1, r: R, t: 0, dur: .34, img: BOLT, a: rmq.matches ? .45 : .8, hit: true, seed: rnd(0, TAU) });
    screenFlash(.1, .2, '150,255,170');
    if (!rmq.matches) shake = Math.max(shake, phone ? 3 : 5);
  }

  /* частицы, обломки, кольца, вспышки */
  for (i = parts.length - 1; i >= 0; i--) {
    var p = parts[i];
    p.t += dt;
    if (p.t >= p.life) { parts.splice(i, 1); continue; }
    var f = Math.pow(1 / (1 + p.drag), dt);
    p.vx *= f; p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (i = bits.length - 1; i >= 0; i--) {
    var q = bits[i];
    q.t += dt;
    if (q.t >= q.life) { bits.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt; q.vx *= Math.pow(.62, dt); q.vy *= Math.pow(.62, dt);
    q.trail -= dt;
    if (q.trail <= 0 && q.w > 14) { q.trail = .09; part(FIRE, q.x, q.y, 0, 0, .35, q.w * .22, 1, .7, true); }
  }
  for (i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t >= rings[i].dur) rings.splice(i, 1); }
  for (i = spots.length - 1; i >= 0; i--) { spots[i].t += dt; if (spots[i].t >= spots[i].dur) spots.splice(i, 1); }
  for (i = later.length - 1; i >= 0; i--) { later[i].t -= dt; if (later[i].t <= 0) { later[i].fn(); later.splice(i, 1); } }
  if (flash) { flash.t += dt; if (flash.t >= flash.dur) flash = null; }
  if (boomT >= 0) {
    boomT += dt;
    if (boomFlash && (screenFlash(.34, .7, '255,238,205') || rmq.matches || boomT > .8)) boomFlash = false;
    if (boomT > 4.5) boomT = -1;
  }
  shake *= Math.pow(.004, dt);
}

/* ---------- кадр ---------- */

function draw() {
  var i, s;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  var ox = 0, oy = 0;
  if (shake > .5) { ox = rnd(-shake, shake); oy = rnd(-shake, shake); }
  g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);

  if (star) {
    var a = Math.min(1, star.age / 1.1), sc = .7 + .3 * a, x = star.x + star.jx, y = star.y + star.jy;
    if (star.out >= 0) { var o = star.out / 3; a *= 1 - o; sc *= 1 - .55 * o; y -= o * o * 60; }
    var d = star.d * sc * (1 + star.pop * .035), k = d / (SR * 2);
    g.globalAlpha = a;
    g.drawImage(SHOWN, x - SPR / 2 * k, y - SPR / 2 * k, SPR * k, SPR * k);
    if (level >= 3) {                      // дышащий жар из пробоин
      g.globalCompositeOperation = 'lighter';
      var beat = .75 + .25 * Math.sin(star.age * 7);
      for (i = 2; i < level; i++) {
        var e = EMIT[i];
        if (e && e[2]) dab(FIRE, x + e[0] * d / 2, y + e[1] * d / 2, d * (i === 8 ? .3 : .11), a * (i === 8 ? .6 : .4) * beat);
      }
      g.globalCompositeOperation = 'source-over';
    }
  }

  for (i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.add) continue;
    var u = p.t / p.life;
    dab(p.img, p.x, p.y, p.r0 + (p.r1 - p.r0) * u, p.a * Math.min(1, u * 6) * (1 - u));
  }

  ships.slice().sort(function (m, n) { return m.z - n.z; }).forEach(function (s) {
    if (s.age < 0) return;
    var w = width(s), img = fighters()[3 - s.hp] || fighters()[2], k = w / 250;
    g.save();
    g.globalAlpha = Math.min(1, s.age * 5) * (.72 + .28 * s.z);
    g.translate(s.x, s.y + Math.sin(s.age * 3 + s.ph) * 2);
    g.rotate(clamp(s.vx / 700, -.34, .34) + s.roll * .35);
    g.scale(1 - Math.min(.28, Math.abs(s.vx) / 900), 1);
    g.drawImage(img, -140 * k, -120 * k, 280 * k, 240 * k);
    if (s.hit > 0) { g.globalCompositeOperation = 'lighter'; g.drawImage(img, -140 * k, -120 * k, 280 * k, 240 * k); dab(WHITE, 0, 0, w * .5, s.hit * 5); }
    g.restore();
  });

  /* обломки */
  for (i = 0; i < bits.length; i++) {
    var q = bits[i], left = 1 - q.t / q.life, gr = 1 + q.grow * q.t;
    g.save(); g.globalAlpha = Math.min(1, left * 2.2); g.translate(q.x, q.y); g.rotate(q.a);
    g.drawImage(q.cv, -q.w * gr / 2, -q.h * gr / 2, q.w * gr, q.h * gr); g.restore();
  }

  g.globalCompositeOperation = 'lighter';
  for (i = 0; i < parts.length; i++) {
    var f = parts[i];
    if (!f.add) continue;
    var uf = f.t / f.life;
    dab(f.img, f.x, f.y, f.r0 + (f.r1 - f.r0) * uf, f.a * (1 - uf * uf));
  }
  /* заряды: растут и расходятся, будто летят в стекло */
  g.lineCap = 'round';
  for (i = 0; i < bolts.length; i++) {
    var b = bolts[i], t = b.t / b.dur;
    var at = function (v) { var e = Math.pow(Math.max(0, v), 2.3); return { x: b.x0 + (b.x1 - b.x0) * e, y: b.y0 + (b.y1 - b.y0) * e, e: e }; };
    var head = at(t), tail = at(t - .16);
    var rr = 2.5 + (phone ? 15 : 24) * head.e, gap = b.w * .11 + (phone ? 22 : 46) * head.e;
    [-1, 1].forEach(function (side) {
      var hx = head.x + side * gap, hy = head.y, tx = tail.x + side * (b.w * .11 + (gap - b.w * .11) * .45), ty = tail.y;
      g.globalAlpha = .55; g.strokeStyle = '#3ce86c'; g.lineWidth = rr * .8;
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(hx, hy); g.stroke();
      g.globalAlpha = .9; g.strokeStyle = '#dcffe0'; g.lineWidth = rr * .26; g.stroke();
      dab(BOLT, hx, hy, rr * 1.7, 1);
    });
  }
  for (i = 0; i < spots.length; i++) {
    var sp = spots[i], k1 = sp.t / sp.dur, fade = 1 - k1;
    dab(sp.img, sp.x, sp.y, sp.r * (.55 + .6 * Math.sqrt(k1)), sp.a * fade);
    if (sp.hit) {
      dab(WHITE, sp.x, sp.y, sp.r * .3, sp.a * fade);
      g.globalAlpha = fade * .8; g.strokeStyle = '#d6ffdc'; g.lineWidth = 2;
      for (var j = 0; j < 7; j++) {
        var an = sp.seed + j * .9 + Math.sin(sp.seed * 9 + j) * .4, r0 = sp.r * .16, r1 = sp.r * (.35 + .45 * Math.abs(Math.sin(sp.seed * 5 + j * 2))) * (.6 + k1);
        g.beginPath(); g.moveTo(sp.x + Math.cos(an) * r0, sp.y + Math.sin(an) * r0); g.lineTo(sp.x + Math.cos(an) * r1, sp.y + Math.sin(an) * r1); g.stroke();
      }
    }
  }
  for (i = 0; i < rings.length; i++) {
    var rg = rings[i];
    if (rg.t < 0) continue;
    var kk = rg.t / rg.dur, rad = rg.max * (1 - Math.pow(1 - kk, 2.4));
    g.beginPath(); g.ellipse(rg.x, rg.y, rad, rad * rg.flat, rg.flat < 1 ? -.28 : 0, 0, TAU);
    [[5.5, .07, '#ff6a1e'], [2.8, .15, '#ff8f36'], [1.2, .34, '#ffc276'], [.35, .85, '#fff0d0']].forEach(function (l) {
      g.globalAlpha = (1 - kk) * l[1]; g.strokeStyle = l[2]; g.lineWidth = rg.w * l[0] * (1 - kk * .7) + 1; g.stroke();
    });
  }
  g.globalCompositeOperation = 'source-over';
  if (flash && !rmq.matches) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(' + flash.rgb + ',' + (flash.a * (1 - flash.t / flash.dur)).toFixed(3) + ')';
    g.fillRect(0, 0, cv.width, cv.height);
  }
  g.globalAlpha = 1;
}

/* ---------- цикл и паузы ---------- */

function overlayOpen() { var o = doc.getElementById('overlay'); return !!o && !o.hidden; }
function paused() { return doc.hidden || overlayOpen(); }
function busyNow() { return !!(star || ships.length || bolts.length || parts.length || bits.length || spots.length || rings.length || later.length || flash || boomT >= 0); }

var raf = 0, last = 0;
function frame(ts) {
  raf = 0;
  var held = paused();
  doc.documentElement.classList.toggle('ds-touch', !held && !!(star || battle));
  if (!held) {
    var real = last ? Math.min(.25, Math.max(0, (ts - last) / 1000)) : .016;
    update(Math.min(.05, real), real);
    draw();
  }
  last = held ? 0 : ts;
  if (busyNow()) raf = requestAnimationFrame(frame);
  else sleep();
}
function wake() { cv.style.display = 'block'; if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function sleep() { cv.style.display = 'none'; doc.documentElement.classList.remove('ds-touch'); last = 0; }

/* пока станции нет, время ожидания считаем редким таймером: без кадров впустую */
var tick = performance.now();
setInterval(function () {
  var now = performance.now(), dt = Math.min(.5, (now - tick) / 1000);
  tick = now;
  if (destroyed || star || paused()) return;
  waitLeft -= dt;
  if (waitLeft <= 0) appear();
}, 200);

/* ---------- нажатия ---------- */

var swallow = null;
window.addEventListener('pointerdown', function (e) {
  swallow = null;
  if (e.button > 0 || paused() || (!star && !ships.length)) return;
  var t = e.target;
  if (t && t.closest && t.closest('#music, .overlay')) return;
  var x = e.clientX, y = e.clientY, found = null;
  ships.forEach(function (s) {
    if (s.age > .45 && s.die < 0 && Math.hypot(s.x - x, s.y - y) <= radius(s) && (!found || s.z > found.z)) found = s;
  });
  if (found) hitShip(found, x, y);
  else if (star && star.out < 1.5 && Math.hypot(star.x - x, star.y - y) <= Math.max(26, star.d / 2)) {
    if (star.out >= 0) star.out = -1;      // поймали на уходе
    hitStar(x, y);
  } else return;
  e.preventDefault();
  e.stopPropagation();
  swallow = { x: x, y: y, at: performance.now() };
  wake();
}, true);
/* щелчок после попадания не должен дойти до ели. Слушаем на document: музыка по первому нажатию (main.js) успевает сработать */
doc.addEventListener('click', function (e) {
  if (!swallow || !e.detail) return;
  var s = swallow; swallow = null;
  if (performance.now() - s.at > 1500 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 40) return;
  e.preventDefault();
  e.stopPropagation();
}, true);
doc.addEventListener('dblclick', function (e) { if (star || battle) e.preventDefault(); }, true);

var rt = null;
window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
resize();

window.DeathStar = {
  state: function () {
    return {
      clicks: clicks, damage: level, destroyed: destroyed, visible: !!star, leaving: !!star && star.out >= 0,
      fighting: battle, paused: paused(),
      star: star ? { x: star.x, y: star.y, r: star.d / 2 } : null,
      boom: boomAt,
      ships: ships.filter(function (s) { return !s.flee && s.age >= 0; }).map(function (s) {
        return { id: s.id, x: s.x, y: s.y, r: radius(s), hp: s.hp, z: s.z, ready: s.age > .45 && s.die < 0 };
      }),
      shotsFired: shotsFired, bolts: bolts.length, screenFlashes: screenFlashes, minFlashGap: minFlashGap, maxFlashAlpha: maxFlashAlpha,
      particles: parts.length, pieces: bits.length, active: !!raf
    };
  }
};
})();
