// Dauntless Forever - launcher
// Copyright (C) 2026 Addison2k. https://github.com/addison2k/DauntlessForever
// Licence: AGPL-3.0-only. Keep this notice: the licence requires it.
// manifestsrc.js - DF-131MANIFEST (0.5.16): which file list (manifest) the download tool gets for a version.
// Most versions: the address in version.json (download.manifestUrl), as before.
// A version with download.manifestFile: a copy that ships inside the launcher (src\main\registry\<id>\<file>), checked
// against download.manifestFileSha1 and written to <data>\manifests\ so the tool (a separate program) can read it.
// Why (1.3.1): Epic's 1.3.1 manifest ends with one text field stored as UTF-16 ("Jackal<no-break space>: Live"). The
// download tool reads every text length as unsigned, so that field's negative length reads as about 4 GB and it stops
// with "loading manifest: unexpected EOF". The shipped copy is the same manifest with only that last field in plain
// ASCII ("Jackal : Live"); every file, chunk and hash in it is unchanged.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const P = require('./paths');

function manifestSource(v) {
  const d = (v && v.download) || {};
  if (!d.manifestFile) return d.manifestUrl;
  const name = path.basename(String(d.manifestFile));
  if (!/^[A-Za-z0-9._-]{1,120}\.manifest$/.test(name)) throw new Error('this version names a file list the launcher does not accept');
  let buf;
  try { buf = fs.readFileSync(path.join(__dirname, 'registry', String(v.id), name)); }
  catch { throw new Error('the file list for ' + v.id + ' is missing from the launcher. Update or reinstall the launcher.'); }
  const want = String(d.manifestFileSha1 || '').toLowerCase();
  if (want && crypto.createHash('sha1').update(buf).digest('hex') !== want) throw new Error('the file list for ' + v.id + ' in the launcher is damaged. Reinstall the launcher.');
  const dir = path.join(P.dataRoot(), 'manifests');
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, name);
  let same = false;
  try { same = fs.readFileSync(out).equals(buf); } catch {}
  if (!same) fs.writeFileSync(out, buf);
  return out;
}

module.exports = { manifestSource };
