// Sunset - a launcher for Dauntless
// Copyright (C) 2026 the Sunset authors. Licence: AGPL-3.0-only.
// app.js - draws whatever main.js says is going on. All state lives there; this only shows it and passes clicks on.
'use strict';
const $ = (id) => document.getElementById(id);
let S = null, renaming = false, problem = '';

async function act(action, ...args) {
  problem = '';
  const r = await window.sunset.do(action, ...args);
  if (!r.ok) problem = r.error;
  if (S) draw();
  return r.ok;
}
const text = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
const el = (tag, t) => { const e = document.createElement(tag); if (t !== undefined) e.textContent = t; return e; };
// a new list only when it changed, so an open menu or the focus is not lost on every progress update
function list(id, items, make) {
  const key = JSON.stringify(items);
  if ($(id).dataset.key === key) return;
  $(id).dataset.key = key; $(id).replaceChildren(...items.map(make));
}

function headline() {
  const v = S.version, j = S.job;
  if (!S.name || renaming) return ['Good evening, Slayer', 'Ramsgate is still standing. Take a name and head back.'];
  if (j) {
    if (j.kind === 'solo') return [j.pct === null && j.text === 'Playing' ? 'Good hunting' : 'Lighting the lanterns', `Dauntless ${j.version}, on this PC.`];
    if (j.kind === 'host') return [j.host && j.host.open ? 'Your world is open' : 'Opening your world', `Dauntless ${j.version}, hosted on this PC.`];
    if (j.kind === 'join') return ['Off to a friend\'s world', `Dauntless ${j.version}.`];
    return ['Getting things ready', `Dauntless ${j.version}.`];
  }
  if (v.step === 'ready') return [`Ready, ${S.name}`, `Dauntless ${v.id}. ${v.era}.`];
  return [`Dauntless ${v.id}`, `${v.era}, ${v.released}.`];
}

function draw() {
  const v = S.version, j = S.job, naming = !S.name || renaming;
  const [title, sub] = headline(); text('title', title); text('subtitle', sub);
  const n = problem ? { bad: true, text: problem } : S.notice;
  $('notice').hidden = !n; text('notice', n ? n.text : ''); $('notice').classList.toggle('bad', !!(n && n.bad));

  $('deck-job').hidden = !j;
  $('deck-name').hidden = !!j || !naming;
  $('deck-get').hidden = !!j || naming || v.step === 'ready';
  $('deck-play').hidden = !!j || naming || v.step !== 'ready';

  // the sun: nearly gone without a game, back with the download, whole while playing
  const rise = j ? (['download', 'copy'].includes(j.kind) ? (j.pct || 0) / 150 : ['solo', 'host', 'join'].includes(j.kind) ? 1 : .7) : v.step === 'ready' ? .85 : v.step === 'setup' ? .6 : .1;
  $('scene').style.setProperty('--rise', rise);

  $('update').hidden = !S.update || !!j; text('update', `Restart to update to ${S.update}`);
  $('open-name').hidden = !S.name; text('open-name', S.name); $('open-name').disabled = $('open-tools').disabled = !!j;

  if (v.step === 'setup') {
    text('get-title', 'One step left');
    text('get-text', 'Set-up puts the server files into the game folder and installs DirectX or Visual C++ if they are missing.');
    text('get', 'Set up');
  } else {
    text('get-title', v.partial ? 'Finish the download' : 'Get the game');
    text('get-text', (v.wrong ? 'The game in your folder is a different version, so this one is needed. ' : '') + `${v.downloadGB} GB straight from Epic's servers. It needs about ${Math.ceil(v.installedGB * 2)} GB free while it downloads, then sets itself up. Already have it? Sunset makes its own copy, so no other launcher can change your game.`);
    text('get', v.partial ? 'Carry on downloading' : 'Download');
  }
  $('get-where').hidden = v.step === 'setup'; text('root', S.gamesRoot);

  list('address', S.addresses.map(a => ({ v: a.address, t: a.tailscale ? `Tailscale (${a.address})` : `${a.name} (${a.address})` })), (a) => { const o = el('option', a.t); o.value = a.v; return o; });
  if ($('address').dataset.set !== $('address').dataset.key) {
    $('address').dataset.set = $('address').dataset.key;
    if (S.addresses.some(a => a.address === S.hostAddress)) $('address').value = S.hostAddress;
  }
  const alone = !S.addresses.length;
  $('host-where').hidden = alone; $('host').disabled = alone;
  text('host-text', alone ? 'Connect to a home network first. For friends elsewhere, everyone installs Tailscale.' : 'Play with your own Slayer and let friends into your world. Friends elsewhere need Tailscale.');
  if (!$('code').dataset.filled) { $('code').dataset.filled = '1'; $('code').value = S.lastCode; }

  if (j) {
    text('job-text', j.text || 'One moment'); text('job-detail', j.detail || '');
    $('stop').hidden = !['solo', 'host', 'download', 'copy', 'check'].includes(j.kind); $('stop').disabled = j.stopping;
    text('stop', { host: 'Stop hosting', solo: 'Stop playing' }[j.kind] || 'Stop');
    $('bar').hidden = ['solo', 'host', 'join'].includes(j.kind);
    if (j.pct === null) $('bar').removeAttribute('value'); else $('bar').value = j.pct;
    const h = !j.stopping && j.host;
    $('codes').hidden = !h;
    if (h) { text('codes-text', h.open ? 'Send friends this code. They can join once you are in Ramsgate.' : 'This will be the join code for your friends.'); text('host-code', h.code); }
  }
  text('app-version', S.app); text('sol', S.app);
}

window.sunset.onState((s) => { if (s.job && !(S && S.job)) problem = ''; S = s; draw(); });
window.sunset.onLog((l) => {
  const box = $('log'), end = box.scrollHeight - box.scrollTop - box.clientHeight < 30, s = el('span', l.text + '\n');
  if (l.bad) s.className = 'bad';
  box.append(s); while (box.childNodes.length > 600) box.firstChild.remove();
  if (end) box.scrollTop = box.scrollHeight;
});

$('name-form').onsubmit = async (e) => { e.preventDefault(); if (await act('name', $('name').value)) { renaming = false; draw(); } };
$('open-name').onclick = () => { renaming = !renaming; $('name').value = S.name; draw(); if (renaming) $('name').focus(); };
$('get').onclick = () => act(S.version.step === 'setup' ? 'setup' : 'download');
$('pick-game').onclick = () => act('pickGame');
$('pick-root').onclick = () => act('pickRoot');
$('solo').onclick = () => act('solo');
$('host').onclick = () => act('host', $('address').value);
$('join-form').onsubmit = (e) => { e.preventDefault(); act('join', $('code').value); };
$('copy').onclick = async () => { if (await act('copy', S.job.host.code)) { text('copy', 'Copied'); setTimeout(() => text('copy', 'Copy'), 1500); } };
$('update').onclick = () => act('restart');
$('stop').onclick = () => act('stop');
$('open-tools').onclick = () => $('tools').showModal();
$('open-credits').onclick = () => $('credits').showModal();
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => { $('tools').close(); act('tool', b.dataset.tool); };
for (const b of document.querySelectorAll('[data-link]')) b.onclick = () => act('link', b.dataset.link);

window.sunset.do('state').then((r) => { if (r.ok) { S = r.value; draw(); if (!S.name) $('name').focus(); } else { $('notice').hidden = false; text('notice', r.error); } });
