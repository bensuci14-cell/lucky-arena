// Bingo-Raum: Lobby, Spiel, Ergebnis
import { S, esc, icon, avatar, toast, sfx, send, serverNow, titleOf, $, $$ } from './core.js';

const L = ['B', 'I', 'N', 'G', 'O'];
const letter = (n) => L[Math.floor((n - 1) / 15)];
const VARS = { line: ['Linie', 'Eine komplette Reihe, Spalte oder Diagonale.'], corners: ['Vier Ecken', 'Die vier Eckfelder deiner Karte.'], x: ['X-Form', 'Beide Diagonalen.'], full: ['Voller Block', 'Alle 25 Felder – für Ausdauernde (+10 XP).'] };
const SPEEDS = { slow: ['Langsam', 6000], normal: ['Normal', 4000], fast: ['Schnell', 2500] };
const PAT = { corners: [0, 4, 20, 24], x: [0, 4, 6, 8, 12, 16, 18, 20, 24], full: [...Array(25).keys()] };
let shown = { code: '', round: 0, len: 0 };

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch {} t.remove(); }
  toast('Kopiert!', 'good');
}

export function onRoomState(prev, next) {
  if (next && !prev && !location.hash.startsWith('#/play')) location.hash = '#/play';
  if (next && prev && prev.code === next.code && prev.round === next.round) {
    if (next.drawn.length > prev.drawn.length) sfx('draw');
    if (prev.status === 'playing' && next.status === 'finished') {
      next.winners.includes(S.me.id) ? sfx('win') : sfx('end');
    }
  }
  window.dispatchEvent(new Event('arena:room'));
}

const players = (R) => R.players.filter((p) => !p.left).map((p) => `
  <div class="li ${p.id === S.me.id ? 'me' : ''}">${avatar(p, 40, false)}
    <div class="grow"><div class="t ell">${R.host === p.id ? `<span class="crown">${icon('crown', 15)}</span> ` : ''}${esc(p.name)}</div>
      <div class="s"><span class="dotp ${p.connected ? 'on' : ''}"></span>Lv ${p.level} · ${esc(p.rank)}</div></div>
    ${R.status === 'playing' ? `<span class="toGo ${p.toGo <= 2 ? 'close' : ''}">${p.toGo === 0 ? 'Bingo!' : 'noch ' + p.toGo}</span>` : ''}
    ${R.status === 'finished' && R.winners.includes(p.id) ? '<span class="toGo close">🏆 Sieger</span>' : ''}
  </div>`).join('');

function board(R, interactive) {
  const you = R.you, marks = new Set(you.marks), drawn = new Set(R.drawn), pat = new Set(PAT[R.variant] || []);
  let h = `<div class="board bhead" style="margin-bottom:4px">${L.map((l) => `<span>${l}</span>`).join('')}</div><div class="board">`;
  you.card.forEach((n, i) => {
    const free = i === 12, m = marks.has(i);
    const can = interactive && !you.auto && !m && !free && drawn.has(n);
    h += `<button class="cell ${m ? 'marked' : ''} ${free ? 'free' : ''} ${can ? 'can' : ''} ${pat.has(i) && !m ? 'pat' : ''}" ${interactive && !free ? `data-act="mark" data-i="${i}"` : 'tabindex="-1"'} aria-label="${free ? 'Freifeld' : n}">${free ? '★' : n}</button>`;
  });
  return h + '</div>';
}

function lobby(R) {
  const host = R.host === S.me.id, sel = VARS[R.variant];
  const chips = (obj, cur, k) => `<div class="chips">${Object.entries(obj).map(([v, d]) => `<button class="chip ${cur === v ? 'on' : ''}" data-act="cfg" data-k="${k}" data-v="${v}" ${host ? '' : 'disabled'}>${d[0]}</button>`).join('')}</div>`;
  return `<div class="stack">
    <div class="card glow center"><div class="muted small">Raumcode</div><div class="codebox gold-t">${esc(R.code)}</div>
      <div class="row" style="justify-content:center"><button class="btn ghost sm" data-act="copy">${icon('copy', 16)} Code</button><button class="btn ghost sm" data-act="share">${icon('share', 16)} Einladungslink</button></div></div>
    <div class="grid g2">
      <div class="card"><div class="head"><h3>Spieler</h3><span class="muted small">${R.players.filter((p) => !p.left).length} / ${R.max}</span></div><div class="list">${players(R)}</div></div>
      <div class="card"><h3>Spielregeln</h3>
        <div class="muted small" style="margin-bottom:4px">Variante</div>${chips(VARS, R.variant, 'variant')}
        <p class="small" style="margin:0 0 10px">${sel[1]}</p>
        <div class="muted small" style="margin-bottom:4px">Tempo</div>${chips(SPEEDS, R.speed, 'speed')}
        <div class="muted small" style="margin:8px 0 4px">Sichtbarkeit &amp; Größe</div>
        <div class="chips"><button class="chip ${R.pub ? 'on' : ''}" data-act="cfg" data-k="pub" data-v="${!R.pub}" ${host ? '' : 'disabled'}>${R.pub ? 'Öffentlich' : 'Nur per Code'}</button>
        ${[4, 8, 12].map((m) => `<button class="chip ${R.max === m ? 'on' : ''}" data-act="cfg" data-k="max" data-v="${m}" ${host ? '' : 'disabled'}>max. ${m}</button>`).join('')}</div>
      </div></div>
    <div class="card"><div class="head"><h3>Deine Karte</h3><span class="muted small">Wird bei „Neue Runde“ neu gemischt</span></div>${board(R, false)}</div>
    ${R.players.filter((p) => !p.left).length < 2 ? '<div class="card small muted center">Mit nur einem Spieler ist es eine <b>Übungsrunde</b> – Belohnungen gibt es ab 2 Spielern.</div>' : ''}
    <div class="row"><button class="btn ghost" data-act="leave">Raum verlassen</button><div class="grow"></div>${host ? '<button class="btn gold lg" data-act="start">Spiel starten</button>' : '<span class="muted small">Warte auf den Host …</span>'}</div></div>`;
}

function playing(R) {
  const last = R.drawn[R.drawn.length - 1];
  const pop = last && (shown.code !== R.code || shown.round !== R.round || shown.len !== R.drawn.length);
  shown = { code: R.code, round: R.round, len: R.drawn.length };
  const act = R.players.filter((p) => !p.left).length;
  const dset = new Set(R.drawn);
  return `<div class="stack">
    <div class="card center"><div class="row between wrap"><span class="chip on">${VARS[R.variant][0]}</span><span class="small muted">${act} im Rennen · ${R.drawn.length}/75</span></div>
      <div style="margin:14px 0 6px">${last ? `<div class="ball bc-${letter(last)} ${pop ? 'pop' : ''}"><span class="l">${letter(last)}</span><span class="n">${last}</span></div>` : '<div class="ball"><span class="n">?</span></div>'}</div>
      <div class="bar cd" style="margin:12px auto;max-width:320px"><i id="cd" style="width:100%;transition:none"></i></div><div class="small muted" id="cdt">&nbsp;</div>
      <div class="drawn-row" style="margin-top:10px">${R.drawn.slice(-8, -1).reverse().map((n) => `<div class="ball sm bc-${letter(n)}"><span class="n">${n}</span></div>`).join('')}</div></div>
    <div class="card"><div class="head"><h3>Deine Karte</h3><label class="row small" style="gap:8px;cursor:pointer">Auto-Markieren<span class="switch"><input type="checkbox" data-act="auto" ${R.you.auto ? 'checked' : ''}><i></i></span></label></div>${board(R, true)}
      ${R.you.auto ? '' : '<p class="muted tiny center" style="margin-top:10px">Tippe auf gezogene (pulsierende) Zahlen – das erste vollständige Muster gewinnt.</p>'}</div>
    <div class="card"><h3>Spieler</h3><div class="list">${players(R)}</div></div>
    <details class="card"><summary>Alle gezogenen Zahlen</summary><div class="hist">${Array.from({ length: 75 }, (_, i) => `<span class="${dset.has(i + 1) ? 'd' : ''}">${i + 1}</span>`).join('')}</div></details>
    <div class="row"><button class="btn danger sm" data-act="leave">Spiel verlassen</button></div></div>`;
}

function finished(R) {
  const host = R.host === S.me.id, me = R.rewards[S.me.id] || { xp: 0, pts: 0, won: false };
  const names = R.winners.map((id) => R.players.find((p) => p.id === id)?.name).filter(Boolean);
  const conf = me.won ? `<div class="confetti">${Array.from({ length: 30 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#f5c542', '#a78bfa', '#fff2b8', '#fb7185'][i % 4]};animation-delay:${-(i % 10) * 0.3}s;animation-duration:${2.6 + (i % 5) * 0.4}s"></i>`).join('')}</div>` : '';
  return `<div class="stack">
    <div class="winbox">${conf}<div style="font-size:3rem">${me.won ? '🏆' : names.length ? '🎉' : '🤷'}</div>
      <h2 class="gold-t">${me.won ? 'BINGO – du hast gewonnen!' : names.length ? 'Bingo!' : 'Keine Gewinner'}</h2>
      <p class="muted" style="margin-top:6px">${names.length ? esc(names.join(' & ')) + (names.length > 1 ? ' gewinnen' : ' gewinnt') + ' nach ' + R.drawn.length + ' Zahlen.' : 'Alle 75 Zahlen wurden gezogen.'}</p>
      <div class="row" style="justify-content:center;margin-top:14px">${R.eligible ? `<span class="pill">+${me.xp} XP</span><span class="pill">${icon('coin', 16)} +${me.pts}</span>` : '<span class="muted small">Übungsrunde – keine Belohnung (mind. 2 Spieler nötig)</span>'}</div></div>
    <div class="card"><h3>Spieler</h3><div class="list">${players(R)}</div></div>
    <div class="row"><button class="btn ghost" data-act="leave">Raum verlassen</button><div class="grow"></div>${host ? '<button class="btn gold lg" data-act="again">Nochmal spielen</button>' : '<span class="muted small">Der Host startet die nächste Runde.</span>'}</div></div>`;
}

export function mountRoom(el) {
  const draw = () => {
    const R = S.room; if (!R) return;
    const y = window.scrollY;
    const open = $('details', el)?.open;
    el.innerHTML = `<div class="page-title"><h1>${R.status === 'lobby' ? 'Lobby' : R.status === 'playing' ? 'Bingo' : 'Ergebnis'}</h1><span class="muted small">Raum ${esc(R.code)}</span></div>` + (R.status === 'lobby' ? lobby(R) : R.status === 'playing' ? playing(R) : finished(R));
    if (open) { const d = $('details', el); if (d) d.open = true; }
    window.scrollTo(0, y);
    tick();
  };
  const tick = () => {
    const R = S.room, bar = $('#cd'), t = $('#cdt');
    if (!R || R.status !== 'playing' || !bar) return;
    const total = R.drawn.length ? SPEEDS[R.speed][1] : 3500;
    const left = Math.max(0, R.nextAt - serverNow());
    bar.style.width = Math.min(100, (left / total) * 100) + '%';
    t.textContent = R.drawn.length ? `Nächste Zahl in ${(left / 1000).toFixed(1)} s` : `Start in ${(left / 1000).toFixed(1)} s …`;
  };
  el.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const R = S.room, a = b.dataset.act;
    if (a === 'copy') copy(R.code);
    else if (a === 'share') { const url = `${location.origin}/?join=${R.code}`; navigator.share ? navigator.share({ title: 'LUCKY ARENA', text: 'Komm in meinen Bingo-Raum!', url }).catch(() => {}) : copy(url); }
    else if (a === 'start') send({ t: 'room.start' });
    else if (a === 'again') send({ t: 'room.again' });
    else if (a === 'leave') send({ t: 'room.leave' });
    else if (a === 'mark') { send({ t: 'room.mark', i: +b.dataset.i }); sfx('mark'); }
    else if (a === 'cfg') { const v = b.dataset.v; send({ t: 'room.config', [b.dataset.k]: v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v }); }
  };
  el.onchange = (e) => { if (e.target.dataset.act === 'auto') send({ t: 'room.auto', on: e.target.checked }); };
  const onRoom = () => { if (S.room) draw(); };
  window.addEventListener('arena:room', onRoom);
  const iv = setInterval(tick, 100);
  draw();
  return () => { clearInterval(iv); window.removeEventListener('arena:room', onRoom); el.onclick = null; el.onchange = null; };
}
