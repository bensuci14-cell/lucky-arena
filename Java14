// Kern: Zustand, API, Icons, Avatar-Darstellung, Toasts, Modals, Sound
export const S = { me: null, cat: null, room: null, ws: null, skew: 0, friendsDirty: 0, prefs: { sound: true, music: false, reduce: false } };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (n) => new Intl.NumberFormat('de-DE').format(n);

export async function api(path, body) {
  const post = body !== undefined;
  const r = await fetch('/api' + path, { method: post ? 'POST' : 'GET', headers: post ? { 'Content-Type': 'application/json' } : {}, body: post ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith('/login') && !path.startsWith('/register')) window.dispatchEvent(new Event('arena:loggedout'));
    const e = new Error(j.error || 'Etwas ist schiefgelaufen.'); e.status = r.status; throw e;
  }
  return j;
}

// ---------- Einstellungen ----------
export function loadPrefs() {
  try { Object.assign(S.prefs, JSON.parse(localStorage.getItem('arena_prefs') || '{}')); } catch {}
  if (localStorage.getItem('arena_prefs') === null && matchMedia('(prefers-reduced-motion: reduce)').matches) S.prefs.reduce = true;
  document.body.classList.toggle('reduce', S.prefs.reduce);
}
export function savePrefs() {
  try { localStorage.setItem('arena_prefs', JSON.stringify(S.prefs)); } catch {}
  document.body.classList.toggle('reduce', S.prefs.reduce);
  setMusic(S.prefs.music);
}

// ---------- Icons ----------
const P = {
  home: '<path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  play: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/>',
  daily: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18M9 15l2 2 4-4"/>',
  rank: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3"/>',
  collection: '<path d="M6 3h12l4 6-10 12L2 9zM2 9h20M9 3l-2 6 5 12 5-12-2-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5c0-1 1-1.5 2.5-1.5s2.5.5 2.5 1.7c0 2.3-5 1.3-5 3.6 0 1.2 1 1.7 2.5 1.7s2.5-.6 2.5-1.5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a7 7 0 0 1 4 6"/>',
  check: '<path d="m5 12 5 5 9-10"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 13h18M12 8c-3 0-5-1-5-3s3-2 5 3c2-5 5-5 5-3s-2 3-5 3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>',
  crown: '<path d="m3 8 4 4 5-7 5 7 4-4-2 11H5z"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>', news: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>',
};
export const icon = (n, s = 22) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- Katalog / Darstellung ----------
export const RLABEL = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mythic: 'Mythic' };
export const TYPES = { avatar: 'Avatare', frame: 'Rahmen', title: 'Titel', badge: 'Abzeichen', bg: 'Hintergründe', deco: 'Dekorationen' };
export const item = (id) => S.cat?.items[id];
export const frameCss = (id) => {
  const c = (item(id) || item('fr_plain')).v;
  return c.length > 3 ? `conic-gradient(${c.join(',')},${c[0]})` : `linear-gradient(135deg,${c.join(',')})`;
};
export const bgCss = (id) => { const c = (item(id) || item('bg_night')).v; return `linear-gradient(150deg,${c.join(',')})`; };
export function avatar(u, size = 48, lv = false) {
  const F = item(u.frame) || item('fr_plain'), A = item(u.avatar);
  return `<span class="avw"><span class="av ${F.anim ? 'spin' : ''}" style="--sz:${size}px;--fr:${frameCss(u.frame)}"><span class="av-in">${esc(A ? A.v : '🙂')}</span></span>${lv && u.level ? `<span class="lvbadge">${u.level}</span>` : ''}</span>`;
}
export const titleOf = (u) => esc(item(u.title)?.v || 'Neuling');
export const rar = (r) => `<span class="rar r-${r}">${RLABEL[r]}</span>`;
export function itemVisual(it) {
  if (it.type === 'avatar' || it.type === 'badge' || it.type === 'deco') return `<div class="ibig">${esc(it.v)}</div>`;
  if (it.type === 'frame') return `<div class="ibig"><span class="frameprev" style="--fr:${frameCss(it.id)}"></span></div>`;
  if (it.type === 'bg') return `<div class="ibig" style="width:100%"><div class="bgprev" style="background:${bgCss(it.id)}"></div></div>`;
  return `<div class="ibig"><span class="titleprev">${esc(it.v)}</span></div>`;
}
export function decoHTML(id) {
  const d = item(id);
  if (!d) return '';
  return `<div class="deco">${Array.from({ length: 9 }, (_, i) => `<span style="left:${(i * 11 + 4) % 96}%;animation-duration:${5 + (i % 4) * 1.6}s;animation-delay:${-i * 0.9}s">${esc(d.v)}</span>`).join('')}</div>`;
}
export const fmtTime = (s) => (s >= 3600 ? Math.floor(s / 3600) + ' Std ' + Math.floor((s % 3600) / 60) + ' Min' : Math.max(1, Math.floor(s / 60)) + ' Min');
export const ago = (ts) => {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min`;
  if (m < 1440) return `vor ${Math.floor(m / 60)} Std`;
  return `vor ${Math.floor(m / 1440)} Tg`;
};

// ---------- Toasts / Modals / Level-Up ----------
export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 3600);
}
export function modal(html, onClose) {
  closeModal();
  const bg = document.createElement('div');
  bg.className = 'modalbg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(bg);
  bg._onClose = onClose;
  return bg;
}
export function closeModal() { const m = $('#modal'); if (m) { m._onClose?.(); m.remove(); } }

const lvlQueue = [];
export function levelUp(level, rank) {
  lvlQueue.push({ level, rank });
  if (!$('.lvl')) showLvl();
}
function showLvl() {
  const d = lvlQueue.shift();
  if (!d) return;
  sfx('level');
  const el = document.createElement('div');
  el.className = 'lvl';
  const cols = ['#f5c542', '#a78bfa', '#fff2b8', '#c084fc'];
  const parts = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2, r = 140 + ((i * 37) % 160); return `<i class="p" style="--c:${cols[i % 4]};--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px"></i>`; }).join('');
  el.innerHTML = `${parts}<div><div class="up">LEVEL UP</div><div class="num">${d.level}</div><h2 class="gold-t">${esc(d.rank)}</h2><p class="muted small" style="margin-top:18px">Tippen zum Fortfahren</p></div>`;
  el.onclick = () => { el.remove(); showLvl(); };
  document.body.appendChild(el);
  setTimeout(() => { if (el.isConnected) { el.remove(); showLvl(); } }, 5000);
}

// ---------- Sound (WebAudio, keine Dateien nötig) ----------
let ctx = null;
const ac = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
function tone(f, t0, dur, type = 'sine', vol = 0.12) {
  const c = ac(), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, c.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
  o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
}
const SFX = {
  click: () => tone(520, 0, 0.06, 'triangle', 0.06), draw: () => { tone(660, 0, 0.12, 'sine', 0.12); tone(990, 0.07, 0.18, 'sine', 0.08); },
  mark: () => tone(760, 0, 0.08, 'triangle', 0.1), error: () => tone(180, 0, 0.18, 'sawtooth', 0.06),
  coin: () => { tone(988, 0, 0.1, 'square', 0.05); tone(1319, 0.08, 0.2, 'square', 0.05); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.11, 0.35, 'triangle', 0.13)),
  end: () => [440, 392, 330].forEach((f, i) => tone(f, i * 0.14, 0.3, 'sine', 0.1)),
  level: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.45, 'triangle', 0.13)),
  reveal: () => [330, 494, 659, 880].forEach((f, i) => tone(f, i * 0.09, 0.4, 'sine', 0.12)),
};
export function sfx(n) { if (!S.prefs.sound) return; try { SFX[n]?.(); } catch {} }
let musicTimer = null, step = 0;
export function setMusic(on) {
  clearInterval(musicTimer); musicTimer = null;
  if (!on) return;
  const scale = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.2];
  const play = () => {
    try {
      const base = [98, 98, 110, 82.4][Math.floor(step / 4) % 4];
      if (step % 4 === 0) tone(base, 0, 3.4, 'sine', 0.05);
      tone(scale[Math.floor(Math.random() * scale.length)], 0, 2.2, 'sine', 0.028);
      step++;
    } catch {}
  };
  play(); musicTimer = setInterval(play, 1700);
}
export const serverNow = () => Date.now() + S.skew;

// ---------- Gemeinsame Helfer ----------
export const send = (o) => { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); };
let meTimer = null;
export function refreshMe() {
  clearTimeout(meTimer);
  meTimer = setTimeout(async () => {
    try { S.me = (await api('/me')).me; window.dispatchEvent(new Event('arena:me')); } catch {}
  }, 250);
}
export const setMe = (me) => { if (me) { S.me = me; window.dispatchEvent(new Event('arena:me')); } };
