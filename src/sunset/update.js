// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// update.js - new Sunset versions. They come only from Sunset's own releases page (package.json "build.publish"),
// download in the background, and are installed when Sunset closes or when the player presses Restart.
'use strict';
const { app } = require('electron');

let updater = null, version = '';
function start(log, changed) {
  if (process.env.DL_MOCK) { version = process.env.SUN_MOCK_UPDATE || ''; return; }
  if (!app.isPackaged || process.platform !== 'win32') return;
  updater = require('electron-updater').autoUpdater;
  updater.logger = null;
  updater.on('update-downloaded', (i) => { version = i.version; log('update', version, 'is ready'); changed(); });
  updater.on('error', (e) => log('update', String(e && e.message).split('\n')[0]));   // offline is fine: tried again later
  const check = () => { if (!version) updater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 5000); setInterval(check, 3 * 3600 * 1000);
}
module.exports = {
  start,
  ready: () => version,
  install: () => { if (updater) updater.quitAndInstall(true, true); },
  hold: () => { if (updater) updater.autoInstallOnAppQuit = false; },
};
