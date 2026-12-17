// Health: habits (once / X a day / tick lists), pastel mood calendar, sleep, food (healthometer), fasting, water — the phone's rules and data.
import { st, h, register, changed, render, toast, modal, closeModal } from './core.js?v=6.2';
import * as D from './data.js?v=6.2';
import { nstrip } from './layouts.js?v=6.2';
import { FOODS, WORSE, BETTER } from './content/foods.js?v=6.2';
import * as MP from './messparse.js?v=6.2';

// ---------------- healthometer (Healthometer.kt) ----------------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KEYS = FOODS.flatMap((r) => r.keys.map((k) => ({ text: k, ref: r, rx: new RegExp('(?<![a-z])' + esc(k) + '(?:s|es)?(?![a-z])', 'g') }))).sort((a, b) => b.text.length - a.text.length);
const wordRx = (w) => new RegExp('(?<![a-z])' + esc(w) + '(?![a-z])');
const memo = new Map();
export function foodMatch(text) {
  if (memo.has(text)) return memo.get(text);
  const lower = text.toLowerCase(), hits = [];
  const cutRx = /[,;/+&\n]|\band\b|\baur\b/g; let start = 0, m; const segs = [];
  while ((m = cutRx.exec(lower))) { segs.push([start, lower.slice(start, m.index)]); start = m.index + m[0].length; }
  segs.push([start, lower.slice(start)]);
  for (const [off, item] of segs) {
    const taken = new Array(item.length).fill(false), found = [];
    for (const k of KEYS) { k.rx.lastIndex = 0; let x; while ((x = k.rx.exec(item))) { const a = x.index, b = a + x[0].length; let clash = false; for (let i = a; i < b; i++) if (taken[i]) clash = true; if (!clash) { for (let i = a; i < b; i++) taken[i] = true; found.push([k, a, b]); } } }
    for (const [k, a, b] of found) {
      const rest = item.slice(0, a) + item.slice(b);
      let s = k.ref.score;
      if (WORSE.some((w) => wordRx(w).test(rest) && !k.text.includes(w))) s -= 1;
      if (BETTER.some((w) => wordRx(w).test(rest) && !k.text.includes(w))) s += 1;
      hits.push({ ref: k.ref, score: Math.min(5, Math.max(1, s)), at: off + a });
    }
  }
  const out = hits.sort((a, b) => a.at - b.at).filter((x, i, arr) => arr.findIndex((y) => y.ref.name === x.ref.name) === i);
  memo.set(text, out); return out;
}
export const foodScore = (e) => e.r ?? (() => { const m = foodMatch(e.x); return m.length ? m.reduce((s, x) => s + x.score, 0) / m.length : null; })();
const band = (s) => (s >= 3.5 ? ['Healthy', '🟢', 'green'] : s >= 2.5 ? ['Average', '🟡', 'amber'] : ['Unhealthy', '🔴', 'red']);

// ---------------- fasting (Fasting.kt) ----------------
const PLANS = [10, 12, 13, 14, 16, 18, 20];
const ZERO = ['black coffee', 'americano', 'espresso', 'long black', 'green tea', 'black tea', 'herbal tea', 'lemon tea', 'plain water', 'warm water', 'hot water', 'soda water', 'sparkling water', 'lemon water', 'jeera water', 'ajwain water', 'water'];
const ALLOWED = /\b(no|without|zero|less)\s+(sugar|milk|cream)\b|\b(sugar[\s-]?free|sugarless|unsweetened|plain|hot|iced|cold|a|an|of|cups?|glass(es)?|mugs?|ml|small|large|big|double|single|shots?|strong)\b|\d+/g;
const CAL = /\b(sugar|milk|cream|honey|jaggery|gur|syrup|butter|ghee|creamer)\b/;
const splitFood = (t) => t.split(/[,+]/).map((x) => x.trim()).filter(Boolean);
function zeroCal(item) {
  const t = item.toLowerCase().trim(), drink = ZERO.find((z) => new RegExp('(?<![a-z])' + esc(z) + '(?![a-z])').test(t));
  if (!drink) return false;
  const rest = t.replace(drink, ' ').replace(ALLOWED, ' ');
  if (CAL.test(rest)) return false;
  return !/[a-z]/i.test(rest.replace(/\b(with|and)\b/g, ' '));
}
const breaksFast = (text) => { const p = splitFood(text); return !p.length || p.some((x) => !zeroCal(x)); };
function endFast(doc, at = Date.now()) {
  const s = doc.fastStart; if (s == null) return;
  doc.fasts.push({ s, e: at }); delete doc.fastStart;
  if (at - s >= (doc.fastHours ?? 16) * 3600000) doc.eatStart = at; else delete doc.eatStart;
}
const fastStreak = (doc) => { const goal = (doc.fastHours ?? 16) * 3600000; let n = 0; for (const f of [...doc.fasts].sort((a, b) => b.e - a.e)) { if (f.e - f.s >= goal) n++; else break; } return n; };

// v6.2: the Couch-to-5K plan is gone (past runs stay, hidden, in doc.runs).

// ---------------- helpers ----------------
const MEALS = { BREAKFAST: ['Breakfast', '🍳'], LUNCH: ['Lunch', '🍛'], SNACK: ['Evening snack', '🥪'], DINNER: ['Dinner', '🍲'], BEVERAGE: ['Beverage', '🧋'] };
const MOODS = { GREAT: ['😄', 'Great', 5], GOOD: ['🙂', 'Good', 4], CALM: ['😌', 'Calm', 4], OKAY: ['😐', 'Okay', 3], TIRED: ['😴', 'Tired', 2], STRESSED: ['😤', 'Stressed', 2], LOW: ['😔', 'Low', 2], SAD: ['😢', 'Sad', 1], ANGRY: ['😠', 'Angry', 1] };
const SLEEPQ = ['', '😫 Awful', '🥱 Poor', '😐 Okay', '🙂 Good', '🤩 Great'];
const iso = (t) => D.isoDate(t), dow = (t) => ((new Date(t).getDay() + 6) % 7) + 1;
const litres = (ml) => (ml / 1000).toFixed(2).replace(/\.?0+$/, '') + ' L';
const hmFmt = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : `${min}m`);
const dueOn = (hb, day) => !(hb.s && iso(day) < hb.s) && (!(hb.d || []).length || hb.d.includes(dow(day)));
// ---------------- v6.2 habits: once a day, X times a day (hb.x) or a tick list (hb.st) — same rules as the phone ----------------
const hKey = (day, hb) => `${iso(day)}|${hb.id}`, sKey = (day, hb, i) => `${iso(day)}|${hb.id}|${i}`;
export const habitGoal = (hb) => ((hb.st || []).length ? hb.st.length : Math.max(1, hb.x || 1));
const counted = (hb) => !(hb.st || []).length && (hb.x || 1) > 1;
/** How many of the day's goal are done (a day ticked as a whole always reads as the goal). */
export function habitCount(doc, hb, day) {
  if (doc.habitChecks.includes(hKey(day, hb))) return habitGoal(hb);
  const steps = (hb.st || []).filter((_, i) => doc.routineChecks.includes(sKey(day, hb, i))).length;
  return Math.min(habitGoal(hb), Math.max(steps, (doc.habitCounts || {})[hKey(day, hb)] || 0));
}
export const habitDone = (doc, hb, day) => doc.habitChecks.includes(hKey(day, hb)) || habitCount(doc, hb, day) >= habitGoal(hb);
const habitProgress = (doc, hb, day) => habitCount(doc, hb, day) / habitGoal(hb);
export function habitStreak(doc, hb) {
  let d = D.startOfDay(); if (!dueOn(hb, d) || !habitDone(doc, hb, d)) d = D.addDays(d, -1);
  let n = 0, g = 0; while ((!hb.s || iso(d) >= hb.s) && g++ < 3700) { if (dueOn(hb, d)) { if (habitDone(doc, hb, d)) n++; else break; } d = D.addDays(d, -1); }
  return n;
}
function habitBest(doc, hb) {
  let best = 0, run = 0, d = hb.s ? D.parseIso(hb.s) : D.addDays(D.startOfDay(), -400); const end = D.startOfDay();
  for (let g = 0; d <= end && g < 4000; g++, d = D.addDays(d, 1)) if (dueOn(hb, d)) { if (habitDone(doc, hb, d)) best = Math.max(best, ++run); else if (d < end) run = 0; }
  return best;
}
/** Keeps the whole-day tick (what streaks and older versions read) in step with the count. */
function syncDone(doc, hb, day, n) {
  const k = hKey(day, hb), i = doc.habitChecks.indexOf(k);
  if (n >= habitGoal(hb)) { if (i < 0) doc.habitChecks.push(k); } else if (i >= 0) doc.habitChecks.splice(i, 1);
}
export function setHabitCount(doc, hb, day, n) {
  const v = Math.max(0, Math.min(habitGoal(hb), n)); doc.habitCounts ||= {};
  if (v === 0) delete doc.habitCounts[hKey(day, hb)]; else doc.habitCounts[hKey(day, hb)] = v;
  syncDone(doc, hb, day, v);
}
export function toggleHabitStep(doc, hb, day, i) {
  if (doc.habitChecks.includes(hKey(day, hb))) (hb.st || []).forEach((_, j) => { if (!doc.routineChecks.includes(sKey(day, hb, j))) doc.routineChecks.push(sKey(day, hb, j)); });
  const k = sKey(day, hb, i), at = doc.routineChecks.indexOf(k);
  if (at >= 0) doc.routineChecks.splice(at, 1); else doc.routineChecks.push(k);
  syncDone(doc, hb, day, hb.st.filter((_, j) => doc.routineChecks.includes(sKey(day, hb, j))).length);
}
function setHabitSteps(doc, hb, day, done) {
  hb.st.forEach((_, i) => { const k = sKey(day, hb, i), at = doc.routineChecks.indexOf(k); if (done) { if (at < 0) doc.routineChecks.push(k); } else if (at >= 0) doc.routineChecks.splice(at, 1); });
  syncDone(doc, hb, day, done ? habitGoal(hb) : 0);
}
/** Whole day done / not done, any kind of habit. */
export function toggleHabit(doc, hb, day) {
  const done = habitDone(doc, hb, day);
  if ((hb.st || []).length) setHabitSteps(doc, hb, day, !done);
  else if (counted(hb)) setHabitCount(doc, hb, day, done ? 0 : habitGoal(hb));
  else { const k = hKey(day, hb), i = doc.habitChecks.indexOf(k); if (i >= 0) doc.habitChecks.splice(i, 1); else doc.habitChecks.push(k); }
}
/** One more today (once a day: tick); at the goal it starts again from zero. */
export function bumpHabit(doc, hb, day) {
  if ((hb.st || []).length) { const next = hb.st.findIndex((_, i) => !doc.routineChecks.includes(sKey(day, hb, i))); if (next >= 0) toggleHabitStep(doc, hb, day, next); else setHabitSteps(doc, hb, day, false); }
  else if (counted(hb)) { const c = habitCount(doc, hb, day); setHabitCount(doc, hb, day, c >= habitGoal(hb) ? 0 : c + 1); }
  else toggleHabit(doc, hb, day);
}
const kindLabel = (hb) => ((hb.st || []).length ? `Tick list · ${hb.st.length} steps` : (hb.x || 1) > 1 ? `${hb.x}× a day` : 'Once a day');
/** Old routines become tick-list habits with the same id, steps and history (the phone does the same). */
export function migrateRoutines(doc) {
  if (!Array.isArray(doc.routines) || !doc.routines.length) return false;
  if (!Array.isArray(doc.habits)) doc.habits = []; if (!Array.isArray(doc.habitChecks)) doc.habitChecks = []; if (!Array.isArray(doc.routineChecks)) doc.routineChecks = [];
  for (const r of doc.routines) {
    if (doc.habits.some((x) => x.id === r.id)) continue;
    const mine = doc.routineChecks.map((k) => k.split('|')).filter((p) => p.length === 3 && p[1] === String(r.id)), steps = r.steps || [];
    const first = mine.map((p) => p[0]).sort()[0];
    const hb = { id: r.id, n: r.name || 'Routine', e: r.emoji || '✅', d: [], s: first || iso(Date.now()) };
    if (r.time != null) hb.t = r.time; if (steps.length > 1) hb.x = steps.length; if (steps.length) hb.st = [...steps];
    doc.habits.push(hb);
    for (const d of [...new Set(mine.map((p) => p[0]))]) if (steps.every((_, i) => doc.routineChecks.includes(`${d}|${r.id}|${i}`)) && !doc.habitChecks.includes(`${d}|${r.id}`)) doc.habitChecks.push(`${d}|${r.id}`);
  }
  doc.routines = [];
  return true;
}
function ensureHealth(doc) {
  for (const k of ['water', 'food', 'fasts', 'sleeps', 'moods', 'habits', 'habitChecks', 'routines', 'routineChecks', 'runs']) if (!Array.isArray(doc[k])) doc[k] = [];
  if (!doc.habitCounts || typeof doc.habitCounts !== 'object' || Array.isArray(doc.habitCounts)) doc.habitCounts = {};
}

const TABS = [['habits', '🔥 Habits'], ['mood', '🌈 Mood'], ['sleep', '🌙 Sleep'], ['food', '🍽 Food'], ['fast', '⏳ Fast'], ['water', '💧 Water']];

function view() {
  const doc = st.doc; ensureHealth(doc);
  const tab = TABS.some(([k]) => k === st.ui.htab) ? st.ui.htab : 'habits';
  const head = `<header class="head"><h2>Health</h2></header><div class="seg wrap">${TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="hTab" data-v="${k}">${l}</button>`).join('')}</div>`;
  // v6.1 (Step 6): the open page gets the template's numbered strip ("01 WATER")
  const TONE = { water: 'sky', food: 'red', fast: 'amber', sleep: 'sky', mood: 'red', habits: 'green' };
  const label = (TABS.find(([k]) => k === tab) || TABS[0])[1].replace(/^\S+\s/, '');
  return head + nstrip(TONE[tab] || 'sky', 1, label) + ({ water, food, fast, sleep, mood, habits }[tab] || habits)(doc);
}

function water(doc) {
  const today = D.startOfDay(), goal = doc.waterGoal ?? 4000;
  const have = doc.water.filter((w) => D.startOfDay(w.t) === today).reduce((s, w) => s + w.ml, 0);
  const week = [6, 5, 4, 3, 2, 1, 0].map((i) => { const d = D.addDays(today, -i); return [d, doc.water.filter((w) => D.startOfDay(w.t) === d).reduce((s, w) => s + w.ml, 0)]; });
  return `<section class="card"><div class="row gap"><span class="big grow">${litres(have)} <span class="muted small">of ${litres(goal)}</span></span><button data-a="hWaterUndo">Undo</button></div>
    <div class="bar1"><i style="width:${Math.min(100, have * 100 / goal)}%"></i></div>
    <div class="chips">${[150, 250, 500, 750, 1000].map((ml) => `<button class="chipb" data-a="hWater" data-v="${ml}">+${ml} ml</button>`).join('')}</div></section>
  <section class="card"><h3>Last 7 days</h3><div class="weekbars">${week.map(([d, ml]) => `<div><i style="height:${Math.min(100, ml * 100 / goal)}%" class="${ml >= goal ? 'ok' : ''}"></i><small>${new Date(d).toLocaleDateString('en-IN', { weekday: 'narrow' })}</small></div>`).join('')}</div>
    <p class="muted small">Water reminders pop up on the phone (at most every 2 hours).</p></section>`;
}

function food(doc) {
  const day = st.ui.fday || D.startOfDay(), list = doc.food.filter((f) => D.startOfDay(f.t) === day).sort((a, b) => a.t - b.t);
  const scores = list.map(foodScore).filter((x) => x != null), avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  return `<section class="card"><div class="row gap"><button data-a="hFday" data-v="-1">‹</button><b class="grow center">${h(D.dayLabel(day))}</b><button data-a="hFday" data-v="1" ${day >= D.startOfDay() ? 'disabled' : ''}>›</button></div>
    ${avg != null ? `<p class="center">Healthometer today: <b>${band(avg)[1]} ${band(avg)[0]}</b> (${avg.toFixed(1)}/5)</p>` : ''}
    <form id="hFood" class="row gap wrap"><select name="m">${Object.entries(MEALS).map(([k, [l, e]]) => `<option value="${k}" ${k === mealNow() ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select>
      <input name="x" placeholder="What did you have? e.g. roti, dal, salad" required class="grow"><button class="primary">Log</button></form>
    ${doc.fastStart != null ? '<p class="muted small">You’re fasting — logging food (other than black coffee, plain tea or water) ends the fast.</p>' : ''}</section>
  ${messCard(doc, day)}
  ${Object.entries(MEALS).map(([k, [l, e]]) => { const ms = list.filter((f) => f.m === k); return ms.length ? `<section class="card"><h3>${e} ${l}</h3>${ms.map((f) => { const s = foodScore(f), ref = foodMatch(f.x)[0]?.ref;
      // web: no food photos (keeps the site small enough to upload) — the dish's emoji instead
      return `<div class="item"><span class="emoji">${ref?.emoji || e}</span><div class="grow"><div>${h(f.x)}${f.ml ? ` · ${f.ml} ml` : ''}</div><div class="muted small">${D.fmtTime(f.t)}${s != null ? ` · ${band(s)[1]} ${band(s)[0]}` : ''}</div></div><button class="icon" data-a="hFoodDel" data-id="${f.id}">🗑</button></div>`; }).join('')}</section>` : ''; }).join('')}
  <p class="muted small">Ratings follow ICMR–NIN Dietary Guidelines for Indians (2024). Meal reminders are on the phone.</p>`;
}
// ---------------- hostel mess (v5.2, same data as the phone's Mess.kt) ----------------
const MESS_MEALS = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
const MESS_ASK_AT = { BREAKFAST: 600, LUNCH: 870, SNACK: 1110, DINNER: 1320 };
const DOWS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const messItems = (doc, day, m) => (doc.messMenu || {})[`${DOWS[new Date(day).getDay()]}|${m}`] || [];
const mealLogged = (doc, day, m) => doc.food.some((f) => f.m === m && D.startOfDay(f.t) === day);
const messToAsk = (doc, day) => MESS_MEALS.filter((m) => messItems(doc, day, m).length && !mealLogged(doc, day, m) && !(doc.messSkips || []).includes(`${iso(day)}|${m}`));
function messCard(doc, day) {
  const has = Object.values(doc.messMenu || {}).some((v) => v.length), ask = messToAsk(doc, day);
  return `<section class="card"><h3>🏫 Hostel mess <button class="link" data-a="hMessMenu">${has ? 'Menu' : 'Set up'}</button></h3>
    ${!has ? '<p class="muted small">Add the weekly menu once, then just tick what you ate.</p>' : !ask.length ? `<p class="muted small">All mess meals answered for ${h(D.dayLabel(day).toLowerCase())}.</p>` : ''}
    ${ask.map((m) => `<div class="item"><span class="emoji">${MEALS[m][1]}</span><div class="grow"><div>${MEALS[m][0]} at the mess?</div><div class="muted small">${messItems(doc, day, m).map(h).join(' · ')}</div></div>
      <button class="primary" data-a="hMessPick" data-v="${m}">Pick dishes</button><button data-a="hMessSkip" data-v="${m}">Didn’t eat there</button></div>`).join('')}</section>`;
}
function messPick(m) {
  const doc = st.doc, day = st.ui.fday || D.startOfDay(), dishes = messItems(doc, day, m);
  modal(`${MEALS[m][1]} Mess ${MEALS[m][0].toLowerCase()}`, `<p class="muted small">Tick what you had</p>
    <div class="chips">${dishes.map((d) => `<label class="chipb"><input type="checkbox" name="d" value="${h(d)}"> ${h(d)}</label>`).join('')}</div>
    <label>Anything else? (optional)<input name="x" placeholder="Curd, extra roti…"></label>`,
  (f) => {
    const items = [...f.getAll('d').map(String), ...splitFood(String(f.get('x') || ''))];
    if (!items.length) { toast('Tick at least one dish'); return false; }
    const at = day !== D.startOfDay() ? D.at(day, Math.max(0, MESS_ASK_AT[m] - 45)) : Date.now();
    if (doc.fastStart != null && breaksFast(items.join(','))) { if (!confirm('This ends your fast. Log it anyway?')) return false; endFast(doc, at); }
    for (const x of items) doc.food.push({ id: D.newId(doc), t: at, m, x });
  });
}
// edits for every day are kept in `draft` while you switch days, and written on Save (like the phone)
let draft = null;
// v5.3: a pasted menu fills the draft for the days it names (✓ in the day list) — checked, then saved (like the phone)
let messNote = '', readDays = [];
const messSplit = (s) => { const seen = new Set(); return String(s || '').split(/[\n,+]/).map((x) => x.trim()).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())); };
function messMenu(dowName) {
  const doc = st.doc, d = dowName || DOWS[new Date().getDay()];
  if (!draft) draft = Object.fromEntries(Object.entries(doc.messMenu || {}).map(([k, v]) => [k, v.join('\n')]));
  const keep = (f) => { for (const m of MESS_MEALS) draft[`${String(f.get('dow'))}|${m}`] = String(f.get(m) || ''); };
  modal('🏫 Mess menu', `<details ${messNote ? '' : 'open'}><summary>📋 Paste the week’s menu</summary>
      <textarea id="messPaste" rows="5" placeholder="Copied from WhatsApp, a PDF or a spreadsheet. Day and meal names are used as headings — e.g.&#10;Monday&#10;Breakfast: Poha, Tea&#10;Lunch: Rice, Dal"></textarea>
      <button type="button" id="messRead">Read it</button>
      <p class="muted small">Menu photos are read on the phone (Menu → 📷 Read menu photo).</p></details>
    ${messNote ? `<p class="small">${h(messNote)}</p>` : ''}
    <label>Day<select id="messDay">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<option value="${DOWS[i]}" ${DOWS[i] === d ? 'selected' : ''}>${DOWS[i][0] + DOWS[i].slice(1).toLowerCase()}${readDays.includes(DOWS[i]) ? ' ✓' : ''}</option>`).join('')}</select></label>
    <input type="hidden" name="dow" value="${d}">
    ${MESS_MEALS.map((m) => `<label>${MEALS[m][1]} ${MEALS[m][0]}<textarea name="${m}" rows="3" placeholder="Dishes, one per line">${h(draft[`${d}|${m}`] || '')}</textarea></label>`).join('')}
    <p class="muted small">Switch days freely; Save keeps all of them. The phone asks after each meal you fill in (it adds a meal reminder if you have none).</p>`,
  (f) => {
    keep(f); doc.messMenu = doc.messMenu || {}; if (!Array.isArray(doc.foodRem)) doc.foodRem = [];
    let diff = false;
    for (const dow of DOWS) for (const m of MESS_MEALS) {
      const k = `${dow}|${m}`, items = messSplit(draft[k]);
      if (JSON.stringify(items) !== JSON.stringify(doc.messMenu[k] || [])) diff = true;
      if (items.length) { doc.messMenu[k] = items; if (!doc.foodRem.some((r) => r.m === m)) doc.foodRem.push({ m, t: MESS_ASK_AT[m], on: true }); }
      else delete doc.messMenu[k];
    }
    if (diff) doc.messMenuAt = Date.now();     // the phone uses this for "new menu out?"
    draft = null; messNote = ''; readDays = [];
  });
  const form = () => new FormData(document.getElementById('mform'));
  const sel = document.getElementById('messDay');
  if (sel) sel.onchange = () => { keep(form()); messMenu(sel.value); };
  const btn = document.getElementById('messRead');
  if (btn) btn.onclick = () => {
    keep(form());
    const r = MP.fromText(document.getElementById('messPaste').value);
    const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].filter((x) => Object.keys(r.menu).some((k) => k.startsWith(`${x}|`)));
    if (!days.length) { messNote = 'Couldn’t find day and meal names in that text. Each day needs a heading like “Monday”, and each meal one like “Lunch”.'; readDays = []; messMenu(d); return; }
    // a day with 2+ meals read is that day's new menu (all four replaced); a day only one line touched
    // (e.g. "Snacks (daily): Tea") gets just that meal and keeps its others — same as the phone
    // dishes on all 7 days ("Fixed Items", "Snacks (daily)") are shared; a day with its own dishes in 2+ meals gets
    // all four replaced, otherwise own-dish meals are replaced and shared dishes are only added (same as the phone)
    const items = (x, m) => r.menu[`${x}|${m}`] || [];
    const shared = Object.fromEntries(MESS_MEALS.map((m) => [m, new Set(days.length < 7 ? [] : items(days[0], m).filter((s) => days.every((x) => items(x, m).some((y) => y.toLowerCase() === s.toLowerCase()))).map((s) => s.toLowerCase()))]));
    for (const x of days) {
      const own = MESS_MEALS.filter((m) => items(x, m).some((s) => !shared[m].has(s.toLowerCase())));
      for (const m of MESS_MEALS) {
        const k = `${x}|${m}`, it = items(x, m);
        if (own.length >= 2 || own.includes(m)) draft[k] = it.join('\n');
        else if (it.length) { const have = String(draft[k] || '').split('\n').filter((s) => s.trim()); draft[k] = [...have, ...it.filter((s) => !have.some((y) => y.trim().toLowerCase() === s.toLowerCase()))].join('\n'); }
      }
    }
    readDays = days;
    const sk = r.skipped.slice(0, 3).map((s) => `“${s.slice(0, 24)}”`).join(', ');
    messNote = `Read ${days.length} day${days.length === 1 ? '' : 's'} from the text (✓ in the day list). Check each day, fix anything misread, then Save.${sk ? ` Left out: ${sk}${r.skipped.length > 3 ? '…' : ''}` : ''}`;
    messMenu(days[0]);
  };
}
function mealNow() { const hr = new Date().getHours(); return hr < 11 ? 'BREAKFAST' : hr < 16 ? 'LUNCH' : hr < 19 ? 'SNACK' : 'DINNER'; }

function fast(doc) {
  const hrs = doc.fastHours ?? 16, goal = hrs * 3600000, now = Date.now();
  let main;
  if (doc.fastStart != null) {
    const el = now - doc.fastStart;
    main = `<div class="center"><div class="big" id="fastClock">${D.fmtSpan(el)}</div><p class="muted">of ${hrs}h · goal ${D.fmtTime(doc.fastStart + goal)}</p><div class="bar1"><i style="width:${Math.min(100, el * 100 / goal)}%"></i></div></div>
      <div class="row gap end"><button data-a="hFastCancel" class="ghost">Cancel fast</button><button class="primary" data-a="hFastEnd">${el >= goal ? 'End fast 🎉' : 'End fast early'}</button></div>`;
  } else if (doc.eatStart != null && now - doc.eatStart < (24 - hrs) * 3600000) {
    const left = doc.eatStart + (24 - hrs) * 3600000 - now;
    main = `<p class="center">🍽 Eating window open · <b>${D.fmtSpan(left)}</b> left (fast starts ${D.fmtTime(doc.eatStart + (24 - hrs) * 3600000)})</p><div class="row end"><button class="primary" data-a="hFastStart">Start fast now</button></div>`;
  } else main = `<p class="center">Not fasting. ${fastStreak(doc) ? `🔥 ${fastStreak(doc)} completed in a row.` : 'Pick a plan, finish your last meal, and tap Start.'}</p><div class="row end"><button class="primary" data-a="hFastStart">Start fast</button></div>`;
  return `<section class="card">${main}</section>
  <section class="card"><h3>Plan</h3><div class="chips">${PLANS.map((p) => `<button class="chipb ${p === hrs ? 'on' : ''}" data-a="hPlan" data-v="${p}">${p}:${24 - p}</button>`).join('')}</div>
    <p class="muted small">The eating window opens only after a completed fast. Black coffee, plain tea and water don’t break a fast.</p></section>
  <section class="card"><h3>Fasting log <button class="link" data-a="hFastEdit">+ Add</button></h3>
    ${doc.fastStart != null ? `<div class="item clickable" data-a="hFastMove"><span class="emoji">⏳</span><div class="grow"><div>Fasting now</div><div class="muted small">Started ${h(D.dueLabel(doc.fastStart, true))} · tap to change</div></div></div>` : ''}
    ${[...doc.fasts].sort((a, b) => b.e - a.e).slice(0, st.ui.fastAll ? 400 : 10).map((f) => `<div class="item clickable" data-a="hFastEdit" data-v="${f.s}"><div class="grow"><div>${h(D.dueLabel(f.s, true))}</div><div class="muted small">ended ${h(D.dueLabel(f.e, true))}</div></div><b>${D.fmtSpan(f.e - f.s)}</b>${f.e - f.s >= goal ? '✅' : ''}</div>`).join('') || '<p class="muted">None yet.</p>'}
    ${doc.fasts.length > 10 && !st.ui.fastAll ? `<button class="link" data-a="hFastAll">Show all ${doc.fasts.length}</button>` : ''}
    <p class="muted small">Tap a fast to change when it started or ended, or to remove it.</p></section>`;
}
/** v6.2: add or edit a past fast (start and end), same checks as the phone. */
function fastDialog(f) {
  const doc = st.doc, now = Date.now(), s0 = f ? f.s : now - 16 * 3600000, e0 = f ? f.e : now;
  modal(f ? 'Edit fast' : 'Add a past fast', `<label>Started<input type="datetime-local" name="s" required value="${dtl(s0)}"></label>
    <label>Ended<input type="datetime-local" name="e" required value="${dtl(e0)}"></label>`, (fd) => {
    const s = new Date(String(fd.get('s'))).getTime(), e = new Date(String(fd.get('e'))).getTime();
    if (!(e > s)) { toast('The end must be after the start'); return false; }
    if (e > Date.now() + 60000) { toast('The end can’t be in the future'); return false; }
    if (f) Object.assign(f, { s, e }); else doc.fasts.push({ s, e });
    doc.fasts.sort((a, b) => a.s - b.s);
  }, f ? `<button type="button" class="ghost danger" data-a="hFastDel" data-v="${f.s}">Delete</button>` : '');
}

function sleep(doc) {
  const goal = doc.sleepGoal ?? 450, today = D.startOfDay();
  const last7 = doc.sleeps.filter((s) => D.startOfDay(s.w) > D.addDays(today, -7));
  const mins = (s) => Math.max(0, Math.round((s.w - s.b) / 60000));
  const avg = last7.length ? Math.round(last7.reduce((a, s) => a + mins(s), 0) / last7.length) : null;
  const debt = last7.reduce((a, s) => a + Math.max(0, goal - mins(s)), 0);
  return `<section class="card"><div class="row gap wrap"><span class="big grow">${avg != null ? hmFmt(avg) : '—'} <span class="muted small">7-night average · goal ${hmFmt(goal)}</span></span>${debt ? `<span class="pill amber">${hmFmt(debt)} short this week</span>` : ''}</div>
    <form id="hSleep" class="row gap wrap"><label>Bed<input type="datetime-local" name="b" value="${dtl(D.at(D.addDays(today, -1), doc.bedtime ?? 1410))}" required></label>
      <label>Woke<input type="datetime-local" name="w" value="${dtl(D.at(today, 7 * 60))}" required></label>
      <label>Felt<select name="q">${[5, 4, 3, 2, 1].map((q) => `<option value="${q}" ${q === 3 ? 'selected' : ''}>${SLEEPQ[q]}</option>`).join('')}</select></label>
      <input name="n" placeholder="Note (optional)" class="grow"><button class="primary">Log night</button></form></section>
  <section class="card"><h3>Nights</h3>${[...doc.sleeps].sort((a, b) => b.w - a.w).slice(0, 14).map((s) => `<div class="item"><div class="grow"><div>${h(D.dayLabel(s.w))} · ${hmFmt(mins(s))}</div><div class="muted small">${D.fmtTime(s.b)} → ${D.fmtTime(s.w)} · ${SLEEPQ[s.q || 3]}${s.n ? ' · ' + h(s.n) : ''}</div></div><button class="icon" data-a="hSleepDel" data-id="${s.id}">🗑</button></div>`).join('') || '<p class="muted">No nights logged yet.</p>'}</section>`;
}
const dtl = (t) => { const d = new Date(t); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

// ---------------- v6.2 pastel mood calendar (MoodCalendar.kt) ----------------
export const MOOD_PASTEL = { GREAT: '#FFE6A0', GOOD: '#BDEFD0', CALM: '#BFE3F7', OKAY: '#E3DDF2', TIRED: '#E6CCF5', STRESSED: '#FFD2B3', LOW: '#CCD6EE', SAD: '#BCC6F7', ANGRY: '#F8B9C2' };
/** The mood of a day = the last one logged that day. */
export function moodOn(doc, day) { const d0 = D.startOfDay(day), d1 = D.addDays(d0, 1); return doc.moods.filter((m) => m.t >= d0 && m.t < d1).sort((a, b) => a.t - b.t).pop() || null; }
function moodsByDay(doc, year) { const m = new Map(); for (const x of [...doc.moods].sort((a, b) => a.t - b.t)) if (new Date(x.t).getFullYear() === year) m.set(iso(x.t), x.m); return m; }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function mood(doc) {
  const today = D.startOfDay(), now = new Date();
  const ym = st.ui.mcal || [now.getFullYear(), now.getMonth()], [y, m] = ym;
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
  const todays = moodOn(doc, today);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<div class="mc-cell blank"></div>');
  const counts = {};
  for (let d = 1; d <= days; d++) {
    const t = new Date(y, m, d).getTime(), x = moodOn(doc, t), fut = t > today;
    if (x) counts[x.m] = (counts[x.m] || 0) + 1;
    cells.push(`<button class="mc-cell ${t === today ? 'today' : ''} ${fut ? 'future' : ''}" ${fut ? 'disabled' : `data-a="hMoodDay" data-v="${t}"`} style="${x ? `background:${MOOD_PASTEL[x.m] || '#F1EAF0'}` : ''}" title="${D.fmtDate(t)}${x ? ' · ' + (MOODS[x.m]?.[1] || x.m) : ''}"><span class="d">${d}</span><span class="e">${x ? MOODS[x.m]?.[0] || '•' : ''}</span></button>`);
  }
  const logged = Object.values(counts).reduce((a, b) => a + b, 0);
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const scores = Object.entries(counts).reduce((a, [k, n]) => a + (MOODS[k]?.[2] || 3) * n, 0);
  const isNow = y === now.getFullYear() && m === now.getMonth();
  // year in pixels: 12 rows × 31 squares
  const byDay = moodsByDay(doc, y);
  const pixels = MON.map((mn, mi) => `<div class="px-row"><span>${mn[0]}</span>${Array.from({ length: 31 }, (_, di) => {
    const dim = new Date(y, mi + 1, 0).getDate(); if (di >= dim) return '<i class="none"></i>';
    const k = byDay.get(`${y}-${String(mi + 1).padStart(2, '0')}-${String(di + 1).padStart(2, '0')}`);
    return `<i style="${k ? `background:${MOOD_PASTEL[k]}` : ''}" title="${di + 1} ${mn}${k ? ' · ' + (MOODS[k]?.[1] || k) : ''}"></i>`;
  }).join('')}</div>`).join('');
  return `<div class="pastel">
  <section class="mc-head"><div class="grow"><div class="over">HOW ARE YOU FEELING?</div>
      <div class="mc-today">${todays ? `${MOODS[todays.m]?.[0] || ''} Today: ${MOODS[todays.m]?.[1] || todays.m}${todays.n ? ` — ${h(todays.n)}` : ''}` : 'Nothing logged today yet'}</div></div>
    <button class="mc-btn" data-a="hMoodDay" data-v="${today}">${todays ? 'Change today' : '+ Log today'}</button></section>
  <section class="mc-card"><div class="row"><button class="mc-nav" data-a="hMoodMonth" data-v="-1" aria-label="Previous month">‹</button><h3 class="grow center">${MONTH[m]} ${y}</h3><button class="mc-nav" data-a="hMoodMonth" data-v="1" ${isNow ? 'disabled' : ''} aria-label="Next month">›</button></div>
    <div class="mc-grid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<div class="mc-dow">${d}</div>`).join('')}${cells.join('')}</div>
    <p class="mc-sum">${logged ? `${logged} day${logged > 1 ? 's' : ''} logged · mostly ${MOODS[top[0]]?.[0] || ''} ${MOODS[top[0]]?.[1] || top[0]} · average ${(scores / logged).toFixed(1)}/5` : 'No moods this month yet — tap a day to add one.'}</p>
    ${logged ? `<div class="mc-dist">${Object.entries(counts).sort((a, b) => (MOODS[b[0]]?.[2] || 0) - (MOODS[a[0]]?.[2] || 0)).map(([k, n]) => `<i style="flex:${n};background:${MOOD_PASTEL[k]}" title="${MOODS[k]?.[1] || k}: ${n}"></i>`).join('')}</div>` : ''}</section>
  <section class="mc-card"><h3>${y} in pixels</h3><div class="pixels">${pixels}</div>
    <div class="mc-legend">${Object.entries(MOODS).map(([k, [e, l]]) => `<span><i style="background:${MOOD_PASTEL[k]}"></i>${e} ${l}</span>`).join('')}</div></section>
  </div>`;
}
/** Pick a mood for a day (a past day gets an entry at 8 PM), with a note; lists that day's entries. */
function moodDayDialog(day) {
  const doc = st.doc, d0 = D.startOfDay(day), list = doc.moods.filter((m) => D.startOfDay(m.t) === d0).sort((a, b) => a.t - b.t);
  const cur = list[list.length - 1];
  modal(d0 === D.startOfDay() ? 'How are you feeling today?' : `Mood on ${D.fmtDate(d0)}`, `<div class="mood-pick">${Object.entries(MOODS).map(([k, [e, l]]) => `<label style="background:${MOOD_PASTEL[k]}"><input type="radio" name="m" value="${k}" required ${cur?.m === k ? 'checked' : ''}><span class="e">${e}</span><span>${l}</span></label>`).join('')}</div>
    <label>Note (optional)<input name="n" placeholder="What’s behind it?"></label>
    ${list.length ? `<div class="muted small">Logged that day:</div>${list.map((x) => `<div class="item"><span class="emoji">${MOODS[x.m]?.[0] || '•'}</span><div class="grow">${MOODS[x.m]?.[1] || x.m}${x.n ? ' — ' + h(x.n) : ''} <span class="muted small">${D.fmtTime(x.t)}</span></div><button type="button" class="icon" data-a="hMoodDel" data-id="${x.id}">🗑</button></div>`).join('')}` : ''}`, (f) => {
    const t = d0 === D.startOfDay() ? Date.now() : D.at(d0, 20 * 60);
    doc.moods.push({ id: D.newId(doc), t, m: String(f.get('m')), n: String(f.get('n')).trim() });
  });
}

function habits(doc) {
  const today = D.startOfDay(), weeks = 20;
  const mon = D.addDays(today, -((new Date(today).getDay() + 6) % 7));
  const grid = (prog) => {
    const cols = [];
    for (let w = weeks - 1; w >= 0; w--) {
      const start = D.addDays(mon, -7 * w);
      cols.push(`<div class="gcol">${[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = D.addDays(start, i); if (d > today) return '<i class="none"></i>';
        const p = prog(d); const lv = p == null ? 'off' : p >= 1 ? 'l4' : p >= 0.66 ? 'l3' : p >= 0.33 ? 'l2' : p > 0 ? 'l1' : 'l0';
        return `<i class="${lv} ${d === today ? 'today' : ''}" title="${D.fmtDate(d)}${p != null ? ` · ${Math.round(p * 100)}%` : ' · not due'}"></i>`; }).join('')}</div>`);
    }
    return `<div class="ghgrid"><div class="gcol dows"><b>M</b><b></b><b>W</b><b></b><b>F</b><b></b><b>S</b></div>${cols.join('')}</div>
      <div class="glegend">Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More</div>`;
  };
  const due = doc.habits.filter((hb) => dueOn(hb, today)), doneN = due.filter((hb) => habitDone(doc, hb, today)).length;
  const all = doc.habits.length ? `<section class="card"><h3>All habits · last ${weeks} weeks <span class="muted small">${due.length ? `${doneN}/${due.length} today` : 'nothing due today'}</span></h3>
    ${grid((d) => { const ds = doc.habits.filter((hb) => dueOn(hb, d)); return ds.length ? ds.reduce((s, hb) => s + habitProgress(doc, hb, d), 0) / ds.length : 0; })}
    <p class="muted small">A box is fully lit when every habit due that day is done.</p></section>` : '';
  const cards = [...doc.habits].sort((a, b) => (a.t ?? 1440) - (b.t ?? 1440)).map((hb) => {
    const isDue = dueOn(hb, today), n = habitCount(doc, hb, today), g = habitGoal(hb), done = habitDone(doc, hb, today);
    let todayUi = '';
    if (isDue) {
      if ((hb.st || []).length) todayUi = hb.st.map((s, i) => { const on = doc.habitChecks.includes(hKey(today, hb)) || doc.routineChecks.includes(sKey(today, hb, i));
        return `<div class="item"><button class="check ${on ? 'on' : ''}" data-a="hHabitStep" data-id="${hb.id}" data-i="${i}">${on ? '✓' : ''}</button><div class="grow ${on ? 'muted' : ''}">${i + 1}. ${h(s)}</div></div>`; }).join('');
      else if (counted(hb)) todayUi = `<div class="row gap"><button class="round" data-a="hHabitCount" data-id="${hb.id}" data-v="-1" ${n > 0 ? '' : 'disabled'}>−</button>
        <div class="grow"><div>${n} of ${g} today${done ? ' ✅' : ''}</div><div class="bar1"><i style="width:${n / g * 100}%"></i></div></div>
        <button class="round primary" data-a="hHabitCount" data-id="${hb.id}" data-v="1" ${n < g ? '' : 'disabled'}>+</button></div>`;
      else todayUi = `<button class="${done ? '' : 'primary'} wide" data-a="hHabitTick" data-id="${hb.id}">${done ? '✅ Done today · tap to undo' : 'Mark done today'}</button>`;
    }
    return `<section class="card habit ${done ? 'done' : ''}"><div class="item"><span class="emoji">${h(hb.e || '✅')}</span>
      <div class="grow clickable" data-a="hHabit" data-id="${hb.id}"><div><b>${h(hb.n)}</b></div><div class="muted small">${kindLabel(hb)} · ${schedule(hb)}${hb.t != null ? ' · ⏰ ' + D.fmtMinutes(hb.t) : ''}</div></div>
      <div class="right"><b class="streak">🔥 ${habitStreak(doc, hb)}</b><div class="muted small">best ${habitBest(doc, hb)}</div></div></div>
      ${todayUi}${grid((d) => (dueOn(hb, d) ? habitProgress(doc, hb, d) : null))}</section>`;
  }).join('');
  return all + (cards || '<section class="card"><p class="muted">No habits yet. Two kinds: once a day, or X times a day — or give it a tick list of steps.</p></section>')
    + '<div class="row end"><button class="primary" data-a="hHabit">+ New habit</button></div><p class="muted small">Streaks count days in a row the target was met; days a habit isn’t due never break it.</p>';
}
const DAYN = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const schedule = (hb) => { const d = hb.d || []; return !d.length || d.length === 7 ? 'Every day' : d.length === 2 && d.includes(6) && d.includes(7) ? 'Weekends' : d.length === 5 && !d.includes(6) && !d.includes(7) ? 'Weekdays' : [...d].sort().map((x) => DAYN[x]).join(' '); };

function habitDialog(hb) {
  const kind = (hb?.st || []).length ? 'steps' : (hb?.x || 1) > 1 ? 'times' : 'once';
  modal(hb ? 'Edit habit' : 'New habit', `<div class="row gap"><label style="width:80px">Emoji<input name="e" value="${h(hb?.e || '✅')}" maxlength="4"></label><label class="grow">Habit<input name="n" value="${h(hb?.n || '')}" required></label></div>
    <label>How often each day<select name="k"><option value="once" ${kind === 'once' ? 'selected' : ''}>Once a day</option><option value="times" ${kind === 'times' ? 'selected' : ''}>X times a day</option><option value="steps" ${kind === 'steps' ? 'selected' : ''}>Tick list of steps</option></select></label>
    <label>Times a day (for “X times a day”)<input name="x" type="number" min="2" max="99" value="${kind === 'times' ? hb.x : 2}"></label>
    <label>Steps, one per line (for “Tick list”)<textarea name="st" rows="4">${h((hb?.st || []).join('\n'))}</textarea></label>
    <div class="chips">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<label class="chipb"><input type="checkbox" name="d" value="${d}" ${(hb?.d || []).includes(d) ? 'checked' : ''}> ${DAYN[d]}</label>`).join('')}</div>
    <p class="muted small">No days ticked = every day. The day counts for the streak once the whole target is met.</p><label>Reminder (on the phone)<input type="time" name="t" value="${hb?.t != null ? `${String(Math.floor(hb.t / 60)).padStart(2, '0')}:${String(hb.t % 60).padStart(2, '0')}` : ''}"></label>`,
  (f) => {
    const doc = st.doc, t = f.get('t') ? (([a, b]) => a * 60 + b)(String(f.get('t')).split(':').map(Number)) : null;
    const k = String(f.get('k')), steps = String(f.get('st')).split('\n').map((x) => x.trim()).filter(Boolean), x = Math.round(Number(f.get('x')));
    if (k === 'steps' && !steps.length) { toast('Add at least one step'); return false; }
    if (k === 'times' && !(x >= 2 && x <= 99)) { toast('Times a day: 2 to 99'); return false; }
    const v = { n: String(f.get('n')).trim(), e: String(f.get('e')).trim() || '✅', d: f.getAll('d').map(Number) };
    const target = hb || { id: D.newId(doc), s: D.isoDate(Date.now()) };
    Object.assign(target, v); delete target.x; delete target.st;
    if (k === 'times') target.x = x;
    if (k === 'steps') { target.st = steps; if (steps.length > 1) target.x = steps.length; }
    if (t != null) target.t = t; else delete target.t;
    if (!hb) doc.habits.push(target);
  }, hb ? `<button type="button" class="ghost danger" data-a="hHabitDel" data-id="${hb.id}">Delete</button>` : '');
}

let fastTick;
register({
  nav: [['health', '💗', 'Health']],
  views: { health: view },
  prep: [migrateRoutines],   // v6.2: old routines become tick-list habits
  after: { health() { clearInterval(fastTick); const doc = st.doc; if (doc.fastStart != null) fastTick = setInterval(() => { const el = document.getElementById('fastClock'); if (el) el.textContent = D.fmtSpan(Date.now() - doc.fastStart); else clearInterval(fastTick); }, 30000); } },
  forms: {
    hFood(fd) {
      const doc = st.doc, m = String(fd.get('m')), text = String(fd.get('x')).trim(), at = st.ui.fday && st.ui.fday !== D.startOfDay() ? D.at(st.ui.fday, 13 * 60) : Date.now();
      if (doc.fastStart != null && breaksFast(text)) { if (!confirm('This ends your fast. Log it anyway?')) return; endFast(doc, at); }
      const parts = splitFood(text).length ? splitFood(text) : [text || MEALS[m][0]];
      for (const p of parts) {
        let x = p, ml = null;
        if (m === 'BEVERAGE') { const a = p.match(/(\d{2,4})\s*ml\b/i), l = a ? null : p.match(/(\d+(?:\.\d+)?)\s*(?:l|litres?|liters?)\b/i); const q = a ? Number(a[1]) : l ? Math.round(Number(l[1]) * 1000) : null; if (q) { ml = Math.min(5000, Math.max(1, q)); x = p.replace((a || l)[0], '').replace(/\s{2,}/g, ' ').trim().replace(/^[-·()]+|[-·()]+$/g, '').trim() || p.trim(); } }
        const e = { id: D.newId(doc), t: at, m, x }; if (ml) e.ml = ml; doc.food.push(e);
      }
      changed();
    },
    hSleep(fd) {
      const doc = st.doc, b = new Date(String(fd.get('b'))).getTime(), w = new Date(String(fd.get('w'))).getTime();
      if (!(w > b)) return toast('Wake-up must be after bedtime');
      const e = { id: D.newId(doc), b, w, q: Number(fd.get('q')), n: String(fd.get('n')).trim() };
      doc.sleeps = doc.sleeps.filter((s) => D.startOfDay(s.w) !== D.startOfDay(w)); doc.sleeps.push(e); doc.sleeps.sort((a, c) => a.w - c.w); changed();
    },
    hMood(fd) { const doc = st.doc; doc.moods.push({ id: D.newId(doc), t: Date.now(), m: String(fd.get('m')), n: String(fd.get('n')).trim() }); changed(); },
  },
  actions: {
    hTab(el) { st.ui.htab = el.dataset.v; render(); },
    hWater(el) { st.doc.water.push({ t: Date.now(), ml: Number(el.dataset.v) }); changed(); },
    hWaterUndo() { const doc = st.doc, l = [...doc.water].reverse().find((w) => D.startOfDay(w.t) === D.startOfDay()); if (l) { doc.water = doc.water.filter((w) => w !== l); changed(); } },
    hFday(el) { st.ui.fday = D.addDays(st.ui.fday || D.startOfDay(), Number(el.dataset.v)); render(); },
    hMessPick(el) { messPick(el.dataset.v); },
    hMessSkip(el) { const doc = st.doc, k = `${iso(st.ui.fday || D.startOfDay())}|${el.dataset.v}`; if (!Array.isArray(doc.messSkips)) doc.messSkips = []; if (!doc.messSkips.includes(k)) doc.messSkips.push(k); toast('Not at the mess', () => { doc.messSkips = doc.messSkips.filter((x) => x !== k); changed(); }); changed(); },
    hMessMenu() { draft = null; messNote = ''; readDays = []; messMenu(); },
    hFoodDel(el) { const doc = st.doc, f = doc.food.find((x) => x.id === Number(el.dataset.id)); if (!f) return; doc.food = doc.food.filter((x) => x !== f); toast('Removed', () => doc.food.push(f)); changed(); },
    hFastStart() { const doc = st.doc; doc.fastStart = Date.now(); delete doc.eatStart; changed(); },
    hFastEdit(el) { fastDialog(el.dataset.v ? st.doc.fasts.find((f) => f.s === Number(el.dataset.v)) : null); },
    hFastAll() { st.ui.fastAll = true; render(); },
    hFastDel(el) { const doc = st.doc, f = doc.fasts.find((x) => x.s === Number(el.dataset.v)); if (!f) return; doc.fasts = doc.fasts.filter((x) => x !== f); closeModal(); toast('Fast removed', () => { doc.fasts.push(f); doc.fasts.sort((a, b) => a.s - b.s); }); changed(); },
    hFastMove() {
      const doc = st.doc; if (doc.fastStart == null) return;
      modal('When did this fast start?', `<label>Started<input type="datetime-local" name="s" required value="${dtl(doc.fastStart)}"></label>`, (fd) => {
        const s = new Date(String(fd.get('s'))).getTime(); if (!isFinite(s) || s > Date.now()) { toast('The start can’t be in the future'); return false; }
        doc.fastStart = s;
      });
    },
    hFastEnd() { endFast(st.doc); changed(); },
    hFastCancel() { if (confirm('Cancel this fast? It won’t be saved.')) { delete st.doc.fastStart; changed(); } },
    hPlan(el) { st.doc.fastHours = Number(el.dataset.v); changed(); },
    hSleepDel(el) { const doc = st.doc, s = doc.sleeps.find((x) => x.id === Number(el.dataset.id)); if (!s) return; doc.sleeps = doc.sleeps.filter((x) => x !== s); toast('Night removed', () => doc.sleeps.push(s)); changed(); },
    hMoodDel(el) { const doc = st.doc, m = doc.moods.find((x) => x.id === Number(el.dataset.id)); if (!m) return; doc.moods = doc.moods.filter((x) => x !== m); closeModal(); toast('Removed', () => doc.moods.push(m)); changed(); },
    hHabit(el) { habitDialog(el.dataset.id ? st.doc.habits.find((x) => x.id === Number(el.dataset.id)) : null); },
    hHabitTick(el) {
      const doc = st.doc, hb = doc.habits.find((x) => x.id === Number(el.dataset.id)); if (!hb) return;
      toggleHabit(doc, hb, D.startOfDay());
      if (habitDone(doc, hb, D.startOfDay())) toast(`${hb.e || '✅'} Done · 🔥 ${habitStreak(doc, hb)}`); changed();
    },
    hHabitStep(el) { const doc = st.doc, hb = doc.habits.find((x) => x.id === Number(el.dataset.id)); if (!hb) return; toggleHabitStep(doc, hb, D.startOfDay(), Number(el.dataset.i)); if (habitDone(doc, hb, D.startOfDay())) toast(`${hb.e || '✅'} ${hb.n} done · 🔥 ${habitStreak(doc, hb)}`); changed(); },
    hHabitCount(el) { const doc = st.doc, hb = doc.habits.find((x) => x.id === Number(el.dataset.id)); if (!hb) return; const d = D.startOfDay(); setHabitCount(doc, hb, d, habitCount(doc, hb, d) + Number(el.dataset.v)); if (Number(el.dataset.v) > 0 && habitDone(doc, hb, d)) toast(`${hb.e || '✅'} ${hb.n} done · 🔥 ${habitStreak(doc, hb)}`); changed(); },
    hHabitDel(el) { const doc = st.doc, hb = doc.habits.find((x) => x.id === Number(el.dataset.id)); if (!hb || !confirm(`Delete ${hb.n}?`)) return; doc.habits = doc.habits.filter((x) => x !== hb); closeModal(); toast('Habit deleted', () => doc.habits.push(hb)); changed(); },
    hMoodDay(el) { moodDayDialog(Number(el.dataset.v)); },
    hMoodMonth(el) { const now = new Date(), [y, m] = st.ui.mcal || [now.getFullYear(), now.getMonth()], d = new Date(y, m + Number(el.dataset.v), 1); if (d > now) return; st.ui.mcal = [d.getFullYear(), d.getMonth()]; render(); },
  },
});
