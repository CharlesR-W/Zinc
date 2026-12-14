// Small synthesised sounds: no assets. Everything is quiet and short.
// The audio context can only start after a user gesture, so call wake() from one.

export function createSound(muted = false) {
  let ac = null, out = null, lastPaint = 0;
  function wake() {
    if (muted) return;
    try {
      if (!ac) { ac = new AudioContext(); out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination); }
      if (ac.state === 'suspended') ac.resume();
    } catch { ac = null; }
  }
  // one decaying tone: frequency glides f0 -> f1 over `dur` seconds
  function tone(f0, f1, dur, gain, type = 'sine', delay = 0) {
    if (muted || !ac || ac.state !== 'running') return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    wake,
    get muted() { return muted; },
    setMuted(m) { muted = m; if (!m) wake(); },
    key(down) { tone(down ? 190 : 260, down ? 90 : 150, 0.07, 0.5, 'triangle'); },
    paint(kind) {
      const now = performance.now();
      if (now - lastPaint < 45) return;
      lastPaint = now;
      if (kind === 'iron') tone(240, 170, 0.05, 0.22, 'triangle');
      else if (kind === 'wire') tone(880, 700, 0.035, 0.12);
      else tone(330, 200, 0.05, 0.1);
    },
    deny() { tone(150, 110, 0.09, 0.2, 'triangle'); },
    flash() { tone(1320, 1250, 0.18, 0.16); },
    win() { tone(660, 660, 0.5, 0.2); tone(990, 990, 0.7, 0.2, 'sine', 0.13); tone(1320, 1320, 0.9, 0.14, 'sine', 0.26); },
  };
}
