// v5.6 / web v5.8 — MBA revision, Concept of the day and Reels. Same rules as the phone's Revise.kt
// (web/test replays the phone's revise-vectors.json). The concept bank is generated: content/concepts.js.
import { st, h, register, changed, render, toast, modal, sheet, closeModal } from './core.js?v=6.2';
import * as D from './data.js?v=6.2';
import { BANK } from './content/concepts.js?v=6.2';

export const DAILY = 8, MY = 'MY';
const INTERVAL = [1, 1, 3, 7, 14, 30];
export const SUBJECTS = BANK.subjects;
export const CARDS = BANK.concepts;

export function ensure(doc) {
  for (const k of ['revLog', 'myCards', 'conceptNotes', 'reviseSubjects']) if (!Array.isArray(doc[k])) doc[k] = [];
  if (!doc.reels || typeof doc.reels !== 'object' || Array.isArray(doc.reels)) doc.reels = {};
}
export const subjectName = (code) => code === MY ? 'My cards' : (SUBJECTS.find((s) => s[0] === code) || [code, code])[1];
export function allSubjects(doc) { return [...SUBJECTS, ...((doc.myCards || []).length ? [[MY, 'My cards']] : [])]; }
export function all(doc) { return [...CARDS, ...(doc.myCards || []).map((c) => ({ ...c, s: c.s || MY, k: c.k || [] }))]; }
export function enabledSubjects(doc) {
  const s = new Set((doc.reviseSubjects || []).length ? doc.reviseSubjects : allSubjects(doc).map((x) => x[0]));
  if ((doc.myCards || []).length) s.add(MY);
  return s;
}
export function enabled(doc) { const on = enabledSubjects(doc); return all(doc).filter((c) => on.has(c.s)); }
export function byId(doc, id) { return all(doc).find((c) => c.id === id) || null; }

// ---------- spaced repetition ----------
export function states(log) {
  const out = {};
  for (const a of [...log].sort((x, y) => x.t - y.t || x.id - y.id)) {
    const prev = out[a.c], box = a.ok ? Math.min((prev ? prev.box : 0) + 1, 5) : 0;
    const d = D.startOfDay(a.t);
    out[a.c] = { box, last: D.isoDate(d), due: D.isoDate(D.addDays(d, INTERVAL[box])), n: (prev ? prev.n : 0) + 1 };
  }
  return out;
}
export const doneToday = (today, log) => new Set(log.filter((a) => D.isoDate(a.t) === today).map((a) => a.c)).size;

export function queue(today, cards, log) {
  const s = states(log), answered = new Set(log.filter((a) => D.isoDate(a.t) === today).map((a) => a.c));
  const left = Math.max(0, DAILY - answered.size);
  if (!left) return [];
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const due = cards.filter((c) => s[c.id] && s[c.id].due <= today && !answered.has(c.id)).sort((a, b) => cmp(s[a.id].due, s[b.id].due) || cmp(a.id, b.id));
  const order = [...new Set(cards.map((c) => c.s))], seen = {};
  const fresh = cards.filter((c) => !s[c.id]).map((c) => [c, (seen[c.s] = (seen[c.s] || 0) + 1), order.indexOf(c.s)])
    .sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
  return [...due, ...fresh].slice(0, left);
}
export const mastered = (cards, s) => cards.filter((c) => (s[c.id] ? s[c.id].box : 0) >= 4).length;

// ---------- concept of the day ----------
/** Java's String.hashCode, so the daily tie-break matches the phone. */
export function hash(str) { let x = 0; for (let i = 0; i < str.length; i++) x = (Math.imul(31, x) + str.charCodeAt(i)) | 0; return x; }
const rx = {};
export const matches = (text, kw) => (rx[kw] ||= new RegExp('\\b' + kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i')).test(text);

/** news: [{ti, l, t}], notes: [{t, c}] — returns {d, c, h, u} or null. */
export function pick(today, cards, news, notes) {
  if (!cards.length) return null;
  const since = D.isoDate(D.addDays(D.parseIso(today), -21));
  const recent = new Set(notes.filter((n) => D.isoDate(n.t) >= since).map((n) => n.c));
  let pool = cards.filter((c) => !recent.has(c.id)); if (!pool.length) pool = cards;
  const from = D.addDays(D.parseIso(today), -2), heads = news.filter((x) => x.t >= from);
  let best = null, bestScore = 0, bestHead = null;
  for (const c of pool) {
    let cs = 0, ch = null;
    for (const hd of heads) { const sc = c.k.filter((k) => matches(hd.ti, k)).length; if (sc > cs) { cs = sc; ch = hd; } }
    if (cs > bestScore || (cs === bestScore && cs > 0 && hash(today + c.id) < hash(today + best.id))) { best = c; bestScore = cs; bestHead = ch; }
  }
  if (!best || !bestScore) {
    let c = pool[0]; for (const x of pool) if (hash(today + x.id) < hash(today + c.id)) c = x;
    return { d: today, c: c.id, h: '', u: '' };
  }
  return { d: today, c: best.id, h: bestHead.ti, u: bestHead.l || '' };
}
const headlines = (doc) => ((doc.newsFeed && doc.newsFeed.items) || []).map((x) => ({ ti: x.ti, l: x.l, t: x.t }));
export function todayPick(doc, today = D.isoDate(Date.now())) {
  ensure(doc);
  const p = doc.conceptPick;
  if (p && p.d === today && byId(doc, p.c)) return p;
  return pick(today, enabled(doc), headlines(doc), doc.conceptNotes);
}
function ensurePick(doc) {
  const today = D.isoDate(Date.now());
  if (doc.conceptPick && doc.conceptPick.d === today && byId(doc, doc.conceptPick.c)) return;
  const p = todayPick(doc, today); if (p) { doc.conceptPick = p; setTimeout(changed, 0); }
}
export const wroteToday = (doc) => (doc.conceptNotes || []).some((n) => D.isoDate(n.t) === D.isoDate(Date.now()));

// ---------- reels ----------
export function reelsMinutes(d) { if (!d) return null; if (d.m != null) return d.m; if (d.i == null && d.y == null) return null; return (d.i || 0) + (d.s === 'S' ? (d.y || 0) : 0); }
export function reelsWeek(today, map) {
  const t0 = D.parseIso(today);
  const sum = (a, b) => { let m = 0, n = 0; for (let i = a; i <= b; i++) { const v = reelsMinutes(map[D.isoDate(D.addDays(t0, -i))]); if (v != null) { m += v; n++; } } return [m, n]; };
  const [x, n] = sum(1, 7), [y, ny] = sum(8, 14);
  return { thisWeek: x, lastWeek: y, days: n, pct: ny > 0 && y > 0 && n > 0 ? Math.round(((x - y) * 100) / y) : null };
}
const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m}m`);

// ---------- pieces for Today ----------
export function conceptBox(doc) {
  ensure(doc); ensurePick(doc);
  const p = todayPick(doc); if (!p) return '';
  const c = byId(doc, p.c); if (!c) return '';
  const today = D.isoDate(Date.now()), left = queue(today, enabled(doc), doc.revLog).length, wrote = wroteToday(doc);
  return `<section class="concept"><span class="cbadge">CONCEPT OF THE DAY</span>
    <div class="row"><b class="grow">${h(c.t)}</b><span class="lb">${h(subjectName(c.s))}</span></div>
    ${p.h ? `<a class="cnews" ${p.u ? `href="${h(p.u)}" target="_blank" rel="noopener"` : ''}><span class="gd">IN THE NEWS ▸</span> ${h(p.h)}</a>` : `<div class="muted small mt-xs">${h(c.q)}</div>`}
    <div class="row gap mt-xs"><button class="cchip ${wrote ? 'done' : ''}" data-a="cWrite">${wrote ? '✓ WRITTEN · +30 XP' : '+30 XP WRITE 2 LINES'}</button>
      <a class="cchip line" href="#/revise">${left ? 'FLASHCARDS ' + left : 'CARDS DONE ✓'}</a></div></section>`;
}
export function reviseTile(doc) {
  ensure(doc); const n = doneToday(D.isoDate(Date.now()), doc.revLog);
  return `<a class="ptile" href="#/revise">${n >= DAILY ? '<span class="pbd mint">OK</span>' : ''}<span class="lb">REVISE</span><b>${n}/${DAILY}</b><span class="lb2">cards</span></a>`;
}
export function reelsTile(doc) {
  ensure(doc); const w = reelsWeek(D.isoDate(Date.now()), doc.reels);
  const big = w.pct != null ? `<b class="${w.pct <= 0 ? 'mintc' : 'rd'}">${w.pct > 0 ? '+' : ''}${w.pct}%</b>` : w.days ? `<b>${fmtMin(w.thisWeek)}</b>` : '<b class="gd">Set up</b>';
  return `<button class="ppanel preels" data-a="reelsOpen"><span class="lb">REELS</span>${big}<span class="lb">${w.pct != null ? 'vs last wk' : w.days ? 'this week' : 'tap'}</span></button>`;
}

function reelsSheetHtml(doc) {
  const today = D.isoDate(Date.now()), t0 = D.startOfDay(), w = reelsWeek(today, doc.reels), d = doc.reels[today] || {};
  const days = Array.from({ length: 14 }, (_, i) => D.isoDate(D.addDays(t0, i - 13)));
  const mins = days.map((x) => reelsMinutes(doc.reels[x])), top = Math.max(30, ...mins.filter((x) => x != null));
  return `<p><b>${w.pct != null ? `${fmtMin(w.thisWeek)} in the last 7 days · ${w.pct <= 0 ? -w.pct + '% less' : w.pct + '% more'} than the week before` : w.days ? fmtMin(w.thisWeek) + ' in the last 7 days' : 'No short-video time logged yet'}</b></p>
    <div class="rbars">${days.map((x, i) => `<i class="${mins[i] == null ? 'none' : x === today ? 'today' : i < 7 ? 'prev' : 'cur'}" style="height:${Math.max(3, Math.round(((mins[i] || 0) / top) * 100))}%" title="${x}: ${mins[i] ?? '—'} min"></i>`).join('')}</div>
    <p class="muted small">Grey = the week before · green = last 7 days · gold = today</p>
    <p class="small">Instagram and YouTube time comes from the phone (Reels tile → turn on usage access). Today: Instagram ${d.i ?? 0} min, YouTube ${d.y ?? 0} min.</p>
    <p class="lb">YOUTUBE TODAY WAS MOSTLY…</p>
    <div class="row gap"><button class="${d.s === 'L' ? 'primary' : ''}" data-a="reelsMode" data-v="L">Long videos</button><button class="${d.s === 'S' ? 'primary' : ''}" data-a="reelsMode" data-v="S">Shorts</button></div>
    <p class="muted small">Shorts days count YouTube time as reels; long-video days don't.</p>
    <form id="reelsForm" class="row gap"><input name="m" type="number" min="0" max="1440" placeholder="minutes" value="${d.m ?? ''}" style="max-width:120px"><button class="primary">${d.m != null ? 'Update' : 'Save'} today's reels time</button></form>
    <p class="muted small">Typed minutes replace the automatic count for that day; leave empty and save to clear.</p>`;
}

// ---------- the Revise page ----------
function view(doc = st.doc) {
  ensure(doc);
  const today = D.isoDate(Date.now()), cards = enabled(doc), s = states(doc.revLog), q = queue(today, cards, doc.revLog), done = doneToday(today, doc.revLog);
  const c = q[0], shown = c && st.ui.rvShown === c.id, m = mastered(cards, s), on = enabledSubjects(doc);
  const notes = [...doc.conceptNotes].reverse();
  return `<header class="head"><div><h2>Revise</h2><p class="muted small">${DAILY} cards a day · one concept from the news</p></div></header>
    <div class="ptiles">
      <div class="ptile">${done >= DAILY ? '<span class="pbd mint">OK</span>' : ''}<span class="lb">TODAY</span><b>${done}/${DAILY}</b><span class="lb2">cards</span></div>
      <div class="ptile"><span class="lb">CONCEPTS</span><b>${cards.length}</b><span class="lb2">${on.size} subjects</span></div>
      <div class="ptile"><span class="lb">MASTERED</span><b>${m}</b><span class="lb2">${cards.length ? Math.round((m * 100) / cards.length) : 0}%</span></div>
      <div class="ptile"><span class="lb">JOURNAL</span><b>${doc.conceptNotes.length}</b><span class="lb2">notes</span></div>
    </div>
    <section class="card"><h3>🧠 Flashcards</h3>
      ${c ? `<p class="muted small">Card ${done + 1} of ${DAILY} · ${h(subjectName(c.s))}</p>
        <div class="flash" data-a="rvShow" data-c="${h(c.id)}"><b>${h(c.t)}</b><div class="muted small">${h(c.q || '')}</div>
          ${shown ? `<p>${h(c.a)}</p>` : '<p class="gd small">Tap to reveal</p>'}</div>
        ${shown ? `<div class="row gap"><button class="grow" data-a="rvAns" data-c="${h(c.id)}" data-v="0">Again</button><button class="primary grow" data-a="rvAns" data-c="${h(c.id)}" data-v="1">Got it</button></div>` : ''}`
        : `<p><b>All ${DAILY} cards done for today ✓</b></p><p class="muted small">Cards you got right come back in 1, 3, 7, 14 and then 30 days; ones you missed come back tomorrow.</p>`}
    </section>
    ${conceptBox(doc)}
    <section class="card"><h3>📚 Subjects</h3><p class="muted small">Tick a subject to include it in your daily cards.</p>
      ${allSubjects(doc).map(([code, name]) => { const mine = all(doc).filter((x) => x.s === code), mm = mine.filter((x) => (s[x.id] ? s[x.id].box : 0) >= 4).length;
        return `<label class="subj"><input type="checkbox" data-a="rvSubj" data-v="${code}" ${on.has(code) ? 'checked' : ''}><span class="grow">${h(name)}<span class="xpbar"><i style="width:${mine.length ? Math.round((mm * 100) / mine.length) : 0}%;background:var(--mint)"></i></span></span><span class="muted small">${mm}/${mine.length}</span></label>`; }).join('')}
    </section>
    <section class="card"><div class="row"><h3 class="grow">✍️ My cards</h3><button data-a="rvCard">+ Add</button></div>
      ${doc.myCards.length ? doc.myCards.map((x) => `<div class="item"><div class="grow" data-a="rvCard" data-c="${h(x.id)}"><div>${h(x.t)}</div><div class="muted small ell">${h(x.a)}</div></div><button class="icon" data-a="rvCardDel" data-c="${h(x.id)}" title="Delete">🗑</button></div>`).join('')
        : '<p class="muted small">Add concepts from your own classes. They join your daily cards, and can be picked as the concept of the day.</p>'}
    </section>
    <section class="card"><h3>📓 Application journal</h3><p class="muted small">Your 2 lines on each concept and the story it explained — search it before a GD.</p>
      <input id="rvSearch" placeholder="Search" autocomplete="off">
      <div id="rvNotes">${notes.length ? notes.slice(0, 100).map((n) => { const cc = byId(doc, n.c);
        return `<div class="item jn" data-q="${h([n.x, n.h, cc ? cc.t : ''].join(' ').toLowerCase())}"><div class="grow"><div class="gd small">${h(cc ? cc.t : 'Concept')} · ${D.fmtDate ? h(D.fmtDate(n.t)) : D.isoDate(n.t)}</div>${n.h ? `<div class="muted small">${h(n.h)}</div>` : ''}<div>${h(n.x)}</div></div><button class="icon" data-a="rvNoteDel" data-id="${n.id}" title="Delete">🗑</button></div>`; }).join('')
        : '<p class="muted small">Nothing yet — write 2 lines on today\'s concept.</p>'}</div>
    </section>`;
}

register({
  nav: [['revise', '🧠', 'Revise']],
  views: { revise: view },
  actions: {
    rvShow(el) { st.ui.rvShown = el.dataset.c; render(); },
    rvAns(el) {
      const doc = st.doc; ensure(doc);
      const a = { id: D.newId(doc), t: Date.now(), c: el.dataset.c, ok: el.dataset.v === '1' };
      doc.revLog.push(a); st.ui.rvShown = null;
      toast(a.ok ? 'Got it · +3 XP' : 'Back tomorrow', () => { doc.revLog = doc.revLog.filter((x) => x !== a); });
      changed();
    },
    rvSubj(el) {
      const doc = st.doc; ensure(doc); const on = enabledSubjects(doc), code = el.dataset.v;
      if (on.has(code)) { if (on.size > 1) on.delete(code); } else on.add(code);
      doc.reviseSubjects = [...on].sort(); changed();
    },
    rvCard(el) {
      const doc = st.doc; ensure(doc); const c = el.dataset.c ? doc.myCards.find((x) => x.id === el.dataset.c) : null;
      modal(c ? 'Edit card' : 'New card', `<input name="t" placeholder="Concept (front)" value="${h(c ? c.t : '')}" required>
        <input name="q" placeholder="Question (optional)" value="${h(c ? c.q : '')}">
        <textarea name="a" rows="3" placeholder="Answer (back)" required>${h(c ? c.a : '')}</textarea>
        <input name="k" placeholder="News words, comma-separated (optional)" value="${h(c ? (c.k || []).join(', ') : '')}">`, (fd) => {
        const t = String(fd.get('t')).trim(), a = String(fd.get('a')).trim(); if (!t || !a) return false;
        const k = String(fd.get('k')).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
        if (c) Object.assign(c, { t, q: String(fd.get('q')).trim(), a, k }); else doc.myCards.push({ id: 'my-' + D.newId(doc), s: MY, t, q: String(fd.get('q')).trim(), a, k });
      });
    },
    rvCardDel(el) {
      const doc = st.doc; const i = doc.myCards.findIndex((x) => x.id === el.dataset.c); if (i < 0) return;
      const [c] = doc.myCards.splice(i, 1); toast('Card deleted', () => { doc.myCards.splice(i, 0, c); }); changed();
    },
    rvNoteDel(el) {
      const doc = st.doc; const i = doc.conceptNotes.findIndex((x) => String(x.id) === el.dataset.id); if (i < 0) return;
      const [n] = doc.conceptNotes.splice(i, 1); toast('Note deleted', () => { doc.conceptNotes.splice(i, 0, n); }); changed();
    },
    'input:rvSearch'(el) {
      const q = el.value.trim().toLowerCase();
      for (const r of document.querySelectorAll('#rvNotes .jn')) r.style.display = !q || r.dataset.q.includes(q) ? '' : 'none';
    },
    cWrite() {
      const doc = st.doc; const p = todayPick(doc); const c = p && byId(doc, p.c); if (!c) return;
      modal(c.t, `<p class="gd small">CONCEPT OF THE DAY · ${h(subjectName(c.s).toUpperCase())}</p><p class="muted">${h(c.q || '')}</p><p class="cans">${h(c.a)}</p>
        ${p.h ? `<p class="gd small">IN THE NEWS</p><p><b>${h(p.h)}</b>${p.u ? ` · <a href="${h(p.u)}" target="_blank" rel="noopener">read</a>` : ''}</p>` : ''}
        <textarea name="x" rows="3" placeholder="${p.h ? 'Your 2 lines: how does the concept explain this?' : 'Your 2 lines: where have you seen this lately?'}" required></textarea>`, (fd) => {
        const x = String(fd.get('x') || '').trim(); if (!x) return false;
        doc.conceptNotes.push({ id: D.newId(doc), t: Date.now(), c: c.id, h: p.h || '', u: p.u || '', x });
        toast(wroteToday(doc) && doc.conceptNotes.filter((n) => D.isoDate(n.t) === D.isoDate(Date.now())).length > 1 ? 'Note saved' : '💡 Saved · +30 XP');
      });
    },
    reelsOpen() { ensure(st.doc); sheet('Reels & Shorts', reelsSheetHtml(st.doc)); },
    reelsMode(el) {
      const doc = st.doc; ensure(doc); const today = D.isoDate(Date.now()), d = doc.reels[today] || {};
      doc.reels[today] = { ...d, s: d.s === el.dataset.v ? null : el.dataset.v }; changed(); sheet('Reels & Shorts', reelsSheetHtml(doc));
    },
  },
  forms: {
    reelsForm(fd) {
      const doc = st.doc; ensure(doc); const today = D.isoDate(Date.now()), d = doc.reels[today] || {}, v = String(fd.get('m') || '').trim();
      doc.reels[today] = { ...d, m: v === '' ? null : Math.max(0, Math.min(1440, Math.round(Number(v)) || 0)) };
      changed(); closeModal(); toast(v === '' ? 'Typed time cleared' : `📱 ${doc.reels[today].m} min saved for today`);
    },
  },
});
