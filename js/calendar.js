// Calendar: month grid + the day's agenda (tasks, classes, chases, process dates, habits due).
import { st, h, register, render } from './core.js?v=5.1.2';
import * as D from './data.js?v=5.1.2';

const hmOf = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
export function agenda(doc, day) {
  const from = D.startOfDay(day), to = D.addDays(from, 1), out = [];
  for (const c of D.classesOn(doc, from)) out.push({ start: c.s, end: c.e, emoji: '🎓', title: c.c, sub: [c.room, doc.attendance[D.classKey(c)] ? D.ATT[doc.attendance[D.classKey(c)]][0] : null].filter(Boolean).join(' · '), go: 'classes' });
  for (const t of doc.tasks) if (t.due >= from && t.due < to) out.push({ start: t.hasTime ? hmOf(t.due) : null, emoji: t.done ? '✅' : (D.CATEGORIES[t.cat] || ['', '📌'])[1], title: t.title, sub: D.CATEGORIES[t.cat]?.[0] || '', done: t.done, go: 'tasks' });
  for (const c of doc.companies) {
    if (D.stage(c.stage).closed) continue;
    if (c.next >= from && c.next < to) out.push({ start: c.chT ? hmOf(c.next) : null, emoji: '📞', title: `Chase ${c.name}`, sub: D.stage(c.stage).short, go: 'pc' });
    if (c.pdate >= from && c.pdate < to) out.push({ start: c.ptime ? hmOf(c.pdate) : null, emoji: '🏢', title: `${c.name} process`, sub: 'Process day', go: 'pc' });
  }
  const iso = D.isoDate(from), dow = ((new Date(from).getDay() + 6) % 7) + 1;   // 1 = Monday, like DayOfWeek
  for (const hb of doc.habits || []) {
    if (hb.s && iso < hb.s) continue;
    if ((hb.d || []).length && !(hb.d || []).includes(dow)) continue;
    out.push({ start: hb.t ?? null, emoji: hb.e || '✅', title: hb.n, sub: (doc.habitChecks || []).includes(`${iso}|${hb.id}`) ? 'Habit · done' : 'Habit', go: 'health' });
  }
  return out.sort((a, b) => (a.start ?? -1) - (b.start ?? -1));
}

function view() {
  const doc = st.doc, sel = st.ui.calDay || D.startOfDay();
  const m = st.ui.calMonth || (() => { const d = new Date(sel); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); })();
  const md = new Date(m), first = new Date(md.getFullYear(), md.getMonth(), 1), lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(md.getFullYear(), md.getMonth() + 1, 0).getDate();
  const cells = []; for (let i = 0; i < lead; i++) cells.push(null); for (let d = 1; d <= daysIn; d++) cells.push(new Date(md.getFullYear(), md.getMonth(), d).getTime());
  const items = agenda(doc, sel);
  return `<header class="head"><h2>Calendar</h2></header>
  <section class="card">
    <div class="row gap"><button data-a="calM" data-v="-1">‹</button><b class="grow center">${md.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><button data-a="calM" data-v="1">›</button><button data-a="calToday">Today</button></div>
    <div class="month"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span>
      ${cells.map((d) => { if (!d) return '<i></i>'; const a = agenda(doc, d), n = a.filter((x) => !x.done && !x.sub.startsWith('Habit')).length;
        return `<button class="mday ${d === sel ? 'on' : ''} ${d === D.startOfDay() ? 'today' : ''}" data-a="calPick" data-v="${d}"><b>${new Date(d).getDate()}</b>${n ? `<small>${'•'.repeat(Math.min(n, 4))}</small>` : ''}</button>`; }).join('')}</div>
  </section>
  <section class="card"><h3>${h(D.dayLabel(sel))} · ${h(D.fmtDate(sel))}</h3>
    ${items.map((x) => `<a class="item" href="#/${x.go}"><span class="emoji">${x.emoji}</span><div style="width:76px" class="muted small">${x.start != null ? D.fmtMinutes(x.start) : 'Any time'}</div><div class="grow ${x.done ? 'strike' : ''}"><div>${h(x.title)}</div><div class="muted small">${h(x.sub)}</div></div></a>`).join('') || '<p class="muted">Free day 🌤️</p>'}
  </section>`;
}

register({
  nav: [['calendar', '🗓️', 'Calendar']],
  views: { calendar: view },
  actions: {
    calPick(el) { st.ui.calDay = Number(el.dataset.v); render(); },
    calToday() { st.ui.calDay = D.startOfDay(); st.ui.calMonth = null; render(); },
    calM(el) { const d = new Date(st.ui.calMonth || st.ui.calDay || Date.now()); st.ui.calMonth = new Date(d.getFullYear(), d.getMonth() + Number(el.dataset.v), 1).getTime(); render(); },
  },
});
