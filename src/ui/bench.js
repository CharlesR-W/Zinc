// Everything drawn on top of the filings: iron, wire, end connections,
// field arrows, needles and rotors, dials and target arcs, the paint cursor.
// Physical axes are y-up; the canvas is y-down, so angles are negated.

export const COLORS = ['#5fd08f', '#63a8f0', '#e6b84c'];
// the two directions of wire differ in lightness, so they read apart even when small
export const COPPER_UP = '#f0b06a', COPPER_DOWN = '#5c3216';
const COPPER = COPPER_UP, COPPER_DARK = COPPER_DOWN;
const FIELD = '#ffd682';
// how strongly iron is carrying flux, 0..1 (log scale from 0.2 mT to 50 mT)
const flux = (m) => Math.max(0, Math.min(1, (Math.log10(m + 1e-12) + 3.7) / 2.4));

export function createBench(canvas, S) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, sc = 1;                  // css px, px per metre
  const phase = [0, 0, 0];                   // marching-dash offsets per circuit
  let lastT = 0;

  function resize() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const X = (x) => x * sc, Y = (y) => H - y * sc;

  function cellAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect(), g = S.world.grid;
    return [Math.floor((clientX - r.left) / r.width * g.cols), Math.floor((r.bottom - clientY) / r.height * g.rows)];
  }

  function draw(t) {
    const w = S.world, g = w.grid, dt = Math.min(0.1, t - lastT);
    lastT = t;
    sc = W / (g.cols * g.h);
    const cs = g.h * sc;                     // one cell in px
    ctx.clearRect(0, 0, W, H);

    // where painting is not allowed
    if (S.level.zones) {
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      for (const [i0, j0, i1, j1] of S.level.zones) ctx.rect(i0 * cs, H - (j1 + 1) * cs, (i1 - i0 + 1) * cs, (j1 - j0 + 1) * cs);
      ctx.fillStyle = 'rgba(8,5,3,0.2)';
      ctx.fill('evenodd');
      ctx.fillStyle = 'rgba(255,236,200,0.07)';
      for (const [i0, j0, i1, j1] of S.level.zones) ctx.fillRect(i0 * cs, H - (j1 + 1) * cs, (i1 - i0 + 1) * cs, (j1 - j0 + 1) * cs);
      const wake = Math.max(0, 1 - (t - S.levelT) / 2.2) * (0.5 + 0.5 * Math.cos((t - S.levelT) * 9)), no = Math.max(0, 1 - (t - S.deny) / 0.6);
      const em = Math.max(wake, no);
      if (em > 0.01) { ctx.fillStyle = `rgba(255,236,200,${0.16 * em})`; for (const [i0, j0, i1, j1] of S.level.zones) ctx.fillRect(i0 * cs, H - (j1 + 1) * cs, (i1 - i0 + 1) * cs, (j1 - j0 + 1) * cs); }
      ctx.strokeStyle = `rgba(255,240,210,${0.45 + 0.55 * em})`;
      ctx.lineWidth = 1 + 2 * em; ctx.setLineDash([5, 5]);
      for (const [i0, j0, i1, j1] of S.level.zones) ctx.strokeRect(i0 * cs + 0.5, H - (j1 + 1) * cs + 0.5, (i1 - i0 + 1) * cs - 1, (j1 - j0 + 1) * cs - 1);
      ctx.setLineDash([]);
    }

    arrows(t, cs);

    // iron
    const iron = w.iron, C = g.cols;
    for (let j = 0; j < g.rows; j++) for (let i = 0; i < C; i++) {
      if (!iron[i + C * j]) continue;
      const x = i * cs, y = H - (j + 1) * cs;
      const u = 0.8 * flux(Math.hypot(S.bx[i + C * j], S.by[i + C * j])), k = (i + j) & 1 ? 0 : 3;
      ctx.fillStyle = `rgb(${135 + k + 120 * u | 0},${147 + k + 75 * u | 0},${160 + k - 40 * u | 0})`;
      ctx.fillRect(x - 0.3, y - 0.3, cs + 0.6, cs + 0.6);
      ctx.fillStyle = 'rgba(255,255,255,0.33)';
      if (j === g.rows - 1 || !iron[i + C * (j + 1)]) ctx.fillRect(x, y, cs, 1.5);
      if (i === 0 || !iron[i - 1 + C * j]) ctx.fillRect(x, y, 1.5, cs);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      if (j === 0 || !iron[i + C * (j - 1)]) ctx.fillRect(x, y + cs - 1.5, cs, 1.5);
      if (i === C - 1 || !iron[i + 1 + C * j]) ctx.fillRect(x + cs - 1.5, y, 1.5, cs);
    }

    ironArrows(t, cs);

    // end connections of the windings, with dashes marching the way the current goes
    for (const c of w.circuits) {
      const k = c.index, col = COLORS[k], live = Math.abs(c.i) > 1e-5;
      phase[k] += dt * Math.sign(c.i) * 16 * Math.log10(1 + Math.abs(c.i) / 5e-4);
      ctx.strokeStyle = col;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -phase[k];
      for (const l of c.links) {
        const x0 = X(l.x0), y0 = Y(l.y0), x1 = X(l.x1), y1 = Y(l.y1);
        ctx.globalAlpha = live ? 0.75 : 0.4;
        ctx.lineWidth = Math.min(4, 1 + Math.sqrt(l.cells) / 2.2);
        // bow gently; bow right round any dial that would otherwise be crossed
        const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y1 - y0) / len, ny = -(x1 - x0) / len;
        let bow = 0.12 * len;
        for (const b of w.bodies) {
          const bx = X(b.x), by = Y(b.y), R = b.keepout * sc + 26;
          const along = ((bx - x0) * (x1 - x0) + (by - y0) * (y1 - y0)) / len, off = (bx - x0) * nx + (by - y0) * ny;
          if (along > 0 && along < len && Math.abs(off) < R) bow = (off > 0 ? -1 : 1) * 2 * (R + Math.abs(off));
        }
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + x1) / 2 + nx * bow, (y0 + y1) / 2 + ny * bow, x1, y1);
        ctx.stroke();
      }
      for (const l of c.leads) {       // turns with no partner come back around the outside
        const x0 = X(l.x), y0 = Y(l.y);
        const d = [x0, W - x0, y0, H - y0], m = d.indexOf(Math.min(...d));
        const x1 = m === 0 ? 0 : m === 1 ? W : x0, y1 = m === 2 ? 0 : m === 3 ? H : y0;
        ctx.globalAlpha = live ? 0.5 : 0.25;
        ctx.lineWidth = Math.min(3, 1 + Math.sqrt(l.cells) / 3);
        ctx.lineDashOffset = -phase[k] * l.sign;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
    }

    // wire: a copper disc per cell; dot = current toward you, cross = away.
    // While current flows the mark shows the way it actually goes.
    const wire = w.wire, r = cs * 0.44;
    for (let j = 0; j < g.rows; j++) for (let i = 0; i < C; i++) {
      const v = wire[i + C * j];
      if (!v) continue;
      const c = w.circuits[Math.abs(v) - 1], live = Math.abs(c.i) > 1e-5;
      const glow = live ? Math.min(1, 0.35 + 0.3 * Math.log10(1 + Math.abs(c.i) / 1e-3)) : 0;
      const sign = Math.sign(v) * (live && c.i < 0 ? -1 : 1);
      const x = (i + 0.5) * cs, y = H - (j + 0.5) * cs;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
      ctx.fillStyle = sign > 0 ? COPPER : COPPER_DARK;
      ctx.fill();
      ctx.lineWidth = Math.max(1, cs * 0.12);
      ctx.strokeStyle = COLORS[c.index];
      ctx.stroke();
      ctx.strokeStyle = ctx.fillStyle = sign > 0 ? '#2a1608' : (glow ? '#fff6dc' : '#f3d9b8');
      if (glow) { ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = cs * 0.9 * glow; }
      if (sign > 0) { ctx.beginPath(); ctx.arc(x, y, r * 0.36, 0, 6.2832); ctx.fill(); }
      else {
        const q = r * 0.52;
        ctx.lineWidth = Math.max(1, cs * 0.14);
        ctx.beginPath(); ctx.moveTo(x - q, y - q); ctx.lineTo(x + q, y + q); ctx.moveTo(x - q, y + q); ctx.lineTo(x + q, y - q); ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    // a place to start: a ghost of the selected piece inside a pulsing ring
    if (S.hint) {
      const [i, j] = S.hint, p = 0.5 + 0.5 * Math.sin(t * 4), x = (i + 0.5) * cs, y = H - (j + 0.5) * cs;
      ctx.globalAlpha = 0.35 + 0.4 * p;
      ctx.fillStyle = COPPER; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(255,236,190,${0.4 + 0.6 * p})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, cs * (1.3 + 0.9 * p), 0, 6.2832); ctx.stroke();
      // a mouse with its left button lit: click here
      const mx = x + cs * 3.2, my = y + cs * 1.6 + 2 * p;
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(255,236,190,0.9)'; ctx.fillStyle = 'rgba(20,13,8,0.75)';
      ctx.beginPath(); ctx.roundRect(mx, my, 16, 24, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = `rgba(255,236,190,${0.35 + 0.65 * p})`;
      ctx.beginPath(); ctx.moveTo(mx + 8, my); ctx.arcTo(mx, my, mx, my + 8, 8); ctx.lineTo(mx, my + 10); ctx.lineTo(mx + 8, my + 10); ctx.closePath(); ctx.fill();
    }

    for (let b = 0; b < w.bodies.length; b++) body(w.bodies[b], b, t);

    // paint cursor
    if (S.hover) {
      const [i, j] = S.hover, q = i + C * j;
      if (i >= 0 && j >= 0 && i < C && j < g.rows && w.zone[q] && !w.locked[q]) {
        ctx.strokeStyle = S.toolColor ?? '#fff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(i * cs + 0.5, H - (j + 1) * cs + 0.5, cs - 1, cs - 1);
      }
    }

    if (S.rect) {
      const [i0, j0, i1, j1] = S.rect;
      ctx.strokeStyle = S.toolColor ?? '#fff'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      ctx.strokeRect(i0 * cs - 1.5, H - (j1 + 1) * cs - 1.5, (i1 - i0 + 1) * cs + 3, (j1 - j0 + 1) * cs + 3);
      ctx.setLineDash([]);
    }

    if (S.winT != null) {
      const a = (t - S.winT) / 1.2;
      if (a >= 0 && a < 1) {
        ctx.strokeStyle = `rgba(140,255,170,${1 - a})`;
        ctx.lineWidth = 6 * (1 - a) + 1;
        ctx.beginPath(); ctx.arc(S.winX ?? W / 2, S.winY ?? H / 2, 30 + a * W * 0.5, 0, 6.2832); ctx.stroke();
      }
    }
  }

  // Small marching arrowheads: which way the field points (filings cannot say).
  function arrows(t, cs) {
    const w = S.world, g = w.grid, step = 6, bx = S.bx, by = S.by;
    ctx.lineWidth = Math.max(1.2, Math.min(2, cs * 0.19)); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let j = 3; j < g.rows; j += step) for (let i = 3; i < g.cols; i += step) {
      const q = i + g.cols * j;
      if (w.iron[q] || w.wire[q]) continue;
      const x = bx[q], y = by[q], m = Math.hypot(x, y);
      if (!(m > 2e-6)) continue;
      const a = Math.min(1, 0.35 + (Math.log10(m) + 5.7) / 2.5);
      const f = (t * 0.45 + ((i * 7 + j * 13) % 10) / 10) % 1;
      const ux = x / m, uy = -y / m, d = (f - 0.5) * step * cs * 0.7;
      const px = (i + 0.5) * cs + ux * d, py = H - (j + 0.5) * cs + uy * d, s = Math.max(2.4, Math.min(4.5, cs * 0.42));
      ctx.strokeStyle = `rgba(255,214,130,${0.9 * a * Math.sin(Math.PI * f)})`;
      ctx.beginPath();
      ctx.moveTo(px - s * ux - s * 0.8 * uy, py - s * uy + s * 0.8 * ux);
      ctx.lineTo(px + s * ux, py + s * uy);
      ctx.lineTo(px - s * ux + s * 0.8 * uy, py - s * uy - s * 0.8 * ux);
      ctx.stroke();
    }
  }

  // The same arrowheads inside iron, dark on the glowing metal: flux carried round a core.
  function ironArrows(t, cs) {
    const w = S.world, g = w.grid, bx = S.bx, by = S.by;
    ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let j = 1; j < g.rows; j += 3) for (let i = 1; i < g.cols; i += 3) {
      const q = i + g.cols * j;
      if (!w.iron[q]) continue;
      const x = bx[q], y = by[q], m = Math.hypot(x, y), u = flux(m);
      if (u < 0.12) continue;
      const f = (t * 0.9 + ((i * 7 + j * 13) % 10) / 10) % 1;
      const ux = x / m, uy = -y / m, d = (f - 0.5) * 3 * cs * 0.9;
      const px = (i + 0.5) * cs + ux * d, py = H - (j + 0.5) * cs + uy * d, s = 3.4;
      ctx.strokeStyle = `rgba(52,26,6,${Math.min(1, 1.4 * u) * Math.sin(Math.PI * f)})`;
      ctx.beginPath();
      ctx.moveTo(px - s * ux - s * 0.8 * uy, py - s * uy + s * 0.8 * ux);
      ctx.lineTo(px + s * ux, py + s * uy);
      ctx.lineTo(px - s * ux + s * 0.8 * uy, py - s * uy - s * 0.8 * ux);
      ctx.stroke();
    }
  }

  function arrow(x0, y0, x1, y1, col) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 3) return;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len, hd = Math.min(8, len * 0.6);
    for (const [lw, c] of [[5.5, 'rgba(20,12,6,0.85)'], [2.6, col]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.moveTo(x1 - hd * ux - hd * 0.6 * uy, y1 - hd * uy + hd * 0.6 * ux); ctx.lineTo(x1, y1); ctx.lineTo(x1 - hd * ux + hd * 0.6 * uy, y1 - hd * uy - hd * 0.6 * ux);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  // Two pulls on the needle, laid tip to tail: Earth's field (the colour of the
  // field arrows) and whatever the wire and iron add (the colour of the wire).
  // The needle lies along their sum.
  function pulls(b, cx, cy, R) {
    const w = S.world, e = w.earth, be = Math.hypot(e[0], e[1]);
    if (!be) return;
    let bx = 0, by = 0;
    const L = b.def.len / 2, c = Math.cos(b.theta), s = Math.sin(b.theta);
    for (const u of [-0.7, -0.35, 0, 0.35, 0.7]) { const p = w.probe(b.x + u * L * c, b.y + u * L * s, b); bx += p[0] / 5; by += p[1] / 5; }
    const k = Math.min(0.5 * R / be, 1.5 * R / Math.hypot(bx, by));
    const x1 = cx + k * e[0], y1 = cy - k * e[1], x2 = cx + k * bx, y2 = cy - k * by;
    let lead = 0;
    for (const q of w.circuits) if (Math.abs(q.i) > Math.abs(w.circuits[lead].i)) lead = q.index;
    arrow(cx, cy, x1, y1, FIELD);
    if (Math.hypot(bx - e[0], by - e[1]) > 0.05 * be) arrow(x1, y1, x2, y2, COLORS[lead] ?? '#fff');
  }

  function body(b, index, t) {
    const w = S.world, cx = X(b.x), cy = Y(b.y), R = b.keepout * sc, goal = S.goal;
    // dial face
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832);
    ctx.fillStyle = 'rgba(18,12,8,0.62)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#a8894e'; ctx.stroke();
    if (b.kind === 'needle') {
      ctx.strokeStyle = 'rgba(230,210,170,0.5)'; ctx.lineWidth = 1;
      for (let k = 0; k < 24; k++) {
        const a = -(w.rest + k * Math.PI / 12), r0 = R - (k % 6 === 0 ? 7 : 4);
        ctx.beginPath(); ctx.moveTo(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a)); ctx.lineTo(cx + (R - 1) * Math.cos(a), cy + (R - 1) * Math.sin(a)); ctx.stroke();
      }
      const gd = goal.def;
      if (gd.type === 'hold' && (gd.body ?? 0) === index) {
        const a0 = -(w.rest + gd.max * Math.PI / 180), a1 = -(w.rest + gd.min * Math.PI / 180);
        const on = goal.inside, pulse = 0.5 + 0.5 * Math.sin(t * 3);
        // the target: a band outside the dial, bright when the needle is in it
        ctx.lineCap = 'butt';
        if (!goal.done) {
          ctx.lineWidth = 22; ctx.strokeStyle = `rgba(110,255,160,${on ? 0.22 : 0.08 + 0.10 * pulse})`;
          ctx.beginPath(); ctx.arc(cx, cy, R + 11, a0 - 0.03, a1 + 0.03); ctx.stroke();
        }
        ctx.lineWidth = 12;
        ctx.strokeStyle = goal.done ? 'rgba(130,255,170,1)' : on ? 'rgba(120,255,160,0.55)' : `rgba(120,255,160,${0.5 + 0.25 * pulse})`;
        ctx.beginPath(); ctx.arc(cx, cy, R + 9, a0, a1); ctx.stroke();
        if (!goal.done && goal.progress > 0) {
          ctx.strokeStyle = '#eafff0';
          ctx.beginPath(); ctx.arc(cx, cy, R + 9, a0, a0 + (a1 - a0) * goal.progress); ctx.stroke();
        }
        // a pointer line from the pivot through the middle of the band
        const am = (a0 + a1) / 2;
        ctx.strokeStyle = 'rgba(120,255,160,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(am), cy + R * Math.sin(am)); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (S.ghost && S.ghost.index === index && t - S.ghost.t < 6) needle(cx, cy, b, S.ghost.theta, 0.22 * (1 - (t - S.ghost.t) / 6));
      needle(cx, cy, b, b.theta, 1);
      pulls(b, cx, cy, R);
    } else {
      // rotor: a bar magnet on a crank
      const L = b.def.len * sc, Wd = b.def.wid * sc;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-b.theta);
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6;
      ctx.fillStyle = '#d2463a'; ctx.fillRect(0, -Wd / 2, L / 2, Wd);
      ctx.fillStyle = '#4d6f96'; ctx.fillRect(-L / 2, -Wd / 2, L / 2, Wd);
      ctx.shadowBlur = 0;
      ctx.restore();
      ctx.fillStyle = '#d8b25a'; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, 6.2832); ctx.fill();
    }
  }

  function needle(cx, cy, b, theta, alpha) {
    const L = b.def.len * sc / 2, Wd = Math.max(b.def.wid * sc, 9) / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-theta); ctx.globalAlpha = alpha;
    if (alpha === 1) { ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2; }
    ctx.fillStyle = '#e0483a';
    ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(0, -Wd); ctx.lineTo(0, Wd); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dfe4ea';
    ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(0, -Wd); ctx.lineTo(0, Wd); ctx.closePath(); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#d8b25a'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  return { draw, resize, cellAt, toPx: (x, y) => [X(x), Y(y)] };
}
