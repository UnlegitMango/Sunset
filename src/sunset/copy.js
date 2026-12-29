// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// copy.js - Sunset's own copy of a game that is already on the PC, so no other launcher can change it. The original is
// only read. Each file gets its real name when it is complete, so a stopped copy carries on where it was.
'use strict';
const fs = require('fs');
const path = require('path');

async function files(dir, rel = '') {
  const out = [];
  for (const e of await fs.promises.readdir(path.join(dir, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name);
    if (e.name === '.manifest-cache') continue;   // left over from a download, not part of the game
    if (e.isDirectory()) out.push(...await files(dir, r));
    else if (e.isFile()) out.push({ rel: r, size: (await fs.promises.stat(path.join(dir, r))).size });
  }
  return out;
}
const sizeOf = (f) => fs.promises.stat(f).then(s => s.size, () => -1);

async function copyGame(from, to, { free, stopped, onProgress }) {
  const inside = path.relative(from, to);
  if (!inside.startsWith('..') && !path.isAbsolute(inside)) throw new Error('Sunset\'s games folder is inside that game folder. Choose another place with Change folder.');
  const all = await files(from), total = all.reduce((n, f) => n + f.size, 0) || 1, todo = [];
  let done = 0;
  for (const f of all) if (await sizeOf(path.join(to, f.rel)) === f.size) done += f.size; else todo.push(f);
  const missing = total - done + 1073741824, room = await free(to);
  if (room < missing) throw new Error(`The copy needs about ${Math.ceil(missing / 1073741824)} GB, and that drive has ${Math.floor(room / 1073741824)} GB free. Free some space or choose another folder.`);
  for (const f of todo) {
    if (stopped()) throw new Error('Stopped.');
    onProgress(done, total);
    const target = path.join(to, f.rel);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.copyFile(path.join(from, f.rel), target + '.part');
    await fs.promises.rename(target + '.part', target);
    done += f.size;
  }
}

// Dauntless Forever puts its own start movie into the game and keeps Epic's beside it (Logo.mp4.epic). That artwork
// is not Sunset's to use, so Sunset's copy goes back to Epic's.
async function ownLogo(game) {
  const logo = path.join(game, 'Archon', 'Content', 'Movies', 'Windows', 'Logo.mp4');
  if (await sizeOf(logo + '.epic') > 0) await fs.promises.rename(logo + '.epic', logo);
}
module.exports = { copyGame, ownLogo };
