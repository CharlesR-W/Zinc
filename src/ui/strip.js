// The apparatus under the bench: for each circuit, the wire leaves the bench,
// runs through its cell, resistance, key and lamp, and returns. Dashes march
// with the current. Also the crank, when something on the bench is driven.

import { COLORS } from './bench.js';

export function createStrip(canvas, S) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, lastT = 0;
  const phase = [0, 0, 0], glow = [0, 0, 0];
  let K = 1.4;                             // size of the apparatus, follows the strip's height
  const scale = [1e-4, 1e-4, 1e-4];         // recorder: amps per half lane, eased
  let hits = [];                           // {x, y, r, what}
  const bubbles = [];

  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function hit(clientX, clientY) {
    const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    for (const h of hits) if (Math.hypot(x - h.x, y - h.y) < h.r) return h.what;
    return null;
  }

  function keycap(x, y, t, pulse) {
    const p = pulse ? 0.5 + 0.5 * Math.sin(t * 5) : 0, w = 46, h = 15;
    if (S.keyDown) y += 1.5;                 // pressed: sunk and lit
    ctx.fillStyle = S.keyDown ? 'rgba(255,236,190,0.6)' : `rgba(255,236,190,${0.10 + 0.25 * p})`;
    ctx.strokeStyle = `rgba(255,236,190,${0.45 + 0.5 * p})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 4); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 11, y - 2); ctx.lineTo(x - 11, y + 3); ctx.lineTo(x + 11, y + 3); ctx.lineTo(x + 11, y - 2); ctx.stroke();
  }

  function draw(t) {
    const w = S.world, dt = Math.min(0.1, t - lastT), n = w.circuits.length, driven = w.bodies.find((b) => b.drive);
    lastT = t;
    hits = [];
    ctx.clearRect(0, 0, W, H);
    const u = H / 124;
    K = 1.4 * u;
    // levels with a lamp get a chart of the currents at the right-hand end
    const rec = w.circuits.some((c) => c.lamp) ? Math.max(110, Math.min(230, W * 0.22)) : 0;
    const base = H - 42 * u, parts = n + (driven ? 1 : 0), seg = (W - rec) / Math.max(1, parts);
    if (rec) recorder(W - rec + 6, 8 * u, rec - 12, H - 22 * u);
    w.circuits.forEach((c, k) => {
      const col = COLORS[k], x0 = k * seg + 26, x1 = (k + 1) * seg - 26, live = Math.abs(c.i) > 1e-5;
      phase[k] += dt * Math.sign(c.i) * 22 * Math.log10(1 + Math.abs(c.i) / 5e-4);
      const items = [];
      if (c.emf) items.push('cell');
      if (c.rline) items.push('res');
      if (c.key) items.push('key');
      if (c.lamp) items.push('lamp');
      // the loop
      ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.globalAlpha = c.hasWire ? (live ? 1 : 0.7) : 0.3;
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -phase[k]; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0, base); ctx.lineTo(x1, base); ctx.lineTo(x1, 0); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      items.forEach((it, m) => {
        const x = x0 + (x1 - x0) * (m + 1) / (items.length + 1);
        ctx.save(); ctx.translate(x, base); ctx.scale(K, K);
        ctx.clearRect(-24, -4, 48, 8);
        if (it === 'cell') cell(0, 0, c, t, dt, live);
        else if (it === 'res') resistor(0, 0, c, col);
        else if (it === 'key') key(0, 0, c, k, col, t);
        else lamp(0, 0, c, k, t, dt);
        ctx.restore();
        if (it === 'key') hits.push({ x, y: base - 6 * u, r: 46 * u, what: 'key' });
      });
    });
    if (driven) { ctx.save(); ctx.translate((n + 0.5) * seg - 30 * u, base - 16 * u); ctx.scale(K, K); crank(0, 0, driven, t); ctx.restore(); hits.push({ x: (n + 0.5) * seg, y: base - 16 * u, r: 70 * u, what: 'key' }); }
  }

  // A chart recorder: each circuit's current over the last five seconds, newest
  // at the right. A steady current is a level line; a pulse is a spike.
  function recorder(x, y, wd, ht) {
    const tr = S.trace, n = tr.n, lanes = tr.data.length;
    ctx.fillStyle = 'rgba(234,223,205,0.06)'; ctx.strokeStyle = 'rgba(234,223,205,0.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y, wd, ht, 5); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(x + 1, y + 1, wd - 2, ht - 2); ctx.clip();
    ctx.strokeStyle = 'rgba(234,223,205,0.10)';            // one tick a second, moving with the paper
    for (let q = n - 1 - tr.head % 60; q >= 0; q -= 60) { const px = x + wd * q / (n - 1); ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + ht); ctx.stroke(); }
    tr.data.forEach((d, k) => {
      const mid = y + ht * (k + 0.5) / lanes, half = ht / lanes / 2 - 7;
      let max = 1e-4;
      for (let q = 0; q < n; q++) max = Math.max(max, Math.abs(d[q]));
      scale[k] += (max - scale[k]) * 0.08;
      ctx.strokeStyle = 'rgba(234,223,205,0.22)'; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(x, mid); ctx.lineTo(x + wd, mid); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = COLORS[k]; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath();
      let py = mid;
      for (let q = 0; q < n; q++) {
        py = mid - half * Math.max(-1, Math.min(1, d[(tr.head + 1 + q) % n] / scale[k]));
        if (q) ctx.lineTo(x + (wd - 5) * q / (n - 1), py); else ctx.moveTo(x, py);
      }
      ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + wd - 5, py, 2.6, 0, 6.2832); ctx.fill();
    });
    ctx.restore();
  }

  function cell(x, y, c, t, dt, live) {
    const w = 30, h = 40, top = y - h + 8;
    ctx.fillStyle = 'rgba(150,190,200,0.16)';
    ctx.strokeStyle = 'rgba(210,230,235,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x - w / 2, top, w, h, [2, 2, 6, 6]); ctx.fill(); ctx.stroke();
    // zinc plate dissolves as charge is drawn; copper plate stays
    const left = Math.max(0.12, 1 - c.charge / 60);
    ctx.fillStyle = '#aab4bd'; ctx.fillRect(x - 10, top - 5, 5, 5 + (h - 6) * left);
    ctx.fillStyle = '#c9803f'; ctx.fillRect(x + 5, top - 5, 5, h - 1);
    if (live && Math.random() < dt * 30 * Math.min(1, Math.abs(c.i) * 20 + 0.15)) bubbles.push({ x: x - 7 + Math.random() * 4, y: y + 2, v: 14 + Math.random() * 10, top });
    ctx.fillStyle = 'rgba(230,245,250,0.7)';
    for (let q = bubbles.length - 1; q >= 0; q--) {
      const b = bubbles[q];
      b.y -= b.v * dt;
      if (b.y < b.top + 2) { bubbles.splice(q, 1); continue; }
      ctx.beginPath(); ctx.arc(b.x, b.y, 1.2, 0, 6.2832); ctx.fill();
    }
  }

  function resistor(x, y, c, col) {
    const len = Math.min(44, 12 + 12 * Math.log10(1 + c.rline)), n = Math.round(len / 5);
    ctx.clearRect(x - len / 2, y - 4, len, 8);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.lineJoin = 'miter';
    ctx.beginPath(); ctx.moveTo(x - len / 2, y);
    for (let q = 0; q < n; q++) ctx.lineTo(x - len / 2 + (q + 0.5) * len / n, y + (q % 2 ? 7 : -7));
    ctx.lineTo(x + len / 2, y); ctx.stroke();
  }

  function key(x, y, c, k, col, t) {
    const down = c.keyDown, a = down ? 0 : -0.5;
    ctx.fillStyle = '#d8b25a';
    ctx.beginPath(); ctx.arc(x - 16, y, 3.5, 0, 6.2832); ctx.arc(x + 16, y, 3.5, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#e6c878'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 16 + 32 * Math.cos(a), y + 32 * Math.sin(a)); ctx.stroke();
    ctx.fillStyle = '#2a1a10'; ctx.strokeStyle = '#e6c878'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x - 16 + 26 * Math.cos(a), y + 26 * Math.sin(a) - 7, 6, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.lineCap = 'butt';
    keycap(x, y + 19, t, S.nudge === 'key');
  }

  function lamp(x, y, c, k, t, dt) {
    const g = S.goal, mine = (g.def.type === 'lamp' || g.def.type === 'flash') && (g.def.circuit ?? 0) === k;
    const ref = g.def.watts ?? 0.03, now = Math.min(1.3, Math.sqrt(c.power / ref));
    glow[k] = Math.max(now, glow[k] * Math.exp(-dt / 0.12));
    const b = glow[k], cy = y - 16, r = 13;
    if (b > 0.02) {
      const gr = ctx.createRadialGradient(x, cy, 2, x, cy, 20 + 45 * b);
      gr.addColorStop(0, `rgba(255,236,170,${Math.min(1, b)})`); gr.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, cy, 20 + 45 * b, 0, 6.2832); ctx.fill();
    }
    ctx.fillStyle = `rgba(${90 + 165 * Math.min(1, b) | 0},${80 + 150 * Math.min(1, b) | 0},${60 + 80 * Math.min(1, b) | 0},0.9)`;
    ctx.strokeStyle = 'rgba(230,235,240,0.75)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, cy, r, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = b > 0.3 ? '#fff' : '#8a7a60'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x - 4, cy); ctx.lineTo(x - 2, cy - 4); ctx.lineTo(x, cy); ctx.lineTo(x + 2, cy - 4); ctx.lineTo(x + 4, cy); ctx.lineTo(x + 5, y); ctx.stroke();
    if (!mine) return;
    if (g.def.type === 'lamp') {
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(120,255,160,0.3)';
      ctx.beginPath(); ctx.arc(x, cy, r + 8, 0, 6.2832); ctx.stroke();
      ctx.strokeStyle = 'rgba(150,255,180,1)';
      ctx.beginPath(); ctx.arc(x, cy, r + 8, -Math.PI / 2, -Math.PI / 2 + 6.2832 * (g.done ? 1 : g.progress)); ctx.stroke();
    } else {
      for (let q = 0; q < g.def.count; q++) {
        ctx.fillStyle = q < g.flashes || g.done ? 'rgba(150,255,180,1)' : 'rgba(120,255,160,0.25)';
        ctx.beginPath(); ctx.arc(x + 26 + q * 13, cy, 4.5, 0, 6.2832); ctx.fill();
      }
    }
  }

  function crank(x, y, b, t) {
    const r = 20, a = -b.theta;
    ctx.strokeStyle = '#a8894e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.stroke();
    ctx.strokeStyle = '#e6c878'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#e0483a'; ctx.beginPath(); ctx.arc(x + r * Math.cos(a), y + r * Math.sin(a), 5, 0, 6.2832); ctx.fill();
    keycap(x + 58, y, t, S.nudge === 'key');
  }

  return { draw, resize, hit };
}
