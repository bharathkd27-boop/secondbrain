// v5.5 Deep focus — same data and rules as the phone's FocusModel.kt / FocusScreen.kt (synced both ways).
// Fields: focusSessions [{id,s,e,m,tg,n,k,p,x,q}], focusQueue [{id,n,k,m,d,t,u}], focusTarget, focusChecked ("yyyy-mm-dd"),
// focusRun {s,n,k,tg,q,pa,pm}. No reels / short-video tracking (the user said not to build it).
import { st, h, register, changed, render, toast, modal, closeModal } from './core.js?v=6.1';
import * as D from './data.js?v=6.1';

export const START_TARGET = 25, STEP = 5, MAX_TARGET = 180, DAYS_FOR_RAISE = 5;
export const KINDS = { BOOK: ['Book', '📖'], READ: ['Long read', '📰'], VIDEO: ['Lecture / video', '🎓'], STUDY: ['Study', '✍️'], WORK: ['Deep work', '💻'] };
const kind = (k) => KINDS[k] || KINDS.STUDY;

// ---------- rules (mirror of Focus in FocusModel.kt) ----------
export const weekStart = (t) => { const d = new Date(D.startOfDay(t)); const back = (d.getDay() + 6) % 7; d.setDate(d.getDate() - back); return d.getTime(); };
export const hitOf = (s) => (s.m || 0) >= (s.tg || START_TARGET);
const onDay = (list, day) => list.filter((s) => D.startOfDay(s.s) === day);
export const dayHit = (list, day) => onDay(list, day).some(hitOf);
export const longest = (list, day) => Math.max(0, ...onDay(list, day).map((s) => s.m || 0));
export const weekHits = (list, ws) => [0, 1, 2, 3, 4, 5, 6].filter((i) => dayHit(list, D.addDays(ws, i))).length;
export function minutes(list, from, days = 7) { const to = D.addDays(from, days); return list.filter((s) => { const d = D.startOfDay(s.s); return d >= from && d < to; }).reduce((a, s) => a + (s.m || 0), 0); }
export function curve(list, today = D.startOfDay(), weeks = 7) {
  const tw = weekStart(today), out = [];
  for (let k = weeks - 1; k >= 0; k--) { const ws = D.addDays(tw, -7 * k); out.push([ws, Math.max(0, ...list.filter((s) => weekStart(s.s) === ws).map((s) => s.m || 0))]); }
  return out;
}
export function streak(list, today = D.startOfDay()) {
  const hit = new Set(list.filter(hitOf).map((s) => D.startOfDay(s.s)));
  let d = hit.has(today) ? today : D.addDays(today, -1), days = 0, prevHit = false, lastMend = null, guard = 0;
  const mended = new Set();
  while (guard++ < 3660) {
    if (hit.has(d)) { days++; prevHit = true; d = D.addDays(d, -1); continue; }
    const room = lastMend == null || Math.round((lastMend - d) / D.DAY) >= 7;
    if (prevHit && hit.has(D.addDays(d, -1)) && room) { mended.add(d); lastMend = d; days++; prevHit = false; d = D.addDays(d, -1); continue; }
    break;
  }
  return { days, mended };
}
/** [newTarget, checkedMonday] after looking at last week, or null if it was already looked at. */
export function raise(list, target, checked, today = D.startOfDay()) {
  const lastWeek = D.addDays(weekStart(today), -7);
  if (checked && D.parseIso(checked) >= lastWeek) return null;
  const next = weekHits(list, lastWeek) >= DAYS_FOR_RAISE ? Math.min(target + STEP, MAX_TARGET) : target;
  return [next, D.isoDate(lastWeek)];
}
export const activeMs = (r, now = Date.now()) => Math.max(0, (r.pa ?? now) - r.s - (r.pm || 0));
export const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}m`);
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return (hh ? hh + ':' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'); };

function ensure(doc) { doc.focusSessions ||= []; doc.focusQueue ||= []; if (!doc.focusTarget) doc.focusTarget = START_TARGET; }
function weekCheck(doc) {
  const r = raise(doc.focusSessions, doc.focusTarget, doc.focusChecked); if (!r) return;
  const up = r[0] > doc.focusTarget; doc.focusTarget = r[0]; doc.focusChecked = r[1]; changed();
  if (up) toast(`🎉 Last week you hit 5+ days — your target is now ${r[0]} min`);
}
/** Ends the running session (under a minute isn't kept). Returns the saved session or null. */
export function endFocus(doc, pages = 0, note = '', queueDone = false, at = Date.now()) {
  const r = doc.focusRun; if (!r) return null;
  delete doc.focusRun;
  if (queueDone && r.q != null) { const q = doc.focusQueue.find((x) => x.id === r.q); if (q) q.d = true; }
  const m = Math.floor(activeMs(r, at) / 60000);
  if (m < 1) return null;
  const s = D.clean({ id: D.newId(doc), s: r.s, e: at, m, tg: r.tg || START_TARGET, n: r.n, k: r.k, p: Math.max(0, pages | 0), x: (note || '').trim(), q: r.q ?? null });
  doc.focusSessions.push(s); doc.focusSessions.sort((a, b) => a.s - b.s);
  return s;
}
export function startFocus(doc, title, k, q = null, at = Date.now()) {
  if (doc.focusRun) return;
  doc.focusRun = D.clean({ s: at, n: (title || '').trim() || kind(k)[0], k, tg: doc.focusTarget || START_TARGET, q, pm: 0 });
}

// ---------- views ----------
const ring = (p, label, sub, big = true) => {
  const r = big ? 50 : 22, w = big ? 10 : 5, c = 2 * Math.PI * r, sz = (r + w) * 2;
  return `<svg class="fring" viewBox="0 0 ${sz} ${sz}" width="${big ? 150 : 56}" height="${big ? 150 : 56}"><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="var(--high)" stroke-width="${w}"/>
    <circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="${p >= 1 ? 'var(--green)' : 'var(--amber)'}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(c * Math.min(1, p)).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${sz / 2} ${sz / 2})"/>
    ${big ? `<text x="50%" y="48%" text-anchor="middle" class="fclock" id="fClock">${label}</text><text x="50%" y="64%" text-anchor="middle" class="fsub">${h(sub)}</text>` : ''}</svg>`;
};
const kindChip = (k) => `<span class="kchip k-${k}">${h(kind(k)[0])}</span>`;

function sessionCard(doc) {
  const r = doc.focusRun;
  if (r) {
    const ms = activeMs(r), tgt = (r.tg || START_TARGET) * 60000;
    return `<section class="card fsec nsec tone-amber"><h3><b class="nn">01</b>Session <span class="small">target ${r.tg} min</span></h3><div class="center">
      ${ring(ms / tgt, fmtClock(ms), ms >= tgt ? 'target hit ✓' : 'of ' + fmtClock(tgt))}
      <div class="ftitle">${h(r.n)}</div><div class="muted small">${kind(r.k)[1]} ${h(kind(r.k)[0])}${r.pa ? ' · paused (doesn\'t count)' : ''}</div>
      <div class="row gap center-row mt-s"><button class="primary" data-a="fEnd">■ End</button><button data-a="fPause">${r.pa ? '▶ Resume' : 'Ⅱ Pause'}</button></div></div></section>`;
  }
  const open = doc.focusQueue.filter((q) => !q.d);
  return `<section class="card fsec nsec tone-amber"><h3><b class="nn">01</b>Session <span class="small">target ${doc.focusTarget} min</span></h3>
    <p class="muted small">Pick one long thing. Phone face down, notifications off — a pause stops the clock.</p>
    <form id="fStart" class="fform">
      ${open.length ? `<label>From your queue<select name="q"><option value="">—</option>${open.map((q) => `<option value="${q.id}">${kind(q.k)[1]} ${h(q.n)}</option>`).join('')}</select></label>` : ''}
      <label>What are you focusing on?<input name="n" placeholder="e.g. Thinking, Fast and Slow"></label>
      <label>Kind<select name="k">${Object.entries(KINDS).map(([k, [l, e]]) => `<option value="${k}">${e} ${l}</option>`).join('')}</select></label>
      <div class="row gap wrap"><span>Target</span><button type="button" data-a="fTarget" data-v="-5">−</button><b class="disp">${doc.focusTarget} min</b><button type="button" data-a="fTarget" data-v="5">+</button><span class="grow"></span><button class="primary">▶ Start</button></div>
    </form><p class="muted small">Grows by ${STEP} min after any week you hit it on ${DAYS_FOR_RAISE} of 7 days.</p></section>`;
}
function curveCard(doc) {
  const pts = curve(doc.focusSessions), pb = Math.max(0, ...doc.focusSessions.map((s) => s.m || 0)), top = Math.max(10, doc.focusTarget, ...pts.map((p) => p[1]));
  return `<section class="card fsec nsec tone-green"><h3><b class="nn">02</b>Attention-span curve <span class="small">${pb ? 'PB ' + fmtMin(pb) : 'no sessions yet'}</span></h3>
    <div class="fcurve"><i class="tline" style="bottom:${(doc.focusTarget / top * 100).toFixed(1)}%"></i>${pts.map(([, m]) => `<div><b style="height:${(m / top * 100).toFixed(1)}%"></b><small>${m ? fmtMin(m) : '–'}</small></div>`).join('')}</div>
    <p class="muted small">Longest unbroken session each week, last 7 weeks. Ochre line = today's target.</p></section>`;
}
function longCard(doc) {
  const ws = weekStart(Date.now()), now = minutes(doc.focusSessions, ws), last = minutes(doc.focusSessions, D.addDays(ws, -7)), d = now - last;
  const by = Object.keys(KINDS).map((k) => [k, doc.focusSessions.filter((s) => s.k === k && weekStart(s.s) >= ws).reduce((a, s) => a + (s.m || 0), 0)]).filter((x) => x[1] > 0);
  return `<section class="card fsec nsec tone-rose"><h3><b class="nn">03</b>Long-form this week</h3>
    <div class="stats3"><div><small>THIS WEEK</small><b class="disp">${fmtMin(now)}</b></div><div><small>LAST WEEK</small><b class="disp">${fmtMin(last)}</b></div><div><small>CHANGE</small><b class="disp ${d >= 0 ? 'ok' : 'error'}">${d >= 0 ? '+' : '−'}${fmtMin(Math.abs(d))}</b></div></div>
    ${by.map(([k, m]) => `<div class="row gap fkrow"><span class="fkl">${kind(k)[1]} ${h(kind(k)[0])}</span><div class="bar grow"><div><i class="k-${k}" style="width:${(m / Math.max(1, now) * 100).toFixed(1)}%"></i></div></div><span>${fmtMin(m)}</span></div>`).join('')}
    <p class="muted small">Focused minutes only (pauses left out). Week runs Monday to Sunday.</p></section>`;
}
function queueCard(doc) {
  const open = doc.focusQueue.filter((q) => !q.d).sort((a, b) => (a.t || 0) - (b.t || 0)), done = doc.focusQueue.length - open.length;
  return `<section class="card fsec nsec tone-sky"><h3><b class="nn">04</b>Queue <button class="link" data-a="fAdd">+ Add</button></h3>
    ${open.length ? '' : '<p class="muted small">Line up the long things — a book, a long read, a lecture. Add from Shelf or Saved in one tap.</p>'}
    ${open.map((q) => `<div class="item">${kindChip(q.k)}<div class="grow"><div>${h(q.n)}</div>${q.m ? `<div class="muted small">≈ ${fmtMin(q.m)} left</div>` : ''}</div>
      <button class="icon" data-a="fGo" data-id="${q.id}" ${doc.focusRun ? 'disabled' : ''} title="Start">▶</button><button class="icon" data-a="fAdd" data-id="${q.id}" title="Edit">✎</button><button class="check" data-a="fDone" data-id="${q.id}" title="Done"></button></div>`).join('')}
    ${done ? `<p class="muted small">${done} finished</p>` : ''}</section>`;
}
function streakCard(doc) {
  const today = D.startOfDay(), st2 = streak(doc.focusSessions, today), ws = weekStart(today), hits = weekHits(doc.focusSessions, ws);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => D.addDays(ws, i));
  return `<section class="card fsec nsec tone-amber"><h3><b class="nn">05</b>Streak <span class="small">${st2.days} day${st2.days === 1 ? '' : 's'}</span></h3>
    <div class="fstreak">${days.map((d) => `<div><i class="${dayHit(doc.focusSessions, d) ? 'hit' : st2.mended.has(d) ? 'mend' : ''} ${d === today ? 'today' : ''}"></i><small>${'MTWTFSS'[(new Date(d).getDay() + 6) % 7]}</small></div>`).join('')}</div>
    <p class="muted small">This week: ${hits} day${hits === 1 ? '' : 's'} hit${hits >= DAYS_FOR_RAISE ? ` — target goes up ${STEP} min next Monday.` : ` (${DAYS_FOR_RAISE} raises the target ${STEP} min).`}
    ${st2.mended.size ? ' Striped days were missed and mended in gold.' : " Miss one day between two good ones and it's mended, not reset."}</p></section>`;
}
function historyCard(doc) {
  const recent = [...doc.focusSessions].sort((a, b) => b.s - a.s).slice(0, 12);
  return `<section class="card fsec nsec tone-pine"><h3><b class="nn">06</b>Recent sessions</h3>${recent.length ? '' : '<p class="muted small">Nothing yet — your first session shows up here.</p>'}
    ${recent.map((s) => `<div class="item"><b class="disp fmin ${hitOf(s) ? 'ok' : ''}">${fmtMin(s.m)}</b><div class="grow"><div>${kind(s.k)[1]} ${h(s.n)}</div>
      <div class="muted small">${h(D.dueLabel(s.s, true))} · target ${s.tg}${s.p ? ` · ${s.p} pages` : ''}${s.x ? ' · ' + h(s.x) : ''}</div></div><button class="icon" data-a="fDel" data-id="${s.id}" title="Delete">✕</button></div>`).join('')}</section>`;
}
function view() {
  const doc = st.doc; ensure(doc); setTimeout(() => weekCheck(doc), 0);
  return `<header class="head"><div><h2>Deep focus</h2><p>One long session at a time</p></div></header>
    <div class="grid2 fgrid">${sessionCard(doc)}${curveCard(doc)}${longCard(doc)}${queueCard(doc)}${streakCard(doc)}${historyCard(doc)}</div>`;
}

/** The card on Today: running clock, or today's best vs target + streak. */
export function focusTodayCard(doc) {
  ensure(doc);
  const r = doc.focusRun;
  if (r) { const ms = activeMs(r), tgt = (r.tg || START_TARGET) * 60000;
    return `<section class="card fsec tone-amber"><h3>🎯 Deep focus <a href="#/focus">Open →</a></h3><div class="row gap">${ring(ms / tgt, '', '', false)}
      <div class="grow"><b class="disp big" id="fClockT">${fmtClock(ms)}</b> <span class="muted">/ ${r.tg}:00</span><div class="small">${h(r.n)}${r.pa ? ' · paused' : ''}</div></div><button data-a="fPause">${r.pa ? '▶' : 'Ⅱ'}</button></div></section>`; }
  const best = longest(doc.focusSessions, D.startOfDay()), s = streak(doc.focusSessions);
  return `<section class="card fsec tone-amber"><h3>🎯 Deep focus <a href="#/focus">Open →</a></h3><div class="row gap"><div class="grow"><b class="disp big">${fmtMin(best)} / ${doc.focusTarget}m today</b>
    <div class="muted small">${s.days ? `🔥 ${s.days}-day streak` : 'One unbroken session to hit today'}</div></div><a class="btnlike primary" href="#/focus">▶ Focus</a></div></section>`;
}

function queueDialog(q) {
  const doc = st.doc;
  const shelf = (doc.media || []).filter((m) => m.f == null && (m.k === 'BOOK' || m.k === 'VIDEO') && !doc.focusQueue.some((x) => x.n === m.ti));
  const saved = (doc.bookmarks || []).filter((b) => !b.r && !doc.focusQueue.some((x) => x.n === (b.t || b.u))).slice(-8).reverse();
  modal(q ? 'Edit' : 'Add to queue', `${!q && shelf.length ? `<label>From Shelf<select name="shelf"><option value="">—</option>${shelf.map((m) => `<option value="${m.id}">${m.k === 'BOOK' ? '📖' : '▶️'} ${h(m.ti)}</option>`).join('')}</select></label>` : ''}
    ${!q && saved.length ? `<label>From Saved<select name="saved"><option value="">—</option>${saved.map((b) => `<option value="${b.id}">🔖 ${h(b.t || b.u)}</option>`).join('')}</select></label>` : ''}
    <label>Title<input name="n" value="${h(q?.n || '')}"></label>
    <label>Kind<select name="k">${Object.entries(KINDS).map(([k, [l, e]]) => `<option value="${k}" ${(q?.k || 'READ') === k ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select></label>
    <label>Time left, minutes (optional)<input name="m" type="number" min="0" value="${q?.m || ''}"></label>`, (f) => {
    let n = String(f.get('n') || '').trim(), k = String(f.get('k')), m = Number(f.get('m')) || 0;
    const sm = shelf.find((x) => String(x.id) === f.get('shelf')), sb = saved.find((x) => String(x.id) === f.get('saved'));
    if (!n && sm) { n = sm.ti; k = sm.k === 'BOOK' ? 'BOOK' : 'VIDEO'; const left = (sm.tot || 0) - (sm.p || 0); if (!m && left > 0) m = sm.k === 'BOOK' ? Math.round(left * 1.5) : left; }
    if (!n && sb) { n = sb.t || sb.u; k = 'READ'; }
    if (!n) return false;
    if (q) Object.assign(q, { n, k, m }); else doc.focusQueue.push({ id: D.newId(doc), n, k, m, d: false, t: Date.now(), u: '' });
  }, q ? `<button type="button" class="danger" data-a="fQDel" data-id="${q.id}">Delete</button>` : '');
}

let tick;
register({
  nav: [['focus', '🎯', 'Deep focus']],
  views: { focus: view },
  after: {
    focus() {
      clearInterval(tick); const r = st.doc.focusRun; if (!r || r.pa) return;
      tick = setInterval(() => { const el = document.getElementById('fClock'); if (!el || !st.doc.focusRun) { clearInterval(tick); return; } el.textContent = fmtClock(activeMs(st.doc.focusRun)); }, 1000);
    },
    // the Today card's clock
    today() {
      clearInterval(tick); const r = st.doc.focusRun; if (!r || r.pa) return;
      tick = setInterval(() => { const el = document.getElementById('fClockT'); if (!el || !st.doc.focusRun) { clearInterval(tick); return; } el.textContent = fmtClock(activeMs(st.doc.focusRun)); }, 1000);
    },
  },
  forms: {
    fStart(fd) {
      const doc = st.doc; ensure(doc);
      const q = doc.focusQueue.find((x) => String(x.id) === fd.get('q'));
      const n = String(fd.get('n') || '').trim() || q?.n || '', k = q && !String(fd.get('n') || '').trim() ? q.k : String(fd.get('k'));
      startFocus(doc, n, k, q ? q.id : null); changed();
    },
  },
  actions: {
    fTarget(el) { const doc = st.doc; ensure(doc); doc.focusTarget = Math.min(MAX_TARGET, Math.max(5, doc.focusTarget + Number(el.dataset.v))); changed(); },
    fPause() {
      const r = st.doc.focusRun; if (!r) return; const t = Date.now();
      if (r.pa) { r.pm = (r.pm || 0) + Math.max(0, t - r.pa); delete r.pa; } else r.pa = t;
      changed();
    },
    fEnd() {
      const doc = st.doc, r = doc.focusRun; if (!r) return;
      const m = Math.floor(activeMs(r) / 60000);
      modal('End session?', `<p>${fmtMin(m)} focused on <b>${h(r.n)}</b>${m >= r.tg ? ' — target hit 🎯' : ` (target ${r.tg})`}</p>
        ${r.k === 'BOOK' ? '<label>Pages read (optional)<input name="p" type="number" min="0"></label>' : ''}
        <label>One line on it (optional)<input name="x"></label>
        ${r.q != null ? '<label class="row gap"><input type="checkbox" name="done"> Finished it — take it off the queue</label>' : ''}`, (f) => {
        const saved = { ...r }, item = doc.focusQueue.find((x) => x.id === r.q), wasDone = item?.d, s = endFocus(doc, Number(f.get('p')) || 0, String(f.get('x') || ''), f.get('done') === 'on');
        if (!s) toast('Under a minute — not logged');
        else toast(`🎯 ${fmtMin(s.m)} logged${hitOf(s) ? ' · target hit' : ''}`, () => { doc.focusSessions = doc.focusSessions.filter((x) => x.id !== s.id); if (!doc.focusRun) doc.focusRun = saved; if (item) item.d = wasDone; });
      }, '<button type="button" class="danger" data-a="fDiscard">Discard</button>');
    },
    fDiscard() { delete st.doc.focusRun; closeModal(); changed(); },
    fGo(el) { const doc = st.doc, q = doc.focusQueue.find((x) => x.id === Number(el.dataset.id)); if (q && !doc.focusRun) { startFocus(doc, q.n, q.k, q.id); changed(); } },
    fDone(el) { const q = st.doc.focusQueue.find((x) => x.id === Number(el.dataset.id)); if (!q) return; q.d = true; toast(`✓ ${q.n.slice(0, 30)} done`, () => { q.d = false; }); changed(); },
    fAdd(el) { ensure(st.doc); queueDialog(el.dataset.id ? st.doc.focusQueue.find((x) => x.id === Number(el.dataset.id)) : null); },
    fQDel(el) { const doc = st.doc, q = doc.focusQueue.find((x) => x.id === Number(el.dataset.id)); if (!q) return; doc.focusQueue = doc.focusQueue.filter((x) => x !== q); closeModal(); toast('Removed from queue', () => doc.focusQueue.push(q)); changed(); },
    fDel(el) { const doc = st.doc, s = doc.focusSessions.find((x) => x.id === Number(el.dataset.id)); if (!s) return; doc.focusSessions = doc.focusSessions.filter((x) => x !== s); toast('Session deleted', () => { doc.focusSessions.push(s); doc.focusSessions.sort((a, b) => a.s - b.s); }); changed(); },
  },
});
