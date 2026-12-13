import { S, $, $$, api, esc, icon, avatar, num, toast, closeModal, levelUp, sfx, loadPrefs, setMusic, send, refreshMe } from './core.js';
import { views } from './views.js';
import { onRoomState } from './bingo.js';

const NAV = [['home', 'Home', 'home'], ['play', 'Play', 'play'], ['daily', 'Daily', 'daily'], ['rank', 'Rangliste', 'rank'], ['collection', 'Sammlung', 'collection']];
const NAV_SIDE = [...NAV, ['profile', 'Profil', 'user'], ['settings', 'Einstellungen', 'cog']];
let token = 0, cleanup = null, retry = 0, pingT = null;

// ---------- Anmeldung ----------
async function authScreen() {
  const cfg = await api('/config').catch(() => ({}));
  $('#app').innerHTML = `<div class="auth"><div class="card glow view">
    <div class="logo gold-t">LUCKY ARENA</div><div class="tag">Die Bingo-Arena für unsere Community</div>
    <div class="seg" id="seg"><button class="on" data-m="login">Anmelden</button><button data-m="register">Registrieren</button></div>
    <form id="af" style="margin-top:18px" autocomplete="on">
      <label class="f">Benutzername<input type="text" name="name" autocomplete="username" maxlength="16" required autocapitalize="none" spellcheck="false"></label>
      <label class="f">Passwort<input type="password" name="password" autocomplete="current-password" minlength="8" required></label>
      ${cfg.inviteRequired ? '<label class="f reg hide">Einladungscode<input type="text" name="invite" autocomplete="off" autocapitalize="none"></label>' : ''}
      <div class="err" id="aerr"></div>
      <button class="btn gold block lg" id="asub">Anmelden</button>
    </form>
    <p class="muted tiny center" style="margin-top:14px">Keine E-Mail nötig. Spielpunkte haben keinen Geldwert.</p></div></div>`;
  let mode = 'login';
  $('#seg').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    mode = b.dataset.m;
    $$('#seg button').forEach((x) => x.classList.toggle('on', x === b));
    $('#asub').textContent = mode === 'login' ? 'Anmelden' : 'Konto erstellen';
    $$('.reg').forEach((x) => x.classList.toggle('hide', mode === 'login'));
    $('#af [name=password]').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    $('#aerr').textContent = '';
  };
  $('#af').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), btn = $('#asub');
    btn.disabled = true; $('#aerr').textContent = '';
    try {
      const r = await api('/' + mode, { name: f.get('name'), password: f.get('password'), invite: f.get('invite') || undefined });
      S.me = r.me;
      await start();
    } catch (err) { $('#aerr').textContent = err.message; sfx('error'); btn.disabled = false; }
  };
}

// ---------- Rahmen ----------
function shell() {
  $('#app').innerHTML = `<div class="shell">
  <aside class="side"><div class="brand gold-t">LUCKY&nbsp;ARENA</div>
    ${NAV_SIDE.map(([k, l, i]) => `<a class="nav" data-k="${k}" href="#/${k}">${icon(i)}<span>${l}</span></a>`).join('')}
    <div class="sp"></div><div class="muted tiny" style="padding:0 12px">Virtuelle Punkte ohne Geldwert</div></aside>
  <div class="main">
    <header class="top"><div class="brand">LUCKY<b>ARENA</b></div><div class="grow"></div><div class="row" id="hdr"></div></header>
    <div id="roombar"></div><main id="view" class="view"></main>
  </div>
  <nav class="tabbar">${NAV.map(([k, l, i]) => `<a class="tab" data-k="${k}" href="#/${k}">${icon(i, 24)}<span>${l}</span></a>`).join('')}</nav></div>`;
  renderHeader();
}
function renderHeader() {
  const h = $('#hdr'); if (!h || !S.me) return;
  h.innerHTML = `<span class="pill" title="Punkte">${icon('coin', 18)}${num(S.me.points)}</span>
    <a class="pill lv" href="#/profile" title="Level">${icon('bolt', 16)}Lv ${S.me.level}</a>
    <a class="iconbtn" href="#/profile" aria-label="Profil" style="width:auto;height:auto;border:0;background:none">${avatar(S.me, 38)}</a>
    <a class="iconbtn" href="#/settings" aria-label="Einstellungen">${icon('cog', 20)}</a>`;
}
export function renderRoomBar() {
  const rb = $('#roombar'); if (!rb) return;
  const name = (location.hash.replace(/^#\/?/, '') || 'home').split('/')[0];
  rb.innerHTML = S.room && name !== 'play' ? `<div class="roombar" id="rbgo"><span>🎲 Du bist in Raum <b>${esc(S.room.code)}</b> · ${S.room.status === 'playing' ? 'Spiel läuft' : S.room.status === 'finished' ? 'Runde beendet' : 'Lobby'}</span><span class="link">Zurück ›</span></div>` : '';
  const go = $('#rbgo'); if (go) go.onclick = () => { location.hash = '#/play'; };
}

// ---------- Router ----------
async function route() {
  if (!S.me) return;
  const my = ++token;
  const parts = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  const name = views[parts[0]] ? parts[0] : 'home', arg = decodeURIComponent(parts[1] || '');
  try { cleanup?.(); } catch {} cleanup = null;
  $$('.nav,.tab').forEach((a) => a.classList.toggle('on', a.dataset.k === name && !(name === 'profile' && arg && arg !== S.me.name)));
  renderRoomBar();
  const el = $('#view');
  el.classList.remove('view'); void el.offsetWidth; el.classList.add('view');
  el.innerHTML = '<div class="stack"><div class="skel"></div><div class="skel"></div></div>';
  try {
    const c = await views[name](el, arg);
    if (my !== token) { try { c?.(); } catch {} return; }
    cleanup = c;
  } catch (e) { if (my === token) el.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
window.addEventListener('arena:me', () => { renderHeader(); });
window.addEventListener('arena:loggedout', () => { if (S.me) { S.me = null; S.ws?.close(); authScreen(); } });

// ---------- WebSocket ----------
function connect() {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  S.ws = ws;
  ws.onopen = () => {
    retry = 0; clearInterval(pingT);
    pingT = setInterval(() => send({ t: 'ping' }), 20000);
    const join = sessionStorage.getItem('arena_join');
    if (join) { sessionStorage.removeItem('arena_join'); send({ t: 'room.join', code: join }); }
  };
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    switch (m.t) {
      case 'room': { const prev = S.room; S.room = m.room; if (m.room) S.skew = m.room.now - Date.now(); onRoomState(prev, m.room); renderRoomBar(); break; }
      case 'levelup': levelUp(m.level, m.rank); refreshMe(); break;
      case 'ach': toast(`🏅 Erfolg: ${m.name} (+${m.xp} XP)`, 'gold'); sfx('coin'); break;
      case 'me.dirty': refreshMe(); break;
      case 'friends.dirty': if (m.from) toast(`👋 ${m.from} möchte dein Freund sein.`, 'gold'); window.dispatchEvent(new Event('arena:friends')); break;
      case 'error': toast(m.msg, 'bad'); sfx('error'); break;
    }
  };
  ws.onclose = () => { clearInterval(pingT); if (S.ws === ws && S.me) setTimeout(connect, Math.min(8000, 800 * 2 ** retry++)); };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me && (!S.ws || S.ws.readyState > 1)) { retry = 0; connect(); } });

// ---------- Start ----------
async function start() {
  S.cat = S.cat || await api('/catalog');
  shell(); connect();
  const fr = sessionStorage.getItem('arena_friend');
  if (fr) { sessionStorage.removeItem('arena_friend'); api('/friends/add', { name: fr }).then(() => toast('Freundschaftsanfrage gesendet.', 'good')).catch((e) => toast(e.message, 'bad')); }
  setMusic(S.prefs.music);
  await route();
}
async function init() {
  loadPrefs();
  const q = new URLSearchParams(location.search);
  if (q.get('join')) sessionStorage.setItem('arena_join', q.get('join').toUpperCase().slice(0, 8));
  if (q.get('friend')) sessionStorage.setItem('arena_friend', q.get('friend').slice(0, 16));
  if (q.size) history.replaceState(null, '', location.pathname + location.hash);
  try { S.me = (await api('/me')).me; await start(); } catch { await authScreen(); }
  $('#splash').classList.add('out');
  setTimeout(() => $('#splash').remove(), 600);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('click', (e) => { if (e.target.closest('.btn,.chip,.tab,.nav,.iconbtn')) sfx('click'); }, true);
init();
if ('serviceWorker' in navigator) { /* bewusst kein Service Worker: immer aktuelle Version */ }
