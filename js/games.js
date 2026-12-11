// Daily games — the same puzzles as the phone each day (same seeds, same java.util.Random), wins shared via sync.
import { st, h, register, changed, render, toast, JRandom, shuffled, epochDay, floorMod } from './core.js?v=5.4.1';
import * as D from './data.js?v=5.4.1';
import { ANSWERS } from './content/words.js?v=5.4.1';
import { BANK } from './content/crossword.js?v=5.4.1';

const GAMES = { WORD: ['Daily Word', '🔤'], CHESS: ['Chess Puzzle', '♞'], CROSSWORD: ['Mini Crossword', '✏️'], SUDOKU: ['Sudoku', '🔢'] };
const today = () => D.startOfDay(), dayIso = () => D.isoDate(Date.now());
const won = (doc, g, iso = dayIso()) => (doc.gameWins || []).includes(`${g}|${iso}`);
function win(doc, g) { doc.gameWins ||= []; if (!won(doc, g)) { doc.gameWins.push(`${g}|${dayIso()}`); toast(`🎉 ${GAMES[g][0]} solved`); changed(); } }
function streak(doc, g) { let d = today(); if (!won(doc, g, D.isoDate(d))) d = D.addDays(d, -1); let n = 0; while (won(doc, g, D.isoDate(d))) { n++; d = D.addDays(d, -1); } return n; }
// this browser's progress on today's puzzles (the phone keeps its own)
const save = (g, v) => { try { localStorage.setItem(`sb.game.${g}`, JSON.stringify({ d: dayIso(), v })); } catch {} };
const load = (g) => { try { const o = JSON.parse(localStorage.getItem(`sb.game.${g}`)); return o && o.d === dayIso() ? o.v : null; } catch { return null; } };

// ---------------- daily word ----------------
let order;
export const answerFor = (dayMs) => { order ||= shuffled(ANSWERS, new JRandom(20261114)); return order[floorMod(epochDay(dayMs), order.length)]; };
const answer = () => answerFor(Date.now());
let dict = null; fetch('assets/words5.txt').then((r) => r.text()).then((t) => { dict = new Set(t.split(/\s+/).filter((w) => w.length === 5)); }).catch(() => {});
function score(g, a) {
  const res = [0, 0, 0, 0, 0], left = {};
  for (let i = 0; i < 5; i++) if (g[i] === a[i]) res[i] = 2; else left[a[i]] = (left[a[i]] || 0) + 1;
  for (let i = 0; i < 5; i++) if (res[i] === 0 && left[g[i]] > 0) { res[i] = 1; left[g[i]]--; }
  return res;
}
function wordView() {
  const a = answer(), guesses = load('WORD') || [], solved = guesses.includes(a), over = solved || guesses.length >= 6;
  const states = {}; for (const g of guesses) score(g, a).forEach((s, i) => { states[g[i]] = Math.max(states[g[i]] ?? -1, s); });
  const rows = [...guesses.map((g) => score(g, a).map((s, i) => `<i class="s${s}">${g[i]}</i>`).join('')), ...(over ? [] : [[0, 1, 2, 3, 4].map((i) => `<i class="cur">${(st.ui.wIn || '')[i] || ''}</i>`).join('')])];
  while (rows.length < 6) rows.push('<i></i>'.repeat(5));
  return `<div class="wgrid">${rows.map((r) => `<div>${r}</div>`).join('')}</div>
    ${over ? `<p class="center">${solved ? `🎉 Solved in ${guesses.length}` : `The word was <b>${a.toUpperCase()}</b>`}</p>` : `<form id="wForm" class="row gap center"><input id="wIn" name="w" maxlength="5" autocomplete="off" value="${h(st.ui.wIn || '')}" placeholder="5 letters" class="wordin"><button class="primary">Enter</button></form>`}
    <div class="kbd">${['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((r) => `<div>${[...r].map((c) => `<span class="s${states[c] ?? 'x'}">${c}</span>`).join('')}</div>`).join('')}</div>`;
}

// ---------------- sudoku ----------------
function canPlace(g, i, v) {
  const r = Math.floor(i / 9), c = i % 9;
  for (let k = 0; k < 9; k++) { if (k !== c && g[r * 9 + k] === v) return false; if (k !== r && g[k * 9 + c] === v) return false; }
  const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 3; rr++) for (let cc = bc; cc < bc + 3; cc++) if ((rr !== r || cc !== c) && g[rr * 9 + cc] === v) return false;
  return true;
}
function fill(g, i, rnd) {
  if (i === 81) return true;
  for (const v of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9], rnd)) if (canPlace(g, i, v)) { g[i] = v; if (fill(g, i + 1, rnd)) return true; g[i] = 0; }
  return false;
}
function countSolutions(g, limit) {
  let best = -1, bestN = 10;
  for (let i = 0; i < 81; i++) if (g[i] === 0) { let n = 0; for (let v = 1; v <= 9; v++) if (canPlace(g, i, v)) n++; if (n < bestN) { best = i; bestN = n; if (n <= 1) break; } }
  if (best < 0) return 1;
  let total = 0;
  for (let v = 1; v <= 9; v++) if (canPlace(g, best, v)) { g[best] = v; total += countSolutions(g, limit - total); g[best] = 0; if (total >= limit) break; }
  return total;
}
let sudo;
export function sudoku(dayMs = Date.now()) {
  const e = epochDay(dayMs); if (sudo && sudo.e === e) return sudo;
  const rnd = new JRandom(e * 7919 + 17), g = new Array(81).fill(0); fill(g, 0, rnd); const sol = [...g];
  let givens = 81;
  for (const i of shuffled([...Array(81).keys()], rnd)) { if (givens <= 32) break; const keep = g[i]; g[i] = 0; if (countSolutions([...g], 2) === 1) givens--; else g[i] = keep; }
  return (sudo = { e, givens: g, sol });
}
function sudokuView() {
  const p = sudoku(), grid = load('SUDOKU') || [...p.givens], sel = st.ui.sSel ?? -1;
  const solved = grid.every((v, i) => v === p.sol[i]);
  const clash = new Set(grid.map((v, i) => (v && !canPlace(grid, i, v) ? i : -1)).filter((i) => i >= 0));
  return `<div class="sgrid">${grid.map((v, i) => `<button class="${p.givens[i] ? 'given' : ''} ${i === sel ? 'sel' : ''} ${clash.has(i) ? 'bad' : ''} c${i % 9} r${Math.floor(i / 9)}" ${p.givens[i] ? 'disabled' : ''} data-a="sCell" data-i="${i}">${v || ''}</button>`).join('')}</div>
    ${solved ? '<p class="center">🎉 Solved</p>' : `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-a="sNum" data-v="${n}">${n}</button>`).join('')}<button data-a="sNum" data-v="0">⌫</button></div><p class="muted small center">Pick a cell, then a number (or type it).</p>`}`;
}

// ---------------- mini crossword ----------------
export function crossword(dayMs = Date.now()) {
  const e = epochDay(dayMs);
  for (let k = 0; ; k++) { const p = genCross(e * 104729 + k); if (p) return p; }
}
function genCross(seed) {
  const rnd = new JRandom(seed), bank = shuffled(BANK, rnd), cells = new Map(), across = new Set(), down = new Set(), placed = [];
  const key = (r, c) => `${r},${c}`;
  const bounds = (extra) => { const all = [...[...cells.keys()].map((k) => k.split(',').map(Number)), ...extra]; return [Math.min(...all.map((x) => x[0])), Math.max(...all.map((x) => x[0])), Math.min(...all.map((x) => x[1])), Math.max(...all.map((x) => x[1]))]; };
  function fits(w, r, c, ac) {
    const dr = ac ? 0 : 1, dc = ac ? 1 : 0;
    if (cells.has(key(r - dr, c - dc)) || cells.has(key(r + dr * w.length, c + dc * w.length))) return -1;
    let cross = 0; const nw = [];
    for (let i = 0; i < w.length; i++) {
      const pr = r + dr * i, pc = c + dc * i, ex = cells.get(key(pr, pc));
      if (ex != null) { if (ex !== w[i]) return -1; if ((ac ? across : down).has(key(pr, pc))) return -1; cross++; }
      else { const s1 = ac ? key(pr - 1, pc) : key(pr, pc - 1), s2 = ac ? key(pr + 1, pc) : key(pr, pc + 1); if (cells.has(s1) || cells.has(s2)) return -1; nw.push([pr, pc]); }
    }
    if (placed.length && cross === 0) return -1;
    if (!nw.length) return -1;
    const b = bounds(nw); if (b[1] - b[0] + 1 > 9 || b[3] - b[2] + 1 > 9) return -1;
    return cross;
  }
  function put(w, clue, r, c, ac) { for (let i = 0; i < w.length; i++) { const k = ac ? key(r, c + i) : key(r + i, c); cells.set(k, w[i]); (ac ? across : down).add(k); } placed.push({ w, clue, r, c, ac }); }
  const first = bank.find(([w]) => w.length >= 6 && w.length <= 8); if (!first) return null;
  put(first[0], first[1], 0, 0, true);
  for (const [w, clue] of bank) {
    if (placed.length >= 8) break;
    if (placed.some((p) => p.w === w) || w.length < 3) continue;
    let best = null, bestCross = 0;
    const entries = [...cells.entries()].map(([k, ch]) => [k.split(',').map(Number), ch]).sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1]);
    for (const [[pr, pc], ch] of entries) for (let j = 0; j < w.length; j++) if (w[j] === ch) for (const ac of [true, false]) {
      const r = ac ? pr : pr - j, c = ac ? pc - j : pc, x = fits(w, r, c, ac);
      if (x > bestCross) { bestCross = x; best = [r, c, ac]; }
    }
    if (best) put(w, clue, ...best);
  }
  if (placed.length < 7 || placed.filter((p) => p.ac).length < 2 || placed.filter((p) => !p.ac).length < 2) return null;
  const b = bounds([]), rows = b[1] - b[0] + 1, cols = b[3] - b[2] + 1;
  const sol = Array.from({ length: rows }, () => Array(cols).fill('#'));
  for (const [k, ch] of cells) { const [r, c] = k.split(',').map(Number); sol[r - b[0]][c - b[2]] = ch; }
  const starts = [...new Set(placed.map((p) => key(p.r - b[0], p.c - b[2])))].map((k) => k.split(',').map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const num = new Map(starts.map((s, i) => [key(...s), i + 1]));
  const entries = placed.map((p) => ({ word: p.w, clue: p.clue, row: p.r - b[0], col: p.c - b[2], across: p.ac, num: num.get(key(p.r - b[0], p.c - b[2])) })).sort((x, y) => (x.across ? 0 : 1) - (y.across ? 0 : 1) || x.num - y.num);
  return { rows, cols, sol, entries };
}
let cw;
function crosswordView() {
  const e = epochDay(Date.now()); if (!cw || cw.e !== e) cw = { e, p: crossword() };
  const p = cw.p, letters = load('CROSSWORD') || Array(p.rows * p.cols).fill('');
  const solved = p.sol.every((row, r) => row.every((ch, c) => ch === '#' || letters[r * p.cols + c] === ch));
  const numAt = (r, c) => p.entries.find((x) => x.row === r && x.col === c)?.num;
  return `<div class="cgrid" style="grid-template-columns:repeat(${p.cols},1fr)">${p.sol.map((row, r) => row.map((ch, c) => ch === '#' ? '<i></i>' :
      `<label>${numAt(r, c) ? `<small>${numAt(r, c)}</small>` : ''}<input maxlength="1" autocomplete="off" id="cw${r}_${c}" data-i="${r * p.cols + c}" value="${h(letters[r * p.cols + c] || '')}" class="${st.ui.cwCheck && letters[r * p.cols + c] && letters[r * p.cols + c] !== ch ? 'bad' : ''}"></label>`).join('')).join('')}</div>
    ${solved ? '<p class="center">🎉 Solved</p>' : '<div class="row gap center"><button data-a="cwCheck">Check</button></div>'}
    <div class="grid2"><div><h4>Across</h4>${p.entries.filter((x) => x.across).map((x) => `<p><b>${x.num}</b> ${h(x.clue)} <span class="muted small">(${x.word.length})</span></p>`).join('')}</div>
    <div><h4>Down</h4>${p.entries.filter((x) => !x.across).map((x) => `<p><b>${x.num}</b> ${h(x.clue)} <span class="muted small">(${x.word.length})</span></p>`).join('')}</div></div>`;
}

// ---------------- chess (Chess.kt) ----------------
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], KG = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const RD = [[1, 0], [-1, 0], [0, 1], [0, -1]], BD = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const sqName = (i) => 'abcdefgh'[i % 8] + (Math.floor(i / 8) + 1);
const parseSq = (s) => { if (!s || s.length !== 2) return null; const f = s.charCodeAt(0) - 97, r = s.charCodeAt(1) - 49; return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : null; };
function parseUci(u) { if (!u || u.length < 4 || u.length > 5) return null; const a = parseSq(u.slice(0, 2)), b = parseSq(u.slice(2, 4)); if (a == null || b == null) return null; const p = u.length === 5 ? 'nbrq'.indexOf(u[4].toLowerCase()) + 2 : 0; return u.length === 5 && p < 2 ? null : { from: a, to: b, promo: p }; }
class Pos {
  constructor(b, white, castle, ep) { Object.assign(this, { b, white, castle, ep }); }
  kingSq(w) { return this.b.findIndex((p) => p === (w ? 6 : -6)); }
  attacked(s, byW) {
    const f = s % 8, r = Math.floor(s / 8), sg = byW ? 1 : -1, b = this.b, pc = (ff, rr) => (ff >= 0 && ff < 8 && rr >= 0 && rr < 8 ? b[rr * 8 + ff] : 0);
    const pr = byW ? r - 1 : r + 1; if (pc(f - 1, pr) === sg || pc(f + 1, pr) === sg) return true;
    for (const [df, dr] of KN) if (pc(f + df, r + dr) === sg * 2) return true;
    for (const [df, dr] of KG) if (pc(f + df, r + dr) === sg * 6) return true;
    for (const [dirs, a, q] of [[RD, 4, 5], [BD, 3, 5]]) for (const [df, dr] of dirs) { let ff = f + df, rr = r + dr; while (ff >= 0 && ff < 8 && rr >= 0 && rr < 8) { const p = b[rr * 8 + ff]; if (p) { if (p === sg * a || p === sg * q) return true; break; } ff += df; rr += dr; } }
    return false;
  }
  inCheck() { const k = this.kingSq(this.white); return k >= 0 && this.attacked(k, !this.white); }
  pseudo() {
    const out = [], b = this.b, w = this.white, own = (p) => (w ? p > 0 : p < 0), enemy = (p) => (w ? p < 0 : p > 0);
    for (let s = 0; s < 64; s++) {
      const p = b[s]; if (!p || !own(p)) continue;
      const f = s % 8, r = Math.floor(s / 8);
      const add = (ff, rr) => { if (ff < 0 || ff > 7 || rr < 0 || rr > 7) return false; const t = rr * 8 + ff, q = b[t]; if (!q) { out.push({ from: s, to: t, promo: 0 }); return true; } if (enemy(q)) out.push({ from: s, to: t, promo: 0 }); return false; };
      const slide = (dirs) => { for (const [df, dr] of dirs) { let k = 1; while (add(f + df * k, r + dr * k)) k++; } };
      switch (Math.abs(p)) {
        case 1: {
          const dir = w ? 1 : -1, last = w ? 7 : 0, startR = w ? 1 : 6;
          const pawnTo = (t) => { if (Math.floor(t / 8) === last) for (let pr = 5; pr >= 2; pr--) out.push({ from: s, to: t, promo: pr }); else out.push({ from: s, to: t, promo: 0 }); };
          const one = s + 8 * dir; if (one >= 0 && one < 64 && !b[one]) { pawnTo(one); const two = s + 16 * dir; if (r === startR && !b[two]) out.push({ from: s, to: two, promo: 0 }); }
          for (const df of [-1, 1]) { const ff = f + df, rr = r + dir; if (ff < 0 || ff > 7 || rr < 0 || rr > 7) continue; const t = rr * 8 + ff; if ((b[t] && enemy(b[t])) || t === this.ep) pawnTo(t); }
          break;
        }
        case 2: for (const [df, dr] of KN) add(f + df, r + dr); break;
        case 3: slide(BD); break; case 4: slide(RD); break; case 5: slide([...RD, ...BD]); break;
        case 6: {
          for (const [df, dr] of KG) add(f + df, r + dr);
          const home = w ? 4 : 60;
          if (s === home && !this.attacked(home, !w)) {
            const [kb, qb] = w ? [1, 2] : [4, 8], rook = w ? 4 : -4;
            if (this.castle & kb && !b[home + 1] && !b[home + 2] && b[home + 3] === rook && !this.attacked(home + 1, !w) && !this.attacked(home + 2, !w)) out.push({ from: home, to: home + 2, promo: 0 });
            if (this.castle & qb && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === rook && !this.attacked(home - 1, !w) && !this.attacked(home - 2, !w)) out.push({ from: home, to: home - 2, promo: 0 });
          }
        }
      }
    }
    return out;
  }
  make(m) {
    const nb = [...this.b], p = nb[m.from], sg = p > 0 ? 1 : -1;
    if (Math.abs(p) === 1 && m.to === this.ep && !nb[m.to] && m.from % 8 !== m.to % 8) nb[m.to - 8 * sg] = 0;
    if (Math.abs(p) === 6 && Math.abs(m.to - m.from) === 2) { if (m.to > m.from) { nb[m.from + 1] = nb[m.from + 3]; nb[m.from + 3] = 0; } else { nb[m.from - 1] = nb[m.from - 4]; nb[m.from - 4] = 0; } }
    nb[m.to] = m.promo ? m.promo * sg : p; nb[m.from] = 0;
    let c = this.castle; if (p === 6) c &= ~3; if (p === -6) c &= ~12;
    for (const sq of [m.from, m.to]) { if (sq === 7) c &= ~1; if (sq === 0) c &= ~2; if (sq === 63) c &= ~4; if (sq === 56) c &= ~8; }
    const nep = Math.abs(p) === 1 && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1;
    return new Pos(nb, !this.white, c, nep);
  }
  legal() { return this.pseudo().filter((m) => { const n = this.make(m), k = n.kingSq(this.white); return k >= 0 && !n.attacked(k, !this.white); }); }
  isMate() { return this.inCheck() && !this.legal().length; }
  uci(u) { const m = parseUci(u); return m && this.legal().find((x) => x.from === m.from && x.to === m.to && x.promo === m.promo); }
  san(raw) {
    const s = raw.trim().replace(/[+#!?]+$/, ''), moves = this.legal();
    if (s === 'O-O' || s === '0-0') return moves.find((m) => Math.abs(this.b[m.from]) === 6 && m.to - m.from === 2);
    if (s === 'O-O-O' || s === '0-0-0') return moves.find((m) => Math.abs(this.b[m.from]) === 6 && m.from - m.to === 2);
    const mt = s.match(/^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(=?[NBRQ])?$/); if (!mt) return null;
    const type = mt[1] ? 'NBRQK'.indexOf(mt[1]) + 2 : 1, ff = mt[2] ? mt[2].charCodeAt(0) - 97 : null, fr = mt[3] ? mt[3].charCodeAt(0) - 49 : null, to = parseSq(mt[4]);
    const promo = mt[5] ? 'NBRQ'.indexOf(mt[5].replace('=', '')) + 2 : 0;
    return moves.find((m) => Math.abs(this.b[m.from]) === type && m.to === to && m.promo === promo && (ff == null || m.from % 8 === ff) && (fr == null || Math.floor(m.from / 8) === fr));
  }
  static fromFen(fen) {
    try {
      const parts = fen.trim().split(/\s+/), b = Array(64).fill(0), rows = parts[0].split('/'); if (rows.length !== 8) return null;
      rows.forEach((row, i) => { const r = 7 - i; let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += Number(ch); else { const t = ' PNBRQK'.indexOf(ch.toUpperCase()); if (t <= 0) throw 0; b[r * 8 + f] = ch === ch.toUpperCase() ? t : -t; f++; } } if (f !== 8) throw 0; });
      const cs = parts[2] || '-'; let c = 0; if (cs.includes('K')) c |= 1; if (cs.includes('Q')) c |= 2; if (cs.includes('k')) c |= 4; if (cs.includes('q')) c |= 8;
      return new Pos(b, (parts[1] || 'w') === 'w', c, parts[3] && parts[3] !== '-' ? parseSq(parts[3]) ?? -1 : -1);
    } catch { return null; }
  }
  static fromSan(moves) { let p = Pos.fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); for (const s of moves) { const m = p.san(s); if (!m) return null; p = p.make(m); } return p; }
}
const playable = (pz) => { let p = pz.pos; for (const u of pz.sol) { const m = p.uci(u); if (!m) return false; p = p.make(m); } return true; };
let chessPz = null, chessLoading = false;
async function loadChess() {
  if (chessPz && chessPz.day === dayIso()) return; if (chessLoading) return; chessLoading = true;
  try {
    const o = await fetch('https://lichess.org/api/puzzle/daily', { headers: { Accept: 'application/json' } }).then((r) => r.json());
    const pos = o.puzzle.fen ? Pos.fromFen(o.puzzle.fen) : Pos.fromSan(o.game.pgn.split(' ').filter(Boolean));
    const pz = { day: dayIso(), id: o.puzzle.id, pos, sol: o.puzzle.solution, themes: (o.puzzle.themes || []).join(','), src: 'Lichess puzzle of the day' };
    if (pos && playable(pz)) chessPz = pz;
  } catch {}
  if (!chessPz || chessPz.day !== dayIso()) {
    const lines = (await fetch('assets/chess_puzzles.txt').then((r) => r.text())).split('\n').filter((l) => l.trim());
    for (let k = 0; k < lines.length; k++) {
      const p = lines[floorMod(epochDay(Date.now()) + k, lines.length)].split('|'); if (p.length < 5) continue;
      const pos = Pos.fromSan(p[4].trim().split(/\s+/).filter(Boolean)), sol = p[3].trim().split(' ').filter(Boolean);
      const pz = { day: dayIso(), id: p[0], pos, sol, themes: p[2], src: `Lichess puzzle ${p[0]}` };
      if (pos && sol.length && playable(pz)) { chessPz = pz; break; }
    }
  }
  chessLoading = false; render();
}
const GLYPH = { 1: '♙', 2: '♘', 3: '♗', 4: '♖', 5: '♕', 6: '♔', '-1': '♟', '-2': '♞', '-3': '♝', '-4': '♜', '-5': '♛', '-6': '♚' };
function chessView() {
  if (!chessPz || chessPz.day !== dayIso()) { loadChess(); return '<p class="muted center">Loading today’s puzzle…</p>'; }
  const pz = chessPz, sv = load('CHESS') || { ply: 0, m: 0, s: 0 }, positions = [pz.pos];
  for (const u of pz.sol) positions.push(positions[positions.length - 1].make(positions[positions.length - 1].uci(u)));
  const ply = Math.min(sv.ply, pz.sol.length), pos = positions[ply], userWhite = pz.pos.white, sel = st.ui.chSel ?? -1;
  const targets = new Set(sel >= 0 ? pos.legal().filter((m) => m.from === sel).map((m) => m.to) : []);
  const last = ply > 0 ? parseUci(pz.sol[ply - 1]) : null;
  const mate = pz.themes.split(',').find((t) => t.startsWith('mateIn'));
  const ranks = userWhite ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7], files = userWhite ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  return `<p class="center">${userWhite ? 'White' : 'Black'} to play · ${mate ? `mate in ${mate.replace('mateIn', '')}` : 'find the best move' + (pz.sol.length > 1 ? 's' : '')} <span class="muted small">· ${h(pz.src)}</span></p>
    <div class="board">${ranks.map((r) => files.map((f) => { const s = r * 8 + f, p = pos.b[s];
      return `<button class="${(r + f) % 2 ? 'lt' : 'dk'} ${s === sel ? 'sel' : ''} ${targets.has(s) ? 'tgt' : ''} ${last && (s === last.from || s === last.to) ? 'last' : ''} ${s === st.ui.chWrong ? 'bad' : ''}" data-a="chTap" data-s="${s}">${p ? `<span class="${p > 0 ? 'w' : 'b'}">${GLYPH[p]}</span>` : ''}</button>`; }).join('')).join('')}</div>
    <p class="center">${sv.s === 1 ? `🎉 Solved${sv.m ? ` with ${sv.m} slip${sv.m > 1 ? 's' : ''}` : ' first try'}` : sv.s === 2 ? 'Solution shown' : h(st.ui.chMsg || 'Your move')}</p>
    ${sv.s === 0 ? '<div class="row gap center"><button data-a="chHint">Hint</button><button data-a="chGiveUp">Show solution</button></div>' : ''}`;
}
function chTap(s) {
  const pz = chessPz, sv = load('CHESS') || { ply: 0, m: 0, s: 0 }; if (sv.s !== 0 || sv.ply % 2 === 1) return;
  let pos = pz.pos; for (let i = 0; i < sv.ply; i++) pos = pos.make(pos.uci(pz.sol[i]));
  const p = pos.b[s], mine = pz.pos.white ? p > 0 : p < 0, sel = st.ui.chSel ?? -1;
  if (sel < 0 || (mine && s !== sel)) { if (mine) { st.ui.chSel = s; st.ui.chWrong = -1; } render(); return; }
  if (s === sel) { st.ui.chSel = -1; render(); return; }
  const exp = parseUci(pz.sol[sv.ply]), cand = pos.legal().filter((m) => m.from === sel && m.to === s);
  st.ui.chSel = -1;
  if (!cand.length) { render(); return; }
  const m = cand.find((x) => x.from === exp.from && x.to === exp.to && x.promo === exp.promo) || cand.find((x) => x.promo === 5) || cand[0];
  const isExp = m.from === exp.from && m.to === exp.to && m.promo === exp.promo, lastMove = sv.ply === pz.sol.length - 1;
  if (isExp || (lastMove && pos.make(m).isMate())) {
    sv.ply++; st.ui.chMsg = '✓ Good move';
    if (sv.ply >= pz.sol.length) { sv.s = 1; save('CHESS', sv); win(st.doc, 'CHESS'); render(); return; }
    save('CHESS', sv); render();
    setTimeout(() => { const v = load('CHESS'); v.ply++; save('CHESS', v); st.ui.chMsg = 'Your move'; render(); }, 550);
  } else { sv.m++; save('CHESS', sv); st.ui.chWrong = s; st.ui.chMsg = 'Not the best move — try again'; render(); }
}

// ---------------- screen ----------------
function view() {
  const doc = st.doc, g = st.ui.game || 'WORD';
  const body = { WORD: wordView, SUDOKU: sudokuView, CROSSWORD: crosswordView, CHESS: chessView }[g]();
  return `<header class="head"><h2>Ritual · daily games</h2></header>
  <div class="seg wrap">${Object.entries(GAMES).map(([k, [l, e]]) => `<button class="${g === k ? 'on' : ''}" data-a="gPick" data-v="${k}">${e} ${l}${won(doc, k) ? ' ✓' : ''}</button>`).join('')}</div>
  <section class="card game">${body}<p class="muted small center">🔥 ${streak(doc, g)}-day streak · same puzzle as on your phone today</p></section>`;
}

register({
  nav: [['games', '🎲', 'Games']],
  views: { games: view },
  forms: {
    wForm(fd) {
      const w = String(fd.get('w')).trim().toLowerCase(); if (!/^[a-z]{5}$/.test(w)) return toast('Five letters, please');
      if (dict && !dict.has(w) && !ANSWERS.includes(w)) return toast('Not in the word list');
      const a = answer(), gs = load('WORD') || []; if (gs.includes(a) || gs.length >= 6) return;
      gs.push(w); save('WORD', gs); st.ui.wIn = '';
      if (w === a) win(st.doc, 'WORD'); render(); setTimeout(() => document.getElementById('wIn')?.focus(), 30);
    },
  },
  actions: {
    gPick(el) { st.ui.game = el.dataset.v; render(); },
    'input:wIn'(el) { st.ui.wIn = el.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, 5); const pos = el.selectionStart; render(); const n = document.getElementById('wIn'); n.focus(); n.setSelectionRange(pos, pos); },
    sCell(el) { st.ui.sSel = Number(el.dataset.i); render(); },
    sNum(el) {
      const i = st.ui.sSel ?? -1, p = sudoku(); if (i < 0 || p.givens[i]) return;
      const g = load('SUDOKU') || [...p.givens]; g[i] = Number(el.dataset.v); save('SUDOKU', g);
      if (g.every((v, k) => v === p.sol[k])) win(st.doc, 'SUDOKU'); render();
    },
    cwCheck() {
      st.ui.cwCheck = true; render();
    },
    chTap(el) { chTap(Number(el.dataset.s)); },
    chHint() { const sv = load('CHESS') || { ply: 0 }; const m = parseUci(chessPz.sol[sv.ply]); if (m) { st.ui.chSel = m.from; render(); } },
    chGiveUp() { const sv = load('CHESS') || { ply: 0, m: 0, s: 0 }; sv.ply = chessPz.sol.length; sv.s = 2; save('CHESS', sv); render(); },
  },
});

// typing in the crossword / sudoku
document.addEventListener('input', (e) => {
  const el = e.target; if (!el.id?.startsWith('cw')) return;
  const e2 = epochDay(Date.now()); if (!cw || cw.e !== e2) return;
  const p = cw.p, letters = load('CROSSWORD') || Array(p.rows * p.cols).fill('');
  letters[Number(el.dataset.i)] = el.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1); el.value = letters[Number(el.dataset.i)];
  save('CROSSWORD', letters);
  if (p.sol.every((row, r) => row.every((ch, c) => ch === '#' || letters[r * p.cols + c] === ch))) { win(st.doc, 'CROSSWORD'); render(); return; }
  // move to the next cell in the same row (or column)
  const [r, c] = el.id.slice(2).split('_').map(Number);
  if (el.value) (document.getElementById(`cw${r}_${c + 1}`) || document.getElementById(`cw${r + 1}_${c}`))?.focus();
});
document.addEventListener('keydown', (e) => {
  if (st.view !== 'games' || (st.ui.game || 'WORD') !== 'SUDOKU' || e.target.tagName === 'INPUT') return;
  if (/^[0-9]$/.test(e.key)) { const b = document.querySelector(`[data-a="sNum"][data-v="${e.key}"]`); b?.click(); }
  if (e.key === 'Backspace' || e.key === 'Delete') document.querySelector('[data-a="sNum"][data-v="0"]')?.click();
});
