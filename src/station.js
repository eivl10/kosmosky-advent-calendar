/* Ель-космолёт: крона, ствол с двигателями, коробки на ветках и игрушки в невесомости под елью.
   Все размеры в логических единицах 760 x 1056; layout(k) переводит их в пиксели. */
(function () {
'use strict';

var W = 760, H = 1056, CX = 380, PIVOT_Y = 520;
var host, stage, rig, opts, K = 0, RES = 1;
var backC, tetherC, treeC, lightA, lightB, lightC, lamps = [], twinkles = [], flames = [], orns = [], boxes = [], noise = null, images = {};
var RM = false;

function rnd(a, b) { return a + Math.random() * (b - a); }
var seed = 7;
function srnd(a, b) { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }

/* ---------- общие помощники canvas ---------- */
function setCanvas(c, x, y, w, h) {
  c.width = Math.max(1, Math.round(w * K * RES)); c.height = Math.max(1, Math.round(h * K * RES));
  c.style.left = (x * K) + 'px'; c.style.top = (y * K) + 'px';
  c.style.width = (w * K) + 'px'; c.style.height = (h * K) + 'px';
  var g = c.getContext('2d');
  g.setTransform(c.width / w, 0, 0, c.height / h, -x * c.width / w, -y * c.height / h);
  return g;
}
function poly(g, pts) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
function lin(g, x0, y0, x1, y1, stops) {
  var gr = g.createLinearGradient(x0, y0, x1, y1);
  for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
  return gr;
}
function rad(g, x, y, r0, r1, stops, x1, y1) {
  var gr = g.createRadialGradient(x, y, r0, x1 === undefined ? x : x1, y1 === undefined ? y : y1, r1);
  for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
  return gr;
}
function ellipse(g, x, y, rx, ry, fill) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } }
function line(g, x0, y0, x1, y1, color, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
function makeNoise() {
  var c = document.createElement('canvas'); c.width = c.height = 128;
  var g = c.getContext('2d'), d = g.createImageData(128, 128);
  for (var i = 0; i < d.data.length; i += 4) {
    var v = srnd(0, 255) | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 128 ? 255 : 0;
    d.data[i + 3] = Math.abs(v - 128) * .55 | 0;
  }
  g.putImageData(d, 0, 0);
  return c;
}
/* зерно поверхности внутри уже построенного контура */
function grain(g, alpha) {
  g.save(); g.clip(); g.globalAlpha = alpha; g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(-300, -300, 1500, 1500); g.restore();
}

/* ---------- ствол-корабль: кольца, иллюминаторы, стабилизаторы, двигатели ---------- */
function glowSpot(g, x, y, rx, ry, rgb, a) {
  g.save(); g.translate(x, y); g.scale(rx, ry);
  ellipse(g, 0, 0, 1, 1, rad(g, 0, 0, 0, 1, [[0, 'rgba(' + rgb + ',' + a + ')'], [1, 'rgba(' + rgb + ',0)']]));
  g.restore();
}
var LAMP_RGB = [['255,205,104', '#fff0c4'], ['47,220,200', '#c8fff6'], ['255,244,214', '#ffffff'], ['72,214,120', '#d2ffe0'], ['90,150,255', '#d6e6ff']];
function drawBulb(g, x, y, k, r, halo) {
  var c = LAMP_RGB[k % LAMP_RGB.length];
  ellipse(g, x, y, halo, halo, rad(g, x, y, 0, halo, [[0, 'rgba(' + c[0] + ',.9)'], [.38, 'rgba(' + c[0] + ',.36)'], [1, 'rgba(' + c[0] + ',0)']]));
  ellipse(g, x, y, r, r * 1.25, 'rgb(' + c[0] + ')');
  ellipse(g, x + r * .15, y - r * .2, r * .55, r * .7, c[1]);
}
function trunkHalf(y) { return 8 + (y - 90) / (864 - 90) * 44; }
var TITAN = [[0, '#0e1640'], [.3, '#33418f'], [.66, '#8fd0f0'], [.82, '#f4e2bc'], [1, '#3a2868']];
function ring(g, y, h) { /* металлический пояс на стволе с заклёпками */
  var a = trunkHalf(y) + 7, b = trunkHalf(y + h) + 7;
  g.beginPath(); g.moveTo(CX - a, y); g.quadraticCurveTo(CX, y + 9, CX + a, y); g.lineTo(CX + b, y + h); g.quadraticCurveTo(CX, y + h + 11, CX - b, y + h); g.closePath();
  g.fillStyle = lin(g, CX - b, 0, CX + b, 0, TITAN); g.fill();
  g.strokeStyle = 'rgba(232,196,120,.9)'; g.lineWidth = 1.6; g.stroke();
  for (var i = -3; i <= 3; i++) ellipse(g, CX + i * a / 3.5, y + h / 2 + 7 - Math.abs(i) * .9, 2.2, 2.2, '#e9f4ff');
}
function porthole(g, x, y, r) {
  ellipse(g, x, y, r + 9, r + 9, rad(g, x, y, r, r + 22, [[0, 'rgba(255,200,100,.45)'], [1, 'rgba(255,200,100,0)']]));
  ellipse(g, x, y, r + 6, r + 6, lin(g, x - r, y + r, x + r, y - r, [[0, '#5c3f10'], [.55, '#d9ab4c'], [.82, '#fff0c0'], [1, '#8a6420']]));
  ellipse(g, x, y, r, r, rad(g, x - r * .2, y + r * .3, 1, r * 1.4, [[0, '#fff3c8'], [.5, '#ffbe55'], [1, '#6a3412']]));
  line(g, x - r, y, x + r, y, 'rgba(60,34,8,.8)', 2.4); line(g, x, y - r, x, y + r, 'rgba(60,34,8,.8)', 2.4);
  g.beginPath(); g.arc(x, y, r * .68, -1.35, -.25); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.4; g.stroke();
}
function fin(g, side) {
  g.save(); g.translate(CX, 0); g.scale(side, 1);
  g.beginPath(); g.moveTo(40, 756); g.bezierCurveTo(92, 782, 122, 826, 126, 904); g.quadraticCurveTo(88, 866, 48, 860); g.closePath();
  g.fillStyle = lin(g, 40, 860, 126, 790, [[0, '#14205c'], [.45, '#1f7f93'], [.8, '#7fe6da'], [1, '#17406a']]); g.fill();
  g.strokeStyle = '#e8c176'; g.lineWidth = 2.4; g.stroke();
  line(g, 52, 786, 108, 872, 'rgba(235,248,255,.45)', 1.6);
  ellipse(g, 126, 904, 4.5, 4.5, side > 0 ? '#7dff9c' : '#ff9d6b'); glowSpot(g, 126, 904, 16, 16, side > 0 ? '125,255,156' : '255,157,107', .8);
  g.restore();
}
function nozzleBell(g, x, y, ang, size) {
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(size || 1, size || 1);
  ellipse(g, 0, -14, 21, 7, '#8fb6ee'); ellipse(g, 0, -12, 17, 5, '#101846');
  g.beginPath(); g.moveTo(-11, -12); g.quadraticCurveTo(-13, 8, -23, 24); g.lineTo(23, 24); g.quadraticCurveTo(13, 8, 11, -12); g.closePath();
  g.fillStyle = lin(g, -22, 0, 22, 0, TITAN); g.fill();
  for (var i = 1; i < 4; i++) line(g, -11 - i * 3, -4 + i * 7, 11 + i * 3, -4 + i * 7, 'rgba(0,0,0,.4)', 1.2);
  ellipse(g, 0, 24, 23, 5.5, '#c9dcf6'); ellipse(g, 0, 24, 19, 4, '#080c22'); ellipse(g, 0, 24, 11, 2.6, '#3a5a9a');
  g.restore();
}
/* боковой двигатель на кронштейне: капсула смотрит туда же, куда сопло */
function pod(g, n) {
  var a = n.a * Math.PI / 180, dx = -Math.sin(a), dy = Math.cos(a), s = n.s;
  var bx = n.x - dx * 24 * s, by = n.y - dy * 24 * s; /* центр раструба */
  var mx = bx - dx * 34 * s, my = by - dy * 34 * s;   /* центр капсулы */
  line(g, CX + (n.x < CX ? -20 : 20), my - 6, mx, my, '#56649c', 12 * s);
  line(g, CX + (n.x < CX ? -20 : 20), my - 9, mx, my - 3, '#c3d4f4', 2);
  g.save(); g.translate(mx, my); g.rotate(a);
  g.beginPath(); g.moveTo(-17 * s, 24 * s); g.lineTo(-17 * s, -8 * s); g.quadraticCurveTo(-15 * s, -30 * s, 0, -34 * s); g.quadraticCurveTo(15 * s, -30 * s, 17 * s, -8 * s); g.lineTo(17 * s, 24 * s); g.closePath();
  g.fillStyle = lin(g, -17 * s, 0, 17 * s, 0, TITAN); g.fill();
  line(g, -17 * s, -7 * s, 17 * s, -7 * s, '#e8c176', 3 * s); line(g, -17 * s, 13 * s, 17 * s, 13 * s, '#2fd0c0', 3 * s);
  g.restore();
  nozzleBell(g, bx, by, a, s);
}
function drawBack() {
  seed = 99;
  var g = setCanvas(backC, 0, 0, W, H);
  g.clearRect(0, 0, W, H);
  glowSpot(g, CX, 900, 210, 120, '80,150,255', .28);
  fin(g, -1); fin(g, 1);
  /* ствол с корой */
  poly(g, [[CX - 8, 90], [CX + 8, 90], [CX + 52, 864], [CX - 52, 864]]);
  g.fillStyle = lin(g, CX - 52, 0, CX + 52, 0, [[0, '#1a110b'], [.4, '#40291a'], [.72, '#8a6038'], [.9, '#b58a56'], [1, '#33200f']]); g.fill();
  g.save(); g.clip();
  for (var i = 0; i < 150; i++) {
    var y = srnd(560, 864), x = CX + srnd(-52, 52);
    line(g, x, y, x + srnd(-3, 3), y + srnd(10, 34), i % 3 ? 'rgba(20,10,4,.55)' : 'rgba(240,200,140,.35)', srnd(1, 2.6));
  }
  g.restore();
  NOZ.forEach(function (n) { pod(g, n); });
  ring(g, 646, 18); ring(g, 748, 16); ring(g, 838, 22);
  porthole(g, CX, 710, 22);
  porthole(g, CX - 17, 800, 9); porthole(g, CX + 17, 800, 9);
  nozzleBell(g, CX, 894, 0, 2.2);
  for (var k = 0; k < RIM.length; k++) drawBulb(g, RIM[k][0], RIM[k][1], k, 3.6, 10);
}
/* лампы на поясах ствола (мигающие точки добавлены в init) */
var RIM = (function () {
  var out = [];
  [[646, 18, 5], [748, 16, 4], [838, 22, 6]].forEach(function (r) {
    var half = trunkHalf(r[0]) + 7;
    for (var i = 0; i < r[2]; i++) out.push([CX + (i / (r[2] - 1) * 2 - 1) * half * .94, r[0] + r[1] + 3 - Math.pow(i / (r[2] - 1) * 2 - 1, 2) * 5 + 4]);
  });
  return out;
})();
/* мягкая тень под коробкой на ветке */
function drawPad(g, b) {
  g.save(); g.translate(b.x - 6, b.y + 2); g.scale(1, .26); ellipse(g, 0, 0, b.w * .8, b.w * .8, rad(g, 0, 0, b.w * .28, b.w * .8, [[0, 'rgba(0,8,6,.9)'], [1, 'rgba(0,8,6,0)']])); g.restore();
}

/* ---------- ёлка ---------- */
function treeR(y) { return clamp((y - 58) / (640 - 58) * 312, 10, 318); }
function bezQ(a, b, c, t) { var u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; }
function needles(g, p0, p1, p2, len, buckets) {
  var dist = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]), n = Math.max(7, dist / 3.4 | 0);
  for (var i = 1; i <= n; i++) {
    var t = i / n, a = bezQ(p0, p1, p2, t), b = bezQ(p0, p1, p2, Math.min(1, t + .02));
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (t >= 1) ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
    for (var s = -1; s <= 1; s += 2) {
      var d = ang + s * srnd(.45, 1.15), l = len * srnd(.7, 1.15) * (1 - t * .25);
      var r = srnd(0, 1), k = r < .34 ? 0 : (r < .75 ? 1 : 2);
      if (s > 0 && Math.cos(ang) > 0 && k === 2) k = 1; /* нижняя сторона ветки темнее */
      var q = buckets[k];
      q.push(a[0], a[1], a[0] + Math.cos(d) * l, a[1] + Math.sin(d) * l + srnd(0, 2.6));
    }
  }
}
function strokeBucket(g, q, color, w) {
  g.beginPath();
  for (var i = 0; i < q.length; i += 4) { g.moveTo(q[i], q[i + 1]); g.lineTo(q[i + 2], q[i + 3]); }
  g.strokeStyle = color; g.lineWidth = w; g.stroke();
}
function branch(g, p0, p1, p2, lf, cool, len) {
  var buckets = [[], [], []];
  g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); g.strokeStyle = '#1d1712'; g.lineWidth = 3; g.stroke();
  needles(g, p0, p1, p2, len, buckets);
  var dx = p2[0] - p0[0], dist = Math.hypot(dx, p2[1] - p0[1]);
  for (var i = 0; i < 4; i++) { /* боковые веточки */
    var t = .3 + i * .17, a = bezQ(p0, p1, p2, t), b = bezQ(p0, p1, p2, t + .04);
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (var s = -1; s <= 1; s += 2) {
      var d = ang + s * srnd(.55, .95), l = dist * (.36 - i * .05) * srnd(.8, 1.2);
      var e = [a[0] + Math.cos(d) * l, a[1] + Math.sin(d) * l * .75 + l * .16];
      needles(g, a, [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2 + 2], e, len * .82, buckets);
    }
  }
  var hue = cool ? 186 : 158 - lf * 14;
  strokeBucket(g, buckets[0], 'hsl(' + (hue + 8) + ',52%,' + (7 + lf * 9).toFixed(1) + '%)', 1.9);
  strokeBucket(g, buckets[1], 'hsl(' + hue + ',46%,' + (13 + lf * 20).toFixed(1) + '%)', 1.35);
  strokeBucket(g, buckets[2], 'hsl(' + (hue - 8) + ',' + (cool ? 50 : 40) + '%,' + (23 + lf * 35).toFixed(1) + '%)', .95);
}
var bulbs = [], tinsel = [];
/* спираль по ёлке: видимые передние куски, приглушённые задние и точки для ламп */
function spiral(phase, turns, y0, y1, grow, step) {
  var front = [], back = [], dots = [], seg = [], rear = null, travelled = step / 2, prev = null;
  for (var i = 0; i <= 700; i++) {
    var s = i / 700, y = y0 + s * (y1 - y0), a = s * Math.PI * 2 * turns + phase, R = treeR(y) * grow;
    var p = [CX + Math.sin(a) * R, y + Math.cos(a) * R * .17 + Math.abs(Math.sin(s * 70 + phase)) * 6];
    var isRear = Math.cos(a) < -.12;
    if (isRear !== rear) { seg = prev ? [prev] : []; (isRear ? back : front).push(seg); rear = isRear; }
    if (!isRear && prev) travelled += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    seg.push(p); prev = p;
    if (!isRear && travelled > step) { travelled = 0; dots.push([p[0], p[1] + 4]); }
  }
  return { front: front, back: back, dots: dots };
}
function thread(g, segs, color, w) {
  segs.forEach(function (seg) {
    g.beginPath(); seg.forEach(function (p, i2) { if (i2) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
    g.strokeStyle = color; g.lineWidth = w; g.stroke();
  });
}
function drawTinsel(g) { /* золотая и серебряная мишура */
  [[2.2, 3.2, 190, 596, .92, 'rgba(255,214,110,', 'rgba(255,244,200,'], [5.4, 2.7, 260, 628, .96, 'rgba(190,214,255,', 'rgba(255,255,255,']].forEach(function (t) {
    var sp = spiral(t[0], t[1], t[2], t[3], t[4], 40);
    thread(g, sp.back, t[5] + '.22)', 4);
    thread(g, sp.front, t[5] + '.6)', 3);
    sp.front.forEach(function (seg) {
      for (var i = 0; i < seg.length; i += 3) {
        for (var k = 0; k < 4; k++) {
          var a = srnd(0, 6.28), l = srnd(4, 10);
          line(g, seg[i][0], seg[i][1], seg[i][0] + Math.cos(a) * l, seg[i][1] + Math.sin(a) * l, (k % 2 ? t[5] : t[6]) + srnd(.45, .95).toFixed(2) + ')', 1);
        }
      }
    });
  });
}
function garland(g) {
  bulbs = [];
  [[.8, 3.8, 120, 606, .88], [.8 + Math.PI, 3.8, 150, 622, .9]].forEach(function (t) {
    var sp = spiral(t[0], t[1], t[2], t[3], t[4], 28);
    thread(g, sp.back, 'rgba(255,206,130,.22)', 1.2);
    thread(g, sp.front, 'rgba(10,14,8,.7)', 3.2);
    thread(g, sp.front, 'rgba(255,212,138,.7)', 1.2);
    bulbs = bulbs.concat(sp.dots);
  });
}
/* ---------- главная звезда: гранёные лучи в три слоя, в сердцевине чаша глюкофона, вокруг наклонное кольцо ---------- */
var STAR_Y = 62, RING = { rx: 86, ry: 23, rot: -.28, ms: 5400 };
var star = null, starGlow = null, starC = null, starFlash = null, starSparks = [], starRuns = [], KS = 1;
/* луч из двух граней: светлее та, что повёрнута к свету справа сверху */
function starRay(g, a, r, rb, half, lit, dark) {
  var tip = [Math.cos(a) * r, Math.sin(a) * r];
  [-1, 1].forEach(function (k) {
    var side = a + k * Math.PI / 2, c = Math.cos(side) * .6 - Math.sin(side) * .8 > 0 ? lit : dark;
    poly(g, [[0, 0], [Math.cos(a + k * half) * rb, Math.sin(a + k * half) * rb], tip]);
    g.fillStyle = lin(g, 0, 0, tip[0], tip[1], [[0, c[0]], [1, c[1]]]); g.fill();
  });
  line(g, 0, 0, tip[0], tip[1], 'rgba(255,255,244,.6)', .8);
}
function starRing(g, from, to, al) {
  g.beginPath(); g.ellipse(0, 0, RING.rx, RING.ry, RING.rot, from, to);
  g.strokeStyle = 'rgba(150,220,255,' + (.55 * al).toFixed(2) + ')'; g.lineWidth = 2.6; g.stroke();
  g.beginPath(); g.ellipse(0, 0, RING.rx - 3, RING.ry - 2, RING.rot, from, to);
  g.strokeStyle = 'rgba(255,226,150,' + (.9 * al).toFixed(2) + ')'; g.lineWidth = .9; g.stroke();
}
function drawTopper(g) {
  var i, TOP = [62, 47, 76, 47, 64, 47, 76, 47];
  starRing(g, Math.PI, Math.PI * 2, .6); /* дальняя половина кольца уходит за звезду */
  for (i = 0; i < 8; i++) starRay(g, i * Math.PI / 4 + Math.PI / 8, 57, 22, .42, ['#f4fbff', '#8fd0f0'], ['#6274bc', '#2c3c78']);
  for (i = 0; i < 8; i++) starRay(g, i * Math.PI / 4 - Math.PI / 2, TOP[i], 25, i % 2 ? .3 : .36, ['#fff8da', '#ffd466'], ['#c8901f', '#80580f']);
  for (i = 0; i < 16; i++) starRay(g, i * Math.PI / 8 + Math.PI / 16, 36, 23, .17, ['#ffffff', '#ffe9a6'], ['#e0b044', '#a87a1f']);
  for (i = 0; i < 8; i++) { /* лепестки-язычки по кругу */
    g.save(); g.rotate(i * Math.PI / 4 + Math.PI / 8);
    g.beginPath(); g.moveTo(-5.5, -20); g.lineTo(-5.5, -27); g.arc(0, -27, 5.5, Math.PI, 0); g.lineTo(5.5, -20); g.closePath();
    g.fillStyle = lin(g, -5.5, -32, 5.5, -22, [[0, '#a87a1f'], [.7, '#ffe089'], [1, '#fff8da']]); g.fill();
    g.strokeStyle = 'rgba(70,44,6,.8)'; g.lineWidth = 1; g.stroke();
    g.restore();
  }
  /* чаша: обод, купол из фиолетовой стали с прорезями, выпуклая середина */
  ellipse(g, -.8, 1.6, 25.5, 25.5, '#5c3f10');
  ellipse(g, 0, 0, 25, 25, rad(g, 9, -10, 1, 38, [[0, '#fff8da'], [.45, '#f2c45a'], [1, '#7a5512']]));
  ellipse(g, 0, 0, 21, 21, rad(g, 7, -9, 1, 31, [[0, '#c9a6f4'], [.3, '#7a45c4'], [.7, '#3b1368'], [1, '#14052a']]));
  tongues(g, 20, 'shmini', '#ffe9a6', 1.4);
  ellipse(g, 0, 0, 7.5, 7.5, rad(g, 2.4, -2.6, .5, 10, [[0, '#ffffff'], [.4, '#ffdb78'], [1, '#8a5f17']]));
  ellipse(g, 8, -11, 5, 2.2, 'rgba(255,255,255,.75)');
  starRing(g, 0, Math.PI, 1);
}
function ringAt(t) {
  var x = RING.rx * Math.cos(t), y = RING.ry * Math.sin(t), c = Math.cos(RING.rot), n = Math.sin(RING.rot);
  return 'translate(' + ((x * c - y * n) * KS).toFixed(1) + 'px,' + ((x * n + y * c) * KS).toFixed(1) + 'px)';
}
function layoutStar() {
  KS = Math.max(K, .56); /* на телефоне звезда не мельче */
  var side = Math.max(41, 104 * KS), mid = side / 2, res = Math.min(2, KS * RES * 1.0 + .4);
  var st = star.style;
  st.left = (CX * K - mid) + 'px'; st.top = (STAR_Y * K - mid) + 'px'; st.width = st.height = side + 'px';
  function place(node, dx, dy, w, h) { var q = node.style; q.left = (mid + dx * KS - w / 2) + 'px'; q.top = (mid + dy * KS - h / 2) + 'px'; q.width = w + 'px'; q.height = h + 'px'; }
  var w = 200, h = 150;
  starC.width = Math.max(1, Math.round(w * KS * res)); starC.height = Math.max(1, Math.round(h * KS * res));
  place(starC, 0, 0, w * KS, h * KS);
  var g = starC.getContext('2d');
  g.setTransform(KS * res, 0, 0, KS * res, w / 2 * KS * res, h / 2 * KS * res);
  drawTopper(g);
  place(starGlow, 0, 0, 200 * KS, 200 * KS);
  place(starFlash, 13, -15, 80 * KS, 80 * KS);
  starRuns.forEach(function (r) { r.cancel(); });
  starRuns = [];
  starSparks.forEach(function (sp, i) {
    var size = Math.max(4, 7 * KS) * (i ? .75 : 1);
    place(sp, 0, 0, size, size);
    var frames = [];
    for (var n = 0; n <= 32; n++) {
      var t = n / 32 * Math.PI * 2;
      frames.push({ transform: ringAt(t), opacity: Math.sin(t) >= -.05 ? 1 : .28 });
    }
    sp.style.transform = ringAt(.5 + i * 1.1);
    if (!RM && sp.animate) starRuns.push(sp.animate(frames, { duration: RING.ms, iterations: Infinity, delay: -i * RING.ms / 3 }));
  });
}
/* волна от звезды по нажатию */
function starWave() {
  if (RM) return;
  var size = 460 * K;
  [['#FFE9A6', 0], ['#2FD0C0', 190], ['#FFFFFF', 380]].forEach(function (w) {
    setTimeout(function () {
      dot(CX, STAR_Y, size, 'border:2px solid ' + w[0], [{ transform: 'scale(.12)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], 1400);
    }, w[1]);
  });
  if (starC.animate) starC.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18) rotate(8deg)', offset: .3 }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out' });
}
function drawTree() {
  seed = 4242;
  var g = setCanvas(treeC, 0, 0, W, 720);
  g.clearRect(0, 0, W, 720);
  g.lineCap = 'round';
  /* плотная сердцевина, чтобы крона не просвечивала */
  g.beginPath(); g.moveTo(CX, 96);
  for (var y = 130; y <= 605; y += 25) g.lineTo(CX + treeR(y) * (y % 50 === 30 ? .66 : .53), y + 8);
  g.lineTo(CX + 54, 628); g.lineTo(CX - 54, 628);
  for (var y2 = 605; y2 >= 130; y2 -= 25) g.lineTo(CX - treeR(y2) * (y2 % 50 === 30 ? .66 : .53), y2 + 8);
  g.closePath(); g.fillStyle = '#04150f'; g.fill();

  var levels = 18;
  for (var i = 0; i < levels; i++) {
    var f = i / (levels - 1), base = 606 - f * 498 - (i % 2) * 4, R = treeR(base + 16);
    /* тень яруса на ветки ниже */
    g.save(); g.globalCompositeOperation = 'source-atop';
    g.translate(CX, base + R * .14); g.scale(1, .22);
    ellipse(g, 0, 0, R * 1.02, R * 1.02, rad(g, 0, 0, R * .35, R * 1.02, [[0, 'rgba(0,6,8,.76)'], [1, 'rgba(0,6,8,0)']]));
    g.restore();
    var n = Math.round(15 - f * 9), turn = srnd(0, 6.28), list = [];
    for (var j = 0; j < n; j++) list.push(turn + j * Math.PI * 2 / n + srnd(-.16, .16));
    list.sort(function (a, b) { return Math.cos(a) - Math.cos(b); });
    list.forEach(function (th) {
      var sn = Math.sin(th), z = Math.cos(th), len = R * srnd(.82, 1.04);
      var p0 = [CX + sn * 5, base - R * .28];
      var p2 = [CX + sn * len, base + R * .02 + z * R * .13 + srnd(-5, 7)];
      var p1 = [CX + sn * len * .52, base - R * .02 + z * R * .1];
      var lf = clamp(.42 + sn * .34 + z * .2 + f * .08 + srnd(-.08, .08), .04, 1);
      branch(g, p0, p1, p2, lf, sn < -.62, clamp(7 + R * .026, 7, 13.5));
      if (z > -.2 && srnd(0, 1) < .6) { ellipse(g, p2[0], p2[1], 1.5, 1.2, sn < 0 ? 'rgba(130,190,255,.7)' : 'rgba(236,250,240,.8)'); }
    });
  }
  /* верхушка */
  for (var t = 0; t < 7; t++) { var ta = (t - 3) * .23; branch(g, [CX, 128], [CX + ta * 22, 108], [CX + ta * 40, 100 + Math.abs(ta) * 46], .55 + ta * .4, ta < -.4, 7); }
  /* общий свет: тёплый справа сверху, холодный слева снизу */
  g.save(); g.globalCompositeOperation = 'source-atop';
  g.fillStyle = lin(g, 640, 130, 110, 660, [[0, 'rgba(255,214,150,.2)'], [.4, 'rgba(255,214,150,0)'], [.68, 'rgba(40,90,200,0)'], [1, 'rgba(40,90,200,.3)']]);
  g.fillRect(0, 0, W, 720); g.restore();
  seed = 5150;
  drawTinsel(g);
  garland(g);
  bulbs.forEach(function (p, i) { ellipse(g, p[0], p[1], 5, 6.5, 'rgba(' + LAMP_RGB[(i * 3 + (i >> 2)) % 5][0] + ',.75)'); });
  boxes.forEach(function (b) { if (!b.toy) drawPad(g, b); });
}
function drawLights() {
  [lightA, lightB, lightC].forEach(function (c, n) {
    var g = setCanvas(c, 0, 0, W, 720);
    g.clearRect(0, 0, W, 720);
    bulbs.forEach(function (p, i) {
      if (i % 3 !== n) return;
      drawBulb(g, p[0], p[1], (i * 3 + (i >> 2)) % 5, 6, 23);
    });
  });
}
/* ---------- украшения на ёлке: x, y (центр), диаметр, модель, пасхалка (-1 нет), вид, цвет ---------- */
var ORNS = [
  [372, 268, 46, 'gong', 0, 'gong'],
  [350, 408, 84, 'nw15', -1, 'top'],
  [502, 448, 56, 'woody', -1, 'wood', 'light'],
  [190, 592, 70, 'sh15', 2, 'saucer', 'bronze'],
  [316, 590, 76, 'sh10', 1, 'top'],
  [446, 622, 80, 'oceanic', -1, 'top']
];
var NAMES = { nw15: 'New Wave 15', sh10: 'Shelton 10', shmini: 'Shelton Mini', sh15: 'Shelton 15', oceanic: 'Oceanic', woody: 'Woody drum', gong: 'Mini gong' };
function nameOf(id) {
  if (id === 'gong') return opts.lang === 'ru' ? 'Мини-гонг' : 'Mini gong';
  var a = opts.assets.orn[id];
  return (a && a.name) || NAMES[id];
}
/* цвет стали: тень, основной, блик, прорези */
var STEEL = {
  violet: ['#12031f', '#3b1368', '#8a55cc', '#e6d2ff'],
  emerald: ['#022b1d', '#0b8a5a', '#74e8b4', '#eafff5'],
  turquoise: ['#07646a', '#19c4bc', '#c4fff4', '#043338'],
  bronze: ['#3a2106', '#a86f2a', '#ffd999', '#2c1703'],
  silver: ['#4d586b', '#bac5d6', '#ffffff', '#263044']
};
function lightDisc(g, x, y, r, soft) { /* общий свет на инструменте */
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
  g.fillStyle = lin(g, x + r, y - r, x - r, y + r, [[0, 'rgba(255,224,168,.34)'], [.38, 'rgba(255,224,168,0)'], [.66, 'rgba(10,20,70,0)'], [1, soft ? 'rgba(0,6,20,.22)' : 'rgba(14,30,100,.28)']]);
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
  g.beginPath(); g.arc(x, y, r - .8, -1.3, -.1); g.strokeStyle = 'rgba(255,240,210,.9)'; g.lineWidth = 1.4; g.stroke();
  g.beginPath(); g.arc(x, y, r - .8, 1.8, 2.9); g.strokeStyle = soft ? 'rgba(150,195,255,.45)' : 'rgba(90,150,255,.8)'; g.lineWidth = 1.2; g.stroke();
}
function uSlit(g, a, dist, w, len, color, lw) {
  g.save(); g.rotate(a);
  g.beginPath(); g.moveTo(-w / 2, -dist + len); g.lineTo(-w / 2, -dist + w / 2); g.arc(0, -dist + w / 2, w / 2, Math.PI, 0); g.lineTo(w / 2, -dist + len);
  g.strokeStyle = color; g.lineWidth = lw; g.stroke(); g.restore();
}
/* рисунок язычков по модели: у Oceanic длинные дуги с жилкой, у Shelton «лапки», у New Wave частые */
function tongues(g, r, model, color, lw) {
  var i, a;
  if (model === 'oceanic') {
    uSlit(g, 0, r * .38, r * .3, r * .78, color, lw);
    line(g, 0, -r * .16, 0, r * .4, color, lw * .8);
    for (i = 0; i < 8; i++) {
      a = i * Math.PI / 4 + Math.PI / 8;
      uSlit(g, a, r * .86, r * .25, r * .44, color, lw);
      g.save(); g.rotate(a); line(g, 0, -r * .72, 0, -r * .44, color, lw * .8); g.restore();
    }
    return;
  }
  var many = model === 'nw15', n = many ? 11 : 8;
  for (i = 0; i < n; i++) {
    a = i * Math.PI * 2 / n + Math.PI / n;
    uSlit(g, a, r * .82, r * (many ? .2 : .3), r * (many ? .36 : .32), color, lw);
    if (!many) uSlit(g, a, r * .74, r * .1, r * .24, color, lw * .75);
  }
  uSlit(g, 0, r * .32, r * .32, r * .58, color, lw);
}
/* вид сверху: фото для New Wave 15 и Shelton 10, матовая морская краска для Oceanic */
function drawTop(g, o) {
  var r = o.d / 2, im = images[o.model];
  ellipse(g, -1, 2.4, r, r, '#030a14');
  if (o.model === 'oceanic') {
    ellipse(g, 0, 0, r, r, rad(g, r * .35, -r * .4, 1, r * 1.7, [[0, '#7fa9b5'], [.34, '#44727f'], [.8, '#2a5260'], [1, '#183743']]));
    grain(g, .2);
    tongues(g, r, 'oceanic', '#031017', Math.max(1.3, r * .065));
    g.beginPath(); g.arc(0, 0, r - 1.8, 0, 7); g.strokeStyle = 'rgba(190,225,232,.75)'; g.lineWidth = 2.2; g.stroke();
  } else if (im) {
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip();
    g.filter = 'contrast(1.55) brightness(.94) saturate(1.1)'; g.drawImage(im, -r, -r, o.d, o.d); g.filter = 'none';
    g.restore();
  } else {
    ellipse(g, 0, 0, r, r, rad(g, r * .3, -r * .4, 1, r * 1.6, [[0, '#dbe3ff'], [.4, '#5a70c8'], [1, '#17235c']]));
    tongues(g, r, o.model, '#050a20', Math.max(1, r * .06));
  }
  lightDisc(g, 0, 0, r, false);
}

/* вид сбоку: две стальные чаши, сваренные по ободу */
function drawSaucer(g, o) {
  var d = o.d, rx = d * .65, c = STEEL[o.tone];
  function upper() { g.beginPath(); g.moveTo(-rx, 0); g.bezierCurveTo(-rx * .8, -d * .43, rx * .8, -d * .43, rx, 0); g.closePath(); }
  g.beginPath(); g.moveTo(-rx, 0); g.bezierCurveTo(-rx * .7, d * .47, rx * .7, d * .47, rx, 0); g.closePath();
  g.fillStyle = lin(g, -rx, d * .2, rx, 0, [[0, c[1]], [.2, c[0]], [.62, c[1]], [.84, c[2]], [1, c[0]]]); g.fill();
  upper();
  g.fillStyle = lin(g, -rx * .5, d * .06, rx * .35, -d * .34, [[0, c[0]], [.45, c[1]], [.85, c[2]], [1, c[1]]]); g.fill();
  g.save(); upper(); g.clip();
  g.translate(0, -d * .2); g.scale(1, .24); tongues(g, rx * .72, o.model, c[3], Math.max(2.4, d * .06));
  g.restore();
  line(g, -rx, 0, rx, 0, '#050814', Math.max(1.6, d * .045));
  line(g, -rx * .96, d * .035, rx * .96, d * .035, c[2], 1);
  upper(); g.strokeStyle = 'rgba(255,240,215,.7)'; g.lineWidth = 1; g.stroke();
  g.save(); g.translate(rx * .4, -d * .17); g.rotate(.3); ellipse(g, 0, 0, d * .15, d * .035, 'rgba(255,255,255,.75)'); g.restore();
  ellipse(g, -rx * .55, d * .14, d * .05, d * .05, '#d9b566');
  ellipse(g, -rx * .55, d * .14, d * .022, d * .022, '#3a2706');
}
var WOOD = { light: ['#8d6534', '#d6ad6e', '#f6e2b2'], mid: ['#43270f', '#8f5f2f', '#c8965a'] };
/* деревянный корпус: волокна по стенке, годовые кольца и прорези на крышке */
function drawWood(g, o) {
  var d = o.d, rx = d * .58, ry = d * .21, y0 = -d * .24, y1 = d * .25, c = WOOD[o.tone], i;
  function body() {
    g.beginPath(); g.moveTo(-rx, y0);
    g.quadraticCurveTo(-rx * 1.1, (y0 + y1) / 2, -rx * .94, y1);
    g.ellipse(0, y1, rx * .94, ry, 0, Math.PI, 0, true);
    g.quadraticCurveTo(rx * 1.1, (y0 + y1) / 2, rx, y0);
    g.closePath();
  }
  body(); g.fillStyle = lin(g, -rx, 0, rx, 0, [[0, c[0]], [.18, c[0]], [.62, c[1]], [.82, c[2]], [1, c[0]]]); g.fill();
  g.save(); body(); g.clip();
  for (i = 0; i < 9; i++) { /* волокна идут вдоль стенки */
    var yy = y0 + ry * .5 + i * (y1 - y0) / 8 + srnd(-1.5, 1.5);
    g.beginPath(); g.moveTo(-rx * 1.1, yy);
    g.bezierCurveTo(-rx * .4, yy + ry * srnd(.7, 1.2), rx * .4, yy + ry * srnd(.7, 1.2), rx * 1.1, yy + srnd(-2, 2));
    g.strokeStyle = i % 3 === 1 ? 'rgba(255,236,196,.45)' : 'rgba(52,28,8,.55)'; g.lineWidth = srnd(.6, 1.5); g.stroke();
  }
  g.restore();
  ellipse(g, 0, y0, rx, ry, rad(g, rx * .35, y0 - ry * .5, 1, rx * 1.5, [[0, c[2]], [.6, c[1]], [1, c[0]]]));
  g.save(); ellipse(g, 0, y0, rx - 1, ry - 1, null); g.clip();
  for (i = 1; i < 7; i++) { ellipse(g, -rx * .35, y0 + ry * .3, i * rx * .22, i * ry * .2, null); g.strokeStyle = 'rgba(70,40,12,.32)'; g.lineWidth = .8; g.stroke(); }
  g.restore();
  g.save(); g.translate(0, y0); g.scale(1, ry / rx);
  for (i = 0; i < 6; i++) uSlit(g, i * Math.PI / 3 + Math.PI / 6, rx * .82, rx * .27, rx * .48, '#231204', Math.max(2.2, d * .06));
  ellipse(g, 0, 0, rx * .13, rx * .13, '#231204');
  g.restore();
  ellipse(g, 0, y0, rx, ry, null); g.strokeStyle = c[2]; g.lineWidth = 1.5; g.stroke();
  ellipse(g, -rx * .6, y1 * .5, d * .05, d * .05, '#e2bd66');
  ellipse(g, -rx * .6, y1 * .5, d * .022, d * .022, '#3a2706');
}
/* латунный мини-гонг на двух шнурах, без рамы */
function drawGong(g, o) {
  var d = o.d, r = d * .49;
  [-1, 1].forEach(function (s) { line(g, 0, -r - d * .06, s * r * .42, -r * .78, '#e8d3ae', 1.5); });
  ellipse(g, -1.5, 2.4, r, r, '#3d2a08');
  ellipse(g, 0, 0, r, r, rad(g, r * .35, -r * .4, 1, r * 1.6, [[0, '#fff3bd'], [.35, '#e3b64e'], [.8, '#a87a1f'], [1, '#6f4d0e']]));
  ellipse(g, 0, 0, r * .86, r * .86, null); g.strokeStyle = 'rgba(90,60,8,.55)'; g.lineWidth = 1.2; g.stroke();
  g.save(); g.translate(0, .9); tongues(g, r * .92, 'shmini', '#5a3c06', Math.max(1.3, r * .1)); g.translate(0, -.9);
  tongues(g, r * .92, 'shmini', '#fffbea', Math.max(.8, r * .055)); g.restore();
  [-1, 1].forEach(function (s) { ellipse(g, s * r * .42, -r * .78, 2, 2, '#2a1c06'); });
}
var LOOKS = { top: drawTop, saucer: drawSaucer, wood: drawWood, gong: drawGong };
/* габариты вида в долях диаметра: полуширина, верх, низ */
var BOX = { top: [.5, .5, .52], saucer: [.65, .33, .36], wood: [.64, .46, .47], gong: [.5, .52, .52] };
function drawOrn(o) {
  var f = BOX[o.look], hw = f[0] * o.d, up = f[1] * o.d, dn = f[2] * o.d, strLen = 20;
  var bw = hw * 2 + 16, bodyTop = o.y - up, top = bodyTop - strLen, bh = up + dn + strLen + 10;
  var res = K * RES, c = o.canvas;
  c.width = Math.max(1, Math.round(bw * res)); c.height = Math.max(1, Math.round(bh * res));
  var g = c.getContext('2d');
  g.setTransform(res, 0, 0, res, -(o.x - bw / 2) * res, -top * res);
  seed = Math.round(o.x * 13 + o.y);
  /* мягкая тёмная тень, чтобы игрушка отделялась от хвои */
  g.save(); g.translate(o.x - 3, o.y + (dn - up) / 2 + 4); g.scale(hw + 6, (up + dn) / 2 + 5);
  ellipse(g, 0, 0, 1, 1, rad(g, 0, 0, .55, 1, [[0, 'rgba(0,4,8,.62)'], [1, 'rgba(0,4,8,0)']]));
  g.restore();
  line(g, o.x, top, o.x, bodyTop - 3, 'rgba(230,214,160,.9)', 1.1);
  g.save(); g.translate(o.x, o.y); LOOKS[o.look](g, o); g.restore();
  g.beginPath(); g.arc(o.x, bodyTop - 3.2, 2.6, 0, 7); g.strokeStyle = '#e6c26a'; g.lineWidth = 1.4; g.stroke();
  poly(g, [[o.x - 4.5, bodyTop - 1.5], [o.x + 4.5, bodyTop - 1.5], [o.x + 3.4, bodyTop + 3], [o.x - 3.4, bodyTop + 3]]);
  g.fillStyle = lin(g, o.x - 5, 0, o.x + 5, 0, [[0, '#6e4f16'], [.7, '#f2cd72'], [1, '#a57a28']]); g.fill();
  var s2 = o.el.style;
  s2.left = ((o.x - bw / 2) * K) + 'px'; s2.top = (top * K) + 'px'; s2.width = (bw * K) + 'px'; s2.height = (bh * K) + 'px';
}
function loadImages() {
  Object.keys(opts.assets.orn || {}).forEach(function (id) {
    var im = new Image();
    im.onload = function () {
      images[id] = im;
      if (!K) return;
      orns.forEach(function (o) { if (o.model === id) drawOrn(o); });
      boxes.forEach(function (b) { if (b.model === id) drawBox(b); });
    };
    im.src = opts.assets.orn[id].src;
  });
}

/* ---------- коробки ---------- */
/* вид: 0 бумажный куб с бантом, 1 круглая шляпная, 2 металлический кейс, 3 бархатная с косой лентой, 4 шестигранная, 5 деревянный ящик */
var STYLE = [
  [0, 0], [1, 3], [2, 6], [3, 2], [4, 1], [0, 4],
  [4, 5], [3, 0], [0, 1], [5, 7], [1, 2], [2, 6],
  [1, 4], [5, 7], [3, 3], [0, 2], [4, 0], [1, 5]
];
/* тон, насыщенность, светлота, цвет ленты (тон, нас., светл.) */
var COLORS = [
  [172, 62, 33, 43, 86, 66], [224, 55, 29, 40, 80, 64], [40, 68, 48, 218, 30, 92], [222, 24, 78, 176, 62, 42],
  [264, 42, 30, 174, 64, 52], [156, 44, 25, 45, 62, 78], [214, 16, 50, 172, 66, 50], [30, 38, 38, 38, 45, 78]
];
/* коробки на ветках: x, низ, ширина, высота, глубина крышки, вид, цвет. Первые 6 слотов */
var ON_TREE = [
  [384, 214, 48, 36, 9, 0, 0], [288, 348, 74, 50, 13, 3, 1], [468, 398, 58, 66, 12, 1, 3],
  [230, 504, 104, 62, 20, 2, 6], [410, 522, 64, 48, 13, 4, 4], [558, 584, 114, 72, 22, 0, 5]
];
/* игрушки в невесомости под елью: центр x, y, диаметр, модель, цвет стали, где крепится нить. Слоты 6-17 */
var FLOAT = [
  [84, 712, 96, 'sh15', 'silver', 120, 606], [198, 756, 76, 'woody', 'light', 236, 628], [64, 852, 78, 'shmini', 'violet', 96, 610],
  [182, 886, 112, 'oceanic', 'sea', 262, 636], [86, 984, 88, 'sh15', 'bronze', 160, 622], [270, 976, 80, 'shmini', 'emerald', 330, 660],
  [690, 696, 76, 'shmini', 'turquoise', 650, 610], [572, 742, 104, 'nw15', 'blue', 524, 634], [684, 830, 90, 'woody', 'mid', 668, 614],
  [538, 888, 78, 'gong', 'brass', 462, 668], [656, 956, 108, 'sh10', 'violet', 598, 624], [486, 992, 84, 'shmini', 'ruby', 432, 664]
];
function boxSpec(i) {
  if (i < 6) {
    var a = ON_TREE[i];
    return { i: i, toy: false, x: a[0], y: a[1], w: a[2], h: a[3], d: a[4], type: a[5], col: COLORS[a[6]] };
  }
  var t = FLOAT[i - 6], d = t[2];
  return { i: i, toy: true, x: t[0], y: t[1] + d * .4, w: d * (t[3] === 'gong' ? 1 : 1.16), h: Math.round(d * .5), d: Math.round(d * .3), size: d, model: t[3], tone: t[4], ax: t[5], ay: t[6], ph: i * 1.7 };
}
function hsl(c, dl, a) { return 'hsla(' + c[0] + ',' + c[1] + '%,' + clamp(c[2] + dl, 3, 97) + '%,' + (a === undefined ? 1 : a) + ')'; }
function face(g, pts, c, dl, texture) {
  poly(g, pts);
  var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  g.fillStyle = lin(g, x0, y1, x1, y0, [[0, hsl(c, dl - 14)], [.55, hsl(c, dl)], [1, hsl(c, dl + 13)]]);
  g.fill();
  grain(g, texture === undefined ? .28 : texture);
}
function satin(g, pts, rc, vertical) {
  poly(g, pts);
  var x0 = pts[0][0], y0 = pts[0][1], x1 = pts[1][0], y1 = pts[2][1];
  g.fillStyle = vertical ? lin(g, x0, 0, x1, 0, [[0, hsl(rc, -24)], [.3, hsl(rc, 0)], [.55, hsl(rc, 20)], [1, hsl(rc, -14)]])
    : lin(g, 0, y0, 0, y1, [[0, hsl(rc, -18)], [.35, hsl(rc, 20)], [.65, hsl(rc, 0)], [1, hsl(rc, -24)]]);
  g.fill();
}
function bow(g, x, y, s, rc) {
  g.save(); g.translate(x, y); g.scale(s, s);
  [[-1, -4], [1, 6]].forEach(function (side) { /* хвосты */
    var m = side[0];
    poly(g, [[0, 0], [m * 15, 9], [m * 12, 11], [m * 16, 15], [m * 3, 4]]); g.fillStyle = hsl(rc, -10 + side[1]); g.fill();
  });
  [[-1, -6], [1, 8]].forEach(function (side) {
    var m = side[0];
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(m * 6, -19, m * 27, -17, m * 22, -4); g.bezierCurveTo(m * 19, 3, m * 7, 3, 0, 0); g.closePath();
    g.fillStyle = lin(g, m * 4, 2, m * 20, -14, [[0, hsl(rc, -26 + side[1])], [.6, hsl(rc, side[1])], [1, hsl(rc, 16 + side[1])]]); g.fill();
    g.beginPath(); g.moveTo(m * 3, -2); g.bezierCurveTo(m * 8, -10, m * 17, -10, m * 17, -5); g.bezierCurveTo(m * 14, -2, m * 8, -1, m * 3, -2); g.fillStyle = hsl(rc, -28); g.fill();
  });
  ellipse(g, 0, -1, 5, 4.2, rad(g, 1.6, -2.6, .5, 6, [[0, hsl(rc, 24)], [1, hsl(rc, -16)]]));
  g.restore();
}
function rims(g, x0, x1, y0, y1) { /* тёплый блик справа, холодный слева */
  line(g, x1 - .6, y0, x1 - .6, y1, 'rgba(255,236,200,.75)', 1.2);
  line(g, x0 + .6, y0, x0 + .6, y1, 'rgba(86,140,255,.7)', 1.2);
}
function sidePts(w, dx, d, y0, y1) { /* боковая грань, видимая со стороны центра */
  var sx = dx > 0 ? w / 2 : -w / 2;
  return [[sx, y1], [sx, y0], [sx + dx, y0 - d], [sx + dx, y1 - d]];
}
function topPts(w, dx, d, y) { return [[-w / 2, y], [w / 2, y], [w / 2 + dx, y - d], [-w / 2 + dx, y - d]]; }

function drawBoxBody(g, b) {
  var w = b.w, h = b.h, d = b.d, c = b.col, rc = [c[3], c[4], c[5]], dx = (CX - b.x) / CX * d * 1.25, bh = h - 4;
  var sdl = dx < 0 ? -18 : 6; /* левая грань в тени, правая на свету */
  if (b.type === 1) { /* цилиндр */
    var ry = d * .46;
    g.beginPath(); g.moveTo(-w / 2, -bh); g.lineTo(-w / 2, -ry); g.ellipse(0, -ry, w / 2, ry, 0, Math.PI, 0, true); g.lineTo(w / 2, -bh); g.closePath();
    g.fillStyle = lin(g, -w / 2, 0, w / 2, 0, [[0, hsl(c, -20)], [.12, hsl(c, -14)], [.68, hsl(c, 12)], [.8, hsl(c, 30)], [1, hsl(c, -6)]]); g.fill(); grain(g, .3);
    g.save(); g.clip(); /* печатный узор: точки по окружности */
    for (var a = 0; a < 13; a++) for (var q = 0; q < 3; q++) {
      var t = (a + (q % 2) * .5) / 13 * Math.PI; ellipse(g, -Math.cos(t) * w / 2, -bh + 22 + q * 12 + Math.sin(t) * ry, 2 * Math.sin(t) + .3, 2.2, hsl(rc, -4, .75));
    }
    g.restore();
    line(g, -w / 2 + .8, -bh, -w / 2 + .8, -ry, 'rgba(86,140,255,.65)', 1.4);
    ellipse(g, 0, -bh, w / 2, ry, '#050714'); ellipse(g, 0, -bh + 1, w / 2 - 4, ry - 3, '#151a33');
    return;
  }
  if (b.type === 4) { /* шестигранник */
    var hw = w / 2, q4 = w / 4;
    face(g, [[-hw, -bh - d / 2], [-q4, -bh], [-q4, 0], [-hw, -d / 2]], c, -18);
    face(g, [[-q4, -bh], [q4, -bh], [q4, 0], [-q4, 0]], c, 0);
    face(g, [[q4, -bh], [hw, -bh - d / 2], [hw, -d / 2], [q4, 0]], c, 14);
    [-q4, q4].forEach(function (x) { line(g, x, -bh, x, 0, 'rgba(255,240,215,.4)', 1); });
    satin(g, [[-hw * .13, -bh], [hw * .13, -bh], [hw * .13, 0], [-hw * .13, 0]], rc, true);
    rims(g, -hw, hw, -bh - d / 2, -d / 2);
    poly(g, [[-q4, -bh], [q4, -bh], [hw, -bh - d / 2], [q4, -bh - d], [-q4, -bh - d], [-hw, -bh - d / 2]]); g.fillStyle = '#070a18'; g.fill();
    return;
  }
  face(g, sidePts(w, dx, d, -bh, 0), c, sdl, b.type === 5 ? .5 : .28);
  var front = [[-w / 2, -bh], [w / 2, -bh], [w / 2, 0], [-w / 2, 0]];
  face(g, front, c, -2, b.type === 5 ? .55 : (b.type === 3 ? .5 : .24));
  if (b.type === 0) { /* бумага с золотыми звёздочками и лентой */
    g.save(); poly(g, front); g.clip();
    for (var r = 0; r < 4; r++) for (var k = 0; k < 6; k++) {
      var sx = -w / 2 + 8 + k * w / 5.6 + (r % 2) * 7, sy = -bh + 12 + r * 14;
      line(g, sx - 2.6, sy, sx + 2.6, sy, hsl(rc, 8, .62), 1); line(g, sx, sy - 2.6, sx, sy + 2.6, hsl(rc, 8, .62), 1);
    }
    g.restore();
    satin(g, [[-w * .1, -bh], [w * .1, -bh], [w * .1, 0], [-w * .1, 0]], rc, true);
    satin(g, [[-w / 2, -bh * .46], [w / 2, -bh * .46], [w / 2, -bh * .3], [-w / 2, -bh * .3]], rc, false);
  } else if (b.type === 2) { /* кейс: щётка металла, уголки, замки, ремни */
    for (var m = 0; m < 38; m++) { var yy = srnd(-bh + 2, -2), x = srnd(-w / 2, w / 2 - 20); line(g, x, yy, x + srnd(8, 20), yy, m % 2 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,10,.22)', .7); }
    line(g, -w / 2, -bh * .62, w / 2, -bh * .62, 'rgba(0,0,10,.5)', 2.4); line(g, -w / 2, -bh * .62 + 2, w / 2, -bh * .62 + 2, 'rgba(255,255,255,.3)', 1);
    [-1, 1].forEach(function (s) {
      var x = s * w * .26;
      g.fillStyle = lin(g, x - 5, 0, x + 5, 0, [[0, '#6b7690'], [.7, '#f1ede2'], [1, '#8b93a8']]); g.fillRect(x - 5, -bh * .74, 10, 15);
      g.fillStyle = '#20273f'; g.fillRect(x - 3, -bh * .74 + 8, 6, 4);
      poly(g, [[s * w / 2, 0], [s * w / 2 - s * 13, 0], [s * w / 2, -13]]); g.fillStyle = s > 0 ? '#e9e2cf' : '#6f7a98'; g.fill();
    });
    ellipse(g, 0, -bh * .28, 11, 11, null); g.strokeStyle = hsl(rc, 10); g.lineWidth = 1.6; g.stroke();
    for (var n = 0; n < 6; n++) { var an = n * Math.PI / 3; ellipse(g, Math.cos(an) * 6, -bh * .28 + Math.sin(an) * 6, 1.4, 2.2, hsl(rc, 10)); }
  } else if (b.type === 3) { /* бархат, косая лента, мягкий ворс по краям */
    g.save(); poly(g, front); g.clip();
    g.fillStyle = rad(g, w * .16, -bh * .66, 2, w * .7, [[0, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(-w, -h, w * 2, h);
    g.translate(0, -bh / 2); g.rotate(-.62);
    satin(g, [[-w, -6], [w, -6], [w, 6], [-w, 6]], rc, false);
    line(g, -w, -9.5, w, -9.5, hsl(rc, 0, .8), 1.2);
    g.restore();
  } else if (b.type === 5) { /* доски, железные углы, натянутый ремень */
    for (var p = 1; p < 4; p++) { line(g, -w / 2, -bh * p / 4, w / 2, -bh * p / 4, 'rgba(20,10,4,.7)', 1.8); line(g, -w / 2, -bh * p / 4 + 1.6, w / 2, -bh * p / 4 + 1.6, 'rgba(255,225,180,.22)', 1); }
    for (var gr = 0; gr < 22; gr++) { var gy = srnd(-bh + 2, -2), gx = srnd(-w / 2, w / 2 - 18); line(g, gx, gy, gx + srnd(8, 18), gy + srnd(-1, 1), 'rgba(40,18,6,.45)', .9); }
    [-1, 1].forEach(function (s) {
      g.fillStyle = s > 0 ? '#707a92' : '#333c57'; g.fillRect(s * w / 2 - (s > 0 ? 8 : 0), -bh, 8, bh);
      [8, bh - 8].forEach(function (yy2) { ellipse(g, s * (w / 2 - 4), -yy2, 1.8, 1.8, '#dfe3ee'); });
    });
    satin(g, [[-w * .14, -bh], [w * .02, -bh], [w * .02, 0], [-w * .14, 0]], [196, 20, 24], true);
    g.fillStyle = '#d6b265'; g.fillRect(-w * .16, -bh * .5, w * .2, 10); g.fillStyle = '#3a2a10'; g.fillRect(-w * .11, -bh * .5 + 3, w * .1, 4);
  }
  rims(g, -w / 2, w / 2, -bh, 0);
  line(g, -w / 2, -1, w / 2, -1, 'rgba(60,110,220,.6)', 1.4);
  poly(g, topPts(w, dx, d, -bh)); g.fillStyle = '#060816'; g.fill();
  poly(g, [[-w / 2 + 5, -bh - 1], [w / 2 - 5, -bh - 1], [w / 2 - 5 + dx * .7, -bh - d * .68], [-w / 2 + 5 + dx * .7, -bh - d * .68]]); g.fillStyle = '#181e3a'; g.fill();
}
function drawBoxLid(g, b) {
  var w = b.w + 5, h = b.h, d = b.d + 1, c = b.col, rc = [c[3], c[4], c[5]], dx = (CX - b.x) / CX * d * 1.25;
  var lh = Math.max(14, h * .27), y0 = -h, y1 = -h + lh, sdl = dx < 0 ? -14 : 8;
  if (b.type === 1) {
    var ry = b.d * .46 + 1;
    g.beginPath(); g.moveTo(-w / 2, y0); g.lineTo(-w / 2, y1 - 2); g.ellipse(0, y1 - 2, w / 2, ry, 0, Math.PI, 0, true); g.lineTo(w / 2, y0); g.closePath();
    g.fillStyle = lin(g, -w / 2, 0, w / 2, 0, [[0, hsl(c, -22)], [.68, hsl(c, 8)], [.8, hsl(c, 32)], [1, hsl(c, -8)]]); g.fill(); grain(g, .26);
    g.beginPath(); g.ellipse(0, y1 - 4, w / 2, ry, 0, Math.PI, 0, true); g.strokeStyle = hsl(rc, 6); g.lineWidth = 3.2; g.stroke();
    ellipse(g, 0, y0, w / 2, ry, lin(g, -w / 2, y0 + ry, w / 2, y0 - ry, [[0, hsl(c, -4)], [.7, hsl(c, 16)], [1, hsl(c, 32)]]));
    ellipse(g, 0, y0, w / 2 - .5, ry - .5, null); g.strokeStyle = 'rgba(255,242,215,.55)'; g.lineWidth = 1; g.stroke();
    ellipse(g, 0, y0, w * .3, ry * .6, null); g.strokeStyle = hsl(rc, 4, .85); g.lineWidth = 1.6; g.stroke();
    bow(g, 0, y0, w / 100, rc);
    return;
  }
  if (b.type === 4) {
    var hw = w / 2, q4 = w / 4, hh = d / 2;
    face(g, [[-hw, y0 - hh], [-q4, y0], [-q4, y1], [-hw, y1 - hh]], c, -14);
    face(g, [[-q4, y0], [q4, y0], [q4, y1], [-q4, y1]], c, 4);
    face(g, [[q4, y0], [hw, y0 - hh], [hw, y1 - hh], [q4, y1]], c, 18);
    face(g, [[-q4, y0], [q4, y0], [hw, y0 - hh], [q4, y0 - d], [-q4, y0 - d], [-hw, y0 - hh]], c, 15);
    satin(g, [[-hw * .13, y0], [hw * .13, y0], [hw * .13, y1], [-hw * .13, y1]], rc, true);
    poly(g, [[-hw * .13, y0], [hw * .13, y0], [hw * .13, y0 - d], [-hw * .13, y0 - d]]); g.fillStyle = hsl(rc, 8); g.fill();
    poly(g, [[-q4, y0], [q4, y0], [hw, y0 - hh], [q4, y0 - d], [-q4, y0 - d], [-hw, y0 - hh]]); g.strokeStyle = 'rgba(255,240,210,.55)'; g.lineWidth = 1; g.stroke();
    bow(g, 0, y0 - hh, w / 96, rc);
    return;
  }
  face(g, sidePts(w, dx, d, y0, y1), c, sdl);
  face(g, [[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]], c, 5, b.type === 5 ? .55 : .24);
  var top = topPts(w, dx, d, y0);
  face(g, top, c, 15, b.type === 5 ? .55 : .24);
  if (b.type === 0) {
    satin(g, [[-w * .095, y0], [w * .095, y0], [w * .095, y1], [-w * .095, y1]], rc, true);
    poly(g, [[-w * .095, y0], [w * .095, y0], [w * .095 + dx, y0 - d], [-w * .095 + dx, y0 - d]]); g.fillStyle = hsl(rc, 10); g.fill();
    poly(g, [[-w / 2 + dx * .35, y0 - d * .35], [w / 2 + dx * .35, y0 - d * .35], [w / 2 + dx * .65, y0 - d * .65], [-w / 2 + dx * .65, y0 - d * .65]]); g.fillStyle = hsl(rc, 0); g.fill();
  } else if (b.type === 2) {
    line(g, -w / 2, y1 - 1.5, w / 2, y1 - 1.5, '#e8e4d8', 1.6);
    g.beginPath(); g.moveTo(-w * .18 + dx * .5, y0 - d * .45); g.bezierCurveTo(-w * .18 + dx * .5, y0 - d - 10, w * .18 + dx * .5, y0 - d - 10, w * .18 + dx * .5, y0 - d * .45);
    g.strokeStyle = '#252d48'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#c9d0e0'; g.lineWidth = 1.4; g.stroke();
    [[-.4, .25], [.4, .25], [-.4, .75], [.4, .75]].forEach(function (p) { ellipse(g, w * p[0] + dx * p[1], y0 - d * p[1], 2, 1.5, '#eef0f6'); });
  } else if (b.type === 3) {
    poly(g, [[-w * .05, y0], [w * .17, y0], [w * .17 + dx, y0 - d], [-w * .05 + dx, y0 - d]]); g.fillStyle = hsl(rc, 8); g.fill();
    satin(g, [[w * .08, y0], [w * .3, y0], [w * .3, y1], [w * .08, y1]], rc, true);
  } else if (b.type === 5) {
    [.34, .67].forEach(function (p) { line(g, -w / 2 + dx * p, y0 - d * p, w / 2 + dx * p, y0 - d * p, 'rgba(20,10,4,.7)', 1.6); });
    poly(g, [[-w * .17, y0], [-w * .01, y0], [-w * .01 + dx, y0 - d], [-w * .17 + dx, y0 - d]]); g.fillStyle = '#3b4256'; g.fill();
    satin(g, [[-w * .17, y0], [-w * .01, y0], [-w * .01, y1], [-w * .17, y1]], [196, 20, 24], true);
  }
  line(g, -w / 2, y0, w / 2, y0, 'rgba(255,240,212,.6)', 1.1);
  line(g, -w / 2, y1, w / 2, y1, 'rgba(0,0,10,.5)', 1.4);
  rims(g, -w / 2, w / 2, y0, y1);
  if (b.type === 0) bow(g, dx * .5, y0 - d * .5, w / 88, rc);
  if (b.type === 3) bow(g, w * .08 + dx * .5, y0 - d * .5, w / 112, rc);
}
var MX = 26, MT = 40, MB = 12;
/* ---------- игрушки, которые открываются: низ это нижняя чаша, крышка это верхний купол ---------- */
var SKIN = {
  sea: ['#0d2631', '#2f5a68', '#8fbac4', '#041017'], blue: ['#0b1440', '#3a55a8', '#b9ccff', '#050a24'],
  ruby: ['#2c0418', '#8e1e55', '#ee86b4', '#ffe0ee'], brass: ['#3d2a08', '#a87a1f', '#fff3bd', '#5a3c06']
};
function skin(b) { return STEEL[b.tone] || SKIN[b.tone]; }
function loop3(g, y) { /* золотая петелька сверху */
  g.beginPath(); g.arc(0, y, 4, 0, 7); g.strokeStyle = '#f0cd6e'; g.lineWidth = 2; g.stroke();
}
function drawToyBody(g, b) {
  var d = b.size, eq = -d * .4, rx = d * .58, ry = d * .15, c;
  if (b.model === 'gong') {
    var r = d * .49;
    ellipse(g, 0, -d * .4, r, r, rad(g, 0, -d * .4, 1, r, [[0, '#fff0b0'], [.45, '#b0701a'], [1, '#2a1a04']]));
    ellipse(g, 0, -d * .4, r - 2, r - 2, null); g.strokeStyle = '#d9a844'; g.lineWidth = 4; g.stroke();
    return;
  }
  if (b.model === 'woody') {
    var w = WOOD[b.tone];
    g.beginPath(); g.moveTo(-rx, eq); g.quadraticCurveTo(-rx * 1.08, eq * .45, -rx * .9, -ry); g.quadraticCurveTo(0, ry * .8, rx * .9, -ry); g.quadraticCurveTo(rx * 1.08, eq * .45, rx, eq); g.closePath();
    g.fillStyle = lin(g, -rx, 0, rx, 0, [[0, w[0]], [.2, w[0]], [.65, w[1]], [.84, w[2]], [1, w[0]]]); g.fill();
    for (var i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-rx, eq + 8 + i * d * .09); g.quadraticCurveTo(0, eq + ry * 2 + i * d * .09, rx, eq + 8 + i * d * .09); g.strokeStyle = 'rgba(52,28,8,.5)'; g.lineWidth = 1.2; g.stroke(); }
    c = [w[0], w[1], w[2]];
  } else {
    c = skin(b);
    g.beginPath(); g.moveTo(-rx, eq); g.bezierCurveTo(-rx * .74, d * .14, rx * .74, d * .14, rx, eq); g.closePath();
    g.fillStyle = lin(g, -rx, 0, rx, eq, [[0, c[1]], [.2, c[0]], [.6, c[1]], [.84, c[2]], [1, c[0]]]); g.fill();
    ellipse(g, -rx * .5, eq + d * .18, d * .045, d * .045, '#d9b566');
  }
  /* нутро: видно, когда крышка поднята */
  ellipse(g, 0, eq, rx, ry, '#0a0612');
  ellipse(g, 0, eq + ry * .15, rx * .8, ry * .72, rad(g, 0, eq + ry * .4, 1, rx * .8, [[0, 'rgba(255,236,170,.95)'], [.45, 'rgba(255,180,70,.5)'], [1, 'rgba(255,160,60,0)']]));
  ellipse(g, 0, eq, rx, ry, null); g.strokeStyle = c[2]; g.lineWidth = 1.8; g.stroke();
}
function drawToyLid(g, b) {
  var d = b.size, eq = -d * .4, rx = d * .58, ry = d * .15, c;
  if (b.model === 'gong') {
    g.save(); g.translate(0, eq); drawGong(g, { d: d }); g.restore();
    loop3(g, eq - d * .55);
    return;
  }
  if (b.model === 'woody') {
    var w = WOOD[b.tone], top = eq - d * .16;
    g.beginPath(); g.moveTo(-rx, eq); g.lineTo(-rx * .97, top); g.ellipse(0, top, rx * .97, ry * 1.2, 0, Math.PI, 0, false); g.lineTo(rx, eq); g.ellipse(0, eq, rx, ry, 0, 0, Math.PI, false); g.closePath();
    g.fillStyle = lin(g, -rx, 0, rx, 0, [[0, w[0]], [.6, w[1]], [.84, w[2]], [1, w[0]]]); g.fill();
    ellipse(g, 0, top, rx * .97, ry * 1.2, rad(g, rx * .3, top - ry * .5, 1, rx * 1.4, [[0, w[2]], [.6, w[1]], [1, w[0]]]));
    g.save(); g.translate(0, top); g.scale(1, ry * 1.2 / rx);
    for (var i = 0; i < 6; i++) uSlit(g, i * Math.PI / 3 + Math.PI / 6, rx * .8, rx * .27, rx * .48, '#231204', Math.max(2.4, d * .055));
    g.restore();
    ellipse(g, 0, top, rx * .97, ry * 1.2, null); g.strokeStyle = w[2]; g.lineWidth = 1.5; g.stroke();
    loop3(g, top - ry * 1.2 - 3);
    return;
  }
  c = skin(b);
  var peak = eq - d * .44;
  function dome() { g.beginPath(); g.moveTo(-rx, eq); g.bezierCurveTo(-rx * .8, peak, rx * .8, peak, rx, eq); g.ellipse(0, eq, rx, ry + 1, 0, 0, Math.PI, false); g.closePath(); }
  dome();
  g.fillStyle = lin(g, -rx * .5, eq + d * .06, rx * .35, peak, [[0, c[0]], [.45, c[1]], [.85, c[2]], [1, c[1]]]); g.fill();
  g.save(); dome(); g.clip();
  var im = images[b.model];
  if (im) { g.translate(0, eq - d * .17); g.scale(1, .42); g.globalAlpha = .95; g.beginPath(); g.arc(0, 0, rx * .8, 0, 7); g.clip(); g.drawImage(im, -rx * .8, -rx * .8, rx * 1.6, rx * 1.6); }
  else { g.translate(0, eq - d * .2); g.scale(1, .34); tongues(g, rx * .74, b.model, c[3], Math.max(2.4, d * .05)); }
  g.restore();
  dome(); g.strokeStyle = 'rgba(255,240,215,.75)'; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.ellipse(0, eq, rx * .99, ry, 0, 0, Math.PI); g.strokeStyle = '#050814'; g.lineWidth = Math.max(1.6, d * .03); g.stroke(); /* шов двух чаш */
  g.save(); g.translate(rx * .42, eq - d * .2); g.rotate(.4); ellipse(g, 0, 0, d * .13, d * .032, 'rgba(255,255,255,.8)'); g.restore();
  loop3(g, eq - d * .35);
}
var MX = 26, MT = 40, MB = 12;
function drawBox(b) {
  var cw = b.w + MX * 2, ch = b.h + b.d + MT + MB;
  /* зона нажатия не меньше 41px на экране */
  var bw = Math.max(b.w + 12, 41 / K), bhh = Math.max(Math.min(b.h + b.d + 6, 96), Math.min(96, 41 / K));
  var s = b.slot.style;
  s.left = ((b.x - bw / 2) * K) + 'px'; s.top = ((b.y - bhh + 4) * K) + 'px'; s.width = (bw * K) + 'px'; s.height = (bhh * K) + 'px';
  seed = 100 + b.i * 31;
  [[b.body, b.toy ? drawToyBody : drawBoxBody], [b.lid, b.toy ? drawToyLid : drawBoxLid]].forEach(function (pair) {
    var c = pair[0], res = K * RES;
    c.width = Math.max(1, Math.round(cw * res)); c.height = Math.max(1, Math.round(ch * res));
    c.style.left = ((bw - cw) / 2 * K) + 'px'; c.style.top = ((bhh - 4 - (ch - MB)) * K) + 'px';
    c.style.width = (cw * K) + 'px'; c.style.height = (ch * K) + 'px';
    var g = c.getContext('2d');
    g.setTransform(res, 0, 0, res, cw / 2 * res, (ch - MB) * res);
    pair[1](g, b);
  });
  b.lid.style.transformOrigin = ((cw / 2) * K) + 'px ' + ((ch - MB - b.h) * K) + 'px';
  /* щель под крышкой, где мелькают глаза чудика */
  var gap = Math.max(7, 12 * K), pw = Math.max(21, Math.min(46, b.w * .56) * K), q = b.peek.style;
  b.gap = gap;
  q.left = (bw / 2 * K - pw / 2) + 'px'; q.top = ((bhh - 4 + lidBottom(b)) * K - gap) + 'px';
  q.width = pw + 'px'; q.height = gap + 'px'; q.fontSize = gap + 'px';
  var tx = (bw / 2) * K, ty = (bhh - 4 - b.h - b.d) * K;
  b.sparks.forEach(function (sp, i) {
    var p = [[-.46, -5], [.34, -13], [.56, 4]][i];
    sp.style.left = (tx + p[0] * b.w * K) + 'px'; sp.style.top = (ty + p[1] * K) + 'px';
  });
  if (b.open) b.lid.style.transform = openPose(b);
}
function openPose(b) { /* забранный подарок: крышка откинута явно; у краёв кадра в сторону середины */
  var side = b.x < 130 ? 1 : (b.x > 630 ? -1 : (b.x < CX ? -1 : 1));
  return 'translate(' + (side * b.w * .44 * K).toFixed(1) + 'px,' + (-(b.d + 3) * K).toFixed(1) + 'px) rotate(' + (side * 34) + 'deg) scale(.94)';
}
/* нижний край закрытой крышки по середине, в тех же единицах, что и рисунок коробки */
function lidBottom(b) {
  if (b.toy) return b.model === 'gong' ? b.size * .09 : -b.size * .25 + 1;
  var y = -b.h + Math.max(14, b.h * .27);
  return b.type === 1 ? y - 2 + b.d * .46 + 1 : y;
}
/* крышка откинута совсем назад и вбок, чтобы изнутри можно было выскочить */
function wildPose(b) {
  var side = b.x < CX ? -1 : 1;
  return 'translate(' + (side * b.w * .66 * K).toFixed(1) + 'px,' + (-(b.d + 8) * K).toFixed(1) + 'px) rotate(' + (side * 62) + 'deg) scale(.9)';
}

/* ---------- двигатели на стволе: два нижних под углом и два боковых ---------- */
var NOZ = [
  { x: 262, y: 806, a: 38, s: 1.05 }, { x: 498, y: 806, a: -38, s: 1.05 },
  { x: 288, y: 694, a: 90, s: .72 }, { x: 472, y: 694, a: -90, s: .72 }
];
var mainF = null;
function makeFlames() {
  var m = el('canvas', 'flame main', rig);
  mainF = { c: m, n: { x: CX, y: 947, a: 0 }, parts: [], g: null };
  NOZ.forEach(function (n) {
    var c = el('canvas', 'flame', rig);
    flames.push({ c: c, n: n, on: 0, parts: [], g: null });
  });
}
function sizeFlame(f, big) {
  var KF = Math.max(K, .68) * big, w = 130, h = 150, res = Math.min(1.5, KF * RES); /* факел не мельче, чем на 68% */
  f.c.width = Math.max(1, Math.round(w * res)); f.c.height = Math.max(1, Math.round(h * res));
  f.c.style.left = (f.n.x * K - w / 2 * KF) + 'px'; f.c.style.top = (f.n.y * K - 6 * KF) + 'px';
  f.c.style.width = (w * KF) + 'px'; f.c.style.height = (h * KF) + 'px';
  f.c.style.transformOrigin = '50% ' + (6 * KF) + 'px';
  f.g = f.c.getContext('2d'); f.g.setTransform(res, 0, 0, res, 65 * res, 6 * res);
}
function layoutFlames() {
  flames.forEach(function (f, i) {
    sizeFlame(f, i > 1 ? .7 : .85);
    f.c.style.transform = 'rotate(' + f.n.a + 'deg)';
    if (RM && i < 2) { drawFlame(f, .34, 0); f.c.style.opacity = 1; }
  });
  sizeFlame(mainF, 1.2); /* главный двигатель горит всегда, дрожит через CSS */
  drawFlame(mainF, .55, 0);
}
function drawFlame(f, power, dt) {
  var g = f.g;
  if (!g) return;
  g.clearRect(-65, -6, 130, 150);
  g.globalCompositeOperation = 'lighter';
  var flick = RM ? 1 : rnd(.86, 1.1), len = 118 * power * flick;
  ellipse(g, 0, 4, 64, 34, rad(g, 0, 4, 0, 60, [[0, 'rgba(150,210,255,' + (.7 * power).toFixed(2) + ')'], [1, 'rgba(80,140,255,0)']]));
  [[29, 1, 'rgba(60,120,255,.6)', 'rgba(60,60,230,0)'], [18, .76, 'rgba(120,215,255,.9)', 'rgba(60,140,255,0)'], [10, .5, 'rgba(255,255,255,1)', 'rgba(180,235,255,0)']].forEach(function (l) {
    var w = l[0] * (.5 + power * .5), h = Math.max(4, len * l[1]);
    g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * 1.15, h * .4, -w * .2, h * .75, 0, h); g.bezierCurveTo(w * .2, h * .75, w * 1.15, h * .4, w, 0); g.closePath();
    g.fillStyle = lin(g, 0, 0, 0, h, [[0, l[2]], [1, l[3]]]); g.fill();
  });
  for (var k = 1; k < 4; k++) ellipse(g, 0, len * k * .13 + 4, 5.5 - k, 3.6 - k * .6, 'rgba(255,255,255,' + (.75 - k * .18).toFixed(2) + ')');
  if (dt) {
    if (f.on > 0) for (var n = 0; n < 3; n++) f.parts.push({ x: rnd(-9, 9), y: rnd(4, 16), vx: rnd(-34, 34), vy: rnd(130, 300), l: 1 });
    for (var i = f.parts.length - 1; i >= 0; i--) {
      var p = f.parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt * 2.4;
      if (p.l <= 0 || p.y > 142) { f.parts.splice(i, 1); continue; }
      line(g, p.x, p.y, p.x - p.vx * .028, p.y - p.vy * .028, 'rgba(' + (p.l > .55 ? '255,236,190' : '120,170,255') + ',' + p.l.toFixed(2) + ')', 1.8);
    }
  }
  g.globalCompositeOperation = 'source-over';
}

/* ---------- невесомость: игрушки плавают и держатся за ель нитями ---------- */
var tetherG = null;
function drift(b, t) {
  if (RM) return [0, 0, 0];
  return [Math.sin(t * .47 + b.ph) * 8 + Math.sin(t * .19 + b.ph * 3) * 4, Math.cos(t * .39 + b.ph * 1.7) * 9, Math.sin(t * .31 + b.ph * 2.3) * 8];
}
function floatToys(t) {
  var g = tetherG;
  if (!g) return;
  g.clearRect(0, 0, W, H);
  g.lineCap = 'round';
  for (var i = 6; i < boxes.length; i++) {
    var b = boxes[i], m = drift(b, t), side = b.ax > b.x ? 1 : -1;
    b.slot.style.transform = 'translate3d(' + (m[0] * K).toFixed(2) + 'px,' + (m[1] * K).toFixed(2) + 'px,0) rotate(' + m[2].toFixed(2) + 'deg)';
    var x = b.x + m[0] + side * b.size * .5, y = b.y - b.size * .4 + m[1];
    g.beginPath(); g.moveTo(b.ax, b.ay);
    g.bezierCurveTo(b.ax + m[0] * .6, b.ay + 54, x + side * 26 - m[0], y - 20 + m[1], x, y);
    g.strokeStyle = 'rgba(236,206,128,.62)'; g.lineWidth = 1.5; g.stroke();
    ellipse(g, x, y, 2.6, 2.6, '#f2d27e');
  }
}

/* ---------- физика ---------- */
var th = 1.7, vth = .34, ox = 4, vox = 1.4, aim = { th: .55, x: 1.8 }, mode = 'drift', modeT = 0, wait = 2.4, burnDur = 1, simT = 0, lastTf = '';
function fire() {
  if (RM) return;
  mode = 'burn'; modeT = 0; burnDur = rnd(.75, 1.2);
  var active = [th > 0 ? 1 : 0];
  if (Math.abs(ox) > 5) active.push(ox > 0 ? 3 : 2);
  active.forEach(function (i) { flames[i].on = burnDur; flames[i].t = 0; });
  var kick = th > 0 ? 1 : -1;
  orns.forEach(function (o) { o.v += kick * rnd(16, 34) * (1.2 - o.d / 120); });
}
function stepPhysics(dt) {
  var pv = vth, px = vox;
  modeT += dt;
  if (mode === 'drift') {
    vth += (aim.th - vth) * dt * .9; vox += (aim.x - vox) * dt * .9;
    th += vth * dt; ox += vox * dt;
    if (Math.abs(th) > 2.8) { th = th > 0 ? 2.8 : -2.8; vth = 0; aim.th = 0; }
    if (Math.abs(ox) > 14) { ox = ox > 0 ? 14 : -14; vox = 0; aim.x = 0; }
    if (modeT > wait && (Math.abs(th) > 1.2 || Math.abs(ox) > 6)) fire();
  } else {
    /* торможение и выравнивание с перелётом */
    var wn = 2.7, z = .4;
    vth += (-wn * wn * th - 2 * z * wn * vth) * dt; th += vth * dt;
    vox += (-wn * wn * ox - 2 * z * wn * vox) * dt; ox += vox * dt;
    if (modeT > 2.5) {
      mode = 'drift'; modeT = 0; wait = rnd(1.6, 6.5);
      var s = Math.random() < .5 ? -1 : 1;
      aim.th = s * rnd(.35, .85); aim.x = (Math.random() < .5 ? -1 : 1) * rnd(1, 3);
    }
  }
  return { a: (vth - pv) / dt, ax: (vox - px) / dt };
}
function update(t, dt) {
  if (RM || !K) return;
  simT = t;
  var acc = stepPhysics(dt);
  var tf = 'translate3d(' + (ox * K).toFixed(2) + 'px,' + (Math.sin(t * .7) * 2.5 * K).toFixed(2) + 'px,0) rotate(' + th.toFixed(3) + 'deg)';
  if (tf !== lastTf) { rig.style.transform = tf; lastTf = tf; }
  floatToys(t);
  for (var i = 0; i < orns.length; i++) {
    var o = orns[i], w = o.om;
    o.v += (-w * w * o.a - 2 * .055 * w * o.v - acc.a * 1.5 - acc.ax * .5 + Math.sin(t * 1.3 + i * 2.1) * 2.2) * dt;
    o.a = clamp(o.a + o.v * dt, -26, 26);
    var ang = o.a - th * .75;
    if (Math.abs(ang - o.shown) > .12) { o.shown = ang; o.el.style.transform = 'rotate(' + ang.toFixed(2) + 'deg)'; }
  }
  flames.forEach(function (f) {
    if (f.on > 0) {
      f.on -= dt; f.t += dt;
      var power = clamp(Math.min(f.t / .1, f.on / .18), .15, 1);
      f.c.style.opacity = 1;
      drawFlame(f, power, dt);
    } else if (f.parts.length) drawFlame(f, 0, dt);
    else if (f.c.style.opacity !== '0') f.c.style.opacity = '0';
  });
}

/* ---------- эффекты ---------- */
function dot(x, y, size, css, frames, dur) {
  if (RM || !rig.animate) return;
  var d = el('i', 'fx', rig);
  d.style.cssText = 'left:' + (x * K - size / 2) + 'px;top:' + (y * K - size / 2) + 'px;width:' + size + 'px;height:' + size + 'px;' + css;
  var an = d.animate(frames, { duration: dur, easing: 'ease-out' });
  an.onfinish = function () { if (d.parentNode) d.parentNode.removeChild(d); };
}
function burst(x, y, n) {
  var cols = ['#F2C45A', '#2FD0C0', '#FFE9A6', '#FFFFFF', '#9BB4FF'];
  for (var i = 0; i < n; i++) {
    var a = Math.PI * 2 * i / n + Math.random() * .4, dist = (44 + Math.random() * 44) * K;
    dot(x, y, 3 + Math.random() * 4, 'background:' + cols[i % cols.length], [{ transform: 'translate(0,0)', opacity: 1 },
      { transform: 'translate(' + Math.cos(a) * dist + 'px,' + (Math.sin(a) * dist - 14) + 'px)', opacity: 0 }], 750);
  }
}
function ripple(x, y, r) { dot(x, y, r * 2 * K, 'border:1.5px solid #FFE9A6', [{ transform: 'scale(.6)', opacity: .9 }, { transform: 'scale(2.1)', opacity: 0 }], 900); }
var tagEl = null, tagT = null;
function tag(i) {
  var o = orns[i];
  if (tagEl && tagEl.parentNode) tagEl.parentNode.removeChild(tagEl);
  tagEl = el('div', 'tag', rig); tagEl.textContent = nameOf(o.model); tagEl.setAttribute('role', 'status');
  tagEl.style.left = clamp(o.x * K, 56, W * K - 56) + 'px'; tagEl.style.top = ((o.y + o.d / 2 + 8) * K) + 'px';
  clearTimeout(tagT);
  var cur = tagEl;
  tagT = setTimeout(function () { if (cur.parentNode) cur.parentNode.removeChild(cur); }, 1800);
}
function swing(i) { orns[i].v += (Math.random() < .5 ? -1 : 1) * 90; if (RM) return; }
function pulse(i) {
  var o = orns[i];
  if (!RM && o.canvas.animate) o.canvas.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 500 });
}
function shake(i) {
  var h = boxes[i].hop;
  if (RM || !h.animate) return;
  h.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 420 });
}
function setBox(i, state, label) {
  var b = boxes[i], open = state === 'opened'; /* открыта только та коробка, чей подарок забран */
  b.el.classList.toggle('open', open);
  b.el.classList.toggle('today', state === 'today');
  b.el.classList.remove('waiting');
  b.el.setAttribute('aria-label', label);
  b.open = open;
  b.lid.style.transform = open ? openPose(b) : '';
}
function openBox(i, label) {
  var b = boxes[i];
  haunt(i, false);
  setBox(i, 'opened', label);
  if (!RM && b.lid.animate) b.lid.animate([{ transform: 'none' }, { transform: 'translate(0,' + (-64 * K) + 'px) rotate(-13deg)', offset: .4 }, { transform: openPose(b) }], { duration: 750, easing: 'cubic-bezier(.2,.7,.3,1)' });
  burst(b.x, b.y - b.h, 18); ripple(b.x, b.y - b.h, 20);
}
function popLid(i, on) { /* на время пришельца коробка поверх всего */
  var b = boxes[i];
  calm(i);
  b.popping = on;
  b.slot.style.zIndex = on ? 8 : '';
  b.lid.style.transform = on ? wildPose(b) : (b.open ? openPose(b) : '');
}
function closeLid(i) { var b = boxes[i]; b.lid.style.transform = b.open ? openPose(b) : ''; } /* коробка остаётся поверх соседей */
function waiting(i) { boxes[i].el.classList.add('waiting'); shake(i); }

/* ---------- чудик подглядывает: коробка трясётся, крышка приподнимается на щёлочку и захлопывается ---------- */
var PEEK_MS = 1000;
function peeking() { return boxes.filter(function (b) { return b.peeks && b.peeks[0].playState === 'running'; }).length; }
function calm(i) {
  var b = boxes[i];
  if (b.peeks) b.peeks.forEach(function (a) { a.cancel(); });
  b.peeks = null;
}
function peek(i) {
  var b = boxes[i];
  if (RM || b.open || b.popping || document.hidden || !b.lid.animate) return false;
  calm(i);
  var side = b.x < CX ? -1 : 1, eyes = b.peek.firstChild;
  function lid(offset, dy, a) { return { offset: offset, transform: 'translate(0px,' + dy.toFixed(1) + 'px) rotate(' + a + 'deg)' }; }
  function jolt(offset, a) { return { offset: offset, transform: 'rotate(' + a + 'deg)' }; }
  function show(offset, o) { return { offset: offset, opacity: o }; }
  function blink(offset, v) { return { offset: offset, transform: 'scaleY(' + v + ')' }; }
  var t = { duration: PEEK_MS };
  b.peeks = [
    b.hop.animate([jolt(0, 0), jolt(.05, -4), jolt(.1, 4), jolt(.15, -3), jolt(.2, 0), jolt(.76, 0), jolt(.82, 2.5), jolt(.9, -1.5), jolt(.96, 0), jolt(1, 0)], t),
    b.lid.animate([lid(0, 0, 0), lid(.17, 0, 0), lid(.29, -b.gap, side * 2.5), lid(.7, -b.gap, side * 2.5), lid(.78, 0, 0), lid(.85, -2, 0), lid(.92, 0, 0), lid(1, 0, 0)], t),
    b.peek.animate([show(0, 0), show(.22, 0), show(.28, 1), show(.71, 1), show(.76, 0), show(1, 0)], t),
    eyes.animate([blink(0, 1), blink(.47, 1), blink(.53, .1), blink(.59, 1), blink(1, 1)], t)
  ];
  return true;
}
function haunt(i, on) { /* паузы 4-10 с, у каждой коробки свои; одновременно подглядывает только один */
  var b = boxes[i];
  b.el.classList.toggle('haunted', on);
  if (!on) { clearTimeout(b.timer); b.timer = 0; calm(i); return; }
  if (RM || b.timer) return;
  function next(ms) {
    b.timer = setTimeout(function () {
      if (peeking()) { next(rnd(600, 2500)); return; } /* занято: чуть позже */
      peek(i); next(PEEK_MS + rnd(8000, 15000));
    }, ms);
  }
  next(rnd(1500, 9000));
}

/* ---------- сборка ---------- */
function init(hostEl, o) {
  host = hostEl; opts = o; RM = !!o.reducedMotion;
  noise = makeNoise();
  stage = el('div', 'stage', host);
  rig = el('div', 'rig', stage);
  backC = el('canvas', 'layer', rig);
  tetherC = el('canvas', 'layer', rig);
  treeC = el('canvas', 'layer', rig);
  lightA = el('canvas', 'lights a', rig);
  lightB = el('canvas', 'lights b', rig);
  lightC = el('canvas', 'lights c', rig);
  /* мигающие лампы на поясах ствола */
  for (var j = 0; j < RIM.length; j++) {
    var lamp = el('i', 'lamp c' + (j % 5), rig);
    lamp.style.animationDelay = (j * .27 - 7) + 's';
    lamps.push({ el: lamp, x: RIM[j][0], y: RIM[j][1] });
  }
  [[300, 150], [466, 132], [214, 330], [556, 300], [300, 214], [468, 232], [130, 470], [628, 462], [420, 118], [96, 604], [668, 598], [348, 470], [486, 356], [158, 390]].forEach(function (p, n) {
    var t = el('i', 'twk', rig);
    t.style.animationDelay = (n * .43 - 6) + 's';
    twinkles.push({ el: t, x: p[0], y: p[1], r: 9 + (n % 3) * 4 });
  });
  makeFlames();
  star = el('button', 'star', rig); star.type = 'button'; star.setAttribute('aria-label', o.starLabel || 'Star');
  starGlow = el('i', 'star-glow', star);
  starC = el('canvas', 'star-body', star);
  starSparks = [0, 1, 2].map(function () { return el('i', 'star-spark', star); });
  starFlash = el('i', 'star-flash', star);
  /* сначала коробки (порядок клавиатуры), потом игрушки */
  for (var i = 0; i < 18; i++) {
    var spec = boxSpec(i);
    spec.slot = el('div', 'slot', rig);
    spec.el = el('button', 'box', spec.slot); spec.el.type = 'button'; spec.el.setAttribute('data-slot', i);
    if (spec.toy) spec.el.setAttribute('data-model', spec.model);
    var hop = el('span', 'hop', spec.el), bx = el('span', 'bx', hop);
    spec.hop = hop;
    spec.body = el('canvas', 'body', bx);
    spec.peek = el('i', 'peek', bx); var eyes = el('span', 'eyes', spec.peek); el('b', '', eyes); el('b', '', eyes);
    spec.lid = el('canvas', 'lid', bx);
    spec.sparks = [0, 1, 2].map(function (n) { var sp = el('i', 'spark', spec.el); sp.style.animationDelay = (n * .8) + 's'; return sp; });
    spec.open = false;
    boxes.push(spec);
  }
  ORNS.forEach(function (a, n) {
    var b = el('button', 'orn', rig); b.type = 'button'; b.setAttribute('data-orn', n); b.setAttribute('data-model', a[3]);
    b.setAttribute('aria-label', nameOf(a[3]));
    orns.push({ x: a[0], y: a[1], d: a[2], model: a[3], egg: a[4], look: a[5], tone: a[6], el: b, canvas: el('canvas', '', b),
      a: rnd(-3, 3), v: 0, shown: 999, om: 2 * Math.PI * (1.45 - (a[2] - 30) * .016) });
  });
  loadImages();
}
function layout(k, dpr, isNarrow) {
  var res = Math.min(2, dpr || 1);
  if (Math.abs(k - K) < .004 && res === RES) return;
  K = k; RES = res;
  stage.style.width = (W * K) + 'px'; stage.style.height = (H * K) + 'px';
  rig.style.transformOrigin = (CX * K) + 'px ' + (PIVOT_Y * K) + 'px';
  drawBack(); drawTree(); drawLights(); layoutStar();
  tetherG = setCanvas(tetherC, 0, 0, W, H);
  boxes.forEach(drawBox);
  orns.forEach(drawOrn);
  floatToys(simT);
  lamps.forEach(function (l) {
    var s = Math.max(8, 22 * K);
    l.el.style.left = (l.x * K - s / 2) + 'px'; l.el.style.top = (l.y * K - s / 2) + 'px'; l.el.style.width = l.el.style.height = s + 'px';
  });
  twinkles.forEach(function (t) {
    var s = Math.max(7, t.r * K * 1.5);
    t.el.style.left = (t.x * K - s / 2) + 'px'; t.el.style.top = (t.y * K - s / 2) + 'px'; t.el.style.width = t.el.style.height = s + 'px';
  });
  layoutFlames();
}

window.Station = {
  init: init, layout: layout, update: update, fire: fire,
  setBox: setBox, openBox: openBox, popLid: popLid, closeLid: closeLid, shake: shake, waiting: waiting,
  burst: burst, ripple: ripple, tag: tag, swing: swing, pulse: pulse, haunt: haunt, peek: peek, calm: calm, starWave: starWave,
  rig: function () { return rig; },
  box: function (i) { var b = boxes[i]; return { el: b.el, x: b.x, y: b.y, top: b.y - b.h - b.d }; },
  orn: function (i) { var o = orns[i]; return { el: o.el, x: o.x, y: o.y, d: o.d, egg: o.egg }; },
  perch: function () { return { x: 478 * K, y: 320 * K, size: Math.max(104, 164 * K) }; },
  state: function () { return { th: th, x: ox, mode: mode, firing: flames.map(function (f) { return f.on > 0; }) }; }
};
})();
