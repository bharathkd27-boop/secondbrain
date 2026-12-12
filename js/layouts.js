// v6.0 (Step 5) + v6.1 (Step 6): the inside of the pages laid out like the full template — numbered section boxes ("01 OVERDUE"),
// tasks by urgency, the pipeline stage board, the Money net-position hero and the week timetable grid.
// The sorting rules are the phone's Layouts.kt (web/test replays the phone's layout-vectors.json).
import { st, h, register } from './core.js?v=6.1';
import * as D from './data.js?v=6.1';
import { balance, cardOwed, nextMonthDay } from './money.js?v=6.1';

const DAY = 86400000;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

/** Overdue · Today · This week (next 6 days) · Later (further out, then no date, newest first). */
export function buckets(open, todayMs = D.startOfDay()) {
  const overdue = open.filter(D.isOverdue).sort((a, b) => a.due - b.due);
  const rest = open.filter((t) => !D.isOverdue(t));
  const weekEnd = D.addDays(todayMs, 7);   // start of the 7th day = end of "next 6 days"
  const dated = (p) => rest.filter((t) => t.due && p(D.startOfDay(t.due))).sort((a, b) => a.due - b.due);
  return {
    overdue,
    today: dated((d) => d === todayMs),
    week: dated((d) => d > todayMs && d < weekEnd),
    later: [...dated((d) => d >= weekEnd), ...rest.filter((t) => !t.due).sort((a, b) => (b.created || 0) - (a.created || 0))],
  };
}

/** Mon–Fri of today's week (Sat / Sun only if they have classes); one row per distinct start time. */
export function weekGrid(todayIso, classes) {
  const t = parseIso(todayIso), dow = (new Date(t).getDay() + 6) % 7, mon = D.addDays(t, -dow);
  const days7 = [...Array(7)].map((_, i) => D.isoDate(D.addDays(mon, i)));
  const week = classes.filter((c) => days7.includes(c.d));
  const n = week.some((c) => c.d === days7[6]) ? 7 : week.some((c) => c.d === days7[5]) ? 6 : 5;
  const cells = {};
  for (const c of [...week].sort((a, b) => (a.id || 0) - (b.id || 0))) { const k = `${c.d}|${c.s}`; if (!cells[k]) cells[k] = c; }
  return { days: days7.slice(0, n), times: [...new Set(week.map((c) => c.s))].sort((a, b) => a - b), cells };
}
/** The class to ring in gold: on now, else the next one today. */
export function nextClass(todayIso, classes, at = Date.now()) {
  return classes.filter((c) => c.d === todayIso && D.classStart(c) + (c.e - c.s) * 60000 > at).sort((a, b) => a.s - b.s)[0] || null;
}
/** Companies with their process day in the next 7 days, not closed. */
export function processesThisWeek(companies, todayMs = D.startOfDay()) {
  const to = D.addDays(todayMs, 7);
  return companies.filter((c) => !D.stage(c.stage).closed && c.pdate && c.pdate >= todayMs && c.pdate < to).sort((a, b) => a.pdate - b.pdate);
}
export function daysBadge(dayMs, todayMs = D.startOfDay()) {
  const d = Math.round((D.startOfDay(dayMs) - todayMs) / DAY);
  return d < 0 ? 'LATE' : d === 0 ? 'TODAY' : d === 1 ? '1 DAY' : `${d} DAYS`;
}

/** A numbered section box: tone = red · amber · sky · pine · green · rose. */
export const nsec = (tone, n, title, body, count = '', more = '') =>
  `<section class="card nsec tone-${tone}"><h3><b class="nn">${String(n).padStart(2, '0')}</b><span class="grow">${h(title)}</span>${count !== '' ? `<span class="nc">${h(String(count))}</span>` : ''}${more}</h3>${body}</section>`;
/** A numbered strip on its own, for pages whose rows are already cards (News). */
export const nstrip = (tone, n, title, count = '') => `<div class="nstrip tone-${tone}"><b class="nn">${String(n).padStart(2, '0')}</b><span class="grow">${h(title)}</span>${count !== '' ? h(String(count)) : ''}</div>`;
const tile = (label, big, sub, badge, attrs = '', on = false) =>
  `<a class="ptile${on ? ' on' : ''}" ${attrs}>${badge ? `<span class="pbd ${badge[1]}">${h(badge[0])}</span>` : ''}<span class="lb">${h(label)}</span><b>${h(big)}</b><span class="lb2">${h(sub)}</span></a>`;
export { tile as ltile };

// ---------- Money: net position, 01 Accounts, 02 Credit cards ----------
export function moneyTop(doc) {
  const accts = Object.entries(D.ACCOUNTS), cards = doc.cards || [], today = D.startOfDay();
  const bank = accts.reduce((s, [k]) => s + balance(doc, k), 0), owed = cards.reduce((s, c) => s + cardOwed(doc, c), 0);
  const acc = nsec('green', 1, 'Accounts', `<div class="ptiles three">${accts.map(([k, l]) => { const b = balance(doc, k);
    return tile(l, D.rupees(b), k === 'CASH' ? 'wallet' : 'bank', k === 'CASH' && b < 500 ? ['LOW', 'red'] : null, 'href="#/money" data-a="mTab" data-v="accounts"'); }).join('')}</div>
    <div class="row gap wrap" style="margin-top:8px"><button data-a="mTransfer">TRANSFER</button><button data-a="mIn">ADD MONEY</button><button data-a="mTab" data-v="accounts">SET BALANCE</button></div>`);
  const cardRows = cards.map((c) => {
    const due = c.bill > 0.005 && c.dd ? nextMonthDay(c.dd) : null, days = due != null ? Math.round((due - today) / DAY) : null;
    return `<div class="item clickable" data-a="mTab" data-v="cards"><div class="grow"><div><b>${h(c.n)}</b>${c.l4 ? ` ••${h(c.l4)}` : ''}</div>
      <div class="muted small">${[due != null ? 'due ' + new Date(due).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : null, 'owed ' + D.rupees(cardOwed(doc, c))].filter(Boolean).join(' · ')}</div></div>
      ${due != null ? `<span class="pbd ${days <= 3 ? 'red' : 'ghost'} inl">${daysBadge(due, today)}</span>` : ''}</div>`;
  }).join('');
  return `<section class="nethero"><span class="lb">NET POSITION</span><b>${D.rupees(bank - owed)}</b>
    <span class="muted small">${cards.length ? `bank + cash ${D.rupees(bank)} − cards owed ${D.rupees(owed)}` : 'bank + cash'}</span></section>
    ${acc}${cards.length ? nsec('red', 2, 'Credit cards', cardRows, '', '<button class="link" data-a="mTab" data-v="cards">Cards ›</button>') : ''}`;
}

// ---------- Plan → Classes (week timetable) ----------
function timetable() {
  const doc = st.doc, todayIso = D.isoDate(Date.now()), g = weekGrid(todayIso, doc.classes || []), nx = nextClass(todayIso, doc.classes || []);
  const wk = (() => { const d = new Date(parseIso(todayIso)); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const y = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d - y) / DAY - 3 + ((y.getDay() + 6) % 7)) / 7); })();
  const name = (iso) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][(new Date(parseIso(iso)).getDay() + 6) % 7];
  const grid = g.times.length ? `<div class="ttgrid" style="grid-template-columns:52px repeat(${g.days.length},1fr)">
      <span></span>${g.days.map((d) => `<span class="tth${d === todayIso ? ' on' : ''}">${name(d)}</span>`).join('')}
      ${g.times.map((t) => `<span class="ttt">${D.fmtMinutes(t).replace(/\s?[AP]M$/i, '')}</span>${g.days.map((d) => { const c = g.cells[`${d}|${t}`];
        return c ? `<a class="ttc${nx && c === nx ? ' ring' : ''}" href="#/classes" title="${h(c.c)}">${h(D.code(c.c))}</a>` : '<span class="ttc empty">—</span>'; }).join('')}`).join('')}</div>`
    : '<p class="muted small">No classes this week. Import your timetable on the phone (🎓 Schedule).</p>';
  const todays = D.classesOn(doc, D.startOfDay());
  const rows = todays.map((c) => {
    const a = doc.attendance[D.classKey(c)], started = D.classStart(c) <= Date.now(), sess = (c.c.match(/·\s*S(\d{1,2})\b/) || [])[1];
    return `<a class="item clickable" href="#/classes"><span class="sessn ${a === 'ATTENDED' || a === 'PROXY' ? 'ok' : ''}">${h(sess || D.code(c.c).slice(0, 2))}</span>
      <div class="grow"><div>${h(c.c.split(' · ')[0])}</div><div class="muted small">${[sess ? 'S' + sess : null, D.fmtMinutes(c.s), c.room].filter(Boolean).map(h).join(' · ')}</div></div>
      ${a ? `<span class="pbd mint inl">${h(D.ATT[a][0].toUpperCase())}</span>` : started ? '<span class="pbd gold inl">MARK</span>' : '<span class="pbd ghost inl">LATER</span>'}</a>`;
  }).join('') || '<p class="muted small">No classes today.</p>';
  return `<header class="head"><h2>Classes</h2></header>
    ${nsec('sky', 1, `Week ${wk} timetable`, grid)}${nsec('amber', 2, 'Today', rows, todays.length)}`;
}

// ---------- v6.1 (Step 6): Career → company page hero + stage strip ----------
const STRIP = [['CONTACT', 'Calling'], ['UPDATES', 'Updates'], ['DATES', 'Dates'], ['CONFIRMED', 'Fixed'], ['PROCESS', 'Process'], ['SELECTED', 'Won']];
export function stageStrip(k) {
  const cur = k === 'REJECTED' ? -1 : STRIP.findIndex(([s]) => s === k);
  return `<div class="sstrip">${STRIP.map(([, l], i) => `<span class="${i < cur ? 'past' : i === cur ? 'now' : ''}">${l}</span>`).join('')}</div>`;
}
export function companyHero(c) {
  const s = D.stage(c.stage), dm = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }).toUpperCase();
  const line = [s.short.toUpperCase(), c.pdate ? 'PROCESS DAY ' + dm(c.pdate) : (!s.closed && c.next ? 'NEXT CHASE ' + dm(c.next) : null)].filter(Boolean).join(' · ');
  const n = (c.pocs || []).length;
  return `<div class="cohero"><span class="coav">${h((c.name || '?').trim()[0] || '?')}</span><div class="grow"><span class="lb">${h(line)}</span><b>${h(c.name)}</b>
    <div class="row gap"><span class="pbd sky inl">${n} POC${n === 1 ? '' : 'S'}</span>${c.attempts ? `<span class="pbd red inl">${c.attempts} NO REPLY</span>` : ''}${c.stage === 'SELECTED' ? '<span class="pbd mint inl">WON</span>' : ''}</div></div>
    <button class="icon" data-a="closeModal" aria-label="Close">✕</button></div>`;
}
register({ nav: [['timetable', '🗓️', 'Classes']], views: { timetable } });
