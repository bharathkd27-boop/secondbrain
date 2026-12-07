// Classes: week schedule, add / edit / delete, duplicate sessions, attendance with the phone's rules.
import { st, h, register, changed, render, toast, modal, sheet, closeModal } from './core.js?v=5.3.1';
import * as D from './data.js?v=5.3.1';

export const SLOTS = [540, 645, 750, 885, 990];      // 9:00, 10:45, 12:30, 2:45, 4:30 — 90 min each
const name = (c) => c.c.split(' · ')[0].replace(/\s*\([A-Z][A-Z0-9&]{1,7}\)\s*$/, '').trim() || D.code(c.c);
const session = (c) => { const m = c.c.match(/·\s*S(\d{1,2})\b/); return m ? Number(m[1]) : null; };
const dupKey = (c) => (session(c) != null ? `${D.code(c.c)}#${session(c)}` : D.classKey(c));
const end = (c) => D.at(D.parseIso(c.d), c.e);

export function duplicates(doc) {
  const g = new Map();
  for (const c of doc.classes) { const k = dupKey(c); if (!g.has(k)) g.set(k, []); g.get(k).push(c); }
  return [...g.values()].filter((l) => l.length > 1).map((l) => l.sort((a, b) => a.d.localeCompare(b.d) || a.s - b.s));
}

/** Same numbers as Store.courseStats / CourseStats on the phone. */
export function courseStats(doc, at = Date.now()) {
  const my = doc.myCourses || [], core = doc.coreCourses || [], credits = doc.credits || {};
  const minPct = doc.minAttendance ?? 50, per = doc.sessionsPerCourse ?? 13;
  const creditsOf = (code) => credits[code.toUpperCase()] ?? 2;
  const sessionsFor = (code) => Math.floor((per * creditsOf(code) + 1) / 2);
  const mine = (code, nm) => !my.length || my.some((x) => x.toLowerCase() === code.toLowerCase() || x.toLowerCase() === nm.toLowerCase());
  const by = new Map();
  for (const c of doc.classes) { const k = D.code(c.c); if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
  const rows = [];
  for (const [code, list] of by) {
    if (!mine(code, name(list[0]))) continue;
    let a = 0, m = 0, u = 0, up = 0, px = 0;
    for (const c of list) {
      const mark = doc.attendance[D.classKey(c)];
      if (end(c) >= at) { if (mark !== 'CANCELLED') up++; }
      else if (mark === 'ATTENDED') a++; else if (mark === 'PROXY') { a++; px++; } else if (mark === 'MISSED') m++; else if (!mark) u++;
    }
    rows.push(stats(code, name(list[0]), core.some((x) => x.toLowerCase() === code.toLowerCase()), a, m, u, up, sessionsFor(code), minPct, creditsOf(code), px));
  }
  for (const mc of my) if (![...by.keys()].some((k) => k.toLowerCase() === mc.toLowerCase()) && ![...by.values()].some((l) => name(l[0]).toLowerCase() === mc.toLowerCase()))
    rows.push(stats(mc, mc === 'CEG' ? 'Corporate Ethics and Governance' : mc, core.some((x) => x.toLowerCase() === mc.toLowerCase()), 0, 0, 0, 0, sessionsFor(mc), minPct, creditsOf(mc), 0));
  return rows;
}
function stats(code, nm, core, attended, missed, unmarked, upcoming, total, minPct, credits, proxied) {
  const held = attended + missed + unmarked, started = held > 0;
  const mustAttendTotal = Math.floor(total * minPct / 100) + 1;
  const canMiss = total - mustAttendTotal - missed, stillNeed = Math.max(0, mustAttendTotal - attended);
  const remaining = Math.max(0, total - attended - missed), done = attended >= mustAttendTotal;
  return { code, name: nm, core, attended, missed, unmarked, upcoming, total, minPct, credits, proxied, started, mustAttendTotal, canMiss, stillNeed, remaining,
    reachable: stillNeed <= remaining, done, mustAttend: started && !done && canMiss <= 1, pct: started ? attended * 100 / total : null };
}
export function riskLine(s) {
  return `${s.attended}/${s.total} attended · need ${s.mustAttendTotal} · ` + (!s.reachable ? `can't reach ${s.minPct}% any more` : s.canMiss < 0 ? 'over the miss limit' : s.canMiss === 0 ? 'no misses left' : `only ${s.canMiss} miss${s.canMiss === 1 ? '' : 'es'} left`);
}

function weekStart() { const t = st.ui.cweek || D.startOfDay(); const d = new Date(t); return D.addDays(D.startOfDay(t), -((d.getDay() + 6) % 7)); }
const attButtons = (c) => {
  const k = D.classKey(c), a = st.doc.attendance[k], started = D.classStart(c) <= Date.now();
  return Object.entries(D.ATT).map(([key, [lab, em]]) => `<button class="mini ${a === key ? 'on' : ''}" ${started ? '' : 'disabled title="Can be marked once it starts"'} data-a="cMark" data-k="${h(k)}" data-v="${key}" title="${lab}">${em}</button>`).join('');
};

function view() {
  const doc = st.doc, tab = st.ui.ctab || 'week';
  const tabs = `<div class="seg">${[['week', 'Schedule'], ['att', 'Attendance'], ['courses', 'My courses']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="cTab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (tab === 'att') {
    const rows = courseStats(doc), past = doc.classes.filter((c) => end(c) < Date.now() && !doc.attendance[D.classKey(c)]).sort((a, b) => D.classStart(b) - D.classStart(a));
    return `<header class="head"><h2>Classes</h2>${tabs}</header>
    ${past.length ? `<section class="card"><h3>Still to mark <span class="muted">${past.length}</span></h3>${past.slice(0, 30).map((c) => `<div class="item"><div class="grow"><div>${h(c.c)}</div><div class="muted small">${h(D.dayLabel(D.parseIso(c.d)))} · ${D.fmtMinutes(c.s)}</div></div>${attButtons(c)}</div>`).join('')}</section>` : ''}
    <section class="cards">${rows.map((s) => `<article class="card ${s.mustAttend ? 'warn' : ''}"><div class="row gap"><b class="grow">${h(s.name)} <span class="muted small">${h(s.code)}${s.core ? ' · core' : ''}</span></b>${s.pct != null ? `<span class="big">${Math.round(s.pct)}%</span>` : ''}</div>
      <div class="bar1"><i style="width:${Math.min(100, s.attended * 100 / s.total)}%"></i><b style="left:${s.mustAttendTotal * 100 / s.total}%"></b></div>
      <p class="small">${s.started ? h(riskLine(s)) : 'Not started yet'}${s.proxied ? ` · ${s.proxied} by proxy` : ''}</p>
      <p class="muted small">${s.attended} attended · ${s.missed} missed · ${s.unmarked} unmarked · ${s.upcoming} upcoming · ${s.credits} credits (${s.total} sessions)</p>
      ${s.mustAttend ? '<p class="error small">🚨 Must attend every class now</p>' : ''}</article>`).join('') || '<section class="card"><p class="muted">No classes yet — import the timetable on the phone (Plan → Schedule) or add them here.</p></section>'}</section>
    <p class="muted small">Attendance = attended ÷ all ${doc.sessionsPerCourse ?? 13} sessions of a 2-credit course; you need more than ${doc.minAttendance ?? 50}%.</p>`;
  }
  if (tab === 'courses') {
    return `<header class="head"><h2>Classes</h2>${tabs}</header>
    <section class="card"><form id="cCourses">
      <label>Your courses (one per line, the way the timetable writes them)<textarea name="my" rows="8" class="wide">${h((doc.myCourses || []).join('\n'))}</textarea></label>
      <label>Core courses (comma separated)<input name="core" value="${h((doc.coreCourses || []).join(', '))}" class="wide"></label>
      <label>Credits other than 2 (e.g. FM=3, SSE=1)<input name="credits" value="${h(Object.entries(doc.credits || {}).map(([k, v]) => `${k}=${v}`).join(', '))}" class="wide"></label>
      <div class="row gap wrap"><label>Section<select name="section">${'ABCDEF'.split('').map((x) => `<option ${doc.section === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Minimum %<input type="number" name="min" value="${doc.minAttendance ?? 50}" min="1" max="99" style="width:90px"></label>
      <label>Sessions in a 2-credit course<input type="number" name="per" value="${doc.sessionsPerCourse ?? 13}" min="1" max="40" style="width:90px"></label></div>
      <div class="row"><span class="grow"></span><button class="primary">Save</button></div></form>
      <p class="muted small">Importing a timetable PDF is done on the phone (it reads the PDF there); the classes then appear here.</p></section>`;
  }
  const ws = weekStart(), days = [0, 1, 2, 3, 4, 5, 6].map((i) => D.addDays(ws, i));
  const dups = duplicates(doc);
  return `<header class="head"><h2>Classes</h2>${tabs}</header>
  ${dups.length ? `<section class="card warn"><h3>⚠️ ${dups.length} duplicate session${dups.length > 1 ? 's' : ''}</h3><p class="muted small">Each session of a subject happens only once. Keep the right one — the others are deleted.</p>
    ${dups.map((g) => `<h4>${h(D.code(g[0].c))}${session(g[0]) != null ? ' · S' + session(g[0]) : ''} · ${g.length} entries</h4>${g.map((c) => `<div class="item"><div class="grow">${h(D.fmtDate(D.parseIso(c.d)))} · ${D.fmtMinutes(c.s)}${c.room ? ' · ' + h(c.room) : ''}${doc.attendance[D.classKey(c)] ? ' · ' + D.ATT[doc.attendance[D.classKey(c)]][1] : ''}</div><button data-a="cKeep" data-id="${c.id}">Keep</button><button class="ghost danger" data-a="cDel" data-id="${c.id}">Delete</button></div>`).join('')}`).join('')}</section>` : ''}
  <section class="card"><div class="row gap"><button data-a="cWeek" data-v="-7">‹</button><b class="grow center">Week of ${h(D.fmtDate(ws))}</b><button data-a="cWeek" data-v="7">›</button><button class="primary" data-a="cEdit">+ Add</button></div></section>
  ${days.map((d) => { const l = D.classesOn(doc, d); return l.length ? `<section class="card"><h3>${h(D.dayLabel(d))} · ${h(D.fmtDate(d))}</h3>${l.map((c) => `<div class="item"><div style="width:76px"><b>${D.fmtMinutes(c.s)}</b><div class="muted small">${D.fmtMinutes(c.e)}</div></div>
    <div class="grow clickable" data-a="cEdit" data-id="${c.id}"><div>${h(c.c)}</div><div class="muted small">${h([c.room, c.fac].filter(Boolean).join(' · '))}</div></div>${attButtons(c)}<button class="icon" data-a="cDel" data-id="${c.id}">🗑</button></div>`).join('')}</section>` : ''; }).join('')
    || '<section class="card"><p class="muted">No classes this week.</p></section>'}`;
}

function edit(c) {
  const doc = st.doc;
  modal(c ? 'Edit class' : 'Add class', `
    <label>Course<input name="c" value="${h(c?.c || '')}" required list="courseNames"></label>
    <datalist id="courseNames">${[...new Set(doc.classes.map((x) => x.c.split(' · ')[0]))].map((n) => `<option value="${h(n)}">`).join('')}</datalist>
    <div class="row gap"><label class="grow">Room<input name="room" value="${h(c?.room || '')}"></label><label class="grow">Faculty<input name="fac" value="${h(c?.fac || '')}"></label></div>
    <label>Date<input type="date" name="d" value="${c?.d || D.isoDate(Math.max(D.startOfDay(), weekStart()))}" required></label>
    <div class="chips">${SLOTS.map((s) => `<label class="chipb"><input type="radio" name="slot" value="${s}" ${(c ? c.s === s && c.e - c.s === 90 : s === SLOTS[0]) ? 'checked' : ''}> ${D.fmtMinutes(s)}</label>`).join('')}<label class="chipb"><input type="radio" name="slot" value="custom" ${c && !(SLOTS.includes(c.s) && c.e - c.s === 90) ? 'checked' : ''}> Other time</label></div>
    <div class="row gap"><label class="grow">Start<input type="time" name="s" value="${c ? hm(c.s) : ''}"></label><label class="grow">End<input type="time" name="e" value="${c ? hm(c.e) : ''}"></label></div>`,
  (f) => {
    let s, e;
    if (f.get('slot') === 'custom') { s = mins(f.get('s')); e = mins(f.get('e')); if (s == null || e == null || e <= s) return false; }
    else { s = Number(f.get('slot')); e = s + 90; }
    const v = { c: String(f.get('c')).trim(), d: String(f.get('d')), s, e, room: String(f.get('room')).trim(), fac: String(f.get('fac')).trim() };
    if (c) {
      const oldKey = D.classKey(c); Object.assign(c, v); const nk = D.classKey(c);
      // the attendance mark moves with the class (like the phone)
      if (oldKey !== nk && doc.attendance[oldKey]) { if (!doc.classes.some((x) => x !== c && D.classKey(x) === oldKey)) { doc.attendance[nk] ??= doc.attendance[oldKey]; delete doc.attendance[oldKey]; } }
    } else doc.classes.push({ id: D.newId(doc), ...v });
  }, c ? `<button type="button" class="ghost danger" data-a="cDel" data-id="${c.id}">Delete</button>` : '');
}
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const mins = (v) => { if (!v) return null; const [a, b] = String(v).split(':').map(Number); return a * 60 + b; };

register({
  nav: [['classes', '🎓', 'Classes']],
  views: { classes: view },
  forms: {
    cCourses(fd) {
      const doc = st.doc;
      doc.myCourses = [...new Set(String(fd.get('my')).split('\n').map((x) => x.trim()).filter(Boolean))];
      doc.coreCourses = String(fd.get('core')).split(',').map((x) => x.trim()).filter(Boolean);
      const cr = {}; for (const p of String(fd.get('credits')).split(',')) { const [k, v] = p.split('=').map((x) => x && x.trim()); if (k && Number(v) && Number(v) !== 2) cr[k.toUpperCase()] = Number(v); }
      doc.credits = cr; doc.section = String(fd.get('section'));
      doc.minAttendance = Math.min(99, Math.max(1, Number(fd.get('min')) || 50)); doc.sessionsPerCourse = Math.min(40, Math.max(1, Number(fd.get('per')) || 13));
      toast('Saved'); changed();
    },
  },
  actions: {
    cTab(el) { st.ui.ctab = el.dataset.v; render(); },
    cWeek(el) { st.ui.cweek = D.addDays(weekStart(), Number(el.dataset.v)); render(); },
    cEdit(el) { edit(el.dataset.id ? st.doc.classes.find((x) => x.id === Number(el.dataset.id)) : null); },
    cDel(el) { const doc = st.doc, c = doc.classes.find((x) => x.id === Number(el.dataset.id)); if (!c) return; doc.classes = doc.classes.filter((x) => x !== c); closeModal(); toast(`${D.code(c.c)} removed`, () => doc.classes.push(c)); changed(); },
    cKeep(el) {
      const doc = st.doc, c = doc.classes.find((x) => x.id === Number(el.dataset.id)); if (!c) return;
      const gone = doc.classes.filter((x) => x !== c && dupKey(x) === dupKey(c));
      doc.classes = doc.classes.filter((x) => !gone.includes(x)); toast(`Kept ${D.fmtDate(D.parseIso(c.d))}`, () => doc.classes.push(...gone)); changed();
    },
    cMark(el) {
      const doc = st.doc, k = el.dataset.k, v = el.dataset.v;
      if (doc.attendance[k] === v) delete doc.attendance[k]; else doc.attendance[k] = v; changed();
    },
  },
});
