// Alle Seiten: Home, Play, Daily, Rangliste, Sammlung, Profil, Einstellungen
import { S, $, $$, api, esc, num, icon, avatar, titleOf, item, rar, RLABEL, TYPES, itemVisual, bgCss, frameCss, decoHTML, fmtTime, ago, toast, modal, closeModal, sfx, send, setMe, savePrefs } from './core.js';
import { mountRoom, copy } from './bingo.js';

const VNAME = { line: 'Linie', corners: 'Vier Ecken', x: 'X-Form', full: 'Voller Block' };
const xpbar = (u) => `<div class="bar"><i style="width:${u.max ? 100 : Math.round((u.into / u.span) * 100)}%"></i></div>`;
const nextRank = (lv) => { const r = S.cat.ranks.find((x) => x[0] > lv); return r ? `Nächster Rang: ${r[1]} (Lv ${r[0]})` : 'Höchster Rang erreicht'; };

function hero(u, extra = '') {
  return `<div class="card hero glow" style="background:linear-gradient(#0a061499,#0a061466),${bgCss(u.bg)}">${decoHTML(u.deco)}
    <div class="in">${avatar(u, 72)}<div class="grow"><h1 class="ell">${esc(u.name)} ${u.badge ? esc(item(u.badge)?.v || '') : ''}</h1><div class="title-t">${titleOf(u)}</div><div class="small muted">${esc(u.rank)}</div></div>
    <div class="center"><div class="lvl-n gold-t" style="font-size:2rem;line-height:1">${u.level}</div><div class="tiny muted">LEVEL</div></div></div>
    <div style="position:relative;margin-top:14px">${xpbar(u)}<div class="row between tiny muted" style="margin-top:5px"><span>${u.max ? 'MAX' : num(u.into) + ' / ' + num(u.span) + ' XP'}</span><span>${nextRank(u.level)}</span></div></div>${extra}</div>`;
}
const roomRows = (rooms) => rooms.length ? rooms.map((r) => `<div class="li"><div class="grow"><div class="t">${esc(r.host)}s Raum</div><div class="s">${VNAME[r.variant]} · ${r.players}/${r.max} Spieler</div></div><button class="btn gold sm" data-join="${esc(r.code)}">Beitreten</button></div>`).join('') : '<div class="empty small">Gerade keine offenen Räume.<br>Erstelle den ersten!</div>';
const resultRow = (r) => `<div class="li"><span style="font-size:1.4rem">${r.won ? '🏆' : '🎲'}</span><div class="grow"><div class="t">${r.won ? 'Sieg' : 'Teilgenommen'} · ${VNAME[r.variant]}</div><div class="s">${r.rated ? r.players + ' Spieler' : 'Übungsrunde'} · ${ago(r.ts)}</div></div>${r.rated ? `<span class="rew">+${r.xp} XP</span>` : ''}</div>`;
const berlinLeft = () => { // Sekunden bis Mitternacht (Europe/Berlin)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return 86400 - (+p.hour * 3600 + +p.minute * 60 + +p.second);
};
const hms = (s) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':');
const joinCode = (code) => { send({ t: 'room.join', code }); };

function challengeCard(c) {
  const pct = Math.round((c.progress / c.target) * 100);
  return `<div class="ch ${c.bonus ? 'bonus' : ''} ${c.done ? 'done' : ''}"><div class="em">${c.icon}</div><div class="grow"><div class="t" style="font-weight:700">${esc(c.title)}</div>
    <div class="bar thin" style="margin:7px 0 5px"><i style="width:${pct}%"></i></div>
    <div class="row between"><span class="tiny muted">${c.progress} / ${c.target}</span><span class="rew">+${c.xp} XP · ${icon('coin', 13)} ${c.pts}</span></div></div>
    ${c.claimed ? `<span style="color:var(--good)">${icon('check', 24)}</span>` : c.done ? `<button class="btn gold sm" data-claim="${c.id}">Abholen</button>` : ''}</div>`;
}

export const views = {
  // ---------------- HOME ----------------
  async home(el) {
    const d = await api('/bootstrap'); setMe(d.me);
    const u = d.me, ch = d.challenges.list, ev = d.event, claimable = ch.filter((c) => c.done && !c.claimed).length + (ev.done && ev.mine && !ev.claimed ? 1 : 0);
    el.innerHTML = `<div class="stack">
      ${hero(u, `<div class="row wrap" style="position:relative;margin-top:14px"><span class="pill">${icon('coin', 16)} ${num(u.points)} Punkte</span><span class="pill">🔥 ${d.streak} Tage Serie</span><span class="pill">${icon('users', 16)} ${d.online} online</span><div class="grow"></div><a class="btn gold" href="#/play">Jetzt spielen</a></div>`)}
      <div class="grid g2">
        <div class="card"><div class="head"><h3>Tägliche Aufgaben</h3><a class="link" href="#/daily">${claimable ? `${claimable} abholbar` : 'Alle ansehen'}</a></div>
          <div class="list">${ch.map((c) => `<div class="li"><span style="font-size:1.3rem">${c.icon}</span><div class="grow"><div class="t ell" style="font-size:.9rem">${esc(c.title)}</div><div class="bar thin" style="margin-top:6px"><i style="width:${Math.round((c.progress / c.target) * 100)}%"></i></div></div>${c.claimed ? `<span style="color:var(--good)">${icon('check', 20)}</span>` : `<span class="tiny muted">${c.progress}/${c.target}</span>`}</div>`).join('')}</div></div>
        <div class="card"><div class="head"><h3>Verfügbare Räume</h3><a class="link" href="#/play">Raum erstellen</a></div><div class="list" id="rooms">${roomRows(d.rooms)}</div></div>
        <div class="card glow"><div class="head"><h3>Community-Event</h3><span class="tiny muted">heute</span></div>
          <div class="row"><span style="font-size:1.8rem">${ev.icon}</span><div class="grow"><div style="font-weight:700">${esc(ev.title)}</div><div class="bar thin" style="margin:8px 0 4px"><i style="width:${Math.min(100, Math.round((ev.total / ev.goal) * 100))}%"></i></div><div class="tiny muted">${ev.total} / ${ev.goal} · du: ${ev.mine}</div></div></div></div>
        <div class="card"><div class="head"><h3>Letzte Ergebnisse</h3></div><div class="list">${d.results.length ? d.results.map(resultRow).join('') : '<div class="empty small">Noch keine Runden gespielt.</div>'}</div></div>
        <div class="card"><div class="head"><h3>Community-Aktivität</h3></div><div class="list">${d.activity.length ? d.activity.map((a) => `<div class="li"><span>${esc(a.icon)}</span><div class="grow small">${esc(a.text)}</div><span class="tiny muted">${ago(a.ts)}</span></div>`).join('') : '<div class="empty small">Noch nichts los.</div>'}</div></div>
        <div class="card"><div class="head"><h3>${icon('news', 18)} News</h3></div><div class="list">${d.news.map((n) => `<div class="li" style="align-items:flex-start"><div><div class="t">${esc(n.title)}</div><div class="s">${esc(n.text)}</div><div class="tiny muted" style="margin-top:3px">${esc(n.date)}</div></div></div>`).join('')}</div></div>
      </div></div>`;
    el.onclick = (e) => { const j = e.target.closest('[data-join]'); if (j) joinCode(j.dataset.join); };
    const iv = setInterval(async () => { try { const r = await api('/rooms'); const n = $('#rooms'); if (n) n.innerHTML = roomRows(r.rooms); } catch {} }, 6000);
    return () => { clearInterval(iv); el.onclick = null; };
  },

  // ---------------- PLAY ----------------
  async play(el) {
    let mode = S.room ? 'room' : 'menu', inner = null;
    const mount = () => { try { inner?.(); } catch {} el.onclick = null; mode = S.room ? 'room' : 'menu'; inner = S.room ? mountRoom(el) : menu(el); };
    const on = () => { if ((S.room ? 'room' : 'menu') !== mode) mount(); };
    window.addEventListener('arena:room', on);
    mount();
    return () => { window.removeEventListener('arena:room', on); try { inner?.(); } catch {} };
  },

  // ---------------- DAILY ----------------
  async daily(el) {
    let d = await api('/challenges');
    const draw = () => {
      const c = d.challenges, ev = d.event, done = c.list.filter((x) => x.claimed).length;
      el.innerHTML = `<div class="page-title"><h1>Daily Challenges</h1><span class="pill" id="reset">${icon('clock', 16)} <span id="rt">${hms(berlinLeft())}</span></span></div>
        <div class="stack">
        <div class="card"><div class="head"><h3>Heute · ${done}/${c.list.length} erledigt</h3><span class="tiny muted">🔥 ${d.streak} Tage Serie</span></div>
          <div class="list">${c.list.map(challengeCard).join('')}</div>
          <div class="ch ${c.allClaimed ? 'done' : ''}" style="margin-top:10px"><div class="em">🎁</div><div class="grow"><div class="t" style="font-weight:700">Tages-Komplettbonus</div><div class="small muted">Löse alle Aufgaben ein und erhalte zusätzlich +${c.allBonus.xp} XP und ${c.allBonus.pts} Punkte.</div></div>${c.allClaimed ? `<span style="color:var(--good)">${icon('check', 24)}</span>` : ''}</div></div>
        <div class="card glow"><div class="head"><h3>Community-Event</h3><span class="tiny muted">${ev.contributors} Teilnehmer</span></div>
          <div class="row"><span style="font-size:2rem">${ev.icon}</span><div class="grow"><div style="font-weight:700">${esc(ev.title)}</div>
          <div class="bar" style="margin:10px 0 5px"><i style="width:${Math.min(100, Math.round((ev.total / ev.goal) * 100))}%"></i></div><div class="row between tiny muted"><span>${ev.total} / ${ev.goal} gemeinsam</span><span>Dein Beitrag: ${ev.mine}</span></div></div></div>
          <div class="row between" style="margin-top:12px"><span class="rew">Belohnung: +${ev.reward.xp} XP · ${icon('coin', 13)} ${ev.reward.pts}</span>
          ${ev.claimed ? `<span style="color:var(--good)">${icon('check', 22)} Eingelöst</span>` : ev.done && ev.mine > 0 ? '<button class="btn gold sm" data-evclaim>Abholen</button>' : `<span class="tiny muted">${ev.done ? 'Spiele mit, um teilzunehmen' : 'Gemeinsam das Ziel erreichen'}</span>`}</div></div>
        <div class="card"><div class="row"><span style="font-size:1.6rem">🏆</span><div class="grow"><div style="font-weight:700">Wochen-Meisterschaft</div><div class="small muted">Sammle diese Woche die meisten XP: Die Top 3 erhalten ein exklusives Abzeichen und Bonuspunkte.</div></div><a class="btn ghost sm" href="#/rank">Rangliste</a></div></div></div>`;
    };
    draw();
    el.onclick = async (e) => {
      const b = e.target.closest('[data-claim],[data-evclaim]'); if (!b) return;
      b.disabled = true;
      try {
        const r = b.dataset.claim ? await api('/challenges/claim', { id: b.dataset.claim }) : await api('/event/claim', {});
        setMe(r.me); if (r.challenges) d.challenges = r.challenges; if (r.event) d.event = r.event;
        toast(`+${r.xp} XP · +${r.pts} Punkte${r.all ? ' (inkl. Tagesbonus!)' : ''}`, 'gold'); sfx('coin'); draw();
      } catch (err) { toast(err.message, 'bad'); b.disabled = false; }
    };
    let day = d.challenges.day;
    const iv = setInterval(async () => {
      const t = $('#rt'); if (t) t.textContent = hms(berlinLeft());
      if (berlinLeft() > 86395) { try { d = await api('/challenges'); if (d.challenges.day !== day) { day = d.challenges.day; draw(); toast('Neue tägliche Aufgaben!', 'gold'); } } catch {} }
    }, 1000);
    return () => { clearInterval(iv); el.onclick = null; };
  },

  // ---------------- RANGLISTE ----------------
  async rank(el, arg) {
    const CATS = [['xp_all', 'Gesamt', 'XP'], ['xp_week', 'Diese Woche', 'XP'], ['xp_day', 'Heute', 'XP'], ['level', 'Höchste Level', 'Level'], ['challenges', 'Challenges', 'Aufgaben'], ['bingo', 'Bingo-Siege', 'Siege']];
    let cat = sessionStorage.getItem('arena_cat') || 'xp_all';
    const load = async () => {
      const unit = CATS.find((c) => c[0] === cat)[2];
      const rows = (await api('/leaderboard?cat=' + cat)).rows;
      const top = rows.slice(0, 3), rest = rows.slice(3);
      const pod = (r, p) => r ? `<div class="pod p${p}" data-u="${esc(r.name)}"><div class="medal">${['🥇', '🥈', '🥉'][p - 1]}</div>${avatar(r, p === 1 ? 68 : 54, true)}<div class="pn ell">${esc(r.name)}</div><div class="pv">${num(r.value)}</div><div class="tiny muted">${unit}</div></div>` : '<div></div>';
      const mine = rows.find((r) => r.id === S.me.id);
      $('#lb').innerHTML = rows.length ? `<div class="podium">${pod(top[1], 2)}${pod(top[0], 1)}${pod(top[2], 3)}</div>
        <div class="list">${rest.map((r) => `<div class="li ${r.id === S.me.id ? 'me' : ''}" data-u="${esc(r.name)}" style="cursor:pointer"><span class="rk">${r.rank}</span>${avatar(r, 38, true)}<div class="grow t ell">${esc(r.name)}</div><b>${num(r.value)}</b><span class="tiny muted">${unit}</span></div>`).join('')}</div>
        ${mine ? '' : '<p class="muted small center" style="margin-top:12px">Du bist hier noch nicht platziert – spiele eine Runde!</p>'}` : '<div class="card empty">Noch keine Einträge. Sei der Erste!</div>';
    };
    el.innerHTML = `<div class="page-title"><h1>Rangliste</h1></div><div class="chips" id="cats">${CATS.map(([k, l]) => `<button class="chip ${k === cat ? 'on' : ''}" data-cat="${k}">${l}</button>`).join('')}</div><div id="lb" style="margin-top:10px"><div class="skel"></div></div>`;
    await load();
    el.onclick = (e) => {
      const c = e.target.closest('[data-cat]'), u = e.target.closest('[data-u]');
      if (c) { cat = c.dataset.cat; sessionStorage.setItem('arena_cat', cat); $$('#cats .chip').forEach((x) => x.classList.toggle('on', x === c)); load(); }
      else if (u) location.hash = '#/profile/' + encodeURIComponent(u.dataset.u);
    };
    return () => { el.onclick = null; };
  },

  // ---------------- SAMMLUNG ----------------
  async collection(el) {
    let filter = 'all', d = await api('/collection');
    const items = Object.values(S.cat.items), order = S.cat.rarities;
    const draw = () => {
      const owned = d.owned, total = items.filter((i) => !i.starter).length, have = items.filter((i) => !i.starter && owned[i.id]).length, me = S.me;
      const list = items.filter((i) => filter === 'all' || i.type === filter).sort((a, b) => order.indexOf(b.rarity) - order.indexOf(a.rarity) || (owned[b.id] ? 1 : 0) - (owned[a.id] ? 1 : 0));
      const eq = new Set([me.avatar, me.frame, me.title, me.bg, me.badge, me.deco]);
      el.innerHTML = `<div class="page-title"><h1>Sammlung</h1><span class="pill">${icon('coin', 16)} ${num(me.points)}</span></div><div class="stack">
        <div class="card glow"><div class="row"><div class="chest">🎁</div><div class="grow"><h3>Glückstruhe</h3><div class="small muted">Enthält zufällige kosmetische Gegenstände. Doppelte werden in Punkte umgewandelt.</div></div></div>
          <div class="grid g2" style="margin-top:12px"><button class="btn gold" data-chest="1" ${me.points < S.cat.chestCost[1] ? 'disabled' : ''}>1× öffnen · ${S.cat.chestCost[1]} ${icon('coin', 16)}</button><button class="btn violet" data-chest="5" ${me.points < S.cat.chestCost[5] ? 'disabled' : ''}>5× öffnen · ${S.cat.chestCost[5]} ${icon('coin', 16)}</button></div>
          <details style="margin-top:10px"><summary>Gewinnchancen</summary><div class="small muted" style="margin-top:6px">${order.map((r) => `${RLABEL[r]}: ${S.cat.weights[r]}%`).join(' · ')}<br>Garantie: spätestens nach ${10 - d.pity} weiteren Truhen mindestens ein Rare.</div></details></div>
        <div class="card"><div class="row between"><b>Gesammelt</b><span class="muted small">${have} / ${total}</span></div><div class="bar thin" style="margin-top:8px"><i style="width:${Math.round((have / total) * 100)}%"></i></div></div>
        <div class="chips">${[['all', 'Alle'], ...Object.entries(TYPES)].map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
        <div class="items">${list.map((i) => `<div class="item r-${i.rarity} ${owned[i.id] ? '' : 'locked'} ${eq.has(i.id) ? 'eq' : ''}" data-i="${i.id}">${owned[i.id] > 1 ? `<span class="cnt">×${owned[i.id]}</span>` : ''}${itemVisual(i)}${i.type === 'title' ? '' : `<div class="nm">${esc(i.name)}</div>`}${rar(i.rarity)}</div>`).join('')}</div></div>`;
    };
    const openChest = async (n) => {
      try {
        const r = await api('/chest/open', { n }); setMe(r.me); d = await api('/collection');
        sfx('reveal');
        const cells = r.items.map((x) => { const it = S.cat.items[x.id]; return `<div class="item r-${it.rarity}" style="cursor:default">${itemVisual(it)}<div class="nm">${esc(it.name)}</div>${rar(it.rarity)}<div class="tiny" style="color:${x.dup ? 'var(--muted)' : 'var(--good)'}">${x.dup ? '+' + x.refund + ' Punkte (doppelt)' : 'NEU!'}</div></div>`; }).join('');
        modal(`<div class="reveal"><h2 class="gold-t" style="margin-bottom:14px">${n === 1 ? 'Du hast gezogen!' : '5 Gegenstände!'}</h2>${n === 1 ? `<div class="items" style="grid-template-columns:1fr;max-width:200px;margin:auto">${cells}</div>` : `<div class="items" style="grid-template-columns:repeat(3,1fr)">${cells}</div>`}<button class="btn gold block" style="margin-top:16px" data-close>Super!</button></div>`);
        draw();
      } catch (e) { toast(e.message, 'bad'); }
    };
    draw();
    el.onclick = (e) => {
      const c = e.target.closest('[data-chest]'), f = e.target.closest('[data-f]'), i = e.target.closest('[data-i]');
      if (c) openChest(+c.dataset.chest);
      else if (f) { filter = f.dataset.f; draw(); }
      else if (i) itemModal(S.cat.items[i.dataset.i], d.owned[i.dataset.i] || 0, () => { draw(); });
    };
    const onMe = () => { if (el.isConnected && $('.page-title .pill')) { /* Kopfzeile aktualisiert sich über Header */ } };
    window.addEventListener('arena:me', onMe);
    return () => { el.onclick = null; window.removeEventListener('arena:me', onMe); };
  },

  // ---------------- PROFIL ----------------
  async profile(el, name) {
    const d = await api('/profile?name=' + encodeURIComponent(name || S.me.name));
    const p = d.profile, own = d.own;
    let tab = 'over', fr = null;
    const loadFriends = async () => { fr = await api('/friends'); };
    const draw = () => {
      const stats = [['Level', p.level], ['Spiele', p.stats.games], ['Siege', p.stats.wins], ['Spielzeit', fmtTime(p.stats.playtime)], ['Challenges', p.stats.challenges], ['Sammlung', d.owned + '/' + d.ownedTotal]];
      const rel = own ? '' : { none: `<button class="btn gold sm" data-fadd="${esc(p.name)}">Freund hinzufügen</button>`, friends: '<span class="pill" style="color:var(--good)">Befreundet</span>', pending_out: '<span class="pill">Anfrage gesendet</span>', pending_in: `<button class="btn gold sm" data-fadd="${esc(p.name)}">Anfrage annehmen</button>` }[d.relation];
      const bar = `<div class="row wrap" style="position:relative;margin-top:14px">${own ? `<span class="pill">${icon('coin', 16)} ${num(p.points)}</span>` : ''}<span class="pill"><span class="dotp ${d.online ? 'on' : ''}" style="margin:0"></span>${d.online ? 'Online' : 'Offline'}</span><span class="pill">🔥 ${d.streak}</span><div class="grow"></div>${own ? '<button class="btn gold sm" data-design>Gestalten</button>' : rel}</div>`;
      let body = '';
      if (tab === 'over') {
        body = `<div class="stats">${stats.map(([l, v]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
          ${p.bio ? `<div class="card"><div class="muted tiny">Über mich</div><p style="margin-top:4px">${esc(p.bio)}</p></div>` : ''}
          <div class="card"><h3>Sammlung</h3><div class="row wrap">${S.cat.rarities.map((r) => `<span class="rar r-${r}">${RLABEL[r]} ${d.byRarity[r] || 0}</span>`).join('')}</div></div>
          <div class="card"><h3>Letzte Runden</h3><div class="list">${d.lastRound.length ? d.lastRound.map((r) => resultRow({ ...r, rated: 1, xp: 0 })).join('').replace(/<span class="rew">[^<]*<\/span>/g, '') : '<div class="empty small">Noch keine Runden.</div>'}</div></div>
          ${own ? `<button class="btn ghost" data-invite>${icon('share', 16)} Freundschafts-Link kopieren</button>` : ''}`;
      } else if (tab === 'ach') {
        const mine = own ? '' : '';
        body = `<div class="list" id="achl"></div>`;
      } else {
        body = `<div class="card"><h3>Freund hinzufügen</h3><div class="row"><input type="text" id="fname" placeholder="Benutzername" maxlength="16" autocapitalize="none"><button class="btn gold" data-fsend>Senden</button></div></div>
          ${fr.incoming.length ? `<div class="card glow"><h3>Anfragen</h3><div class="list">${fr.incoming.map((f) => `<div class="li">${avatar(f, 40)}<div class="grow t">${esc(f.name)}</div><button class="btn gold sm" data-fresp="${f.id}" data-ok="1">Annehmen</button><button class="btn ghost sm" data-fresp="${f.id}">✕</button></div>`).join('')}</div></div>` : ''}
          <div class="card"><h3>Freunde (${fr.friends.length})</h3><div class="list">${fr.friends.length ? fr.friends.map((f) => `<div class="li" style="cursor:pointer" data-u="${esc(f.name)}">${avatar(f, 40, true)}<div class="grow"><div class="t">${esc(f.name)}</div><div class="s"><span class="dotp ${f.online ? 'on' : ''}"></span>${f.roomCode ? 'In einer Lobby' : f.online ? 'Online' : 'Offline'}</div></div>${f.roomCode ? `<button class="btn gold sm" data-join="${f.roomCode}">Beitreten</button>` : ''}</div>`).join('') : '<div class="empty small">Noch keine Freunde. Teile deinen Link!</div>'}</div></div>
          ${fr.outgoing.length ? `<div class="card"><h3>Gesendet</h3><div class="list">${fr.outgoing.map((f) => `<div class="li">${avatar(f, 36)}<div class="grow t">${esc(f.name)}</div><span class="tiny muted">wartet</span></div>`).join('')}</div></div>` : ''}`;
      }
      el.innerHTML = `<div class="stack">${hero(p, bar)}
        <div class="seg"><button class="${tab === 'over' ? 'on' : ''}" data-tab="over">Übersicht</button><button class="${tab === 'ach' ? 'on' : ''}" data-tab="ach">Erfolge (${d.achievements.length})</button>${own ? `<button class="${tab === 'fr' ? 'on' : ''}" data-tab="fr">Freunde</button>` : ''}</div>${body}</div>`;
      if (tab === 'ach') renderAch();
    };
    const renderAch = async () => {
      const list = own ? (await api('/achievements')).list : d.achievements;
      const all = own ? list : list;
      $('#achl').innerHTML = all.map((a) => `<div class="li" style="${a.at ? '' : 'opacity:.6'}"><div class="em" style="font-size:1.5rem;width:42px;text-align:center">${a.at ? '🏅' : a.secret ? '❓' : '🔒'}</div><div class="grow"><div class="t">${esc(a.name)}</div><div class="s">${esc(a.desc)}</div></div>${a.at ? `<span class="tiny muted">+${a.xp} XP</span>` : ''}</div>`).join('') || '<div class="empty">Noch keine Erfolge.</div>';
    };
    if (own && sessionStorage.getItem('arena_tab') === 'fr') { sessionStorage.removeItem('arena_tab'); tab = 'fr'; await loadFriends(); }
    draw();
    el.onclick = async (e) => {
      const t = e.target.closest('[data-tab]'), g = e.target;
      if (t) { tab = t.dataset.tab; if (tab === 'fr') await loadFriends(); draw(); return; }
      if (g.closest('[data-design]')) return openDesigner();
      if (g.closest('[data-invite]')) return copy(`${location.origin}/?friend=${S.me.name}`);
      const join = g.closest('[data-join]'); if (join) return joinCode(join.dataset.join);
      const add = g.closest('[data-fadd],[data-fsend]');
      if (add) {
        const nm = add.dataset.fadd || $('#fname').value.trim(); if (!nm) return;
        try { const r = await api('/friends/add', { name: nm }); toast(r.status === 'accepted' ? 'Ihr seid jetzt Freunde! 🎉' : 'Anfrage gesendet.', 'good'); if (tab === 'fr') { await loadFriends(); draw(); } else { d.relation = r.status === 'accepted' ? 'friends' : 'pending_out'; draw(); } } catch (err) { toast(err.message, 'bad'); }
        return;
      }
      const rs = g.closest('[data-fresp]');
      if (rs) { await api('/friends/respond', { id: rs.dataset.fresp, accept: !!rs.dataset.ok }); await loadFriends(); draw(); return; }
      const u = g.closest('[data-u]'); if (u) location.hash = '#/profile/' + encodeURIComponent(u.dataset.u);
    };
    const onF = async () => { if (tab === 'fr' && el.isConnected) { await loadFriends(); draw(); } };
    window.addEventListener('arena:friends', onF);
    return () => { el.onclick = null; window.removeEventListener('arena:friends', onF); };
  },

  // ---------------- EINSTELLUNGEN ----------------
  async settings(el) {
    const sw = (k, label, sub) => `<div class="setrow"><div><div style="font-weight:600">${label}</div><div class="tiny muted">${sub}</div></div><span class="switch"><input type="checkbox" data-pref="${k}" ${S.prefs[k] ? 'checked' : ''}><i></i></span></div>`;
    el.innerHTML = `<div class="page-title"><h1>Einstellungen</h1></div><div class="stack">
      <div class="card"><h3>Audio &amp; Darstellung</h3>${sw('sound', 'Sound', 'Effekte bei Zügen, Siegen und Belohnungen')}${sw('music', 'Musik', 'Ruhige Hintergrundmusik')}${sw('reduce', 'Animationen reduzieren', 'Weniger Bewegung, schont Akku')}</div>
      <div class="card"><h3>Konto</h3>
        <div class="setrow click" data-a="profile"><div><div style="font-weight:600">Profil bearbeiten</div><div class="tiny muted">Avatar, Rahmen, Titel, Hintergrund, Info-Text</div></div>${icon('edit', 20)}</div>
        <div class="setrow click" data-a="pw"><div><div style="font-weight:600">Passwort ändern</div><div class="tiny muted">Meldet alle anderen Geräte ab</div></div>${icon('lock', 20)}</div>
        <div class="setrow click" data-a="invite"><div><div style="font-weight:600">Freunde einladen</div><div class="tiny muted">Persönlichen Link kopieren</div></div>${icon('share', 20)}</div>
        <div class="setrow click" data-a="privacy"><div><div style="font-weight:600">Datenschutzinformationen</div><div class="tiny muted">Welche Daten gespeichert werden</div></div>${icon('shield', 20)}</div></div>
      <button class="btn danger block" data-a="logout">${icon('logout', 18)} Abmelden</button>
      <p class="muted tiny center">LUCKY ARENA · Punkte und Sammlerstücke haben keinen Geldwert.</p></div>`;
    el.onchange = (e) => { const k = e.target.dataset.pref; if (k) { S.prefs[k] = e.target.checked; savePrefs(); } };
    el.onclick = async (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'profile') openDesigner();
      else if (a === 'invite') copy(`${location.origin}/?friend=${S.me.name}`);
      else if (a === 'privacy') modal(`<h2 class="gold-t" style="margin-bottom:10px">Datenschutz</h2><div class="small col"><p>Wir speichern nur, was für das Spiel nötig ist: deinen <b>Benutzernamen</b>, dein <b>Passwort als sicheren Hash</b> (niemals im Klartext), deinen Spielfortschritt (XP, Punkte, Sammlung, Erfolge, Statistiken) und Freundschaften.</p><p>Es gibt <b>keine E-Mail-Adresse</b>, kein Tracking, keine Werbung und keine Weitergabe an Dritte. Ein technisch notwendiges Cookie hält dich angemeldet.</p><p>Punkte und Gegenstände sind rein virtuell, haben <b>keinen Geldwert</b> und können nicht gehandelt oder ausgezahlt werden.</p><p>Zum Löschen deines Kontos wende dich an die Betreiber der Community.</p></div><button class="btn ghost block" style="margin-top:14px" data-close>Schließen</button>`);
      else if (a === 'pw') {
        const m = modal(`<h2 class="gold-t" style="margin-bottom:12px">Passwort ändern</h2><form id="pwf"><label class="f">Aktuelles Passwort<input type="password" name="old" autocomplete="current-password" required></label><label class="f">Neues Passwort (min. 8 Zeichen)<input type="password" name="password" autocomplete="new-password" minlength="8" required></label><div class="err" id="pwe"></div><button class="btn gold block">Speichern</button></form>`);
        $('#pwf', m).onsubmit = async (ev) => { ev.preventDefault(); const f = new FormData(ev.target); try { await api('/password', { old: f.get('old'), password: f.get('password') }); closeModal(); toast('Passwort geändert.', 'good'); } catch (err) { $('#pwe').textContent = err.message; } };
      } else if (a === 'logout') { try { await api('/logout', {}); } catch {} location.hash = ''; location.reload(); }
    };
    return () => { el.onclick = null; el.onchange = null; };
  },
};

// ---------------- Play-Menü ----------------
function menu(el) {
  const cfg = { variant: 'line', speed: 'normal', max: 8, pub: true };
  const chip = (k, v, l) => `<button class="chip ${cfg[k] === v ? 'on' : ''}" data-k="${k}" data-v="${v}">${l}</button>`;
  const draw = () => {
    el.innerHTML = `<div class="page-title"><h1>Play</h1><span class="muted small">Lucky Bingo</span></div><div class="stack">
      <div class="card glow"><h3>Raum erstellen</h3>
        <div class="muted small">Variante</div><div class="chips">${Object.entries(VNAME).map(([v, l]) => chip('variant', v, l)).join('')}</div>
        <div class="muted small">Tempo</div><div class="chips">${chip('speed', 'slow', 'Langsam')}${chip('speed', 'normal', 'Normal')}${chip('speed', 'fast', 'Schnell')}</div>
        <div class="muted small">Spieler &amp; Sichtbarkeit</div><div class="chips">${[4, 8, 12].map((m) => chip('max', m, 'max. ' + m)).join('')}${chip('pub', true, 'Öffentlich')}${chip('pub', false, 'Nur per Code')}</div>
        <button class="btn gold block lg" data-create style="margin-top:8px">Raum erstellen</button></div>
      <div class="card"><h3>Mit Code beitreten</h3><div class="row"><input type="text" class="codeinput" id="jc" maxlength="5" placeholder="CODE" autocapitalize="characters" autocomplete="off"><button class="btn violet" data-joinc>Beitreten</button></div></div>
      <div class="card"><div class="head"><h3>Offene Räume</h3></div><div class="list" id="rooms"><div class="skel"></div></div></div>
      <details class="card"><summary>So funktioniert Bingo</summary><div class="small col" style="margin-top:10px"><p>Alle Spieler erhalten eine zufällige Karte. Der Server zieht Zahlen (B 1–15, I 16–30, N 31–45, G 46–60, O 61–75). Wer zuerst das Muster der Variante vollständig hat, gewinnt – mit Auto-Markieren geschieht das automatisch.</p><p>Belohnungen gibt es für Runden mit mindestens 2 Spielern.</p></div></details></div>`;
  };
  draw();
  const poll = async () => { try { const r = await api('/rooms'); const n = $('#rooms'); if (n) n.innerHTML = roomRows(r.rooms); } catch {} };
  poll(); const iv = setInterval(poll, 5000);
  el.onclick = (e) => {
    const c = e.target.closest('[data-k]'), j = e.target.closest('[data-join]');
    if (c) { const v = c.dataset.v; cfg[c.dataset.k] = v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v; const y = scrollY; const val = $('#jc')?.value; draw(); if (val) $('#jc').value = val; scrollTo(0, y); poll(); }
    else if (e.target.closest('[data-create]')) send({ t: 'room.create', ...cfg });
    else if (e.target.closest('[data-joinc]')) { const code = $('#jc').value.trim(); if (code) joinCode(code); }
    else if (j) joinCode(j.dataset.join);
  };
  return () => { clearInterval(iv); el.onclick = null; };
}

// ---------------- Gegenstands-Detail ----------------
function itemModal(it, count, done) {
  const slot = it.type, equipped = S.me[slot] === it.id;
  const m = modal(`<div class="center"><div class="ibig" style="font-size:4rem;min-height:90px">${it.type === 'avatar' || it.type === 'badge' || it.type === 'deco' ? esc(it.v) : ''}</div>${it.type === 'frame' ? `<div style="display:grid;place-items:center;margin:10px 0">${avatar({ avatar: S.me.avatar, frame: it.id }, 96)}</div>` : ''}${it.type === 'bg' ? `<div class="bgprev" style="height:90px;background:${bgCss(it.id)};margin:10px 0"></div>` : ''}${it.type === 'title' ? `<div class="titleprev" style="font-size:1.6rem;margin:20px 0">${esc(it.v)}</div>` : ''}
    <h2>${esc(it.name)}</h2><div class="row" style="justify-content:center;margin:8px 0">${rar(it.rarity)}<span class="tiny muted">${TYPES[it.type]}</span>${it.chest === false ? '<span class="tiny muted">· Spezial (Erfolg/Meisterschaft)</span>' : ''}</div>
    <p class="muted small">${count ? `Im Besitz${count > 1 ? ` ×${count}` : ''}` : it.chest === false ? 'Nicht in Truhen – wird durch besondere Leistungen freigeschaltet.' : 'Noch nicht gefunden – öffne Glückstruhen!'}</p>
    <div class="row" style="margin-top:16px">${count ? ((slot === 'badge' || slot === 'deco') && equipped ? `<button class="btn ghost grow" data-eq="">Ablegen</button>` : `<button class="btn gold grow" data-eq="${it.id}" ${equipped ? 'disabled' : ''}>${equipped ? 'Ausgerüstet' : 'Ausrüsten'}</button>`) : ''}<button class="btn ghost" data-close>Schließen</button></div></div>`);
  m.onclick = async (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    const b = e.target.closest('[data-eq]'); if (!b) return;
    try { const r = await api('/profile/update', { [slot]: b.dataset.eq }); setMe(r.me); closeModal(); toast('Ausgerüstet!', 'good'); done(); } catch (err) { toast(err.message, 'bad'); }
  };
}

// ---------------- Profil-Designer ----------------
async function openDesigner() {
  const inv = (await api('/collection')).owned;
  const slots = [['avatar', 'Avatar'], ['frame', 'Rahmen'], ['title', 'Titel'], ['bg', 'Hintergrund'], ['badge', 'Abzeichen'], ['deco', 'Dekoration']];
  const draft = { avatar: S.me.avatar, frame: S.me.frame, title: S.me.title, bg: S.me.bg, badge: S.me.badge, deco: S.me.deco, bio: S.me.bio };
  const ownedOf = (t) => Object.values(S.cat.items).filter((i) => i.type === t && inv[i.id]).sort((a, b) => S.cat.rarities.indexOf(b.rarity) - S.cat.rarities.indexOf(a.rarity));
  const preview = () => `<div class="card hero" style="background:linear-gradient(#0a061499,#0a061466),${bgCss(draft.bg)};padding:14px;min-height:96px">${decoHTML(draft.deco)}<div class="in">${avatar(draft, 60)}<div class="grow"><b class="ell" style="font-size:1.1rem">${esc(S.me.name)} ${draft.badge ? esc(item(draft.badge)?.v || '') : ''}</b><div class="title-t">${titleOf(draft)}</div></div></div></div>`;
  const draw = () => {
    $('#dz').innerHTML = `${preview()}${slots.map(([t, l]) => `<div><div class="muted small" style="margin:12px 0 6px">${l}</div><div class="chips">${(t === 'badge' || t === 'deco') ? `<button class="chip ${!draft[t] ? 'on' : ''}" data-s="${t}" data-v="">Keins</button>` : ''}${ownedOf(t).map((i) => `<button class="item r-${i.rarity} ${draft[t] === i.id ? 'eq' : ''}" style="flex:none;width:86px;min-height:92px" data-s="${t}" data-v="${i.id}">${itemVisual(i)}</button>`).join('')}</div></div>`).join('')}
      <label class="f" style="margin-top:14px">Über mich (max. 140 Zeichen)<input type="text" id="bio" maxlength="140" value="${esc(draft.bio)}"></label><div class="row"><button class="btn ghost" data-close>Abbrechen</button><button class="btn gold grow" data-save>Speichern</button></div>`;
  };
  const m = modal('<h2 class="gold-t" style="margin-bottom:6px">Profil gestalten</h2><div id="dz"></div>');
  draw();
  m.onclick = async (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    const s = e.target.closest('[data-s]');
    if (s) { draft.bio = $('#bio').value; draft[s.dataset.s] = s.dataset.v; const sc = $('.modal').scrollTop; draw(); $('.modal').scrollTop = sc; return; }
    if (e.target.closest('[data-save]')) {
      draft.bio = $('#bio').value;
      try { const r = await api('/profile/update', draft); setMe(r.me); closeModal(); toast('Profil gespeichert.', 'good'); window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (err) { toast(err.message, 'bad'); }
    }
  };
}
