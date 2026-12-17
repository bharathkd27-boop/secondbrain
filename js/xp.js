// v5.5 / web v5.7 — Level + XP, same rules as the phone's Xp.kt. XP is never stored: it is worked out from history
// both apps already keep and sync, so they always agree. web/test checks this file against the phone's answer.
import * as D from './data.js?v=6.2';

export const SOURCES = [
  ['TASK', 'Tasks done', '✅', '10 per task ticked off'],
  ['CLASS', 'Classes attended', '🎓', '15 per class you marked Attended'],
  ['FOCUS', 'Deep focus', '🎯', '1 per minute (up to 120 a session), +25 when you hit the target'],
  ['CONCEPT', 'Concept of the day', '💡', '30 per day you write your 2 lines on a concept'],
  ['REVISE', 'Revision cards', '🧠', '3 per card you revise (8 a day)'],
  ['NEWS', 'Newspaper', '📰', '20 per day you read your daily minutes'],
  ['PC', 'PC updates', '💼', '5 per call, mail or update logged on a company'],
  ['HABIT', 'Habits', '🔥', '10 per habit done'],
  ['THAI', 'Thai', '🇹🇭', '15 per day the daily Thai is finished'],
  ['GAME', 'Ritual games', '🧩', '10 per daily game solved'],
  ['WATER', 'Water goal', '💧', '15 per day you reach your water goal'],
  ['FAST', 'Fasts', '⏳', '20 per fast of 12 hours or more'],
  ['RUN', 'Runs', '🏃', '25 per run session'],
  ['SLEEP', 'Sleep logged', '🌙', '5 per night logged'],
  ['MOOD', 'Mood logged', '💜', '5 per day you log a mood'],
];

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayOf = (s) => { const d = String(s).split('|')[0]; return ISO.test(d) ? d : null; };
/** Same as the phone's PcDaily.kind(...) != OTHER: auto lines ("Added ·", "Next chase →") earn nothing. */
const pcCounts = (text) => { const t = String(text || '').replace(/^[^\p{L}\p{N}]+/u, ''); return !(t.startsWith('Added ·') || t.startsWith('Next chase →')); };

/** Every XP gain: [isoDay, source, xp]. */
export function gains(doc) {
  const out = [], add = (d, s, x) => { if (d) out.push([d, s, x]); };
  for (const t of doc.tasks || []) if (t.done && t.doneAt != null) add(D.isoDate(t.doneAt), 'TASK', 10);
  for (const [k, a] of Object.entries(doc.attendance || {})) if (a === 'ATTENDED') add(dayOf(k), 'CLASS', 15);
  for (const s of doc.focusSessions || []) {
    const m = s.m || 0, tg = s.tg ?? 25, xp = Math.min(Math.max(m, 0), 120) + (tg > 0 && m >= tg ? 25 : 0);
    if (xp > 0) add(D.isoDate(s.e ?? s.s), 'FOCUS', xp);
  }
  for (const d of new Set((doc.conceptNotes || []).map((n) => D.isoDate(n.t)))) add(d, 'CONCEPT', 30);
  { const by = {}; for (const a of doc.revLog || []) (by[D.isoDate(a.t)] ||= new Set()).add(a.c); for (const [d, s] of Object.entries(by)) add(d, 'REVISE', 3 * s.size); }
  const eg = doc.edzterGoal ?? 10;
  for (const [k, m] of Object.entries(doc.edzterLog || {})) if (m >= eg) add(dayOf(k), 'NEWS', 20);
  for (const c of doc.companies || []) for (const e of c.log || []) if (pcCounts(e.x)) add(D.isoDate(e.t), 'PC', 5);
  for (const k of doc.habitChecks || []) add(dayOf(k), 'HABIT', 10);
  for (const k of new Set(doc.thaiDays || [])) add(dayOf(k), 'THAI', 15);
  for (const k of new Set(doc.gameWins || [])) add(dayOf(String(k).split('|').slice(1).join('|')), 'GAME', 10);
  const goal = doc.waterGoal ?? 4000;
  if (goal > 0) {
    const byDay = {}; for (const w of doc.water || []) { const d = D.isoDate(w.t); byDay[d] = (byDay[d] || 0) + w.ml; }
    for (const [d, ml] of Object.entries(byDay)) if (ml >= goal) add(d, 'WATER', 15);
  }
  for (const f of doc.fasts || []) if (f.e - f.s >= 12 * 3600000) add(D.isoDate(f.e), 'FAST', 20);
  for (const r of doc.runs || []) add(D.isoDate(r.t), 'RUN', 25);
  for (const s of doc.sleeps || []) add(D.isoDate(s.w), 'SLEEP', 5);
  for (const d of new Set((doc.moods || []).map((m) => D.isoDate(m.t)))) add(d, 'MOOD', 5);
  return out;
}

export const need = (level) => 100 + 20 * (level - 1);

export function state(doc, today = D.isoDate(Date.now()), all = gains(doc)) {
  const total = all.reduce((s, g) => s + g[2], 0);
  let level = 1, left = total;
  while (left >= need(level)) { left -= need(level); level++; }
  const todayXp = all.filter((g) => g[0] === today).reduce((s, g) => s + g[2], 0);
  return { total, level, into: left, next: need(level), today: todayXp, gains: all };
}

export function bySource(all) { const o = {}; for (const [k] of SOURCES) o[k] = 0; for (const g of all) o[g[1]] += g[2]; return o; }

/** The breakdown the LEVEL block opens (inside a modal). */
export function sheetHtml(doc) {
  const s = state(doc), today = D.startOfDay(), from = D.isoDate(D.addDays(today, -6)), to = D.isoDate(today);
  const week = {}; for (const g of s.gains) if (g[0] >= from && g[0] <= to) week[g[1]] = (week[g[1]] || 0) + g[2];
  const all = bySource(s.gains), pct = Math.round((s.into / s.next) * 100);
  return `<div class="xphead"><div class="lvl big"><small>LEVEL</small><b>${s.level}</b></div><div class="grow">
      <b>${s.into} / ${s.next} XP to level ${s.level + 1}</b><div class="xpbar"><i style="width:${pct}%"></i></div>
      <div class="muted small">+${s.today} XP today · ${s.total} XP in all</div></div></div>
    <div class="xprow muted small"><span class="grow">WHERE IT CAME FROM</span><span>7 days</span><span>all</span></div>
    ${SOURCES.map(([k, l, e, rule]) => `<div class="xprow"><span class="grow">${e} ${l}<br><small class="muted">${rule}</small></span>
      <span class="${week[k] ? 'gd' : 'muted'}">${week[k] ? '+' + week[k] : '—'}</span><span>${all[k]}</span></div>`).join('')}
    <p class="muted small">XP is worked out from what you've logged, so it's the same on the phone and the web. Un-ticking or deleting something takes its XP back.</p>`;
}
