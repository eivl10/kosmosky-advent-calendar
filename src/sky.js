/* Sky: Чубрик на тарелке из поп-апа (слои 582×526). window.SkyPal.init(opts), plan(), now(), tap()
   opts: { flightLayer, perchHost, getPerch, lines, reducedMotion, onSound, sprites }
   getPerch() -> {x, y, size} в координатах perchHost: x,y это точка, где брюхо тарелки касается ветки,
   size это ширина всего спрайта Sky. onSound(x) зовётся по тапу, x из getPerch().
   Свой requestAnimationFrame работает только пока Sky в кадре (полёт и посадка). */
(function () {
  'use strict';
  if (window.SkyPal) return;

  var W0 = 582, H0 = 526, AX = 289, AY = 520;   // размер слоя и точка касания тарелки
  var FLY_W = 360;                               // ширина элемента в полёте (как у картинок)
  var SIT_MS = 10000, NS = 'skp';

  function pct(v, of) { return (v / of * 100).toFixed(3) + '%'; }
  function box(x, y, w, h) { return 'left:' + pct(x, W0) + ';top:' + pct(y, H0) + ';width:' + pct(w, W0) + ';height:' + pct(h, H0); }

  /* огоньки и дым как у тарелки из поп-апа Чёрной пятницы: точки по контуру и кромке глюкофона, координаты слоя 582×526 */
  var LAMPS = [[[3,405],[26,388],[53,376],[81,364],[107,350],[134,337],[161,325],[190,317],[219,311],[249,307],[278,305],[308,305],[338,307],[367,313],[396,321],[423,332],[450,345],[477,358],[503,372],[531,384],[558,395],[571,415],[547,431],[520,445],[496,462],[470,476],[443,489],[416,501],[387,509],[358,516],[329,520],[299,522],[269,522],[239,519],[210,514],[181,506],[153,496],[126,484],[100,470],[74,455],[49,439],[23,426]],[[7,407],[29,421],[55,427],[80,432],[106,437],[132,441],[158,444],[184,448],[210,449],[237,451],[263,452],[289,453],[315,453],[342,452],[368,450],[394,449],[420,446],[446,443],[472,439],[498,434],[523,429],[549,422],[572,410]]];
  var LAMP_COL = ['38,232,218', '255,196,28', '255,122,24', '168,86,255'];
  var HAZE = ['170,238,236', '196,176,252', '255,204,150', '198,220,240']; // светлее, чем в поп-апе: там дым на белом сайте, здесь в космосе

  var dots = {}, clouds = {};
  function dot(rgb) {
    if (dots[rgb]) return dots[rgb];
    var cv = document.createElement('canvas'); cv.width = cv.height = 64;
    var x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(' + rgb + ',1)');
    g.addColorStop(.45, 'rgba(' + rgb + ',.45)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (dots[rgb] = cv);
  }
  // клуб дыма: рисуется один раз на цвет и форму, дальше это картинка
  function cloud(rgb, v) {
    var key = rgb + v;
    if (clouds[key]) return clouds[key];
    var cv = document.createElement('canvas'); cv.width = cv.height = 128;
    var x = cv.getContext('2d');
    for (var i = 0; i < 26; i++) {
      var an = rnd(0, 7), d = Math.sqrt(Math.random()) * 36, r = rnd(12, 28);
      var px = 64 + Math.cos(an) * d, py = 64 + Math.sin(an) * d;
      var g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(' + rgb + ',.38)');g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
    return (clouds[key] = cv.toDataURL());
  }
  // один клуб: (x, y) центр в px родителя, size конечный поперечник
  function puff(host, x, y, size, dx, dy, life, al) {
    var p = document.createElement('i'); p.className = 'skp-puff';
    if (!p.animate) return;
    p.style.cssText = 'left:' + (x - size / 2).toFixed(1) + 'px;top:' + (y - size / 2).toFixed(1) + 'px;width:' + size.toFixed(1) + 'px;height:' + size.toFixed(1) +
      'px;background-image:url(' + cloud(HAZE[(Math.random() * 4) | 0], (Math.random() * 3) | 0) + ')';
    host.appendChild(p);
    p.animate([{ opacity: 0, transform: 'translate(0,0) scale(.35)' }, { opacity: al, offset: .18, transform: 'translate(' + (dx * .25).toFixed(1) + 'px,' + (dy * .25).toFixed(1) + 'px) scale(.6)' },
      { opacity: 0, transform: 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(1)' }], { duration: life, easing: 'ease-out', fill: 'forwards' }).onfinish = function () { remove(p); };
  }
  // огни бегут по контуру тарелки и по кромке навстречу друг другу
  function lights(cv, ts) {
    if (!cv || ts - cv.at < 45) return;
    cv.at = ts;
    var x = cv.getContext('2d');
    x.setTransform(.75, 0, 0, .75, 18, 18); x.clearRect(-24, -24, 630, 574);
    LAMPS.forEach(function (line, n) {
      var way = n ? -1 : 1;
      for (var i = 0; i < line.length; i++) {
        var at = i * way - ts / 85, wave = (at % 7 + 7) % 7;
        var lit = Math.max(0, 1 - wave / 3.4), col = ((Math.floor(at / 7) % 4) + 4) % 4, r = 14 + lit * 17;
        x.globalAlpha = .55 + lit * .45;
        x.drawImage(dot(LAMP_COL[col]), line[i][0] - r, line[i][1] - r, r * 2, r * 2);
      }
    });
    x.globalAlpha = 1;
  }
  function lampsOf(root) {
    var cv = root.querySelector('.skp-lamps');
    if (cv) cv.at = -1e9;
    return cv;
  }

  var CSS =
    '.skp{position:absolute;left:0;top:0;margin:0;padding:0;pointer-events:none;line-height:0}' +
    '.skp-perch{z-index:20}.skp-fly{z-index:4;width:360px;height:325.36px;will-change:transform,opacity}' +
    '.skp-sq,.skp-rock,.skp-chub{position:absolute;left:0;top:0;width:100%;height:100%}' +
    '.skp-sq{transform-origin:50% 99%}.skp-rock{transform-origin:50% 80%}' +
    '.skp img{position:absolute;left:0;top:0;width:100%;height:100%;max-width:none;margin:0;padding:0;border:0;display:block;-webkit-user-drag:none;user-select:none}' +
    '.skp-chub{transform-origin:50.17% 57.41%}' +
    '.skp canvas.skp-lamps{position:absolute;' + box(-24, -24, 630, 574) + ';max-width:none;margin:0;padding:0;border:0}' +
    '.skp-shadow{position:absolute;' + box(-6, 436, 594, 150) + ';border-radius:50%;background:radial-gradient(closest-side,rgba(0,6,10,.9),rgba(0,6,10,.62) 52%,rgba(0,6,10,0))}' +
    '.skp-smoke{position:absolute;left:0;top:0;width:100%;height:100%}' +
    '.skp-puff{position:absolute;display:block;opacity:0;background-size:100% 100%;pointer-events:none}' +
    '.skp-perch .skp-engine{top:90%;height:18%}' +
    '.skp-armL{transform-origin:45.36% 26.43%}.skp-armR{transform-origin:57.9% 27.57%}' +
    '.skp-lid{position:absolute;border-radius:50%;transform:scaleY(0);transform-origin:50% 0;background:linear-gradient(200deg,#7fbfb8,#3f8c8d 55%,#23545f);border-bottom:1px solid #0e2a33}' +
    '.skp-engine{position:absolute;left:15%;top:84%;width:70%;height:30%;border-radius:50%;' +
      'background:radial-gradient(closest-side,rgba(235,255,252,.95),rgba(79,214,207,.6) 34%,rgba(55,150,215,.24) 66%,rgba(55,150,215,0))}' +
    '.skp-core{position:absolute;left:33%;top:94.5%;width:34%;height:6.5%;border-radius:50%;background:radial-gradient(closest-side,#fff,rgba(150,250,240,.85) 45%,rgba(79,214,207,0))}' +
    '.skp-hit{position:absolute;pointer-events:auto;cursor:pointer;background:transparent;border:0;padding:0;margin:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '.skp-hit:focus{outline:none}.skp-hit:focus-visible{outline:3px solid #4fd6cf;outline-offset:2px}' +
    '.skp-mark,.skp-pt{position:absolute;width:0;height:0;pointer-events:none}' +
    '.skp-bubble{position:absolute;left:0;top:0;z-index:5;box-sizing:border-box;width:max-content;max-width:min(236px,calc(100vw - 24px));padding:9px 13px;' +
      'background:#fff;color:#08171f;border:2px solid #08171f;border-radius:12px;font:700 15px/1.3 "Trebuchet MS","Segoe UI",system-ui,sans-serif;text-align:center;pointer-events:none;transition:transform .1s linear}' +
    '.skp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '.skp-bubble:before,.skp-bubble:after{content:"";position:absolute;left:var(--tail,50%);top:100%;border:solid transparent;border-width:11px 8px 0;border-top-color:#08171f;margin-left:-8px}' +
    '.skp-bubble:after{border-width:8px 5px 0;border-top-color:#fff;margin-left:-5px}' +
    '.skp-bubble.below:before{top:auto;bottom:100%;border-width:0 8px 11px;border-color:transparent transparent #08171f}' +
    '.skp-bubble.below:after{top:auto;bottom:100%;border-width:0 5px 8px;border-color:transparent transparent #fff}' +
    '.skp-trail{position:absolute;left:0;top:0;z-index:3;pointer-events:none}.skp-trail svg{display:block;width:100%;height:100%}' +
    '.skp-live .skp-rock{animation:skp-rock 3.4s ease-in-out infinite}' +
    '.skp-live .skp-engine{animation:skp-glow 1.1s ease-in-out infinite alternate}' +
    '.skp-live .skp-core{animation:skp-core .23s linear infinite alternate}' +
    '.skp-live .skp-armL{animation:skp-armL 2.2s ease-in-out infinite}.skp-live .skp-armR{animation:skp-armR 2.2s ease-in-out infinite}' +
    '.skp-live.skp-talk .skp-armL{animation:skp-talkL .52s ease-in-out infinite}.skp-live.skp-talk .skp-armR{animation:skp-talkR .52s ease-in-out infinite}' +
    '.skp-live.skp-talk .skp-chub{animation:skp-nod .52s ease-in-out infinite}' +
    '.skp-live .skp-lid{animation:skp-blink 4.3s linear infinite}' +
    '.skp-fly .skp-engine{transform:scale(1.15,1.5)}' +
    '@keyframes skp-rock{0%,100%{transform:translateY(0) rotate(-1.8deg)}50%{transform:translateY(-3.2%) rotate(1.8deg)}}' +
    '@keyframes skp-glow{from{opacity:.65;transform:scale(.92)}to{opacity:1;transform:scale(1.08)}}' +
    '@keyframes skp-core{from{opacity:.7;transform:scaleX(.85)}to{opacity:1;transform:scaleX(1.08)}}' +
    '@keyframes skp-armL{0%,100%{transform:rotate(2.4deg)}50%{transform:rotate(-3deg)}}' +
    '@keyframes skp-armR{0%,100%{transform:rotate(-2.4deg)}50%{transform:rotate(3deg)}}' +
    '@keyframes skp-talkL{0%,100%{transform:rotate(5deg)}50%{transform:rotate(-7deg)}}' +
    '@keyframes skp-talkR{0%,100%{transform:rotate(5deg)}50%{transform:rotate(-7deg)}}' +
    '@keyframes skp-nod{0%,100%{transform:rotate(-1.6deg)}50%{transform:rotate(1.6deg)}}' +
    '@keyframes skp-blink{0%,92%,98%,100%{transform:scaleY(0)}94%,96%{transform:scaleY(1)}}';

  var STAR = '<svg viewBox="-6 -6 12 12"><path d="M0-6 L1.6-1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6-1.6Z" fill="currentColor"/></svg>';
  var COLS = ['#F2C45A', '#6FEADD', '#FFFFFF', '#9FD8FF'];

  var o = null, state = 'idle', planT = null, sitT = null, lineT = null, typeT = null, talkT = null;
  var sitEnd = 0, perchEl = null, bubble = null, bText = null, loopId = 0, flyId = 0, lineIdx = -1, side = 1, lastLayout = '', lastBubble = '';

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function el(cls, parent, html) {
    var d = document.createElement('div'); d.className = cls;
    if (html) d.innerHTML = html;
    if (parent) parent.appendChild(d);
    return d;
  }
  function remove(n) { if (n && n.parentNode) n.parentNode.removeChild(n); }

  function ship() {
    var s = o.sprites || (window.ASSETS && window.ASSETS.sky) || {};
    function img(cls, src) { return '<img class="' + cls + '" alt="" draggable="false" src="' + src + '">'; }
    return '<div class="skp-sq"><div class="skp-engine"></div><div class="skp-rock">' + img('skp-saucer', s.saucer) +
      '<canvas class="skp-lamps" width="473" height="431"></canvas><div class="skp-core"></div><div class="skp-chub">' + img('skp-armL', s.armL) + img('skp-armR', s.armR) + img('skp-body', s.body) +
      '<span class="skp-lid" style="' + box(253, 75, 34, 30) + '"></span><span class="skp-lid" style="' + box(301, 79, 38, 34) + '"></span></div></div></div>';
  }

  /* ---------- насест ---------- */
  function perchData() {
    var p = o.getPerch && o.getPerch();
    return p && isFinite(p.x) && isFinite(p.y) && p.size > 0 ? p : null;
  }
  // две метки в системе perchHost: по ним видно, где точка на экране с учётом крена и масштаба
  function markers(p) {
    var h = p.size * H0 / W0;
    var cx = p.x + p.size * (W0 / 2 - AX) / W0, cy = p.y - h * (AY - H0 / 2) / H0;
    var a = el('skp-mark', o.perchHost), b = el('skp-mark', o.perchHost);
    a.style.left = cx + 'px'; a.style.top = cy + 'px';
    b.style.left = (cx + 100) + 'px'; b.style.top = cy + 'px';
    return {
      read: function () {
        var r = a.getBoundingClientRect(), q = b.getBoundingClientRect(), dx = q.left - r.left, dy = q.top - r.top;
        return { x: r.left, y: r.top, k: Math.sqrt(dx * dx + dy * dy) / 100 || 1, ang: Math.atan2(dy, dx) * 180 / Math.PI };
      },
      drop: function () { remove(a); remove(b); }
    };
  }

  function layoutPerch(p) {
    var key = p.x.toFixed(1) + '|' + p.y.toFixed(1) + '|' + p.size.toFixed(1);
    if (key === lastLayout) return;
    lastLayout = key;
    var h = p.size * H0 / W0, s = perchEl.style;
    s.width = p.size + 'px'; s.height = h + 'px';
    s.left = (p.x - p.size * AX / W0) + 'px'; s.top = (p.y - h * AY / H0) + 'px';
  }

  function perchedLoop() {
    cancelAnimationFrame(loopId);
    var read = 0, smokeAt = 0, lamps = lampsOf(perchEl), smoke = perchEl.querySelector('.skp-smoke');
    loopId = requestAnimationFrame(function step(ts) {
      if (!perchEl) return;
      if (!o.reducedMotion || !lamps.drawn) { lights(lamps, ts); lamps.drawn = true; }
      if (!o.reducedMotion && state === 'sit' && ts >= smokeAt) { // дымок из-под брюха, в стороны и вниз
        smokeAt = ts + 280;
        var w = perchEl.offsetWidth, h = perchEl.offsetHeight, way = Math.random() < .5 ? -1 : 1, off = way * rnd(.26, .46);
        puff(smoke, w * (.5 + off), h * rnd(.93, 1.02), w * rnd(.36, .62), w * way * rnd(.16, .34), h * rnd(0, .14), rnd(1700, 2500), rnd(.7, .92));
      }
      if (ts - read >= 90) { // ёлка кренится медленно, чаще мерить незачем
        read = ts;
        var p = perchData();
        if (p) layoutPerch(p);
        placeBubble();
      }
      loopId = requestAnimationFrame(step);
    });
  }

  function placeBubble() {
    if (!perchEl || bubble.style.display === 'none') return;
    var head = perchEl.querySelector('.skp-head').getBoundingClientRect(), foot = perchEl.querySelector('.skp-foot').getBoundingClientRect();
    var L = o.flightLayer.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    var left = Math.max(8, Math.min(vw - 8 - bw, head.left - bw / 2));
    var top = head.top - bh - 13, below = top < 8;
    if (below) top = Math.min(vh - 8 - bh, foot.top + 16);
    if (!below && vw < 900) { // на телефоне реплика поднимается выше игрушек, а не ложится на них
      var toys = [].map.call(o.perchHost.querySelectorAll('.orn'), function (e) { return e.getBoundingClientRect(); });
      toys.sort(function (a, b) { return b.top - a.top; });
      toys.forEach(function (r) {
        if (left < r.right + 3 && left + bw > r.left - 3 && top < r.bottom + 3 && top + bh > r.top - 3) top = Math.max(8, r.top - bh - 5);
      });
    }
    var tail = Math.max(18, Math.min(bw - 18, head.left - left));
    var key = Math.round(left - L.left) + ',' + Math.round(top - L.top) + ',' + Math.round(tail) + ',' + below;
    if (key === lastBubble) return;
    lastBubble = key;
    bubble.classList.toggle('below', below);
    bubble.style.transform = 'translate(' + Math.round(left - L.left) + 'px,' + Math.round(top - L.top) + 'px)';
    bubble.style.setProperty('--tail', Math.round(tail) + 'px');
  }

  function say(step) {
    var lines = o.lines || [], n = lines.length, i;
    if (!n) return;
    if (step) i = (lineIdx + 1) % n;
    else { do { i = Math.floor(Math.random() * n); } while (n > 1 && i === lineIdx); }
    lineIdx = i;
    var text = lines[i], at = o.reducedMotion ? text.length : 0;
    var a = document.createElement('span'), b = document.createElement('span');
    b.style.visibility = 'hidden';
    bText.textContent = ''; bText.appendChild(a); bText.appendChild(b);
    bubble.lastChild.textContent = text;
    function put() { a.textContent = text.slice(0, at); b.textContent = text.slice(at); }
    clearInterval(typeT); clearTimeout(talkT); put();
    bubble.style.display = ''; lastBubble = '';
    if (at < text.length) typeT = setInterval(function () { at++; put(); if (at >= text.length) clearInterval(typeT); }, 38);
    if (perchEl) {
      perchEl.classList.add('skp-talk');
      talkT = setTimeout(function () { if (perchEl) perchEl.classList.remove('skp-talk'); }, text.length * 38 + 900);
    }
  }

  function anim(frames, dur) {
    var t = perchEl && perchEl.querySelector('.skp-sq');
    if (t && t.animate && !o.reducedMotion) t.animate(frames, { duration: dur, easing: 'ease-out' });
  }

  function land() {
    var p = perchData();
    if (!p) { state = 'idle'; schedule(4000); return; }
    state = 'sit';
    perchEl = el('skp skp-perch' + (o.reducedMotion ? '' : ' skp-live'), o.perchHost, '<div class="skp-shadow"></div><div class="skp-smoke"></div>' + ship() +
      '<span class="skp-pt skp-head" style="left:50%;top:1%"></span><span class="skp-pt skp-foot" style="left:50%;top:99%"></span>' +
      '<button type="button" class="skp-hit" aria-label="Sky" style="' + box(20, 305, 542, 215) + ';border-radius:50%"></button>' +
      '<button type="button" class="skp-hit" tabindex="-1" aria-hidden="true" style="' + box(205, 15, 180, 290) + ';border-radius:12px"></button>');
    [].forEach.call(perchEl.querySelectorAll('.skp-hit'), function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); tap(); });
    });
    lastLayout = ''; layoutPerch(p);
    if (o.reducedMotion) perchEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    anim([{ transform: 'scale(1,1)' }, { transform: 'scale(1.08,.9)', offset: .25 }, { transform: 'scale(.97,1.04)', offset: .6 }, { transform: 'scale(1,1)' }], 520);
    say(false);
    placeBubble();
    perchedLoop();
    arm(SIT_MS);
  }

  function arm(ms) {
    sitEnd = Date.now() + ms;
    clearTimeout(sitT); sitT = setTimeout(leave, ms);
  }

  function tap() {
    if (!o || state !== 'sit') return;
    var p = perchData();
    if (o.onSound) { try { o.onSound(p ? p.x : 0); } catch (e) { if (window.console) console.error(e); } }
    anim([{ transform: 'translateY(0) scale(1,1)' }, { transform: 'translateY(5%) scale(1.07,.9)', offset: .15 },
      { transform: 'translateY(-22%) scale(.96,1.06)', offset: .5 }, { transform: 'translateY(0) scale(1.05,.93)', offset: .8 },
      { transform: 'translateY(0) scale(1,1)' }], 650);
    say(true);
    arm(Math.max(sitEnd - Date.now(), 4500));
  }

  function clearPerch() {
    cancelAnimationFrame(loopId);
    clearTimeout(sitT); clearTimeout(talkT); clearInterval(typeT);
    remove(perchEl); perchEl = null;
    if (bubble) bubble.style.display = 'none';
  }

  function leave() {
    if (state !== 'sit') return;
    state = 'leave';
    clearTimeout(sitT); clearInterval(typeT);
    bubble.style.display = 'none';
    if (o.reducedMotion) {
      perchEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
      lineT = setTimeout(function () { clearPerch(); state = 'idle'; plan(); }, 400);
      return;
    }
    anim([{ transform: 'translateY(0)' }, { transform: 'translateY(4%) scale(1.04,.95)', offset: .3 }, { transform: 'translateY(-9%) scale(.98,1.03)', offset: .7 }, { transform: 'translateY(0)' }], 650);
    lineT = setTimeout(function () { clearPerch(); fly('out'); }, 650);
  }

  /* ---------- полёт: прилёт на ветку (in) и отлёт в космос (out) ---------- */
  function bez(p, t) {
    var u = 1 - t;
    return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
            u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]];
  }
  function trail(x, y, sz, dx, dy) {
    var tr = el('skp-trail', o.flightLayer, STAR);
    if (!tr.animate) { remove(tr); return; }
    tr.style.color = COLS[(Math.random() * COLS.length) | 0];
    tr.style.width = tr.style.height = sz + 'px';
    var a = 'translate(' + (x - sz / 2).toFixed(1) + 'px,' + (y - sz / 2).toFixed(1) + 'px)';
    var b = 'translate(' + (x - sz / 2 + dx).toFixed(1) + 'px,' + (y - sz / 2 + dy).toFixed(1) + 'px)';
    tr.animate([{ opacity: .95, transform: a + ' scale(1) rotate(0deg)' }, { opacity: 0, transform: b + ' scale(.2) rotate(120deg)' }],
      { duration: 1100, easing: 'ease-out', fill: 'forwards' }).onfinish = function () { remove(tr); };
  }

  function fly(mode) {
    var p = perchData();
    if (!p) { state = 'idle'; schedule(4000); return; }
    state = 'fly';
    var mk = markers(p), dir = side, dur = mode === 'in' ? rnd(4600, 5200) : rnd(3200, 3700), t0 = null, lastTrail = 0;
    var ship_ = el('skp skp-fly skp-live', o.flightLayer, ship());
    ship_.style.opacity = '0';
    var lamps = lampsOf(ship_), lastPuff = 0;
    flyId = requestAnimationFrame(function step(ts) {
      lights(lamps, ts);
      if (t0 === null) t0 = ts;
      var W = window.innerWidth, H = window.innerHeight, base = Math.max(110, Math.min(250, Math.min(W, H) * .34));
      var T = mk.read(), L = o.flightLayer.getBoundingClientRect(), end = p.size * T.k;
      function cl(x) { return Math.max(.05 * W, Math.min(.95 * W, x)); }
      var P = mode === 'in'
        ? [[cl(T.x - dir * .5 * W), Math.max(.1 * H, Math.min(.5 * H, T.y - .2 * H))], [T.x - dir * .34 * W, H], [T.x - dir * .15 * W, Math.min(H, T.y + .3 * H)], [T.x, T.y]]
        : [[T.x, T.y], [T.x + dir * .06 * W, T.y - .3 * H], [cl(T.x + dir * .3 * W), .06 * H], [cl(T.x + dir * .44 * W), -.05 * H]];
      var t = Math.min(1, (ts - t0) / dur), pos = bez(P, t);
      var a = bez(P, Math.max(0, t - .01)), b = bez(P, Math.min(1, t + .01));
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy) || 1, w = t * t * (3 - 2 * t), wpx, op, tilt;
      if (mode === 'in') {
        wpx = .1 * base * (1 - w) + end * w + 1.1 * base * Math.pow(Math.sin(Math.PI * t), 1.2);
        op = Math.min(1, t / .1);
      } else {
        wpx = end * (1 - t) + .1 * base * t + .45 * base * Math.sin(Math.PI * t) * (1 - .3 * t);
        op = Math.min(1, (1 - t) / .22);
      }
      // крен по курсу: в сторону движения и по крутизне
      tilt = (dx >= 0 ? 1 : -1) * Math.atan2(dy, Math.abs(dx)) * 28 + 13 * dx / len;
      tilt = Math.max(-24, Math.min(24, tilt));
      if (mode === 'in') tilt = tilt * (1 - Math.pow(t, 5)) + T.ang * w;
      else tilt = tilt * Math.min(1, t * 5) + T.ang * (1 - Math.min(1, t * 4));
      var sc = wpx / FLY_W, x = pos[0] - L.left, y = pos[1] - L.top;
      ship_.style.opacity = Math.max(0, op).toFixed(3);
      ship_.style.transform = 'translate3d(' + (x - FLY_W / 2).toFixed(1) + 'px,' + (y - FLY_W * H0 / W0 / 2).toFixed(1) + 'px,0) rotate(' + tilt.toFixed(1) + 'deg) scale(' + sc.toFixed(4) + ')';
      if (ts - lastTrail > 55 && t < .97) {
        lastTrail = ts;
        var sz = Math.max(5, Math.min(18, wpx * .07) * rnd(.6, 1.1));
        // шлейф из-под двигателя, сзади по курсу
        trail(x - dx / len * wpx * .4 + rnd(-7, 7), y - dy / len * wpx * .4 + wpx * .36 + rnd(-6, 6), sz, -dx / len * 28, rnd(8, 30));
      }
      if (ts - lastPuff > 90 && t < .95 && !o.reducedMotion) {
        lastPuff = ts;
        puff(o.flightLayer, x - dx / len * wpx * .34 + rnd(-6, 6), y - dy / len * wpx * .34 + wpx * .3, Math.max(10, wpx * rnd(.34, .55)), -dx / len * 18, rnd(6, 24), rnd(900, 1400), .55 * Math.max(0, Math.min(1, op)));
      }
      if (t < 1) { flyId = requestAnimationFrame(step); return; }
      remove(ship_); mk.drop();
      if (mode === 'in') land();
      else { state = 'idle'; plan(); }
    });
  }

  /* ---------- расписание ---------- */
  function schedule(ms, forced) {
    clearTimeout(planT);
    planT = setTimeout(function () { go(forced); }, ms);
  }
  function go(forced) {
    if (!o || state !== 'idle') return;
    var p = perchData();
    if (document.hidden || !p) { schedule(forced ? 1000 : 5000, forced); return; }
    var mk = markers(p), T = mk.read();
    mk.drop();
    if (T.y < 30 || T.y > window.innerHeight - 30) { schedule(4000, forced); return; }
    side = Math.random() < .5 ? 1 : -1;
    if (o.reducedMotion) land(); else fly('in');
  }

  function plan() { if (o && state === 'idle') schedule(rnd(25000, 45000)); }
  function now(opts) {
    if (!o || state !== 'idle') return;
    clearTimeout(planT);
    if (opts && opts.instant) { land(); return; }
    schedule(700, true);
  }

  function init(options) {
    o = options;
    if (!document.getElementById(NS + '-css')) {
      var s = document.createElement('style'); s.id = NS + '-css'; s.textContent = CSS;
      document.head.appendChild(s);
    }
    clearTimeout(planT); clearTimeout(lineT); cancelAnimationFrame(flyId); clearPerch(); remove(bubble);
    state = 'idle';
    bubble = el('skp-bubble', o.flightLayer, '<span aria-hidden="true"></span><span class="skp-sr"></span>');
    bubble.setAttribute('role', 'status');
    bText = bubble.firstChild;
    bubble.style.display = 'none';
  }

  window.SkyPal = { init: init, plan: plan, now: now, tap: tap, leave: leave, state: function () { return state; } };
})();
