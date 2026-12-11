'use strict';
// Multiplayer-Bingo: Räume liegen im Speicher, Ergebnisse/Belohnungen werden serverseitig in der DB verbucht.
const crypto = require('node:crypto');
const { get, run, tx, dayKey, berlinHour } = require('./db');
const G = require('./game');

const rooms = new Map();      // code -> room
const userRoom = new Map();   // uid -> code
const VARIANTS = { line: 'Linie', corners: 'Vier Ecken', x: 'X-Form', full: 'Voller Block' };
const F = parseFloat(process.env.SPEED_FACTOR) || 1; // nur für Tests
const SPEEDS = { slow: 6000 * F, normal: 4000 * F, fast: 2500 * F };
const FREE = 12;
const DAILY_REWARD_CAP = 20;

const LINES = [];
for (let r = 0; r < 5; r++) LINES.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
for (let c = 0; c < 5; c++) LINES.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
LINES.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
const PATTERNS = { line: LINES, corners: [[0, 4, 20, 24]], x: [[0, 4, 6, 8, 12, 16, 18, 20, 24]], full: [[...Array(25).keys()]] };

const randInt = (n) => crypto.randomInt(n);
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makeCard() {
  const card = new Array(25).fill(0);
  for (let c = 0; c < 5; c++) {
    const nums = shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)).slice(0, 5);
    for (let r = 0; r < 5; r++) card[r * 5 + c] = nums[r];
  }
  card[FREE] = 0;
  return card;
}
function makeCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += abc[randInt(abc.length)];
    if (!rooms.has(c)) return c;
  }
}
const toGo = (room, p) => Math.min(...PATTERNS[room.variant].map((pat) => pat.filter((i) => !p.marks.has(i)).length));
const isWin = (room, p) => toGo(room, p) === 0;
const prof = (uid) => { const u = get('SELECT * FROM users WHERE id=?', uid); return { ...G.card(u), rank: G.rankName(G.levelOf(u)) }; };

function newPlayer(uid) {
  return { id: uid, ...prof(uid), card: makeCard(), marks: new Set([FREE]), auto: true, connected: true, offlineSince: 0, left: false };
}

// ---------- Zustand an Clients ----------
function publicState(room) {
  return {
    code: room.code, host: room.hostId, variant: room.variant, speed: room.speedKey, max: room.max, pub: room.pub,
    status: room.status, drawn: room.drawn, round: room.round, winners: room.winners, eligible: room.eligible,
    rewards: room.rewards, nextAt: room.status === 'playing' ? room.nextAt : 0, now: Date.now(),
    players: [...room.players.values()].map((p) => ({
      id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, level: p.level, rank: p.rank, badge: p.badge,
      connected: p.connected, left: p.left, toGo: p.left ? 25 : toGo(room, p), marks: p.marks.size - 1,
    })),
  };
}
function broadcast(room) {
  const base = publicState(room);
  for (const p of room.players.values()) {
    if (p.left) continue;
    G.hooks.notify(p.id, { t: 'room', room: { ...base, you: { card: p.card, marks: [...p.marks], auto: p.auto } } });
  }
}
const active = (room) => [...room.players.values()].filter((p) => !p.left);

// ---------- Raum-Lebenszyklus ----------
function createRoom(uid, opt = {}) {
  leaveRoom(uid);
  const code = makeCode();
  const room = {
    code, hostId: uid, variant: VARIANTS[opt.variant] ? opt.variant : 'line', speedKey: SPEEDS[opt.speed] ? opt.speed : 'normal',
    max: Math.min(12, Math.max(2, parseInt(opt.max, 10) || 8)), pub: opt.pub !== false,
    status: 'lobby', players: new Map(), drawn: [], drawnSet: new Set(), bag: [], timer: null, nextAt: 0, winners: [],
    eligible: false, rewards: {}, round: 1, startCount: 0, startedAt: 0, created: Date.now(),
  };
  room.speed = SPEEDS[room.speedKey];
  room.players.set(uid, newPlayer(uid));
  rooms.set(code, room);
  userRoom.set(uid, code);
  broadcast(room);
  return room;
}
function joinRoom(uid, codeRaw) {
  const code = String(codeRaw || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return { error: 'Raum nicht gefunden.' };
  const existing = room.players.get(uid);
  if (existing && !existing.left) { existing.connected = true; userRoom.set(uid, code); broadcast(room); return { room }; }
  if (room.status !== 'lobby') return { error: 'Das Spiel läuft bereits. Warte auf die nächste Runde.' };
  if (active(room).length >= room.max) return { error: 'Der Raum ist voll.' };
  leaveRoom(uid);
  room.players.set(uid, newPlayer(uid));
  userRoom.set(uid, code);
  broadcast(room);
  return { room };
}
function leaveRoom(uid) {
  const code = userRoom.get(uid);
  if (!code) return;
  userRoom.delete(uid);
  const room = rooms.get(code);
  if (!room) return;
  const p = room.players.get(uid);
  if (p) {
    if (room.status === 'playing') { p.left = true; p.marks = new Set([FREE]); } else room.players.delete(uid);
  }
  G.hooks.notify(uid, { t: 'room', room: null });
  afterLeave(room, uid);
}
function afterLeave(room, uid) {
  const act = active(room);
  if (!act.length) return destroy(room);
  if (room.hostId === uid) room.hostId = (act.find((p) => p.connected) || act[0]).id;
  broadcast(room);
}
function destroy(room) {
  clearTimeout(room.timer);
  rooms.delete(room.code);
  for (const p of room.players.values()) if (userRoom.get(p.id) === room.code) userRoom.delete(p.id);
}

function startGame(room, uid) {
  if (room.hostId !== uid) return { error: 'Nur der Host kann starten.' };
  if (room.status !== 'lobby') return { error: 'Bereits gestartet.' };
  for (const p of [...room.players.values()]) if (p.left) room.players.delete(p.id);
  room.status = 'playing';
  room.bag = shuffle(Array.from({ length: 75 }, (_, i) => i + 1));
  room.drawn = []; room.drawnSet = new Set(); room.winners = []; room.rewards = {};
  room.startCount = active(room).length;
  room.startedAt = Date.now();
  for (const p of room.players.values()) Object.assign(p, prof(p.id));
  schedule(room, 3500 * F);
  broadcast(room);
  return {};
}
function schedule(room, delay) {
  room.nextAt = Date.now() + delay;
  room.timer = setTimeout(() => draw(room), delay);
}
function draw(room) {
  if (room.status !== 'playing') return;
  const n = room.bag.pop();
  room.drawn.push(n); room.drawnSet.add(n);
  const winners = [];
  for (const p of active(room)) {
    if (!p.auto) continue;
    const i = p.card.indexOf(n);
    if (i >= 0) p.marks.add(i);
    if (isWin(room, p)) winners.push(p.id);
  }
  if (winners.length) return finish(room, winners);
  if (!room.bag.length) return finish(room, []);
  schedule(room, room.speed);
  broadcast(room);
}
function mark(room, uid, idx) {
  const p = room.players.get(uid);
  if (!p || p.left || room.status !== 'playing' || !Number.isInteger(idx) || idx < 0 || idx > 24 || idx === FREE) return;
  if (!room.drawnSet.has(p.card[idx])) return; // nur gezogene Zahlen dürfen markiert werden
  if (p.marks.has(idx)) p.marks.delete(idx); else p.marks.add(idx);
  if (isWin(room, p)) return finish(room, [uid]);
  broadcast(room);
}
function setAuto(room, uid, on) {
  const p = room.players.get(uid);
  if (!p || p.left) return;
  p.auto = !!on;
  if (p.auto && room.status === 'playing') {
    p.card.forEach((n, i) => { if (n && room.drawnSet.has(n)) p.marks.add(i); });
    if (isWin(room, p)) return finish(room, [uid]);
  }
  broadcast(room);
}

// ---------- Rundenende + Belohnungen (einmalig, in einer Transaktion) ----------
function finish(room, winners) {
  if (room.status !== 'playing') return;
  clearTimeout(room.timer);
  room.status = 'finished'; room.winners = winners; room.nextAt = 0;
  const act = active(room);
  room.eligible = room.startCount >= 2 && act.length >= 2;
  room.rewards = {};
  const dur = Math.max(1, Math.round((Date.now() - room.startedAt) / 1000));
  const hour = berlinHour();
  const day = dayKey();
  try {
    tx(() => {
      for (const p of act) {
        const won = winners.includes(p.id);
        const marks = p.marks.size - 1;
        run('UPDATE users SET playtime=playtime+? WHERE id=?', dur, p.id);
        let xp = 0, pts = 0;
        if (room.eligible) {
          const rr = G.counters(p.id, day).rr || 0;
          if (rr < DAILY_REWARD_CAP) {
            xp = 20 + (won ? 60 : 0) + (room.variant === 'full' ? 10 : 0);
            pts = 25 + (won ? 75 : 0);
            G.addCounter(p.id, 'rr', 1);
          }
          run('UPDATE users SET games=games+1, bingo_wins=bingo_wins+? WHERE id=?', won ? 1 : 0, p.id);
          G.addCounter(p.id, 'games', 1);
          G.addCounter(p.id, 'marks', marks);
          G.addCounter(p.id, 'pts', pts);
          if (won) G.addCounter(p.id, 'wins', 1);
          if (act.length >= 3) G.addCounter(p.id, 'social', 1);
          const vk = { full: 'full_games', x: 'x_games', corners: 'corner_games' }[room.variant];
          if (vk) G.addCounter(p.id, vk, 1);
          G.eventAdd(p.id, 'games', 1);
          G.eventAdd(p.id, 'marks', marks);
          if (won) G.eventAdd(p.id, 'wins', 1);
          G.award(p.id, { xp, pts });
        }
        run('INSERT INTO results(user_id,ts,variant,players,won,xp,pts,duration,rated) VALUES(?,?,?,?,?,?,?,?,?)', p.id, Date.now(), room.variant, act.length, won ? 1 : 0, xp, pts, dur, room.eligible ? 1 : 0);
        room.rewards[p.id] = { xp, pts, won };
        if (room.eligible) G.checkAchievements(p.id, { hour, won, draws: room.drawn.length, variant: room.variant });
      }
      if (room.eligible && winners.length) {
        const names = winners.map((id) => room.players.get(id)?.name).filter(Boolean).join(', ');
        G.activity('🏆', `${names} ${winners.length > 1 ? 'gewinnen' : 'gewinnt'} eine Runde Bingo (${VARIANTS[room.variant]}).`);
      }
    });
  } catch (e) { console.error('finish error', e); }
  for (const p of room.players.values()) Object.assign(p, prof(p.id));
  broadcast(room);
}
function again(room, uid) {
  if (room.hostId !== uid) return { error: 'Nur der Host kann eine neue Runde starten.' };
  if (room.status !== 'finished') return {};
  for (const p of [...room.players.values()]) {
    if (p.left || !p.connected) room.players.delete(p.id);
    else { p.card = makeCard(); p.marks = new Set([FREE]); }
  }
  room.status = 'lobby'; room.drawn = []; room.drawnSet = new Set(); room.winners = []; room.rewards = {}; room.eligible = false; room.round++;
  broadcast(room);
  return {};
}
function config(room, uid, o) {
  if (room.hostId !== uid || room.status !== 'lobby') return;
  if (VARIANTS[o.variant]) room.variant = o.variant;
  if (SPEEDS[o.speed]) { room.speedKey = o.speed; room.speed = SPEEDS[o.speed]; }
  if (typeof o.pub === 'boolean') room.pub = o.pub;
  if (o.max) room.max = Math.min(12, Math.max(Math.max(2, active(room).length), parseInt(o.max, 10) || room.max));
  broadcast(room);
}

// ---------- Verbindungsstatus ----------
function userConnected(uid) {
  const room = rooms.get(userRoom.get(uid));
  const p = room?.players.get(uid);
  if (p && !p.left) { p.connected = true; p.offlineSince = 0; broadcast(room); }
}
function userDisconnected(uid) {
  const room = rooms.get(userRoom.get(uid));
  const p = room?.players.get(uid);
  if (p) { p.connected = false; p.offlineSince = Date.now(); broadcast(room); }
}
setInterval(() => { // Aufräumen: Verbindungsabbrüche, verwaiste Räume
  const now = Date.now();
  for (const room of [...rooms.values()]) {
    for (const p of [...room.players.values()]) {
      if (p.left || p.connected) continue;
      const off = now - p.offlineSince;
      const limit = room.status === 'lobby' ? 45_000 : room.status === 'playing' ? 300_000 : 120_000;
      if (off > limit) {
        if (room.status === 'playing') { p.left = true; afterLeave(room, p.id); } else room.players.delete(p.id);
        if (userRoom.get(p.id) === room.code) userRoom.delete(p.id);
        if (room.status !== 'playing') afterLeave(room, p.id);
      }
    }
    if (!rooms.has(room.code)) continue;
    if (!active(room).length || (!active(room).some((p) => p.connected) && now - room.created > 600_000 && room.status !== 'playing')) destroy(room);
  }
}, 10_000).unref();

function listPublic() {
  return [...rooms.values()].filter((r) => r.pub && r.status === 'lobby' && active(r).length < r.max).map((r) => ({
    code: r.code, host: r.players.get(r.hostId)?.name || '?', variant: r.variant, players: active(r).length, max: r.max,
  })).slice(0, 20);
}
const roomOf = (uid) => rooms.get(userRoom.get(uid));

// Nachrichten der Clients
function onMessage(uid, m) {
  switch (m.t) {
    case 'room.create': createRoom(uid, m); break;
    case 'room.join': { const r = joinRoom(uid, m.code); if (r.error) G.hooks.notify(uid, { t: 'error', msg: r.error }); break; }
    case 'room.leave': leaveRoom(uid); break;
    default: {
      const room = roomOf(uid);
      if (!room) return;
      let r;
      if (m.t === 'room.start') r = startGame(room, uid);
      else if (m.t === 'room.again') r = again(room, uid);
      else if (m.t === 'room.config') config(room, uid, m);
      else if (m.t === 'room.mark') mark(room, uid, m.i);
      else if (m.t === 'room.auto') setAuto(room, uid, m.on);
      if (r && r.error) G.hooks.notify(uid, { t: 'error', msg: r.error });
    }
  }
}

module.exports = { VARIANTS, onMessage, userConnected, userDisconnected, listPublic, roomOf, publicState, rooms, leaveRoom, joinRoom, createRoom };
