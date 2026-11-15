'use strict';
// Talks to helper.ps1, a long-running PowerShell process (Windows only). It is started the
// first time something needs it and stopped again after a minute of silence, so it costs
// no memory while you are not using window capture, scrolling capture or DemoType.
const { spawn } = require('child_process');
const path = require('path');

// scripts must live outside the .asar archive to be run by PowerShell
const scriptPath = (name) => path.join(__dirname, name).replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

let proc = null;
let buf = '';
let seq = 0;
let idle = null;
const pending = new Map();

function stop() {
  clearTimeout(idle);
  if (proc) {
    try { proc.stdin.write(`${++seq} quit\n`); } catch { /* already gone */ }
    const p = proc;
    setTimeout(() => { try { p.kill(); } catch { /* ok */ } }, 400);
  }
  proc = null;
  for (const [, h] of pending) h.rej(new Error('helper stopped'));
  pending.clear();
}

function start() {
  if (proc) return;
  proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath('helper.ps1'), '-OwnPid', String(process.pid)], { windowsHide: true });
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      const sp = line.indexOf(' ');
      const h = pending.get(line.slice(0, sp));
      if (!h) continue;
      pending.delete(line.slice(0, sp));
      clearTimeout(h.timer);
      try { h.res(JSON.parse(line.slice(sp + 1))); } catch (err) { h.rej(err); }
    }
  });
  proc.stderr.on('data', () => { /* ignored: errors come back as replies */ });
  const me = proc;
  proc.on('close', () => {
    if (proc === me) proc = null;
    for (const [, h] of pending) h.rej(new Error('helper closed'));
    pending.clear();
  });
}

function call(cmd, arg = '', timeout = 15000) {
  if (process.platform !== 'win32') return Promise.reject(new Error('Not available on this system'));
  start();
  clearTimeout(idle);
  idle = setTimeout(stop, 60000);
  return new Promise((res, rej) => {
    const id = String(++seq);
    const timer = setTimeout(() => { pending.delete(id); rej(new Error('helper timed out')); }, timeout);
    pending.set(id, { res, rej, timer });
    proc.stdin.write(`${id} ${cmd} ${arg}\n`);
  });
}

module.exports = { call, stop, warm: () => call('ping').catch(() => {}) };
