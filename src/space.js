/* Космический фон: открытый космос без планеты. window.Space = { init, resize, frame }.
   Всё тяжёлое рисуется один раз в offscreen-слои (один слой неба),
   в кадре только копирование слоёв, мерцание части звёзд, падающая звезда и спутник.
   Своего requestAnimationFrame нет. */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var SEED = 20261214;
  var STAR_COLORS = ['#a9c1ff', '#cfdcff', '#ffffff', '#fff2dd', '#ffdcae', '#ffc588'];

  var canvas = null, ctx = null, reduced = false;
  var W = 0, H = 0, D = 1, M = 0;      // размер в пикселях холста, плотность, запас на параллакс
  var builtW = 0, builtH = 0;
  var sky = null;
  var twinkles = [], sprites = [];
  var shoot = null, nextShoot = 0;

  // ---------- шум ----------
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var TABLE = new Float32Array(65536);
  (function () { var r = rng(SEED); for (var i = 0; i < 65536; i++) TABLE[i] = r(); })();

  function noise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
    var a = TABLE[y0 | x0], b = TABLE[y0 | x1], c = TABLE[y1 | x0], d = TABLE[y1 | x1];
    var top = a + (b - a) * fx;
    return top + (c + (d - c) * fx - top) * fy;
  }
  function fbm(x, y, oct) {
    var sum = 0, amp = 0.5, norm = 0;
    for (var i = 0; i < oct; i++) {
      sum += amp * noise(x, y); norm += amp; amp *= 0.52;
      var nx = x * 1.62 + y * 1.18 + 11.3;     // поворот между октавами прячет сетку
      y = y * 1.62 - x * 1.18 + 7.7; x = nx;
    }
    return sum / norm;
  }
  function smooth(a, b, v) {
    var t = (v - a) / (b - a);
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * (3 - 2 * t);
  }
  function mix(a, b, t) { return a + (b - a) * t; }
  function layer(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }
  function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r()); }

  // ---------- небо: глубина, Млечный Путь, дальние звёзды, луна ----------
  function buildSky() {
    var cssW = W / D, cssH = H / D, tall = cssH > cssW;
    var skyW = W + 2 * M, skyH = Math.ceil(H * 1.15) + 2 * M;
    var out = layer(skyW, skyH), g = out.getContext('2d');
    var r = rng(SEED + 1);

    // ось полосы Млечного Пути, в долях экрана
    var ax = (tall ? -0.15 : 0.02) * W, ay = (tall ? 1.02 : 1.14) * H;
    var bx = (tall ? 1.1 : 0.99) * W, by = (tall ? 0.30 : -0.06) * H;
    var len = Math.hypot(bx - ax, by - ay);
    var ux = (bx - ax) / len, uy = (by - ay) / len;
    var sigma = (tall ? 0.17 * W : 0.074 * W);
    var coreU = len * (tall ? 0.66 : 0.70);

    function titleFade(x, y) {      // за заголовком небо спокойнее
      return tall
        ? smooth(0.16, 0.40, y / H)
        : smooth(0.16, 0.55, Math.hypot((x / W - 0.17) * 1.15, y / H - 0.25));
    }
    var info = { dust: 0, core: 0 };
    function band(x, y, detail) {
      var u = (x - ax) * ux + (y - ay) * uy;
      var v = -(x - ax) * uy + (y - ay) * ux;
      var su = u / sigma, sv = v / sigma;
      info.dust = 0;
      if (sv > 3.2 || sv < -3.2) return 0;
      var warp = fbm(su * 0.8 + 3.1, sv * 0.9 + 9.4, 3) - 0.5;
      var warp2 = fbm(su * 2.6 + 40, sv * 2.6 + 17, 3) - 0.5;
      var cu = (u - coreU) / (len * 0.24);
      var core = Math.exp(-cu * cu);
      var s = sv + warp * 0.8;
      var clump = fbm(su * 1.1 + warp * 0.9, sv * 2.5 + warp2 * 0.9, 5);
      var fine = detail ? fbm(su * 6.5 + warp2 * 0.6, sv * 12 + warp, 3) : 0.5;
      var lane = s - 0.1 - warp2 * 0.5;
      var rift = Math.exp(-lane * lane * 22) * smooth(0.38, 0.62, fbm(su * 1.5 + 8, sv * 1.2 + 2, 4));
      var dn = fbm(su * 1.25 + warp2 * 1.1 + 21, s * 6 + warp2 * 1.4 + 5, 5);
      var dust = Math.min(1, rift + smooth(0.47, 0.69, dn + (fine - 0.5) * 0.35) * Math.exp(-s * s * 1.1));
      info.dust = dust; info.core = core;
      var width = 0.85 + core * 0.55;
      var base = Math.exp(-(s * s) / (width * width) * 1.25) * 0.9 + Math.exp(-sv * sv * 0.3) * 0.16;
      return base * (0.35 + 1.3 * clump) * (0.74 + 0.52 * fine) *
             (0.5 + 0.85 * core) * (1 - 0.74 * dust);
    }

    // мягкий слой считается в половинном размере
    var k = tall ? 0.38 : 0.45, lw = Math.ceil(skyW * k), lh = Math.ceil(skyH * k);
    var soft = layer(lw, lh), sg = soft.getContext('2d');
    var img = sg.createImageData(lw, lh), p = img.data, i = 0;
    for (var yy = 0; yy < lh; yy++) {
      var y = yy / k - M;
      for (var xx = 0; xx < lw; xx++, i += 4) {
        var x = xx / k - M;
        var I = band(x, y, true);
        var warm = 0;
        if (I > 0) { I *= 0.16 + 0.84 * titleFade(x, y); warm = info.core * info.core * I; }
        var dith = TABLE[(i >> 2) & 65535] * 1.6 - 0.8;
        p[i]     = 2 + I * 29 + warm * 22 + dith;
        p[i + 1] = 4 + I * 34 + warm * 13 + dith;
        p[i + 2] = 10 + I * 46 + warm * 2 - info.dust * I * 6 + dith;
        p[i + 3] = 255;
      }
    }
    sg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(soft, 0, 0, lw / k, lh / k);

    g.save();
    g.translate(M, M);

    // дальние звёзды: много слабых, мало ярких
    function dot(x, y, size, alpha, color) {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      if (size < 1.7) { g.fillRect(x, y, size, size); return; }
      g.beginPath(); g.arc(x, y, size / 2, 0, TAU); g.fill();
    }
    function color() {
      var q = r();
      return STAR_COLORS[q < 0.1 ? 0 : q < 0.34 ? 1 : q < 0.62 ? 2 : q < 0.8 ? 3 : q < 0.93 ? 4 : 5];
    }
    var scale = Math.min(1.3, Math.max(0.35, (cssW * cssH) / (1440 * 900)));
    var n = Math.round(4300 * scale), j, x2, y2, m, fade;
    for (j = 0; j < n; j++) {
      x2 = r() * (W + 2 * M) - M; y2 = r() * (skyH - 2 * M);
      m = Math.pow(r(), 5.5);
      fade = 0.45 + 0.55 * titleFade(x2, y2);
      dot(x2, y2, (0.65 + m * 1.7) * D, (0.16 + r() * 0.3 + m * 0.55) * fade, color());
    }
    // нижняя половина кадра не должна быть пустой
    n = Math.round(Math.max(260, 650 * scale));
    for (j = 0; j < n; j++) {
      x2 = r() * (W + 2 * M) - M; y2 = H * 0.55 + r() * (skyH - M - H * 0.55);
      m = Math.pow(r(), 3);
      dot(x2, y2, (0.8 + m * 1.6) * D, 0.25 + r() * 0.3 + m * 0.4, color());
    }
    // звёздная крупа внутри полосы
    n = Math.round(Math.max(7500, 17000 * scale));
    for (j = 0; j < n; j++) {
      var u = r() * len * 1.2 - len * 0.1, v = gauss(r) * sigma * (j % 3 ? 0.65 : 1.2);
      x2 = ax + u * ux - v * uy; y2 = ay + u * uy + v * ux;
      if (x2 < -M || x2 > W + M || y2 < -M || y2 > skyH - M) continue;
      band(x2, y2, false);
      if (r() < info.dust * 0.95) continue;
      m = Math.pow(r(), 7);
      fade = 0.3 + 0.7 * titleFade(x2, y2);
      dot(x2, y2, (0.55 + m * 1.2) * D, (0.12 + r() * 0.36 + m * 0.4) * fade, color());
    }
    // зерно: очень слабые точки, гуще к ядру
    n = Math.round(Math.max(6000, 18000 * scale));
    for (j = 0; j < n; j++) {
      var gu = j % 2 ? coreU + gauss(r) * len * 0.2 : r() * len * 1.1 - len * 0.05, gv = gauss(r) * sigma * 0.6;
      x2 = ax + gu * ux - gv * uy; y2 = ay + gu * uy + gv * ux;
      if (x2 < -M || x2 > W + M || y2 < -M || y2 > skyH - M) continue;
      band(x2, y2, false);
      if (r() < info.dust) continue;
      g.globalAlpha = (0.07 + r() * 0.17) * (0.25 + 0.75 * titleFade(x2, y2));
      g.fillStyle = STAR_COLORS[1 + (j % 3)];
      g.fillRect(x2, y2, 0.6 * D, 0.6 * D);
    }
    // несколько рассеянных скоплений
    for (j = 0; j < 7; j++) {
      var cu0 = len * (0.2 + r() * 0.75), cv0 = gauss(r) * sigma * 0.7, spread = (6 + r() * 14) * D;
      var qx = ax + cu0 * ux - cv0 * uy, qy = ay + cu0 * uy + cv0 * ux;
      for (var q = 0; q < 45; q++) {
        x2 = qx + gauss(r) * spread; y2 = qy + gauss(r) * spread;
        dot(x2, y2, (0.6 + Math.pow(r(), 6) * 1.3) * D, (0.2 + r() * 0.5) * (0.3 + 0.7 * titleFade(x2, y2)), STAR_COLORS[q % 3]);
      }
    }
    g.globalAlpha = 1;

    drawMoon(g, (tall ? 0.855 : 0.855) * W, (tall ? 0.275 : 0.215) * H,
             Math.max(11, Math.min(cssW, cssH) * (tall ? 0.036 : 0.026)) * D);
    g.restore();
    return out;
  }

  function drawMoon(g, cx, cy, R) {
    var s = Math.ceil(R * 2) + 4, c = layer(s, s), cg = c.getContext('2d');
    var img = cg.createImageData(s, s), p = img.data;
    var lx = 0.72, ly = -0.5, lz = 0.48;           // солнце справа сверху
    for (var y = 0; y < s; y++) {
      for (var x = 0; x < s; x++) {
        var dx = (x + 0.5 - s / 2) / R, dy = (y + 0.5 - s / 2) / R;
        var d2 = dx * dx + dy * dy;
        var cover = Math.max(0, Math.min(1, (1 - Math.sqrt(d2)) * R + 0.5));
        if (cover <= 0) continue;
        var nz = Math.sqrt(Math.max(0, 1 - d2));
        var sx = dx / (0.55 + nz * 0.45), sy = dy / (0.55 + nz * 0.45);   // сжатие деталей к краю
        var maria = smooth(0.44, 0.62, fbm(sx * 1.7 + 31, sy * 1.7 + 12, 5));
        var rough = fbm(sx * 6 + 5, sy * 6 + 91, 4) - 0.5;
        var slope = fbm(sx * 6 + 5.25, sy * 6 + 90.83, 4) - 0.5 - rough;   // тени у кратеров
        var lit = dx * lx + dy * ly + nz * lz + slope * 0.4;
        var sun = smooth(-0.04, 0.5, lit) * (0.55 + 0.45 * Math.max(0, lit));
        var alb = 0.96 - maria * 0.42 + rough * 0.18;
        var i = (y * s + x) * 4;
        p[i]     = 7 + sun * alb * 218;
        p[i + 1] = 10 + sun * alb * 212;
        p[i + 2] = 18 + sun * alb * 200;
        p[i + 3] = cover * 255;
      }
    }
    cg.putImageData(img, 0, 0);
    g.drawImage(c, cx - s / 2, cy - s / 2);
  }

  // ---------- звёзды, которые мерцают ----------
  function buildTwinkles() {
    var cssW = W / D, cssH = H / D, tall = cssH > cssW;
    var r = rng(SEED + 3);
    sprites = STAR_COLORS.map(function (color) {
      var s = Math.ceil(16 * D), c = layer(s, s), g = c.getContext('2d'), m = s / 2;
      var gr = g.createRadialGradient(m, m, 0, m, m, m);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.13, color);
      gr.addColorStop(0.24, color + '24');
      gr.addColorStop(1, color + '00');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      return c;
    });
    twinkles = [];
    var n = Math.round(Math.max(90, Math.min(230, cssW * cssH / 6000)));
    var guard = 0;
    while (twinkles.length < n && guard++ < 2000) {
      var x = r() * W, y = r() * H;
      var quiet = tall ? y < H * 0.27 : (x < W * 0.42 && y < H * 0.55);
      if (Math.hypot(x - 0.855 * W, y - (tall ? 0.275 : 0.215) * H) < 0.06 * Math.min(W, H)) continue;
      var m = Math.pow(r(), 4);
      if (quiet && (m > 0.12 || r() < 0.5)) continue;
      twinkles.push({
        x: x, y: y, c: (r() * 6) | 0,
        s: (0.36 + m * 1.0) * 16 * D,
        a: 0.45 + m * 0.55,
        f: 0.0008 + r() * 0.0024, ph: r() * TAU,
        amp: r() < 0.65 ? 0.6 : 0.15
      });
    }
  }

  // ---------- интерфейс ----------
  function resize(cssW, cssH, dpr) {
    if (!canvas || !cssW || !cssH) return;
    var d = Math.min(1.5, Math.max(1, dpr || 1));
    var w = Math.round(cssW * d), h = Math.round(cssH * d);
    if (w === W && h === H && sky) return;
    var rebuild = !sky || d !== D || w !== builtW || Math.abs(h - builtH) > builtH * 0.14;
    W = w; H = h; D = d; M = Math.ceil(18 * D);
    canvas.width = W; canvas.height = H;
    if (rebuild) {                       // мелкие изменения высоты (панель браузера) не пересчитываем
      var t0 = performance.now();
      sky = buildSky();
      api.stats.skyMs = Math.round(performance.now() - t0);
      buildTwinkles();
      satSprite = buildSatellite(D);
      builtW = W; builtH = H;
      api.stats.initMs = Math.round(performance.now() - t0);
    }
    shoot = null;
    frame(performance.now(), 0, 0);
  }

  function init(el, opts) {
    canvas = el;
    ctx = canvas.getContext('2d', { alpha: false });
    reduced = !!(opts && opts.reducedMotion);
    sky = null; W = H = 0; nextShoot = 0;
    if (canvas.clientWidth) resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1);
  }

  function drawShoot(t) {
    if (!nextShoot) nextShoot = t + (reduced ? 20000 : 4000 + Math.random() * 2000);
    if (!shoot && t >= nextShoot) {
      var tall = H > W;
      if (t - nextShoot < 1500) {
        var ang = Math.PI * (0.74 + Math.random() * 0.14);      // вниз и влево
        shoot = {
          t0: t, dur: 550 + Math.random() * 450,
          x: W * (0.45 + Math.random() * 0.5),
          y: H * (tall ? 0.28 + Math.random() * 0.42 : 0.04 + Math.random() * 0.55),
          dx: Math.cos(ang), dy: Math.sin(ang),
          run: (150 + Math.random() * 170) * D
        };
      }
      nextShoot = t + (reduced ? 30000 + Math.random() * 20000 : 8000 + Math.random() * 7000);
    }
    if (!shoot) return;
    var f = (t - shoot.t0) / shoot.dur;
    if (f >= 1 || f < 0) { shoot = null; return; }
    var hx = shoot.x + shoot.dx * shoot.run * f, hy = shoot.y + shoot.dy * shoot.run * f;
    var tail = Math.min(f * shoot.run, 90 * D);
    var tx = hx - shoot.dx * tail, ty = hy - shoot.dy * tail;
    var gr = ctx.createLinearGradient(tx, ty, hx, hy);
    gr.addColorStop(0, 'rgba(180,205,255,0)');
    gr.addColorStop(1, 'rgba(255,255,255,0.9)');
    ctx.globalAlpha = Math.min(1, Math.sin(f * Math.PI) * 1.6);
    ctx.strokeStyle = gr; ctx.lineWidth = 1.4 * D; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // спутник связи: золотистый корпус, две панели в клетку на штангах, тарелка, штырь с огнём
  var SAT_W = 40, SAT_H = 24, satSprite = null;
  function buildSatellite(d) {
    var c = layer(SAT_W * d, SAT_H * d), g = c.getContext('2d');
    g.scale(d, d); g.translate(SAT_W / 2, SAT_H / 2);
    g.lineCap = 'round'; g.lineJoin = 'round';
    function down(y0, y1, a, b) {          // свет сверху
      var gr = g.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, a); gr.addColorStop(1, b);
      return gr;
    }
    function line(x0, y0, x1, y1, color, w) {
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
      g.strokeStyle = color; g.lineWidth = w; g.stroke();
    }
    line(-8, 1, 8, 1, '#aab4cc', 1.2);                       // штанги панелей
    [-19, 7].forEach(function (x) {                          // солнечные панели
      g.fillStyle = down(-4, 6, '#6fa0ec', '#1c2f6b');
      g.fillRect(x, -4, 12, 10);
      g.strokeStyle = '#d3dcf0'; g.lineWidth = 0.8; g.strokeRect(x, -4, 12, 10);
      for (var k = 1; k < 4; k++) line(x + k * 3, -4, x + k * 3, 6, '#c3d2f2', 0.5);
      line(x, 1, x + 12, 1, '#c3d2f2', 0.6);
    });
    g.fillStyle = down(-4, 7, '#ffe7a6', '#8d6425');        // корпус в золотистой плёнке
    g.fillRect(-5, -4, 10, 11);
    g.fillStyle = '#fff3cd';                                 // верхняя грань
    g.beginPath(); g.moveTo(-5, -4); g.lineTo(-3, -6); g.lineTo(7, -6); g.lineTo(5, -4); g.closePath(); g.fill();
    g.fillStyle = '#6d4c1c';                                 // боковая грань в тени
    g.beginPath(); g.moveTo(5, -4); g.lineTo(7, -6); g.lineTo(7, 5); g.lineTo(5, 7); g.closePath(); g.fill();
    line(-5, 0, 5, -1.5, '#a97c30', 0.6); line(-5, 4, 5, 3, '#a97c30', 0.6);
    line(-2, -5, -2, -10, '#dfe6f6', 0.9);                   // штырь антенны
    g.fillStyle = '#eef2fc';                                 // тарелка, смотрит вниз
    g.beginPath(); g.moveTo(-5.5, 11); g.quadraticCurveTo(0, 3.5, 5.5, 11); g.closePath(); g.fill();
    g.fillStyle = '#7f8aa6';
    g.beginPath(); g.ellipse(0, 11, 5.5, 1.3, 0, 0, TAU); g.fill();
    line(0, 7.5, 0, 6, '#aab4cc', 1);
    line(0, 8, 0, 11.6, '#2b3248', 0.7);
    return c;
  }

  function drawSatellite(t, ox, oy) {
    var f = ((t + 7000) % 100000) / 30000;       // 30 с пролёт, 70 с пауза
    if (f > 1 || !satSprite) return;
    var tall = H > W;
    var x0 = W * 1.04, y0 = H * (tall ? 0.47 : 0.44), x1 = W * (tall ? -0.04 : 0.40), y1 = H * (tall ? 0.27 : -0.04);
    var x = mix(x0, x1, f) + ox, y = mix(y0, y1, f) + oy;
    var s = D * (tall ? 1.12 : 1.35);            // чтобы узнавались панели и тарелка
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.3 + 0.12 * Math.sin(t / 5000));
    ctx.globalAlpha = 0.76;
    ctx.drawImage(satSprite, -SAT_W / 2 * s, -SAT_H / 2 * s, SAT_W * s, SAT_H * s);
    if (t % 1700 < 130) { ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(-3 * s, -11 * s, 2 * s, 2 * s); }
    ctx.restore();
  }

  function frame(tMs, parallaxX, parallaxY) {
    if (!sky) return;
    var px = reduced ? 0 : Math.max(-1, Math.min(1, +parallaxX || 0));
    var py = reduced ? 0 : Math.max(-1, Math.min(1, +parallaxY || 0));
    ctx.drawImage(sky, Math.round(-M - px * 10 * D), Math.round(-M - py * 7 * D));

    var ox = -px * 16 * D, oy = -py * 11 * D;
    for (var i = 0; i < twinkles.length; i++) {
      var s = twinkles[i];
      var k = reduced ? 1 : 1 - s.amp * (0.5 + 0.5 * Math.sin(tMs * s.f + s.ph));
      ctx.globalAlpha = s.a * k;
      ctx.drawImage(sprites[s.c], s.x + ox - s.s / 2, s.y + oy - s.s / 2, s.s, s.s);
    }
    ctx.globalAlpha = 1;

    drawShoot(tMs);
    if (!reduced) drawSatellite(tMs, -px * 13 * D, -py * 9 * D);
  }

  var api = { init: init, resize: resize, frame: frame, satellite: buildSatellite, stats: { initMs: 0 } };
  window.Space = api;
})();
