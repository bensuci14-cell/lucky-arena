'use strict';
// Spiellogik: Level, Katalog, Challenges, Community-Events, Erfolge, Belohnungen
const crypto = require('node:crypto');
const { get, all, run, tx, dayKey, berlinHour, addDays, weekStart } = require('./db');

const hooks = { notify() {}, online() { return false; } };

// ---------- Level ----------
const LEVEL_MAX = 100;
const needFor = (l) => Math.round(100 + 25 * (l - 1) + 0.5 * (l - 1) * (l - 1));
const cum = [0, 0];
for (let l = 2; l <= LEVEL_MAX; l++) cum[l] = cum[l - 1] + needFor(l - 1);
function levelInfo(xp) {
  let l = 1;
  while (l < LEVEL_MAX && xp >= cum[l + 1]) l++;
  const max = l >= LEVEL_MAX;
  return { level: l, xp, into: max ? 1 : xp - cum[l], span: max ? 1 : cum[l + 1] - cum[l], max };
}
const RANKS = [[1, 'Beginner'], [5, 'Lucky Player'], [10, 'Skilled Player'], [20, 'Fortune Hunter'], [30, 'Elite'], [50, 'Legend'], [75, 'Master of Luck'], [100, 'Arena Champion']];
const rankName = (l) => RANKS.filter((r) => l >= r[0]).pop()[1];

// ---------- Katalog ----------
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
const WEIGHTS = { common: 50, uncommon: 25, rare: 14, epic: 7, legendary: 3.5, mythic: 0.5 };
const REFUND = { common: 20, uncommon: 40, rare: 90, epic: 200, legendary: 450, mythic: 1000 };
const ITEMS = {};
const add = (type) => ([id, v, name, rarity, o]) => { ITEMS[id] = { id, type, name, rarity, v, ...(o || {}) }; };
const S = { starter: 1 }, X = { chest: false };

[
  ['av_smile', '🙂', 'Lächler', 'common', S], ['av_cool', '😎', 'Cooler Typ', 'common', S], ['av_cat', '🐱', 'Kätzchen', 'common', S],
  ['av_dog', '🐶', 'Hündchen', 'common'], ['av_frog', '🐸', 'Frosch', 'common'], ['av_monkey', '🐵', 'Äffchen', 'common'], ['av_panda', '🐼', 'Panda', 'common'],
  ['av_fox', '🦊', 'Fuchs', 'uncommon'], ['av_penguin', '🐧', 'Pinguin', 'uncommon'], ['av_owl', '🦉', 'Eule', 'uncommon'], ['av_octo', '🐙', 'Krake', 'uncommon'], ['av_tiger', '🐯', 'Tiger', 'uncommon'],
  ['av_lion', '🦁', 'Löwe', 'rare'], ['av_wolf', '🐺', 'Wolf', 'rare'], ['av_eagle', '🦅', 'Adler', 'rare'], ['av_ninja', '🥷', 'Ninja', 'rare'], ['av_mage', '🧙', 'Magier', 'rare'],
  ['av_dragon', '🐲', 'Drache', 'epic'], ['av_unicorn', '🦄', 'Einhorn', 'epic'], ['av_robot', '🤖', 'Roboter', 'epic'], ['av_alien', '👾', 'Pixel-Alien', 'epic'], ['av_vamp', '🧛', 'Vampir', 'epic'],
  ['av_crown', '👑', 'Königskrone', 'legendary'], ['av_crystal', '🔮', 'Kristallkugel', 'legendary'], ['av_peacock', '🦚', 'Pfau', 'legendary'],
  ['av_galaxy', '🌌', 'Kosmos', 'mythic'], ['av_trident', '🔱', 'Dreizack', 'mythic'], ['av_wyrm', '🐉', 'Urdrache', 'mythic'],
].forEach(add('avatar'));

[
  ['fr_plain', ['#4b4560', '#2c2740'], 'Schlicht', 'common', S], ['fr_slate', ['#8b8fa3', '#454a5c'], 'Schiefer', 'common'], ['fr_sand', ['#e7c99a', '#9c7a4a'], 'Sandstein', 'common'],
  ['fr_emerald', ['#34d399', '#047857'], 'Smaragd', 'uncommon'], ['fr_azure', ['#60a5fa', '#1d4ed8'], 'Azur', 'uncommon'],
  ['fr_ruby', ['#fb7185', '#9f1239'], 'Rubin', 'rare'], ['fr_amethyst', ['#c084fc', '#6d28d9'], 'Amethyst', 'rare'],
  ['fr_aurora', ['#38f9d7', '#a855f7', '#facc15'], 'Aurora', 'epic'], ['fr_flame', ['#fde047', '#f97316', '#dc2626'], 'Flammenring', 'epic'],
  ['fr_gold', ['#fff1a8', '#f5c542', '#a16207'], 'Goldglanz', 'legendary'], ['fr_royal', ['#f5c542', '#7c3aed', '#f5c542'], 'Königlich', 'legendary'],
  ['fr_cosmic', ['#f43f5e', '#f5c542', '#22d3ee', '#a855f7'], 'Kosmische Spirale', 'mythic', { anim: 1 }],
  ['fr_champ', ['#ffffff', '#f5c542', '#ffffff', '#f5c542'], 'Meisterrahmen', 'legendary', { chest: false, anim: 1 }],
].forEach(add('frame'));

[
  ['ti_newbie', 'Neuling', 'Neuling', 'common', S], ['ti_lucky', 'Glückspilz', 'Glückspilz', 'common'], ['ti_numbers', 'Zahlenfreund', 'Zahlenfreund', 'common'],
  ['ti_regular', 'Stammgast', 'Stammgast', 'uncommon'], ['ti_night', 'Nachtschwärmer', 'Nachtschwärmer', 'uncommon'],
  ['ti_pro', 'Bingo-Profi', 'Bingo-Profi', 'rare'], ['ti_whisper', 'Zahlenflüsterer', 'Zahlenflüsterer', 'rare'],
  ['ti_knight', 'Glücksritter', 'Glücksritter', 'epic'], ['ti_fate', 'Schicksalswender', 'Schicksalswender', 'epic'],
  ['ti_lord', 'Herr der Zahlen', 'Herr der Zahlen', 'legendary'], ['ti_keeper', 'Hüter des Glücks', 'Hüter des Glücks', 'legendary'],
  ['ti_deity', 'Arena-Gottheit', 'Arena-Gottheit', 'mythic'],
  ['ti_master', 'Bingo-Meister', 'Bingo-Meister', 'epic', X], ['ti_legend', 'Lucky Legend', 'Lucky Legend', 'legendary', X],
  ['ti_star', 'Community-Star', 'Community-Star', 'epic', X], ['ti_daily', 'Stammspieler', 'Stammspieler', 'rare', X],
].forEach(add('title'));

[
  ['bd_clover', '🍀', 'Kleeblatt', 'common'], ['bd_star', '⭐', 'Stern', 'common'], ['bd_target', '🎯', 'Volltreffer', 'uncommon'], ['bd_dice', '🎲', 'Würfel', 'uncommon'],
  ['bd_gem', '💎', 'Diamant', 'rare'], ['bd_fire', '🔥', 'Feuer', 'rare'], ['bd_bolt', '⚡', 'Blitz', 'epic'], ['bd_moon', '🌙', 'Mondlicht', 'epic'],
  ['bd_medal', '🏅', 'Medaille', 'legendary'], ['bd_comet', '💫', 'Sternschnuppe', 'legendary'], ['bd_rainbow', '🌈', 'Regenbogen', 'mythic'],
  ['bd_champ1', '🥇', 'Wochenchampion', 'legendary', X], ['bd_champ2', '🥈', 'Wochen-Zweiter', 'epic', X], ['bd_champ3', '🥉', 'Wochen-Dritter', 'rare', X],
].forEach(add('badge'));

[
  ['bg_night', ['#1d1236', '#0b0715'], 'Nachtviolett', 'common', S], ['bg_midnight', ['#101a3a', '#070b1c'], 'Mitternacht', 'common'], ['bg_forest', ['#0f2a22', '#06130f'], 'Waldlicht', 'common'],
  ['bg_ocean', ['#0b3b57', '#05141f'], 'Tiefsee', 'uncommon'], ['bg_ember', ['#4a1d12', '#140706'], 'Glut', 'uncommon'],
  ['bg_northern', ['#0f766e', '#4c1d95', '#0a0614'], 'Nordlicht', 'rare'], ['bg_rose', ['#9d3b6b', '#2a0f25', '#0a0510'], 'Rosenquarz', 'rare'],
  ['bg_stars', ['#312e81', '#0f0a2e', '#030208'], 'Sternenhimmel', 'epic'], ['bg_volcano', ['#b91c1c', '#3b0a0a', '#0a0303'], 'Vulkan', 'epic'],
  ['bg_goldrain', ['#8a6410', '#2b1d05', '#0a0703'], 'Goldregen', 'legendary'], ['bg_hall', ['#6d28d9', '#1e0b3a', '#f5c54233'], 'Königssaal', 'legendary'],
  ['bg_vortex', ['#f43f5e55', '#7c3aed', '#06b6d4', '#05030d'], 'Kosmischer Wirbel', 'mythic'],
].forEach(add('bg'));

[
  ['dc_sparkle', '✨', 'Funkeln', 'rare'], ['dc_snow', '❄️', 'Schneefall', 'rare'], ['dc_petals', '🌸', 'Blütenregen', 'epic'], ['dc_embers', '🔥', 'Glutfunken', 'epic'],
  ['dc_coins', '🪙', 'Münzregen', 'legendary'], ['dc_stars', '🌟', 'Sternenstaub', 'legendary'], ['dc_hearts', '💜', 'Violette Herzen', 'epic'], ['dc_aurora', '🪄', 'Zauberstaub', 'mythic'],
].forEach(add('deco'));

const CHEST_POOL = {};
for (const r of RARITIES) CHEST_POOL[r] = Object.values(ITEMS).filter((i) => i.rarity === r && !i.starter && i.chest !== false).map((i) => i.id);
const STARTERS = Object.values(ITEMS).filter((i) => i.starter).map((i) => i.id);

const randInt = (n) => crypto.randomInt(n);
function rollRarity(minRarity = 0) {
  const total = RARITIES.slice(minRarity).reduce((a, r) => a + WEIGHTS[r], 0);
  let x = (crypto.randomInt(1_000_000) / 1_000_000) * total;
  for (let i = minRarity; i < RARITIES.length; i++) { x -= WEIGHTS[RARITIES[i]]; if (x < 0) return RARITIES[i]; }
  return RARITIES[minRarity];
}

// ---------- Hilfen ----------
const activity = (icon, text) => {
  run('INSERT INTO activity(ts,icon,text) VALUES(?,?,?)', Date.now(), icon, text);
  run('DELETE FROM activity WHERE id < (SELECT MAX(id) FROM activity) - 200');
};
const levelOf = (u) => levelInfo(u.xp).level;
const card = (u) => ({ id: u.id, name: u.name, avatar: u.avatar, frame: u.frame, level: levelOf(u), title: u.title, badge: u.badge });

function grantItem(uid, item) {
  const it = ITEMS[item];
  if (!it) return { dup: false };
  const r = run('INSERT OR IGNORE INTO inventory(user_id,item,count,got) VALUES(?,?,1,?)', uid, item, Date.now());
  if (r.changes) return { dup: false };
  run('UPDATE inventory SET count=count+1 WHERE user_id=? AND item=?', uid, item);
  return { dup: true };
}

function addCounter(uid, key, amount = 1, day = dayKey()) {
  if (!amount) return;
  run('INSERT INTO counters(user_id,day,key,val) VALUES(?,?,?,?) ON CONFLICT(user_id,day,key) DO UPDATE SET val=val+excluded.val', uid, day, key, amount);
}
function counters(uid, day = dayKey()) {
  const o = {};
  for (const r of all('SELECT key,val FROM counters WHERE user_id=? AND day=?', uid, day)) o[r.key] = r.val;
  return o;
}

// Belohnung vergeben (XP / Punkte), Level-Ups melden
function award(uid, { xp = 0, pts = 0 } = {}) {
  const u = get('SELECT xp FROM users WHERE id=?', uid);
  if (!u) return null;
  const before = levelInfo(u.xp).level;
  run('UPDATE users SET xp=xp+?, points=points+? WHERE id=?', xp, pts, uid);
  if (xp) run('INSERT INTO xp_log(user_id,day,xp) VALUES(?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET xp=xp+excluded.xp', uid, dayKey(), xp);
  const after = levelInfo(u.xp + xp).level;
  if (after > before) {
    const name = get('SELECT name FROM users WHERE id=?', uid).name;
    if (after % 5 === 0 || RANKS.some((r) => r[0] === after)) activity('⬆️', `${name} hat Level ${after} erreicht (${rankName(after)})!`);
    hooks.notify(uid, { t: 'levelup', level: after, rank: rankName(after) });
  }
  hooks.notify(uid, { t: 'me.dirty' });
  return { before, after };
}

// ---------- Tägliche Challenges ----------
function seedOf(s) { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ch = (id, m, n, t, xp, pts, icon) => ({ id, m, n, t, xp, pts, icon });
const POOL_A = [ch('g2', 'games', 2, 'Schließe 2 Spiele ab', 60, 60, '🎲'), ch('g3', 'games', 3, 'Schließe 3 Spiele ab', 90, 80, '🎲'), ch('g5', 'games', 5, 'Schließe 5 Spiele ab', 150, 130, '🎲')];
const POOL_B = [ch('w1', 'wins', 1, 'Gewinne eine Bingo-Runde', 100, 90, '🏆'), ch('m25', 'marks', 25, 'Markiere 25 Zahlen auf deiner Karte', 80, 70, '🎯'), ch('m50', 'marks', 50, 'Markiere 50 Zahlen auf deiner Karte', 120, 100, '🎯'), ch('w2', 'wins', 2, 'Gewinne zwei Bingo-Runden', 180, 150, '🏆')];
const POOL_C = [ch('p80', 'pts', 80, 'Verdiene 80 Punkte durch Spiele', 70, 60, '🪙'), ch('p150', 'pts', 150, 'Verdiene 150 Punkte durch Spiele', 110, 90, '🪙'), ch('s1', 'social', 1, 'Spiele mit mindestens zwei anderen Mitgliedern', 100, 90, '🤝'), ch('s2', 'social', 2, 'Spiele zwei Runden mit mindestens zwei anderen', 140, 120, '🤝'), ch('c1', 'chests', 1, 'Öffne eine Glückstruhe', 60, 40, '🎁'), ch('e1', 'event', 1, 'Trage zum heutigen Community-Event bei', 80, 70, '🌍')];
const POOL_BONUS = [ch('bx_full', 'full_games', 1, 'Bonus: Spiele eine Runde „Voller Block“', 220, 200, '⭐'), ch('bx_x', 'x_games', 1, 'Bonus: Spiele eine Runde „X-Form“', 200, 180, '⭐'), ch('bx_w3', 'wins', 3, 'Bonus: Gewinne drei Runden an einem Tag', 300, 260, '⭐'), ch('bx_corn', 'corner_games', 1, 'Bonus: Spiele eine Runde „Vier Ecken“', 200, 180, '⭐')];
const ALL_BONUS = { xp: 100, pts: 120 };

function dailySet(day = dayKey()) {
  const r = rng(seedOf('ch' + day));
  const pick = (a) => a[Math.floor(r() * a.length)];
  return [pick(POOL_A), pick(POOL_B), pick(POOL_C), { ...pick(POOL_BONUS), bonus: true }];
}

// ---------- Community-Event (täglich wechselnd) ----------
const EVENTS = [
  { id: 'ev_games', m: 'games', goal: 20, t: 'Gemeinsam 20 Bingo-Spiele abschließen', icon: '🎲' },
  { id: 'ev_marks', m: 'marks', goal: 250, t: 'Gemeinsam 250 Zahlen markieren', icon: '🎯' },
  { id: 'ev_wins', m: 'wins', goal: 8, t: 'Gemeinsam 8 Bingo-Siege erspielen', icon: '🏆' },
  { id: 'ev_chests', m: 'chests', goal: 8, t: 'Gemeinsam 8 Glückstruhen öffnen', icon: '🎁' },
];
const EVENT_REWARD = { xp: 150, pts: 150 };
const todayEvent = (day = dayKey()) => EVENTS[Math.floor(rng(seedOf('ev' + day))() * EVENTS.length)];
function eventAdd(uid, metric, amount = 1) {
  const ev = todayEvent();
  if (ev.m !== metric || amount <= 0) return;
  const day = dayKey();
  run('INSERT INTO event_contrib(user_id,day,amount) VALUES(?,?,?) ON CONFLICT(user_id,day) DO UPDATE SET amount=amount+excluded.amount', uid, day, amount);
  run('INSERT INTO event_total(day,total) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET total=total+excluded.total', day, amount);
}
function eventState(uid) {
  const day = dayKey(), ev = todayEvent(day);
  const total = get('SELECT total FROM event_total WHERE day=?', day)?.total || 0;
  const mine = get('SELECT amount,claimed FROM event_contrib WHERE user_id=? AND day=?', uid, day) || { amount: 0, claimed: 0 };
  const contributors = get('SELECT COUNT(*) c FROM event_contrib WHERE day=?', day).c;
  return { id: ev.id, title: ev.t, icon: ev.icon, goal: ev.goal, total, mine: mine.amount, claimed: !!mine.claimed, done: total >= ev.goal, contributors, reward: EVENT_REWARD };
}

function challengeState(uid) {
  const day = dayKey(), c = counters(uid, day);
  const ev = get('SELECT amount FROM event_contrib WHERE user_id=? AND day=?', uid, day);
  const claimed = new Set(all('SELECT cid FROM claims WHERE user_id=? AND day=?', uid, day).map((r) => r.cid));
  const list = dailySet(day).map((d) => {
    const prog = d.m === 'event' ? (ev && ev.amount > 0 ? 1 : 0) : (c[d.m] || 0);
    return { id: d.id, title: d.t, icon: d.icon, bonus: !!d.bonus, target: d.n, progress: Math.min(prog, d.n), xp: d.xp, pts: d.pts, done: prog >= d.n, claimed: claimed.has(d.id) };
  });
  return { day, list, allClaimed: claimed.has('__all'), allBonus: ALL_BONUS, resetsAt: new Date(addDays(day, 1) + 'T00:00:00').getTime() };
}

function claimChallenge(uid, id) {
  return tx(() => {
    const state = challengeState(uid);
    const c = state.list.find((x) => x.id === id);
    if (!c) return { error: 'Unbekannte Aufgabe.' };
    if (!c.done) return { error: 'Aufgabe noch nicht erfüllt.' };
    const r = run('INSERT OR IGNORE INTO claims(user_id,day,cid) VALUES(?,?,?)', uid, state.day, id);
    if (!r.changes) return { error: 'Bereits eingelöst.' };
    award(uid, { xp: c.xp, pts: c.pts });
    run('UPDATE users SET challenges_done=challenges_done+1 WHERE id=?', uid);
    let allDone = false;
    const left = state.list.filter((x) => x.id !== id && !x.claimed).length;
    if (left === 0 && run('INSERT OR IGNORE INTO claims(user_id,day,cid) VALUES(?,?,?)', uid, state.day, '__all').changes) {
      award(uid, ALL_BONUS);
      allDone = true;
    }
    checkAchievements(uid);
    return { ok: true, xp: c.xp + (allDone ? ALL_BONUS.xp : 0), pts: c.pts + (allDone ? ALL_BONUS.pts : 0), all: allDone };
  });
}

function claimEvent(uid) {
  return tx(() => {
    const ev = eventState(uid);
    if (!ev.done) return { error: 'Das Community-Ziel ist noch nicht erreicht.' };
    if (ev.mine < 1) return { error: 'Du hast noch nichts beigetragen.' };
    const r = run('UPDATE event_contrib SET claimed=1 WHERE user_id=? AND day=? AND claimed=0', uid, dayKey());
    if (!r.changes) return { error: 'Bereits eingelöst.' };
    award(uid, EVENT_REWARD);
    run('UPDATE users SET events_done=events_done+1 WHERE id=?', uid);
    checkAchievements(uid);
    return { ok: true, ...EVENT_REWARD };
  });
}

// ---------- Erfolge ----------
const A = (id, name, desc, test, o = {}) => ({ id, name, desc, test, xp: 50, pts: 50, ...o });
const ACHIEVEMENTS = [
  A('first_game', 'Erste Runde', 'Schließe dein erstes Spiel mit anderen ab.', (u) => u.games >= 1, { xp: 30, pts: 30 }),
  A('first_win', 'First Win', 'Gewinne deinen ersten Sieg.', (u) => u.bingo_wins >= 1, { xp: 60, pts: 60 }),
  A('bingo_master', 'Bingo Master', 'Gewinne 10 Bingo-Runden.', (u) => u.bingo_wins >= 10, { xp: 250, pts: 250, item: 'ti_master' }),
  A('daily_player', 'Daily Player', 'Sei an 7 verschiedenen Tagen aktiv.', (u, x) => x.active >= 7, { xp: 120, pts: 120, item: 'ti_daily' }),
  A('lucky_legend', 'Lucky Legend', 'Erreiche Level 50.', (u) => levelOf(u) >= 50, { xp: 500, pts: 500, item: 'ti_legend' }),
  A('collector', 'Collector', 'Schalte 20 Sammlerstücke frei.', (u, x) => x.owned >= 20, { xp: 200, pts: 200 }),
  A('community_star', 'Community Star', 'Nimm an 10 Community-Events teil.', (u) => u.events_done >= 10, { xp: 300, pts: 300, item: 'ti_star' }),
  A('task_hunter', 'Aufgabenjäger', 'Schließe 15 Daily Challenges ab.', (u) => u.challenges_done >= 15, { xp: 150, pts: 150 }),
  A('chest_fan', 'Truhenfan', 'Öffne 10 Glückstruhen.', (u) => u.chests >= 10, { xp: 100, pts: 100 }),
  A('friend', 'Freunde fürs Leben', 'Schließe deine erste Freundschaft.', (u, x) => x.friends >= 1, { xp: 40, pts: 40 }),
  A('lvl10', 'Skilled Player', 'Erreiche Level 10.', (u) => levelOf(u) >= 10, { xp: 100, pts: 100 }),
  A('lvl20', 'Fortune Hunter', 'Erreiche Level 20.', (u) => levelOf(u) >= 20, { xp: 200, pts: 200 }),
  A('night_owl', 'Nachteule', 'Schließe nachts zwischen 2 und 5 Uhr ein Spiel ab.', (u, x, c) => c.hour >= 2 && c.hour < 5, { secret: 1, xp: 80, pts: 80 }),
  A('blitz', 'Blitz-Bingo', 'Gewinne innerhalb von 15 gezogenen Zahlen.', (u, x, c) => c.won && c.draws <= 15, { secret: 1, xp: 150, pts: 150 }),
  A('full_house', 'Voller Block', 'Gewinne eine Runde „Voller Block“.', (u, x, c) => c.won && c.variant === 'full', { secret: 1, xp: 150, pts: 150 }),
  A('mythic_find', 'Mythischer Fund', 'Ziehe ein mythisches Sammlerstück.', (u, x) => x.mythic >= 1, { secret: 1, xp: 300, pts: 300 }),
];

function checkAchievements(uid, ctx = {}) {
  let again = true, guard = 0;
  while (again && guard++ < 6) {
    again = false;
    const u = get('SELECT * FROM users WHERE id=?', uid);
    if (!u) return;
    const have = new Set(all('SELECT key FROM achievements WHERE user_id=?', uid).map((r) => r.key));
    const inv = all('SELECT item FROM inventory WHERE user_id=?', uid).map((r) => ITEMS[r.item]).filter(Boolean);
    const x = {
      active: get('SELECT COUNT(*) c FROM active_days WHERE user_id=?', uid).c,
      owned: inv.filter((i) => !i.starter).length,
      mythic: inv.filter((i) => i.rarity === 'mythic').length,
      friends: get("SELECT COUNT(*) c FROM friends WHERE (a=? OR b=?) AND status='accepted'", uid, uid).c,
    };
    for (const a of ACHIEVEMENTS) {
      if (have.has(a.id) || !a.test(u, x, ctx)) continue;
      if (!run('INSERT OR IGNORE INTO achievements(user_id,key,got) VALUES(?,?,?)', uid, a.id, Date.now()).changes) continue;
      if (a.item) grantItem(uid, a.item);
      award(uid, { xp: a.xp, pts: a.pts });
      if (!a.secret) activity('🏅', `${u.name} hat den Erfolg „${a.name}“ freigeschaltet.`);
      hooks.notify(uid, { t: 'ach', name: a.name, xp: a.xp, pts: a.pts });
      again = true;
    }
  }
}
function achievementList(uid) {
  const got = new Map(all('SELECT key,got FROM achievements WHERE user_id=?', uid).map((r) => [r.key, r.got]));
  return ACHIEVEMENTS.map((a) => {
    const at = got.get(a.id) || 0;
    if (a.secret && !at) return { id: a.id, secret: true, name: '???', desc: 'Geheimer Erfolg – finde heraus, wie man ihn freischaltet.', at: 0, xp: 0, pts: 0 };
    return { id: a.id, secret: !!a.secret, name: a.name, desc: a.desc, at, xp: a.xp, pts: a.pts, item: a.item || null };
  });
}

// ---------- Glückstruhen ----------
const CHEST_COST = { 1: 150, 5: 650 };
function openChests(uid, n) {
  const cost = CHEST_COST[n];
  if (!cost) return { error: 'Ungültige Auswahl.' };
  return tx(() => {
    if (!run('UPDATE users SET points=points-? WHERE id=? AND points>=?', cost, uid, cost).changes) return { error: 'Nicht genug Punkte.' };
    const u = get('SELECT pity,name FROM users WHERE id=?', uid);
    let pity = u.pity, refundTotal = 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      pity++;
      const minR = pity >= 10 ? 2 : 0;
      const rar = rollRarity(minR);
      if (RARITIES.indexOf(rar) >= 2) pity = 0;
      const pool = CHEST_POOL[rar];
      const id = pool[randInt(pool.length)];
      const { dup } = grantItem(uid, id);
      const refund = dup ? REFUND[rar] : 0;
      refundTotal += refund;
      out.push({ id, dup, refund });
      if (!dup && (rar === 'legendary' || rar === 'mythic')) activity(rar === 'mythic' ? '🌈' : '✨', `${u.name} hat „${ITEMS[id].name}“ (${rar === 'mythic' ? 'Mythic' : 'Legendary'}) gezogen!`);
    }
    run('UPDATE users SET pity=?, chests=chests+?, points=points+? WHERE id=?', pity, n, refundTotal, uid);
    addCounter(uid, 'chests', n);
    eventAdd(uid, 'chests', n);
    checkAchievements(uid);
    hooks.notify(uid, { t: 'me.dirty' });
    return { ok: true, items: out, refund: refundTotal, cost };
  });
}

// ---------- Wochen-Meisterschaft (wird beim ersten Aufruf der neuen Woche abgerechnet) ----------
function settleWeek() {
  const lastStart = addDays(weekStart(), -7);
  const key = 'settled_' + lastStart;
  if (get('SELECT 1 FROM meta WHERE key=?', key)) return;
  tx(() => {
    if (run('INSERT OR IGNORE INTO meta(key,val) VALUES(?,?)', key, String(Date.now())).changes === 0) return;
    const top = all('SELECT u.id,u.name,SUM(x.xp) s FROM xp_log x JOIN users u ON u.id=x.user_id WHERE x.day>=? AND x.day<? GROUP BY u.id HAVING s>0 ORDER BY s DESC LIMIT 3', lastStart, weekStart());
    const prizes = [['bd_champ1', 500], ['bd_champ2', 300], ['bd_champ3', 150]];
    top.forEach((r, i) => {
      grantItem(r.id, prizes[i][0]);
      if (i === 0) grantItem(r.id, 'fr_champ');
      award(r.id, { pts: prizes[i][1] });
      activity(['🥇', '🥈', '🥉'][i], `${r.name} wird Platz ${i + 1} der Wochen-Meisterschaft (${r.s} XP)!`);
    });
  });
}

module.exports = {
  hooks, LEVEL_MAX, levelInfo, rankName, RANKS, cum, ITEMS, RARITIES, STARTERS, REFUND, CHEST_COST, WEIGHTS,
  activity, card, levelOf, grantItem, addCounter, counters, award, dailySet, challengeState, claimChallenge,
  todayEvent, eventAdd, eventState, claimEvent, ACHIEVEMENTS, checkAchievements, achievementList, openChests, settleWeek,
};
