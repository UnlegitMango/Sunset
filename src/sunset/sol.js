// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// sol.js - version names: 0.50.0 is Sol 0.50, 1.5.0 is Sol 1.05, and a small fix 0.50.1 is Sol 0.50.1.
'use strict';
const sol = (version) => {
  const [a, b, c] = String(version).split('.');
  return `Sol ${a}.${b.padStart(2, '0')}${c && c !== '0' ? '.' + c : ''}`;
};
module.exports = { sol };
