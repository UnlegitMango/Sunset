// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// Uses the download, set-up and play code of Dauntless Forever, Copyright (C) 2026 Addison2k.
// boot.js - the first file that runs. Sunset keeps its saves and settings in its own folder, so it has to say where
// that is before any of the shared code (src/main/paths.js) is loaded.
'use strict';
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

if (!process.env.DL_DATA_DIR) {
  const base = (process.platform === 'win32' && process.env.LOCALAPPDATA) || app.getPath('appData');
  // Sunset was called Sunlight before version 0.50. A folder from then is kept where it is: the backend's files hold
  // full paths into it, so moving it would cut the backend off from the save.
  const old = path.join(base, 'Sunlight');
  process.env.DL_DATA_DIR = fs.existsSync(path.join(old, 'launcher.json')) ? old : path.join(base, 'Sunset');
}
app.setPath('userData', path.join(process.env.DL_DATA_DIR, 'window'));

if (!app.requestSingleInstanceLock()) app.exit(0);
else require('./main.js');
