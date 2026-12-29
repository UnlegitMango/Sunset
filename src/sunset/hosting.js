// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// Based on the LAN host scripts of Dauntless Forever, Copyright (C) 2026 Addison2k.
// hosting.js - playing with friends without anybody's servers in between: which address friends use, the codes they
// type, and the firewall helper (resources/sunset/firewall.ps1).
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

// ---------------------------------------------------------------- addresses
const isTailscale = (a) => /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a);
// The same rule as the 1.14.7 backend, which refuses everybody else. So Radmin (26.x) and Hamachi (25.x) do not work.
const isPrivate = (a) => /^10\./.test(a) || /^192\.168\./.test(a) || /^172\.(1[6-9]|2\d|3[01])\./.test(a) || isTailscale(a);
const VIRTUAL = /vEthernet|WSL|Docker|VirtualBox|VMware|Hyper-V|Loopback/i;   // adapters no friend can reach

function addresses(interfaces = os.networkInterfaces()) {
  const out = [];
  for (const [name, list] of Object.entries(interfaces)) {
    if (VIRTUAL.test(name)) continue;
    for (const i of list || []) {
      if (i.internal || !(i.family === 'IPv4' || i.family === 4) || !isPrivate(i.address)) continue;
      out.push({ address: i.address, tailscale: isTailscale(i.address), name });
    }
  }
  return out.sort((a, b) => a.tailscale - b.tailscale);
}

// ---------------------------------------------------------------- join codes
// The code is simply the host's address.
function checkCode(text) {
  const code = String(text || '').replace(/\s/g, '');
  const m = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{2,5}))?$/.exec(code);
  if (!m || m[1].split('.').some(n => +n > 255)) return { error: 'That is not a join code. Copy it again from your friend\'s launcher.' };
  return { code };
}

// What the package's start script needs to know when others play too (the values lan-host-1147.ps1 sets).
const hostEnv = (address) => ({ RECORDER_BIND: '0.0.0.0', RECORDER_PUBLIC_HOST: address });

// ---------------------------------------------------------------- the backend on this PC
const answers = (online) => new Promise((resolve) => {
  const req = http.get({ host: '127.0.0.1', port: online.statusPort, path: online.statusPath, timeout: 4000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('timeout', () => req.destroy());
  req.on('error', () => resolve(false));
});

// ---------------------------------------------------------------- firewall helper
// Fixed command text: every value travels as environment data, never as part of a command.
const OUTER = [
  "$a = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File \"' + $env:SUN_SCRIPT + '\" -Session ' + $env:SUN_SESSION + ' -LauncherPid ' + $env:SUN_PID + ' -StateDir \"' + $env:SUN_STATE + '\"'",
  "try { Start-Process -FilePath 'powershell.exe' -Verb RunAs -WindowStyle Hidden -ArgumentList $a -ErrorAction Stop; exit 0 } catch { exit 5 }",
].join('; ');
const NO_PERMISSION = 'Windows did not give permission to open the game\'s ports, so friends could not reach you. Press Host again and choose Yes.';

// Resolves with a function that closes the ports again. aborted() = the player pressed Stop while Windows was asking.
async function openPorts(scriptPath, stateDir, aborted) {
  fs.mkdirSync(stateDir, { recursive: true });
  for (const f of fs.readdirSync(stateDir)) if (/\.(ready|stop|failed)$/.test(f)) try { fs.unlinkSync(path.join(stateDir, f)); } catch {}
  const session = crypto.randomBytes(8).toString('hex');
  const file = (kind) => path.join(stateDir, `${session}.${kind}`);
  const close = () => { try { fs.writeFileSync(file('stop'), 'stop'); } catch {} };
  const code = await new Promise((resolve) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', OUTER],
      { windowsHide: true, stdio: 'ignore', env: { ...process.env, SUN_SCRIPT: scriptPath, SUN_SESSION: session, SUN_PID: String(process.pid), SUN_STATE: stateDir } });
    child.on('exit', resolve); child.on('error', () => resolve(1));
  });
  if (code !== 0) throw new Error(NO_PERMISSION);
  for (let i = 0; i < 120; i++) {
    if (aborted()) break;
    if (fs.existsSync(file('ready'))) return close;
    if (fs.existsSync(file('failed'))) throw new Error('Windows Firewall could not be changed: ' + fs.readFileSync(file('failed'), 'utf8').trim());
    await new Promise(r => setTimeout(r, 500));
  }
  close();
  throw new Error(aborted() ? 'Stopped.' : 'Windows Firewall did not answer within a minute. Try Host again.');
}

module.exports = { addresses, isPrivate, checkCode, hostEnv, answers, openPorts };
