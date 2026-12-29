// Sunset - a launcher for Dauntless. Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const SL = require('../src/sunset/slayer');
const { sol } = require('../src/sunset/sol');
const H = require('../src/sunset/hosting');
const { copyGame, ownLogo } = require('../src/sunset/copy');
const root = path.join(__dirname, '..');
const pkg = (f) => fs.readFileSync(path.join(root, 'resources', 'versions', '1.14.7', 'package', f), 'utf8');
const MANIFEST = path.join(root, 'resources', 'sunset', '1.14.7.manifest');

test('only addresses the game accepts are offered, home network first', () => {
  const ip = (address, internal) => ({ family: 'IPv4', address, internal: !!internal });
  const got = H.addresses({ Tailscale: [ip('100.101.12.7')], 'Radmin VPN': [ip('26.1.2.3')], lo: [ip('127.0.0.1', true)],
    'vEthernet (WSL)': [ip('172.20.0.1')], 'Wi-Fi': [{ family: 'IPv6', address: 'fe80::1' }, ip('192.168.1.50')], Off: [ip('169.254.3.3')] });
  assert.deepStrictEqual(got.map(a => a.address), ['192.168.1.50', '100.101.12.7']);
});

test('join codes are addresses and nothing else', () => {
  assert.strictEqual(H.checkCode(' 192.168.1.50\n').code, '192.168.1.50');
  for (const bad of ['', 'hello', '999.1.1.1', '192.168.1.50; calc', '192.168.1.50|UUK_a', '-Code']) assert.ok(H.checkCode(bad).error, bad);
});

test('hosting sets the same values and opens the same ports as the original LAN host script', () => {
  const fw = fs.readFileSync(path.join(root, 'resources', 'sunset', 'firewall.ps1'), 'utf8'), original = pkg('tools/lan-host-1147.ps1');
  for (const k of Object.keys(H.hostEnv('192.168.1.50'))) assert.ok(original.includes('$env:' + k), k);
  for (const p of ['63000-63027', '5222', '8780-8787']) { assert.ok(original.includes(`'${p}'`), p); assert.ok(fw.includes(`'${p}'`), p); }
});

test('the start script still prints the lines the launcher follows', () => {
  for (const s of ["'1/3 ", "'2/3 ", "'3/3 Starting the game", "'Shutting down", 'Something went wrong above']) assert.ok(pkg('tools/start.ps1').includes(s), s);
});

test('the game list that ships with Sunset is the right one', () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'resources', 'versions', '1.14.7', 'version.json'), 'utf8').replace(/^\uFEFF/, ''));
  assert.strictEqual(crypto.createHash('sha1').update(fs.readFileSync(MANIFEST)).digest('hex'), v.download.manifestSha1);
});
test('the download tool reads that list from the file, without internet addresses', { skip: process.platform !== 'win32' && 'Windows only' }, () => {
  const r = spawnSync(path.join(root, 'resources', 'tools', 'manifest.exe'), ['info', MANIFEST], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr); assert.match(r.stdout, /647472|611/);
});

test('the server files are complete and hold no Dauntless Forever artwork', () => {
  const v = JSON.parse(fs.readFileSync(path.join(root, 'resources', 'versions', '1.14.7', 'version.json'), 'utf8'));
  for (const f of v.package.installedFiles) {
    const file = path.join(root, 'resources', 'versions', '1.14.7', 'package', 'bin', path.basename(f.rel));
    assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase(), f.sha256, f.rel);
  }
  assert.ok(!fs.existsSync(path.join(root, 'resources', 'versions', '1.14.7', 'package', 'bin', 'Logo.mp4')));
});

test('a game copied from Dauntless Forever gets its own start movie back', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunset logo ')), m = path.join(dir, 'Archon', 'Content', 'Movies', 'Windows');
  try {
    fs.mkdirSync(m, { recursive: true }); fs.writeFileSync(path.join(m, 'Logo.mp4'), 'epic');
    await ownLogo(dir); assert.strictEqual(fs.readFileSync(path.join(m, 'Logo.mp4'), 'utf8'), 'epic');
    fs.renameSync(path.join(m, 'Logo.mp4'), path.join(m, 'Logo.mp4.epic')); fs.writeFileSync(path.join(m, 'Logo.mp4'), 'df');
    await ownLogo(dir); assert.strictEqual(fs.readFileSync(path.join(m, 'Logo.mp4'), 'utf8'), 'epic'); assert.deepStrictEqual(fs.readdirSync(m), ['Logo.mp4']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// every file the launcher loads has to be in package.json "build.files", or the installed launcher cannot find it
test('everything the launcher loads is packed into the installer', () => {
  const files = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).build.files, seen = new Set();
  const packed = (f) => files.some(p => p === f || (p.endsWith('/**/*') && f.startsWith(p.slice(0, -4))) || (p.endsWith('/*') && !p.endsWith('**/*') && path.posix.dirname(f) === p.slice(0, -2)));
  const walk = (f) => {
    if (seen.has(f)) return; seen.add(f);
    assert.ok(packed(f), f + ' is not in build.files');
    if (!f.endsWith('.js')) return;
    for (const [, r] of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/require\('(\.[^']+)'\)/g)) {
      const t = path.posix.join(path.posix.dirname(f), r); walk(fs.existsSync(path.join(root, t)) && fs.statSync(path.join(root, t)).isFile() ? t : t + '.js');
    }
  };
  walk('src/sunset/boot.js'); assert.ok(seen.size > 10);
});

test('a Slayer comes over from Dauntless Forever whole, and the old saves stay', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunset slayer ')), df = path.join(dir, 'DauntlessForever', 'versions', '1.14.7'), sun = path.join(dir, 'Sunset');
  const epic = 'a'.repeat(32), key = (e) => crypto.createHash('sha256').update('epic:' + e).digest('hex').slice(0, 32);
  const player = (acc, name) => ({ accountId: acc, username: name, characters: [{ id: name + 'ID', name, data: '{}' }], inventory: { [name + 'ID']: { stackedItems: [{ catalogId: 'CURRENCY_X', quantity: 7 }], instancedItems: [{ catalogId: 'SWORD', instanceId: 'i1' }] } }, progress: { tracks: { T: { progress: 5 } }, objectives: {} } });
  const put = (d, f, t) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); };
  try {
    assert.strictEqual(SL.findSlayer(dir), null);
    put(df, 'eos/eos_offline.ini', 'EpicAccountId=' + epic); put(sun, 'eos/eos_offline.ini', 'EpicAccountId=' + 'b'.repeat(32));
    const before = JSON.stringify({ players: { [key(epic)]: player('OLDACC', 'Vex'), friend: player('F', 'Friend') }, lastPlayer: 'friend' });
    put(df, 'data/state.json', before);
    fs.cpSync(path.join(root, 'resources', 'versions', '1.14.7', 'package', 'tools'), path.join(sun, 'tools'), { recursive: true });
    const found = SL.findSlayer(dir); assert.strictEqual(found.name, 'Vex');
    const mine = key('b'.repeat(32)), state = () => JSON.parse(fs.readFileSync(path.join(sun, 'data', 'state.json'), 'utf8'));
    await SL.bringSlayer(process.execPath, sun, found);   // never played in Sunset
    assert.strictEqual(state().players[mine].characters[0].name, 'Vex'); assert.strictEqual(state().lastPlayer, mine);
    put(sun, 'data/state.json', JSON.stringify({ players: { [mine]: player('SUNACC', 'New') }, lastPlayer: mine }));
    await SL.bringSlayer(process.execPath, sun, found);   // over a Slayer that is there
    const p = state().players[mine], want = player('SUNACC', 'Vex');
    for (const k of ['accountId', 'characters', 'inventory', 'progress']) assert.deepStrictEqual(p[k], want[k], k);
    assert.strictEqual(fs.readFileSync(path.join(df, 'data', 'state.json'), 'utf8'), before);
    assert.ok(fs.readdirSync(path.join(sun, 'backup', 'slayer-copy')).some(f => fs.readFileSync(path.join(sun, 'backup', 'slayer-copy', f), 'utf8').includes('SUNACC')));
    assert.ok(!fs.existsSync(path.join(sun, 'data', 'slayer-to-bring.json')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('version names', () => {
  for (const [v, name] of [['0.50.0', 'Sol 0.50'], ['1.5.0', 'Sol 1.05'], ['0.50.1', 'Sol 0.50.1']]) assert.strictEqual(sol(v), name);
});

test('copying a game: complete, original untouched, carries on after a stop', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunset copy ')), from = path.join(dir, 'a'), to = path.join(dir, 'games', 'b');
  try {
    fs.mkdirSync(path.join(from, 'Archon', 'Paks'), { recursive: true }); fs.mkdirSync(path.join(from, '.manifest-cache'));
    for (const [f, t] of [['one.txt', 'one'], ['Archon/two.bin', 'two22'], ['Archon/Paks/three.pak', 'three333'], ['.manifest-cache/x', 'x']]) fs.writeFileSync(path.join(from, f), t);
    const opt = { free: async () => 1e12, onProgress() {} };
    let n = 0; await assert.rejects(copyGame(from, to, { ...opt, stopped: () => n++ > 0 }), /Stopped/);
    let last = 0; await copyGame(from, to, { ...opt, stopped: () => false, onProgress: (d) => { last = d; } });
    assert.ok(last > 0, 'the second run did not start from nothing');
    assert.deepStrictEqual(fs.readdirSync(to, { recursive: true }).sort(), ['Archon', path.join('Archon', 'Paks'), path.join('Archon', 'Paks', 'three.pak'), path.join('Archon', 'two.bin'), 'one.txt'].sort());
    assert.strictEqual(fs.readFileSync(path.join(to, 'Archon', 'Paks', 'three.pak'), 'utf8'), 'three333');
    assert.ok(fs.existsSync(path.join(from, '.manifest-cache', 'x')));
    await assert.rejects(copyGame(from, path.join(dir, 'c'), { ...opt, free: async () => 5, stopped: () => false }), /free/);
    await assert.rejects(copyGame(from, path.join(from, 'x'), { ...opt, stopped: () => false }), /inside/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// The firewall helper for real, with stand-ins for the firewall commands so nothing on the PC changes.
const shell = ['powershell.exe', 'pwsh', process.env.PWSH].filter(Boolean).find(s => { try { return spawnSync(s, ['-NoProfile', '-Command', 'exit 0']).status === 0; } catch { return false; } });
const wait = async (what, fn) => { for (let i = 0; i < 150; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 200)); } throw new Error('waited too long for ' + what); };
for (const ending of ['stop file', 'launcher gone']) {
  test('firewall helper opens the ports and closes them again: ' + ending, { skip: !shell && 'no PowerShell here', timeout: 90000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunset fw ')), calls = path.join(dir, 'calls.txt'), session = '0123456789abcdef';
    const fake = path.join(dir, 'fake.ps1');
    fs.writeFileSync(fake, `
function note($t) { Add-Content -LiteralPath '${calls}' -Value $t }
function Get-NetFirewallRule { param($Direction, $Action, $Enabled, $ErrorAction) [pscustomobject]@{ Name = 'block-node' } }
function Get-NetFirewallApplicationFilter { param([Parameter(ValueFromPipeline)]$r) process { [pscustomobject]@{ Program = 'C:\\x\\node.exe' } } }
function Disable-NetFirewallRule { param($Name) note "pause $Name" }
function Enable-NetFirewallRule { param($Name) note "resume $Name" }
function New-NetFirewallRule { param($DisplayName, $Direction, $Protocol, $LocalPort, $RemoteAddress, $Profile, $Action) note "open $Protocol $($LocalPort -join ',') from $($RemoteAddress -join ',')" }
function Remove-NetFirewallRule { param($DisplayName) note "close" }
& '${path.join(root, 'resources', 'sunset', 'firewall.ps1')}' -Session ${session} -LauncherPid $env:TEST_PID -StateDir '${dir}'
`);
    const launcher = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 80000)']);
    const helper = spawn(shell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', fake], { env: { ...process.env, TEST_PID: String(launcher.pid) } });
    let done = false; helper.on('exit', () => { done = true; });
    try {
      await wait('the ports to open', () => fs.existsSync(path.join(dir, session + '.ready')) || done);
      const opened = fs.readFileSync(calls, 'utf8');
      assert.match(opened, /pause block-node/);
      assert.match(opened, /open TCP 63000-63027,5222 from LocalSubnet,100\.64\.0\.0\/10/);
      assert.match(opened, /open UDP 8780-8787/);
      fs.writeFileSync(calls, '');
      if (ending === 'stop file') fs.writeFileSync(path.join(dir, session + '.stop'), 'stop'); else launcher.kill();
      await wait('the helper to end', () => done);
      assert.match(fs.readFileSync(calls, 'utf8'), /close[\s\S]*resume block-node/);
      assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['calls.txt', 'fake.ps1']);
    } finally { launcher.kill(); helper.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  });
}
