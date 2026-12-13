'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { db, DATA_DIR, get, all, run, tx, dayKey, weekStart } = require('./db');
const G = require('./game');
const B = require('./bingo');
const WS = require('./ws');
const NEWS = require('./news');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const INVITE_CODE = (process.env.INVITE_CODE || '').trim();
const PUBLIC = path.join(__dirname, '..', 'public');
const SESSION_MS = 30 * 24 * 3600 * 1000;

// ---------- Hilfsfunktionen ----------
const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, (e, k) => (e ? rej(e) : res(k))));
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const parseCookies = (h) => Object.fromEntries(String(h || '').split(';').map((c) => c.trim().split(/=(.*)/s).slice(0, 2)).filter((x) => x[0]));
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 3600_000) hits.delete(k); }, 600_000).unref();

const NAME_RE = /^[A-Za-z0-9_.\-äöüÄÖÜß]{3,16}$/;
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);

function ownedCount(uid) {
  return all('SELECT item FROM inventory WHERE user_id=?', uid).filter((r) => G.ITEMS[r.item] && !G.ITEMS[r.item].starter).length;
}
function meView(u) {
  const li = G.levelInfo(u.xp);
  return {
    id: u.id, name: u.name, avatar: u.avatar, frame: u.frame, title: u.title, bg: u.bg, badge: u.badge, deco: u.deco, bio: u.bio,
    xp: u.xp, points: u.points, level: li.level, into: li.into, span: li.span, max: li.max, rank: G.rankName(li.level),
    stats: { games: u.games, wins: u.bingo_wins, playtime: u.playtime, challenges: u.challenges_done, events: u.events_done, chests: u.chests, owned: ownedCount(u.id) },
    created: u.created,
  };
}
function publicView(u) { const v = meView(u); delete v.points; return v; }

// ---------- Authentifizierung ----------
function startSession(res, req, uid) {
  const token = crypto.randomBytes(32).toString('base64url');
  run('INSERT INTO sessions(token_hash,user_id,created,expires) VALUES(?,?,?,?)', sha(token), uid, Date.now(), Date.now() + SESSION_MS);
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted ? '; Secure' : '';
  res.setHeader('Set-Cookie', `arena_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
}
function userFromCookie(cookieHeader) {
  const t = parseCookies(cookieHeader).arena_session;
  if (!t) return null;
  const s = get('SELECT user_id,expires FROM sessions WHERE token_hash=?', sha(t));
  if (!s || s.expires < Date.now()) return null;
  return { user: get('SELECT * FROM users WHERE id=?', s.user_id), hash: sha(t) };
}
function touchActive(uid) {
  run('INSERT OR IGNORE INTO active_days(user_id,day) VALUES(?,?)', uid, dayKey());
  run('UPDATE users SET last_seen=? WHERE id=?', Date.now(), uid);
}

// ---------- API ----------
const routes = {};
const R = (m, p, fn, auth = true) => { routes[m + ' ' + p] = { fn, auth }; };
const fail = (msg, code = 400) => { const e = new Error(msg); e.code = code; return e; };

R('GET', '/api/config', () => ({ inviteRequired: !!INVITE_CODE }), false);

R('POST', '/api/register', async ({ body, req, res }) => {
  const ip = clientIp(req);
  if (limited('reg:' + ip, 6, 3600_000)) throw fail('Zu viele Registrierungen. Bitte später erneut versuchen.', 429);
  if (INVITE_CODE && String(body.invite || '').trim() !== INVITE_CODE) throw fail('Ungültiger Einladungscode.', 403);
  const name = String(body.name || '').trim(), pw = String(body.password || '');
  if (!NAME_RE.test(name)) throw fail('Benutzername: 3–16 Zeichen (Buchstaben, Zahlen, _ . -).');
  if (pw.length < 8 || pw.length > 100) throw fail('Das Passwort muss mindestens 8 Zeichen lang sein.');
  if (get('SELECT 1 FROM users WHERE name=?', name)) throw fail('Dieser Benutzername ist bereits vergeben.', 409);
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = (await scrypt(pw, salt)).toString('hex');
  const uid = tx(() => {
    const r = run('INSERT INTO users(name,salt,hash,created) VALUES(?,?,?,?)', name, salt, hash, Date.now());
    const id = Number(r.lastInsertRowid);
    for (const it of G.STARTERS) run('INSERT INTO inventory(user_id,item,count,got) VALUES(?,?,1,?)', id, it, Date.now());
    G.award(id, { pts: 150 }); // Startguthaben: eine Truhe
    G.activity('👋', `${name} ist der Arena beigetreten.`);
    return id;
  });
  startSession(res, req, uid);
  touchActive(uid);
  return { me: meView(get('SELECT * FROM users WHERE id=?', uid)) };
}, false);

R('POST', '/api/login', async ({ body, req, res }) => {
  const ip = clientIp(req), name = String(body.name || '').trim();
  if (limited('login:' + ip, 15, 600_000) || limited('loginu:' + name.toLowerCase(), 10, 600_000)) throw fail('Zu viele Versuche. Bitte warte einige Minuten.', 429);
  const u = get('SELECT * FROM users WHERE name=?', name);
  const hash = await scrypt(String(body.password || '').slice(0, 100), u ? u.salt : 'x'.repeat(32));
  if (!u || !crypto.timingSafeEqual(hash, Buffer.from(u.hash, 'hex'))) throw fail('Benutzername oder Passwort ist falsch.', 401);
  startSession(res, req, u.id);
  touchActive(u.id);
  return { me: meView(u) };
}, false);

R('POST', '/api/logout', ({ session, res }) => {
  run('DELETE FROM sessions WHERE token_hash=?', session);
  res.setHeader('Set-Cookie', 'arena_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  return { ok: true };
});

R('POST', '/api/password', async ({ user, body, session }) => {
  if (limited('pw:' + user.id, 8, 600_000)) throw fail('Zu viele Versuche.', 429);
  const hash = await scrypt(String(body.old || '').slice(0, 100), user.salt);
  if (!crypto.timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) throw fail('Das aktuelle Passwort ist falsch.', 401);
  const pw = String(body.password || '');
  if (pw.length < 8 || pw.length > 100) throw fail('Das neue Passwort muss mindestens 8 Zeichen lang sein.');
  const salt = crypto.randomBytes(16).toString('hex');
  run('UPDATE users SET salt=?, hash=? WHERE id=?', salt, (await scrypt(pw, salt)).toString('hex'), user.id);
  run('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', user.id, session); // andere Geräte abmelden
  return { ok: true };
});

R('GET', '/api/catalog', () => ({
  items: G.ITEMS, rarities: G.RARITIES, ranks: G.RANKS, chestCost: G.CHEST_COST, refund: G.REFUND,
  variants: B.VARIANTS, weights: G.WEIGHTS,
}));

R('GET', '/api/me', ({ user }) => ({ me: meView(user) }));

R('GET', '/api/bootstrap', ({ user }) => {
  G.settleWeek();
  const results = all('SELECT ts,variant,players,won,xp,pts,rated FROM results WHERE user_id=? ORDER BY ts DESC LIMIT 5', user.id);
  const online = new Set(); // einfache Zählung online befindlicher Mitglieder
  for (const id of conns.keys()) online.add(id);
  return {
    me: meView(user), challenges: G.challengeState(user.id), event: G.eventState(user.id), results,
    activity: all('SELECT ts,icon,text FROM activity ORDER BY id DESC LIMIT 10'), rooms: B.listPublic(),
    news: NEWS, online: online.size, streak: streak(user.id),
  };
});

function streak(uid) {
  const days = new Set(all('SELECT day FROM active_days WHERE user_id=? ORDER BY day DESC LIMIT 60', uid).map((r) => r.day));
  let n = 0, d = dayKey();
  if (!days.has(d)) d = require('./db').addDays(d, -1);
  while (days.has(d)) { n++; d = require('./db').addDays(d, -1); }
  return n;
}

R('GET', '/api/rooms', () => ({ rooms: B.listPublic() }));
R('GET', '/api/challenges', ({ user }) => ({ challenges: G.challengeState(user.id), event: G.eventState(user.id), streak: streak(user.id) }));
R('POST', '/api/challenges/claim', ({ user, body }) => {
  const r = G.claimChallenge(user.id, String(body.id || ''));
  if (r.error) throw fail(r.error);
  return { ...r, me: meView(get('SELECT * FROM users WHERE id=?', user.id)), challenges: G.challengeState(user.id) };
});
R('POST', '/api/event/claim', ({ user }) => {
  const r = G.claimEvent(user.id);
  if (r.error) throw fail(r.error);
  return { ...r, me: meView(get('SELECT * FROM users WHERE id=?', user.id)), event: G.eventState(user.id) };
});

R('GET', '/api/collection', ({ user }) => {
  const owned = {};
  for (const r of all('SELECT item,count FROM inventory WHERE user_id=?', user.id)) owned[r.item] = r.count;
  return { owned, pity: user.pity, me: meView(user) };
});
R('POST', '/api/chest/open', ({ user, body }) => {
  const r = G.openChests(user.id, parseInt(body.n, 10));
  if (r.error) throw fail(r.error);
  return { ...r, me: meView(get('SELECT * FROM users WHERE id=?', user.id)) };
});
R('POST', '/api/profile/update', ({ user, body }) => {
  const slots = { avatar: 'avatar', frame: 'frame', title: 'title', bg: 'bg', badge: 'badge', deco: 'deco' };
  const upd = {};
  for (const [k, type] of Object.entries(slots)) {
    if (body[k] === undefined) continue;
    const id = String(body[k]);
    if (id === '' && (k === 'badge' || k === 'deco')) { upd[k] = ''; continue; }
    const it = G.ITEMS[id];
    if (!it || it.type !== type || !get('SELECT 1 FROM inventory WHERE user_id=? AND item=?', user.id, id)) throw fail('Dieser Gegenstand gehört dir nicht.', 403);
    upd[k] = id;
  }
  if (body.bio !== undefined) upd.bio = cleanText(body.bio, 140);
  const keys = Object.keys(upd);
  if (keys.length) run(`UPDATE users SET ${keys.map((k) => k + '=?').join(',')} WHERE id=?`, ...keys.map((k) => upd[k]), user.id);
  return { me: meView(get('SELECT * FROM users WHERE id=?', user.id)) };
});

R('GET', '/api/achievements', ({ user }) => ({ list: G.achievementList(user.id) }));

R('GET', '/api/profile', ({ user, query }) => {
  const name = String(query.get('name') || user.name);
  const u = get('SELECT * FROM users WHERE name=?', name);
  if (!u) throw fail('Spieler nicht gefunden.', 404);
  const own = u.id === user.id;
  const inv = all('SELECT item FROM inventory WHERE user_id=?', u.id).map((r) => G.ITEMS[r.item]).filter((i) => i && !i.starter);
  const byRarity = {};
  for (const i of inv) byRarity[i.rarity] = (byRarity[i.rarity] || 0) + 1;
  const ach = G.achievementList(u.id).filter((a) => a.at);
  let relation = 'none';
  if (!own) {
    const f = get('SELECT a,status FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', user.id, u.id, u.id, user.id);
    if (f) relation = f.status === 'accepted' ? 'friends' : f.a === user.id ? 'pending_out' : 'pending_in';
  }
  const lastRound = all('SELECT ts,variant,players,won FROM results WHERE user_id=? AND rated=1 ORDER BY ts DESC LIMIT 5', u.id);
  return { profile: own ? meView(u) : publicView(u), own, owned: inv.length, ownedTotal: Object.values(G.ITEMS).filter((i) => !i.starter).length, byRarity, achievements: ach, relation, online: conns.has(u.id), lastRound, streak: streak(u.id) };
});

R('GET', '/api/leaderboard', ({ query }) => {
  const cat = String(query.get('cat') || 'xp_all');
  const today = dayKey(), ws = weekStart();
  const base = 'SELECT u.id,u.name,u.avatar,u.frame,u.xp,';
  let rows;
  if (cat === 'xp_week') rows = all(base + 'SUM(x.xp) v FROM xp_log x JOIN users u ON u.id=x.user_id WHERE x.day>=? GROUP BY u.id HAVING v>0 ORDER BY v DESC, u.id LIMIT 50', ws);
  else if (cat === 'xp_day') rows = all(base + 'SUM(x.xp) v FROM xp_log x JOIN users u ON u.id=x.user_id WHERE x.day=? GROUP BY u.id HAVING v>0 ORDER BY v DESC, u.id LIMIT 50', today);
  else if (cat === 'challenges') rows = all(base + 'u.challenges_done v FROM users u WHERE v>0 ORDER BY v DESC, u.id LIMIT 50');
  else if (cat === 'bingo') rows = all(base + 'u.bingo_wins v FROM users u WHERE v>0 ORDER BY v DESC, u.id LIMIT 50');
  else rows = all(base + 'u.xp v FROM users u WHERE v>0 ORDER BY v DESC, u.id LIMIT 50');
  return { cat, rows: rows.map((r, i) => ({ rank: i + 1, id: r.id, name: r.name, avatar: r.avatar, frame: r.frame, level: G.levelInfo(r.xp).level, value: cat === 'level' ? G.levelInfo(r.xp).level : r.v })) };
});
// "Höchste Level" ist eine eigene Kategorie mit Level als Wert
routes['GET /api/leaderboard'].fn = ((orig) => (ctx) => {
  const out = orig(ctx);
  if (out.cat === 'level') out.rows = out.rows.map((r) => ({ ...r, value: r.level }));
  return out;
})(routes['GET /api/leaderboard'].fn);

// Freunde
function friendCard(id) { const u = get('SELECT * FROM users WHERE id=?', id); const r = B.roomOf(id); return { ...G.card(u), online: conns.has(id), roomCode: r && r.status === 'lobby' ? r.code : null }; }
R('GET', '/api/friends', ({ user }) => {
  const rows = all('SELECT a,b,status FROM friends WHERE a=? OR b=?', user.id, user.id);
  return {
    friends: rows.filter((r) => r.status === 'accepted').map((r) => friendCard(r.a === user.id ? r.b : r.a)).sort((x, y) => y.online - x.online || x.name.localeCompare(y.name)),
    incoming: rows.filter((r) => r.status === 'pending' && r.b === user.id).map((r) => friendCard(r.a)),
    outgoing: rows.filter((r) => r.status === 'pending' && r.a === user.id).map((r) => friendCard(r.b)),
  };
});
R('POST', '/api/friends/add', ({ user, body }) => {
  if (limited('fr:' + user.id, 20, 600_000)) throw fail('Zu viele Anfragen.', 429);
  const t = get('SELECT * FROM users WHERE name=?', String(body.name || '').trim());
  if (!t) throw fail('Spieler nicht gefunden.', 404);
  if (t.id === user.id) throw fail('Das bist du selbst.');
  const ex = get('SELECT a,status FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', user.id, t.id, t.id, user.id);
  if (ex) {
    if (ex.status === 'pending' && ex.a === t.id) { run("UPDATE friends SET status='accepted' WHERE a=? AND b=?", t.id, user.id); G.checkAchievements(user.id); G.checkAchievements(t.id); G.hooks.notify(t.id, { t: 'friends.dirty' }); return { ok: true, status: 'accepted' }; }
    throw fail(ex.status === 'accepted' ? 'Ihr seid bereits befreundet.' : 'Anfrage wurde schon gesendet.');
  }
  run('INSERT INTO friends(a,b,status,created) VALUES(?,?,?,?)', user.id, t.id, 'pending', Date.now());
  G.hooks.notify(t.id, { t: 'friends.dirty', from: user.name });
  return { ok: true, status: 'pending' };
});
R('POST', '/api/friends/respond', ({ user, body }) => {
  const id = parseInt(body.id, 10);
  if (body.accept) {
    if (!run("UPDATE friends SET status='accepted' WHERE a=? AND b=? AND status='pending'", id, user.id).changes) throw fail('Anfrage nicht gefunden.', 404);
    G.checkAchievements(user.id); G.checkAchievements(id);
  } else run("DELETE FROM friends WHERE a=? AND b=? AND status='pending'", id, user.id);
  G.hooks.notify(id, { t: 'friends.dirty' });
  return { ok: true };
});
R('POST', '/api/friends/remove', ({ user, body }) => {
  const id = parseInt(body.id, 10);
  run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)', user.id, id, id, user.id);
  G.hooks.notify(id, { t: 'friends.dirty' });
  return { ok: true };
});

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon' };
const statics = new Map();
function loadStatics(dir = PUBLIC, base = '') {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) { loadStatics(full, base + '/' + f.name); continue; }
    const buf = fs.readFileSync(full), ext = path.extname(f.name);
    statics.set(base + '/' + f.name, { buf, gz: /\.(html|css|js|svg|json|webmanifest)$/.test(ext) ? zlib.gzipSync(buf, { level: 9 }) : null, type: MIME[ext] || 'application/octet-stream', etag: '"' + sha(buf.toString('latin1')).slice(0, 16) + '"' });
  }
}
loadStatics();

const SEC = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
};
function sendJson(res, code, obj) {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC });
  res.end(b);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > 20_000) { reject(fail('Anfrage zu groß.', 413)); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { reject(fail('Ungültige Anfrage.')); } });
  });
}
const sameOrigin = (req) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/healthz') { res.writeHead(200); return res.end('ok'); }
    if (url.pathname.startsWith('/api/')) {
      const route = routes[req.method + ' ' + url.pathname];
      if (!route) return sendJson(res, 404, { error: 'Nicht gefunden.' });
      if (req.method === 'POST' && (!sameOrigin(req) || !String(req.headers['content-type']).startsWith('application/json'))) return sendJson(res, 403, { error: 'Verboten.' });
      const ctx = { req, res, query: url.searchParams, body: {}, user: null, session: null };
      if (route.auth) {
        const a = userFromCookie(req.headers.cookie);
        if (!a || !a.user) return sendJson(res, 401, { error: 'Nicht angemeldet.' });
        ctx.user = a.user; ctx.session = a.hash;
        touchActive(a.user.id);
      }
      if (req.method === 'POST') ctx.body = await readBody(req);
      return sendJson(res, 200, await route.fn(ctx));
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let p = url.pathname === '/' ? '/index.html' : url.pathname;
    let f = statics.get(p);
    if (!f && !path.extname(p)) { f = statics.get('/index.html'); p = '/index.html'; }
    if (!f) { res.writeHead(404, SEC); return res.end('Nicht gefunden'); }
    const h = { 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding', ...SEC };
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
    if (f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; res.writeHead(200, h); return res.end(f.gz); }
    res.writeHead(200, h); res.end(f.buf);
  } catch (e) {
    if (!e.code) console.error(e);
    if (!res.headersSent) sendJson(res, e.code || 500, { error: e.code ? e.message : 'Serverfehler.' });
  }
});

// ---------- WebSocket ----------
const conns = new Map(); // uid -> Set<Conn>
G.hooks.notify = (uid, msg) => { const s = conns.get(uid); if (s) for (const c of s) c.send(msg); };
G.hooks.online = (uid) => conns.has(uid);
function tellFriends(uid) {
  for (const r of all("SELECT a,b FROM friends WHERE (a=? OR b=?) AND status='accepted'", uid, uid)) {
    const f = r.a === uid ? r.b : r.a;
    if (conns.has(f)) G.hooks.notify(f, { t: 'friends.dirty' });
  }
}
server.on('upgrade', (req, socket) => {
  const url = new URL(req.url, 'http://x');
  const a = url.pathname === '/ws' && sameOrigin(req) ? userFromCookie(req.headers.cookie) : null;
  if (!a || !a.user) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
  const uid = a.user.id;
  const conn = WS.upgrade(req, socket, {
    message(c, text) {
      if (!c.allow()) return;
      let m; try { m = JSON.parse(text); } catch { return; }
      if (!m || typeof m.t !== 'string') return;
      if (m.t === 'ping') return c.send({ t: 'pong' });
      try { B.onMessage(uid, m); } catch (e) { console.error('ws error', e); }
    },
    close(c) {
      const s = conns.get(uid);
      if (!s) return;
      s.delete(c);
      if (!s.size) { conns.delete(uid); B.userDisconnected(uid); tellFriends(uid); }
    },
  });
  if (!conn) return;
  const first = !conns.has(uid);
  if (first) conns.set(uid, new Set());
  conns.get(uid).add(conn);
  conn.send({ t: 'hello', id: uid });
  const room = B.roomOf(uid);
  if (room) B.userConnected(uid); else conn.send({ t: 'room', room: null });
  if (first) tellFriends(uid);
});
setInterval(() => {
  for (const s of conns.values()) for (const c of s) { if (!c.alive) { c.terminate(); continue; } c.alive = false; c.ping(); }
}, 25_000).unref();

// ---------- Wartung: Sessions aufräumen, tägliche Sicherung ----------
function maintenance() {
  run('DELETE FROM sessions WHERE expires<?', Date.now());
  run('DELETE FROM counters WHERE day < ?', require('./db').addDays(dayKey(), -45));
  try {
    const dir = path.join(DATA_DIR, 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `arena-${dayKey()}.db`);
    if (!fs.existsSync(f)) db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    const old = fs.readdirSync(dir).filter((x) => x.endsWith('.db')).sort().slice(0, -7);
    for (const o of old) fs.unlinkSync(path.join(dir, o));
  } catch (e) { console.error('backup failed', e.message); }
}
setTimeout(maintenance, 15_000).unref();
setInterval(maintenance, 6 * 3600_000).unref();

server.listen(PORT, () => console.log(`LUCKY ARENA läuft auf Port ${PORT}${INVITE_CODE ? ' (Einladungscode aktiv)' : ''}`));
const stop = () => { server.close(); try { db.close(); } catch {} process.exit(0); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
