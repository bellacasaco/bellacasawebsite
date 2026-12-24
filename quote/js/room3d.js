/* Bella Casa: the bathroom on the quote page, in 3D (three.js r170).
   An example room that shows how the work happens. Never a plan of the customer's own bathroom.

   BC.room3d(THREE, host, opts) -> view, or null when the phone cannot do 3D
     opts.choose   {layout,tile,vanity,tap,mirror,toilet,shower,bath,light}
     opts.stage    0..6 (0 = the old room, 6 = finished)
     opts.labels   'all' | 'one' | 'none'
     opts.tileLabel, opts.onPick(part), opts.alt
   BC.planSVG(layoutId, hasBath)  a small floor plan of a layout
   BC.swatch(kind, id)            a picture of a finish for the buttons */
(function () {
  'use strict';
  var BC = window.BC = window.BC || {};

  /* 3.0 x 2.4 x 2.4 m, so every 60 x 60 tile on the floor and walls is a whole tile */
  var W = 3.0, D = 2.4, H = 2.4, T = 0.1;

  /* three layouts that fit the same room (metres: x from the left wall, z from the back wall) */
  var LAYOUTS = BC.layouts = {
    a: { vanity: { wall: 'left', at: 0.9, w: 1.1 }, toilet: { wall: 'back', at: 1.25 }, shower: { x0: 1.8, x1: 3.0, z1: 0.9 },
         bath: { x: 0.93, z: 1.975, len: 1.65, axis: 'x', filler: [1.92, 1.98] }, rain: 2.35, rail: 1.98, niche: { wall: 'back', col: 4 }, note: { col: 3, row: 2 } },
    b: { vanity: { wall: 'back', at: 1.4, w: 1.0 }, toilet: { wall: 'left', at: 2.0 }, shower: { x0: 2.05, x1: 3.0, z1: 1.0 },
         bath: { x: 0.4, z: 0.81, len: 1.6, axis: 'z', filler: 'wall' }, rain: 2.5, rail: 2.22, niche: { wall: 'back', col: 4 }, note: { col: 3, row: 2 } },
    c: { vanity: { wall: 'left', at: 1.85, w: 1.0 }, toilet: { wall: 'back', at: 1.6 }, shower: { x0: 0, x1: 1.0, z1: 1.2 },
         bath: { x: 2.575, z: 0.78, len: 1.5, axis: 'z', filler: [2.1, 0.75] }, rain: 0.55, rail: 0.18, niche: { wall: 'left', col: 1 }, note: { col: 2, row: 2 } }   /* note: the floor tile marked with its size */
  };

  /* ---------------- small helpers ---------------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function out(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function bounce(t) { t = clamp(t, 0, 1) - 1; return 1 + 2.2 * t * t * t + 1.2 * t * t; }
  function rnd(seed) { var s = seed % 2147483647 || 1; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function noise(seed) {
    var r = rnd(seed), p = [], i, j, t;
    for (i = 0; i < 256; i++) p[i] = i;
    for (i = 255; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = p[i]; p[i] = p[j]; p[j] = t; }
    function v(x, y) { return p[(p[x & 255] + y) & 255] / 255; }
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
      var a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    };
  }
  function pad(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ---------------- surfaces, painted once ---------------- */
  var PAINT = {};
  function painted(key, fn) { return PAINT[key] || (PAINT[key] = fn()); }
  var STONE = { stone: [212, 204, 190, 15, 12], cream: [228, 214, 189, 15, 10], grey: [147, 145, 140, 19, 20], marble: [235, 233, 228, 8, 5] };
  var GROUT = { stone: 0xaea595, cream: 0xbcac8c, grey: 0x6f6c66, marble: 0xbfbab0 };

  function paintStone(kind) {
    var S = 1024, c = pad(S, S), g = c.getContext('2d'), p = STONE[kind], a = noise(7), b = noise(19), d = noise(31);
    var img = g.createImageData(S, S), px = img.data, i = 0, x, y, k;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      k = ((a(x / 170, y / 140) - 0.5) * 1.3 + (b(x / 47, y / 36) - 0.5) * 0.7 + (d(x / 9, y / 9) - 0.5) * 0.3) * p[3] * 1.5 + (d(x / 1.9 + 40, y / 1.9) - 0.5) * p[4] * 1.5;
      px[i++] = p[0] + k; px[i++] = p[1] + k; px[i++] = p[2] + k * 0.92; px[i++] = 255;
    }
    g.putImageData(img, 0, 0);
    if (kind === 'marble') veins(g, S);
    return c;
  }
  /* soft, long, flowing veins: never jagged, jagged reads as a cracked tile */
  function veins(g, S) {
    var r = rnd(4211), n, k, i, pts, x, y, slope, step, passes;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (n = 0; n < 20; n++) {
      pts = []; x = r() * S * 1.3 - S * 0.35; y = -60; slope = 0.3 + r() * 0.65;
      while (y < S + 60) { pts.push([x, y]); step = 80 + r() * 90; y += step; x += step * slope + (r() - 0.5) * 60; }
      pts.push([x, y]);
      passes = n < 6 ? [[26, 0.05], [9, 0.11], [2.4, 0.45]] : [[11, 0.035], [1.2, 0.26]];
      for (k = 0; k < passes.length; k++) {
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
        for (i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
        g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        g.lineWidth = passes[k][0] * (0.7 + r() * 0.6);
        g.strokeStyle = 'rgba(' + (n % 5 === 0 ? '166,142,104' : '118,116,110') + ',' + passes[k][1] + ')';
        g.stroke();
      }
    }
  }
  /* the old room. Each tile picture is 1.2 x 1.2 m and repeats: small cream wall tiles with a faded flower,
     brown floor tiles, and the border strip those bathrooms had */
  function grime(g, S, r, n, a) { for (var i = 0; i < n; i++) { g.fillStyle = 'rgba(92,70,36,' + (r() * a).toFixed(3) + ')'; g.fillRect(r() * S, r() * S, 2 + r() * 4, 2 + r() * 4); } }
  function paintOldWall() {
    var S = 512, c = pad(S, S), g = c.getContext('2d'), r = rnd(71), n = 8, s = S / n, i, j, k, v, x, y, R = s * 0.2;
    g.fillStyle = '#8d7856'; g.fillRect(0, 0, S, S);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      v = r() * 18 - 9;
      g.fillStyle = 'rgb(' + Math.round(224 + v) + ',' + Math.round(209 + v) + ',' + Math.round(170 + v) + ')';
      g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      g.fillStyle = 'rgba(255,253,238,.4)'; g.fillRect(i * s + 5, j * s + 5, s - 10, 3);
      if ((i * 3 + j * 5) % 7 === 0) {
        x = i * s + s / 2; y = j * s + s / 2; g.fillStyle = 'rgba(150,96,58,.55)';
        for (k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.2566) * R * 0.75, y + Math.sin(k * 1.2566) * R * 0.75, R * 0.6, R * 0.3, k * 1.2566, 0, 7); g.fill(); }
        g.fillStyle = 'rgba(70,106,92,.7)'; g.beginPath(); g.arc(x, y, R * 0.3, 0, 7); g.fill();
      }
    }
    grime(g, S, r, 800, 0.2);
    return c;
  }
  function paintOldFloor() {
    var S = 512, c = pad(S, S), g = c.getContext('2d'), r = rnd(88), n = 4, s = S / n, i, j, k, v;
    g.fillStyle = '#4a3728'; g.fillRect(0, 0, S, S);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      v = r() * 22 - 11;
      g.fillStyle = 'rgb(' + Math.round(150 + v) + ',' + Math.round(100 + v) + ',' + Math.round(70 + v * 0.7) + ')';
      g.fillRect(i * s + 4, j * s + 4, s - 8, s - 8);
      for (k = 0; k < 55; k++) { g.fillStyle = r() < 0.5 ? 'rgba(255,214,170,.13)' : 'rgba(62,36,20,.16)'; g.beginPath(); g.arc(i * s + 8 + r() * (s - 16), j * s + 8 + r() * (s - 16), 2 + r() * 6, 0, 7); g.fill(); }
    }
    grime(g, S, r, 900, 0.28);
    return c;
  }
  function paintBorder() {
    var c = pad(512, 64), g = c.getContext('2d'), i, x;
    g.fillStyle = '#e4d6ae'; g.fillRect(0, 0, 512, 64);
    g.fillStyle = '#3f6e6a'; g.fillRect(0, 3, 512, 8); g.fillRect(0, 53, 512, 8);
    for (i = 0; i < 8; i++) {
      x = i * 64 + 32;
      g.fillStyle = i % 2 ? '#9b5a34' : '#4c7f79';
      g.beginPath(); g.moveTo(x, 13); g.lineTo(x + 21, 32); g.lineTo(x, 51); g.lineTo(x - 21, 32); g.closePath(); g.fill();
      g.fillStyle = '#e4d6ae'; g.beginPath(); g.arc(x, 32, 5, 0, 7); g.fill();
      g.fillStyle = '#9b5a34'; g.beginPath(); g.arc(x + 32, 32, 4, 0, 7); g.fill();
    }
    return c;
  }
  /* soap scum on old shower glass */
  function paintScum() {
    var c = pad(256, 512), g = c.getContext('2d'), r = rnd(12), i, x, y, gr;
    g.fillStyle = 'rgba(196,208,198,.42)'; g.fillRect(0, 0, 256, 512);
    gr = g.createLinearGradient(0, 260, 0, 512); gr.addColorStop(0, 'rgba(236,232,214,0)'); gr.addColorStop(1, 'rgba(236,232,214,.6)');
    g.fillStyle = gr; g.fillRect(0, 260, 256, 252);
    for (i = 0; i < 1500; i++) { x = r() * 256; y = r() * 512; g.fillStyle = 'rgba(255,255,248,' + (0.15 + r() * 0.4).toFixed(2) + ')'; g.beginPath(); g.arc(x, y, 0.6 + r() * r() * 3.4, 0, 7); g.fill(); }
    for (i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,255,248,.16)'; g.fillRect(r() * 256, r() * 300, 1.5, 60 + r() * 190); }
    return c;
  }
  var WOOD = { timber: [[190, 146, 104], [128, 89, 56], false], fluted: [[199, 158, 114], [146, 106, 70], true], blk: [[62, 56, 50], [24, 21, 19], true] };
  function paintWood(id) {
    var w = WOOD[id], base = w[0], dark = w[1], up = w[2], S = 512, c = pad(S, S), g = c.getContext('2d'), a = noise(5), b = noise(13);
    var img = g.createImageData(S, S), px = img.data, i = 0, x, y, u, v, warp, k;
    for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
      u = up ? x : y; v = up ? y : x; warp = b(u / 90, v / 230) * 3.2;
      k = clamp(0.42 + (a(u / 22 + warp, v / 380) - 0.5) * 1.15 + (a(u / 4.2 + warp * 3, v / 150) - 0.5) * 0.55 + (b(u / 1.6, v / 22) - 0.5) * 0.3, 0, 1);
      px[i++] = base[0] + (dark[0] - base[0]) * k; px[i++] = base[1] + (dark[1] - base[1]) * k; px[i++] = base[2] + (dark[2] - base[2]) * k; px[i++] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function paintBoard() {
    var c = pad(512, 1024), g = c.getContext('2d'), r = rnd(17), i, x, y;
    g.fillStyle = '#c3c5bc'; g.fillRect(0, 0, 512, 1024);
    for (i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(60,66,52,.08)'; g.fillRect(r() * 512, r() * 1024, 2 + r() * 2, 2 + r() * 2); }
    g.fillStyle = 'rgba(62,68,58,.55)';
    for (x = 22; x < 512; x += 156) for (y = 26; y < 1024; y += 112) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(62,68,58,.45)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 509, 1021);
    return c;
  }
  /* the lining that was already there, after the tiles come off it: paper face, patches of combed glue */
  function paintOldBoard() {
    var c = pad(512, 1024), g = c.getContext('2d'), r = rnd(23), i, x, y, w, h, k;
    g.fillStyle = '#d6cfc0'; g.fillRect(0, 0, 512, 1024);
    for (i = 0; i < 8000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.1)' : 'rgba(96,84,64,.09)'; g.fillRect(r() * 512, r() * 1024, 2 + r() * 2, 2 + r() * 2); }
    g.strokeStyle = 'rgba(120,108,86,.17)'; g.lineWidth = 3; g.lineCap = 'round';
    for (i = 0; i < 13; i++) {
      x = r() * 420; y = r() * 940; w = 70 + r() * 110; h = 40 + r() * 70;
      for (k = 4; k < h; k += 10) { g.beginPath(); g.moveTo(x + r() * 26, y + k); g.quadraticCurveTo(x + w / 2, y + k + (r() - 0.5) * 9, x + w - r() * 26, y + k + (r() - 0.5) * 4); g.stroke(); }
    }
    g.strokeStyle = 'rgba(90,80,62,.4)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 509, 1021);
    return c;
  }
  function paintSoft() {
    var c = pad(256, 256), g = c.getContext('2d');
    g.shadowColor = '#000'; g.shadowBlur = 46; g.shadowOffsetX = 1000; g.fillStyle = '#000'; g.fillRect(-1000 + 52, 52, 152, 152);
    return c;
  }
  function paintHalo() {
    var c = pad(256, 256), g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return c;
  }

  BC.swatch = function (kind, id) {
    var c = pad(112, 112), g = c.getContext('2d'), i, gr, col;
    if (kind === 'tile') g.drawImage(painted('s-' + id, function () { return paintStone(id); }), 0, 0, 340, 340, 0, 0, 112, 112);
    if (kind === 'vanity') {
      if (id === 'shaker') {
        g.fillStyle = '#eeebe4'; g.fillRect(0, 0, 112, 112); g.strokeStyle = '#cdc6b9'; g.lineWidth = 3; g.strokeRect(15, 15, 82, 82);
        g.fillStyle = '#a79f90'; g.beginPath(); g.arc(83, 56, 4, 0, 7); g.fill();
      } else {
        g.drawImage(painted('w-' + id, function () { return paintWood(id); }), 0, 0, 300, 300, 0, 0, 112, 112);
        if (id !== 'timber') for (i = 0; i < 112; i += 14) {
          gr = g.createLinearGradient(i, 0, i + 14, 0); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(0.45, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(0,0,0,.42)');
          g.fillStyle = gr; g.fillRect(i, 0, 14, 112);
        }
      }
    }
    if (kind === 'tap') {
      col = { bronze: ['#c3a387', '#4a3628', '#8d7058'], black: ['#55555a', '#141416', '#3a3a3e'], gold: ['#f8e3aa', '#a37a36', '#e8c580'], gun: ['#aab0b8', '#474b52', '#8a9098'] }[id];
      gr = g.createLinearGradient(0, 0, 112, 112); gr.addColorStop(0, col[0]); gr.addColorStop(0.55, col[1]); gr.addColorStop(1, col[2]);
      g.fillStyle = gr; g.fillRect(0, 0, 112, 112);
    }
    return c.toDataURL('image/jpeg', 0.86);
  };

  /* a floor plan of a layout, drawn like an architect's */
  BC.planSVG = function (id, hasBath, hasToilet) {
    var L = LAYOUTS[id], s = L.shower, x0 = s.x0 * 100, x1 = s.x1 * 100, z1 = s.z1 * 100, o = '';
    o += '<path class="w" d="M205 240H0V0H300V240H287"/><path class="t" d="M287 240V158A82 82 0 0 0 205 240"/>';
    o += '<rect x="' + x0 + '" y="0" width="' + (x1 - x0) + '" height="' + z1 + '"/>';
    o += '<path class="t" d="M' + x0 + ' ' + z1 + 'L' + (x0 + x1) / 2 + ' 14L' + x1 + ' ' + z1 + 'M' + (x0 + 16) + ' 10H' + (x1 - 16) + '"/>';
    if (hasBath !== false) {
      var b = L.bath, bw = (b.axis === 'x' ? b.len : 0.75) * 100, bh = (b.axis === 'x' ? 0.75 : b.len) * 100, bx = b.x * 100 - bw / 2, by = b.z * 100 - bh / 2;
      o += '<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" rx="12"/><rect class="t" x="' + (bx + 9) + '" y="' + (by + 9) + '" width="' + (bw - 18) + '" height="' + (bh - 18) + '" rx="27"/>';
    }
    function on(wall, at) { return wall === 'back' ? 'translate(' + at * 100 + ' 0)' : 'translate(0 ' + at * 100 + ') rotate(-90)'; }
    if (hasToilet !== false) o += '<g transform="' + on(L.toilet.wall, L.toilet.at) + '"><rect x="-19" y="4" width="38" height="14" rx="3"/><ellipse cx="0" cy="40" rx="17" ry="21"/></g>';
    o += '<g transform="' + on(L.vanity.wall, L.vanity.at) + '"><rect x="' + (-L.vanity.w * 50) + '" y="4" width="' + L.vanity.w * 100 + '" height="44"/><ellipse class="t" cx="0" cy="27" rx="21" ry="14"/></g>';
    return '<svg class="plan" viewBox="-9 -9 318 258" aria-hidden="true">' + o + '</svg>';
  };

  /* ---------------- outlines ---------------- */
  function rrect(w, d, r, n) {
    var pts = [], q = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 90], [-w / 2 + r, -d / 2 + r, 180], [w / 2 - r, -d / 2 + r, 270]], i, j, t;
    for (j = 0; j < 4; j++) for (i = 0; i <= n; i++) { t = (q[j][2] + i * 90 / n) * Math.PI / 180; pts.push([q[j][0] + Math.cos(t) * r, q[j][1] + Math.sin(t) * r]); }
    return pts;
  }
  /* a toilet seen from above: flat back at zb, round nose */
  function dee(w, len, zb) {
    var pts = [], i, t, hw = w / 2, rc = 0.05, fr = Math.min(len * 0.56, w * 0.66), zf = zb + len - fr;
    for (i = 0; i <= 4; i++) { t = -Math.PI / 2 + i / 4 * Math.PI / 2; pts.push([hw - rc + Math.cos(t) * rc, zb + rc + Math.sin(t) * rc]); }
    for (i = 0; i <= 18; i++) { t = i / 18 * Math.PI; pts.push([Math.cos(t) * hw, zf + Math.sin(t) * fr]); }
    for (i = 0; i <= 4; i++) { t = Math.PI + i / 4 * Math.PI / 2; pts.push([-hw + rc + Math.cos(t) * rc, zb + rc + Math.sin(t) * rc]); }
    return pts;
  }
  /* even points round an outline, with optional reeds (amp) every `per` points */
  function resample(pts, N, amp, per) {
    var n = pts.length, len = [0], i, k = 0, total = 0, a, b, s, f, nx, nz, l, off, res = [];
    for (i = 1; i <= n; i++) { a = pts[i - 1]; b = pts[i % n]; total += Math.hypot(b[0] - a[0], b[1] - a[1]); len.push(total); }
    for (i = 0; i < N; i++) {
      s = total * i / N; while (k < n - 1 && len[k + 1] < s) k++;
      a = pts[k]; b = pts[(k + 1) % n]; f = (s - len[k]) / ((len[k + 1] - len[k]) || 1);
      nx = b[1] - a[1]; nz = a[0] - b[0]; l = Math.hypot(nx, nz) || 1;
      off = amp ? amp * (Math.abs(Math.sin(Math.PI * i / per)) - 0.4) : 0;
      res.push([a[0] + (b[0] - a[0]) * f + nx / l * off, a[1] + (b[1] - a[1]) * f + nz / l * off]);
    }
    return res;
  }
  function around(pts) { var t = 0, i, a, b; for (i = 0; i < pts.length; i++) { a = pts[i]; b = pts[(i + 1) % pts.length]; t += Math.hypot(b[0] - a[0], b[1] - a[1]); } return t; }

  /* ================================================================== */
  BC.room3d = function (THREE, host, opts) {
    opts = opts || {};
    var canvas = document.createElement('canvas'), renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true }); }
    catch (e) { return null; }
    var V3 = THREE.Vector3, V2 = THREE.Vector2;
    var reduced = !!BC.reduced, small = Math.min(window.screen.width, window.screen.height) < 700;
    /* what this customer's written document covers, so the example room never shows more than it lists:
       toilet:false, electrical:false, tileWalls: 1.2 (metres, outside the shower; 0 = to the ceiling) */
    var SC = opts.scope || {}, HAS_WC = SC.toilet !== false, HAS_ELEC = SC.electrical !== false, WT = SC.tileWalls || 0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.localClippingEnabled = true;
    renderer.setClearColor(0x000000, 0);

    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', opts.alt || 'An example bathroom in 3D. Drag to turn it.');
    host.insertBefore(canvas, host.firstChild);
    var NS = 'http://www.w3.org/2000/svg';
    var leaders = document.createElementNS(NS, 'svg'); leaders.setAttribute('class', 'leaders'); leaders.setAttribute('aria-hidden', 'true'); host.appendChild(leaders);
    var tags = document.createElement('div'); tags.className = 'tags'; tags.setAttribute('aria-hidden', 'true'); host.appendChild(tags);

    var S = { t: opts.stage == null ? 6 : opts.stage, choose: Object.assign({ layout: 'a', light: 'none' }, opts.choose || {}), evening: false, shower: false };

    /* ---- light: a photo studio above the room, soft sun from the front right ---- */
    function studio() {
      var s = new THREE.Scene();
      s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshBasicMaterial({ color: 0x968c80, side: THREE.BackSide })));
      function panel(w, h, col, k, x, y, z) { var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
      panel(6, 4, 0xffffff, 2.6, 0.5, 3.9, 1.0);
      panel(2.2, 3.2, 0xffedd6, 2.5, 5.8, 0.6, 1.8);
      panel(1.0, 3.0, 0xdde8ff, 2.0, -5.8, 0.4, -0.6);
      panel(4.0, 0.9, 0xffffff, 1.4, 1.0, -0.3, 5.8);
      return s;
    }
    var scene = new THREE.Scene();
    var pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(studio(), 0.02).texture;
    pm.dispose();
    scene.environmentIntensity = 0.55;
    var camera = new THREE.PerspectiveCamera(21, 1, 1, 70);
    var hemi = new THREE.HemisphereLight(0xfff8ee, 0xa2907a, 0.9); scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xfff0da, 1.8);
    sun.position.set(3.3, 5.0, 4.6); sun.target.position.set(1.3, 0.3, 0.7); scene.add(sun, sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    var sc = sun.shadow.camera; sc.left = -3; sc.right = 3; sc.top = 3; sc.bottom = -3; sc.near = 1; sc.far = 13;
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.012;
    function lamp(col, x, y, z, dist) { var l = new THREE.PointLight(col, 0, dist, 2); l.position.set(x, y, z); scene.add(l); return l; }
    var lampA = lamp(0xffc98c, 0.8, 2.3, 1.4, 5), lampB = lamp(0xffc98c, 2.3, 2.3, 1.2, 5),
        lampV = lamp(0xffb466, 0.4, 0.22, 0.9, 2), lampN = lamp(0xffbd72, 2.7, 1.55, 0.14, 1.2), lampM = lamp(0xffd29a, 0.25, 1.6, 0.9, 1.7);

    /* ---- materials ---- */
    function std(o) { return new THREE.MeshStandardMaterial(o); }
    function phys(o) { return new THREE.MeshPhysicalMaterial(o); }
    function flat(o) { o.toneMapped = false; return new THREE.MeshBasicMaterial(o); }
    function tex(key, fn) {
      var k = 'tex:' + key;
      if (!PAINT[k]) { var c = painted(key, fn), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; c.tex = t; PAINT[k] = t; }
      return PAINT[k];
    }
    var M = {
      porcelain: phys({ color: 0xf4f2ed, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
      basin: phys({ color: 0xf6f4ef, roughness: 0.16, clearcoat: 0.7, side: THREE.DoubleSide }),
      cream: std({ color: 0xded2b4, roughness: 0.3, side: THREE.DoubleSide }),

      black: std({ color: 0x242426, metalness: 0.55, roughness: 0.38 }),
      gold: std({ color: 0xdcb773, metalness: 1, roughness: 0.24 }),
      gun: std({ color: 0xa3a8b0, metalness: 1, roughness: 0.3 }),
      bronze: std({ color: 0x8d7058, metalness: 1, roughness: 0.34 }),
      alu: std({ color: 0xbcc0c4, metalness: 0.85, roughness: 0.45 }),
      glass: std({ color: 0xd2ecea, roughness: 0.02, transparent: true, opacity: 0.11, depthWrite: false, envMapIntensity: 2.6 }),
      edge: std({ color: 0x8cbdb2, roughness: 0.1, transparent: true, opacity: 0.6 }),
      frosted: std({ color: 0xd8dcd4, roughness: 0.55, transparent: true, opacity: 0.45, depthWrite: false }),
      stoneTop: std({ color: 0xeeebe4, roughness: 0.2 }),
      shaker: std({ color: 0xeeebe3, roughness: 0.45 }),
      gap: std({ color: 0x33281d, roughness: 0.9 }),
      paint: std({ color: 0xede7dc, roughness: 0.88 }),
      cut: std({ color: 0x6a5d4f, roughness: 0.9 }),
      plinth: std({ color: 0xd6cbb9, roughness: 0.82 }),
      slab: std({ color: 0x9c958a, roughness: 0.96 }),
      stud: std({ color: 0xc59a63, roughness: 0.72 }),
      skin: std({ color: 0xe6e0d4, roughness: 0.92 }),
      cold: std({ color: 0x2d84df, roughness: 0.32, metalness: 0.15 }),
      hot: std({ color: 0xd44a36, roughness: 0.32, metalness: 0.15 }),
      waste: std({ color: 0x8f979f, roughness: 0.5 }),
      cable: std({ color: 0xf2b22a, roughness: 0.45 }),
      white: std({ color: 0xf1eee7, roughness: 0.55 }),
      screed: std({ color: 0xaca699, roughness: 0.95 }),
      ink: flat({ color: 0x2b241d }),
      brass: flat({ color: 0x7c5a1f }),
      led: flat({ color: 0xffd596 }),
      towel: std({ color: 0xece5d8, roughness: 0.98 }),
      towel2: std({ color: 0xbfa98a, roughness: 0.98 })
    };
    /* metals and glass need a brighter studio than the rest, or chrome reads as grey paint */
    var SHINE = [[M.gold, 1.15], [M.bronze, 1.25], [M.gun, 1.35], [M.black, 0.7], [M.glass, 2.2], [M.alu, 0.9]];
    SHINE.forEach(function (s) { s[0].envMap = scene.environment; s[0].envMapIntensity = s[1]; });
    var tileMats = {};
    function tileMat(style, floor) {
      var k = style + (floor ? '/f' : '/w');
      if (!tileMats[k]) tileMats[k] = std({ map: tex('s-' + style, function () { return paintStone(style); }), color: floor ? 0xdcd6cc : 0xffffff, roughness: floor ? 0.46 : 0.3 });
      return tileMats[k];
    }

    /* ---- shapes ---- */
    function mesh(geo, mat, parent, cast) { var m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = true; if (parent) parent.add(m); return m; }
    function box(parent, mat, w, h, d, x, y, z) { var m = mesh(new THREE.BoxGeometry(w, h, d), mat, parent); m.position.set(x, y, z); return m; }
    function rounded(w, h, d, r) {
      var n = 3, seg = 2 * n + 1, g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg), p = g.attributes.position, nm = g.attributes.normal;
      var hw = w / 2, hh = h / 2, hd = d / 2, v = new V3(), c = new V3(), k;
      r = Math.min(r, hw - 1e-4, hh - 1e-4, hd - 1e-4);
      function map(u, half) { var i = Math.round((u + 0.5) * seg); return i <= n ? -half + r * (i / n) : half - r * ((seg - i) / n); }
      for (k = 0; k < p.count; k++) {
        v.set(map(p.getX(k), hw), map(p.getY(k), hh), map(p.getZ(k), hd));
        c.set(clamp(v.x, -hw + r, hw - r), clamp(v.y, -hh + r, hh - r), clamp(v.z, -hd + r, hd - r));
        v.sub(c).normalize();
        nm.setXYZ(k, v.x, v.y, v.z);
        p.setXYZ(k, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
      }
      return g;
    }
    function rb(parent, mat, w, h, d, r, x, y, z) { var m = mesh(rounded(w, h, d, r), mat, parent); m.position.set(x, y, z); return m; }
    function cyl(parent, mat, r, len, x, y, z, axis, seg) {
      var m = mesh(new THREE.CylinderGeometry(r, r, len, seg || 24), mat, parent);
      m.position.set(x, y, z);
      if (axis === 'x') m.rotation.z = Math.PI / 2;
      if (axis === 'z') m.rotation.x = Math.PI / 2;
      return m;
    }
    function group(parent, x, y, z) { var g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; }
    /* smooth skin through a stack of outlines; opt.inside turns it to face inwards; opt.caps = [[ring, facingUp]] */
    function loft(rings, opt) {
      opt = opt || {};
      var n = rings[0].p.length, pos = [], uv = [], idx = [], i, k, row = n + 1, A = 0, P0 = rings[0].p, p;
      for (i = 0; i < n; i++) A += P0[i][0] * P0[(i + 1) % n][1] - P0[(i + 1) % n][0] * P0[i][1];
      var down = rings[rings.length - 1].y < rings[0].y, flip = ((A < 0) !== down) !== !!opt.inside;
      for (k = 0; k < rings.length; k++) for (i = 0; i <= n; i++) { p = rings[k].p[i % n]; pos.push(p[0], rings[k].y, p[1]); uv.push(i / n, rings[k].y); }
      function tri(a, b, c) { if (flip) idx.push(a, c, b); else idx.push(a, b, c); }
      for (k = 0; k < rings.length - 1; k++) for (i = 0; i < n; i++) { var a = k * row + i, b = a + 1, c = a + row, d = c + 1; tri(a, c, b); tri(b, c, d); }
      (opt.caps || []).forEach(function (cap) {
        var ring = rings[cap[0]], up = cap[1], base = pos.length / 3, cx = 0, cz = 0, j, f = (A < 0) !== !up;
        for (j = 0; j < n; j++) { cx += ring.p[j][0] / n; cz += ring.p[j][1] / n; }
        pos.push(cx, ring.y, cz); uv.push(0.5, 0.5);
        for (j = 0; j < n; j++) { pos.push(ring.p[j][0], ring.y, ring.p[j][1]); uv.push(0, 0); }
        for (j = 0; j < n; j++) { var u = base + 1 + j, v = base + 1 + (j + 1) % n; if (f) idx.push(base, u, v); else idx.push(base, v, u); }
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }
    function pipe(parent, pts, r, mat, bend) {
      var v = pts.map(function (p) { return new V3(p[0], p[1], p[2]); }), path = new THREE.CurvePath(), prev = v[0], i, p, d1, d2, b, a, c;
      function line(x, y) { if (x.distanceTo(y) > 1e-4) path.add(new THREE.LineCurve3(x, y)); }
      for (i = 1; i < v.length; i++) {
        if (i === v.length - 1) { line(prev, v[i]); break; }
        p = v[i]; d1 = p.clone().sub(prev); d2 = v[i + 1].clone().sub(p); b = Math.min(bend || 0.05, d1.length() / 2, d2.length() / 2);
        a = p.clone().addScaledVector(d1.normalize(), -b); c = p.clone().addScaledVector(d2.normalize(), b);
        line(prev, a); path.add(new THREE.QuadraticBezierCurve3(a, p, c)); prev = c;
      }
      return mesh(new THREE.TubeGeometry(path, 90, r, 10, false), mat, parent);
    }
    function hose(parent, pts, r, mat) {
      var curve = new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); }));
      return mesh(new THREE.TubeGeometry(curve, 60, r, 8, false), mat, parent);
    }
    function onWall(g, wall, at) {
      if (wall === 'back') g.position.set(at, 0, 0);
      else { g.position.set(0, 0, at); g.rotation.y = Math.PI / 2; }
      return g;
    }
    function shadowUnder(parent, w, d, x, z, k) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex('soft', paintSoft), transparent: true, opacity: k, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.0022, z); m.renderOrder = 1; parent.add(m); return m;
    }
    function glow(parent, w, h, x, y, z, k, flatOn) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex('halo', paintHalo), color: 0xffb45e, transparent: true, opacity: k, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      if (flatOn) m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z); m.renderOrder = 2; parent.add(m); return m;
    }

    /* ---- the scene, in layers ---- */
    var root = group(scene);
    var G = { shell: group(root), work: group(root), old: group(root), rough: group(root), prep: group(root), memb: group(root), tiles: group(root), fix: group(root), dims: group(root), ghost: group(root) };
    G.ghost.visible = false;
    var items = [], fitems = [], grouts = [];
    function middle(o) { var b = new THREE.Box3().setFromObject(o), c = new V3(); if (b.isEmpty()) return o.position.clone(); return b.getCenter(c); }
    function reg(list, o, a, b, kind, x) {
      list.push({ o: o, a: a, b: b, kind: kind, p: o.position.clone(), s: o.scale.clone(), r: o.rotation.clone(), x: x, c: kind === 'lift' || kind === 'drop' ? middle(o) : null });
      return o;
    }
    /* resize something about its own middle, then raise it by dy */
    function about(o, p, s0, c, s, dy) { o.scale.copy(s0).multiplyScalar(s); o.position.copy(p).lerp(c, 1 - s); o.position.y += dy; }
    function anim(o, a, b, kind, x) { return reg(items, o, a, b, kind, x); }
    function fanim(o, a, b, kind, x) { return reg(fitems, o, a, b, kind, x); }

    /* The room on the job is layout a. Only its shower wall is opened to the frame (the niche is built in
       there); the other walls keep their lining. Niche: 43 x 31 cm in the tile at x 2.4 to 3.0 */
    var NX0 = 2.7 - 0.215, NX1 = 2.7 + 0.215, NY0 = 1.5 - 0.155, NY1 = 1.5 + 0.155, nicheCut = null;
    /* a flat wall face from the floor to y1 with the niche left open */
    function holed(x0, x1, y1, mat, z, parent) {
      var s = new THREE.Shape(), h = new THREE.Path(), i;
      s.moveTo(x0, 0); s.lineTo(x1, 0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
      h.moveTo(NX0, NY0); h.lineTo(NX0, NY1); h.lineTo(NX1, NY1); h.lineTo(NX1, NY0); h.closePath(); s.holes.push(h);
      var geo = new THREE.ShapeGeometry(s), p = geo.attributes.position, uv = geo.attributes.uv;
      for (i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / (x1 - x0), p.getY(i) / H);
      var m = mesh(geo, mat, parent, false); m.position.z = z; return m;
    }
    /* the inside of the niche (back, shelf, head, two sides), for whichever layer is going on */
    function reveals(parent, mat, inset, front, back) {
      var w = NX1 - NX0 - 2 * inset, h = NY1 - NY0 - 2 * inset, d = front - back, z = (front + back) / 2, cx = (NX0 + NX1) / 2, cy = (NY0 + NY1) / 2;
      function face(a, b, x, y, zz, rx, ry) { var m = mesh(new THREE.PlaneGeometry(a, b), mat, parent, false); m.position.set(x, y, zz); m.rotation.set(rx, ry, 0); }
      face(w, h, cx, cy, back, 0, 0);
      face(w, d, cx, NY0 + inset, z, -Math.PI / 2, 0); face(w, d, cx, NY1 - inset, z, Math.PI / 2, 0);
      face(d, h, NX0 + inset, cy, z, 0, Math.PI / 2); face(d, h, NX1 - inset, cy, z, 0, -Math.PI / 2);
    }

    function buildShell() {
      var g = G.shell;
      var base = box(g, M.plinth, W + T + 0.12, 0.2, D + T + 0.12, (W - T) / 2 + 0.01, -0.135, (D - T) / 2 + 0.01);
      base.castShadow = false;
      box(g, M.slab, W, 0.02, D, W / 2, -0.024, D / 2);
      var sd = T - 0.03, zs = -T + 0.012 + sd / 2;
      box(g, M.skin, W + T, H, 0.012, (W - T) / 2, H / 2, -T + 0.006);
      [0.02, 0.45, 0.9, 1.35, 1.8, 2.25, W - 0.02].forEach(function (x) { box(g, M.stud, 0.038, H, sd, x, H / 2, zs); });
      /* the stud that runs through the niche, in three lengths: the middle one is cut out when the niche is framed */
      box(g, M.stud, 0.038, NY0 - 0.038, sd, 2.72, (NY0 - 0.038) / 2, zs);
      box(g, M.stud, 0.038, H - NY1 - 0.038, sd, 2.72, (H + NY1 + 0.038) / 2, zs);
      nicheCut = box(g, M.stud, 0.038, NY1 - NY0 + 0.076, sd, 2.72, (NY0 + NY1) / 2, zs);
      [0.02, 1.2, H - 0.02].forEach(function (y) { box(g, M.stud, W, 0.038, sd, W / 2, y, zs); });
      box(g, M.skin, 0.012, H, D, -T + 0.006, H / 2, D / 2);
      [0.02, 0.45, 1.15, 1.62, 2.12, D - 0.02].forEach(function (z) { box(g, M.stud, sd, H, 0.038, zs, H / 2, z); });
      [0.02, 1.2, H - 0.02].forEach(function (y) { box(g, M.stud, sd, 0.038, D, zs, y, D / 2); });
      /* tops of the cut walls read like a section drawing */
      box(g, M.cut, W + T, 0.016, T, (W - T) / 2, H + 0.008, -T / 2);
      box(g, M.cut, T, 0.016, D, -T / 2, H + 0.008, D / 2);
      box(g, M.paint, 0.006, H, T, W + 0.003, H / 2, -T / 2);
      box(g, M.paint, T, H, 0.006, -T / 2, H / 2, D + 0.003);
      /* the two open walls are cut low, with the doorway at the front */
      function stub(w, d, x, z) { box(g, M.paint, w, 0.085, d, x, 0.0425, z); box(g, M.cut, w, 0.012, d, x, 0.091, z); }
      stub(2.05 + T, T, (2.05 - T) / 2, D + T / 2);
      stub(W + T - 2.87, T, (W + T + 2.87) / 2, D + T / 2);
      stub(T, D + T, W + T / 2, (D - T) / 2);
      var sh = shadowUnder(g, W + 1.5, D + 1.5, (W - T) / 2 + 0.05, (D - T) / 2 + 0.12, 0.22);
      sh.position.y = -0.245;
    }

    /* ---- stage 0: the old room, and it coming out ----
       The kind of bathroom that gets renovated: wall tiles that stop part way up with a border strip,
       a built-in bath in a tiled surround, a vanity that stands on the floor, a framed shower screen. */
    function buildOld() {
      var g = G.old, r = rnd(31), i;
      function repeat(key, fn) { var t = tex(key, fn); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
      var tW = std({ map: repeat('oldWall', paintOldWall), roughness: 0.22 });
      var tF = std({ map: repeat('oldFloor', paintOldFloor), roughness: 0.48 });
      var tB = std({ map: repeat('oldBorder', paintBorder), roughness: 0.25 });
      var paint = std({ color: 0xd4c59b, roughness: 0.93 });
      var china = phys({ color: 0xe8dcbc, roughness: 0.26, clearcoat: 0.45 });   /* yellowed china and acrylic */
      var lam = std({ color: 0xe3ddcd, roughness: 0.52 });
      var bench = std({ color: 0xbd9c70, roughness: 0.34 });
      var kick = std({ color: 0x6b5d4d, roughness: 0.85 });
      var dull = std({ color: 0xc9c5ba, metalness: 0.85, roughness: 0.36 });     /* tired chrome */
      var scum = std({ map: tex('scum', paintScum), transparent: true, roughness: 0.3, depthWrite: false });
      var looking = std({ color: 0xaebbb8, metalness: 0.95, roughness: 0.09 });
      dull.envMap = looking.envMap = scene.environment; looking.envMapIntensity = 1.2;
      var RED = 0xb8412f, BLUE = 0x2f6da8;

      /* a piece of wall or floor wears the part of the tile picture for where it sits, so tiles line up */
      function piece(parent, mat, w, h, d, x, y, z, u, v, su, sv) {
        var geo = new THREE.BoxGeometry(w, h, d), p = geo.attributes.position, uv = geo.attributes.uv, k, at;
        if (u != null) for (k = 0; k < p.count; k++) { at = [p.getX(k) + x, p.getY(k) + y, p.getZ(k) + z]; uv.setXY(k, at[u] / su, at[v] / sv); }
        var m = mesh(geo, mat, parent, false); m.position.set(x, y, z); return m;
      }
      function fall(m) { var o = r(); anim(m, 0.4 + o * 0.38, 0.62 + o * 0.38, 'fall', [(r() - 0.5) * 1.8, (r() - 0.5) * 1.8]); }
      /* one upright band of wall: tiles, the border strip, or paint */
      function band(b, w, d, x, z, along) {
        var h = b[1] - b[0], strip = b[2] === tB;
        fall(piece(g, b[2], w, h, d, x, b[0] + h / 2, z, b[2] === paint ? null : along, 1, strip ? 0.6 : 1.2, strip ? 0.075 : 1.2));
      }
      /* back wall: tiles to 1.2 m, border, then paint. In the shower the tiles carry on higher */
      [[0, 0.6], [0.6, 1.2], [1.2, 1.8], [1.8, 2.0], [2.0, 2.5], [2.5, 3.0]].forEach(function (c) {
        var wet = c[0] >= 2.0, w = c[1] - c[0];
        [[0, 0.6, tW], [0.6, 1.2, tW], [1.2, 1.275, tB], [1.275, wet ? 1.95 : 1.8, wet ? tW : paint], [wet ? 1.95 : 1.8, 2.4, paint]]
          .forEach(function (b) { band(b, w, 0.014, c[0] + w / 2, -0.007, 0); });
      });
      [0, 0.6, 1.2, 1.8].forEach(function (z) {
        [[0, 0.6, tW], [0.6, 1.2, tW], [1.2, 1.275, tB], [1.275, 1.8, paint], [1.8, 2.4, paint]]
          .forEach(function (b) { band(b, 0.014, 0.6, -0.007, z + 0.3, 2); });
      });
      for (i = 0; i < 20; i++) fall(piece(g, tF, 0.6, 0.012, 0.6, (i % 5) * 0.6 + 0.3, -0.006, Math.floor(i / 5) * 0.6 + 0.3, 0, 2, 1.2, 1.2));

      /* behind the tiles is the lining. Outside the shower it stays */
      var oldBoard = std({ map: tex('oldBoard', paintOldBoard), roughness: 0.92 });
      function lining(w, d, x, z) { return box(G.work, oldBoard, w, H, d, x, H / 2, z); }
      lining(1.198, 0.01, 0.6, -0.012); lining(0.598, 0.01, 1.5, -0.012);
      lining(0.01, 1.198, -0.012, 0.6); lining(0.01, 1.198, -0.012, 1.8);
      /* in the shower it comes off, back to the old frame */
      anim(lining(0.598, 0.01, 2.1, -0.012), 0.64, 0.84, 'fall', [0.5, 0.55]);
      anim(lining(0.598, 0.01, 2.7, -0.012), 0.72, 0.92, 'fall', [0.65, -0.55]);
      /* and the niche is framed into that open wall: a noggin under it and over it, a piece each side */
      var pine = std({ color: 0xe2bd85, roughness: 0.62 }), sd = T - 0.03, zs = -T + 0.012 + sd / 2, cx = (NX0 + NX1) / 2, cy = (NY0 + NY1) / 2;
      [[0.692, 0.038, 2.615, NY0 - 0.019, 0.84], [0.038, NY1 - NY0, NX0 - 0.019, cy, 0.87], [0.038, NY1 - NY0, NX1 + 0.019, cy, 0.89], [0.692, 0.038, 2.615, NY1 + 0.019, 0.91]]
        .forEach(function (n) { anim(box(G.work, pine, n[0], n[1], sd, n[2], n[3], zs), n[4], n[4] + 0.09, 'place', new V3(0, 0, 1)); });

      /* the old kind of tap: a cross handle with a red or blue dot */
      function handle(parent, x, y, z, face, dot) {
        var k = group(parent, x, y, z);
        cyl(k, dull, 0.022, 0.02, 0, 0, 0.008, 'z');
        box(k, dull, 0.082, 0.016, 0.014, 0, 0, 0.022); box(k, dull, 0.016, 0.082, 0.014, 0, 0, 0.022);
        cyl(k, std({ color: dot, roughness: 0.4 }), 0.012, 0.006, 0, 0, 0.031, 'z');
        if (face === 'up') k.rotation.x = -Math.PI / 2; else if (face === 'right') k.rotation.y = Math.PI / 2;
      }

      /* a vanity standing on the floor: white doors and drawers with knobs, a beige benchtop */
      var v = onWall(group(g), 'left', 0.9);
      box(v, kick, 1.0, 0.1, 0.38, 0, 0.05, 0.19);
      box(v, lam, 1.04, 0.7, 0.44, 0, 0.45, 0.22);
      [-0.17, 0.18].forEach(function (x) { box(v, M.gap, 0.007, 0.66, 0.004, x, 0.45, 0.442); });
      [0.34, 0.56].forEach(function (y) { box(v, M.gap, 0.33, 0.007, 0.004, 0.35, y, 0.442); });
      [[-0.215, 0.66], [-0.125, 0.66], [0.35, 0.68], [0.35, 0.46], [0.35, 0.23]].forEach(function (k) { cyl(v, dull, 0.018, 0.03, k[0], k[1], 0.455, 'z'); });
      rb(v, bench, 1.1, 0.05, 0.5, 0.022, 0, 0.825, 0.25);
      var rim = mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 44), china, v); rim.rotation.x = Math.PI / 2; rim.scale.set(1.3, 0.9, 1); rim.position.set(0, 0.852, 0.27);
      var dish = mesh(new THREE.CircleGeometry(0.15, 40), std({ color: 0xd2c4a0, roughness: 0.22 }), v); dish.rotation.x = -Math.PI / 2; dish.scale.set(1.3, 0.9, 1); dish.position.set(0, 0.8515, 0.27);
      handle(v, -0.12, 0.853, 0.085, 'up', RED); handle(v, 0.12, 0.853, 0.085, 'up', BLUE);
      pipe(v, [[0, 0.85, 0.07], [0, 0.955, 0.07], [0, 0.955, 0.19], [0, 0.922, 0.2]], 0.012, dull, 0.035);
      bottle(v, 0x4f8064, 0.028, 0.13, -0.4, 0.85, 0.15);
      cyl(v, std({ color: 0x7ea3b5, roughness: 0.3 }), 0.032, 0.09, 0.38, 0.895, 0.16);
      var b1 = cyl(v, std({ color: 0xc0554a }), 0.006, 0.17, 0.368, 0.965, 0.16); b1.rotation.z = 0.24;
      var b2 = cyl(v, std({ color: 0x3f7fb0 }), 0.006, 0.17, 0.394, 0.965, 0.155); b2.rotation.z = -0.2;
      anim(v, 0.04, 0.36, 'lift');

      /* the mirrored cupboard and the tube light over it */
      var mr = onWall(group(g), 'left', 0.9);
      box(mr, lam, 0.98, 0.58, 0.12, 0, 1.62, 0.06);
      [-0.322, 0, 0.322].forEach(function (x) { box(mr, looking, 0.3, 0.53, 0.006, x, 1.62, 0.123); });
      [-0.161, 0.161].forEach(function (x) { box(mr, M.alu, 0.012, 0.55, 0.012, x, 1.62, 0.124); });
      box(mr, M.white, 0.84, 0.055, 0.075, 0, 1.99, 0.037);
      cyl(mr, flat({ color: 0xfbffe0 }), 0.022, 0.78, 0, 1.952, 0.068, 'x');
      glow(mr, 1.25, 0.46, 0, 1.94, 0.135, 0.34).material.color.set(0xf1f3b8);
      anim(mr, 0.0, 0.3, 'lift');

      /* the old toilet, with its cistern up the wall on a pipe, and the roll beside it */
      var wc = onWall(group(g), 'back', 1.25);
      mesh(loft([{ y: 0, p: dee(0.25, 0.42, 0.1) }, { y: 0.1, p: dee(0.21, 0.37, 0.12) }, { y: 0.29, p: dee(0.33, 0.52, 0.08) }, { y: 0.39, p: dee(0.37, 0.58, 0.06) }], { caps: [[3, true]] }), china, wc);
      mesh(loft([{ y: 0.395, p: dee(0.378, 0.45, 0.205) }, { y: 0.425, p: dee(0.36, 0.44, 0.21) }], { caps: [[1, true]] }), std({ color: 0xefe7cf, roughness: 0.3 }), wc);
      cyl(wc, dull, 0.028, 0.34, 0, 0.55, 0.075);
      rb(wc, china, 0.45, 0.31, 0.17, 0.035, 0, 0.86, 0.09);
      rb(wc, china, 0.48, 0.045, 0.2, 0.016, 0, 1.035, 0.095);
      cyl(wc, dull, 0.032, 0.022, 0, 1.066, 0.095);
      cyl(wc, dull, 0.008, 0.13, 0.42, 0.68, 0.07, 'x'); cyl(wc, M.white, 0.052, 0.1, 0.42, 0.68, 0.07, 'x');
      if (HAS_WC) anim(wc, 0.08, 0.4, 'lift'); else g.remove(wc);

      /* a towel rail with a faded towel */
      var tr = onWall(group(g), 'back', 0.6);
      cyl(tr, dull, 0.011, 0.56, 0, 1.5, 0.075, 'x');
      [-0.27, 0.27].forEach(function (x) { cyl(tr, dull, 0.014, 0.08, x, 1.5, 0.04, 'z'); });
      rb(tr, std({ color: 0x86a0a8, roughness: 0.98 }), 0.36, 0.4, 0.035, 0.014, 0.02, 1.31, 0.092);
      anim(tr, 0.02, 0.32, 'lift');

      /* a framed shower screen on a white tray */
      var sh = group(g);
      rb(sh, china, 1.0, 0.11, 0.95, 0.028, 2.5, 0.055, 0.475);
      box(sh, std({ color: 0xd3c6a4, roughness: 0.34 }), 0.84, 0.004, 0.79, 2.5, 0.111, 0.475);
      cyl(sh, dull, 0.045, 0.006, 2.5, 0.115, 0.4);
      function pane(w, hh, d, x, y, z) { var m = box(sh, scum, w, hh, d, x, y, z); m.castShadow = false; m.renderOrder = 3; }
      pane(0.008, 1.74, 0.91, 2.012, 1.02, 0.48); pane(0.39, 1.74, 0.008, 2.22, 1.02, 0.94); pane(0.49, 1.74, 0.008, 2.72, 1.02, 0.945);
      [[2.012, 0.94], [2.425, 0.94], [2.465, 0.945], [2.98, 0.94], [2.012, 0.02]].forEach(function (p) { box(sh, M.alu, 0.036, 1.82, 0.036, p[0], 1.02, p[1]); });
      [0.135, 1.915].forEach(function (y) { box(sh, M.alu, 1.0, 0.046, 0.05, 2.5, y, 0.94); box(sh, M.alu, 0.05, 0.046, 0.94, 2.012, y, 0.47); });
      cyl(sh, dull, 0.012, 0.22, 2.53, 1.06, 0.99);
      [0.97, 1.15].forEach(function (y) { cyl(sh, dull, 0.01, 0.045, 2.53, y, 0.968, 'z'); });
      cyl(sh, dull, 0.013, 0.15, 2.64, 2.02, 0.075, 'z'); var rose = cyl(sh, dull, 0.064, 0.036, 2.64, 1.99, 0.17); rose.rotation.x = 0.55;
      handle(sh, 2.44, 1.08, 0.002, 'front', RED); handle(sh, 2.8, 1.08, 0.002, 'front', BLUE);
      box(sh, dull, 0.17, 0.012, 0.09, 2.88, 0.98, 0.048);
      bottle(sh, 0x7a5aa0, 0.03, 0.16, 2.85, 0.986, 0.05); bottle(sh, 0x3f8a7a, 0.026, 0.13, 2.93, 0.986, 0.055);
      anim(sh, 0.12, 0.46, 'lift');

      /* the built-in bath: a tiled surround with a wide ledge and a strip of border tile */
      var bt = group(g), HB = 0.52;
      piece(bt, tW, 1.86, HB, 0.02, 0.93, HB / 2, 2.385, 0, 1, 1.2, 1.2);
      piece(bt, tW, 1.86, HB, 0.02, 0.93, HB / 2, 1.565, 0, 1, 1.2, 1.2);
      piece(bt, tW, 0.02, HB, 0.82, 1.85, HB / 2, 1.975, 2, 1, 1.2, 1.2);
      var deck = new THREE.Shape(), hole = new THREE.Path();
      deck.moveTo(0, -2.395); deck.lineTo(1.86, -2.395); deck.lineTo(1.86, -1.555); deck.lineTo(0, -1.555); deck.closePath();
      rrect(1.54, 0.62, 0.2, 8).forEach(function (p, k) { hole[k ? 'lineTo' : 'moveTo'](0.93 + p[0], -1.975 - p[1]); });
      deck.holes.push(hole);
      var dg = new THREE.ShapeGeometry(deck), duv = dg.attributes.uv;
      for (i = 0; i < duv.count; i++) duv.setXY(i, duv.getX(i) / 1.2, -duv.getY(i) / 1.2);
      var ledge = mesh(dg, tW, bt, false); ledge.rotation.x = -Math.PI / 2; ledge.position.y = HB;
      piece(bt, tB, 1.866, 0.075, 0.006, 0.933, 0.4125, 2.398, 0, 1, 0.6, 0.075);
      piece(bt, tB, 0.006, 0.075, 0.84, 1.863, 0.4125, 1.975, 2, 1, 0.6, 0.075);
      var tub = group(bt, 0.93, 0, 1.975);
      mesh(loft([{ y: HB, p: rrect(1.6, 0.68, 0.22, 8) }, { y: HB + 0.022, p: rrect(1.56, 0.64, 0.21, 8) }, { y: HB + 0.022, p: rrect(1.45, 0.54, 0.19, 8) }]), china, tub);
      mesh(loft([{ y: HB + 0.022, p: rrect(1.45, 0.54, 0.19, 8) }, { y: 0.32, p: rrect(1.36, 0.48, 0.17, 8) }, { y: 0.17, p: rrect(1.18, 0.4, 0.14, 8) }], { inside: true, caps: [[2, true]] }), china, tub);
      handle(bt, 0.002, 0.74, 1.8, 'right', RED); handle(bt, 0.002, 0.74, 2.15, 'right', BLUE);
      pipe(bt, [[0.005, 0.72, 1.975], [0.17, 0.72, 1.975], [0.17, 0.672, 1.975]], 0.017, dull, 0.03);
      bottle(bt, 0xb5763a, 0.032, 0.14, 1.72, HB, 1.65); bottle(bt, 0x9fc0c6, 0.027, 0.11, 1.78, HB, 1.73);
      anim(bt, 0.14, 0.48, 'lift');

      /* the heater vent in the floor */
      var vent = group(g, 2.32, 0, 1.55);
      box(vent, std({ color: 0x8a7a62, metalness: 0.6, roughness: 0.45 }), 0.34, 0.008, 0.18, 0, 0.004, 0);
      for (i = 0; i < 6; i++) box(vent, M.gap, 0.03, 0.01, 0.14, -0.125 + i * 0.05, 0.005, 0);
      anim(vent, 0.06, 0.36, 'lift');

      var os = group(g);
      shadowUnder(os, 0.66, 1.25, 0.25, 0.9, 0.3); shadowUnder(os, 0.62, 0.8, 1.25, 0.34, 0.3); shadowUnder(os, 2.15, 1.1, 0.95, 1.98, 0.26);
      anim(os, 0.3, 0.31, 'until');
    }

    /* ---- stage 2: pipes and cables inside the frame ---- */
    function buildRough() {
      var g = G.rough;
      function run(pts, r, mat, a, b) { var p = pipe(g, pts, r, mat, 0.07); anim(p, a, b, 'grow'); }
      run([[2.04, -0.02, -0.045], [2.04, 1.02, -0.045], [2.34, 1.06, -0.045], [2.34, 2.12, -0.045], [2.35, 2.12, 0.02]], 0.016, M.cold, 1.0, 1.55);
      run([[1.94, -0.02, -0.045], [1.94, 1.0, -0.045], [1.97, 1.04, 0.01]], 0.016, M.hot, 1.05, 1.5);
      if (HAS_WC) run([[1.07, -0.02, -0.045], [1.07, 0.3, -0.045], [1.07, 0.32, 0.03]], 0.014, M.cold, 1.1, 1.5);
      run([[-0.045, -0.02, 0.78], [-0.045, 0.66, 0.78], [0.03, 0.66, 0.78]], 0.014, M.cold, 1.15, 1.55);
      run([[-0.045, -0.02, 1.02], [-0.045, 0.66, 1.02], [0.03, 0.66, 1.02]], 0.014, M.hot, 1.2, 1.6);
      run([[1.94, 0.006, 0.0], [1.94, 0.006, 1.98], [1.92, 0.006, 1.98], [1.92, 0.14, 1.98]], 0.015, M.cold, 1.2, 1.75);
      run(HAS_WC ? [[1.25, 0.26, -0.04], [1.25, 0.045, -0.02], [1.25, 0.045, 0.22], [1.48, 0.045, 0.6], [1.48, 0.045, 2.38]] : [[1.48, 0.045, 0.6], [1.48, 0.045, 2.38]], 0.052, M.waste, 1.25, 1.85);
      run([[2.4, 0.03, 0.08], [2.4, 0.03, 0.5], [1.55, 0.03, 1.1]], 0.036, M.waste, 1.35, 1.85);
      run([[-0.04, 0.46, 0.9], [-0.04, 0.03, 0.9], [0.32, 0.03, 0.96], [1.44, 0.03, 1.24]], 0.027, M.waste, 1.4, 1.9);
      run([[0.93, 0.03, 1.98], [1.44, 0.03, 1.98]], 0.027, M.waste, 1.45, 1.9);
      if (!HAS_ELEC) return;
      run([[-0.03, H, 0.62], [-0.03, 1.62, 0.62], [-0.03, 1.55, 0.9]], 0.008, M.cable, 1.3, 1.75);
      run([[-0.03, H, 1.98], [-0.03, 1.18, 1.98]], 0.008, M.cable, 1.35, 1.8);
      run([[2.92, H, -0.03], [2.92, 1.8, -0.03], [2.74, 1.735, -0.03]], 0.008, M.cable, 1.45, 1.85);
      run([[-0.03, 1.62, 0.62], [-0.03, 0.42, 0.62], [-0.01, 0.42, 0.9]], 0.008, M.cable, 1.5, 1.95);
      [[-0.012, 1.55, 0.9, 1], [-0.012, 1.12, 1.98, 1], [2.72, 1.735, -0.012, 0]].forEach(function (b) {
        var m = box(g, M.white, b[3] ? 0.022 : 0.085, 0.085, b[3] ? 0.085 : 0.022, b[0], b[1], b[2]); anim(m, 1.75, 1.9, 'place', new V3(0, 1, 0));
      });
    }

    /* ---- stage 3: new board where it was opened, screed, and the falls (shower only) ---- */
    function buildPrep() {
      var g = G.prep, board = std({ map: tex('board', paintBoard), roughness: 0.85 });
      /* new wet-area board on the opened shower wall, cut around the niche and lined inside it */
      var nb = group(g);
      holed(1.802, W - 0.002, H, board, -0.007, nb);
      reveals(nb, board, 0.001, -0.007, -0.086);
      anim(nb, 2.0, 2.4, 'slide');
      var sc = box(g, M.screed, W, 0.006, D, W / 2, -0.011, D / 2); anim(sc, 2.15, 2.5, 'rise');
      var falls = group(g);
      function arrow(x, z, len) {
        var s = new THREE.Shape();
        s.moveTo(-0.017, 0); s.lineTo(0.017, 0); s.lineTo(0.017, len - 0.11); s.lineTo(0.062, len - 0.11); s.lineTo(0, len); s.lineTo(-0.062, len - 0.11); s.lineTo(-0.017, len - 0.11); s.closePath();
        var m = new THREE.Mesh(new THREE.ShapeGeometry(s), M.ink); m.rotation.x = -Math.PI / 2; m.position.set(x, -0.0052, z); falls.add(m);
      }
      arrow(2.08, 0.8, 0.56); arrow(2.4, 0.8, 0.6); arrow(2.72, 0.8, 0.56);
      var i;
      for (i = 0; i < 9; i++) box(falls, M.ink, 0.012, 0.002, 0.06, 1.8, -0.0055, 0.05 + i * 0.1);
      for (i = 0; i < 12; i++) box(falls, M.ink, 0.06, 0.002, 0.012, 1.85 + i * 0.1, -0.0055, 0.9);
      anim(falls, 2.55, 3.4, 'window');
      var drain = box(g, M.alu, 0.92, 0.006, 0.055, 2.4, -0.0042, 0.075); anim(drain, 2.5, 9, 'after');
    }

    /* ---- stage 4: the waterproofing, painted on ---- */
    var floorClip = new THREE.Plane(new V3(0, 0, -1), 0), wallClip = new THREE.Plane(new V3(0, -1, 0), 0), edgeF, edgeW;
    function buildMembrane() {
      var g = G.memb;
      var blueF = phys({ color: 0x1290f0, roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.14, clippingPlanes: [floorClip] });
      var blueW = phys({ color: 0x1290f0, roughness: 0.26, clearcoat: 0.9, clearcoatRoughness: 0.14, clippingPlanes: [wallClip] });
      var tapeF = phys({ color: 0x0a69c4, roughness: 0.4, clearcoat: 0.5, clippingPlanes: [floorClip] });
      var tapeW = phys({ color: 0x0a69c4, roughness: 0.4, clearcoat: 0.5, clippingPlanes: [wallClip] });
      var fl = mesh(new THREE.PlaneGeometry(W, D), blueF, g, false); fl.rotation.x = -Math.PI / 2; fl.position.set(W / 2, -0.0072, D / 2);
      function wall(w, h, x, y, z, ry) { var m = mesh(new THREE.PlaneGeometry(w, h), blueW, g, false); m.position.set(x, y, z); m.rotation.y = ry; }
      holed(1.8, W, 2.1, blueW, -0.0065, g);              /* shower wall, floor to above head height, round the niche */
      reveals(g, blueW, 0.0018, -0.0065, -0.0852);        /* and right inside it, with tape round the opening */
      var ncx = (NX0 + NX1) / 2, ncy = (NY0 + NY1) / 2;
      box(g, tapeW, NX1 - NX0 + 0.08, 0.04, 0.001, ncx, NY1 + 0.02, -0.0058); box(g, tapeW, NX1 - NX0 + 0.08, 0.04, 0.001, ncx, NY0 - 0.02, -0.0058);
      box(g, tapeW, 0.04, NY1 - NY0, 0.001, NX0 - 0.02, ncy, -0.0058); box(g, tapeW, 0.04, NY1 - NY0, 0.001, NX1 + 0.02, ncy, -0.0058);
      wall(1.8, 0.16, 0.9, 0.08, -0.0065, 0);             /* and a band round the rest of the walls */
      wall(D, 0.16, -0.0065, 0.08, D / 2, Math.PI / 2);
      box(g, tapeF, W, 0.001, 0.09, W / 2, -0.0067, 0.045); box(g, tapeF, 0.09, 0.001, D, 0.045, -0.0067, D / 2);
      box(g, tapeW, 0.09, 2.1, 0.001, 1.8, 1.05, -0.0058); box(g, tapeW, W, 0.07, 0.001, W / 2, 0.035, -0.0056); box(g, tapeW, 0.001, 0.07, D, -0.0056, 0.035, D / 2);
      edgeF = box(g, flat({ color: 0xa6e0ff }), W, 0.004, 0.022, W / 2, -0.0055, 0);
      edgeW = box(g, flat({ color: 0xa6e0ff }), 1.2, 0.02, 0.004, 2.4, 0, -0.004);
    }

    /* ---- stage 5: tiles, all 60 x 60 ---- */
    function cell(geo, r) {
      var uv = geo.attributes.uv, qx = Math.floor(r() * 4), qy = Math.floor(r() * 4), fl = r() < 0.5, i;
      for (i = 0; i < uv.count; i++) uv.setXY(i, (qx + (fl ? 1 - uv.getX(i) : uv.getX(i))) * 0.25, (qy + (fl ? 1 - uv.getY(i) : uv.getY(i))) * 0.25);   /* turned half way, never mirrored */
      return geo;
    }
    var F = 0.594;   /* a 60 x 60 tile and its grout joint */
    /* how high a 60 cm column of wall is tiled. Shower walls always go to the ceiling; with WT set the
       others stop there and are painted above, the way the written document describes it */
    function tileTop(L, wall, c) {
      if (!WT) return H;
      var mid = c * 0.6 + 0.3, s = L.shower;
      var wet = wall === 'back' ? mid >= s.x0 - 0.01 && mid <= s.x1 : wall === 'left' ? s.x0 < 0.01 && mid <= s.z1 : wall === 'right' ? s.x1 > W - 0.01 && mid <= s.z1 : false;
      return wet ? H : WT;
    }
    function buildTiles(L, ch) {
      var r = rnd(71), wm = tileMat(ch.tile, false), fm = tileMat(ch.tile, true), n = L.niche, c, q, trim = M[ch.tap] || M.bronze;
      var up = new V3(0, 1, 0), nz = new V3(0, 0, 1), nx = new V3(1, 0, 0);
      function lay(m, normal, o) { m.userData.part = 'tile'; m.userData.tile = true; fanim(m, 4 + o * 0.72, 4.22 + o * 0.72, 'place', normal); }
      function after(m, part) { m.userData.part = part; fanim(m, 4.95, 9, 'after'); }
      for (q = 0; q < 4; q++) for (c = 0; c < 5; c++) { var a = mesh(cell(new THREE.BoxGeometry(F, 0.006, F), r), fm, G.tiles, false); a.position.set(c * 0.6 + 0.3, -0.003, q * 0.6 + 0.3); lay(a, up, (q * 5 + c) / 20 * 0.4); }
      for (q = 0; q < 4; q++) for (c = 0; c < 5; c++) {
        var nb = n.wall === 'back' && n.col === c && q === 2, o1 = 0.3 + (q * 5 + c) / 20 * 0.45;
        if (nb) { niche(L, ch, o1); continue; }
        if (q * 0.6 > tileTop(L, 'back', c) - 0.01) continue;
        var b = mesh(cell(new THREE.BoxGeometry(F, F, 0.006), r), wm, G.tiles, false); b.position.set(c * 0.6 + 0.3, q * 0.6 + 0.3, -0.003); lay(b, nz, o1);
      }
      for (q = 0; q < 4; q++) for (c = 0; c < 4; c++) {
        var o2 = 0.55 + (q * 4 + c) / 16 * 0.45;
        if (n.wall === 'left' && n.col === c && q === 2) { niche(L, ch, o2); continue; }
        if (q * 0.6 > tileTop(L, 'left', c) - 0.01) continue;
        var d = mesh(cell(new THREE.BoxGeometry(0.006, F, F), r), wm, G.tiles, false); d.position.set(-0.003, q * 0.6 + 0.3, c * 0.6 + 0.3); lay(d, nx, o2);
      }
      /* grout goes on last, with the niche left open */
      var gm = std({ color: GROUT[ch.tile], roughness: 0.95 });
      function hole(s, cx, cy) { var h = new THREE.Path(); h.moveTo(cx - 0.22, cy - 0.16); h.lineTo(cx - 0.22, cy + 0.16); h.lineTo(cx + 0.22, cy + 0.16); h.lineTo(cx + 0.22, cy - 0.16); h.closePath(); s.holes.push(h); }
      /* the tiled part of a wall, column by column. sign -1: the left wall runs the other way */
      function tiled(wall, cols, sign) {
        var s = new THREE.Shape(), end = sign * cols * 0.6, i, k, t;
        s.moveTo(Math.min(end, 0), 0); s.lineTo(Math.max(end, 0), 0);
        for (i = 0; i < cols; i++) {
          k = sign < 0 ? i : cols - 1 - i; t = tileTop(L, wall, k);
          s.lineTo(sign * (sign < 0 ? k : k + 1) * 0.6, t); s.lineTo(sign * (sign < 0 ? k + 1 : k) * 0.6, t);
        }
        s.closePath(); return s;
      }
      var gf = mesh(new THREE.PlaneGeometry(W, D), gm, G.tiles, false); gf.rotation.x = -Math.PI / 2; gf.position.set(W / 2, -0.0046, D / 2);
      var sb = tiled('back', 5, 1); if (n.wall === 'back') hole(sb, n.col * 0.6 + 0.3, 1.5);
      var gb = mesh(new THREE.ShapeGeometry(sb), gm, G.tiles, false); gb.position.set(0, 0, -0.0046);
      var sl = tiled('left', 4, -1); if (n.wall === 'left') hole(sl, -(n.col * 0.6 + 0.3), 1.5);
      var gl = mesh(new THREE.ShapeGeometry(sl), gm, G.tiles, false); gl.rotation.y = Math.PI / 2; gl.position.set(-0.0046, 0, 0);
      [gf, gb, gl].forEach(function (m) { after(m, 'tile'); });
      if (!WT) return;
      /* painted wall above the tiles, finished with an edge trim in the tapware colour */
      function above(wall, cols) {
        var i, along, t, back = wall === 'back', next, h;
        for (i = 0; i < cols; i++) {
          along = i * 0.6 + 0.3; t = tileTop(L, wall, i);
          if (t < H) {
            h = H - t;
            after(box(G.tiles, M.paint, back ? 0.6 : 0.006, h, back ? 0.006 : 0.6, back ? along : -0.004, t + h / 2, back ? -0.004 : along), 'wall');
            after(box(G.tiles, trim, back ? 0.6 : 0.01, 0.012, back ? 0.01 : 0.6, back ? along : -0.001, t + 0.006, back ? -0.001 : along), 'wall');
          }
          next = i + 1 < cols ? tileTop(L, wall, i + 1) : t;
          if (next !== t) after(box(G.tiles, trim, back ? 0.012 : 0.01, H - Math.min(t, next), back ? 0.01 : 0.012, back ? (i + 1) * 0.6 : -0.001, (H + Math.min(t, next)) / 2, back ? -0.001 : (i + 1) * 0.6), 'wall');
        }
      }
      above('back', 5); above('left', 4);
    }
    function bottle(parent, color, r, h, x, y, z) {
      cyl(parent, std({ color: color, roughness: 0.3 }), r, h, x, y + h / 2, z);
      cyl(parent, M.black, r * 0.42, 0.028, x, y + h + 0.014, z);
    }
    function niche(L, ch, o) {
      var n = L.niche, g = group(G.tiles), along = n.col * 0.6 + 0.3, nw = 0.43, nh = 0.31, i, wm = tileMat(ch.tile, false), dm = tileMat(ch.tile, true), tap = M[ch.tap] || M.bronze;
      if (n.wall === 'back') g.position.set(along, 1.5, 0); else { g.position.set(0, 1.5, along); g.rotation.y = Math.PI / 2; }
      var s = new THREE.Shape(), h = new THREE.Path(), e = F / 2;
      s.moveTo(-e, -e); s.lineTo(e, -e); s.lineTo(e, e); s.lineTo(-e, e); s.closePath();
      h.moveTo(-nw / 2, -nh / 2); h.lineTo(-nw / 2, nh / 2); h.lineTo(nw / 2, nh / 2); h.lineTo(nw / 2, -nh / 2); h.closePath(); s.holes.push(h);
      var face = new THREE.ShapeGeometry(s), uv = face.attributes.uv;
      for (i = 0; i < uv.count; i++) uv.setXY(i, (1 + (uv.getX(i) + e) / F) * 0.25, (2 + (uv.getY(i) + e) / F) * 0.25);
      mesh(face, wm, g, false);
      box(g, dm, nw, nh, 0.006, 0, 0, -0.087);
      box(g, wm, nw, 0.006, 0.084, 0, -nh / 2 + 0.003, -0.043); box(g, wm, nw, 0.006, 0.084, 0, nh / 2 - 0.003, -0.043);
      box(g, wm, 0.006, nh, 0.084, -nw / 2 + 0.003, 0, -0.043); box(g, wm, 0.006, nh, 0.084, nw / 2 - 0.003, 0, -0.043);
      box(g, tap, nw + 0.012, 0.008, 0.006, 0, nh / 2, 0.002); box(g, tap, nw + 0.012, 0.008, 0.006, 0, -nh / 2, 0.002);
      box(g, tap, 0.008, nh, 0.006, -nw / 2, 0, 0.002); box(g, tap, 0.008, nh, 0.006, nw / 2, 0, 0.002);
      bottle(g, 0x8b5a2c, 0.028, 0.16, -0.12, -nh / 2 + 0.006, -0.045);
      bottle(g, 0xe9e2d3, 0.034, 0.11, -0.045, -nh / 2 + 0.006, -0.042);
      bottle(g, 0x87957f, 0.025, 0.185, 0.03, -nh / 2 + 0.006, -0.05);
      if (ch.light === 'niche' || ch.light === 'both') {
        box(g, M.led, nw - 0.04, 0.01, 0.014, 0, nh / 2 - 0.012, -0.02);
        glow(g, nw * 1.1, 0.34, 0, nh / 2 - 0.11, -0.082, 0.55);
      }
      g.traverse(function (m) { m.userData.part = 'niche'; });
      fanim(g, 4 + o * 0.72, 4.22 + o * 0.72, 'place', n.wall === 'back' ? new V3(0, 0, 1) : new V3(1, 0, 0));
    }

    /* ---- stage 6: the fit-off ---- */
    function toilet(g, kind, tap) {
      var P = M.porcelain;
      /* BOTH toilets stand on the floor, never wall hung (owner): a wide base on the tiles, bowl flaring out above it */
      mesh(loft([{ y: 0.0, p: dee(0.334, 0.5, 0) }, { y: 0.025, p: dee(0.318, 0.48, 0) }, { y: 0.2, p: dee(0.308, 0.475, 0) }, { y: 0.32, p: dee(0.35, 0.535, 0) }, { y: 0.4, p: dee(0.372, 0.565, 0) }, { y: 0.41, p: dee(0.36, 0.555, 0.004) }], { caps: [[5, true]] }), P, g);
      var zs = kind === 'btw' ? 0.17 : 0.06, ls = 0.56 - zs;
      /* shadow line under the seat, and the two hinges, so it reads as a toilet */
      mesh(loft([{ y: 0.409, p: dee(0.35, ls - 0.012, zs + 0.004) }, { y: 0.419, p: dee(0.35, ls - 0.012, zs + 0.004) }]), M.gap, g);
      cyl(g, tap, 0.014, 0.018, -0.07, 0.425, zs - 0.004); cyl(g, tap, 0.014, 0.018, 0.07, 0.425, zs - 0.004);
      mesh(loft([{ y: 0.419, p: dee(0.362, ls, zs) }, { y: 0.435, p: dee(0.366, ls + 0.004, zs) }, { y: 0.452, p: dee(0.345, ls - 0.016, zs + 0.006) }], { caps: [[2, true]] }), P, g);
      if (kind === 'btw') {
        rb(g, P, 0.36, 0.4, 0.165, 0.035, 0, 0.62, 0.0855);
        cyl(g, tap, 0.028, 0.008, 0, 0.823, 0.085);
      } else {
        /* cistern inside the wall: only the flush plate shows */
        rb(g, tap, 0.24, 0.155, 0.012, 0.006, 0, 1.02, 0.006);
        rb(g, tap, 0.095, 0.115, 0.008, 0.004, -0.052, 1.02, 0.013);
        rb(g, tap, 0.095, 0.115, 0.008, 0.004, 0.052, 1.02, 0.013);
      }
    }
    function tub(g, len, wid, kind, tap) {
      var P = M.porcelain, n = 10, rings = [], per = 8, count, N, amp = 0.0085;
      function ring(dw, r) { return rrect(len - dw, wid - dw, r, n); }
      if (kind === 'fluted') {
        count = Math.round(around(ring(0.03, 0.26)) / 0.05); N = count * per;
        var sm = function (dw, r) { return resample(ring(dw, r), N, 0, per); }, fl = function (dw, r) { return resample(ring(dw, r), N, amp, per); };
        rings = [{ y: 0.0, p: sm(0.12, 0.22) }, { y: 0.035, p: sm(0.08, 0.24) }, { y: 0.045, p: fl(0.06, 0.245) }, { y: 0.51, p: fl(0.02, 0.265) }, { y: 0.522, p: sm(0.012, 0.27) }, { y: 0.55, p: sm(0.0, 0.27) }];
      } else {
        rings = [{ y: 0.0, p: ring(0.14, 0.2) }, { y: 0.06, p: ring(0.085, 0.23) }, { y: 0.3, p: ring(0.032, 0.25) }, { y: 0.55, p: ring(0.0, 0.265) }];
      }
      mesh(loft(rings), P, g);
      mesh(loft([{ y: 0.55, p: ring(0.0, 0.265) }, { y: 0.572, p: ring(0.008, 0.262) }, { y: 0.578, p: ring(0.035, 0.25) }, { y: 0.578, p: ring(0.075, 0.232) }, { y: 0.568, p: ring(0.11, 0.215) }]), P, g);
      mesh(loft([{ y: 0.568, p: ring(0.11, 0.215) }, { y: 0.34, p: ring(0.19, 0.19) }, { y: 0.19, p: ring(0.27, 0.17) }, { y: 0.15, p: ring(0.4, 0.14) }], { inside: true, caps: [[3, true]] }), P, g);
      cyl(g, tap, 0.028, 0.006, 0, 0.153, 0);
    }
    function floorFiller(g, tap) {
      cyl(g, tap, 0.05, 0.012, 0, 0.006, 0);
      pipe(g, [[0, 0.012, 0], [0, 0.87, 0], [0, 0.87, 0.19]], 0.018, tap, 0.07);
      cyl(g, tap, 0.015, 0.045, 0, 0.845, 0.19);
      cyl(g, tap, 0.009, 0.085, 0.045, 0.66, 0, 'x');
    }
    function spout(g, tap, y, len) {
      cyl(g, tap, 0.036, 0.012, 0, y, 0.006, 'z'); cyl(g, tap, 0.014, len, 0, y, len / 2, 'z'); cyl(g, tap, 0.013, 0.026, 0, y - 0.012, len - 0.008);
    }
    function vanity(g, w, style, tap, lit) {
      var y0 = 0.45, y1 = 0.81, d = 0.46, hh = y1 - y0, body = style === 'shaker' ? M.shaker : std({ map: tex('w-' + style, function () { return paintWood(style); }), roughness: 0.45 }), i, k;
      box(g, body, w, hh, d - 0.032, 0, y0 + hh / 2, (d - 0.032) / 2);
      if (style === 'timber') {
        var fh = (hh - 0.006) / 2;
        for (i = 0; i < 2; i++) { var fy = y0 + fh / 2 + i * (fh + 0.006); rb(g, body, w - 0.004, fh, 0.024, 0.004, 0, fy, d - 0.02); box(g, M.gap, w * 0.5, 0.009, 0.004, 0, fy + fh / 2 - 0.016, d - 0.0065); }
      } else if (style === 'shaker') {
        var nd = w > 1.05 ? 3 : 2, dw = w / nd, rail = 0.052;
        for (k = 0; k < nd; k++) {
          var cx = -w / 2 + dw * (k + 0.5), fw = dw - 0.006, fz = d - 0.022;
          box(g, body, rail, hh - 0.006, 0.02, cx - fw / 2 + rail / 2, y0 + hh / 2, fz); box(g, body, rail, hh - 0.006, 0.02, cx + fw / 2 - rail / 2, y0 + hh / 2, fz);
          box(g, body, fw - 2 * rail, rail, 0.02, cx, y1 - 0.003 - rail / 2, fz); box(g, body, fw - 2 * rail, rail, 0.02, cx, y0 + 0.003 + rail / 2, fz);
          box(g, body, fw - 2 * rail, hh - 2 * rail, 0.006, cx, y0 + hh / 2, fz - 0.009);
          cyl(g, tap, 0.013, 0.026, cx + (k % 2 ? -1 : 1) * (fw / 2 - rail / 2), y0 + hh * 0.66, d - 0.001, 'z');
        }
      } else {
        var nr = Math.round(w / 0.034), p = w / nr;
        var reeds = new THREE.InstancedMesh(new THREE.CylinderGeometry(p * 0.5, p * 0.5, hh - 0.004, 12, 1, true, -Math.PI / 2, Math.PI), body, nr), mm = new THREE.Matrix4();
        for (k = 0; k < nr; k++) { mm.makeTranslation(-w / 2 + p * (k + 0.5), y0 + hh / 2, d - 0.032); reeds.setMatrixAt(k, mm); }
        reeds.castShadow = true; reeds.receiveShadow = true; g.add(reeds);
      }
      rb(g, M.stoneTop, w + 0.02, 0.034, d + 0.016, 0.007, 0, y1 + 0.017, d / 2 + 0.004);
      var prof = [[0.001, 0], [0.125, 0], [0.172, 0.028], [0.19, 0.108], [0.186, 0.117], [0.175, 0.114], [0.163, 0.07], [0.11, 0.036], [0.001, 0.028]].map(function (q) { return new V2(q[0], q[1]); });
      var bowl = mesh(new THREE.LatheGeometry(prof, 64), M.basin, g); bowl.position.set(0, y1 + 0.034, 0.252); bowl.scale.set(1.24, 1, 0.84);
      cyl(g, tap, 0.018, 0.004, 0, y1 + 0.064, 0.252);
      if (lit) { box(g, M.led, w - 0.08, 0.008, 0.022, 0, y0 - 0.004, d - 0.075); var f = glow(g, w * 1.35, 0.95, 0, 0.004, 0.34, S.evening ? 0.75 : 0.4, true); f.userData.floorGlow = true; }
      /* a few everyday things, so it reads as a room */
      var sx = -w / 2 + 0.12, top = y1 + 0.034;
      cyl(g, std({ color: 0x3b2d22, roughness: 0.2 }), 0.033, 0.13, sx, top + 0.065, 0.2); cyl(g, M.black, 0.009, 0.04, sx, top + 0.148, 0.2); box(g, M.black, 0.048, 0.008, 0.012, sx + 0.014, top + 0.17, 0.2);
      var px = w / 2 - 0.13;
      mesh(new THREE.LatheGeometry([[0.001, 0], [0.036, 0], [0.056, 0.02], [0.06, 0.095], [0.054, 0.1], [0.05, 0.094]].map(function (q) { return new V2(q[0], q[1]); }), 28), M.white, g).position.set(px, top, 0.19);
      var leaf = std({ color: 0x5f7350, roughness: 0.65 }), r = rnd(9), ball = new THREE.SphereGeometry(0.03, 10, 8);
      for (i = 0; i < 24; i++) {
        var an = r() * 6.28, rr = Math.sqrt(r()) * 0.055, l = mesh(ball, leaf, g);
        l.position.set(px + Math.cos(an) * rr, top + 0.11 + r() * 0.1, 0.19 + Math.sin(an) * rr); l.scale.set(0.5, 0.16, 1.05); l.rotation.set((r() - 0.5) * 1.3, an, (r() - 0.5) * 1.3);
      }
    }
    function basinTap(g, tap) {
      var y = 1.065;
      cyl(g, tap, 0.034, 0.01, 0, y, 0.005, 'z'); cyl(g, tap, 0.012, 0.19, 0, y, 0.095, 'z'); cyl(g, tap, 0.012, 0.028, 0, y - 0.013, 0.184);
      cyl(g, tap, 0.034, 0.01, 0.17, y, 0.005, 'z'); cyl(g, tap, 0.016, 0.036, 0.17, y, 0.023, 'z'); box(g, tap, 0.012, 0.012, 0.075, 0.17, y, 0.072);
    }
    var mirrors = [];
    function liveMirror(geo) {
      var size = small ? 512 : 1024, rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }), cam = new THREE.PerspectiveCamera(), tm = new THREE.Matrix4();
      var mat = new THREE.ShaderMaterial({
        uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: tm }, tint: { value: new THREE.Color(0xe6eeee) } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; void main(){ vUv = textureMatrix * vec4(position,1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; uniform vec3 tint; varying vec4 vUv; void main(){ gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * tint, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
      });
      var mir = new THREE.Mesh(geo, mat);
      mir.userData.rt = rt;
      var rw = new V3(), cw = new V3(), n = new V3(), view = new V3(), look = new V3(), tgt = new V3(), rm = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), keep = new THREE.Color();
      mir.onBeforeRender = function (r, sc2, camNow) {
        if (camNow !== camera) return;
        rw.setFromMatrixPosition(mir.matrixWorld); cw.setFromMatrixPosition(camNow.matrixWorld);
        rm.extractRotation(mir.matrixWorld); n.set(0, 0, 1).applyMatrix4(rm);
        view.subVectors(rw, cw); if (view.dot(n) > 0) return;
        view.reflect(n).negate().add(rw);
        rm.extractRotation(camNow.matrixWorld); look.set(0, 0, -1).applyMatrix4(rm).add(cw);
        tgt.subVectors(rw, look).reflect(n).negate().add(rw);
        cam.position.copy(view); cam.up.set(0, 1, 0).applyMatrix4(rm).reflect(n); cam.lookAt(tgt); cam.far = camNow.far; cam.updateMatrixWorld();
        cam.projectionMatrix.copy(camNow.projectionMatrix);
        tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
        tm.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(mir.matrixWorld);
        plane.setFromNormalAndCoplanarPoint(n, rw).applyMatrix4(cam.matrixWorldInverse);
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        var e = cam.projectionMatrix.elements;
        q.x = (Math.sign(clip.x) + e[8]) / e[0]; q.y = (Math.sign(clip.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
        clip.multiplyScalar(2 / clip.dot(q));
        e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
        var cur = r.getRenderTarget(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate, dimOn = G.dims.visible, alpha = r.getClearAlpha();
        r.getClearColor(keep);
        mir.visible = false; G.ghost.visible = true; G.dims.visible = false;
        r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
        r.setClearColor(0xd8cfc0, 1);
        r.setRenderTarget(rt); r.state.buffers.depth.setMask(true); r.clear(); r.render(sc2, cam); r.setRenderTarget(cur);
        r.setClearColor(keep, alpha);
        r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu;
        mir.visible = true; G.ghost.visible = false; G.dims.visible = dimOn;
      };
      mirrors.push(mir);
      return mir;
    }
    function mirror(g, style, tap) {
      var cy = 1.6, geo;
      if (style === 'arch') {
        var hw = 0.29, bot = -0.43, spring = 0.14, s = new THREE.Shape();
        s.moveTo(-hw, bot); s.lineTo(hw, bot); s.lineTo(hw, spring); s.absarc(0, spring, hw, 0, Math.PI, false); s.lineTo(-hw, bot);
        geo = new THREE.ShapeGeometry(s, 40);
        var pts = s.getPoints(40).map(function (p) { return new V3(p.x, p.y + cy, 0.024); }), path = new THREE.CurvePath(), i;
        for (i = 0; i < pts.length - 1; i++) if (pts[i].distanceTo(pts[i + 1]) > 1e-4) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
        mesh(new THREE.TubeGeometry(path, 260, 0.012, 10, false), tap, g);
      } else if (style === 'glow') {
        var w = 0.3, h = 0.42, rr = 0.12, sh = new THREE.Shape();
        sh.moveTo(-w + rr, -h); sh.lineTo(w - rr, -h); sh.quadraticCurveTo(w, -h, w, -h + rr); sh.lineTo(w, h - rr); sh.quadraticCurveTo(w, h, w - rr, h);
        sh.lineTo(-w + rr, h); sh.quadraticCurveTo(-w, h, -w, h - rr); sh.lineTo(-w, -h + rr); sh.quadraticCurveTo(-w, -h, -w + rr, -h);
        geo = new THREE.ShapeGeometry(sh, 16);
        glow(g, 1.2, 1.5, 0, cy, 0.004, 0.75);
        var back = mesh(new THREE.ShapeGeometry(sh, 16), M.led, g, false); back.position.set(0, cy, 0.012); back.scale.set(1.055, 1.04, 1);
      } else {
        geo = new THREE.CircleGeometry(0.335, 72);
        mesh(new THREE.TorusGeometry(0.34, 0.012, 14, 96), tap, g).position.set(0, cy, 0.024);
      }
      var m = liveMirror(geo); m.position.set(0, cy, 0.022); g.add(m);
    }
    function screen(g, L, kind, tap) {
      var s = L.shower, h = 1.98, right = s.x1 >= W - 0.01, x = right ? s.x0 : s.x1, z1 = kind === 'walkin' && !right ? s.z1 - 0.25 : s.z1;
      function pane(w, hh, d, px, py, pz) { var p = box(g, M.glass, w, hh, d, px, py, pz); p.castShadow = false; p.renderOrder = 3; }
      pane(0.01, h, z1, x, h / 2 + 0.014, z1 / 2);
      box(g, M.edge, 0.013, h, 0.006, x, h / 2 + 0.014, z1); box(g, M.edge, 0.013, 0.006, z1, x, h + 0.017, z1 / 2);
      box(g, tap, 0.024, 0.02, z1, x, 0.012, z1 / 2);
      box(g, tap, 0.022, h, 0.014, x, h / 2 + 0.014, 0.007);
      if (kind === 'walkin') { cyl(g, tap, 0.009, z1, x, h + 0.045, z1 / 2, 'z'); cyl(g, tap, 0.009, 0.036, x, h + 0.03, z1 - 0.012); return; }
      var a = s.x0, b = s.x1, w = b - a, mid = right ? a + w * 0.45 : a + w * 0.55, m = (a + b) / 2;
      pane(w, h, 0.01, m, h / 2 + 0.014, s.z1);
      box(g, tap, w, 0.024, 0.024, m, h + 0.02, s.z1); box(g, tap, w, 0.02, 0.024, m, 0.012, s.z1);
      box(g, tap, 0.024, 0.024, s.z1, x, h + 0.02, s.z1 / 2);
      [a + 0.008, mid, b - 0.008].forEach(function (px) { box(g, tap, 0.018, h, 0.022, px, h / 2 + 0.014, s.z1); });
      cyl(g, tap, 0.011, 0.36, mid + (right ? 0.075 : -0.075), 1.06, s.z1 + 0.035);
    }
    function rain(g, x, tap) {
      cyl(g, tap, 0.032, 0.008, x, 2.13, 0.004, 'z'); cyl(g, tap, 0.012, 0.37, x, 2.13, 0.185, 'z');
      cyl(g, tap, 0.013, 0.045, x, 2.11, 0.37); cyl(g, tap, 0.135, 0.016, x, 2.083, 0.37, null, 48);
    }
    function rail(g, x, tap) {
      cyl(g, tap, 0.01, 0.72, x, 1.46, 0.052);
      cyl(g, tap, 0.012, 0.05, x, 1.8, 0.026, 'z'); cyl(g, tap, 0.012, 0.05, x, 1.12, 0.026, 'z');
      var hp = cyl(g, tap, 0.046, 0.024, x, 1.7, 0.105, null, 32); hp.rotation.x = Math.PI / 2 - 0.55;
      var st = cyl(g, tap, 0.015, 0.12, x, 1.63, 0.082); st.rotation.x = 0.35;
      hose(g, [[x, 1.57, 0.062], [x + 0.025, 1.24, 0.13], [x + 0.07, 0.9, 0.1], [x + 0.14, 0.93, 0.04], [x + 0.15, 1.04, 0.02]], 0.007, tap);
      cyl(g, tap, 0.07, 0.012, x + 0.15, 1.12, 0.006, 'z', 40); cyl(g, tap, 0.021, 0.045, x + 0.15, 1.12, 0.03, 'z'); box(g, tap, 0.012, 0.07, 0.012, x + 0.15, 1.085, 0.055);
    }

    function buildFixtures(L, ch) {
      var tap = M[ch.tap] || M.bronze, lit = ch.light || 'none', F6 = G.fix;
      function add(o, kind, at, still) {
        o.traverse(function (n) { if (!n.userData.part) n.userData.part = kind; });
        o.userData.kind = kind;
        o.userData.still = !!still;   /* built in room coordinates: move it, never scale it */
        fanim(o, 5 + at * 0.55, 5.4 + at * 0.55, still ? 'lower' : 'drop');
        return o;
      }
      var flat6 = group(F6);   /* floor shadows appear with the fittings */
      if (ch.bath !== 'none') {
        var b = L.bath, bg = group(F6, b.x, 0, b.z);
        if (b.axis === 'z') bg.rotation.y = Math.PI / 2;
        tub(bg, b.len, 0.75, ch.bath, tap);
        rb(bg, M.towel, 0.2, 0.035, 0.775, 0.012, -b.len / 2 + 0.34, 0.596, 0);
        rb(bg, M.towel, 0.2, 0.24, 0.028, 0.012, -b.len / 2 + 0.34, 0.485, 0.386);
        rb(bg, M.towel2, 0.21, 0.03, 0.032, 0.01, -b.len / 2 + 0.34, 0.4, 0.388);
        add(bg, 'bath', 0);
        shadowUnder(flat6, (b.axis === 'x' ? b.len : 0.75) + 0.24, (b.axis === 'x' ? 0.75 : b.len) + 0.24, b.x, b.z, 0.3);
        if (b.filler === 'wall') { var wf = onWall(group(F6), 'left', b.z); spout(wf, tap, 0.78, 0.2); add(wf, 'tap', 0.35); }
        else { var ff = group(F6, b.filler[0], 0, b.filler[1]); ff.rotation.y = Math.atan2(b.x - b.filler[0], b.axis === 'x' ? 0 : b.z - b.filler[1]); floorFiller(ff, tap); add(ff, 'tap', 0.35); }
      }
      if (HAS_WC) {
        var t = onWall(group(F6), L.toilet.wall, L.toilet.at); toilet(t, ch.toilet, tap); add(t, 'toilet', 0.12);
        var tz = L.toilet.wall === 'back' ? [L.toilet.at, 0.3] : [0.3, L.toilet.at];
        shadowUnder(flat6, 0.58, 0.58, tz[0], tz[1], 0.34);
      }
      var v = L.vanity, vg = onWall(group(F6), v.wall, v.at); vanity(vg, v.w, ch.vanity, tap, lit === 'vanity' || lit === 'both'); add(vg, 'vanity', 0.24);
      var vx = v.wall === 'back' ? [v.at, 0.28, v.w + 0.2, 0.62] : [0.28, v.at, 0.62, v.w + 0.2];
      shadowUnder(flat6, vx[2], vx[3], vx[0], vx[1], 0.2);
      var bt = onWall(group(F6), v.wall, v.at); basinTap(bt, tap); add(bt, 'tap', 0.44);
      var mr = onWall(group(F6), v.wall, v.at); mirror(mr, ch.mirror, tap); add(mr, 'mirror', 0.4);
      var mat = onWall(group(F6), v.wall, v.at); rb(mat, M.towel2, 0.72, 0.016, 0.42, 0.007, 0, 0.008, 0.82); add(mat, 'vanity', 0.7);
      var sg = group(F6); screen(sg, L, ch.shower, tap); add(sg, 'glass', 0.62, true);
      var rg = group(F6); rain(rg, L.rain, tap); add(rg, 'tap', 0.5, true);
      var hg = group(F6); rail(hg, L.rail, tap); add(hg, 'tap', 0.56, true);
      var s = L.shower, drain = box(F6, tap, s.x1 - s.x0 - 0.28, 0.005, 0.055, (s.x0 + s.x1) / 2, 0.0016, 0.075);
      fanim(drain, 4.96, 9, 'after');
      fanim(flat6, 5.3, 9, 'after');
      if (water) { water.position.set(L.rain, 0, 0.37); }
      var vp = v.wall === 'back' ? { x: v.at, z: 0.34 } : { x: 0.34, z: v.at };
      lampV.position.set(vp.x, 0.24, vp.z);
      lampM.position.set(v.wall === 'back' ? v.at : 0.22, 1.62, v.wall === 'back' ? 0.22 : v.at);
      var na = L.niche.col * 0.6 + 0.3;
      lampN.position.set(L.niche.wall === 'back' ? na : 0.12, 1.56, L.niche.wall === 'back' ? 0.12 : na);
    }
    function buildDims(L) {
      if (!opts.tileLabel) return;
      var n = L.note, x0 = n.col * 0.6, z0 = n.row * 0.6, e = 0.012;
      function strip(w, d, x, z) { var s = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.ink); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.0016, z); G.dims.add(s); }
      /* one whole floor tile drawn round, with a measure across it and down it, like on a plan */
      strip(F, e, x0 + 0.3, z0 + 0.008); strip(F, e, x0 + 0.3, z0 + 0.592); strip(e, F, x0 + 0.008, z0 + 0.3); strip(e, F, x0 + 0.592, z0 + 0.3);
      strip(0.48, 0.008, x0 + 0.3, z0 + 0.3); strip(0.008, 0.09, x0 + 0.064, z0 + 0.3); strip(0.008, 0.09, x0 + 0.536, z0 + 0.3);
      strip(0.008, 0.48, x0 + 0.3, z0 + 0.3); strip(0.09, 0.008, x0 + 0.3, z0 + 0.064); strip(0.09, 0.008, x0 + 0.3, z0 + 0.536);
      fanim(G.dims, 4.9, 9, 'after');
    }
    /* the two walls we cut away, only ever seen in the mirror */
    function buildGhost(ch) {
      var wm = tileMat(ch.tile, false), r = rnd(5), c, q, g = G.ghost;
      var L = layoutNow;
      for (q = 0; q < 4; q++) for (c = 0; c < 5; c++) { var a = mesh(cell(new THREE.PlaneGeometry(F, F), r), q * 0.6 < tileTop(L, 'front', c) - 0.01 ? wm : M.paint, g, false); a.position.set(c * 0.6 + 0.3, q * 0.6 + 0.3, D); a.rotation.y = Math.PI; }
      for (q = 0; q < 4; q++) for (c = 0; c < 4; c++) { var b = mesh(cell(new THREE.PlaneGeometry(F, F), r), q * 0.6 < tileTop(L, 'right', c) - 0.01 ? wm : M.paint, g, false); b.position.set(W, q * 0.6 + 0.3, c * 0.6 + 0.3); b.rotation.y = -Math.PI / 2; }
      var ce = mesh(new THREE.PlaneGeometry(W, D), M.paint, g, false); ce.rotation.x = Math.PI / 2; ce.position.set(W / 2, H, D / 2);
    }
    function wipe(g) {
      var i, o;
      for (i = g.children.length - 1; i >= 0; i--) {
        o = g.children[i]; g.remove(o);
        o.traverse(function (n) { if (n.geometry) n.geometry.dispose(); if (n.userData.rt) n.userData.rt.dispose(); if (n.isInstancedMesh) n.dispose(); });
      }
    }
    var layoutNow;
    function buildFinish() {
      wipe(G.tiles); wipe(G.fix); wipe(G.dims); wipe(G.ghost);
      fitems = []; mirrors = [];
      var ch = S.choose, L = layoutNow = LAYOUTS[ch.layout] || LAYOUTS.a;
      buildTiles(L, ch); buildFixtures(L, ch); buildDims(L); buildGhost(ch);
    }

    /* ---- water from the rain head ---- */
    var water = null, drops = [];
    function buildWater() {
      var N = 190, i, r = rnd(3), a = new Float32Array(N * 6);
      for (i = 0; i < N; i++) { var an = r() * 6.283, rr = Math.sqrt(r()) * 0.125; drops.push({ x: Math.cos(an) * rr, z: Math.sin(an) * rr, y: r() * 2.06, v: 2.3 + r() * 1.1 }); }
      var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      water = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.8, toneMapped: false }));
      water.visible = false; water.frustumCulled = false; water.renderOrder = 4; root.add(water);
    }
    function pour(dt) {
      var a = water.geometry.attributes.position.array, i, d;
      for (i = 0; i < drops.length; i++) {
        d = drops[i]; d.y -= d.v * dt; if (d.y < 0.02) d.y += 2.02;
        a[i * 6] = d.x * (1 + (2.06 - d.y) * 0.18); a[i * 6 + 1] = d.y; a[i * 6 + 2] = d.z * (1 + (2.06 - d.y) * 0.18);
        a[i * 6 + 3] = a[i * 6]; a[i * 6 + 4] = Math.min(2.07, d.y + 0.075); a[i * 6 + 5] = a[i * 6 + 2];
      }
      water.geometry.attributes.position.needsUpdate = true;
    }

    /* ---- labels drawn over the picture ---- */
    var labels = [];
    function setLabels() {
      tags.textContent = ''; while (leaders.firstChild) leaders.removeChild(leaders.firstChild);
      labels = [];
      if (opts.labels === 'none') return;
      var n = LAYOUTS[S.choose.layout] ? LAYOUTS[S.choose.layout].note : LAYOUTS.a.note;
      var tile = [n.col * 0.6 + 0.3, 0.01, n.row * 0.6 + 0.3];   /* the floor tile that is drawn round */
      var list = [
        [1, [2.2, 1.95, -0.04], 'Shower wall opened, niche built in', -58, -44, true],
        [1, [0.0, 1.6, 1.62], 'Tiles off, good walls stay', 60, -22],
        [2, [2.34, 1.55, -0.02], opts.labels === 'all' || !HAS_ELEC ? 'New plumbing where needed' : 'New pipes and wiring where needed', -46, -34, true],
        [2, [-0.012, 1.56, 0.9], HAS_ELEC ? 'New electrical where needed' : '', 58, -30],
        [2, [1.48, 0.06, 1.5], 'New drainage where needed', 56, 34],
        [3, [2.4, 0.0, 0.62], 'Shower floor falls to the drain', -40, 62, true],
        [3, [2.15, 2.0, -0.006], 'New wet-area board where needed', -52, -36],
        [4, [1.2, 0.0, 1.35], 'Waterproof membrane', -10, 52, true],
        [4, [2.62, 1.66, -0.004], 'Up the walls and into the niche', -46, -40],
        [5, tile, opts.tileLabel, 6, 58, true],
        [6, tile, opts.tileLabel, 6, 58, true]
      ];
      list.forEach(function (d) {
        if (!d[2] || (opts.labels === 'one' && !d[5])) return;
        var el = document.createElement('span'); el.textContent = d[2]; tags.appendChild(el);
        var ln = document.createElementNS(NS, 'line'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', '3');
        leaders.appendChild(ln); leaders.appendChild(dot);
        labels.push({ s: d[0], p: new V3(d[1][0], d[1][1], d[1][2]), dx: d[3], dy: d[4], el: el, line: ln, dot: dot });
      });
    }
    var pv = new V3();
    function placeLabels() {
      var w = host.clientWidth, h = host.clientHeight, k = clamp(w / 390, 0.82, 1.55), used = [];
      labels.forEach(function (d) {
        var o = d.s === 6 ? clamp((S.t - 5.82) * 6, 0, 1) : clamp(1 - (Math.abs(S.t - d.s) - 0.16) * 4, 0, 1);
        if (o <= 0) { d.el.style.opacity = 0; d.line.style.opacity = 0; d.dot.style.opacity = 0; return; }
        pv.copy(d.p).project(camera);
        var ax = (pv.x + 1) / 2 * w, ay = (1 - pv.y) / 2 * h, lw = d.el.offsetWidth, lh = d.el.offsetHeight;
        var x = clamp(ax + d.dx * k - lw / 2, 8, w - lw - 8), y = clamp(ay + d.dy * k - lh / 2, 8, h - lh - 8), i, u;
        for (i = 0; i < used.length; i++) { u = used[i]; if (x < u.x + u.w + 4 && x + lw + 4 > u.x && y < u.y + u.h + 4 && y + lh + 4 > u.y) y = clamp(d.dy < 0 ? u.y - lh - 6 : u.y + u.h + 6, 8, h - lh - 8); }
        used.push({ x: x, y: y, w: lw, h: lh });
        d.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        d.el.style.opacity = o;
        d.line.setAttribute('x1', ax.toFixed(1)); d.line.setAttribute('y1', ay.toFixed(1));
        d.line.setAttribute('x2', clamp(ax, x + 6, x + lw - 6).toFixed(1)); d.line.setAttribute('y2', (ay < y ? y : ay > y + lh ? y + lh : y + lh / 2).toFixed(1));
        d.dot.setAttribute('cx', ax.toFixed(1)); d.dot.setAttribute('cy', ay.toFixed(1));
        d.line.style.opacity = o; d.dot.style.opacity = o;
      });
    }

    /* ---- the timeline ---- */
    function apply(it, t) {
      var o = it.o, p = clamp((t - it.a) / (it.b - it.a), 0, 1), e, q;
      switch (it.kind) {
        case 'lift': e = ease(p); o.visible = p < 1; about(o, it.p, it.s, it.c, 1 - 0.7 * e, e * 1.5); break;
        case 'fall': o.visible = p < 1; o.position.y = it.p.y - p * p * 0.55; o.rotation.x = it.r.x + p * it.x[0]; o.rotation.z = it.r.z + p * it.x[1]; o.scale.copy(it.s).multiplyScalar(Math.max(0.001, 1 - p * p)); break;
        case 'place': q = out(p); o.visible = p > 0; o.position.copy(it.p).addScaledVector(it.x, (1 - q) * 0.2); o.scale.copy(it.s).multiplyScalar(0.55 + 0.45 * q); break;
        case 'drop': o.visible = p > 0; about(o, it.p, it.s, it.c, 0.55 + 0.45 * out(p), (1 - bounce(p)) * 0.55); break;
        case 'lower': o.visible = p > 0; o.position.y = it.p.y + (1 - bounce(p)) * 0.45; break;
        case 'slide': o.visible = p > 0; o.position.y = it.p.y + (1 - out(p)) * 1.7; break;
        case 'rise': o.visible = p > 0; o.scale.set(1, 1, 1); o.position.y = it.p.y - (1 - out(p)) * 0.02; break;
        case 'grow': o.visible = p > 0; var idx = o.geometry.index.count; o.geometry.setDrawRange(0, Math.floor(idx * ease(p) / 60) * 60); break;
        case 'window': o.visible = t >= it.a && t <= it.b; break;
        case 'after': o.visible = t >= it.a; break;
        case 'until': o.visible = t < it.a; break;
      }
    }
    function lights() {
      var old = 1 - clamp(S.t, 0, 1), fin = clamp((S.t - 5.5) * 2.2, 0, 1), lit = S.choose.light, ev = S.evening;
      sun.intensity = (ev ? 0.12 : 1.8) * (1 - 0.28 * old);
      hemi.intensity = (ev ? 0.2 : 0.9) * (1 - 0.1 * old);
      hemi.color.set(old > 0.5 ? 0xfdebc4 : 0xfff8ee);
      scene.environmentIntensity = ev ? 0.15 : 0.55;
      SHINE.forEach(function (s) { s[0].envMapIntensity = s[1] * (ev ? 0.35 : 1); });
      lampA.intensity = lampB.intensity = ev ? 1.0 : 0;
      lampV.intensity = fin * ((lit === 'vanity' || lit === 'both') ? (ev ? 1.0 : 0.4) : 0);
      lampN.intensity = fin * ((lit === 'niche' || lit === 'both') ? (ev ? 0.22 : 0.1) : 0);
      lampM.intensity = fin * (S.choose.mirror === 'glow' ? (ev ? 0.55 : 0.18) : 0);
    }
    function applyStage() {
      var t = S.t, i;
      G.old.visible = t < 1; G.rough.visible = t > 1 && t < 2.52; G.prep.visible = t > 1.98 && t < 4.96;
      G.memb.visible = t > 3.02 && t < 4.96; G.tiles.visible = t > 4; G.fix.visible = t > 4.9; G.dims.visible = t >= 4.9;
      if (nicheCut) nicheCut.visible = t < 0.9;
      for (i = 0; i < items.length; i++) apply(items[i], t);
      for (i = 0; i < fitems.length; i++) apply(fitems[i], t);
      var m = clamp((t - 3.05) / 0.85, 0, 1), f = ease(m / 0.45), w = ease((m - 0.42) / 0.58);
      floorClip.constant = -0.02 + f * (D + 0.05); wallClip.constant = -0.02 + w * 2.16;
      if (edgeF) { edgeF.visible = f > 0 && f < 1; edgeF.position.z = floorClip.constant; edgeW.visible = w > 0 && w < 1; edgeW.position.y = wallClip.constant; }
      if (water) water.visible = S.shower && t > 5.95;
      lights();
    }

    /* ---- camera: a long lens, framed so the whole room fits ---- */
    var AZ = 0.66, EL = 0.52, az = AZ, el = EL, dist = 13, target = new V3(1.45, 0.95, 1.1);
    var BOX = [[-T - 0.05, -0.24, -T], [W + 0.07, -0.24, -T], [-T - 0.05, -0.24, D + 0.07], [W + 0.07, -0.24, D + 0.07], [-T, H + 0.03, -T], [W + 0.01, H + 0.03, -T], [-T, H + 0.03, D]];
    function place(a, e) {
      camera.position.set(target.x + Math.sin(a) * Math.cos(e) * dist, target.y + Math.sin(e) * dist, target.z + Math.cos(a) * Math.cos(e) * dist);
      camera.lookAt(target); camera.updateMatrixWorld();
    }
    function fit() {
      var w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      target.set(1.45, 0.95, 1.1); dist = 14;
      var k, v = new V3(), right = new V3(), up = new V3(), minx, maxx, miny, maxy;
      for (k = 0; k < 7; k++) {
        place(AZ, EL);
        minx = miny = 1e9; maxx = maxy = -1e9;
        BOX.forEach(function (p) { v.set(p[0], p[1], p[2]).project(camera); minx = Math.min(minx, v.x); maxx = Math.max(maxx, v.x); miny = Math.min(miny, v.y); maxy = Math.max(maxy, v.y); });
        var hh = Math.tan(camera.fov * Math.PI / 360) * dist;
        right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
        target.addScaledVector(right, (minx + maxx) / 2 * hh * camera.aspect).addScaledVector(up, (miny + maxy) / 2 * hh);
        dist *= Math.max((maxx - minx) / 2, (maxy - miny) / 2) / 0.93;
      }
      target.addScaledVector(up, 0.035 * Math.tan(camera.fov * Math.PI / 360) * dist);   /* a little more air above, for the labels */
      place(az, el);
    }

    /* ---- drawing, only when something changes ---- */
    var raf = 0, visible = true, last = 0, swayOn = false, swayFrom = 0, pops = [];
    var ready = false;
    function invalidate(shadows) { if (shadows) renderer.shadowMap.needsUpdate = true; if (!raf && visible && ready) raf = requestAnimationFrame(frame); }
    /* get the graphics chip to prepare every surface first, off the main thread where the phone can,
       including the copies the mirror needs, so nothing stutters when it first appears */
    function warmUp() {
      var done = function () { if (ready) return; ready = true; invalidate(true); if (opts.onReady) opts.onReady(); };
      if (!renderer.compileAsync) return done();
      var spare = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      renderer.setRenderTarget(spare);
      var forMirror = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      var forScreen = renderer.compileAsync(scene, camera);
      Promise.all([forMirror, forScreen]).then(function () { spare.dispose(); done(); }, done);
      setTimeout(done, 2500);
    }
    function frame(now) {
      raf = 0;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016, busy = false;
      last = now;
      if (pops.length) {
        pops = pops.filter(function (p) {
          var k = clamp((now - p.t0) / p.dur, 0, 1);
          p.o.visible = now >= p.t0;
          about(p.o, p.p, p.s, p.c, p.o.userData.still ? 1 : 0.8 + 0.2 * out(k), 0);
          p.o.position.addScaledVector(p.n, (1 - bounce(k)) * p.d);
          return k < 1;
        });
        renderer.shadowMap.needsUpdate = true; busy = true;
      }
      if (swayOn && !reduced) {
        var sec = (now - swayFrom) / 1000;   /* one slow turn there and back, then rest */
        if (sec >= Math.PI * 4) { swayOn = false; az = AZ; } else { az = AZ + Math.sin(sec * 0.5) * 0.13; busy = true; }
      }
      if (water && water.visible) { pour(reduced ? 0 : dt); if (!reduced) busy = true; }
      place(az, el);
      renderer.render(scene, camera);
      placeLabels();
      if (busy && visible) raf = requestAnimationFrame(frame); else last = 0;
    }

    /* ---- touch: drag to turn, tap a fitting to pick it ---- */
    var down = null, ray = new THREE.Raycaster(), ndc = new V2();
    canvas.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY, az: az, el: el, moved: false, id: e.pointerId, mouse: e.pointerType === 'mouse' }; });
    canvas.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) > 6 && (down.mouse || Math.abs(dx) > Math.abs(dy))) { down.moved = true; swayOn = false; try { canvas.setPointerCapture(down.id); } catch (x) { /* fine */ } }
      if (down.moved) {
        az = clamp(down.az - dx / Math.max(240, host.clientWidth) * 1.6, 0.2, 1.12);
        if (down.mouse) el = clamp(down.el + dy / 520, 0.3, 0.82);
        e.preventDefault(); invalidate();
      }
    });
    canvas.addEventListener('pointerup', function (e) {
      if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && opts.onPick) {
        var r = canvas.getBoundingClientRect();
        ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height * 2 - 1));
        ray.setFromCamera(ndc, camera);
        var hits = ray.intersectObjects([G.fix, G.tiles], true), i, o, seen;
        for (i = 0; i < hits.length; i++) {
          o = hits[i].object; seen = true;
          while (o) { if (!o.visible) seen = false; o = o.parent; }
          if (seen && hits[i].object.userData.part && hits[i].object.material !== M.glass) { opts.onPick(hits[i].object.userData.part); break; }
        }
      }
      down = null;
    });
    canvas.addEventListener('pointercancel', function () { down = null; });
    canvas.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      swayOn = false; az = clamp(az + (e.key === 'ArrowLeft' ? 0.12 : -0.12), 0.2, 1.12); invalidate(); e.preventDefault();
    });
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', function () { invalidate(true); });

    /* ---- build it ---- (a finished-only room skips the building stages) */
    buildShell(); if (!opts.finishOnly) { buildOld(); buildRough(); buildPrep(); buildMembrane(); } buildWater(); buildFinish(); setLabels();
    applyStage(); fit(); warmUp();
    if (window.ResizeObserver) new ResizeObserver(function () { fit(); invalidate(); }).observe(host);
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; if (visible) invalidate(); }, { rootMargin: '80px' }).observe(host);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { invalidate(); });

    return {
      canvas: canvas,
      stage: function (t) { t = clamp(t, 0, 6); if (Math.abs(t - S.t) < 1e-4) return; S.t = t; applyStage(); invalidate(true); },
      choose: function (next, animate) {
        var was = S.choose; S.choose = Object.assign({}, was, next);
        var changed = {}, k;
        for (k in S.choose) if (S.choose[k] !== was[k]) changed[k] = true;
        if (!Object.keys(changed).length) return;
        pops = [];
        buildFinish(); if (changed.layout) setLabels(); applyStage();
        if (animate && !reduced) {
          var now = performance.now(), i = 0;
          pops = [];
          var pop = function (o, n, d, delay) { pops.push({ o: o, t0: now + delay, dur: 520, p: o.position.clone(), s: o.scale.clone(), c: middle(o), n: n, d: d }); o.visible = false; };
          if (changed.tile || changed.layout) G.tiles.children.forEach(function (o) {
            if (o.userData.tile) { var n = o.position.y < 0 ? new V3(0, 1, 0) : o.position.x < 0 ? new V3(1, 0, 0) : new V3(0, 0, 1); pop(o, n, 0.14, (i++) * 9); }
          });
          var kinds = { bath: changed.bath || changed.layout, toilet: changed.toilet || changed.layout, vanity: changed.vanity || changed.layout || changed.light, mirror: changed.mirror || changed.layout, tap: changed.tap || changed.layout, glass: changed.shower || changed.layout };
          var j = 0;
          G.fix.children.forEach(function (o) { if (o.userData.kind && kinds[o.userData.kind]) pop(o, new V3(0, 1, 0), 0.32, (j++) * 45); });
        }
        invalidate(true);
      },
      evening: function (on) {
        S.evening = !!on; lights();
        G.fix.traverse(function (o) { if (o.userData.floorGlow) o.material.opacity = S.evening ? 0.75 : 0.4; });
        invalidate(true);
      },
      shower: function (on) { S.shower = !!on; water.visible = S.shower && S.t > 5.95; last = 0; invalidate(); },
      home: function () { az = AZ; el = EL; swayOn = false; invalidate(); },
      sway: function (on) { swayOn = !!on; swayFrom = performance.now(); if (!on) az = AZ; invalidate(); },
      redraw: function () { invalidate(true); }
    };
  };
})();
