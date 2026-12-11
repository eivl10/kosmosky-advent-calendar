/* Пролетающий корабль с видео в иллюминаторе. Модуль самодостаточный: свои стили, свой цикл.
   Слой #shipLayer лежит над звёздами и пасхалками, под ёлкой и текстом, нажатий не ловит.
   Проверка: ?ship=now запускает пролёт сразу; window.AdventShip.state() и .seek(0..1). */
(function () {
  'use strict';

  var VIDEO = 'porthole.mp4';
  var FIRST = 5, PAUSE = [20, 40], DUR = [51, 60];
  var ENGINE_ON = [3, 7], ENGINE_OFF = [4, 9], BOOST = 0.22;
  var R = 63, HW = 180, HH = 112;          /* радиус стекла и половины холста корпуса, в единицах рисунка */
  var NOZZLE = 141, FW = 135, FH = 90;     /* срез сопла и холст пламени */
  var TITAN = [[0, '#0e1640'], [.3, '#33418f'], [.66, '#8fd0f0'], [.82, '#f4e2bc'], [1, '#3a2868']];

  var CSS =
    '.ship-layer{position:fixed;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:0}' +
    '.ship{position:absolute;left:0;top:0;width:0;height:0;display:none;will-change:transform}' +
    '.ship canvas,.ship-glass,.ship video{position:absolute;display:block;max-width:none;pointer-events:none}' +
    '.ship-glass{border-radius:50%;overflow:hidden;background:radial-gradient(circle at 68% 30%,#23406a 0,#0d1a36 38%,#050a18 100%)}' +
    '.ship video{left:0;top:0;width:100%;height:100%;object-fit:cover;border-radius:50%;opacity:0;transition:opacity .6s}' +
    '.ship video.live{opacity:1}';

  var layer, ship, glass, video, hulls = {}, flame, fg;
  var pts = [], phone = false, K = 1, dpr = 1, jitter = [0, 0], routeW = 0, routeH = 0;
  var flying = false, flights = 0, dir = 1, T = 0, dur = 55, wait = FIRST;
  var engine = false, engineLeft = 0, power = 0, parts = [];
  var clock = 0, last = 0, now = { x: 0, y: 0, s: 0 };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- рисунок ---------- */
  function lin(g, x0, y0, x1, y1, stops) {
    var gr = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
    return gr;
  }
  function rad(g, x, y, r0, r1, stops) {
    var gr = g.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
    return gr;
  }
  function oval(g, x, y, rx, ry, fill) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.2832); g.fillStyle = fill; g.fill(); }
  function stroke(g, x0, y0, x1, y1, color, w) {
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = color; g.lineWidth = w; g.stroke();
  }
  function bulb(g, x, y, rgb, r) {
    oval(g, x, y, r * 3, r * 3, rad(g, x, y, 0, r * 3, [[0, 'rgba(' + rgb + ',.6)'], [1, 'rgba(' + rgb + ',0)']]));
    oval(g, x, y, r, r, 'rgb(' + rgb + ')');
    oval(g, x + r * .25, y - r * .3, r * .4, r * .4, '#fff');
  }
  function bell(g, x, y, size) { /* раструб смотрит назад, как двигатели на стволе ели */
    g.save(); g.translate(x, y); g.rotate(Math.PI / 2); g.scale(size, size);
    oval(g, 0, -14, 21, 7, '#8fb6ee'); oval(g, 0, -12, 17, 5, '#101846');
    g.beginPath(); g.moveTo(-11, -12); g.quadraticCurveTo(-13, 8, -23, 24); g.lineTo(23, 24); g.quadraticCurveTo(13, 8, 11, -12); g.closePath();
    g.fillStyle = lin(g, -22, 0, 22, 0, TITAN); g.fill();
    for (var i = 1; i < 4; i++) stroke(g, -11 - i * 3, -4 + i * 7, 11 + i * 3, -4 + i * 7, 'rgba(0,0,0,.4)', 1.2);
    oval(g, 0, 24, 23, 5.5, '#c9dcf6'); oval(g, 0, 24, 19, 4, '#080c22'); oval(g, 0, 24, 11, 2.6, '#3a5a9a');
    g.restore();
  }
  function hullPath(g) {
    g.beginPath(); g.moveTo(-108, -46);
    g.bezierCurveTo(-90, -74, -46, -86, 4, -85);
    g.bezierCurveTo(78, -83, 138, -42, 152, 0);
    g.bezierCurveTo(138, 42, 78, 83, 4, 85);
    g.bezierCurveTo(-46, 86, -90, 74, -108, 46);
    g.quadraticCurveTo(-116, 0, -108, -46);
    g.closePath();
  }
  function fin(g, side, d) {
    g.save(); g.scale(1, side);
    g.beginPath(); g.moveTo(-34, -78); g.bezierCurveTo(-66, -90, -100, -108, -144, -106);
    g.quadraticCurveTo(-112, -78, -104, -42); g.closePath();
    g.fillStyle = lin(g, -130 * d, -40, -50 * d, -108, side > 0
      ? [[0, '#14205c'], [.45, '#1f7f93'], [.8, '#7fe6da'], [1, '#d7f3e2']]
      : [[0, '#17406a'], [.5, '#1f7f93'], [1, '#14205c']]);
    g.fill();
    g.strokeStyle = '#e8c176'; g.lineWidth = 2.4; g.stroke();
    stroke(g, -118, -96, -76, -80, 'rgba(235,248,255,.45)', 1.6);
    bulb(g, -144, -106, side > 0 ? '125,255,156' : '255,157,107', 4);
    g.restore();
  }

  /* d = 1: нос вправо, d = -1: нос влево. Свет в обоих случаях тёплый сверху справа. */
  function drawHull(g, d) {
    g.save(); g.scale(d, 1); g.lineCap = 'round';

    fin(g, 1, d); fin(g, -1, d);
    bell(g, -113, -31, .55); bell(g, -113, 31, .55); bell(g, -114, 0, 1.1);

    stroke(g, 42, -80, 60, -102, '#8a6420', 3); stroke(g, 42, -80, 60, -102, '#d9ab4c', 1.5);
    bulb(g, 60, -102, '255,214,130', 3.4);

    hullPath(g);
    g.fillStyle = lin(g, -105 * d, 82, 105 * d, -82, [[0, '#0b1236'], [.3, '#26357c'], [.62, '#6fa9d6'], [.82, '#f1dcae'], [1, '#fff3cf']]);
    g.fill();

    g.save(); hullPath(g); g.clip();
    oval(g, 0, 0, 175, 120, rad(g, 62 * d, -62, 0, 125, [[0, 'rgba(255,205,120,.55)'], [1, 'rgba(255,205,120,0)']]));
    oval(g, 0, 0, 175, 120, rad(g, -70 * d, 70, 0, 150, [[0, 'rgba(4,6,26,.75)'], [1, 'rgba(4,6,26,0)']]));
    /* швы обшивки */
    g.strokeStyle = 'rgba(8,14,44,.42)'; g.lineWidth = 1.3;
    [[-62, 40], [106, 56]].forEach(function (s) {
      g.beginPath(); g.moveTo(s[0], -100); g.quadraticCurveTo(s[0] + s[1] * .5, 0, s[0], 100); g.stroke();
    });
    stroke(g, -110, -22, -76, -22, 'rgba(8,14,44,.42)', 1.3); stroke(g, -110, 22, -76, 22, 'rgba(8,14,44,.42)', 1.3);
    stroke(g, 80, -2, 150, -2, 'rgba(8,14,44,.42)', 1.3);
    /* металлический пояс с заклёпками у кормы и бирюзовая кайма у носа */
    g.beginPath(); g.moveTo(-90, -90); g.quadraticCurveTo(-70, 0, -90, 90); g.lineTo(-76, 90); g.quadraticCurveTo(-56, 0, -76, -90); g.closePath();
    g.fillStyle = lin(g, -95 * d, 60, -55 * d, -60, TITAN); g.fill();
    g.strokeStyle = '#e8c176'; g.lineWidth = 1.8; g.stroke();
    for (var i = -3; i <= 3; i++) oval(g, -73 - i * i * 1.05, i * 20, 2.1, 2.1, '#e9f4ff');
    g.beginPath(); g.moveTo(114, -70); g.quadraticCurveTo(134, 0, 114, 70); g.strokeStyle = '#2fd0c0'; g.lineWidth = 6; g.stroke();
    g.beginPath(); g.moveTo(121, -66); g.quadraticCurveTo(141, 0, 121, 66); g.strokeStyle = '#e8c176'; g.lineWidth = 1.8; g.stroke();
    g.restore();

    hullPath(g); g.strokeStyle = 'rgba(232,196,120,.85)'; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.moveTo(24, -82); g.bezierCurveTo(82, -76, 128, -42, 143, -12);
    g.strokeStyle = d > 0 ? 'rgba(255,246,214,.9)' : 'rgba(255,246,214,.2)'; g.lineWidth = 2.6; g.stroke();
    if (d < 0) { /* корма справа: свет ложится на неё */
      g.beginPath(); g.moveTo(-30, -83); g.bezierCurveTo(-66, -78, -90, -68, -105, -48);
      g.strokeStyle = 'rgba(255,246,214,.9)'; g.stroke();
    }

    /* гирлянда по нижнему борту */
    g.beginPath(); g.moveTo(-62, 74); g.quadraticCurveTo(24, 98, 112, 52); g.strokeStyle = 'rgba(20,28,64,.9)'; g.lineWidth = 1.4; g.stroke();
    [['255,205,104', -54, 76], ['79,214,207', -28, 81], ['255,122,138', -1, 83], ['255,205,104', 28, 81],
      ['125,255,156', 56, 76], ['255,205,104', 82, 68], ['79,214,207', 105, 56]].forEach(function (b) {
      bulb(g, b[1], b[2] + 2, b[0], 3);
    });
    g.restore();

    /* вырез под стекло, золотая рама и блик */
    g.save();
    g.globalCompositeOperation = 'destination-out'; oval(g, 0, 0, R, R, '#000');
    g.globalCompositeOperation = 'source-over';
    function ring(r0, r1, fill) {
      g.beginPath(); g.arc(0, 0, r1, 0, 6.2832); g.arc(0, 0, r0, 6.2832, 0, true); g.fillStyle = fill; g.fill();
    }
    ring(R + 9, R + 12, 'rgba(8,12,40,.55)');
    ring(R - 1, R + 9, lin(g, -R, R, R, -R, [[0, '#5c3f10'], [.55, '#d9ab4c'], [.82, '#fff0c0'], [1, '#8a6420']]));
    ring(R - 4, R - 1, 'rgba(40,22,6,.7)');
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4 + .39, bx = Math.cos(a) * (R + 4), by = Math.sin(a) * (R + 4);
      oval(g, bx, by, 2.6, 2.6, '#6a4a16'); oval(g, bx + .7, by - .7, 1.2, 1.2, '#fff0c0');
    }
    oval(g, 0, 0, R - 4, R - 4, rad(g, -R * .35, R * .4, R * .5, R * 1.55, [[0, 'rgba(3,6,20,0)'], [1, 'rgba(3,6,20,.55)']]));
    g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, R * .8, -1.2, -.35); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3.2; g.stroke();
    g.beginPath(); g.arc(0, 0, R * .8, -.18, -.06); g.stroke();
    g.restore();
  }

  function drawFlame(dt) {
    fg.setTransform(K * dpr, 0, 0, K * dpr, 0, 0);
    fg.clearRect(0, 0, FW, FH);
    if (power < .02 && !parts.length) return;
    fg.save(); fg.translate(FW - 16, FH / 2); fg.rotate(Math.PI / 2); /* ось y рисунка смотрит назад */
    fg.globalCompositeOperation = 'lighter'; fg.lineCap = 'round';
    if (power >= .02) {
      var len = 108 * power * rnd(.86, 1.08);
      oval(fg, 0, 3, 34, 15, rad(fg, 0, 3, 0, 32, [[0, 'rgba(150,210,255,' + (.7 * power).toFixed(2) + ')'], [1, 'rgba(80,140,255,0)']]));
      [[23, 1, 'rgba(60,120,255,.6)', 'rgba(60,60,230,0)'], [15, .76, 'rgba(120,215,255,.9)', 'rgba(60,140,255,0)'],
        [8, .5, 'rgba(255,255,255,1)', 'rgba(180,235,255,0)']].forEach(function (l) {
        var w = l[0] * (.5 + power * .5), h = Math.max(4, len * l[1]);
        fg.beginPath(); fg.moveTo(-w, 0); fg.bezierCurveTo(-w * 1.15, h * .4, -w * .2, h * .75, 0, h);
        fg.bezierCurveTo(w * .2, h * .75, w * 1.15, h * .4, w, 0); fg.closePath();
        fg.fillStyle = lin(fg, 0, 0, 0, h, [[0, l[2]], [1, l[3]]]); fg.fill();
      });
    }
    if (engine) parts.push({ x: rnd(-8, 8), y: rnd(4, 14), vx: rnd(-18, 18), vy: rnd(90, 190), l: 1 });
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt * 2.2;
      if (p.l <= 0 || p.y > FW - 18) { parts.splice(i, 1); continue; }
      stroke(fg, p.x, p.y, p.x - p.vx * .03, p.y - p.vy * .03, 'rgba(' + (p.l > .55 ? '255,236,190' : '120,170,255') + ',' + p.l.toFixed(2) + ')', 1.7);
    }
    fg.restore();
  }

  /* ---------- сборка ---------- */
  function place(node, x, y, w, h) {
    node.style.left = x * K + 'px'; node.style.top = y * K + 'px';
    node.style.width = w * K + 'px'; node.style.height = h * K + 'px';
  }
  function sizeShip() {
    var vw = document.documentElement.clientWidth;
    K = (vw >= 900 ? 300 : vw >= 600 ? 240 : Math.min(190, vw * .49)) / 300;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    [1, -1].forEach(function (d) {
      var c = hulls[d];
      c.width = Math.round(HW * 2 * K * dpr); c.height = Math.round(HH * 2 * K * dpr);
      place(c, -HW, -HH, HW * 2, HH * 2);
      var g = c.getContext('2d');
      g.setTransform(K * dpr, 0, 0, K * dpr, c.width / 2, c.height / 2);
      drawHull(g, d);
    });
    place(glass, -R, -R, R * 2, R * 2);
    flame.width = Math.round(FW * K * dpr); flame.height = Math.round(FH * K * dpr);
    face();
  }
  function face() {
    hulls[1].style.display = dir > 0 ? 'block' : 'none';
    hulls[-1].style.display = dir < 0 ? 'block' : 'none';
    var x = -NOZZLE - (FW - 16);
    place(flame, dir > 0 ? x : -x - FW, -FH / 2, FW, FH);
    flame.style.transform = dir > 0 ? '' : 'scaleX(-1)';
  }

  /* ---------- маршрут ---------- */
  function union(sel) {
    var u = null;
    Array.prototype.forEach.call(document.querySelectorAll(sel), function (n) {
      var r = n.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (!u) u = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      else {
        u.left = Math.min(u.left, r.left); u.top = Math.min(u.top, r.top);
        u.right = Math.max(u.right, r.right); u.bottom = Math.max(u.bottom, r.bottom);
      }
    });
    return u;
  }
  function route() {
    var vw = document.documentElement.clientWidth, vh = window.innerHeight, w = 300 * K;
    var tree = union('#scene .orn, #scene .slot, #scene .star');
    var jx = jitter[0], jy = jitter[1];
    phone = vw < 900;
    routeW = vw; routeH = vh;
    if (!phone) {
      /* заходит издалека сверху, подходит близко в свободном месте слева от ели под текстом, уходит вверх */
      var head = union('.head > *'), foot = union('.foot > *');
      var left = tree ? tree.left : vw * .45;
      var nx = clamp(left - w * .5, w * .55, vw * .45) + jx;
      var ny = head && foot ? (head.bottom + foot.top) / 2 : vh * .75;
      ny = clamp(ny, vh * .62, vh - w * .38) + jy;
      pts = [[vw * .06, vh * .15 + jy], [vw * .13, vh * .46], [nx, ny], [Math.max(nx + 40, left - w * .12), vh * .38 + jy], [vw * .5, vh * .08]];
    } else {
      /* на узком экране место есть по бокам от верхушки: слева близко, за звезду уходит вдаль, справа снова близко */
      var y = (tree ? clamp(tree.top, vh * .12, vh * .35) : vh * .22) + w * .46 + jy;
      pts = [[-vw * .2, y + vh * .22], [vw * .08, y + 34], [vw * .25, y], [vw * .5, y - 52], [vw * .75, y], [vw * .93, y + 28], [vw * 1.2, y + 70]];
    }
  }
  function spline(u) { /* Катмулл-Ром через все точки */
    var n = pts.length - 1, f = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
    var a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
    return [0, 1].map(function (j) {
      return .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    });
  }
  function along(t) { /* вблизи летит медленнее; обратный пролёт идёт той же кривой справа налево */
    var u = t + (phone ? -.2 : .32) * Math.sin(6.2832 * t) / 6.2832;
    return dir > 0 ? u : 1 - u;
  }
  function nearness(t) {
    var s = Math.sin(Math.PI * clamp(t, 0, 1));
    if (!phone) return Math.pow(s, 1.25);
    return Math.pow(Math.min(1, s * 1.2), 1.15) * (1 - .5 * Math.exp(-Math.pow((t - .5) / .09, 2)));
  }

  function render() {
    var p = spline(along(T)), q = spline(along(Math.min(1, T + .006))), o = spline(along(Math.max(0, T - .006)));
    var n = nearness(T), s = .18 + .82 * n;
    var angle = dir * clamp(Math.atan2(q[1] - o[1], Math.abs(q[0] - o[0])) * .3, -.2, .2) + Math.sin(clock * .8) * .022;
    var y = p[1] + Math.sin(clock * .55) * 5 * s;
    now.x = p[0]; now.y = y; now.s = s;
    ship.style.transform = 'translate3d(' + p[0].toFixed(2) + 'px,' + y.toFixed(2) + 'px,0) rotate(' + angle.toFixed(4) + 'rad) scale(' + s.toFixed(4) + ')';
    ship.style.opacity = clamp(Math.min(T, 1 - T) / .05, 0, 1).toFixed(2);
    var b = Math.round((.58 + .42 * n) * 50) / 50;
    ship.style.filter = b < 1 ? 'brightness(' + b + ')' : 'none';
  }

  /* ---------- видео и ход пролёта ---------- */
  function load() {
    if (video.getAttribute('src')) return;
    video.src = VIDEO;
  }
  function play() {
    var p = video.play();
    if (p && p.catch) p.catch(function () {});
  }
  function setEngine(on) {
    engine = on;
    engineLeft = on ? rnd(ENGINE_ON[0], ENGINE_ON[1]) : rnd(ENGINE_OFF[0], ENGINE_OFF[1]);
  }
  function start() {
    flights++; dir = flights % 2 ? 1 : -1;
    flying = true; T = 0; dur = rnd(DUR[0], DUR[1]); power = 0; parts = [];
    setEngine(Math.random() < .5);
    jitter = [rnd(-14, 14), rnd(-12, 12)];
    sizeShip(); route();
    ship.style.display = 'block';
    render(); drawFlame(0);
    load(); play();
  }
  function stop() {
    flying = false; engine = false;
    ship.style.display = 'none';
    video.pause();
    wait = rnd(PAUSE[0], PAUSE[1]);
  }
  function tick(ts) {
    requestAnimationFrame(tick);
    var dt = last ? Math.min(.1, (ts - last) / 1000) : 0;
    last = ts;
    if (document.hidden) return;
    clock += dt;
    if (!flying) {
      wait -= dt;
      if (wait < 2) load();
      if (wait <= 0) start();
      return;
    }
    engineLeft -= dt;
    if (engineLeft <= 0) setEngine(!engine);
    power += ((engine ? 1 : 0) - power) * Math.min(1, dt * 2.6);
    T += dt / dur * (1 + BOOST * power);
    if (T >= 1) { stop(); return; }
    render(); drawFlame(dt);
  }

  function init() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    layer = document.getElementById('shipLayer');
    if (!layer || !window.requestAnimationFrame) return;
    var st = document.createElement('style'); st.id = 'ship-css'; st.textContent = CSS; document.head.appendChild(st);

    ship = document.createElement('div'); ship.className = 'ship';
    flame = document.createElement('canvas'); flame.className = 'ship-flame'; fg = flame.getContext('2d');
    glass = document.createElement('div'); glass.className = 'ship-glass';
    video = document.createElement('video');
    video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
    ['muted', 'loop', 'playsinline', 'webkit-playsinline', 'disablepictureinpicture'].forEach(function (a) { video.setAttribute(a, ''); });
    video.tabIndex = -1;
    video.addEventListener('playing', function () { video.classList.add('live'); });
    video.addEventListener('error', function () { video.classList.remove('live'); });
    glass.appendChild(video);
    hulls[1] = document.createElement('canvas'); hulls[-1] = document.createElement('canvas');
    hulls[1].className = hulls[-1].className = 'ship-hull';
    [flame, glass, hulls[1], hulls[-1]].forEach(function (n) { ship.appendChild(n); });
    layer.appendChild(ship);
    sizeShip();

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) video.pause(); else if (flying) play();
    });
    window.addEventListener('resize', function () {
      if (!flying) return;
      /* на телефоне прячется адресная строка: из-за этого корабль не должен прыгать */
      if (document.documentElement.clientWidth === routeW && Math.abs(window.innerHeight - routeH) < 120) return;
      sizeShip(); route(); render();
    });
    /* телефон в режиме экономии не даёт видео играть самому: пробуем ещё раз по первому касанию */
    document.addEventListener('pointerdown', function () { if (flying && video.paused) play(); }, { passive: true });
    if (/[?&]ship=now(&|$)/.test(location.search)) wait = .3;
    requestAnimationFrame(tick);

    window.AdventShip = {
      state: function () {
        return {
          flying: flying, flights: flights, t: T, dur: dur, wait: wait, dir: dir, scale: now.s, engine: engine, power: power, width: 300 * K * now.s,
          porthole: { x: now.x, y: now.y, r: R * K * now.s },
          video: { src: video.getAttribute('src'), time: video.currentTime, paused: video.paused, muted: video.muted, live: video.classList.contains('live') }
        };
      },
      seek: function (t) { /* только для проверок и снимков */
        if (!flying) start();
        T = clamp(t, 0, .999); render();
      }
    };
  }

  try { init(); } catch (e) { if (window.console) console.error('ship: ' + (e && e.stack || e)); }
})();
