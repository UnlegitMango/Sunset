// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// slayer.js - brings the player's 1.14.7 Slayer over from Dauntless Forever on the same PC. That save is only read. The
// import itself is Addison2k's (tools/slayer-copy.js, "from-infinite"): it takes a whole Slayer, keeps this launcher's own
// sign-in, refuses while the game runs, and first puts a copy of the save it replaces into backup\slayer-copy.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const read = (f) => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
// the save's key of the player signed in on this PC (the same sum as in slayer-copy.js and the backend)
function keyOf(dir) {
  let epic = 'd211000000000000000000000000e91c';
  try { const m = /^\s*EpicAccountId\s*=\s*([0-9a-f]{32})\s*$/im.exec(read(path.join(dir, 'eos', 'eos_offline.ini'))); if (m) epic = m[1]; } catch {}
  return crypto.createHash('sha256').update('epic:' + epic).digest('hex').slice(0, 32);
}
// the Slayer in one 1.14.7 server files folder: { player, name, saved } or null
function slayerIn(dir) {
  const file = path.join(dir, 'data', 'state.json');
  if (!fs.existsSync(file)) return null;
  const s = JSON.parse(read(file)), players = (s && s.players) || {};
  const player = players[keyOf(dir)] || players[s.lastPlayer];
  if (!player || !Array.isArray(player.characters) || !player.characters.length) return null;
  return { player, name: player.characters[0].name || 'your Slayer', saved: fs.statSync(file).mtime };
}
function findSlayer(base) {
  for (const n of ['DauntlessForever', 'DauntlessOffline']) {
    const r = slayerIn(path.join(base, n, 'versions', '1.14.7'));
    if (r) return r;
  }
  return null;
}
function bringSlayer(node, dir, found) {
  const file = path.join(dir, 'data', 'slayer-to-bring.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ format: 1, player: found.player }));
  return new Promise((resolve, reject) => {
    execFile(node, [path.join(dir, 'tools', 'slayer-copy.js'), 'from-infinite', file], { cwd: dir, windowsHide: true, timeout: 60000, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }, (e, out) => {
      fs.rmSync(file, { force: true });
      const stopped = /^STOPPED: (.*)$/m.exec(out);
      if (e) reject(new Error(stopped ? stopped[1] : 'The Slayer could not be copied. Nothing was changed.')); else resolve();
    });
  });
}
module.exports = { slayerIn, findSlayer, bringSlayer };
