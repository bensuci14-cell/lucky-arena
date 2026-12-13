'use strict';
// SQLite-Datenbank (eingebautes node:sqlite, keine externen Pakete nötig)
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'arena.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  salt TEXT NOT NULL, hash TEXT NOT NULL,
  created INTEGER NOT NULL, last_seen INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 0,
  avatar TEXT NOT NULL DEFAULT 'av_smile', frame TEXT NOT NULL DEFAULT 'fr_plain',
  title TEXT NOT NULL DEFAULT 'ti_newbie', bg TEXT NOT NULL DEFAULT 'bg_night',
  badge TEXT NOT NULL DEFAULT '', deco TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '', pity INTEGER NOT NULL DEFAULT 0,
  games INTEGER NOT NULL DEFAULT 0, bingo_wins INTEGER NOT NULL DEFAULT 0,
  playtime INTEGER NOT NULL DEFAULT 0, challenges_done INTEGER NOT NULL DEFAULT 0,
  events_done INTEGER NOT NULL DEFAULT 0, chests INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS inventory(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, got INTEGER NOT NULL,
  PRIMARY KEY(user_id,item)
);
CREATE TABLE IF NOT EXISTS achievements(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL, got INTEGER NOT NULL, PRIMARY KEY(user_id,key)
);
CREATE TABLE IF NOT EXISTS counters(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, key TEXT NOT NULL, val INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id,day,key)
);
CREATE TABLE IF NOT EXISTS claims(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, cid TEXT NOT NULL, PRIMARY KEY(user_id,day,cid)
);
CREATE TABLE IF NOT EXISTS xp_log(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,day)
);
CREATE INDEX IF NOT EXISTS xp_log_day ON xp_log(day);
CREATE TABLE IF NOT EXISTS active_days(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, PRIMARY KEY(user_id,day)
);
CREATE TABLE IF NOT EXISTS friends(
  a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL,
  PRIMARY KEY(a,b)
);
CREATE TABLE IF NOT EXISTS results(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ts INTEGER NOT NULL, variant TEXT NOT NULL, players INTEGER NOT NULL,
  won INTEGER NOT NULL, xp INTEGER NOT NULL, pts INTEGER NOT NULL, duration INTEGER NOT NULL,
  rated INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS results_user ON results(user_id, ts DESC);
CREATE TABLE IF NOT EXISTS activity(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, icon TEXT NOT NULL DEFAULT '', text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS event_total(day TEXT PRIMARY KEY, total INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS event_contrib(
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id,day)
);
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, val TEXT NOT NULL);
`);

const cache = new Map();
function st(sql) {
  let s = cache.get(sql);
  if (!s) { s = db.prepare(sql); cache.set(sql, s); }
  return s;
}
const get = (sql, ...a) => st(sql).get(...a);
const all = (sql, ...a) => st(sql).all(...a);
const run = (sql, ...a) => st(sql).run(...a);

// Transaktionen (verschachtelbar über Savepoints). Funktion muss synchron sein.
let depth = 0;
function tx(fn) {
  const outer = depth === 0;
  const sp = 'sp' + depth;
  depth++;
  db.exec(outer ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
  try {
    const r = fn();
    db.exec(outer ? 'COMMIT' : `RELEASE ${sp}`);
    depth--;
    return r;
  } catch (e) {
    try { db.exec(outer ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`); } catch {}
    depth--;
    throw e;
  }
}

// Zeit: Spieltage laufen nach deutscher Zeit
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' });
const dayKey = (ts = Date.now()) => dayFmt.format(ts);
const berlinHour = (ts = Date.now()) => parseInt(hourFmt.format(ts), 10);
function addDays(day, n) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function weekStart(day = dayKey()) {
  const d = new Date(day + 'T12:00:00Z');
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}

module.exports = { db, DATA_DIR, get, all, run, tx, dayKey, berlinHour, addDays, weekStart };
