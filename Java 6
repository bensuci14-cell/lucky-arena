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
  ['fr_plain', ['#4b4560', '#2c2740'], 'Schlicht', 'common', S], ['fr_slate', ['#8b8fa3', '#454a5c'
