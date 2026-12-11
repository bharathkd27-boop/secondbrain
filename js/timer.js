// Timer (Toggl-style) — same entries and projects as the phone's Plan → Timer.
import { st, h, register, changed, render, toast, modal } from './core.js?v=5.4.1';
import * as D from './data.js?v=5.4.1';

export const color = (c) => '#' + ((Number(c) || 0x8E8AA3) & 0xFFFFFF).toString(16).padStart(6, '0');
const PROJECT_COLORS = [0xFFC4B0FA, 0xFFF5A3CF, 0xFF8CCBF5, 0xFF8FE0AE, 0xFFFBB487, 0xFFF5D878, 0xFF9ADFD6, 0xFFF79A9A, 0xFFA9B4F8, 0xFFA3A3A3];
const project = (doc, id) => doc.projects.find((p) => p.id === id);
export const running = (doc) => [...doc.timeEntries].reverse().find((e) => e.e == null);
const fmtClock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

function stopRunning(doc, at) { let any = false; for (const e of doc.timeEntries) if (e.e == null) { e.e = Math.max(at, e.s); any = true; } return any; }
export function startTimer(doc, desc, p, at = Date.now()) {
  stopRunning(doc, at);
  const e = { id: D.newId(doc), d: (desc || '').trim(), s: at }; if (p != null) e.p = p;
  doc.timeEntries.push(e); return e;
}
function recent(doc, n = 6) {
  const seen = new Set(), out = [];
  for (const e of [...doc.timeEntries].reverse()) {
    if (!e.d && e.p == null) continue;
    const k = e.d.toLowerCase() + '|' + (e.p ?? '');
    if (!seen.has(k)) { seen.add(k); out.push(e); } if (out.length >= n) break;
  }
  return out;
}
function suggestions(doc, q, n = 5) {
  const s = q.trim().toLowerCase(); if (!s) return [];
  const seen = new Set();
  return [...doc.timeEntries].reverse().filter((e) => e.d && e.d.toLowerCase().includes(s))
    .filter((e) => { const k = e.d.toLowerCase() + '|' + (e.p ?? ''); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (a.d.toLowerCase().startsWith(s) ? 0 : 1) - (b.d.toLowerCase().startsWith(s) ? 0 : 1)).slice(0, n);
}
export function academics(doc) {
  let p = doc.projects.find((x) => (x.n || '').toLowerCase() === 'academics');
  if (!p) { p = { id: D.newId(doc), n: 'Academics', c: 0xFF9ADFD6 }; doc.projects.push(p); }
  return p;
}
export function classNow(doc, at = Date.now()) {
  return doc.classes.filter((c) => D.classStart(c) <= at && at < D.at(D.parseIso(c.d), c.e) && doc.attendance[D.classKey(c)] !== 'CANCELLED')
    .sort((a, b) => a.s - b.s)[0];
}
export function trackClass(doc, c, at = Date.now()) {
  const lastEnd = Math.max(0, ...doc.timeEntries.map((e) => e.e || 0).filter((x) => x <= at));
  return startTimer(doc, c.c, academics(doc).id, Math.min(at, Math.max(D.classStart(c), lastEnd)));
}
function byProject(doc, from, to) {
  const m = new Map();
  for (const e of doc.timeEntries) {
    if (e.s < from || e.s >= to) continue;
    const p = project(doc, e.p) ? e.p : null;
    m.set(p, (m.get(p) || 0) + Math.max(0, (e.e ?? Date.now()) - e.s));
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

let tick;
function view() {
  const doc = st.doc, r = running(doc), span = st.ui.tspan || 'today';
  const today = D.startOfDay();
  const from = span === 'today' ? today : (() => { const d = new Date(today); const dow = (d.getDay() + 6) % 7; return D.addDays(today, -dow); })();
  const totals = byProject(doc, from, D.addDays(today, 1)), total = totals.reduce((s, x) => s + x[1], 0);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => D.addDays(today, -i)).filter((d) => doc.timeEntries.some((e) => D.startOfDay(e.s) === d));
  const cls = r ? null : classNow(doc);
  const pid = st.ui.tproj ?? null, q = st.ui.tdesc || '';
  return `
  <header class="head"><h2>Timer</h2></header>
  <section class="card">
    ${r ? `<div class="row gap"><div class="grow"><b>${h(r.d || '(no description)')}</b><div class="muted small"><span class="dot" style="background:${color(project(doc, r.p)?.c)}"></span> ${h(project(doc, r.p)?.n || 'No project')} · since ${h(D.fmtTime(r.s))}</div></div>
         <span class="big" id="runClock">${fmtClock(Date.now() - r.s)}</span><button class="primary" data-a="tStop">■ Stop</button></div>`
    : `${cls ? `<div class="banner row gap"><span class="grow">🎓 <b>${h(D.code(cls.c))}</b> class is on now · track it under Academics from ${h(D.fmtMinutes(cls.s))}</span><button data-a="tClass" data-id="${cls.id}">▶ Track</button></div>` : ''}
      <form id="tStart" class="row gap wrap"><input id="tdesc" name="d" value="${h(q)}" placeholder="What are you working on?" class="grow" autocomplete="off">
        <select name="p"><option value="">No project</option>${doc.projects.map((p) => `<option value="${p.id}" ${pid === p.id ? 'selected' : ''}>${h(p.n)}</option>`).join('')}</select>
        <button class="primary">▶ Start</button></form>
      ${suggestions(doc, q).filter((e) => e.d.toLowerCase() !== q.trim().toLowerCase()).map((e) => `<div class="item clickable" data-a="tPick" data-id="${e.id}"><span class="dot" style="background:${color(project(doc, e.p)?.c)}"></span><div class="grow">${h(e.d)}</div><span class="muted small">${h(project(doc, e.p)?.n || 'No project')}</span></div>`).join('')}
      <div class="chips">${recent(doc).map((e) => `<button class="chipb" data-a="tCont" data-id="${e.id}">▶ ${h(e.d || project(doc, e.p)?.n || 'Untitled')}</button>`).join('')}</div>`}
  </section>
  <section class="card">
    <div class="row gap"><span class="big grow">${total ? D.fmtSpan(total) : '0m'}</span>
      <div class="seg">${[['today', 'Today'], ['week', 'This week']].map(([k, l]) => `<button class="${span === k ? 'on' : ''}" data-a="tSpan" data-v="${k}">${l}</button>`).join('')}</div></div>
    ${total ? `<div class="stack">${totals.map(([p, ms]) => `<i style="flex:${ms};background:${color(project(doc, p)?.c)}"></i>`).join('')}</div>
      ${totals.map(([p, ms]) => `<div class="item"><span class="dot" style="background:${color(project(doc, p)?.c)}"></span><span class="grow">${h(project(doc, p)?.n || 'No project')}</span><b>${D.fmtSpan(ms)}</b><span class="muted small">${Math.round(ms * 100 / total)}%</span></div>`).join('')}`
      : `<p class="muted">Nothing tracked ${span === 'today' ? 'today' : 'this week'} yet.</p>`}
  </section>
  <section class="card"><h3>Projects <button class="link" data-a="tProj">+ New</button></h3>
    <div class="chips">${doc.projects.map((p) => `<button class="chipb" data-a="tProj" data-id="${p.id}"><span class="dot" style="background:${color(p.c)}"></span> ${h(p.n)}</button>`).join('')}</div></section>
  <section class="card"><h3>Time entries <button class="link" data-a="tEntry">+ Add manually</button></h3>
    ${days.map((d) => { const list = doc.timeEntries.filter((e) => D.startOfDay(e.s) === d).sort((a, b) => b.s - a.s);
      return `<h4>${h(D.dayLabel(d))} · ${D.fmtSpan(list.reduce((s, e) => s + Math.max(0, (e.e ?? Date.now()) - e.s), 0))}</h4>${list.map((e) => `<div class="item"><span class="dot" style="background:${color(project(doc, e.p)?.c)}"></span>
        <div class="grow clickable" data-a="tEntry" data-id="${e.id}"><div>${h(e.d || '(no description)')}</div><div class="muted small">${h(project(doc, e.p)?.n || 'No project')} · ${h(D.fmtTime(e.s))}–${e.e ? h(D.fmtTime(e.e)) : 'now'}</div></div>
        <b>${e.e ? D.fmtSpan(e.e - e.s) : '…'}</b>${e.e ? `<button class="icon" data-a="tCont" data-id="${e.id}" title="Continue">▶</button>` : ''}</div>`).join('')}`; }).join('') || '<p class="muted">Your tracked time for the last 7 days shows here.</p>'}
  </section>
  <p class="muted small">The “nothing tracked for 20 min” reminder and the running-timer notification are on the phone; a timer you start here shows there after the next sync.</p>`;
}

const tv = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function entryDialog(e) {
  const doc = st.doc, base = e || { d: '', s: Date.now() - 3600000, e: Date.now() };
  modal(e ? 'Edit time entry' : 'Add time entry', `
    <label>What were you doing?<input name="d" value="${h(base.d)}"></label>
    <label>Project<select name="p"><option value="">No project</option>${doc.projects.map((p) => `<option value="${p.id}" ${base.p === p.id ? 'selected' : ''}>${h(p.n)}</option>`).join('')}</select></label>
    <div class="row gap"><label class="grow">Day<input type="date" name="day" value="${D.isoDate(base.s)}"></label><label class="grow">Start<input type="time" name="s" value="${tv(base.s)}"></label>
    <label class="grow">End<input type="time" name="e" value="${base.e ? tv(base.e) : ''}" ${e && e.e == null ? 'disabled' : ''}></label></div>`,
  (f) => {
    const day = D.parseIso(String(f.get('day'))), [sh, sm] = String(f.get('s')).split(':').map(Number);
    const s = D.at(day, sh * 60 + sm);
    let en = null;
    if (f.get('e')) { const [eh, em] = String(f.get('e')).split(':').map(Number); en = D.at(day, eh * 60 + em); if (en < s) en += D.DAY; }
    const p = f.get('p') ? Number(f.get('p')) : null;
    if (e) { e.d = String(f.get('d')).trim(); if (p != null) e.p = p; else delete e.p; e.s = Math.min(s, Date.now()); if (e.e != null) e.e = Math.max(en ?? e.e, e.s); }
    else { if (en == null) return false; const n = { id: D.newId(doc), d: String(f.get('d')).trim(), s, e: Math.max(s, en) }; if (p != null) n.p = p; doc.timeEntries.push(n); doc.timeEntries.sort((a, b) => a.s - b.s); }
  }, e ? `<button type="button" class="ghost danger" data-a="tDel" data-id="${e.id}">Delete</button>` : '');
}
function projectDialog(p) {
  const doc = st.doc;
  modal(p ? 'Edit project' : 'New project', `<label>Project name<input name="n" value="${h(p?.n || '')}" required></label>
    <div class="chips">${PROJECT_COLORS.map((c, i) => `<label class="chipb"><input type="radio" name="c" value="${c}" ${(p ? p.c === c : i === doc.projects.length % PROJECT_COLORS.length) ? 'checked' : ''}><span class="dot" style="background:${color(c)}"></span></label>`).join('')}</div>`,
  (f) => {
    const n = String(f.get('n')).trim(); if (!n || doc.projects.some((x) => x !== p && x.n.toLowerCase() === n.toLowerCase())) return false;
    const c = Number(f.get('c'));
    if (p) Object.assign(p, { n, c }); else doc.projects.push({ id: D.newId(doc), n, c });
  }, p ? `<button type="button" class="ghost danger" data-a="tProjDel" data-id="${p.id}">Delete</button>` : '');
}

register({
  nav: [['timer', '⏱', 'Timer']],
  views: { timer: view },
  after: { timer() { clearInterval(tick); const r = running(st.doc); if (r) tick = setInterval(() => { const el = document.getElementById('runClock'); if (el) el.textContent = fmtClock(Date.now() - r.s); else clearInterval(tick); }, 1000); } },
  forms: { tStart(fd) { startTimer(st.doc, String(fd.get('d')), fd.get('p') ? Number(fd.get('p')) : null); st.ui.tdesc = ''; changed(); } },
  actions: {
    'input:tdesc'(el) { st.ui.tdesc = el.value; const pos = el.selectionStart; render(); const n = document.getElementById('tdesc'); n.focus(); n.setSelectionRange(pos, pos); },
    tStop() { stopRunning(st.doc, Date.now()); changed(); },
    tSpan(el) { st.ui.tspan = el.dataset.v; render(); },
    tPick(el) { const e = st.doc.timeEntries.find((x) => x.id === Number(el.dataset.id)); if (e) { st.ui.tdesc = e.d; st.ui.tproj = e.p ?? null; render(); } },
    tCont(el) { const e = st.doc.timeEntries.find((x) => x.id === Number(el.dataset.id)); if (e) { startTimer(st.doc, e.d, e.p ?? null); changed(); } },
    tClass(el) { const c = st.doc.classes.find((x) => x.id === Number(el.dataset.id)); if (c) { trackClass(st.doc, c); toast(`Tracking ${D.code(c.c)} under Academics`); changed(); } },
    tEntry(el) { entryDialog(el.dataset.id ? st.doc.timeEntries.find((x) => x.id === Number(el.dataset.id)) : null); },
    tDel(el) { const doc = st.doc, e = doc.timeEntries.find((x) => x.id === Number(el.dataset.id)); if (!e) return; doc.timeEntries = doc.timeEntries.filter((x) => x !== e); document.getElementById('modal').innerHTML = ''; toast('Time entry deleted', () => doc.timeEntries.push(e)); changed(); },
    tProj(el) { projectDialog(el.dataset.id ? st.doc.projects.find((x) => x.id === Number(el.dataset.id)) : null); },
    tProjDel(el) { const doc = st.doc, p = doc.projects.find((x) => x.id === Number(el.dataset.id)); if (!p || !confirm(`Delete ${p.n}? Entries keep their time.`)) return; doc.projects = doc.projects.filter((x) => x !== p); document.getElementById('modal').innerHTML = ''; toast('Project deleted', () => doc.projects.push(p)); changed(); },
  },
});
