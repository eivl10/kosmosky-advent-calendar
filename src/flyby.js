/* Пасхалки на фоне: вдалеке изредка пролетают узнаваемые силуэты, по одному.
   Рисунки свои, без чужих картинок. Проверка: ?fly=falcon (один сразу) или ?fly=all (все разом, стоят). */
(function () {
'use strict';
var c = document.getElementById('flyby');
if (!c || !c.getContext) return;
var g = c.getContext('2d'), W = 0, H = 0, dpr = 1;
var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var param = (/[?&]fly=([a-z]+)/.exec(location.search) || [])[1];

function rnd(a, b) { return a + Math.random() * (b - a); }
function shape(pts, fill) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); g.fillStyle = fill; g.fill();
}
function oval(x, y, rx, ry, fill) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
function stroke(x0, y0, x1, y1, color, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
function glow(x, y, r, rgb, a) {
  var gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  oval(x, y, r, r, gr);
}
function hull(y0, y1) {
  var gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, '#d9e2f2'); gr.addColorStop(1, '#55607c');
  return gr;
}

/* все смотрят носом вправо, габарит около 100 х 60 вокруг нуля */
var SHIPS = {
  shuttle: function () {
    glow(-52, 3, 16, '255,170,80', .9);
    shape([[-46, -4], [-34, -30], [-24, -30], [-14, -8]], '#aab6d0');
    shape([[-48, -8], [24, -10], [44, -4], [52, 4], [44, 10], [-48, 10]], hull(-10, 10));
    shape([[-40, 6], [-6, 6], [14, 10], [-44, 22]], '#7d89a8');
    shape([[-48, 10], [44, 10], [38, 13], [-48, 14]], '#232a40');
    shape([[26, -8], [37, -5], [34, -1], [25, -2]], '#1b2440');
    [-5, 3].forEach(function (y) { shape([[-54, y], [-48, y - 3], [-48, y + 5], [-54, y + 3]], '#38405a'); });
  },
  starship: function () {
    glow(-60, 0, 26, '255,160,90', .95); glow(-52, 0, 9, '230,240,255', 1);
    shape([[-30, -9], [-48, -22], [-48, -9]], '#4a526a'); shape([[-30, 9], [-48, 22], [-48, 9]], '#4a526a');
    g.beginPath(); g.moveTo(-50, -10); g.lineTo(26, -10); g.quadraticCurveTo(46, -9, 56, 0); g.quadraticCurveTo(46, 9, 26, 10); g.lineTo(-50, 10); g.closePath(); g.fillStyle = hull(-10, 10); g.fill();
    shape([[20, -9], [34, -18], [40, -7]], '#5a637e'); shape([[20, 9], [34, 18], [40, 7]], '#5a637e');
    [-36, -14, 8].forEach(function (x) { stroke(x, -10, x, 10, 'rgba(40,48,72,.55)', 1); });
  },
  deathstar: function () {
    var gr = g.createRadialGradient(10, -12, 2, 0, 0, 40);
    gr.addColorStop(0, '#c3cad8'); gr.addColorStop(.65, '#6e7589'); gr.addColorStop(1, '#2a2f40');
    oval(0, 0, 36, 36, gr);
    stroke(-35.6, 4, 35.6, 4, '#1b1f2c', 3); stroke(-34, 7, 34, 7, 'rgba(220,228,245,.35)', 1);
    oval(12, -14, 10, 9, '#4a5064'); oval(13, -14, 6, 5.5, '#333848'); oval(13.5, -14, 2, 2, '#c9ffd0');
    [[-22, -12, 8], [-14, 16, 12], [8, 18, 9], [-6, -24, 10], [14, 24, 6], [-26, 14, 5]].forEach(function (p) { stroke(p[0], p[1], p[0] + p[2], p[1], 'rgba(20,24,36,.45)', 1.4); });
  },
  falcon: function () {
    glow(-38, 0, 22, '110,190,255', .95);
    shape([[18, -20], [56, -12], [56, -5], [24, -3]], '#aab2c4');
    shape([[18, 20], [56, 12], [56, 5], [24, 3]], '#8a93a8');
    var gr = g.createRadialGradient(8, -10, 3, 0, 0, 42);
    gr.addColorStop(0, '#dde3ef'); gr.addColorStop(1, '#6a7288');
    oval(0, 0, 36, 28, gr);
    stroke(8, 18, 24, 34, '#97a0b6', 8); oval(26, 35, 7, 5.5, '#c6cede'); oval(28, 35, 3, 3, '#2a3550');
    g.beginPath(); g.ellipse(-2, 0, 30, 23, 0, 2.1, 4.2); g.strokeStyle = '#bfe4ff'; g.lineWidth = 3; g.stroke();
    oval(0, 0, 8, 6.5, '#525a70'); oval(-12, -12, 5, 4, '#7d869c');
    stroke(8, 0, 34, -8, 'rgba(50,56,76,.6)', 1.2); stroke(8, 0, 34, 8, 'rgba(50,56,76,.6)', 1.2);
  },
  sputnik: function () {
    [[-52, -22], [-46, -8], [-46, 8], [-52, 22]].forEach(function (p) { stroke(-6, p[1] * .3, p[0], p[1], 'rgba(210,222,245,.85)', 1.2); });
    var gr = g.createRadialGradient(5, -5, 1, 0, 0, 14);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#6a7490');
    oval(0, 0, 13, 13, gr);
  },
  roadster: function () {
    shape([[-46, 6], [-40, -4], [-18, -6], [-6, -14], [6, -14], [14, -4], [40, -2], [50, 6], [46, 12], [-44, 12]], '#c2343c');
    stroke(-6, -13, 8, -4, '#bcd2f0', 2);
    oval(-4, -14, 6, 6, '#eef3ff'); oval(-2, -14, 3, 3, '#1b2440'); stroke(-6, -9, -8, -1, '#eef3ff', 6);
    [-28, 28].forEach(function (x) { oval(x, 12, 9, 9, '#171c2e'); oval(x, 12, 4, 4, '#9aa4bc'); });
  }
};
var NAMES = Object.keys(SHIPS);

function draw(name, x, y, s, angle, alpha, flip) {
  g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(angle); g.scale(flip ? -s : s, s);
  SHIPS[name](); g.restore();
}
function resize() {
  W = document.documentElement.clientWidth; H = window.innerHeight; dpr = Math.min(1.5, window.devicePixelRatio || 1);
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (param === 'all') still();
}
function still() {
  NAMES.forEach(function (n, i) { draw(n, W * (i % 2 ? .38 : .12) + 20, H * (.08 + i * .13), W < 700 ? .55 : .85, -.12, .62, false); });
}

var bag = [], cur = null, timer = null, raf = 0;
function next() {
  if (document.hidden) { timer = setTimeout(next, 4000); return; }
  if (!bag.length) bag = NAMES.slice().sort(function () { return Math.random() - .5; });
  var name = SHIPS[param] ? param : bag.pop();
  var flip = Math.random() < .5, big = name === 'deathstar';
  var s = (W < 700 ? .46 : .68) * rnd(.8, 1.05), y0 = H * rnd(.07, .72);
  cur = {
    name: name, s: s, flip: flip, t0: 0,
    /* Звезда смерти не летит: медленно проплывает и тает */
    dur: big ? 26000 : rnd(11000, 17000),
    x0: big ? W * rnd(.08, .8) : (flip ? W + 80 : -80),
    x1: 0, y0: y0, y1: y0 + (big ? 12 : rnd(-H * .14, H * .14)),
    spin: name === 'roadster' || name === 'sputnik'
  };
  cur.x1 = big ? cur.x0 + (flip ? -50 : 50) : (flip ? -80 : W + 80);
  raf = requestAnimationFrame(step);
}
function step(ts) {
  if (!cur.t0) cur.t0 = ts;
  var u = (ts - cur.t0) / cur.dur;
  g.clearRect(0, 0, W, H);
  if (u >= 1) { cur = null; timer = setTimeout(next, rnd(14000, 30000)); return; }
  var x = cur.x0 + (cur.x1 - cur.x0) * u, y = cur.y0 + (cur.y1 - cur.y0) * u;
  var ang = cur.spin ? u * 5 : (cur.name === 'deathstar' ? 0 : Math.atan2(cur.y1 - cur.y0, Math.abs(cur.x1 - cur.x0)) * (cur.flip ? -1 : 1));
  draw(cur.name, x, y, cur.s, ang, .52 *Math.min(1, u * 6, (1 - u) * 6), cur.flip && cur.name !== 'deathstar');
  raf = requestAnimationFrame(step);
}

var rt = null;
window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 200); });
resize();
if (param !== 'all' && !RM) timer = setTimeout(next, param ? 100 : 7000);
})();
