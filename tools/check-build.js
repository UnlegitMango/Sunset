// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// check-build.js - run by the built Sunset.exe itself (ELECTRON_RUN_AS_NODE=1): loads the packed code and starts the real
// download until the first 1% or 60 MB is there. Usage: Sunset.exe tools/check-build.js <result file> <empty folder>
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const [out, dir] = process.argv.slice(2), say = (t) => fs.appendFileSync(out, t + '\n');
const res = path.join(path.dirname(process.execPath), 'resources'), code = path.join(res, 'app.asar', 'src');
process.env.DL_DATA_DIR = path.join(dir, 'data');
if (!process.resourcesPath) process.resourcesPath = res;
const load = Module._load;
Module._load = (n, ...a) => (n === 'electron' ? { app: { isPackaged: true, getPath: () => dir } } : load(n, ...a));
const bytes = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => { const f = path.join(d, e.name); try { return n + (e.isDirectory() ? bytes(f) : fs.statSync(f).size); } catch { return n; } }, 0);
(async () => {
  const V = require(path.join(code, 'main', 'versions.js')), D = require(path.join(code, 'main', 'downloader.js'));
  require(path.join(code, 'main', 'repair.js')); require(path.join(code, 'sunset', 'hosting.js'));
  const v = V.loadRegistry().find(x => x.id === '1.14.7'), game = path.join(dir, 'game');
  v.download.manifestUrl = path.join(res, 'sunset', '1.14.7.manifest');
  await V.syncPackageAsync(v); const p = V.verifyPackage(v); say('server files ' + (p.ok ? 'ok' : JSON.stringify(p.bad)));
  let ok = false, last = '';
  const stop = () => { ok = true; D.cancel(v.id); };
  const t = setInterval(() => { if (fs.existsSync(game) && bytes(game) > 60e6) stop(); }, 500), late = setTimeout(() => D.cancel(v.id), 60000);
  const r = await D.download(v, game, (q) => { last = q.line || last; if (q.pct >= 1) stop(); }, (l) => say('  ' + l));
  clearInterval(t); clearTimeout(late);
  say(`download ${ok ? 'ok' : 'FAILED ' + (r.error || r.errorLine || '')}: ${Math.round(bytes(game) / 1e6)} MB, ${last}`);
  process.exit(ok && p.ok ? 0 : 1);
})().catch((e) => { say('FAILED ' + e.stack); process.exit(1); });
