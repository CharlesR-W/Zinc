// Runs a page of the game in headless Chromium in real time (dev/shot.sh uses
// virtual time, where frame rates mean nothing) and prints its console until a
// line containing "SELFTEST end", or 40 s.
//   node dev/realtime.mjs "selftest=perf"
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = process.env.ZINC_URL ?? 'http://zinc-2206d5.localhost:8771';
const prof = mkdtempSync(join(tmpdir(), 'zinc-'));
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn('/usr/bin/chromium', ['--headless=new', `--user-data-dir=${prof}`, '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling',
  `--window-size=${process.env.ZINC_SIZE ?? '1400,900'}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
process.stdout.on('error', () => {});
const stop = (code) => { chrome.kill(); setTimeout(() => { rmSync(prof, { recursive: true, force: true }); process.exit(code); }, 300); };
setTimeout(() => { console.log('timed out'); stop(1); }, 40000);

let page = null;
for (let k = 0; k < 50 && !page; k++) {
  await new Promise((r) => setTimeout(r, 200));
  try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++id, method, params }));
// without focus emulation headless marks the page hidden after a few seconds and stops its frames
ws.onopen = () => { send('Runtime.enable'); send('Page.enable'); send('Emulation.setFocusEmulationEnabled', { enabled: true }); send('Page.bringToFront'); send('Page.navigate', { url: `${base}/index.html?${process.argv[2] ?? ''}` }); };
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  if (d.method !== 'Runtime.consoleAPICalled') return;
  const line = d.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
  console.log(line);
  if (line.includes('SELFTEST end')) stop(0);
};
