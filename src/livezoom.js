'use strict';
// Starts and talks to livezoom.ps1 (the Windows magnifier). The process stays for ten minutes after the zoom ends, so that
// zooming again is immediate; when MultiBoard ends, for whatever reason, it ends too and the screen is back to normal.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const script = path.join(__dirname, 'livezoom.ps1').replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
const args = (cache) => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Cache', cache];

let proc = null, lastCache = '', idle = null, answer = null, wanted = false, running = false, onEnd = () => {}, onView = () => {};

function write(line) { try { proc.stdin.write(line + '\n'); } catch { /* it has gone */ } }
function start(cache) {
  if (proc) return;
  const me = (proc = spawn('powershell.exe', args(cache), { windowsHide: true }));
  let buf = '';
  me.stdin.on('error', () => { /* it has gone */ });
  me.stdout.setEncoding('utf8');
  me.stdout.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) {
      if (proc !== me) continue;
      const line = buf.slice(0, i).trim();
      if (line === 'on') { running = wanted; if (answer) answer(true); }
      else if (line.startsWith('view ')) { if (wanted) { const [x, y, width, height] = line.split(' ').slice(1).map(Number); onView({ x, y, width, height }); } }
      else if (line.startsWith('fail')) { if (answer) answer(false); else gone(); }
    }
  });
  me.stderr.resume();
  me.on('error', () => { if (proc === me) { proc = null; if (answer) answer(false); else gone(); } });
  me.on('close', () => { if (proc === me) { proc = null; if (answer) answer(false); else gone(); } });
}
// it ended while the screen was enlarged: a new one puts the screen back to be sure, and the window is told
function gone() {
  if (!running) return;
  running = false; onEnd();
  if (lastCache) on(lastCache, { level: 1 }).then(() => { off(false); });
}

// -> true when Windows is magnifying, false when it cannot
function on(cache, o) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  if (answer) answer(false);
  clearTimeout(idle);
  wanted = true; lastCache = cache;
  start(cache);
  return new Promise((res) => {
    const timer = setTimeout(() => { quit(); answer = null; res(false); }, 15000);
    answer = (ok) => { clearTimeout(timer); answer = null; res(ok); };
    write(`go ${o.level} ${o.animate ? 1 : 0} ${o.smooth ? 1 : 0} ${o.fixed ? 1 : 0}`);
  });
}
const level = (n) => { if (proc) write(`set ${n}`); };
const fix = (yes) => { if (proc) write(`fix ${yes ? 1 : 0}`); }; // hold the picture still, or follow the pointer again
function off(animate) {
  wanted = running = false;
  if (answer) answer(false);
  if (!proc) return;
  write(`off ${animate ? 1 : 0}`);
  clearTimeout(idle); idle = setTimeout(quit, 600000);
}
function quit() {
  clearTimeout(idle); wanted = running = false;
  const me = proc; proc = null;
  if (!me) return;
  try { me.stdin.end('quit\n'); } catch { /* it has gone */ } // it puts the screen back before it ends
}
// compile once ahead of time, so that the first zoom does not have to wait for it
function prepare(cache) {
  if (process.platform !== 'win32') return;
  fs.readdir(cache, (err, l) => {
    if (!err && l.some((f) => /^livezoom-\w+\.dll$/.test(f)) || proc) return;
    const p = spawn('powershell.exe', [...args(cache), '-BuildOnly'], { windowsHide: true, stdio: 'ignore' });
    p.on('error', () => { /* it will be compiled when it is needed */ });
  });
}
module.exports = { on, level, fix, off, quit, prepare, onEnd: (fn) => { onEnd = fn; }, onView: (fn) => { onView = fn; } };
