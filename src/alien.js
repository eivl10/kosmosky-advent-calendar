/* Пришельцы из коробок. window.Alien.pop(boxEl, {variant, reducedMotion}) -> Promise
   0: тощий червь с глазами на стебельках, 1: пучок щупалец с одним глазом, 2: пухлый трёхглазый.
   Свет: тёплый сверху справа, холодный отсвет снизу слева. Все движения на WAAPI с общей длительностью. */
(function () {
  'use strict';
  if (window.Alien) return;

  var T = 2050, T_RM = 1700;      // весь номер, мс
  var VW = 160, VH = 240;         // холст персонажа; y = VH это проём коробки
  var uid = 0;

  var CSS = '.aln{position:absolute;pointer-events:none;z-index:6;-webkit-clip-path:inset(-60% -40% 0 -40%);clip-path:inset(-60% -40% 0 -40%)}' +
    '.aln svg{display:block;width:100%;height:100%;overflow:visible;max-width:none}';

  function addCss() {
    if (document.getElementById('aln-css')) return;
    var s = document.createElement('style'); s.id = 'aln-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  function f(n) { return Math.round(n * 10) / 10; }

  /* ---------- общие материалы ---------- */
  function stops(list) {
    return list.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] === undefined ? '' : ' stop-opacity="' + s[2] + '"') + '/>'; }).join('');
  }
  function radial(id, cx, cy, r, list) { return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '">' + stops(list) + '</radialGradient>'; }
  function linear(id, x1, y1, x2, y2, list) { return '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops(list) + '</linearGradient>'; }

  function defs(p, c) {
    return '<defs>' +
      radial(p + 'skin', .68, .24, .86, [[0, c.hi], [.34, c.mid], [.76, c.low], [1, c.deep]]) +
      linear(p + 'cool', 0, 1, .8, .2, [[0, '#a8e6ff', 1], [.45, '#4fb4ff', .55], [.8, '#4fb4ff', 0]]) +
      linear(p + 'warm', 1, 0, .3, .7, [[0, '#fff6d6', .95], [.5, '#ffd58a', .35], [1, '#ffd58a', 0]]) +
      radial(p + 'wet', .5, .5, .5, [[0, '#ffffff', .95], [.55, '#ffffff', .45], [1, '#ffffff', 0]]) +
      radial(p + 'white', .64, .3, .8, [[0, '#ffffff'], [.5, '#eef3e8'], [.85, '#b7c6cf'], [1, '#7d90ad']]) +
      radial(p + 'iris', .4, .7, .7, [[0, c.iris2], [.7, c.iris], [1, '#10233a']]) +
      '</defs>';
  }

  /* объёмное тело: градиент, пятна, тень снизу, два контровых света внутри контура, влажные блики */
  function blob(p, k, d, o) {
    o = o || {};
    var cid = p + 'b' + k;
    var s = '<clipPath id="' + cid + '"><path d="' + d + '"/></clipPath>' +
      '<path d="' + d + '" fill="url(#' + p + 'skin)" stroke="#06101c" stroke-opacity=".6" stroke-width="2.4"/>' +
      '<g clip-path="url(#' + cid + ')">';
    (o.spots || []).forEach(function (q) {
      s += '<ellipse cx="' + q[0] + '" cy="' + q[1] + '" rx="' + q[2] + '" ry="' + f(q[2] * .72) + '" fill="' + o.spot + '" opacity=".5"/>' +
        '<ellipse cx="' + f(q[0] + q[2] * .25) + '" cy="' + f(q[1] - q[2] * .25) + '" rx="' + f(q[2] * .3) + '" ry="' + f(q[2] * .2) + '" fill="#fff" opacity=".3"/>';
    });
    s += (o.inner || '') +
      '<path d="' + d + '" fill="none" stroke="url(#' + p + 'cool)" stroke-width="15" opacity=".42"/>' +
      '<path d="' + d + '" fill="none" stroke="url(#' + p + 'cool)" stroke-width="6" opacity=".95"/>' +
      '<path d="' + d + '" fill="none" stroke="url(#' + p + 'warm)" stroke-width="7"/>' +
      '</g>';
    (o.wet || []).forEach(function (w) {
      s += '<ellipse cx="' + w[0] + '" cy="' + w[1] + '" rx="' + w[2] + '" ry="' + w[3] + '" transform="rotate(' + w[4] + ' ' + w[0] + ' ' + w[1] + ')" fill="url(#' + p + 'wet)"/>';
    });
    return s;
  }

  function eye(p, i, cx, cy, r, lid) {
    var cid = p + 'e' + i;
    var top = 'M' + f(cx - r - 3) + ' ' + f(cy - r * 2.6) + 'H' + f(cx + r + 3) + 'V' + f(cy + r * .1) + 'Q' + cx + ' ' + f(cy + r * .55) + ' ' + f(cx - r - 3) + ' ' + f(cy + r * .1) + 'Z';
    var bot = 'M' + f(cx - r - 3) + ' ' + f(cy + r * .1) + 'Q' + cx + ' ' + f(cy + r * .55) + ' ' + f(cx + r + 3) + ' ' + f(cy + r * .1) + 'V' + f(cy + r + 5) + 'H' + f(cx - r - 3) + 'Z';
    return '<g class="eye" data-r="' + r + '">' +
      '<clipPath id="' + cid + '"><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/></clipPath>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + f(r + 3.2) + '" fill="' + lid + '" stroke="#06101c" stroke-opacity=".55" stroke-width="1.6"/>' +
      '<path d="M' + f(cx - r - 1.6) + ' ' + cy + 'A' + f(r + 1.6) + ' ' + f(r + 1.6) + ' 0 0 0 ' + cx + ' ' + f(cy + r + 1.6) + '" fill="none" stroke="#8fd8ff" stroke-width="1.6" opacity=".75" stroke-linecap="round"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="url(#' + p + 'white)"/>' +
      '<g clip-path="url(#' + cid + ')">' +
      '<g class="pupil"><circle cx="' + cx + '" cy="' + cy + '" r="' + f(r * .58) + '" fill="url(#' + p + 'iris)" stroke="#0d1b30" stroke-width="' + f(r * .07) + '"/>' +
      '<circle class="pup" cx="' + cx + '" cy="' + cy + '" r="' + f(r * .31) + '" style="transform-origin:' + cx + 'px ' + cy + 'px" fill="#070310"/></g>' +
      '<ellipse cx="' + f(cx + r * .3) + '" cy="' + f(cy - r * .34) + '" rx="' + f(r * .25) + '" ry="' + f(r * .19) + '" transform="rotate(-30 ' + f(cx + r * .3) + ' ' + f(cy - r * .34) + ')" fill="#fff"/>' +
      '<circle cx="' + f(cx - r * .32) + '" cy="' + f(cy + r * .36) + '" r="' + f(r * .1) + '" fill="#d4efff" opacity=".9"/>' +
      '<g class="lidT"><path d="' + top + '" fill="' + lid + '" stroke="#06101c" stroke-opacity=".7" stroke-width="2"/></g>' +
      '<g class="lidB"><path d="' + bot + '" fill="' + lid + '" stroke="#06101c" stroke-opacity=".6" stroke-width="1.6"/></g>' +
      '</g></g>';
  }

  function limb(d, w, c) {
    return '<path d="' + d + '" fill="none" stroke="' + c.deep + '" stroke-width="' + (w + 3.4) + '" stroke-linecap="round"/>' +
      '<path d="' + d + '" fill="none" stroke="#6cc4ff" stroke-width="' + w + '" stroke-linecap="round"/>' +
      '<path d="' + d + '" fill="none" stroke="' + c.low + '" stroke-width="' + (w - 2) + '" stroke-linecap="round" transform="translate(1 -1)"/>' +
      '<path d="' + d + '" fill="none" stroke="' + c.mid + '" stroke-width="' + f(w * .52) + '" stroke-linecap="round" transform="translate(1.6 -1.8)"/>' +
      '<path d="' + d + '" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="' + f(w * .14) + '" stroke-linecap="round" transform="translate(2.4 -2.6)"/>';
  }
  function hand(x, y, side, w, c) {
    var s = '';
    [[side * 14, -3], [side * 11, 9], [side * 1, 13]].forEach(function (v) {
      var d = 'M' + x + ' ' + y + 'l' + v[0] + ' ' + v[1];
      s += '<path d="' + d + '" stroke="' + c.deep + '" stroke-width="' + (w + 2.4) + '" stroke-linecap="round"/>' +
        '<path d="' + d + '" stroke="' + c.mid + '" stroke-width="' + w + '" stroke-linecap="round"/>' +
        '<circle cx="' + (x + v[0]) + '" cy="' + (y + v[1]) + '" r="' + f(w * .72) + '" fill="' + c.hi + '" stroke="' + c.deep + '" stroke-width="1.4"/>';
    });
    return s + '<circle cx="' + x + '" cy="' + y + '" r="' + f(w * 1.05) + '" fill="' + c.mid + '"/>';
  }

  // кисть, перекинутая пальцами через край крышки
  function grip(x, y, w, c) {
    var s = '<circle cx="' + x + '" cy="' + y + '" r="' + f(w * 1.25) + '" fill="' + c.mid + '" stroke="' + c.deep + '" stroke-width="1.8"/>';
    [-1, 0, 1].forEach(function (i) {
      var d = 'M' + f(x + i * w * 1.1) + ' ' + f(y - (i ? 1 : 3)) + 'q' + f(i * 2) + ' ' + f(w) + ' ' + f(i) + ' ' + f(w * 2.4);
      s += '<path d="' + d + '" fill="none" stroke="' + c.deep + '" stroke-width="' + f(w + 3) + '" stroke-linecap="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + c.mid + '" stroke-width="' + w + '" stroke-linecap="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + c.hi + '" stroke-width="' + f(w * .35) + '" stroke-linecap="round" transform="translate(1.4 -1)"/>';
    });
    return s;
  }
  function grabGroup(inner) { return '<g class="grab" opacity="0" style="transform-origin:80px 210px">' + inner + '</g>'; }

  function mouth(grin, face, scared) {
    return '<g class="m-grin">' + grin + '</g><g class="m-face" opacity="0">' + face + '</g><g class="m-o" opacity="0">' + scared + '</g>';
  }
  function tongue(x, y, w, len) {
    var d = 'M' + (x - w) + ' ' + y + 'C' + (x - w - 2) + ' ' + (y + len * .8) + ' ' + (x - w * .6) + ' ' + (y + len) + ' ' + x + ' ' + (y + len) +
      'C' + (x + w * .9) + ' ' + (y + len) + ' ' + (x + w + 2) + ' ' + (y + len * .7) + ' ' + (x + w) + ' ' + y + 'Z';
    return '<g class="tongue" style="transform-origin:' + x + 'px ' + y + 'px"><path d="' + d + '" fill="#d9769f" stroke="#5c1c42" stroke-width="2"/>' +
      '<path d="M' + x + ' ' + (y + 3) + 'Q' + (x - 2) + ' ' + (y + len * .55) + ' ' + x + ' ' + (y + len * .8) + '" fill="none" stroke="#9c3f6c" stroke-width="2" stroke-linecap="round"/>' +
      '<ellipse cx="' + (x + w * .42) + '" cy="' + (y + len * .62) + '" rx="' + f(w * .26) + '" ry="' + f(len * .16) + '" fill="#fff" opacity=".6"/></g>';
  }

  /* ---------- 0: червь с глазами на стебельках ---------- */
  function worm(p) {
    var c = { hi: '#f1ffa8', mid: '#a9cf3e', low: '#5b8a22', deep: '#1f3a14', iris: '#d98a14', iris2: '#ffe27a' };
    var body = 'M46 262C40 222 60 204 58 178C56 160 38 148 38 124C38 96 58 80 82 80C108 80 124 98 124 124C124 148 106 158 104 178C102 206 122 224 116 262Z';
    var ridges = '';
    [[168, 40], [182, 44], [197, 52], [213, 60], [229, 66]].forEach(function (q) {
      var y = q[0], w = q[1];
      ridges += '<path d="M' + (82 - w) + ' ' + (y - 4) + 'Q81 ' + (y + 13) + ' ' + (82 + w) + ' ' + (y - 4) + '" fill="none" stroke="#2c4a12" stroke-width="3" opacity=".55"/>' +
        '<path d="M' + (82 - w * .55) + ' ' + (y + 6) + 'Q81 ' + (y + 14) + ' ' + (82 + w * .55) + ' ' + (y + 6) + '" fill="none" stroke="#eaff9c" stroke-width="2.4" opacity=".55" stroke-linecap="round"/>';
    });
    function stalk(side, bx, by, ex, ey, r, i) {
      var d = 'M' + bx + ' ' + by + 'C' + (bx + side * 2) + ' ' + (by - 22) + ' ' + (ex - side * 6) + ' ' + (ey + 36) + ' ' + ex + ' ' + (ey + 8);
      return '<g class="wig" data-a="' + (side * 9) + '" style="transform-origin:' + bx + 'px ' + by + 'px">' + limb(d, 11, c) + eye(p, i, ex, ey, r, c.low) + '</g>';
    }
    var arms = '';
    [[-1, 62, 182, 'M62 182Q34 180 30 208', 30, 210], [1, 100, 184, 'M100 184Q128 182 132 210', 132, 212]].forEach(function (a) {
      arms += '<g class="arm" data-side="' + a[0] + '" style="transform-origin:' + a[1] + 'px ' + a[2] + 'px">' + limb(a[3], 10, c) + hand(a[4], a[5], a[0], 5, c) + '</g>';
    });
    var grin = '<path d="M54 126Q81 156 110 122Q82 136 54 126Z" fill="#2a1230" stroke="#1f3a14" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M71 133l1 10q5 3 8-1l0-9z M83 134l1 10q5 2 7-2l0-9z" fill="#fffbe0" stroke="#6b6a3a" stroke-width="1"/>' +
      '<path d="M50 123q4-1 7 6 M106 119q5-1 8-3" fill="none" stroke="#1f3a14" stroke-width="2.6" stroke-linecap="round"/>';
    var face = '<path d="M56 124Q82 128 108 122Q100 148 82 148Q64 148 56 124Z" fill="#2a1230" stroke="#1f3a14" stroke-width="3"/>' + tongue(86, 134, 12, 40);
    var scared = '<ellipse cx="81" cy="134" rx="13" ry="17" fill="#2a1230" stroke="#1f3a14" stroke-width="3"/><ellipse cx="81" cy="143" rx="8" ry="5" fill="#b8557f"/>';
    return {
      c: c, peek: 150, armK: 1,
      svg: arms +
        blob(p, 0, body, {
          spot: '#3f6a17', spots: [[52, 112, 7], [60, 100, 4], [112, 140, 5], [66, 170, 4], [104, 196, 6]],
          inner: '<path d="M70 262C66 220 74 196 76 150L96 150C96 196 102 220 100 262Z" fill="#f3f7bd" opacity=".55"/>' + ridges,
          wet: [[104, 100, 8, 14, 38], [93, 88, 3.5, 3, 0], [97, 168, 3, 14, 12], [58, 222, 2.5, 9, 6]]
        }) +
        '<circle cx="76" cy="116" r="2.4" fill="#1f3a14"/><circle cx="87" cy="115" r="2.4" fill="#1f3a14"/>' +
        mouth(grin, face, scared) +
        stalk(-1, 62, 92, 41, 44, 21, 0) + stalk(1, 100, 90, 122, 32, 18, 1) +
        grabGroup(limb('M62 186C20 184 6 124 14 70', 11, c) + grip(14, 66, 6, c) + limb('M100 188C142 184 156 124 148 70', 11, c) + grip(148, 66, 6, c))
    };
  }

  /* ---------- 1: щупальца и один большой глаз ---------- */
  function tentacle(p, k, seg, w0, w1, side, c, amp, grab) {
    var pts = [], i, s, n = 14;
    seg.forEach(function (q, j) {
      for (i = j ? 1 : 0; i <= n; i++) {
        var t = i / n, u = 1 - t;
        pts.push([u * u * u * q[0] + 3 * u * u * t * q[2] + 3 * u * t * t * q[4] + t * t * t * q[6],
                  u * u * u * q[1] + 3 * u * u * t * q[3] + 3 * u * t * t * q[5] + t * t * t * q[7]]);
      }
    });
    var L = [], R = [], suck = '', N = pts.length - 1;
    for (i = 0; i <= N; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / l, ny = dx / l, w = (w0 + (w1 - w0) * Math.pow(i / N, .8)) / 2;
      L.push(f(pts[i][0] + nx * w) + ' ' + f(pts[i][1] + ny * w));
      R.unshift(f(pts[i][0] - nx * w) + ' ' + f(pts[i][1] - ny * w));
      if (i > 4 && i % 3 === 0 && i < N - 1) {
        var sx = f(pts[i][0] + side * nx * w * .42), sy = f(pts[i][1] + side * ny * w * .42), sr = f(w * .48);
        suck += '<circle cx="' + sx + '" cy="' + sy + '" r="' + sr + '" fill="#58d6cb" stroke="#0d4a55" stroke-width="1.2"/>' +
          '<circle cx="' + f(+sx + sr * .16) + '" cy="' + f(+sy - sr * .16) + '" r="' + f(sr * .46) + '" fill="#12606a"/>' +
          '<circle cx="' + f(+sx + sr * .45) + '" cy="' + f(+sy - sr * .45) + '" r="' + f(sr * .2) + '" fill="#fff"/>';
      }
    }
    var end = pts[N], root = pts[0], rr = f(w1 / 2);
    var d = 'M' + L.join('L') + 'A' + rr + ' ' + rr + ' 0 0 0 ' + R[0] + 'L' + R.slice(1).join('L') + 'Z';
    var spine = 'M' + pts.slice(2, N - 1).map(function (q) { return f(q[0] + 2) + ' ' + f(q[1] - 2); }).join('L');
    return '<g class="' + (grab ? 'arm' : 'wig') + '" data-side="' + grab + '" data-a="' + amp + '" style="transform-origin:' + root[0] + 'px ' + root[1] + 'px">' +
      blob(p, k, d, { wet: [] }) +
      '<path d="' + spine + '" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="' + f(w0 * .1) + '" stroke-linecap="round" stroke-linejoin="round"/>' +
      suck + '</g>';
  }
  function squid(p) {
    var c = { hi: '#bfe6ff', mid: '#3b7fd6', low: '#1d4790', deep: '#0b1a44', iris: '#12a89c', iris2: '#c8fff0' };
    var head = 'M36 264C34 232 46 214 42 190C26 174 22 150 24 130C28 94 50 76 82 76C116 76 138 98 138 132C138 154 132 176 120 190C116 214 130 234 126 264Z';
    var back = tentacle(p, 1, [[62, 112, 48, 80, 26, 76, 30, 54], [30, 54, 33, 40, 48, 42, 46, 54]], 19, 6, -1, c, -13, 0) +
      tentacle(p, 2, [[84, 90, 80, 62, 102, 56, 90, 34], [90, 34, 82, 22, 70, 32, 77, 40]], 16, 5, 1, c, 11, 0) +
      tentacle(p, 3, [[104, 112, 122, 82, 142, 82, 138, 60], [138, 60, 133, 46, 118, 52, 124, 62]], 19, 6, 1, c, 13, 0);
    var front = tentacle(p, 4, [[52, 216, 20, 232, -2, 206, 12, 176], [12, 176, 20, 160, 38, 168, 30, 180]], 27, 8, 1, c, 0, -1) +
      tentacle(p, 5, [[112, 216, 144, 232, 164, 204, 150, 174], [150, 174, 142, 158, 124, 166, 132, 178]], 27, 8, -1, c, 0, 1) +
      tentacle(p, 6, [[68, 228, 62, 262, 28, 258, 22, 238], [22, 238, 20, 226, 32, 222, 36, 230]], 23, 7, -1, c, 8, 0) +
      tentacle(p, 7, [[96, 228, 104, 262, 138, 258, 142, 236], [142, 236, 142, 224, 130, 222, 128, 230]], 23, 7, 1, c, -8, 0);
    var grin = '<path d="M58 178Q80 194 108 172Q96 196 78 194Q64 192 58 178Z" fill="#081530" stroke="#0b1a44" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M70 184l5 10 5-8z M94 181l3 10 6-14z" fill="#fffbe6"/>';
    var face = '<path d="M58 176Q82 182 108 174Q100 198 82 198Q64 198 58 176Z" fill="#081530" stroke="#0b1a44" stroke-width="3"/>' + tongue(88, 186, 11, 34);
    var scared = '<path d="M60 188Q66 176 72 186T84 186T96 186T108 182Q100 200 84 198Q68 200 60 188Z" fill="#081530" stroke="#0b1a44" stroke-width="3" stroke-linejoin="round"/>';
    return {
      c: c, peek: 80, armK: -.35,
      svg: back +
        blob(p, 0, head, {
          spot: '#102a63', spots: [[44, 112, 7], [56, 96, 4], [124, 156, 6], [46, 160, 4], [74, 214, 7], [104, 232, 5]],
          wet: [[112, 99, 8, 15, 42], [97, 85, 4, 3, 0], [118, 203, 3, 11, -8]]
        }) +
        eye(p, 0, 80, 130, 37, c.mid) +
        '<path d="M42 97Q62 82 86 87" fill="none" stroke="' + c.deep + '" stroke-width="6" stroke-linecap="round" class="brow" style="transform-origin:66px 90px"/>' +
        mouth(grin, face, scared) +
        front +
        grabGroup(tentacle(p, 8, [[66, 274, 22, 240, -2, 130, 14, 80], [14, 80, 24, 56, 46, 66, 38, 84]], 26, 9, -1, c, 0, 0) +
          tentacle(p, 9, [[98, 274, 142, 240, 166, 130, 150, 80], [150, 80, 140, 56, 118, 66, 126, 84]], 26, 9, 1, c, 0, 0))
    };
  }

  /* ---------- 2: пухлый, три глаза и язык ---------- */
  function chub(p) {
    var c = { hi: '#ffe59a', mid: '#e8962c', low: '#a85514', deep: '#4a2008', iris: '#1f8fa8', iris2: '#b4f4ff' };
    var body = 'M80 88C114 88 132 108 134 138C136 158 152 178 148 208C146 234 138 258 130 266L30 266C22 258 14 234 12 208C8 178 24 158 26 138C28 108 46 88 80 88Z';
    var horns = '';
    [['M40 112C28 100 24 86 28 76C40 78 52 90 56 100Z', -8], ['M120 112C132 100 138 86 134 74C122 78 108 90 104 100Z', 8]].forEach(function (h, i) {
      horns += '<g class="wig" data-a="' + h[1] + '" style="transform-origin:' + (i ? 112 : 48) + 'px 108px">' + blob(p, 1 + i, h[0], { wet: [] }) + '</g>';
    });
    var arms = '';
    [[-1, 30, 190, 'M30 190Q6 192 9 214', 9, 216], [1, 130, 190, 'M130 190Q154 192 151 214', 151, 216]].forEach(function (a) {
      arms += '<g class="arm" data-side="' + a[0] + '" style="transform-origin:' + a[1] + 'px ' + a[2] + 'px">' + limb(a[3], 15, c) + hand(a[4], a[5], a[0], 7, c) + '</g>';
    });
    var grin = '<path d="M38 164Q80 178 124 160Q116 204 80 205Q46 204 38 164Z" fill="#2a0c20" stroke="#4a2008" stroke-width="3.4" stroke-linejoin="round"/>' +
      '<path d="M53 169l3 14q7 2 9-1l0-11z M96 169l2 13q6 2 10-3l0-14z" fill="#fff7de" stroke="#8a6a3c" stroke-width="1"/>' +
      tongue(86, 188, 17, 32);
    var face = '<path d="M36 162Q80 168 126 158Q122 212 80 212Q42 210 36 162Z" fill="#2a0c20" stroke="#4a2008" stroke-width="3.4"/>' +
      '<path d="M53 165l3 14q7 2 9-1l0-12z M96 165l2 13q6 2 10-3l0-13z" fill="#fff7de"/>' + tongue(82, 182, 22, 54);
    var scared = '<ellipse cx="81" cy="182" rx="21" ry="25" fill="#2a0c20" stroke="#4a2008" stroke-width="3.4"/>' +
      '<ellipse cx="81" cy="196" rx="13" ry="8" fill="#c0628c"/><path d="M74 159q7 8 14 0" fill="#fff7de"/>';
    return {
      c: c, peek: 102, armK: 1,
      svg: horns + arms +
        blob(p, 0, body, {
          spot: '#8a3f0c', spots: [[34, 150, 8], [30, 172, 5], [128, 190, 7], [136, 214, 4], [46, 224, 5], [112, 230, 8]],
          inner: '<ellipse cx="84" cy="232" rx="46" ry="36" fill="#fff0b8" opacity=".4"/>' +
            '<path d="M48 214q36 12 72-2M56 227q28 9 56-1" fill="none" stroke="#8a3f0c" stroke-width="2.6" opacity=".45" stroke-linecap="round"/>',
          wet: [[116, 160, 8, 17, 30], [104, 96, 5, 4, 20], [40, 200, 3, 12, 20], [136, 230, 3, 10, 0]]
        }) +
        mouth(grin, face, scared) +
        '<g class="wig" data-a="-5" style="transform-origin:46px 150px">' + eye(p, 0, 44, 128, 18, c.mid) + '</g>' +
        '<g class="wig" data-a="6" style="transform-origin:116px 150px">' + eye(p, 1, 118, 124, 17, c.mid) + '</g>' +
        '<g class="wig" data-a="3" style="transform-origin:80px 130px">' + eye(p, 2, 81, 108, 23, c.mid) + '</g>' +
        grabGroup(limb('M34 196C2 190 -6 124 10 80', 16, c) + grip(10, 76, 8, c) + limb('M126 196C158 190 166 124 150 80', 16, c) + grip(150, 76, 8, c))
    };
  }

  var KINDS = [worm, squid, chub];

  /* ---------- сценарий ---------- */
  // frames: [мс, {свойства}, плавность]
  function play(list, el, frames, dur) {
    if (!el) return;
    var k = frames.map(function (fr) {
      var o = { offset: Math.min(1, fr[0] / dur) }, key;
      for (key in fr[1]) o[key] = fr[1][key];
      o.easing = fr[2] || 'ease-in-out';
      return o;
    });
    var a = el.animate(k, { duration: dur, fill: 'both' });
    list.push(a);
  }
  function tr(x, y, r, sx, sy) { return { transform: 'translate(' + f(x) + 'px,' + f(y) + 'px) rotate(' + r + 'deg) scale(' + sx + ',' + sy + ')' }; }

  function script(svg, kind) {
    var A = [], $ = function (s) { return svg.querySelectorAll(s); };
    var root = svg.querySelector('.al-root');

    // приседание, прыжок с перелётом, оглядывается, замечает зрителя, пугается, ныряет
    play(A, root, [
      [0, tr(0, 262, 0, 1, 1), 'cubic-bezier(.2,.8,.4,1)'],
      [130, tr(0, kind.peek, 0, 1, 1)],
      [300, tr(0, kind.peek + 22, 0, 1.18, .8), 'cubic-bezier(.3,0,.2,1)'],
      [460, tr(0, -30, 0, .86, 1.18), 'ease-in'],
      [590, tr(0, 10, 0, 1.12, .88)],
      [690, tr(0, -5, 0, .97, 1.03)],
      [790, tr(0, 0, 0, 1, 1)],
      [900, tr(-7, 2, -7, 1, 1)],
      [1030, tr(-7, 2, -7, 1, 1)],
      [1140, tr(7, 2, 7, 1, 1)],
      [1250, tr(7, 2, 7, 1, 1), 'cubic-bezier(.3,1.8,.5,1)'],
      [1350, tr(0, -4, 0, 1.12, 1.1)],
      [1450, tr(0, -2, -9, 1.09, 1.07)],
      [1540, tr(0, -2, 8, 1.09, 1.07), 'cubic-bezier(.3,1.9,.5,1)'],
      [1620, tr(0, -18, 0, .88, 1.14)],
      [1660, tr(-4, -14, -2, .92, 1.1), 'linear'],
      [1700, tr(4, -14, 2, .92, 1.1), 'linear'],
      [1740, tr(-3, -12, -1, .93, 1.08), 'linear'],
      [1800, tr(0, -4, 0, 1.06, .95)],
      [1890, tr(0, -18, 0, .93, 1.1), 'cubic-bezier(.6,0,1,.7)'],
      [T, tr(0, 262, 0, .76, 1.3)]
    ], T);

    // веки: 0 закрыто, 1 открыто
    $('.eye').forEach(function (eyeEl, i) {
      var r = +eyeEl.getAttribute('data-r'), wink = i === 0 && $('.eye').length > 1;
      var d = i * 28; // глаза моргают не одновременно
      var seq = [[0, .72], [300, .55], [450, 1.04], [700 + d, .92], [745 + d, 0], [800 + d, .92],
        [1040 + d, .85], [1085 + d, 0], [1140 + d, .85], [1250, .8], [1350, 1.04],
        [1400, wink ? 0 : (i % 2 ? 1 : .55)], [1540, wink ? 0 : (i % 2 ? 1 : .55)], [1610, 1.08], [1830, 1.08], [1900, .45], [T, .3]];
      play(A, eyeEl.querySelector('.lidT'), seq.map(function (s) { return [s[0], { transform: 'translate(0px,' + f(-(r * 1.6 + 3) * s[1]) + 'px)' }]; }), T);
      play(A, eyeEl.querySelector('.lidB'), seq.map(function (s) { return [s[0], { transform: 'translate(0px,' + f(r * .98 * s[1]) + 'px)' }]; }), T);

      var cross = $('.eye').length > 1 ? (i === 0 ? .3 : -.3) : 0;
      var look = [[0, 0, 0], [300, 0, -.22], [620, 0, .08], [790, 0, 0], [880, -.42, 0], [1040, -.42, .04], [1130, .42, -.08], [1250, .42, -.08],
        [1340, 0, .1], [1430, cross, .18], [1550, cross, .18], [1620, 0, -.04], [1700, .06, .02], [1820, 0, -.36], [T, 0, -.36]];
      play(A, eyeEl.querySelector('.pupil'), look.map(function (s) { return [s[0], { transform: 'translate(' + f(s[1] * r) + 'px,' + f(s[2] * r) + 'px)' }]; }), T);
      play(A, eyeEl.querySelector('.pup'), [[0, 1], [1260, 1], [1350, 1.38], [1560, 1.3], [1630, .5], [T, .6]].map(function (s) { return [s[0], { transform: 'scale(' + s[1] + ')' }]; }), T);
    });

    // рот: ухмылка, рожа с языком, испуг
    function show(cls, from, to) {
      var fr = [[0, { opacity: from <= 0 ? 1 : 0 }, 'steps(1,end)']];
      if (from > 0) fr.push([from, { opacity: 1 }, 'steps(1,end)']);
      if (to < T) fr.push([to, { opacity: 0 }, 'steps(1,end)']);
      fr.push([T, { opacity: to < T ? 0 : 1 }]);
      play(A, svg.querySelector(cls), fr, T);
    }
    show('.m-grin', 0, 1350); show('.m-face', 1350, 1590); show('.m-o', 1590, T);
    $('.m-face .tongue').forEach(function (el) {
      play(A, el, [[0, { transform: 'scale(1,.2)' }], [1350, { transform: 'scale(1,.2)' }, 'cubic-bezier(.3,2,.5,1)'], [1430, { transform: 'rotate(18deg) scale(1,1)' }],
        [1500, { transform: 'rotate(-20deg) scale(1,1.08)' }], [1560, { transform: 'rotate(14deg) scale(1,1)' }], [T, { transform: 'rotate(0deg) scale(1,.4)' }]], T);
    });

    // стебельки, рожки, малые щупальца: живут сами по себе
    $('.wig').forEach(function (el, i) {
      var a = +el.getAttribute('data-a'), ph = i * 37;
      play(A, el, [[0, 0], [300, a * .3], [480, -a * 1.5], [640, a * .9], [780, -a * .3], [900 + ph % 60, -Math.abs(a)], [1060, -Math.abs(a) * .8],
        [1160 + ph % 60, Math.abs(a)], [1300, a * .2], [1420, a * 1.2], [1520, -a], [1630, -a * 1.6], [1700, -a * 1.1], [1780, -a * 1.5], [1900, a * .6], [T, a * 1.8]]
        .map(function (s) { return [s[0], { transform: 'rotate(' + f(s[1]) + 'deg)' }]; }), T);
    });

    // руки: опираются о край, машут у ушей
    $('.arm').forEach(function (el) {
      var up = -el.getAttribute('data-side') * kind.armK;
      play(A, el, [[0, 0, 1], [470, up * 55, 1.1], [620, -up * 8, 1], [780, 0, 1], [1100, up * 6, 1], [1340, up * 10, 1], [1430, up * 78, 1.08],
        [1500, up * 52, 1.04], [1570, up * 82, 1.08], [1680, up * 28, 1], [T, up * 28, 1]]
        .map(function (k) { return [k[0], { transform: 'rotate(' + f(k[1]) + 'deg) scale(' + k[2] + ')' }]; }), T);
      play(A, el, [[0, { opacity: 1 }], [1680, { opacity: 1 }, 'steps(1,end)'], [1690, { opacity: 0 }], [T, { opacity: 0 }]], T);
    });
    // и под конец тянутся вверх, хватают край крышки и утаскивают его за собой
    $('.grab').forEach(function (el) {
      play(A, el, [[0, { opacity: 0, transform: 'scale(.5,.3)' }], [1670, { opacity: 0, transform: 'scale(.5,.3)' }, 'steps(1,end)'],
        [1680, { opacity: 1, transform: 'scale(.6,.4)' }, 'cubic-bezier(.3,1.6,.5,1)'], [1790, { opacity: 1, transform: 'scale(1,1.04)' }],
        [1880, { opacity: 1, transform: 'scale(.97,.98)' }, 'ease-in'], [T, { opacity: 1, transform: 'scale(.82,.8)' }]], T);
    });

    $('.brow').forEach(function (el) {
      play(A, el, [[0, 0, 0], [800, 0, 0], [900, -8, -3], [1150, 8, -5], [1350, 0, -9], [1450, -14, -4], [1630, 4, -14], [T, 0, -6]]
        .map(function (k) { return [k[0], { transform: 'translate(0px,' + k[2] + 'px) rotate(' + k[1] + 'deg)' }]; }), T);
    });

    // брызги слизи в момент прыжка
    $('.drop').forEach(function (el) {
      var dx = +el.getAttribute('data-dx'), dy = +el.getAttribute('data-dy');
      play(A, el, [[0, { transform: 'translate(0px,0px) scale(.2)', opacity: 0 }], [370, { transform: 'translate(0px,0px) scale(.6)', opacity: 0 }, 'linear'],
        [420, { transform: 'translate(' + f(dx * .2) + 'px,' + f(dy * .3) + 'px) scale(1)', opacity: 1 }, 'cubic-bezier(.2,.7,.5,1)'],
        [700, { transform: 'translate(' + f(dx * .8) + 'px,' + dy + 'px) scale(.9)', opacity: 1 }, 'ease-in'],
        [950, { transform: 'translate(' + dx + 'px,' + f(dy * .45) + 'px) scale(.4)', opacity: 0 }], [T, { transform: 'translate(' + dx + 'px,0px) scale(.2)', opacity: 0 }]], T);
    });
    return A;
  }

  function drops(color) {
    var s = '';
    [[40, 232, -42, -96, 6], [58, 236, -18, -140, 4], [104, 236, 24, -126, 4.5], [124, 232, 40, -80, 6.5], [30, 236, -30, -46, 3.5], [132, 236, 28, -40, 3]].forEach(function (d) {
      s += '<g class="drop" data-dx="' + d[2] + '" data-dy="' + d[3] + '" opacity="0" style="transform-origin:' + d[0] + 'px ' + d[1] + 'px">' +
        '<circle cx="' + d[0] + '" cy="' + d[1] + '" r="' + d[4] + '" fill="' + color + '"/><circle cx="' + (d[0] + d[4] * .3) + '" cy="' + (d[1] - d[4] * .3) + '" r="' + f(d[4] * .35) + '" fill="#fff" opacity=".85"/></g>';
    });
    return s;
  }

  function build(variant) {
    var p = 'aln' + (++uid) + '-', k = KINDS[variant](p);
    return { kind: k, html: '<svg viewBox="0 0 ' + VW + ' ' + VH + '" aria-hidden="true" focusable="false">' + defs(p, k.c) +
      '<g class="al-root" style="transform-origin:80px 240px">' + k.svg + '</g>' + drops(k.c.mid) + '</svg>' };
  }

  function pop(boxEl, o) {
    o = o || {};
    if (!boxEl) return Promise.resolve();
    if (boxEl.__alienPop) return boxEl.__alienPop;
    addCss();
    var variant = ((o.variant === undefined ? Math.floor(Math.random() * 3) : Math.floor(o.variant)) % 3 + 3) % 3;
    var bw = boxEl.offsetWidth || 60, bh = boxEl.offsetHeight || 60;
    var w = bw * 1.3, h = w * VH / VW;
    var host = document.createElement('span');
    host.className = 'aln';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'left:' + f((bw - w) / 2 - boxEl.clientLeft) + 'px;top:' + f(Math.min(6, bh * .1) - h - boxEl.clientTop) + 'px;width:' + f(w) + 'px;height:' + f(h) + 'px';
    var made = build(variant);
    host.innerHTML = made.html;
    var oldZ = boxEl.style.zIndex;
    boxEl.style.zIndex = '40'; // соседние ряды не должны закрывать пришельца
    boxEl.appendChild(host);

    var rm = !!o.reducedMotion, dur = rm ? T_RM : T, anims = [];
    try {
      if (rm) {
        // без прыжков: персонаж проявляется в спокойной позе и гаснет
        var svg = host.firstChild;
        svg.querySelectorAll('.eye').forEach(function (e) {
          var r = +e.getAttribute('data-r');
          e.querySelector('.lidT').style.transform = 'translate(0px,' + f(-(r * 1.6 + 3) * .95) + 'px)';
          e.querySelector('.lidB').style.transform = 'translate(0px,' + f(r * .93) + 'px)';
        });
        anims.push(host.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: dur, fill: 'both' }));
      } else anims = script(host.firstChild, made.kind);
    } catch (e) { if (window.console) console.error(e); }

    if (o.freeze !== undefined) { // для снимков: остановить на кадре и не убирать
      anims.forEach(function (a) { a.pause(); a.currentTime = o.freeze; });
      return (boxEl.__alienPop = new Promise(function () {}));
    }
    return (boxEl.__alienPop = new Promise(function (done) {
      setTimeout(function () {
        if (host.parentNode) host.parentNode.removeChild(host);
        boxEl.style.zIndex = oldZ;
        boxEl.__alienPop = null;
        done();
      }, dur + 30);
    }));
  }

  window.Alien = { pop: pop, DURATION: T };
})();
