// Weekly review — the same numbers, score and takeaways as the phone (Review.kt); your words saved in "reviews".
import { st, h, register, changed, render, toast } from './core.js?v=5.4.1';
import * as D from './data.js?v=5.4.1';

const MOOD_SCORE = { GREAT: 5, GOOD: 4, CALM: 4, OKAY: 3, TIRED: 2, STRESSED: 2, LOW: 2, SAD: 1, ANGRY: 1 };
const MOOD_EMOJI = { GREAT: '😄', GOOD: '🙂', CALM: '😌', OKAY: '😐', TIRED: '😴', STRESSED: '😤', LOW: '😔', SAD: '😢', ANGRY: '😠' };
const monday = (t) => { const d = new Date(D.startOfDay(t)); return D.addDays(d.getTime(), -((d.getDay() + 6) % 7)); };
const reviewWeek = () => { const t = D.startOfDay(); return new Date(t).getDay() === 0 ? monday(t) : D.addDays(monday(t), -7); };
const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min}m`);

export function weekStats(doc, start) {
  const today = D.startOfDay(), endDay = Math.min(D.addDays(start, 6), today);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => D.addDays(start, i)).filter((d) => d <= endDay);
  const from = start, to = D.addDays(endDay, 1) - 1, inW = (t) => t != null && t >= from && t <= to;
  const iso = D.isoDate, dow = (t) => ((new Date(t).getDay() + 6) % 7) + 1;
  const due = doc.tasks.filter((t) => inW(t.due));
  let hDone = 0, hDue = 0, best = null, bestR = -1;
  for (const hb of doc.habits || []) {
    let d = 0, n = 0;
    for (const day of days) {
      const isDue = !(hb.s && iso(day) < hb.s) && (!(hb.d || []).length || hb.d.includes(dow(day)));
      const did = (doc.habitChecks || []).includes(`${iso(day)}|${hb.id}`);
      if (isDue && (day !== today || did)) { n++; if (did) d++; }
    }
    hDone += d; hDue += n; if (n >= 3 && d > 0 && d / n > bestR) { bestR = d / n; best = `${hb.e} ${hb.n} (${d}/${n})`; }
  }
  const moods = (doc.moods || []).filter((m) => inW(m.t)), nights = (doc.sleeps || []).filter((s) => D.startOfDay(s.w) >= start && D.startOfDay(s.w) <= endDay);
  const mins = (s) => Math.max(0, Math.round((s.w - s.b) / 60000)), goal = doc.sleepGoal ?? 450;
  const exp = doc.expenses.filter((e) => inW(e.time)), spent = exp.reduce((s, e) => s + D.myShare(e), 0);
  const spentPrev = D.spentBetween(doc, D.addDays(start, -7), start - 1);
  const byCat = {}; for (const e of exp) byCat[e.cat] = (byCat[e.cat] || 0) + D.myShare(e);
  const topCat = Object.entries(byCat).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1])[0]?.[0];
  const water = days.map((d) => (doc.water || []).filter((w) => D.startOfDay(w.t) === d).reduce((s, w) => s + w.ml, 0));
  const tracked = new Map(); for (const e of doc.timeEntries) if (D.startOfDay(e.s) >= start && D.startOfDay(e.s) <= endDay) { const p = doc.projects.find((x) => x.id === e.p) ? e.p : null; tracked.set(p, (tracked.get(p) || 0) + Math.max(0, (e.e ?? Date.now()) - e.s)); }
  const topP = [...tracked.entries()].sort((a, b) => b[1] - a[1])[0];
  const cls = doc.classes.filter((c) => D.parseIso(c.d) >= start && D.parseIso(c.d) <= endDay);
  const logs = doc.companies.flatMap((c) => (c.log || []).filter((l) => inW(l.t)).map(() => c.id));
  const moodCount = {}; for (const m of moods) moodCount[m.m] = (moodCount[m.m] || 0) + 1;
  return {
    start, days: days.length, tasksDone: doc.tasks.filter((t) => t.done && inW(t.doneAt)).length, tasksDue: due.length, tasksDueDone: due.filter((t) => t.done).length,
    slipped: due.filter((t) => !t.done && D.startOfDay(t.due) < today).length, habitDone: hDone, habitDue: hDue, bestHabit: best,
    moodAvg: moods.length ? moods.reduce((s, m) => s + (MOOD_SCORE[m.m] || 3), 0) / moods.length : null, topMood: Object.entries(moodCount).sort((a, b) => b[1] - a[1])[0]?.[0],
    sleepAvg: nights.length ? Math.round(nights.reduce((s, n) => s + mins(n), 0) / nights.length) : null, sleepNights: nights.length,
    spent, spentPrev, topCategory: topCat, waterAvg: water.length ? Math.round(water.reduce((a, b) => a + b, 0) / water.length) : 0, waterGoalDays: water.filter((w) => w >= (doc.waterGoal ?? 4000)).length,
    runs: (doc.runs || []).filter((r) => inW(r.t)).length, tracked: [...tracked.values()].reduce((a, b) => a + b, 0), topProject: topP && topP[1] > 0 ? (doc.projects.find((x) => x.id === topP[0])?.n || 'No project') : null,
    attended: cls.filter((c) => ['ATTENDED', 'PROXY'].includes(doc.attendance[D.classKey(c)])).length, missed: cls.filter((c) => doc.attendance[D.classKey(c)] === 'MISSED').length,
    pcUpdates: logs.length, companies: new Set(logs).size, edzterDays: days.filter((d) => (doc.edzterLog || {})[iso(d)] >= (doc.edzterGoal ?? 10)).length, goal,
  };
}
export function weekScore(doc, s) {
  const parts = [s.tasksDue ? s.tasksDueDone / s.tasksDue : null, s.habitDue ? s.habitDone / s.habitDue : null, s.sleepAvg != null ? Math.min(1, s.sleepAvg / s.goal) : null,
    s.days > 0 && s.waterAvg > 0 ? Math.min(1, s.waterAvg / (doc.waterGoal ?? 4000)) : null, s.moodAvg != null ? (s.moodAvg - 1) / 4 : null].filter((x) => x != null);
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 100) : null;
}
export function insights(doc, s) {
  const out = [], pct = (f) => `${Math.round(f * 100)}%`;
  if (s.tasksDone) out.push(`✅ You closed ${s.tasksDone} task${s.tasksDone === 1 ? '' : 's'}` + (s.tasksDue ? ` — ${pct(s.tasksDueDone / s.tasksDue)} of what was due.` : '.'));
  if (s.slipped) out.push(`⏰ ${s.slipped} task${s.slipped === 1 ? '' : 's'} slipped past their date — reschedule or drop ${s.slipped === 1 ? 'it' : 'them'}.`);
  if (s.habitDue) { const r = s.habitDone / s.habitDue; out.push(r >= 0.8 ? `🔥 Habits at ${pct(r)} — a strong week.${s.bestHabit ? ` Best: ${s.bestHabit}.` : ''}` : r >= 0.5 ? `🔥 Habits at ${pct(r)}.${s.bestHabit ? ` Best: ${s.bestHabit}.` : ''}` : `🔥 Habits at ${pct(r)} — pick one to protect next week.`); }
  if (s.sleepAvg != null) { const gap = s.goal - s.sleepAvg; out.push(gap > 20 ? `🌙 Slept ${hm(s.sleepAvg)} a night — ${hm(gap)} short of your goal. Aim to be in bed by ${D.fmtMinutes((doc.bedtime ?? 1410) % 1440)}.` : `🌙 Sleep on target: ${hm(s.sleepAvg)} a night across ${s.sleepNights} logged.`); }
  if (s.spent > 0 || s.spentPrev > 0) { const ch = s.spentPrev > 0 ? Math.round((s.spent - s.spentPrev) / s.spentPrev * 100) : null; out.push(`💸 Spent ${D.rupees(s.spent)}` + (ch == null ? '' : ch >= 15 ? `, up ${ch}% on the week before` : ch <= -15 ? `, down ${-ch}% on the week before 👏` : ', about the same as the week before') + (s.topCategory ? ` · most on ${s.topCategory}.` : '.')); }
  if (s.moodAvg != null) out.push(`💜 Mood ${s.moodAvg >= 4 ? 'good' : s.moodAvg >= 3 ? 'okay' : 'low'} on average (${s.moodAvg.toFixed(1)}/5${s.topMood ? `, mostly ${MOOD_EMOJI[s.topMood]}` : ''}).`);
  if (s.waterAvg) out.push(`💧 ${(s.waterAvg / 1000).toFixed(1)} L a day; goal met on ${s.waterGoalDays} of ${s.days} days.`);
  if (s.tracked) out.push(`⏱ Tracked ${D.fmtSpan(s.tracked)}${s.topProject ? `, most on ${s.topProject}.` : '.'}`);
  if (s.pcUpdates) out.push(`📞 ${s.pcUpdates} PC update${s.pcUpdates === 1 ? '' : 's'} across ${s.companies} compan${s.companies === 1 ? 'y' : 'ies'}.`);
  if (s.attended + s.missed) out.push(`🎓 Attended ${s.attended} class${s.attended === 1 ? '' : 'es'}${s.missed ? `, missed ${s.missed}.` : ' — none missed.'}`);
  if (s.edzterDays) out.push(`📰 Newspaper on ${s.edzterDays} of ${s.days} days.`);
  if (s.runs) out.push(`🏃 ${s.runs} run${s.runs === 1 ? '' : 's'}.`);
  return out;
}

function view() {
  const doc = st.doc; doc.reviews ||= [];
  const start = st.ui.rweek || reviewWeek(), wIso = D.isoDate(start), s = weekStats(doc, start), sc = weekScore(doc, s);
  const saved = doc.reviews.find((r) => r.w === wIso);
  const i = Math.floor(Math.round(Date.UTC(new Date(start).getFullYear(), new Date(start).getMonth(), new Date(start).getDate()) / 86400000) / 7) % 3;
  const P = [['What went well this week?', 'What are you proud of?', 'Best moment of the week?'][i], ['What didn’t work, and why?', 'What drained your energy?', 'What would you do differently?'][i], ['One thing to focus on next week', 'What matters most next week?', 'Next week, you’ll make time for…'][i]];
  return `<header class="head"><div><h2>Weekly review</h2><p class="muted">${h(D.fmtDate(start))} – ${h(D.fmtDate(D.addDays(start, 6)))}</p></div>
    <div class="row gap"><button data-a="rWeek" data-v="-7">‹</button><button data-a="rWeek" data-v="7" ${D.addDays(start, 7) > D.startOfDay() ? 'disabled' : ''}>›</button></div></header>
  <section class="card"><div class="row gap"><span class="big">${sc != null ? sc + '/100' : '—'}</span><span class="muted">week score (tasks on time, habits, sleep, water, mood)</span></div>
    ${insights(doc, s).map((x) => `<p>${h(x)}</p>`).join('') || '<p class="muted">Not much tracked this week.</p>'}</section>
  <section class="card"><form id="rForm">
    <div>How was the week?</div><div class="chips">${[1, 2, 3, 4, 5].map((n) => `<label class="chipb"><input type="radio" name="r" value="${n}" ${saved?.r === n ? 'checked' : ''}> ${'★'.repeat(n)}</label>`).join('')}</div>
    <label>${h(P[0])}<textarea name="wins" rows="3" class="wide">${h(saved?.wins || '')}</textarea></label>
    <label>${h(P[1])}<textarea name="les" rows="3" class="wide">${h(saved?.les || '')}</textarea></label>
    <label>${h(P[2])}<textarea name="foc" rows="2" class="wide">${h(saved?.foc || '')}</textarea></label>
    <div class="row"><span class="grow muted small">${saved ? `Saved ${D.ago(saved.t)}` : ''}</span><button class="primary">Save review</button></div></form></section>`;
}

register({
  nav: [['review', '📊', 'Review']],
  views: { review: view },
  forms: {
    rForm(fd) {
      const doc = st.doc, start = st.ui.rweek || reviewWeek(), w = D.isoDate(start);
      const r = { w, wins: String(fd.get('wins')).trim(), les: String(fd.get('les')).trim(), foc: String(fd.get('foc')).trim(), t: Date.now() };
      if (fd.get('r')) r.r = Number(fd.get('r'));
      doc.reviews = doc.reviews.filter((x) => x.w !== w); doc.reviews.push(r); doc.reviews.sort((a, b) => a.w.localeCompare(b.w));
      toast('Review saved'); changed();
    },
  },
  actions: { rWeek(el) { st.ui.rweek = D.addDays(st.ui.rweek || reviewWeek(), Number(el.dataset.v)); render(); } },
});
