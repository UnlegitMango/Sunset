// SPDX-License-Identifier: AGPL-3.0-only
// Creator codes for 1.14.7 (DF-CREATOR-1147, Nov 30 2026): the game's "Support a Creator" box gives a reward once.
// Codes and rewards live in creator1147-data.json beside this file; the file is read again whenever it changes,
// so a code can be added or switched off without a restart.
// Call shape (GET /creator; POST /creator with { slug, authorization }; reply { success, slug, expirationDate }) as
// documented by the public captures (Store/GetSAC.md) and by Dauntless Revived (github.com/mixutin/dauntless-revived,
// AGPL-3.0, UndauntedMetagame creator.ts and routes/store.ts). No code was taken from it.
// The 1.14.7 game reads only two fields of the POST reply (read in the game, Nov 30): "success" (true = set) and
// "reason"; reason "notfound" shows "Creator not found", anything else "Creator could not be set". It shows no message
// on success and does not reload the inventory, so a new title shows after the next sign-in or travel.
'use strict';
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, 'creator1147-data.json');
const MAX_Q = 2147483647;                       // the game's item quantities are signed 32-bit
const ID_OK = /^[A-Z0-9_]{3,80}$/;
const STAFF_TITLE = /^TITLE_(DEV|PHOENIX|PHX|MODERATOR|TEST|STAFF|ADMIN)(_|$)/i;   // same rule as the recorder's DF-STAFFTITLES
function error(message, status = 409) { const e = Error(message); e.status = status; return e; }
const clone = (x) => JSON.parse(JSON.stringify(x));

let cache = { mtime: -1, codes: new Map(), localFallback: false };
function load() {
  let st; try { st = fs.statSync(FILE); } catch { cache = { mtime: -1, codes: new Map(), localFallback: false }; return cache; }
  if (st.mtimeMs === cache.mtime) return cache;
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); const codes = new Map();
    for (const [k, v] of Object.entries((j && j.codes) || {})) {
      const key = String(k).trim().toLowerCase();
      if (!/^[a-z0-9_-]{2,32}$/.test(key) || !v || v.off === true) continue;
      const items = [];
      for (const i of Array.isArray(v.items) ? v.items : []) {
        if (!i || typeof i.catalogId !== 'string' || !ID_OK.test(i.catalogId) || STAFF_TITLE.test(i.catalogId)) continue;
        if (!Number.isSafeInteger(i.quantity) || i.quantity < 1 || i.quantity > 1000000000) continue;
        items.push({ catalogId: i.catalogId, quantity: i.quantity, max: Number.isSafeInteger(i.max) && i.max > 0 ? i.max : null });
      }
      if (items.length) codes.set(key, { key, slug: typeof v.slug === 'string' && /^[A-Za-z0-9_-]{2,32}$/.test(v.slug) ? v.slug : key.toUpperCase(), items });
    }
    cache = { mtime: st.mtimeMs, codes, localFallback: !!(j && j.localFallback) };
  } catch (e) { /* a broken file keeps the list that was loaded before */ cache.mtime = st.mtimeMs; }
  return cache;
}

function create(ctx) {
  const tokenOf = (v) => { if (typeof v !== 'string' || !v || v.length > 8192) return null; const m = /^\s*bearer\s+(.+)$/i.exec(v); return (m ? m[1] : v).trim() || null; };
  const local = (req) => { const a = String((req && req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, ''); return a === '127.0.0.1' || a === '::1'; };
  // Who is asking. A session token of this backend first; then the sign-in token's own account, only if that account
  // already exists here; then, only where the data file allows it (solo and Host Mode, never a shared backend), the
  // local game. Returns { p, how } or null. Never trusts an account id sent by the game.
  function who(c, cfg) {
    const h = (c.req && c.req.headers) || {};
    const tokens = [tokenOf(h['authorization']), tokenOf(h['x-epic-authorization']), tokenOf(c.body && c.body.authorization)].filter(Boolean);
    for (const t of tokens) if (ctx.sessions.has(t)) return { p: ctx.playerFor({ headers: { authorization: 'bearer ' + t }, socket: c.req.socket }), how: 'session' };
    for (const t of tokens) {
      const k = ctx.keyFromEpicToken ? ctx.keyFromEpicToken(t) : null;
      if (k && k !== 'local' && ctx.hasPlayer && ctx.hasPlayer(k)) return { p: ctx.playerFor({ headers: {}, socket: c.req.socket, _pkey: k }), how: 'sign-in token' };
    }
    if (cfg.localFallback && local(c.req)) return { p: ctx.playerFor(c.req), how: 'local game' };
    return null;
  }
  const character = (p) => p && Array.isArray(p.characters) ? (p.characters.find((x) => x && typeof x.id === 'string') || {}).id : undefined;
  const usedBy = (p, ch) => { const u = p && p.creator1147 && p.creator1147.used; const out = []; if (u) for (const [code, by] of Object.entries(u)) if (by && by[ch]) out.push({ code, at: by[ch].at, slug: by[ch].slug }); return out; };
  const reply = (slug) => ({ success: !!slug, slug: slug || '', expirationDate: slug ? '2099-01-01T00:00:00.000Z' : null });
  function atomic(p, fn) { const before = clone(p); try { const r = fn(); ctx.saveState(); return r; } catch (e) { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, before); throw e; } }
  const shape = (c) => 'keys ' + Object.keys((c.body && typeof c.body === 'object' && c.body) || {}).sort().join('+') + (c.req.headers['x-epic-authorization'] ? ', x-epic header' : '') + (c.req.headers['authorization'] ? ', auth header' : '');

  function handle(c) {
    if (c.service !== 'store' || !/^\/creator\/?$/.test(c.path) || (c.method !== 'GET' && c.method !== 'POST')) return ctx.next(c);
    const cfg = load(); const w = who(c, cfg);
    if (c.method === 'GET') {
      const ch = w && character(w.p); const used = ch ? usedBy(w.p, ch) : [];
      const last = used.sort((a, b) => String(a.at) < String(b.at) ? 1 : -1)[0];
      return { status: 200, json: reply(last ? last.slug : ''), note: 'creator1147: ' + (last ? 'shows ' + last.slug : 'none set') + (w ? ' (' + w.how + ')' : ' (player not known)') };
    }
    if (!w) return { status: 401, json: { success: false, reason: 'unauthorized' }, note: 'creator1147: POST refused, player not known; ' + shape(c) };
    const raw = c.body && typeof c.body.slug === 'string' ? c.body.slug : '';
    const code = raw.length <= 64 ? cfg.codes.get(raw.trim().toLowerCase()) : null;
    if (!code) return { status: 404, json: { success: false, reason: 'notfound' }, note: 'creator1147: unknown code (' + w.how + '; ' + shape(c) + ')' };
    const p = w.p, ch = character(p);
    if (!ch) return { status: 409, json: { success: false, reason: 'nocharacter' }, note: 'creator1147: no character yet' };
    if (p.creator1147 && p.creator1147.used && p.creator1147.used[code.key] && p.creator1147.used[code.key][ch])
      return { status: 200, json: reply(code.slug), note: 'creator1147: ' + code.key + ' already taken by this Slayer, nothing granted (' + w.how + ')' };
    // Optional second lock supplied by the backend that loads this module (a shared backend: once per launcher).
    // ctx.once = { taken(codeKey, c, p) -> true when this PC already took the code, mark(codeKey, c, p) }.
    if (ctx.once && ctx.once.taken(code.key, c, p))
      return { status: 200, json: reply(code.slug), note: 'creator1147: ' + code.key + ' already taken on this launcher, nothing granted (' + w.how + ')' };
    return atomic(p, () => {
      const inv = ctx.inventoryOf(p, ch); const got = [];
      for (const i of code.items) {
        const s = inv.stackedItems.find((x) => x && x.catalogId === i.catalogId);
        const cap = i.max || (/^TITLE_/.test(i.catalogId) ? 1 : MAX_Q);
        const have = s && Number.isSafeInteger(s.quantity) ? s.quantity : 0;
        if (have < 0 || have > MAX_Q) throw error('Inventory cannot receive this reward');
        const n = Math.min(cap, have + i.quantity);
        if (n > MAX_Q) throw error('Inventory cannot receive this reward');
        if (n === have) continue;
        if (s) s.quantity = n; else inv.stackedItems.push({ catalogId: i.catalogId, quantity: n });
        got.push(i.catalogId + ' +' + (n - have));
      }
      p.creator1147 = p.creator1147 || {}; p.creator1147.used = p.creator1147.used || {};
      (p.creator1147.used[code.key] = p.creator1147.used[code.key] || {})[ch] = { at: new Date().toISOString(), slug: code.slug };
      if (ctx.once) ctx.once.mark(code.key, c, p);
      return { status: 200, json: Object.assign(reply(code.slug), { refreshInventory: true }), note: 'creator1147: ' + code.key + ' granted: ' + (got.join(', ') || 'nothing new') + ' (' + w.how + '; ' + shape(c) + ')' };
    });
  }
  return { handle, load };
}
module.exports = { create };
