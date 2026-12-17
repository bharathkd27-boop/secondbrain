// v5.6 — the approved Today mockup (design/approved-today-mockup.html), same as the phone's Poster.kt:
// red news ticker, gold date block + greeting card + red block, "ON NOW!" banner, 4×2 check-in tiles with corner badges,
// Top 3 + Countdown, deep-read combo, and a 5-tab bar (Today · Plan · + · Career · Learn) on narrow screens.
import { st, h, register, changed, toast, modal, sheet } from './core.js?v=6.2';
import * as XP from './xp.js?v=6.2';
import * as RV from './revise.js?v=6.2';
import * as D from './data.js?v=6.2';
import * as F from './focus.js?v=6.2';
import { courseStats } from './classes.js?v=6.2';
import { nextMonthDay } from './money.js?v=6.2';

const MOODS = { GREAT: ['😄', 'Great'], GOOD: ['🙂', 'Good'], CALM: ['😌', 'Calm'], OKAY: ['😐', 'Okay'], TIRED: ['😴', 'Tired'], STRESSED: ['😤', 'Stressed'], LOW: ['😔', 'Low'], SAD: ['😢', 'Sad'] };
const SLEEPQ = ['', 'awful', 'poor', 'okay', 'good', 'great'];
const DOWS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DAYNAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const edzterDone = (doc) => ((doc.edzterLog || {})[D.isoDate(D.startOfDay())] || 0) >= (doc.edzterGoal ?? 10);
const MESS_MEALS = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];
const MEAL_LABEL = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', SNACK: 'Snacks', DINNER: 'Dinner' };

const cardsDue = (doc) => (doc.cards || []).filter((c) => c.bill > 0.005 && c.dd).map((c) => [c, nextMonthDay(c.dd)]).sort((a, b) => a[1] - b[1]);
const daysTo = (t) => Math.round((D.startOfDay(t) - D.startOfDay()) / D.DAY);
const waterToday = (doc) => (doc.water || []).filter((w) => D.startOfDay(w.t) === D.startOfDay()).reduce((s, w) => s + w.ml, 0);
const litres = (ml) => (ml / 1000).toFixed(ml % 1000 ? (ml % 100 ? 2 : 1) : 0) + 'L';
const messItems = (doc, day, m) => (doc.messMenu || {})[`${DAYNAMES[new Date(day).getDay()]}|${m}`] || [];
const hasMess = (doc) => Object.values(doc.messMenu || {}).some((v) => v.length);
const messToAsk = (doc, day) => MESS_MEALS.filter((m) => messItems(doc, day, m).length && !(doc.food || []).some((f) => f.m === m && D.startOfDay(f.t) === day)
  && !(doc.messSkips || []).includes(`${D.isoDate(day)}|${m}`));

/** The class on now (or starting within 15 min). */
function liveClass(doc, at = Date.now()) {
  return D.classesOn(doc, D.startOfDay()).filter((c) => doc.attendance[D.classKey(c)] !== 'CANCELLED')
    .find((c) => D.classStart(c) - 15 * 60000 <= at && at < D.at(D.parseIso(c.d), c.e));
}

/** Share of today done: tasks due today, the newspaper and habits (same idea as the phone's ring). */
export function dayProgress(doc) {
  const today = D.startOfDay(), end = D.addDays(today, 1);
  const due = doc.tasks.filter((t) => t.due && t.due >= today && t.due < end);
  const ed = edzterDone(doc) ? 1 : 0;
  const total = due.length + 1;
  return Math.round(((due.filter((t) => t.done).length + ed) / total) * 100);
}

export function statLine(doc) {
  const today = D.startOfDay(), d = new Date(today);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / D.DAY + 1) / 7);
  const n = (k, w, pl) => `${k} ${k === 1 ? w : pl}`;
  const dl = D.deadlines(doc).filter((x) => daysTo(x.due) >= 0 && daysTo(x.due) <= 7).length;
  const bills = cardsDue(doc).filter(([, d2]) => daysTo(d2) >= 0 && daysTo(d2) <= 7).length;
  return [`Week ${week}`, n(D.classesOn(doc, today).length, 'class', 'classes'), n(dl, 'deadline', 'deadlines'), n(bills, 'bill', 'bills')].join(' · ');
}

export function tickerHtml(doc) {
  const out = [], today = D.startOfDay();
  if (!edzterDone(doc)) out.push('10 min of newspaper still to do');
  const c = liveClass(doc); if (c) out.push(`${D.code(c.c)} ${D.classStart(c) <= Date.now() ? 'on now' : 'at ' + D.fmtMinutes(c.s)}${c.room ? ' · ' + c.room : ''}`);
  for (const [card, d] of cardsDue(doc)) { const k = daysTo(d); if (k >= 0 && k <= 3) out.push(`${card.n} bill due ${k === 0 ? 'today' : k === 1 ? 'tomorrow' : 'in ' + k + ' days'}`); }
  const sk = F.streak(doc.focusSessions || []); if (sk.days >= 2) out.push(`${sk.days}-day deep-read combo`);
  for (const x of D.deadlines(doc).filter((x) => daysTo(x.due) === 0 || daysTo(x.due) === 1).slice(0, 3)) out.push(`${x.title} ${daysTo(x.due) === 0 ? (x.hasTime ? 'at ' + D.fmtTime(x.due) : 'today') : 'tomorrow'}`);
  for (const co of D.dueChases(doc).slice(0, 2)) out.push(`Chase ${co.name}`);
  const ask = messToAsk(doc, today)[0]; if (ask) out.push(`Mess ${MEAL_LABEL[ask].toLowerCase()}: ${messItems(doc, today, ask).slice(0, 3).join(', ')}`);
  if (!out.length) return '';
  const line = 'LIVE ▸ ' + out.map(h).join('  ▸  ') + '  ▸  ';
  return `<div class="ticker"><span>${line}${line}</span></div>`;
}

/** Wraps a view's <header class="head"> in the masthead: date block | title card | red block. */
export function masthead(main) {
  const head = main.querySelector('.head'); if (!head || head.closest('.top')) return;
  const d = new Date(), wrap = document.createElement('div'); wrap.className = 'top';
  wrap.innerHTML = `<div class="dateb"><small>${DOWS[d.getDay()]}</small><b>${d.getDate()}</b><small>${d.toLocaleString('en', { month: 'short' }).toUpperCase()}</small></div>`;
  head.replaceWith(wrap); wrap.append(head);
  const lv = XP.state(st.doc);
  wrap.insertAdjacentHTML('beforeend', `<button type="button" class="lvl" data-a="xpOpen" title="Level and XP"><small>LEVEL</small><b>${lv.level}</b><small>${lv.into} XP</small><i class="lvbar"><i style="width:${Math.round((lv.into / lv.next) * 100)}%"></i></i></button>`);
}

function tile(label, big, sub, badge, attrs) {
  return `<a class="ptile" ${attrs}>${badge ? `<span class="pbd ${badge[1]}">${h(badge[0])}</span>` : ''}<span class="lb">${label}</span><b>${h(big)}</b><span class="lb2">${h(sub)}</span></a>`;
}

export function todayTop(doc) {
  const today = D.startOfDay(), now = Date.now();
  let html = '';
  // ON NOW!
  const c = liveClass(doc);
  if (c) {
    const live = D.classStart(c) <= now, k = D.classKey(c), a = doc.attendance[k];
    const s = courseStats(doc).find((x) => x.code === D.code(c.c));
    const [lab] = a ? D.ATT[a] : [];
    html += `<section class="onnow"><div class="burst">${live ? 'ON<br>NOW!' : 'NEXT<br>' + D.fmtMinutes(c.s)}</div><div class="grow">
      <div class="gd small">CLASS${c.room ? ' · ' + h(c.room.toUpperCase()) : ''} · ${live ? 'TILL ' + D.fmtMinutes(c.e) : 'STARTS ' + D.fmtMinutes(c.s)}</div>
      <div class="onname">${h(c.c.split(' · ')[0])}</div>
      <div class="row gap mt-xs">${a ? `<span class="mchip ${a === 'MISSED' ? 'berry' : 'mint'}">${h(lab.toUpperCase())}</span>`
        : live ? `<button class="mchip mint" data-a="mark" data-k="${h(k)}" data-v="ATTENDED">MARK ATTENDED</button>` : `<span class="mchip line">OPENS ${D.fmtMinutes(c.s)}</span>`}
        ${s ? `<span class="mchip line">${s.attended}/${s.total}</span>` : ''}</div></div></section>`;
  }
  // tiles
  const ml = waterToday(doc), goal = doc.waterGoal ?? 4000, hr = new Date().getHours(), pace = goal * Math.min(14, Math.max(0, hr - 8)) / 14;
  const fs = doc.fastStart, fh = doc.fastHours ?? 16, left = fs != null ? fh * 3600000 - (now - fs) : 0;
  const ask = messToAsk(doc, today), night = [...(doc.sleeps || [])].reverse().find((x) => D.startOfDay(x.w) === today);
  const mood = [...(doc.moods || [])].filter((m) => D.startOfDay(m.t) === today).sort((a, b) => a.t - b.t).pop();
  const ses = doc.focusSessions || [], best = F.longest(ses, today), sk = F.streak(ses).days;
  const thai = (doc.thaiDays || []).includes(D.isoDate(today));
  const mins = night ? Math.round((night.w - night.b) / 60000) : 0;
  html += `<div class="ptiles">
    ${tile('WATER', litres(ml), 'of ' + litres(goal), ml > 0 && ml >= pace ? ['OK', 'mint'] : ['+250', 'sky'], 'href="#/today" data-a="pWater" title="Add 250 ml"')}
    ${tile('FAST', fs != null ? Math.floor((now - fs) / 3600000) + 'h' : '—', fs == null ? 'not fasting' : left > 0 ? D.fmtSpan(left) + ' left' : 'done ✓', fs != null ? ['HOT', 'gold'] : null, 'href="#/health" data-a="jumpSub" data-view="health" data-v="fast"')}
    ${tile('MESS', !hasMess(doc) ? 'Menu?' : ask[0] ? MEAL_LABEL[ask[0]] + '?' : 'Done', !hasMess(doc) ? 'set it up' : ask.length ? 'tap dishes' : 'all answered', ask.length ? ['NEW', 'red'] : null, 'href="#/health" data-a="jumpSub" data-view="health" data-v="food"')}
    ${tile('SLEEP', night ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}` : '?', night ? SLEEPQ[night.q] || '' : 'log it', null, 'href="#/health" data-a="jumpSub" data-view="health" data-v="sleep"')}
    ${tile('MOOD', mood ? (MOODS[mood.m] || ['?'])[0] : '?', mood ? (MOODS[mood.m] || ['', ''])[1].toLowerCase() : 'log it', null, 'href="#/health" data-a="jumpSub" data-view="health" data-v="mood"')}
    ${tile('READ', F.fmtMin(best), 'of ' + (doc.focusTarget || 25), sk >= 2 ? ['x' + sk, 'gold'] : null, 'href="#/focus"')}
    ${RV.reviseTile(doc)}
    ${tile('THAI', thai ? '5/5' : '0/5', 'words', thai ? ['OK', 'mint'] : null, 'href="#/thai"')}
  </div>`;
  // Top 3 + Countdown
  const end = D.addDays(today, 1);
  const open = doc.tasks.filter((t) => !t.done && t.due && t.due < end).sort((a, b) => (a.due >= today) - (b.due >= today) || a.due - b.due);
  const items = [...D.deadlines(doc).filter((x) => x.hasTime ? x.due >= now : daysTo(x.due) >= 0).map((x) => [x.title.replace(/ process$/, ''), x.hasTime ? x.due : D.addDays(D.startOfDay(x.due), 1) - 1, x.hasTime]),
    ...cardsDue(doc).map(([cc, d]) => [cc.n, D.addDays(d, 1) - 1, false])].sort((a, b) => a[1] - b[1]).slice(0, 3);
  html += `<div class="ptwo">
    <a class="ppanel" href="#/tasks"><div class="row"><b class="gd grow">TODAY'S TOP 3</b><span class="lb">all ${open.length} ›</span></div>
      ${open.length ? open.slice(0, 3).map((t, i) => `<div class="prank"><i class="m${i}">${i + 1}</i><span class="ell">${h(t.title)}</span>${t.due < today || (t.hasTime && t.due < now) ? '<span class="rd">&nbsp;late</span>' : ''}</div>`).join('') : '<div class="lb mt-xs">Nothing due today ✓</div>'}</a>
    <a class="ppanel" href="#/deadlines"><b class="gd">COUNTDOWN</b>
      ${items.length ? items.map(([n, due, timed], i) => { const k = daysTo(due); return `<div class="prow"><span class="ell grow">${h(n)}</span><span class="${k <= 2 ? 'rd' : 'gd'} ${i ? '' : 'b'}" ${timed && due - now < D.DAY ? `data-cd="${due}"` : ''}>${timed && due - now < D.DAY ? cd(due - now) : k <= 0 ? 'today' : k === 1 ? '1 day' : k + ' days'}</span></div>`; }).join('') : '<div class="lb mt-xs">Nothing coming up</div>'}</a>
  </div>`;
  // concept of the day (dashed gold), then combo + reels side by side
  html += RV.conceptBox(doc);
  const run = doc.focusRun, what = run ? run.n : ((doc.focusQueue || []).find((q) => !q.d) || {}).n || (ses[ses.length - 1] || {}).n;
  html += `<div class="pcomborow"><a class="ppanel pcombo" href="#/focus"><div class="row"><span class="lb grow">DEEP READ COMBO</span>${sk >= 2 ? `<span class="pbd gold static">x${sk}</span>` : ''}</div>
    <div class="psegs">${[4, 3, 2, 1, 0].map((i) => `<i class="${F.dayHit(ses, D.addDays(today, -i)) ? 'on' : ''}"></i>`).join('')}</div>
    <div class="small ell">${what ? h(what) + ' · best today ' + F.fmtMin(best) : 'Start a deep-focus session to build a combo'}</div></a>${RV.reelsTile(doc)}</div>`;
  return html;
}

const cd = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => { for (const el of document.querySelectorAll('[data-cd]')) el.textContent = cd(Number(el.dataset.cd) - Date.now()); }, 1000);

// ---------- the 6-button bar (v5.9, Step 4: the full template's Today · Plan · + · Career · Learn · Life) ----------
// A pill is a page ('tasks') or a page's own tab: [page, tab, label] (Health and Money keep their tab in st.ui.htab / st.ui.mtab).
const HT = [['habits', '🔥 Habits'], ['mood', '🌈 Mood'], ['sleep', '🌙 Sleep'], ['food', '🍽 Food & mess'], ['fast', '⏳ Fasting'], ['water', '💧 Water']];   // v6.2: Routines are habits now, C25K is gone
const MT = [['spend', '💸 Money'], ['accounts', '🏦 Accounts'], ['cards', '💳 Credit cards'], ['owed', '🤝 Owed to me']];
export const GROUPS = {
  today: ['today', 'review'],
  plan: ['tasks', 'calendar', 'timetable', 'classes', 'timer', 'notes', 'deadlines'],
  career: ['pc', 'admin', 'prep'],
  learn: ['news', 'shelf', 'bookmarks', 'thai', 'revise', 'focus', 'games'],
  life: [...HT.map(([k, l]) => ['health', k, l]), ...MT.map(([k, l]) => ['money', k, l]), 'settings'],
};
const ICON = { today: '⌂', plan: '▦', career: '💼', learn: '📖', life: '♥' };
const LABEL = { today: 'Today', plan: 'Plan', career: 'Career', learn: 'Learn', life: 'Life' };
const SUBL = { today: '🏠 Today', review: '📋 Weekly review', tasks: '✅ Tasks', calendar: '📅 Calendar', timetable: '🗓️ Classes', classes: '🎓 Attendance', timer: '⏱️ Time tracker', notes: '📝 Notes', deadlines: '📡 Deadline radar',
  news: 'News', shelf: 'Shelf', bookmarks: 'Saved', thai: 'Thai', revise: '🧠 Revise', focus: '🎯 Deep focus', games: '🎮 Ritual games',
  pc: '🏢 Pipeline', admin: '🗂️ College admin', prep: '🎯 My prep', settings: '⚙️ Settings' };
const pageOf = (x) => Array.isArray(x) ? x[0] : x;
/** Which bar button a page belongs to (Health and Money both sit under Life). */
export const groupOf = (v) => Object.keys(GROUPS).find((k) => GROUPS[k].some((x) => pageOf(x) === v));
/** The pills shown above the bar on page v: [href, label, on, data-attrs]. Exported for the test page. */
export function dockPills(v, nav) {
  const has = (k) => nav.some((n) => n[0] === k);
  const g = groupOf(v); if (!g) return [];
  const open = (tag) => { const n = (st.doc?.tasks || []).filter((t) => !t.done && t.tag === tag).length; return n ? ` · ${n}` : ''; };
  return GROUPS[g].filter((x) => has(pageOf(x))).map((x) => {
    if (!Array.isArray(x)) return [`#/${x}`, SUBL[x] + (x === 'admin' ? open('ADMIN') : x === 'prep' ? open('PREP') : ''), x === v, ''];
    const [view, sub, label] = x, cur = view === 'health' ? (st.ui.htab || 'habits') : (st.ui.mtab || 'spend');
    return [`#/${view}`, label, view === v && cur === sub, `data-a="jumpSub" data-view="${view}" data-v="${sub}"`];
  });
}
export function dockHtml(v, nav) {
  const has = (k) => nav.some((n) => n[0] === k);
  const g = groupOf(v);
  const first = (k) => GROUPS[k].map(pageOf).find(has) || pageOf(GROUPS[k][0]);
  // Life opens Health at its first tab (v6.2: Habits, like the phone)
  const btn = (k) => `<a href="#/${first(k)}" class="${g === k ? 'on' : ''}"${k === 'life' ? ' data-a="jumpSub" data-view="health" data-v="habits"' : ''}><span>${ICON[k]}</span><small>${LABEL[k]}</small></a>`;
  const pills = dockPills(v, nav);
  const subs = pills.length > 1 ? `<nav class="psubs">${pills.map(([href, l, on, a]) => `<a href="${href}" class="${on ? 'on' : ''}" ${a}>${h(l)}</a>`).join('')}</nav>` : '';
  return `${subs}<nav class="dock pdock" aria-label="Sections">${btn('today')}${btn('plan')}<button class="pplus" data-a="pPlus" title="Add anything">+</button>${btn('career')}${btn('learn')}${btn('life')}</nav>`;
}

register({
  actions: {
    xpOpen() { sheet('Level and XP', XP.sheetHtml(st.doc)); },
    pWater() {
      const doc = st.doc; doc.water ||= []; const e = { t: Date.now(), ml: 250 }; doc.water.push(e);
      toast(`💧 +250 ml · ${litres(waterToday(doc))} today`, () => { doc.water = doc.water.filter((x) => x !== e); });
      changed();
    },
    pPlus() {
      modal('Add anything', `<input id="quick" name="q" placeholder="A task, ₹120 auto, a link to save…" autocomplete="off" autofocus>
        <select name="kind"><option value="auto">Auto</option><option value="task">Task</option><option value="note">Note</option><option value="expense">Expense</option><option value="bookmark">Bookmark</option></select>
        <p class="muted small">Auto: a link → Bookmarks, a number first (₹120 lunch) → Money, anything else → a task for today.</p>`,
      (fd) => { const q = String(fd.get('q') || '').trim(); if (!q) return false; window.dispatchEvent(new CustomEvent('sb-quick', { detail: { q, kind: String(fd.get('kind')) } })); });
    },
  },
});
