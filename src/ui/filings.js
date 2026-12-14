// Iron filings on a walnut bench: a live picture of a 2-D magnetic field.
//
//   const f = createFilings(canvas);
//   f.setField(bx, by, cols, rows);   // tesla, cell centres, row 0 = bottom
//   f.render(timeSeconds);
//
// Method: line-integral convolution of a noise texture that is fixed to the
// bench, so a static field gives a perfectly still picture. Three passes:
//   wood  (on resize)        procedural walnut baked into a texture
//   lic   (on field change)  coverage + tone of the filings, capped resolution
//   blit  (every render)     wood + shadow + filings
//
// The field is compressed on the CPU to  dir * m,  m = log(1+|B|/ref) /
// log(1+max/ref) in 0..1, and uploaded as RG16F (linearly filterable in
// WebGL2), so directions stay smooth across five decades of magnitude.

export const FIELD_REF = 1e-5; // tesla: below this the response is linear
export const FIELD_MAX = 0.5; // tesla: maps to m = 1

const WOOD_CSS = '#2a1b12';
const NOISE_SIZE = 1024;

const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Walnut: grain runs along x. Units are CSS pixels.
const WOOD_FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize;
in vec2 vUv;
out vec4 o;
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.7; a *= 0.5; }
  return s / 0.9375;
}
void main() {
  vec2 p = vUv * uSize;
  float y = p.y + 70.0 * fbm(p * vec2(0.0010, 0.0035));
  float figure = fbm(vec2(p.x * 0.0016, y * 0.011));
  float streak = fbm(vec2(p.x * 0.005, y * 0.16) + 40.0);
  float fine = vnoise(vec2(p.x * 0.03, y * 0.9) + 90.0);
  float pore = smoothstep(0.84, 0.98, vnoise(vec2(p.x * 0.05, y * 1.7) + 7.0));
  vec3 c = mix(vec3(0.150, 0.092, 0.058), vec3(0.192, 0.120, 0.076), smoothstep(0.2, 0.8, figure));
  c *= 0.95 + 0.10 * streak;
  c *= 0.975 + 0.05 * fine;
  c *= 1.0 - 0.16 * pore;
  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.28 * dot(q, q);
  o = vec4(c, 1.0);
}`;

// Filings: coverage in R, tone in G. Positions are in "grain" units (one noise
// texel); uBench is the bench size in those units.
const LIC_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform sampler2D uNoise;
uniform vec2 uBench;
in vec2 vUv;
out vec4 o;
// Each way along the field: NF short steps (the single chains need about one
// sample per grain), then long steps that only feed the coarse ridges.
const int N = 15;
const int NF = 7;
const float HF = 1.15;
const float HC = 2.4;
const float LMAX = float(NF) * HF + float(N - NF) * HC;
const float INV_NOISE = ${(1 / NOISE_SIZE).toFixed(10)};

void main() {
  vec2 inv = 1.0 / uBench;
  vec2 p0 = vUv * uBench;
  vec2 f0 = texture(uField, vUv).xy;
  float m = length(f0);
  vec2 d0 = f0 / max(m, 1e-5);

  // Chain length grows with field strength: specks -> fibres -> lines.
  float k = smoothstep(0.085, 0.21, m);
  float L = mix(2.4, LMAX, k);               // lines of force
  float Lf = min(L, float(NF) * HF + 0.6);   // single chains of filings
  float invL2 = 1.0 / (L * L), invLf2 = 1.0 / (Lf * Lf);

  vec3 n0 = texture(uNoise, p0 * INV_NOISE).rgb - 0.5;
  float sf = n0.r, sc = n0.g * HF, wf2 = 1.0, wc2 = HF * HF;
  for (int side = 0; side < 2; side++) {
    float sgn = side == 0 ? 1.0 : -1.0;
    vec2 p = p0;
    vec2 d = d0 * sgn;
    float s = 0.0;
    for (int i = 1; i <= N; i++) {
      float h = i <= NF ? HF : HC;
      s += h;
      if (s >= L) break;
      p += d * h;
      vec2 f = texture(uField, p * inv).xy;
      d = f * (sgn / max(length(f), 1e-5));
      float wf = max(0.0, 1.0 - s * s * invLf2);
      float wc = (1.0 - s * s * invL2) * h;
      vec2 n = texture(uNoise, p * INV_NOISE).rg - 0.5;
      sf += wf * n.r;
      sc += wc * n.g;
      wf2 += wf * wf;
      wc2 += wc * wc;
    }
  }
  float zf = sf * inversesqrt(wf2) * 4.6;   // fine grain, about unit variance
  float zc = sc * inversesqrt(wc2) * 2.6;   // coarse ridges: the "lines of force"
  float grain = n0.b * 3.46;                // single particles

  // Uneven sprinkling, a few hundred pixels across.
  float sprinkle = texture(uNoise, p0 * INV_NOISE * 0.017 + 0.37).g - 0.5;

  float dense = smoothstep(0.30, 0.75, m);
  float Tf = mix(2.0, 0.1, k) - 0.6 * dense - 0.6 * sprinkle * (1.0 - k);
  float fibre = smoothstep(Tf, Tf + 0.7, zf + 0.3 * grain);
  float Tc = mix(-0.1, -1.3, dense);
  float line = mix(1.0, smoothstep(Tc, Tc + 0.7, zc), smoothstep(0.10, 0.22, m));
  float cov = fibre * line;
  float tone = clamp(0.55 + 0.25 * (zf - Tf) + 0.4 * n0.b, 0.0, 1.0);
  o = vec4(cov, tone, m, 1.0);
}`;

const BLIT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uWood;
uniform sampler2D uLic;
uniform vec2 uShadow;
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = texture(uWood, vUv).rgb;
  vec4 l = texture(uLic, vUv);
  float sh = texture(uLic, vUv + uShadow).r;
  float sh2 = texture(uLic, vUv + uShadow * 2.2).r;
  float dust = smoothstep(0.08, 0.7, l.b);
  c *= 1.0 - 0.10 * dust;
  c *= 1.0 - 0.34 * sh - 0.14 * sh2;
  vec3 iron = mix(vec3(0.29, 0.28, 0.265), vec3(0.62, 0.605, 0.57), l.g);
  c = mix(c, iron, l.r * 0.82);
  o = vec4(c, 1.0);
}`;

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Wrapping box blur along one axis (running sum).
function boxBlur(src, dst, size, r, vertical) {
  const stride = vertical ? size : 1;
  const line = vertical ? 1 : size;
  const k = 1 / (2 * r + 1);
  const mask = size - 1;
  for (let a = 0; a < size; a++) {
    const base = a * line;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += src[base + (i & mask) * stride];
    for (let i = 0; i < size; i++) {
      dst[base + i * stride] = sum * k;
      sum += src[base + ((i + r + 1) & mask) * stride] - src[base + ((i - r) & mask) * stride];
    }
  }
}

// R: white. G: band-pass, wavelength about 6 texels, +-2.5 sigma over 0..1.
// B: second white. Tileable, deterministic.
function makeNoise(size) {
  const n = size * size;
  const rnd = mulberry32(0x21ac1820);
  const out = new Uint8Array(n * 4);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i * 4] = (rnd() * 256) | 0;
    out[i * 4 + 2] = (rnd() * 256) | 0;
    a[i] = rnd();
  }
  boxBlur(a, b, size, 1, false);
  boxBlur(b, a, size, 1, true);
  boxBlur(a, b, size, 3, false);
  boxBlur(b, c, size, 3, true);
  let s2 = 0;
  for (let i = 0; i < n; i++) {
    const v = a[i] - c[i];
    a[i] = v;
    s2 += v * v;
  }
  const scale = 255 / (5 * Math.sqrt(s2 / n));
  for (let i = 0; i < n; i++) {
    const v = 127.5 + a[i] * scale;
    out[i * 4 + 1] = v < 0 ? 0 : v > 255 ? 255 : v;
    out[i * 4 + 3] = 255;
  }
  return out;
}

function createFallback(canvas) {
  const ctx = canvas.getContext('2d');
  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth || canvas.width));
    const h = Math.max(1, Math.round(canvas.clientHeight || canvas.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  resize();
  return {
    webgl: false,
    setField() {},
    render() {
      if (!ctx) return;
      ctx.fillStyle = WOOD_CSS;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    },
    resize,
    dispose() {},
  };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} [opts]
 * @param {number} [opts.maxPixelRatio=2]   cap on devicePixelRatio for the canvas
 * @param {number} [opts.maxLicPixels=1.3e6] cap on the filings buffer (the costly pass)
 * @param {number} [opts.grain=1.3]        size of one filing grain in CSS px at 1300 px width
 * @param {number} [opts.settle=0.07]       seconds for filings to follow a field change (0 = instant)
 */
export function createFilings(canvas, opts = {}) {
  const maxPixelRatio = opts.maxPixelRatio ?? 2;
  const maxLicPixels = opts.maxLicPixels ?? 1.3e6;
  const grainBase = opts.grain ?? 1.3;
  const settle = opts.settle ?? 0.07;

  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return createFallback(canvas);

  let res = null; // GL objects; null while the context is lost
  let cols = 0;
  let rows = 0;
  let target = null; // encoded field the filings are heading for
  let shown = null; // encoded field currently drawn
  let settled = true;
  let fieldDirty = false;
  let licDirty = true;
  let sizeDirty = true;
  let lastTime = NaN;
  let cssW = 1;
  let cssH = 1;
  let licW = 1;
  let licH = 1;
  let disposed = false;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error('filings shader: ' + gl.getShaderInfoLog(s));
    }
    return s;
  }

  function program(frag, uniforms) {
    const p = gl.createProgram();
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('filings program: ' + gl.getProgramInfoLog(p));
    }
    const u = {};
    for (const name of uniforms) u[name] = gl.getUniformLocation(p, name);
    return { p, u };
  }

  function texture(filter, wrap) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }

  function init() {
    const r = {
      wood: program(WOOD_FRAG, ['uSize']),
      lic: program(LIC_FRAG, ['uField', 'uNoise', 'uBench']),
      blit: program(BLIT_FRAG, ['uWood', 'uLic', 'uShadow']),
      vao: gl.createVertexArray(),
      fbo: gl.createFramebuffer(),
    };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    r.noiseTex = texture(gl.LINEAR, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeNoise(NOISE_SIZE));
    r.fieldTex = texture(gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2));
    r.woodTex = texture(gl.LINEAR, gl.CLAMP_TO_EDGE);
    r.licTex = texture(gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    res = r;
    sizeDirty = true;
    fieldDirty = shown !== null;
    licDirty = true;
  }

  function draw(prog, w, h, toTexture) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, toTexture ? res.fbo : null);
    if (toTexture) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, toTexture, 0);
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.p);
    gl.bindVertexArray(res.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function bind(unit, tex, loc) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc, unit);
  }

  function applySize() {
    sizeDirty = false;
    cssW = Math.max(1, canvas.clientWidth || canvas.width);
    cssH = Math.max(1, canvas.clientHeight || canvas.height);
    const dpr = Math.min(globalThis.devicePixelRatio || 1, maxPixelRatio);
    const maxTex = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
    const w = Math.max(1, Math.min(maxTex, Math.round(cssW * dpr)));
    const h = Math.max(1, Math.min(maxTex, Math.round(cssH * dpr)));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const s = Math.min(1, Math.sqrt(maxLicPixels / (w * h)));
    licW = Math.max(1, Math.round(w * s));
    licH = Math.max(1, Math.round(h * s));

    gl.bindTexture(gl.TEXTURE_2D, res.licTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, licW, licH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindTexture(gl.TEXTURE_2D, res.woodTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    gl.useProgram(res.wood.p);
    gl.uniform2f(res.wood.u.uSize, cssW, cssH);
    draw(res.wood, w, h, res.woodTex);
    licDirty = true;
  }

  // Move the drawn field towards the target; returns true if it changed.
  function advance(time) {
    if (!target) return false;
    let dt = time - lastTime;
    lastTime = time;
    if (settled) return false;
    const n = target.length;
    if (!(dt > 0) || settle <= 0 || !shown || shown.length !== n) {
      if (!shown || shown.length !== n) shown = new Float32Array(n);
      shown.set(target);
      settled = true;
      return true;
    }
    const a = 1 - Math.exp(-Math.min(dt, 0.25) / settle);
    let worst = 0;
    for (let i = 0; i < n; i++) {
      const d = target[i] - shown[i];
      shown[i] += d * a;
      const r = Math.abs(d) * (1 - a);
      if (r > worst) worst = r;
    }
    if (worst < 2e-3) {
      shown.set(target);
      settled = true;
    }
    return true;
  }

  function setField(bx, by, c, r) {
    const n = c * r;
    if (!target || target.length !== 2 * n || c !== cols) {
      target = new Float32Array(2 * n);
      shown = null;
      cols = c;
      rows = r;
    }
    const k = 1 / Math.log1p(FIELD_MAX / FIELD_REF);
    const invRef = 1 / FIELD_REF;
    let changed = false;
    for (let i = 0; i < n; i++) {
      const x = bx[i];
      const y = by[i];
      const mag = Math.sqrt(x * x + y * y);
      let ex = 0;
      let ey = 0;
      if (mag > 0 && mag < Infinity) {
        const s = Math.min(1, Math.log1p(mag * invRef) * k) / mag;
        ex = x * s;
        ey = y * s;
      }
      if (ex !== target[2 * i] || ey !== target[2 * i + 1]) {
        target[2 * i] = ex;
        target[2 * i + 1] = ey;
        changed = true;
      }
    }
    if (changed || !shown) settled = false;
  }

  function render(timeSeconds) {
    if (disposed || !res) return;
    if (sizeDirty) applySize();
    if (advance(typeof timeSeconds === 'number' ? timeSeconds : NaN)) fieldDirty = true;

    if (fieldDirty && shown) {
      fieldDirty = false;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, res.fieldTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, cols, rows, 0, gl.RG, gl.FLOAT, shown);
      licDirty = true;
    }
    if (licDirty) {
      licDirty = false;
      const grain = grainBase * Math.min(1.5, Math.max(0.8, cssW / 1300));
      gl.useProgram(res.lic.p);
      bind(0, res.fieldTex, res.lic.u.uField);
      bind(1, res.noiseTex, res.lic.u.uNoise);
      gl.uniform2f(res.lic.u.uBench, cssW / grain, cssH / grain);
      draw(res.lic, licW, licH, res.licTex);
    }
    gl.useProgram(res.blit.p);
    bind(0, res.woodTex, res.blit.u.uWood);
    bind(1, res.licTex, res.blit.u.uLic);
    // Light from the upper left: the shadow of a filing falls down-right.
    gl.uniform2f(res.blit.u.uShadow, -1.1 / cssW, 1.1 / cssH);
    draw(res.blit, canvas.width, canvas.height, null);
  }

  function resize() {
    sizeDirty = true;
  }

  const onLost = (e) => {
    e.preventDefault();
    res = null;
  };
  const onRestored = () => {
    if (!disposed) init();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  if (observer) observer.observe(canvas);

  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    if (observer) observer.disconnect();
    if (res) {
      for (const t of [res.noiseTex, res.fieldTex, res.woodTex, res.licTex]) gl.deleteTexture(t);
      for (const pr of [res.wood, res.lic, res.blit]) gl.deleteProgram(pr.p);
      gl.deleteFramebuffer(res.fbo);
      gl.deleteVertexArray(res.vao);
      res = null;
    }
  }

  try {
    init();
  } catch (err) {
    console.error(err);
    dispose();
    // The canvas already has a WebGL context, so a 2-D one is not available:
    // show the wood colour through CSS instead.
    canvas.style.background = WOOD_CSS;
    return { webgl: false, setField() {}, render() {}, resize() {}, dispose() {} };
  }

  return { webgl: true, setField, render, resize, dispose };
}
