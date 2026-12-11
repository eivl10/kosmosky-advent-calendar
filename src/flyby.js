/* Пасхалки на фоне: вдалеке изредка пролетают узнаваемые объекты, по одному.
   Рисунки свои, без чужих картинок. Проверка: ?fly=falcon (один сразу) или ?fly=all (все разом, стоят).
   Каждый корабль рисуется вектором один раз в свой холст (спрайт), в кадре только копируется. */
(function () {
'use strict';
var c = document.getElementById('flyby');
if (!c || !c.getContext) return;
var screen = c.getContext('2d'), g = screen, W = 0, H = 0, dpr = 1;
var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var param = (/[?&]fly=([a-z]+)/.exec(location.search) || [])[1];
var TAU = Math.PI * 2;

function rnd(a, b) { return a + Math.random() * (b - a); }
function trace(pts) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
}
function shape(pts, fill) { trace(pts); g.closePath(); g.fillStyle = fill; g.fill(); }
function line(pts, color, w) { trace(pts); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
function path(d, fill, color, w) {
  var p = new Path2D(d);
  if (fill) { g.fillStyle = fill; g.fill(p); }
  if (color) { g.strokeStyle = color; g.lineWidth = w || 1; g.stroke(p); }
}
function oval(x, y, rx, ry, fill) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); }
function arc(x, y, r, a0, a1, color, w) { g.beginPath(); g.arc(x, y, r, a0, a1); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
function stops(gr, list) { for (var i = 0; i < list.length; i += 2) gr.addColorStop(list[i], list[i + 1]); return gr; }
/* свет сверху: переживает зеркальный разворот корабля */
function down(y0, y1, list) { return stops(g.createLinearGradient(0, y0, 0, y1), list); }
function ball(x0, y0, x1, y1, r, list) { return stops(g.createRadialGradient(x0, y0, 0, x1, y1, r), list); }
function glow(x, y, r, rgb, a) {
  oval(x, y, r, r, ball(x, y, x, y, r, [0, 'rgba(' + rgb + ',' + a + ')', 1, 'rgba(' + rgb + ',0)']));
}

/* все смотрят носом вправо вокруг нуля */
var SHIPS = {
  /* орбитер: белый фюзеляж, чёрные брюхо и нос, высокий киль, дельта-крыло, окна, три сопла */
  shuttle: function () {
    glow(-60, 0, 14, '255,170,80', .85);
    /* киль с чёрной передней кромкой и рулём */
    shape([[-43, -8], [-54, -38], [-41, -38], [-15, -9]], down(-38, -8, [0, '#f2f5fc', 1, '#9aa5c0']));
    line([[-15, -9], [-41, -38]], '#161b2c', 2.6);
    line([[-48, -36], [-37, -11]], '#5b6582', 1);
    /* сопла */
    [[-5, 4.6], [3, 4], [8, 3.2]].forEach(function (n) {
      shape([[-45, n[0] - 2], [-55, n[0] - n[1]], [-55, n[0] + n[1]], [-45, n[0] + 2]], down(n[0] - n[1], n[0] + n[1], [0, '#9099ad', 1, '#252a3c']));
      line([[-55, n[0] - n[1]], [-55, n[0] + n[1]]], '#ffc27a', 1.4);
    });
    var body = 'M-46,-9 L20,-10 C28,-10 30,-13 36,-12 C46,-10 55,-3 57,3 C57,8 50,11 40,11 L-46,11 Z';
    path(body, down(-13, 11, [0, '#ffffff', .45, '#e2e7f3', 1, '#8d98b4']));
    /* чёрные плитки на брюхе и носу */
    path('M-46,6 L38,6 C46,6 52,4 56,1 L57,3 C57,8 50,11 40,11 L-46,11 Z', '#141828');
    path('M50,-4.5 C54,-2 56,0 57,3 C57,6 55,8 51,9 C52,4 52,0 50,-4.5 Z', '#141828');
    /* маска кабины и окна */
    shape([[27, -10.5], [37, -11.5], [46, -6.5], [43, -4], [29, -5]], '#161b2c');
    [[29.5, -9.5, 3], [34, -10, 3], [38.5, -8.5, 3]].forEach(function (w) {
      shape([[w[0], w[1]], [w[0] + w[2], w[1]], [w[0] + w[2] + 1.4, w[1] + 2.8], [w[0] + .6, w[1] + 2.8]], '#8fd0ff');
    });
    /* створки грузового отсека */
    path('M-22,-8.5 C-22,-5.5 -19,-4.5 -15,-4.5 L18,-4.5 C21,-4.5 23,-6 23,-9', null, '#8a94b0', .7);
    line([[0, -9.5], [0, -4.5]], '#8a94b0', .7);
    g.beginPath(); g.arc(23, .5, 2.6, 0, TAU); g.strokeStyle = '#5b6582'; g.lineWidth = 1; g.stroke();
    /* гондола орбитальных двигателей */
    path('M-48,-7 C-48,-15 -30,-17 -22,-8 Z', down(-15, -7, [0, '#ffffff', 1, '#98a3bd']), '#6d7895', .8);
    /* ближнее крыло */
    shape([[18, 5], [-6, 9], [-37, 27], [-49, 27], [-45, 7]], down(5, 27, [0, '#f4f7ff', 1, '#99a4c0']));
    line([[19, 5.5], [-6, 9.5], [-37, 27]], '#141828', 3.2);
    line([[-45, 19], [-30, 19]], '#59627f', .9);
    line([[-47, 26], [-44, 9]], '#59627f', .9);
  },
  /* Starship: нержавейка, чёрная тепловая защита снизу, четыре щитка, кольцевые швы */
  starship: function () {
    glow(-60, 0, 20, '255,150,90', .8);
    shape([[-54, -8], [-82, 0], [-54, 8]], stops(g.createLinearGradient(-54, 0, -82, 0), [0, 'rgba(235,245,255,.95)', .35, 'rgba(255,190,120,.75)', 1, 'rgba(255,120,80,0)']));
    [-6, 0, 6].forEach(function (y) {
      shape([[-48, y - 1.8], [-55, y - 2.9], [-55, y + 2.9], [-48, y + 1.8]], '#4b5268');
      line([[-55, y - 2.9], [-55, y + 2.9]], '#dfeaff', 1);
    });
    /* щитки цвета плитки: кормовые крупные, носовые меньше и сидят на носовом конусе */
    path('M-47,-9 L-43,-23 L-32,-23 L-19,-9 Z', '#3b4259', '#59627c', .8);
    path('M28,-9 L31,-19 L39,-18 L49,-6 Z', '#3b4259', '#59627c', .8);
    /* нос тупой, скруглённый */
    var body = 'M-48,-10 L26,-10 C42,-10 58,-8 58,0 C58,8 42,10 26,10 L-48,10 Z';
    path(body, down(-10, 6, [0, '#7f89a0', .2, '#ffffff', .42, '#cfd6e6', .7, '#8c95aa', 1, '#5d667d']));
    path('M-48,1 L26,1 C42,1.5 52,1 58,0 C58,8 42,10 26,10 L-48,10 Z', down(1, 10, [0, '#454b62', 1, '#242839']));
    /* тонкий холодный контровой свет по нижней кромке */
    path('M-48,9.5 L26,9.5 C42,9.5 56,7.5 57.8,1', null, '#a9d4ff', 1.3);
    [-38, -28, -18, -8, 2, 12, 22].forEach(function (x) {
      line([[x, -10], [x, 1]], 'rgba(48,56,82,.6)', .9);
      line([[x, 1], [x, 10]], 'rgba(150,160,190,.22)', .7);
    });
    path('M-45,6 L-42,22 L-31,22 L-18,6 Z', '#252a3b', '#454d66', .8);
    path('M28,6 L32,18 L39,17 L48,5 Z', '#252a3b', '#454d66', .8);
    line([[-47, 6.5], [-18, 6.5]], '#6d7690', 1);
    line([[28, 6.5], [47, 5.5]], '#6d7690', 1);
  },
  /* боевая станция: шар, экваториальный жёлоб, вогнутая тарелка орудия, панели, огни */
  deathstar: function () {
    var R = 36;
    oval(0, 0, R, R, ball(14, -17, 4, -5, 44, [0, '#d9dee9', .5, '#99a1b4', 1, '#4a5164']));
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
    var s = 7;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 170; i++) {
      var x = r() * 72 - 36, y = Math.round((r() * 72 - 36) / 4.5) * 4.5;
      g.fillStyle = r() < .55 ? 'rgba(30,36,54,.28)' : 'rgba(240,245,255,.2)';
      g.fillRect(x, y, 2 + r() * 7, 1.6 + r() * 2.4);
    }
    [-27, -18, -8, 14, 23, 30].forEach(function (y) {
      g.beginPath(); g.moveTo(-37, y - 2); g.quadraticCurveTo(0, y + 3, 37, y - 2); g.strokeStyle = 'rgba(25,30,48,.45)'; g.lineWidth = .8; g.stroke();
    });
    /* жёлоб */
    g.beginPath(); g.moveTo(-37, 0); g.quadraticCurveTo(0, 9, 37, 0); g.strokeStyle = '#161a27'; g.lineWidth = 3.6; g.stroke();
    g.beginPath(); g.moveTo(-37, 2.4); g.quadraticCurveTo(0, 11.4, 37, 2.4); g.strokeStyle = 'rgba(232,238,252,.7)'; g.lineWidth = 1; g.stroke();
    /* тень со стороны, противоположной свету */
    oval(0, 0, R + 1, R + 1, stops(g.createLinearGradient(20, -24, -26, 30), [0, 'rgba(5,7,15,0)', .45, 'rgba(5,7,15,.12)', 1, 'rgba(5,7,15,.86)']));
    [[-22, 14], [-17, 19], [-9, 25], [-26, 7], [-12, 12], [-3, 18], [-19, -2], [4, 27]].forEach(function (p) { g.fillStyle = '#ffe3a8'; g.fillRect(p[0], p[1], 1.3, 1.3); });
    g.restore();
    /* тарелка: внутри свет наоборот, поэтому читается как впадина */
    oval(12, -15, 12, 11.4, ball(8, -10, 12, -15, 14, [0, '#c4cbdb', .55, '#6c7387', 1, '#2b3042']));
    for (var a = 0; a < 8; a++) line([[12, -15], [12 + Math.cos(a * TAU / 8 + .4) * 11, -15 + Math.sin(a * TAU / 8 + .4) * 10.5]], 'rgba(24,28,44,.55)', .8);
    arc(12, -15, 11.8, .1, 3.5, '#eef2fc', 1.5);
    arc(12, -15, 11.8, 3.5, TAU + .1, '#222737', 1.5);
    arc(12, -15, 5.5, 0, TAU, 'rgba(26,30,46,.7)', 1);
    glow(12, -15, 5, '170,255,190', .9);
    oval(12, -15, 1.8, 1.8, '#eafff0');
  },
  /* грузовой корабль-диск, вид сверху: две клешни с прорезью, кабина сбоку, антенна, синяя корма */
  falcon: function () {
    glow(-34, 0, 20, '90,175,255', .55);
    var plate = down(-30, 34, [0, '#e4e9f4', .55, '#aab2c5', 1, '#6d7590']);
    /* клешни */
    [-1, 1].forEach(function (s) {
      shape([[10, s * 28], [56, s * 14], [63, s * 12], [63, s * 5], [54, s * 4.5], [20, s * 4.5]], plate);
      line([[26, s * 11], [58, s * 9]], '#4d5570', 1);
      line([[34, s * 5], [34, s * 20]], '#5d6682', .9);
      line([[48, s * 5], [48, s * 15.5]], '#5d6682', .9);
      g.fillStyle = '#39415a'; g.fillRect(50, s * 7 - 1.5, 8, 3);
    });
    /* труба к кабине и кабина по правому борту */
    shape([[0, 24], [14, 21], [28, 33], [24, 41]], down(21, 41, [0, '#c6cddc', 1, '#59617a']));
    line([[8, 24], [24, 38]], '#4a526c', 1);
    path('M23,31 L38,33 L46,36 L46,39 L38,42 L23,43 Z', down(31, 43, [0, '#eef2fb', 1, '#707995']), '#404862', .8);
    path('M37,34 L45,36.5 L45,38.5 L37,41 Z', '#17213a');
    line([[37, 37.5], [45, 37.5]], '#a8dcff', .8);
    line([[40.5, 35], [40.5, 40]], '#dfe6f5', .7);
    /* боковой стыковочный порт */
    shape([[-8, -34], [6, -34], [8, -27], [-10, -27]], '#7d869e');
    /* диск с вырезом впереди */
    g.beginPath(); g.arc(0, 0, 31, .62, TAU - .62); g.lineTo(20, -4.5); g.lineTo(20, 4.5); g.closePath();
    g.fillStyle = ball(8, -13, 0, 0, 33, [0, '#f1f4fb', .55, '#b6bed0', 1, '#6b7389']); g.fill();
    g.strokeStyle = '#454d66'; g.lineWidth = 1; g.stroke();
    /* рыжие заплатки обшивки */
    g.fillStyle = '#a5705a';
    g.beginPath(); g.arc(0, 0, 27, -2.2, -1.75); g.arc(0, 0, 19, -1.75, -2.2, true); g.fill();
    g.beginPath(); g.arc(0, 0, 27, .95, 1.3); g.arc(0, 0, 18, 1.3, .95, true); g.fill();
    arc(0, 0, 22, .62, TAU - .62, 'rgba(55,63,88,.75)', 1);
    [-2.5, -1.9, -.9, .9, 1.9, 2.5, 3.14].forEach(function (a) {
      line([[Math.cos(a) * 10, Math.sin(a) * 10], [Math.cos(a) * 30, Math.sin(a) * 30]], 'rgba(55,63,88,.7)', .9);
    });
    /* коридор вперёд и центральный люк */
    shape([[8, -4], [20, -4], [20, 4], [8, 4]], '#9aa2b8');
    oval(0, 0, 9.5, 9.5, '#68718a'); oval(0, -1, 7, 7, '#c6cddd'); oval(0, -.5, 3, 3, '#323a54');
    line([[-7, -1], [7, -1]], '#4b536d', .8); line([[0, -8], [0, 6]], '#4b536d', .8);
    /* круглые вентиляционные решётки на корме */
    [[-17, -9], [-19, 0], [-17, 9]].forEach(function (p) { oval(p[0], p[1], 3.6, 3.6, '#333b54'); oval(p[0], p[1], 1.8, 1.8, '#8a93ab'); });
    /* прямоугольная стойка и круглая антенна-локатор по левому борту */
    line([[1, -12], [5, -18]], '#3d455e', 2.4);
    g.beginPath(); g.ellipse(7, -20, 8, 5.4, -.5, 0, TAU); g.fillStyle = down(-26, -15, [0, '#ffffff', 1, '#7a839c']); g.fill(); g.strokeStyle = '#39415a'; g.lineWidth = 1; g.stroke();
    line([[7, -20], [11, -24]], '#2d3550', 1.1);
    /* двигатель: широкая голубая дуга */
    arc(0, 0, 30, 2.25, 4.03, '#3f8fff', 5);
    arc(0, 0, 30, 2.33, 3.95, '#e8f6ff', 2);
  },
  /* первый спутник: полированный шар, шов-кольцо, четыре длинных уса назад */
  sputnik: function () {
    [[2, -12, -64, -30], [-6, -5, -57, -13], [-6, 5, -57, 13], [2, 12, -64, 30]].forEach(function (p, i) {
      line([[p[0], p[1]], [p[2], p[3]]], i < 2 ? '#e6ecfa' : '#a3adc6', 1.8);
      oval(p[2], p[3], 1.4, 1.4, '#e6ecfa');
    });
    oval(0, 0, 16, 16, ball(6, -7, 1, -2, 20, [0, '#ffffff', .22, '#dde4f3', .58, '#8c96b0', 1, '#343b54']));
    arc(0, 0, 14.6, .5, 2.4, 'rgba(190,215,255,.7)', 1.3);
    /* шов между полушариями */
    g.beginPath(); g.ellipse(-3, 0, 5, 15.8, 0, -Math.PI / 2, Math.PI / 2); g.strokeStyle = '#3f4866'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.ellipse(-1.8, 0, 5, 15.4, 0, -Math.PI / 2, Math.PI / 2); g.strokeStyle = '#eef2ff'; g.lineWidth = .7; g.stroke();
    /* конусы у корней антенн */
    [-1, 1].forEach(function (s) {
      shape([[-8, s * 12.4], [-8, s * 16.4], [-1, s * 13.4], [-1, s * 11.8]], '#8b94ae');
    });
    oval(6.5, -7, 3.6, 2.6, '#ffffff');
  },
  /* красный родстер с астронавтом за рулём */
  roadster: function () {
    [-29, 31].forEach(function (x) { oval(x, 8, 11.6, 11.6, '#100d18'); });
    /* дальний борт салона и дуга безопасности */
    shape([[-17, -4], [14, -4], [12, -7], [-15, -8]], '#4a0d16');
    path('M-20,-5 L-17,-13 C-15,-15 -11,-15 -10,-12 L-9,-5', null, '#d8deec', 2);
    /* астронавт: ранец, туловище, шлем с чёрным стеклом */
    path('M-14,-3 L-13,-13 L-7,-13 L-6,-3 Z', '#aab3c9');
    path('M-9,-2 C-9,-10 -7,-13 -3,-13 C2,-12 4,-8 5,-2 Z', down(-13, -2, [0, '#ffffff', 1, '#b4bdd2']));
    oval(-3, -19, 7, 7, ball(-1, -22, -3, -19, 8, [0, '#ffffff', 1, '#a9b3ca']));
    path('M-1,-24 C4,-23 5,-17 1,-14 C-2,-15 -3,-22 -1,-24 Z', '#10152a');
    line([[0, -22], [2, -20]], '#9fd4ff', 1.1);
    /* кузов: низкий клин с горбами крыльев */
    var body = 'M-47,7 L-47,-1 C-45,-6 -40,-8 -30,-8 C-23,-8 -18,-6 -15,-3 L13,-3 C19,-6 24,-7 31,-7 C41,-6 49,0 52,5 C52,9 49,11 44,11 L43,10 C43,-6 19,-6 19,10 L-17,10 C-17,-6 -41,-6 -41,10 L-44,10 Z';
    path(body, down(-8, 12, [0, '#ff8a80', .3, '#e0323c', .75, '#a5151f', 1, '#4e0a12']));
    path('M-46,-2 C-40,-6 -24,-7 -15,-2 L13,-2 C22,-6 40,-6 50,3', null, 'rgba(255,205,195,.85)', 1);
    /* дверь, воздухозаборник, порог */
    path('M-8,-2 C-9,4 -7,8 -3,8 L14,8 C17,5 17,1 16,-2', null, '#5c0b14', .9);
    path('M-19,0 L-10,1 L-11,7 L-15,6 Z', '#2c060c');
    line([[-16, 10], [18, 10]], '#1c1220', 2);
    /* рука на двери и на руле */
    line([[-4, -9], [0, -2], [10, -6]], '#f4f7ff', 3.4);
    arc(11.5, -6, 3, 0, TAU, '#1c2136', 1.3);
    /* лобовое стекло в рамке */
    shape([[15, -4], [5, -17], [9, -17], [22, -5]], 'rgba(150,205,255,.45)');
    line([[14, -3], [4.5, -17.5], [9, -17.5]], '#e6ebf7', 1.7);
    /* фара и стоп-сигнал */
    path('M40,-2 C44,-2 48,0 49,2 C45,3 41,1 40,-2 Z', '#fff3c4');
    path('M-47,0 L-43,0 L-43,3 L-47,3 Z', '#ffb0a0');
    [-29, 31].forEach(function (x) {
      oval(x, 10, 9.6, 9.6, '#0d1020'); arc(x, 10, 9, 3.6, 5.8, '#59607a', 1);
      oval(x, 10, 6.2, 6.2, ball(x + 1, 7, x, 10, 8, [0, '#ffffff', 1, '#7d86a0']));
      for (var a = 0; a < 5; a++) oval(x + Math.cos(a * TAU / 5 - .3) * 3.7, 10 + Math.sin(a * TAU / 5 - .3) * 3.7, 1.35, 1.35, '#232a40');
      oval(x, 10, 1.5, 1.5, '#e6ebf7');
    });
  }
};
var NAMES = Object.keys(SHIPS);
/* габариты рисунков вместе со свечением: левый, верх, правый, низ */
var BOX = {
  shuttle: [-75, -40, 59, 30], starship: [-83, -25, 62, 25], deathstar: [-38, -38, 38, 38],
  falcon: [-55, -36, 65, 44], sputnik: [-66, -31, 17, 31], roadster: [-49, -28, 54, 22]
};

function sprite(name, s, d) {
  var b = BOX[name], k = s * d;
  var cv = document.createElement('canvas');
  cv.width = Math.ceil((b[2] - b[0]) * k) + 2; cv.height = Math.ceil((b[3] - b[1]) * k) + 2;
  g = cv.getContext('2d');
  g.setTransform(k, 0, 0, k, 1 - b[0] * k, 1 - b[1] * k);
  g.lineJoin = 'round'; g.lineCap = 'round';
  SHIPS[name]();
  g = screen;
  return {
    cv: cv, x: b[0] * s - 1 / d, y: b[1] * s - 1 / d, w: cv.width / d, h: cv.height / d,
    r: Math.hypot(Math.max(-b[0], b[2]), Math.max(-b[1], b[3])) * s + 3
  };
}
function draw(sp, x, y, angle, alpha, flip) {
  g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(angle);
  if (flip) g.scale(-1, 1);
  g.drawImage(sp.cv, sp.x, sp.y, sp.w, sp.h); g.restore();
}
function size() { return W < 700 ? .58 : .76; }
function resize() {
  W = document.documentElement.clientWidth; H = window.innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (param === 'all') still();
}
function still() {
  NAMES.forEach(function (n, i) { draw(sprite(n, size(), dpr), W * (i % 2 ? .38 : .12) + 20, H * (.08 + i * .13), -.12, .6, false); });
}

var bag = [], cur = null, timer = null, raf = 0;
function next() {
  if (document.hidden) { timer = setTimeout(next, 4000); return; }
  if (!bag.length) bag = NAMES.slice().sort(function () { return Math.random() - .5; });
  var name = SHIPS[param] ? param : bag.pop();
  var flip = Math.random() < .5, big = name === 'deathstar';
  var y0 = H * rnd(.07, .72);
  cur = {
    name: name, sp: sprite(name, size() * rnd(.88, 1.05), dpr), flip: flip, t0: 0, last: null,
    /* Звезда смерти не летит: медленно проплывает и тает */
    dur: big ? 26000 : rnd(11000, 17000),
    x0: big ? W * rnd(.08, .8) : (flip ? W + 80 : -80),
    x1: 0, y0: y0, y1: y0 + (big ? 12 : rnd(-H * .14, H * .14))
  };
  cur.x1 = big ? cur.x0 + (flip ? -50 : 50) : (flip ? -80 : W + 80);
  raf = requestAnimationFrame(step);
}
function step(ts) {
  if (!cur.t0) cur.t0 = ts;
  var u = (ts - cur.t0) / cur.dur;
  /* стираем только прошлое место корабля, не весь холст */
  if (cur.last) g.clearRect(cur.last[0] - cur.sp.r, cur.last[1] - cur.sp.r, cur.sp.r * 2, cur.sp.r * 2);
  if (u >= 1) { cur = null; timer = setTimeout(next, rnd(14000, 30000)); return; }
  var x = cur.x0 + (cur.x1 - cur.x0) * u, y = cur.y0 + (cur.y1 - cur.y0) * u;
  var heading = Math.atan2(cur.y1 - cur.y0, Math.abs(cur.x1 - cur.x0)) * (cur.flip ? -1 : 1), ang = heading;
  if (cur.name === 'deathstar') ang = 0;
  else if (cur.name === 'sputnik') ang = heading + u * 1.8 - .9;          // медленно кувыркается
  else if (cur.name === 'roadster') ang = heading + Math.sin(u * 7) * .3; // покачивается, но не переворачивается
  draw(cur.sp, x, y, ang, .58 * Math.min(1, u * 6, (1 - u) * 6), cur.flip && cur.name !== 'deathstar');
  cur.last = [x, y];
  raf = requestAnimationFrame(step);
}

var rt = null;
window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 200); });
window.Flyby = { names: NAMES, sprite: sprite };  // для страницы проверки рисунков
resize();
if (param !== 'all' && !RM) timer = setTimeout(next, param ? 100 : 7000);
})();
