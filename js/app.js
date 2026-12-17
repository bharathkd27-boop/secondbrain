// Second Brain web — login, sync loop and the screens.
import * as S from './sync.js?v=6.2';
import * as D from './data.js?v=6.2';
import { $, h, st, toast, modal, closeModal, registry, setHooks } from './core.js?v=6.2';
// v5.1 sections (each registers its screens with core.registry)
import './timer.js?v=6.2';
import './classes.js?v=6.2';
import './calendar.js?v=6.2';
import './health.js?v=6.2';
import './money.js?v=6.2';
import './thai.js?v=6.2';
import './shelf.js?v=6.2';
import './games.js?v=6.2';
import './review.js?v=6.2';
import './settings.js?v=6.2';
import './news.js?v=6.2';
import { focusTodayCard } from './focus.js?v=6.2';
import './revise.js?v=6.2';
import * as L from './layouts.js?v=6.2';   // v6.0: the template's inner page layouts
import { tickerHtml, todayTop, statLine, masthead, dockHtml } from './poster.js?v=6.2';

const app = $('#app');

const CFG = 'sb.cfg', DOC = 'sb.doc', BASE = 'sb.base';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };

// v5.4 look: dark / light / follow the device. Kept in this browser only (never synced, not part of your data).
const LOOK = 'sb.look';
const lightMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
function applyLook() {
  const m = ls.get(LOOK) || 'dark', light = m === 'light' || (m === 'auto' && !!lightMq?.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#FFF8EE' : '#0D0E1C');
}
applyLook(); lightMq?.addEventListener?.('change', applyLook);
const lookSwitch = () => { const m = ls.get(LOOK) || 'dark'; return `<div class="look" role="group" aria-label="Look">${[['dark', '🌙 Dark'], ['light', '☀️ Light'], ['auto', '📱 Auto']].map(([k, l]) => `<button class="${m === k ? 'on' : ''}" data-a="setLook" data-v="${k}">${l}</button>`).join('')}</div>`; };
registry.actions.setLook = (el) => { ls.set(LOOK, el.dataset.v); applyLook(); render(); };

// ---------------------------------------------------------------- login / unlock
function loginView(msg = '') {
  app.innerHTML = `
  <div class="login">
    <div class="login-card">
      <div class="brand"><img src="icon.svg" alt="" width="44" height="44"><div><h1>Second Brain</h1><p class="muted">Web · synced with your phone</p></div></div>
      <form id="loginForm" autocomplete="off">
        <label>Repo<input name="repo" placeholder="yourname/secondbrain-data" required></label>
        <label>GitHub token<input name="token" type="password" placeholder="github_pat_…" required></label>
        <label>Sync passphrase<input name="pass" type="password" placeholder="The same one as on your phone" required minlength="8"></label>
        ${msg ? `<p class="error">${h(msg)}</p>` : ''}
        <button class="primary" type="submit">Log in</button>
      </form>
      <p class="muted small">First time on this browser: your token is stored here, locked with your passphrase. Next time you only type the passphrase. Your data is decrypted only in this browser — GitHub sees scrambled text.</p>
      <p class="muted small">Set up sync on your phone first (Settings → 🔄 Sync across devices), then use the same repo, token and passphrase here.</p>
      <button class="link small" id="demoBtn" type="button">Try it with sample data (nothing is synced)</button>
    </div>
  </div>`;
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const repo = S.repoOf(f.get('repo')), token = String(f.get('token')).trim(), pass = String(f.get('pass'));
    if (!repo) return loginView('Write the repo as yourname/repo-name');
    if (!token.startsWith('github_pat_')) return loginView('That doesn’t look like a fine-grained token (github_pat_…)');
    busyButton(e.target, 'Checking…');
    try {
      const got = await new S.GitHubRemote(token, repo).get();
      if (!got) return loginView('No synced data in that repo yet — connect your phone first (Settings → 🔄 Sync across devices).');
      const doc = JSON.parse(await S.decryptDoc(got.text, pass));
      const salt = crypto.getRandomValues(new Uint8Array(16));
      ls.set(CFG, JSON.stringify({ repo, salt: S.b64(salt), token: await S.seal(token, pass, salt) }));
      Object.assign(st, { repo, token, pass, salt, doc: D.ensure(doc), base: structuredClone(doc), lastSync: Date.now(), error: '' });
      await persist();
      start();
    } catch (err) { loginView(err.message || String(err)); }
  };
  $('#demoBtn').onclick = startDemo;
}

function unlockView(msg = '') {
  const cfg = JSON.parse(ls.get(CFG));
  app.innerHTML = `
  <div class="login">
    <div class="login-card">
      <div class="brand"><img src="icon.svg" alt="" width="44" height="44"><div><h1>Welcome back</h1><p class="muted">${h(cfg.repo)}</p></div></div>
      <form id="unlockForm" autocomplete="off">
        <label>Passphrase<input name="pass" type="password" required autofocus></label>
        ${msg ? `<p class="error">${h(msg)}</p>` : ''}
        <button class="primary" type="submit">Unlock</button>
      </form>
      <button class="link small" id="switchBtn" type="button">Log out of this browser</button>
    </div>
  </div>`;
  setTimeout(() => $('#unlockForm input')?.focus(), 50);
  $('#unlockForm').onsubmit = async (e) => {
    e.preventDefault();
    const pass = String(new FormData(e.target).get('pass'));
    busyButton(e.target, 'Unlocking…');
    try {
      const salt = S.unb64(cfg.salt);
      const token = await S.unseal(cfg.token, pass, salt);
      const doc = ls.get(DOC) ? JSON.parse(await S.unseal(ls.get(DOC), pass, salt)) : null;
      const base = ls.get(BASE) ? JSON.parse(await S.unseal(ls.get(BASE), pass, salt)) : null;
      Object.assign(st, { repo: cfg.repo, token, pass, salt, doc: doc ? D.ensure(doc) : null, base });
      start();
    } catch (err) { unlockView(err instanceof S.WrongPassphrase ? 'Wrong passphrase' : err.message); }
  };
  $('#switchBtn').onclick = logout;
}

function busyButton(form, label) { const b = form.querySelector('button[type=submit]'); b.disabled = true; b.textContent = label; }

function logout() {
  if (!confirm('Log out of this browser? Your token and the copy of your data in this browser are removed. Nothing changes on your phone or in GitHub.')) return;
  [CFG, DOC, BASE].forEach(ls.del);
  Object.assign(st, { repo: '', token: '', pass: '', doc: null, base: null, demo: false });
  loginView();
}
function lock() { Object.assign(st, { token: '', pass: '', doc: null, base: null }); unlockView(); }

// ---------------------------------------------------------------- persistence + sync
let saveTimer, syncTimer, pollTimer;
async function persist() {
  if (st.demo || !st.pass) return;
  ls.set(DOC, await S.seal(JSON.stringify(st.doc), st.pass, st.salt));
  if (st.base) ls.set(BASE, await S.seal(JSON.stringify(st.base), st.pass, st.salt));
}
/** After every edit: redraw, save in this browser, and sync a few seconds later. */
function changed() {
  render();
  clearTimeout(saveTimer); saveTimer = setTimeout(persist, 300);
  if (!st.demo) { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 4000); }
}
setHooks(() => changed(), () => render());

async function sync() {
  if (st.demo || !st.token || st.syncing) return;
  st.syncing = true; renderStatus();
  try {
    const snapshot = JSON.stringify(st.doc || {});
    const local = st.doc || {};
    const r = await S.runSync(new S.GitHubRemote(st.token, st.repo), st.pass, local, st.base);
    const current = JSON.stringify(st.doc || {});
    if (current !== snapshot) {
      // edited while syncing: keep those edits on top of what came in, send them next time
      st.doc = D.ensure(S.mergeDocs(JSON.parse(snapshot), JSON.parse(current), r.merged));
      clearTimeout(syncTimer); syncTimer = setTimeout(sync, 2000);
    } else if (r.changedHere) st.doc = D.ensure(structuredClone(r.merged));
    st.base = structuredClone(r.merged);
    Object.assign(st, { lastSync: Date.now(), error: '', tokenProblem: false });
    await persist();
    if (r.changedHere) render();
  } catch (err) {
    st.error = err.message || String(err); st.tokenProblem = !!err.tokenProblem;
    if (err instanceof S.WrongPassphrase) st.tokenProblem = true;
  } finally { st.syncing = false; renderStatus(); }
}

function start() {
  st.demo = false;
  if (!st.doc) st.doc = D.ensure({});
  st.view = (location.hash.slice(2) || 'today');
  render();
  sync();
  clearInterval(pollTimer); pollTimer = setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
}
async function startDemo() {
  const { sampleDoc } = await import('./demo.js?v=6.2');
  Object.assign(st, { demo: true, doc: D.ensure(sampleDoc()), base: null, repo: 'demo (sample data)' });
  st.view = 'today'; render();
}
window.addEventListener('focus', () => sync());
window.addEventListener('hashchange', () => { if (st.doc) { st.view = location.hash.slice(2) || 'today'; render(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && st.doc && !st.demo) { clearTimeout(syncTimer); sync(); } });

// ---------------------------------------------------------------- shell
// order in the sidebar; sections from other modules slot in by name
const ORDER = ['today', 'tasks', 'calendar', 'timetable', 'timer', 'classes', 'pc', 'admin', 'prep', 'deadlines', 'news', 'health', 'thai', 'shelf', 'bookmarks', 'notes', 'money', 'journal', 'games', 'review', 'settings'];
const BASE_NAV = [
  ['today', '🏠', 'Today'], ['tasks', '✅', 'Tasks'], ['pc', '📞', 'PC'], ['deadlines', '📡', 'Deadlines'],
  ['bookmarks', '🔖', 'Bookmarks'], ['notes', '📝', 'Notes'], ['journal', '✍️', 'Journal'],
  ['admin', '🗂️', 'College admin'], ['prep', '🎯', 'My prep'],   // v5.9: Career pages (PC tasks tagged ADMIN / PREP)
];
const navList = () => [...BASE_NAV, ...registry.nav].filter((n, i, a) => a.findIndex((x) => x[0] === n[0]) === i)
  .sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
function statusHtml() {
  if (st.demo) return `<span class="dot amber"></span> Sample data — <button class="link" data-a="exitDemo">log in</button>`;
  if (st.syncing) return `<span class="dot spin"></span> Syncing…`;
  if (st.error) return `<span class="dot red"></span> ${h(st.error)} ${st.tokenProblem ? '<button class="link" data-a="newToken">Fix</button>' : ''}`;
  return `<span class="dot green"></span> Synced ${st.lastSync ? D.ago(st.lastSync) : ''}`;
}
function renderStatus() { const el = $('#status'); if (el) el.innerHTML = statusHtml(); }

let lastView = '';   // v5.4: the page fades in only when you move to another page
function render() {
  if (!st.doc) return;
  // v6.2: due recurring payments / old routines are brought up to date first; saved and synced like any edit
  let prepped = false;
  for (const f of registry.prep) { try { if (f(st.doc)) prepped = true; } catch (err) { console.error(err); } }
  if (prepped && !st.demo && st.pass) { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 300); clearTimeout(syncTimer); syncTimer = setTimeout(sync, 4000); }
  const NAV = navList();
  const allViews = { ...VIEWS, ...registry.views };
  const v = (st.view === 'all' || NAV.find((n) => n[0] === st.view)) && allViews[st.view] ? st.view : 'today';
  const short = { bookmarks: 'Saved', deadlines: 'Radar' };
  const dock = DOCK.map((k) => NAV.find((n) => n[0] === k)).filter(Boolean);
  const focus = document.activeElement && document.activeElement.id;
  app.innerHTML = `
  <div class="shell">
    <aside class="side">
      <div class="brand small"><img src="icon.svg" alt="" width="28" height="28"><b>Second Brain</b></div>
      <button class="plusw" data-a="pPlus">+ ADD ANYTHING</button>
      <a class="allbtn ${v === 'all' ? 'on' : ''}" href="#/all">▦ All sections</a>
      <nav>${NAV.map(([k, e, l]) => `<a href="#/${k}" class="${k === v ? 'on' : ''}"><span>${e}</span>${l}</a>`).join('')}</nav>
      <div class="side-foot">
        ${lookSwitch()}
        <div id="status" class="status">${statusHtml()}</div>
        ${st.demo ? '' : `<div class="row gap"><button data-a="syncNow">Sync now</button><button data-a="lock">Lock</button><button data-a="logout" class="ghost">Log out</button></div>`}
      </div>
    </aside>
    <main class="main ${v !== lastView ? 'enter' : ''}" data-view="${v}">${allViews[v]()}</main>
  </div>
  ${dockHtml(v, NAV)}
  <div id="modal"></div>`;
  lastView = v;
  masthead(document.querySelector('.main'));   // v5.6: date block | title card | red block on every page
  const segOn = document.querySelector('.head .seg button.on');   // keep the chosen tab in view (sideways only)
  if (segOn) { const s = segOn.parentElement; s.scrollLeft = segOn.offsetLeft - (s.clientWidth - segOn.offsetWidth) / 2; }
  if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
  registry.after[v]?.();       // screens with a canvas / live clock wire themselves up here
}

// v5.4: the phone-style dock (narrow screens) and the All-sections page
const DOCK = ['today', 'tasks', 'pc', 'news', 'health', 'shelf', 'bookmarks', 'money'];
const GROUPS = [
  ['Today', '#7C5CFF', ['today', 'review', 'journal', 'deadlines', 'games']],
  ['Plan', '#1E88E5', ['tasks', 'calendar', 'notes', 'classes', 'timer']],
  ['Career & learning', '#14B8A6', ['focus', 'revise', 'pc', 'news', 'shelf', 'bookmarks', 'thai']],
  ['Health', '#E11D74', [['health', 'habits', '🔥', 'Habits'], ['health', 'mood', '🌈', 'Mood'], ['health', 'sleep', '🌙', 'Sleep'],
    ['health', 'food', '🍽', 'Food'], ['health', 'fast', '⏳', 'Fasting'], ['health', 'water', '💧', 'Water']]],
  ['Money', '#10B981', [['money', 'spend', '💸', 'Spending'], ['money', 'accounts', '🏦', 'Accounts'], ['money', 'cards', '💳', 'Credit cards'], ['money', 'owed', '🤝', 'Owed to me']]],
  ['App', '#F59E0B', ['settings']],
];
function allView() {
  const NAV = navList(), used = new Set();
  const tile = (x) => {
    if (Array.isArray(x)) { const [view, sub, e, l] = x; used.add(view); return NAV.some((n) => n[0] === view) ? `<a href="#/${view}" data-a="jumpSub" data-view="${view}" data-v="${sub}"><span>${e}</span>${h(l)}</a>` : ''; }
    const n = NAV.find((y) => y[0] === x); if (!n) return ''; used.add(x);
    return `<a href="#/${n[0]}"><span>${n[1]}</span>${h(n[2])}</a>`;
  };
  const groups = GROUPS.map(([title, tone, items]) => { const tiles = items.map(tile).join(''); return tiles ? `<section class="jump-group" style="--tone:${tone}"><h4>${h(title)}</h4><div class="jump">${tiles}</div></section>` : ''; }).join('');
  const rest = NAV.filter((n) => !used.has(n[0]));
  return `<header class="head"><div><h2>Everything</h2><p>Every section, one tap away</p></div></header>
    <section class="card"><h3>Look <span class="muted small">this browser only</span></h3>${lookSwitch()}</section>
    ${groups}${rest.length ? `<section class="jump-group"><h4>More</h4><div class="jump">${rest.map((n) => tile(n[0])).join('')}</div></section>` : ''}`;
}
registry.views.all = allView;
registry.actions.jumpSub = (el) => {
  const key = { health: 'htab', money: 'mtab' }[el.dataset.view]; if (key) st.ui[key] = el.dataset.v;
  if (location.hash === '#/' + el.dataset.view) render();   // v5.9: a pill for a tab of the page you are already on
};

// ---------------------------------------------------------------- shared bits
/** PC tag (company / college admin / prep) for PC tasks, subject for curriculum ones. */
function tagSelect(cat, cur) {
  const opts = D.tagOptions(st.doc, cat);
  return opts.length ? `<select name="tag"><option value="">${cat === 'PC' ? 'No PC tag' : 'No subject'}</option>${opts.map(([v, l]) => `<option value="${h(v)}" ${cur === v ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>` : '';
}
const STAGE_TONE = { CONTACT: 'pine', UPDATES: 'sky', DATES: 'amber', CONFIRMED: 'amber', PROCESS: 'rose', SELECTED: 'green', REJECTED: 'pine' };
function tagPage(tag, title, blurb) {
  const doc = st.doc, mine = doc.tasks.filter((t) => t.cat === 'PC' && t.tag === tag);
  const open = mine.filter((t) => !t.done).sort((a, b) => (a.due || 9e15) - (b.due || 9e15));
  const done = mine.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 10);
  return `<header class="head"><h2>${h(title)}</h2></header>
    <section class="card"><p class="muted small">${h(blurb)}</p>
      <form id="tagTaskForm" class="row gap wrap"><input type="hidden" name="tag" value="${tag}">
        <input name="title" placeholder="New ${h(title.toLowerCase())} task" required class="grow"><input type="date" name="date"><input type="time" name="time">
        <button class="primary">Add</button></form></section>
    <section class="card"><h3>Open <span class="muted">${open.length}</span></h3>${open.map(taskRow).join('') || '<p class="muted">Nothing open 🎉</p>'}</section>
    ${done.length ? `<section class="card"><h3>Done <span class="muted">recent</span></h3>${done.map(taskRow).join('')}</section>` : ''}`;
}
const chip =(txt, cls = '') => `<span class="chip ${cls}">${h(txt)}</span>`;
function taskRow(t) {
  const cat = D.CATEGORIES[t.cat] || ['', ''];
  const meta = [t.due ? (D.isOverdue(t) ? '⚠️ ' : '') + D.dueLabel(t.due, t.hasTime) : null, D.tagLabel(st.doc, t.tag) || `${cat[1]} ${cat[0]}`, t.rep ? `🔁 every ${t.rep}d` : null].filter(Boolean).join(' · ');
  return `<div class="item ${t.done ? 'done' : ''}">
    <button class="check ${t.done ? 'on' : ''}" data-a="toggleTask" data-id="${t.id}" title="Done">${t.done ? '✓' : ''}</button>
    <div class="grow"><div>${h(t.title)}</div><div class="muted small">${h(meta)}</div></div>
    <button class="icon" data-a="editTask" data-id="${t.id}" title="Edit">✎</button>
    <button class="icon" data-a="deleteTask" data-id="${t.id}" title="Delete">🗑</button>
  </div>`;
}
function heatStrip(list) {
  const today = D.startOfDay();
  return `<div class="heat">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = D.addDays(today, i), ds = list.filter((x) => D.startOfDay(x.due) === d), load = ds.reduce((s, x) => s + D.KINDS[x.kind][2], 0);
    const lvl = load <= 0 ? 0 : load <= 2 ? 1 : load <= 4 ? 2 : 3;
    return `<div class="heat-day l${lvl}" title="${h(ds.map((x) => x.title).join(', '))}"><small>${i === 0 ? 'Today' : new Date(d).toLocaleDateString('en-IN', { weekday: 'short' })}</small><b>${new Date(d).getDate()}</b><span>${ds.map((x) => D.KINDS[x.kind][1]).join('') || '–'}</span></div>`;
  }).join('')}</div>`;
}
function deadlineRow(d) {
  const n = Math.round((D.startOfDay(d.due) - D.startOfDay()) / D.DAY);
  return `<div class="item">
    ${d.task ? `<button class="check" data-a="toggleTask" data-id="${d.task.id}"></button>` : '<span class="emoji">🏢</span>'}
    <div class="grow"><div>${h(d.title)}</div><div class="muted small">${D.KINDS[d.kind][1]} ${D.KINDS[d.kind][0]} · ${h(D.dueLabel(d.due, d.hasTime))}</div></div>
    <span class="pill ${n <= 1 ? 'red' : n <= 3 ? 'amber' : ''}">${D.daysLeft(d)}</span>
  </div>`;
}

// ---------------------------------------------------------------- views
const VIEWS = {
  today() {
    const doc = st.doc, today = D.startOfDay(), end = D.addDays(today, 1);
    const hr = new Date().getHours();
    const greet = hr < 5 ? 'Up late' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    const due = doc.tasks.filter((t) => !t.done && t.due && t.due < end).sort((a, b) => a.due - b.due);
    const chases = D.dueChases(doc);
    const cls = D.classesOn(doc, today);
    const dl = D.deadlines(doc);
    return `
    ${tickerHtml(doc)}
    <header class="head"><div><h2>${greet}, ${h(doc.userName || 'Mooonlight')}</h2><p class="muted small">${h(statLine(doc))}</p></div></header>
    ${todayTop(doc)}
    ${doc.focusRun ? focusTodayCard(doc) : ''}
    <div class="grid2">
      <section class="card"><h3>Due today & overdue <span class="muted">${due.length}</span></h3>
        ${due.length ? due.map(taskRow).join('') : '<p class="muted">Nothing due 🎉</p>'}</section>
      <section class="card"><h3>Chase today <span class="muted">${chases.length}</span></h3>
        ${chases.length ? chases.map((c) => `<div class="item clickable" data-a="openCompany" data-id="${c.id}"><div class="grow"><div>${h(c.name)}</div><div class="muted small">${h(D.stage(c.stage).short)}${c.attempts ? ` · ${c.attempts} unanswered` : ''}</div></div><span class="pill ${c.chT && c.next <= Date.now() ? 'red' : ''}">${c.chT ? h(D.fmtTime(c.next)) : c.next < today ? 'overdue' : 'today'}</span></div>`).join('') : '<p class="muted">Nobody to chase today.</p>'}</section>
      <section class="card"><h3>Classes today</h3>
        ${cls.length ? cls.map((c) => {
          const k = D.classKey(c), a = doc.attendance[k], started = D.classStart(c) <= Date.now();
          return `<div class="item"><div class="grow"><div>${h(c.c)}</div><div class="muted small">${D.fmtMinutes(c.s)}–${D.fmtMinutes(c.e)}${c.room ? ' · ' + h(c.room) : ''}</div></div>
            ${Object.entries(D.ATT).map(([key, [lab, em]]) => `<button class="mini ${a === key ? 'on' : ''}" ${started ? '' : 'disabled title="Can be marked once it starts"'} data-a="mark" data-k="${h(k)}" data-v="${key}" title="${lab}">${em}</button>`).join('')}</div>`;
        }).join('') : '<p class="muted">No classes today.</p>'}</section>
      <section class="card"><h3>Deadline radar <a href="#/deadlines" class="link small">All →</a></h3>${heatStrip(dl)}${dl.slice(0, 3).map(deadlineRow).join('') || '<p class="muted">Nothing coming up.</p>'}</section>
    </div>`;
  },

  tasks() {
    const doc = st.doc, f = st.ui.taskFilter || 'open', today = D.startOfDay(), end = D.addDays(today, 1);
    const open = doc.tasks.filter((t) => !t.done);
    // v6.0: the template's urgency boxes — 01 Overdue · 02 Today · 03 This week · 04 Later (same rule as the phone)
    const b = L.buckets(open, today);
    const groups = f === 'done' ? [['Done', doc.tasks.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 100), 'pine']]
      : [['Overdue', b.overdue, 'red'], ['Today', b.today, 'amber'], ['This week', b.week, 'sky'], ['Later', b.later, 'pine']];
    return `
    <header class="head"><h2>Tasks</h2><div class="seg">${['open', 'done'].map((k) => `<button class="${f === k ? 'on' : ''}" data-a="taskFilter" data-v="${k}">${k === 'open' ? `Open ${open.length}` : 'Done'}</button>`).join('')}</div></header>
    <section class="card">
      <form id="taskForm" class="row gap wrap">
        <input name="title" placeholder="New task" required class="grow">
        <select name="cat" id="taskCat">${Object.entries(D.CATEGORIES).map(([k, [l, e]]) => `<option value="${k}" ${st.ui.tcat === k ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select>
        ${tagSelect(st.ui.tcat || 'PC', null)}
        <input type="date" name="date"><input type="time" name="time">
        <select name="rep"><option value="">Doesn’t repeat</option>${[1, 2, 3, 7, 14, 30].map((n) => `<option value="${n}">Every ${n === 1 ? 'day' : n + ' days'}</option>`).join('')}</select>
        <button class="primary">Add</button>
      </form>
    </section>
    ${groups.filter(([, l]) => l.length).map(([g, l, tone], i) => L.nsec(tone, i + 1, g, l.map(taskRow).join(''), l.length)).join('') || '<section class="card"><p class="muted">All clear 🎉</p></section>'}`;
  },

  // v5.9: College admin / My prep — the PC tasks tagged ADMIN or PREP, same tasks as the phone's Career pills
  admin() { return tagPage('ADMIN', 'College admin', 'Placement committee to-dos: meetings, tracker sheets, room bookings.'); },
  prep() { return tagPage('PREP', 'My prep', 'Your own placement prep: GDs, guesstimates, resume, mocks.'); },

  pc() {
    const doc = st.doc, chase = D.dueChases(doc), sel = st.ui.picked || new Set(), selecting = !!st.ui.selecting;
    const active = doc.companies.filter((c) => !D.stage(c.stage).closed);
    const monday = (() => { const d = new Date(D.startOfDay()); do d.setDate(d.getDate() + 1); while (d.getDay() !== 1); return d.getTime(); })();
    return `
    <header class="head"><h2>Career · PC</h2><button class="primary" data-a="addCompany">+ Company</button></header>
    ${(() => { // v6.0: the template's four tiles — Active · Chase · Process this week · Offers
      const proc = L.processesThisWeek(doc.companies), won = doc.companies.filter((c) => c.stage === 'SELECTED');
      return `<div class="ptiles four">${L.ltile('Active', String(active.length), 'companies')}${L.ltile('Chase', String(chase.length), 'today', chase.length ? ['!', 'red'] : null)}${L.ltile('Process', String(proc.length), 'this week')}${L.ltile('Offers', String(won.length), won[0] ? won[0].name : 'selected', won.length ? ['WIN', 'mint'] : null)}</div>`;
    })()}
    <section class="card"><h3>Chase now <span class="muted">${chase.length}</span>
      ${chase.length ? `<span class="row gap">${selecting ? `<button data-a="pickAll">${sel.size === chase.length ? 'None' : 'All'}</button>` : ''}<button data-a="selecting">${selecting ? 'Cancel' : 'Select'}</button></span>` : ''}</h3>
      ${chase.map((c) => `<div class="item clickable" data-a="${selecting ? 'pick' : 'openCompany'}" data-id="${c.id}">
          ${selecting ? `<input type="checkbox" ${sel.has(c.id) ? 'checked' : ''} tabindex="-1">` : ''}
          <div class="grow"><div>${h(c.name)}</div><div class="muted small">${h(D.stage(c.stage).short)} · ${c.chT ? h(D.dueLabel(c.next, true)) : h(D.dayLabel(c.next))}${c.attempts ? ` · ${c.attempts} unanswered` : ''}</div></div></div>`).join('') || '<p class="muted">Nobody to chase today 🎉</p>'}
      ${selecting ? `<div class="row gap sticky"><span class="grow">${sel.size ? `Move ${sel.size} to…` : 'Tick the companies to move'}</span>
        <button ${sel.size ? '' : 'disabled'} data-a="moveChases" data-v="${D.addDays(D.startOfDay(), 1)}">Tomorrow</button>
        <button ${sel.size ? '' : 'disabled'} data-a="moveChases" data-v="${monday}">Next week · Mon ${new Date(monday).getDate()}</button></div>` : ''}
    </section>
    ${D.STAGES.filter((s) => doc.companies.some((c) => c.stage === s.k)).map((s, i) => { const l = doc.companies.filter((c) => c.stage === s.k); return l.length ? L.nsec(STAGE_TONE[s.k], i + 1, s.short, `${l.sort((a, b) => (a.next || 9e15) - (b.next || 9e15)).map((c) => `<div class="item clickable" data-a="openCompany" data-id="${c.id}"><div class="grow"><div>${h(c.name)}</div><div class="muted small">${[c.next ? 'Next chase ' + D.dueLabel(c.next, c.chT) : null, c.pdate ? '🏢 Process ' + D.dueLabel(c.pdate, c.ptime) : null, c.last ? 'Last contact ' + D.ago(c.last) : null].filter(Boolean).map(h).join(' · ')}</div></div></div>`).join('')}`, l.length) : ''; }).join('')}
    <p class="muted small">${active.length} active companies.</p>`;
  },

  deadlines() {
    const all = D.deadlines(st.doc), today = D.startOfDay(), weekEnd = D.addDays(today, 7);
    const over = all.filter((d) => d.task && (d.hasTime ? d.due < Date.now() : d.due < today));
    const rest = all.filter((d) => !over.includes(d));
    const sec = (t, l) => l.length ? `<section class="card"><h3>${t} <span class="muted">${l.length}</span></h3>${l.map(deadlineRow).join('')}</section>` : '';
    return `
    <header class="head"><h2>Deadline radar</h2></header>
    <section class="card"><h3>Next 7 days</h3>${heatStrip(all)}<p class="muted small">Colour = how heavy the day is: exams and process days count most.</p></section>
    <section class="card"><form id="deadlineForm" class="row gap wrap">
      <select name="kind">${['ASSIGNMENT', 'QUIZ', 'EXAM', 'PRESENTATION', 'OTHER'].map((k) => `<option value="${k}">${D.KINDS[k][1]} ${D.KINDS[k][0]}</option>`).join('')}</select>
      <input name="what" placeholder="For what? e.g. CEG, FM case write-up" required class="grow">
      <input type="date" name="date" required value="${D.isoDate(D.addDays(today, 1))}"><input type="time" name="time">
      <button class="primary">+ Deadline</button></form></section>
    ${sec('⚠️ Overdue', over)}${sec('This week', rest.filter((d) => d.due < weekEnd))}${sec('Later', rest.filter((d) => d.due >= weekEnd))}
    ${all.length ? '' : '<section class="card"><p class="muted">No assignments, quizzes, exams or process dates coming up.</p></section>'}
    <p class="muted small">Any task whose title says quiz, exam, test, viva, assignment, submission, report, project, presentation or deadline shows up here, with company process dates.</p>`;
  },

  bookmarks() {
    const doc = st.doc, q = (st.ui.bq || '').toLowerCase(), tf = st.ui.btag || 'all';
    const list = doc.bookmarks.filter((b) => (!q || [b.t, b.n, b.u, ...(b.tags || [])].some((x) => (x || '').toLowerCase().includes(q.replace(/^#/, ''))))
      && (tf === 'all' || (tf === 'unread' ? !b.r : (b.tags || []).includes(tf))))
      .sort((a, b) => (a.r ? 1 : 0) - (b.r ? 1 : 0) || b.a - a.a);
    const unread = doc.bookmarks.filter((b) => !b.r).length;
    return `
    <header class="head"><h2>Bookmarks</h2><button class="primary" data-a="addBookmark">+ Bookmark</button></header>
    <section class="card">
      <input id="bq" placeholder="Search titles, notes, links, #tags" value="${h(st.ui.bq || '')}" class="wide">
      <div class="chips">
        <button class="chipb ${tf === 'all' ? 'on' : ''}" data-a="btag" data-v="all">All ${doc.bookmarks.length}</button>
        <button class="chipb ${tf === 'unread' ? 'on' : ''}" data-a="btag" data-v="unread">To read ${unread}</button>
        ${doc.bookmarkTags.map((t) => `<button class="chipb ${tf === t ? 'on' : ''}" data-a="btag" data-v="${h(t)}">#${h(t)} ${doc.bookmarks.filter((b) => (b.tags || []).includes(t)).length}</button>`).join('')}
        <button class="chipb ghost" data-a="editTags">Edit tags</button>
      </div>
    </section>
    <section class="cards">${list.map((b) => {
      const [kl, ke] = D.linkKind(b.u);
      return `<article class="card bm ${b.r ? 'read' : ''}">
        <div class="row gap"><span class="emoji">${ke}</span><div class="grow">
          ${b.u ? `<a href="${h(b.u)}" target="_blank" rel="noopener noreferrer" data-a="openLink" data-id="${b.id}"><b>${h(b.t || b.n?.slice(0, 80) || D.hostOf(b.u))}</b></a>` : `<b>${h(b.t || b.n?.slice(0, 80) || 'Note')}</b>`}
          <div class="muted small">${h([kl, b.u ? D.hostOf(b.u) : null, D.ago(b.a), b.r ? 'read' : null].filter(Boolean).join(' · '))}</div></div>
          <button class="icon" data-a="editBookmark" data-id="${b.id}">✎</button></div>
        ${b.n && b.t ? `<p class="note">“${h(b.n)}”</p>` : ''}
        <div class="chips">${(b.tags || []).map((t) => chip('#' + t, 'tag')).join('')}</div>
      </article>`;
    }).join('') || '<section class="card"><p class="muted">Nothing here yet.</p></section>'}</section>`;
  },

  notes() {
    const list = [...st.doc.notes].sort((a, b) => b.time - a.time);
    return `
    <header class="head"><h2>Notes</h2></header>
    <section class="card"><form id="noteForm"><textarea name="text" rows="3" placeholder="Write a note…" required class="wide"></textarea><div class="row gap"><select name="tag"><option value="">No subject</option>${D.subjects(st.doc).map(([c]) => `<option value="course:${h(c)}">📚 ${h(c)}</option>`).join('')}</select><span class="grow"></span><button class="primary">Save</button></div></form></section>
    ${list.map((n) => `<section class="card"><div class="row gap"><div class="grow pre">${h(n.text)}</div>
      <button class="icon" data-a="editNote" data-id="${n.id}">✎</button><button class="icon" data-a="deleteNote" data-id="${n.id}">🗑</button></div>
      <div class="muted small">${h(D.dueLabel(n.time, true))}${n.tag ? ' · ' + h(D.tagLabel(st.doc, n.tag) || n.tag) : ''}</div></section>`).join('')}`;
  },

  money() {
    const doc = st.doc, now = new Date(), mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const month = doc.expenses.filter((e) => e.time >= mStart);
    const total = month.reduce((s, e) => s + D.myShare(e), 0);
    const byCat = {}; for (const e of month) byCat[e.cat] = (byCat[e.cat] || 0) + D.myShare(e);
    const top = Math.max(1, ...Object.values(byCat));
    const recent = [...doc.expenses].sort((a, b) => b.time - a.time).slice(0, 60);
    const cats = [...new Set([...D.EXPENSE_CATEGORIES, ...(doc.customCats || []).map((c) => c.n)])];
    return `
    <header class="head"><h2>Money</h2><div class="big">${D.rupees(total)} <span class="muted small">this month</span></div></header>
    <section class="card"><form id="expForm" class="row gap wrap">
      <input name="amount" type="number" step="0.01" min="0" placeholder="₹" required style="width:110px">
      <input name="what" placeholder="What for?" required class="grow">
      <select name="cat">${cats.map((c) => `<option>${h(c)}</option>`).join('')}</select>
      <select name="src">${Object.entries(D.ACCOUNTS).map(([k, l]) => `<option value="${k}" ${doc.lastSource === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <input type="date" name="date" value="${D.isoDate(Date.now())}">
      <button class="primary">Add</button></form></section>
    <section class="card"><h3>This month by category</h3>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bar"><span>${h(c)}</span><div><i style="width:${(v / top) * 100}%"></i></div><b>${D.rupees(v)}</b></div>`).join('') || '<p class="muted">Nothing spent this month.</p>'}</section>
    <section class="card"><h3>Recent</h3>${recent.map((e) => `<div class="item"><div class="grow"><div>${h(e.what || e.cat)}</div><div class="muted small">${h([e.cat, D.ACCOUNTS[e.src] || e.src, D.dueLabel(e.time, true)].join(' · '))}${(e.splits || []).length ? ' · split' : ''}</div></div><b>${D.rupees(e.amount)}</b><button class="icon" data-a="deleteExpense" data-id="${e.id}">🗑</button></div>`).join('')}</section>`;
  },

  journal() {
    const doc = st.doc, day = st.ui.jday || D.startOfDay(), s = D.daySummary(doc, day);
    const entries = doc.journal.filter((j) => D.startOfDay(j.t) === day).sort((a, b) => a.t - b.t);
    const lines = [
      '⏱ ' + (s.tracked ? `Tracked ${D.fmtSpan(s.tracked)} — ` + s.projects.slice(0, 3).map(([n, ms]) => `${n} ${D.fmtSpan(ms)}`).join(', ') : 'Nothing tracked'),
      s.classes ? `🎓 Classes: ${s.attended} of ${s.classes} attended` + ([s.missed ? `${s.missed} missed` : '', s.unmarked ? `${s.unmarked} unmarked` : ''].filter(Boolean).join(', ').replace(/^(.+)$/, ' ($1)')) : null,
      '📞 Calls: ' + (s.calls ? `${s.calls} made · ${s.connected} connected` : 'none'),
      '💸 Spent ' + (s.spent ? D.rupees(s.spent) : 'nothing logged'),
      s.done ? `✅ ${s.done} task${s.done === 1 ? '' : 's'} done` : null,
      s.dueTomorrow.length ? '📡 Due tomorrow: ' + s.dueTomorrow.map((d) => d.title).join(', ') : null,
    ].filter(Boolean);
    return `
    <header class="head"><div><h2>Your day</h2><p class="muted">${h(D.dayLabel(day))} · ${h(D.fmtDate(day))}</p></div>
      <div class="row gap"><button data-a="jday" data-v="-1">‹</button><button data-a="jday" data-v="1" ${day >= D.startOfDay() ? 'disabled' : ''}>›</button></div></header>
    <section class="card"><h3>The day in numbers</h3>${lines.map((l) => `<p>${h(l)}</p>`).join('')}</section>
    <section class="card"><h3>In your own words</h3>
      <form id="jotForm"><textarea name="text" rows="4" placeholder="Today I…" required class="wide"></textarea><div class="row"><span class="grow muted small">Voice notes are recorded on the phone (from the 9:30 PM summary).</span><button class="primary">Save</button></div></form>
      ${entries.map((j) => `<div class="item"><span class="emoji">${j.a ? '🎙' : '✍️'}</span><div class="grow">${j.x ? `<div class="pre">${h(j.x)}</div>` : ''}<div class="muted small">${h(D.fmtTime(j.t))}${j.a ? ` · voice note ${Math.floor((j.d || 0) / 60000)}:${String(Math.floor(((j.d || 0) % 60000) / 1000)).padStart(2, '0')} (play it on the phone)` : ''}</div></div><button class="icon" data-a="deleteJot" data-id="${j.id}">🗑</button></div>`).join('')}
    </section>`;
  },
};

// ---------------------------------------------------------------- modals
const dateVal = (t) => (t ? D.isoDate(t) : '');
const timeVal = (t, has) => { if (!t || !has) return ''; const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function whenFrom(date, time) {
  if (!date) return { due: undefined, hasTime: false };
  const [hh, mm] = (time || '09:00').split(':').map(Number);
  return { due: D.at(D.parseIso(date), hh * 60 + mm), hasTime: !!time };
}

function editTask(t) {
  modal('Edit task', `
    <label>Title<input name="title" value="${h(t.title)}" required></label>
    <label>Category<select name="cat">${Object.entries(D.CATEGORIES).map(([k, [l, e]]) => `<option value="${k}" ${t.cat === k ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select></label>
    ${['PC', 'CURRICULUM'].map((c) => D.tagOptions(st.doc, c).length ? `<label>${c === 'PC' ? 'PC tag (for PC tasks)' : 'Subject (for curriculum tasks)'}<select name="tag_${c}"><option value="">None</option>${D.tagOptions(st.doc, c).map(([v, l]) => `<option value="${h(v)}" ${t.tag === v ? 'selected' : ''}>${h(l)}</option>`).join('')}</select></label>` : '').join('')}
    <div class="row gap"><label class="grow">Date<input type="date" name="date" value="${dateVal(t.due)}"></label><label class="grow">Time<input type="time" name="time" value="${timeVal(t.due, t.hasTime)}"></label></div>
    <label>Repeat<select name="rep"><option value="">Doesn’t repeat</option>${[1, 2, 3, 7, 14, 30].map((n) => `<option value="${n}" ${t.rep === n ? 'selected' : ''}>Every ${n === 1 ? 'day' : n + ' days'}</option>`).join('')}${t.rep && ![1, 2, 3, 7, 14, 30].includes(t.rep) ? `<option value="${t.rep}" selected>Every ${t.rep} days</option>` : ''}</select></label>`,
  (f) => {
    const w = whenFrom(f.get('date'), f.get('time')); t.title = String(f.get('title')).trim(); t.cat = f.get('cat');
    if (w.due) { t.due = w.due; t.hasTime = w.hasTime; } else { delete t.due; t.hasTime = false; }
    const tag = String(f.get('tag_' + t.cat) || ''); if (tag && D.tagFits(t.cat, tag)) t.tag = tag; else delete t.tag;
    const rep = Number(f.get('rep')) || null; if (rep) { t.rep = rep; if (!t.due) t.due = D.at(D.startOfDay(), 9 * 60); } else delete t.rep;
  });
}

function openCompany(c) {
  const s = D.stage(c.stage), people = (c.pocs || []).map((p) => p.n).filter(Boolean);
  const log = [...(c.log || [])].reverse().slice(0, 40);
  $('#modal').innerHTML = `<div class="backdrop" data-a="closeModal"></div><div class="dialog wide-d" role="dialog" aria-modal="true">
    ${L.companyHero(c)}
    ${L.nsec('rose', 1, 'Stage', `${L.stageStrip(c.stage)}
    <div class="row gap wrap" style="margin-top:8px">
      <label>Stage<select id="stageSel">${D.STAGES.map((x) => `<option value="${x.k}" ${x.k === c.stage ? 'selected' : ''}>${h(x.label)}</option>`).join('')}</select></label>
      <label>Process date<input type="date" id="pdate" value="${dateVal(c.pdate)}"></label><label>Time<input type="time" id="ptime" value="${timeVal(c.pdate, c.ptime)}"></label>
      <button type="button" data-a="saveCompanyMeta" data-id="${c.id}">Save</button>
    </div>`, s.short)}
    ${L.nsec('sky', 2, 'People (POCs)', `${(c.pocs || []).map((p, i) => `<div class="item"><div class="grow"><b>${h(p.n || '(no name)')}</b>${p.r ? ` <span class="muted small">${h(p.r)}</span>` : ''}<div class="muted small">${[p.p ? `<a href="tel:${h(p.p.replace(/[^\d+]/g, ''))}">${h(p.p)}</a>` : '', p.e ? `<a href="mailto:${h(p.e)}">${h(p.e)}</a>` : '', p.x ? h(p.x) : ''].filter(Boolean).join(' · ')}</div></div>
      <button type="button" class="icon" data-a="pocEdit" data-id="${c.id}" data-i="${i}">✎</button></div>`).join('') || '<p class="muted small">No contacts yet.</p>'}
    ${(c.pocs || []).some((p) => p.p || p.e) ? `<button type="button" data-a="pocVcf" data-id="${c.id}">Save contact card (.vcf)</button>` : ''}`, (c.pocs || []).length, `<button type="button" class="link" data-a="pocEdit" data-id="${c.id}" data-i="-1">+ Add</button>`)}
    ${L.nsec('sky', 3, 'Log a call / update', `<form id="outcomeForm">
      <div class="chips">${D.OUTCOMES.map((o, i) => `<label class="chipb"><input type="radio" name="kind" value="${o.k}" ${i === 0 ? 'checked' : ''}> ${o.label}</label>`).join('')}</div>
      <div class="row gap wrap">
        <input name="note" placeholder="Note (optional)" class="grow">
        ${people.length ? `<select name="who"><option value="">From…</option>${people.map((p) => `<option>${h(p)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="row gap wrap"><span class="muted small">Next chase</span>
        <select name="nextQuick"><option value="120">In 2 hours</option><option value="d1" selected>Tomorrow</option><option value="d2">In 2 days</option><option value="d${s.days || 3}">Stage rhythm (${s.days || 3}d)</option><option value="custom">Pick…</option><option value="none">None</option></select>
        <input type="date" name="ndate"><input type="time" name="ntime">
      </div>
      <div class="row gap"><button type="button" data-a="noReply" data-id="${c.id}">No reply (back off)</button><span class="grow"></span><button class="primary">Log it</button></div>
    </form>`, c.next ? 'next ' + D.dueLabel(c.next, c.chT) : '')}
    ${(() => { const open = st.doc.tasks.filter((t) => t.tag === 'co:' + c.id && !t.done);
      return L.nsec('amber', 4, `Tasks for ${c.name}`, `${open.map((t) => `<div class="item"><button type="button" class="check" data-a="toggleTask" data-id="${t.id}"></button><div class="grow">${h(t.title)}${t.due ? ` <span class="muted small">${h(D.dueLabel(t.due, t.hasTime))}</span>` : ''}</div></div>`).join('')}
    <form id="coTask" class="row gap" data-co="${c.id}"><input name="title" placeholder="Add a task for ${h(c.name)}" class="grow" required><input type="date" name="date"><button>Add</button></form>`, open.length); })()}
    ${L.nsec('pine', 5, 'Log', `<div class="log">${log.map((e) => `<div><span class="muted small">${h(D.dueLabel(e.t, true))}</span> ${h(e.x)}${e.w ? ` <span class="muted small">· from ${h(e.w)}</span>` : ''}</div>`).join('')}</div>`, (c.log || []).length)}
    <div class="row"><button type="button" class="ghost danger" data-a="deleteCompany" data-id="${c.id}">Delete company</button></div>
  </div>`;
  $('#outcomeForm').onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target), q = f.get('nextQuick');
    let next = null, hasTime = false;
    if (q === '120') { next = Date.now() + 2 * 3600000; hasTime = true; }
    else if (q && q.startsWith('d')) next = D.chaseAt(Number(q.slice(1)));
    else if (q === 'custom' && f.get('ndate')) { const w = whenFrom(f.get('ndate'), f.get('ntime')); next = w.due; hasTime = w.hasTime; }
    D.logOutcome(c, f.get('kind'), f.get('note') || '', next, hasTime, f.get('who') || '');
    toast(`${D.OUTCOMES.find((o) => o.k === f.get('kind')).label} logged · ${c.name}`);
    closeModal(); changed();
  };
}

function bookmarkDialog(b) {
  const doc = st.doc, tags = new Set(b ? b.tags || [] : []);
  modal(b ? 'Edit bookmark' : 'Save bookmark', `
    <label>Link (optional)<input name="u" value="${h(b?.u || '')}" placeholder="https://…"></label>
    <label>Title<input name="t" value="${h(b?.t || '')}"></label>
    <label>Your note — why save it?<textarea name="n" rows="3">${h(b?.n || '')}</textarea></label>
    <div>Tags</div><div class="chips">${doc.bookmarkTags.map((t) => `<label class="chipb"><input type="checkbox" name="tag" value="${h(t)}" ${tags.has(t) ? 'checked' : ''}> #${h(t)}</label>`).join('')}</div>
    <label>New tag<input name="newTag" placeholder="e.g. Case prep"></label>
    ${b ? `<label class="row gap"><input type="checkbox" name="read" ${b.r ? 'checked' : ''}> Read</label>` : ''}`,
  (f) => {
    const url = D.extractUrl(String(f.get('u'))) || String(f.get('u')).trim();
    const t = [...f.getAll('tag').map(String)];
    const nt = D.addTag(doc, String(f.get('newTag') || '')); if (nt && !t.includes(nt)) t.push(nt);
    if (!url && !String(f.get('t')).trim() && !String(f.get('n')).trim()) return false;
    if (b) Object.assign(b, { u: url, t: String(f.get('t')).trim(), n: String(f.get('n')).trim(), tags: t, r: !!f.get('read') });
    else doc.bookmarks.push({ id: D.newId(doc), u: url, t: String(f.get('t')).trim(), n: String(f.get('n')).trim(), tags: t, a: Date.now(), r: false });
  }, b ? `<button type="button" class="ghost danger" data-a="deleteBookmark" data-id="${b.id}">Delete</button>` : '');
}

function tagsDialog() {
  const doc = st.doc;
  $('#modal').innerHTML = `<div class="backdrop" data-a="closeModal"></div><div class="dialog" role="dialog" aria-modal="true"><h3>Tags</h3>
    ${doc.bookmarkTags.map((t, i) => `<div class="row gap item"><input value="${h(t)}" id="tag${i}" class="grow"><span class="muted small">${doc.bookmarks.filter((b) => (b.tags || []).includes(t)).length}</span>
      <button data-a="renameTag" data-i="${i}">Rename</button><button class="ghost danger" data-a="deleteTag" data-i="${i}">Delete</button></div>`).join('')}
    <div class="row gap"><input id="newTagName" placeholder="New tag" class="grow"><button data-a="newTag">+ Add</button></div>
    <div class="row end"><button data-a="closeModal" class="primary">Done</button></div></div>`;
}

function tokenDialog() {
  modal('New GitHub token', `<p class="muted small">Regenerate it on GitHub (Settings → Developer settings → Fine-grained tokens → Regenerate), then paste it here. Use it on your phone too.</p>
    <label>Token<input name="token" type="password" placeholder="github_pat_…" required></label>`,
  (f) => {
    const token = String(f.get('token')).trim();
    if (!token.startsWith('github_pat_')) return false;
    st.token = token;
    S.seal(token, st.pass, st.salt).then((sealed) => { const cfg = JSON.parse(ls.get(CFG)); cfg.token = sealed; ls.set(CFG, JSON.stringify(cfg)); sync(); });
  });
}

// ---------------------------------------------------------------- quick add (Today)
function quickAdd(text, kind) {
  const doc = st.doc, s = text.trim(); if (!s) return;
  const url = D.extractUrl(s);
  const money = s.match(/^(?:₹|rs\.?\s*|inr\s*)?(\d+(?:\.\d+)?)\s+(.+)$/i);
  const k = kind !== 'auto' ? kind : url ? 'bookmark' : money ? 'expense' : 'task';
  if (k === 'bookmark') { doc.bookmarks.push({ id: D.newId(doc), u: url || '', t: '', n: s.replace(url || '', '').trim(), tags: [], a: Date.now(), r: false }); toast('🔖 Saved to Bookmarks'); }
  else if (k === 'expense') {
    const m = money || s.match(/(\d+(?:\.\d+)?)/); if (!m) return toast('Start with the amount, e.g. “120 lunch”');
    const what = (money ? money[2] : s.replace(m[1], '')).trim();
    const cat = /\b(food|lunch|dinner|breakfast|chai|tea|coffee|zomato|swiggy|snack|maggi)\b/i.test(what) ? 'Food' : /\b(auto|uber|ola|rapido|cab|bus|metro|train|flight|toto)\b/i.test(what) ? 'Travel' : 'Other';
    D.addExpense(doc, Number(m[1]), what, cat, Date.now(), doc.lastSource || 'SBI'); toast(`💸 ${D.rupees(Number(m[1]))} · ${cat}`);
  } else if (k === 'note') { doc.notes.push({ id: D.newId(doc), text: s, time: Date.now() }); toast('📝 Note saved'); }
  else { D.addTask(doc, s, /\b(call|chase|hr|jd|company|placement)\b/i.test(s) ? 'PC' : 'NON_CURRICULAR', D.at(D.startOfDay(), 23 * 60 + 59), false); toast('✅ Task added for today'); }
  changed();
}

// ---------------------------------------------------------------- events
document.addEventListener('submit', (e) => {
  const f = e.target, doc = st.doc; if (!doc) return;
  const fd = new FormData(f);
  const handlers = {
    quickForm() { quickAdd(String(fd.get('q')), String(fd.get('kind'))); },
    tagTaskForm() {   // v5.9: a PC task tagged College admin / My prep
      const w = whenFrom(fd.get('date'), fd.get('time')), tag = String(fd.get('tag'));
      const t = D.addTask(doc, String(fd.get('title')), 'PC', w.due, w.hasTime); if (D.tagFits('PC', tag)) t.tag = tag;
      changed();
    },
    taskForm() {
      const w = whenFrom(fd.get('date'), fd.get('time')), cat = String(fd.get('cat')), rep = Number(fd.get('rep')) || null;
      const t = D.addTask(doc, String(fd.get('title')), cat, w.due ?? (rep ? D.at(D.startOfDay(), 9 * 60) : undefined), w.hasTime);
      const tag = String(fd.get('tag') || ''); if (tag && D.tagFits(cat, tag)) t.tag = tag;
      if (rep) t.rep = rep;
      changed();
    },
    deadlineForm() {
      const kind = String(fd.get('kind')), what = String(fd.get('what')).trim(), w = whenFrom(fd.get('date'), fd.get('time'));
      const title = D.kindOf(what) === kind ? what : `${D.KINDS[kind][0]}: ${what}`;
      D.addTask(doc, title, 'CURRICULUM', w.due, w.hasTime); toast(`📡 ${title} added`); changed();
    },
    noteForm() { const n = { id: D.newId(doc), text: String(fd.get('text')).trim(), time: Date.now() }; if (fd.get('tag')) n.tag = String(fd.get('tag')); doc.notes.push(n); changed(); },
    coTask() {
      const co = Number(f.dataset.co), w = whenFrom(fd.get('date'), '');
      const t = D.addTask(doc, String(fd.get('title')), 'PC', w.due, false); t.tag = 'co:' + co;
      changed(); const c = D.company(doc, co); if (c) openCompany(c);
    },
    expForm() { const d = D.parseIso(String(fd.get('date'))); const isToday = d === D.startOfDay(); D.addExpense(doc, Number(fd.get('amount')), String(fd.get('what')), String(fd.get('cat')), isToday ? Date.now() : D.at(d, 12 * 60), String(fd.get('src'))); changed(); },
    jotForm() { const day = st.ui.jday || D.startOfDay(); const t = day === D.startOfDay() ? Date.now() : D.at(day, 21 * 60); doc.journal.push({ id: D.newId(doc), t, x: String(fd.get('text')).trim(), d: 0 }); changed(); },
  };
  if (registry.forms[f.id]) { e.preventDefault(); registry.forms[f.id](fd, f); }
  else if (handlers[f.id]) { e.preventDefault(); handlers[f.id](); }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'bq') { st.ui.bq = e.target.value; const pos = e.target.selectionStart; render(); const el = $('#bq'); el.focus(); el.setSelectionRange(pos, pos); }
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a, doc = st.doc, id = Number(el.dataset.id);
  const find = (list) => doc[list].find((x) => x.id === id);
  const acts = {
    closeModal, syncNow: sync, lock, logout, newToken: tokenDialog,
    exitDemo() { Object.assign(st, { demo: false, doc: null }); ls.get(CFG) ? unlockView() : loginView(); },
    toggleTask() { const t = find('tasks'); if (t) { D.toggleTask(doc, t); if (t.done) toast(`✓ ${t.title}`, () => D.toggleTask(doc, t)); changed(); } },
    editTask() { const t = find('tasks'); if (t) editTask(t); },
    deleteTask() { const t = find('tasks'); if (!t) return; doc.tasks = doc.tasks.filter((x) => x !== t); toast('Task deleted', () => doc.tasks.push(t)); changed(); },
    taskFilter() { st.ui.taskFilter = el.dataset.v; render(); },
    mark() {
      const k = el.dataset.k, v = el.dataset.v;
      if (doc.attendance[k] === v) delete doc.attendance[k]; else doc.attendance[k] = v; changed();
    },
    openCompany() { const c = find('companies'); if (c) openCompany(c); },
    addCompany() { modal('Add company', '<label>Company name<input name="name" required></label>', (f) => { const c = D.addCompany(doc, String(f.get('name'))); setTimeout(() => openCompany(c), 50); }); },
    noReply() { const c = find('companies'); if (c) { D.logNoReply(c); toast(`No reply · ${c.name} — next try ${D.dayLabel(c.next)}`); closeModal(); changed(); } },
    saveCompanyMeta() {
      const c = find('companies'); if (!c) return;
      const sv = $('#stageSel').value; if (sv !== c.stage) D.setStage(c, sv);
      const pd = $('#pdate').value, pt = $('#ptime').value;
      const w = whenFrom(pd, pt);
      if ((w.due || null) !== (c.pdate || null)) { if (w.due) { c.pdate = w.due; c.ptime = w.hasTime; c.log.push({ t: Date.now(), x: `Process date → ${D.dueLabel(w.due, w.hasTime)}` }); } else if (c.pdate) { delete c.pdate; c.ptime = false; c.log.push({ t: Date.now(), x: 'Process date cleared' }); } }
      closeModal(); changed();
    },
    deleteCompany() { const c = find('companies'); if (!c || !confirm(`Delete ${c.name} and its history?`)) return; doc.companies = doc.companies.filter((x) => x !== c); closeModal(); toast(`${c.name} deleted`, () => doc.companies.push(c)); changed(); },
    selecting() { st.ui.selecting = !st.ui.selecting; st.ui.picked = new Set(); render(); },
    pick() { const s = st.ui.picked || (st.ui.picked = new Set()); s.has(id) ? s.delete(id) : s.add(id); render(); },
    pickAll() { const ch = D.dueChases(doc); st.ui.picked = st.ui.picked?.size === ch.length ? new Set() : new Set(ch.map((c) => c.id)); render(); },
    moveChases() {
      const before = doc.companies.filter((c) => st.ui.picked.has(c.id)).map((c) => structuredClone(c));
      D.moveChases(doc, st.ui.picked, Number(el.dataset.v));
      const n = before.length; st.ui.selecting = false; st.ui.picked = new Set();
      toast(`${n} chase${n === 1 ? '' : 's'} moved`, () => before.forEach((b) => { const i = doc.companies.findIndex((c) => c.id === b.id); if (i >= 0) doc.companies[i] = b; }));
      changed();
    },
    pocEdit() {
      const c = find('companies'); if (!c) return; c.pocs ||= [];
      const i = Number(el.dataset.i), p = i >= 0 ? c.pocs[i] : { n: '', r: '', p: '', e: '', x: '' };
      modal(i >= 0 ? 'Edit contact' : `Add a contact at ${c.name}`, `<label>Name<input name="n" value="${h(p.n)}"></label><label>Role<input name="r" value="${h(p.r)}" placeholder="HR, Alumni…"></label>
        <div class="row gap"><label class="grow">Phone<input name="p" value="${h(p.p)}"></label><label class="grow">Email<input name="e" type="email" value="${h(p.e)}"></label></div><label>Note<input name="x" value="${h(p.x)}"></label>`,
      (f) => {
        const v = { n: String(f.get('n')).trim(), r: String(f.get('r')).trim(), p: String(f.get('p')).trim(), e: String(f.get('e')).trim(), x: String(f.get('x')).trim() };
        if (!v.n && !v.p && !v.e) return false;
        if (i >= 0) c.pocs[i] = v; else c.pocs.push(v);
        // the first contact is mirrored into contact / phone, like the phone app does
        c.contact = c.pocs[0].n; c.phone = c.pocs[0].p || c.pocs[0].e;
        setTimeout(() => openCompany(c), 30);
      }, i >= 0 ? `<button type="button" class="ghost danger" data-a="pocDel" data-id="${c.id}" data-i="${i}">Delete</button>` : '');
    },
    pocDel() { const c = find('companies'); if (!c) return; c.pocs.splice(Number(el.dataset.i), 1); c.contact = c.pocs[0]?.n || ''; c.phone = c.pocs[0] ? (c.pocs[0].p || c.pocs[0].e) : ''; closeModal(); changed(); openCompany(c); },
    pocVcf() {
      const c = find('companies'); if (!c) return;
      const esc = (s) => String(s || '').replace(/[\\;,]/g, (x) => '\\' + x).replace(/\n/g, '\\n');
      const tel = (p) => { const d = p.replace(/[^\d+]/g, ''); return /^\d{10}$/.test(d) ? '+91' + d : d; };
      const cards = (c.pocs || []).filter((p) => p.n || p.p || p.e).map((p) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(p.n || c.name)}`, `N:${esc(p.n || c.name)};;;;`, `ORG:${esc(c.name)}`,
        p.r ? `TITLE:${esc(p.r)}` : '', p.p && !p.p.includes('@') ? `TEL;TYPE=CELL:${tel(p.p)}` : '', p.e ? `EMAIL:${esc(p.e)}` : '', p.x ? `NOTE:${esc(p.x)}` : '', 'END:VCARD'].filter(Boolean).join('\r\n'));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([cards.join('\r\n') + '\r\n'], { type: 'text/vcard' })); a.download = `${c.name.replace(/[^\w ]+/g, '')}.vcf`;
      document.body.appendChild(a); a.click(); a.remove();
    },
    addBookmark() { bookmarkDialog(null); },
    editBookmark() { const b = find('bookmarks'); if (b) bookmarkDialog(b); },
    deleteBookmark() { const b = find('bookmarks'); if (!b) return; doc.bookmarks = doc.bookmarks.filter((x) => x !== b); closeModal(); toast('Bookmark deleted', () => doc.bookmarks.push(b)); changed(); },
    openLink() { const b = find('bookmarks'); if (b && !b.r) { b.r = true; setTimeout(changed, 100); } },
    btag() { st.ui.btag = el.dataset.v; render(); },
    editTags: tagsDialog,
    renameTag() { const i = Number(el.dataset.i), old = doc.bookmarkTags[i], v = $('#tag' + i).value; D.renameTag(doc, old, v); changed(); tagsDialog(); },
    deleteTag() { const i = Number(el.dataset.i), t = doc.bookmarkTags[i]; if (!confirm(`Delete #${t}? Bookmarks just lose the tag.`)) return; D.deleteTag(doc, t); changed(); tagsDialog(); },
    newTag() { D.addTag(doc, $('#newTagName').value); changed(); tagsDialog(); },
    editNote() { const n = find('notes'); if (n) modal('Edit note', `<textarea name="text" rows="6" class="wide" required>${h(n.text)}</textarea>`, (f) => { n.text = String(f.get('text')).trim(); }); },
    deleteNote() { const n = find('notes'); if (!n) return; doc.notes = doc.notes.filter((x) => x !== n); toast('Note deleted', () => doc.notes.push(n)); changed(); },
    deleteExpense() { const x = find('expenses'); if (!x) return; doc.expenses = doc.expenses.filter((y) => y !== x); toast('Expense deleted', () => doc.expenses.push(x)); changed(); },
    jday() { st.ui.jday = D.addDays(st.ui.jday || D.startOfDay(), Number(el.dataset.v)); render(); },
    deleteJot() { const j = find('journal'); if (!j) return; doc.journal = doc.journal.filter((x) => x !== j); toast('Deleted', () => doc.journal.push(j)); changed(); },
  };
  if (acts[a]) { if (el.tagName !== 'A' || a !== 'openLink') e.preventDefault(); acts[a](); }
  else if (registry.actions[a]) { if (el.tagName !== 'A' && el.type !== 'checkbox') e.preventDefault(); registry.actions[a](el, e); }
});
// the task form's tag list follows the category (company / admin / prep for PC, subjects for curriculum)
registry.actions['change:taskCat'] = (el) => {
  st.ui.tcat = el.value; el.form.querySelector('select[name=tag]')?.remove();
  el.insertAdjacentHTML('afterend', tagSelect(el.value, null));
};
// inputs that act as they change (sliders, live search) — screens register "input:<id>" actions
document.addEventListener('input', (e) => { const fn = registry.actions['input:' + e.target.id]; if (fn) fn(e.target, e); });
document.addEventListener('change', (e) => { const fn = registry.actions['change:' + e.target.id]; if (fn) fn(e.target, e); });

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

// ---------------------------------------------------------------- boot
if (!window.crypto?.subtle || typeof CompressionStream === 'undefined') {
  app.innerHTML = '<div class="login"><div class="login-card"><h1>Browser too old</h1><p>Please use a recent Chrome, Edge, Firefox or Safari.</p></div></div>';
} else if (new URLSearchParams(location.search).has('demo')) startDemo();
else if (ls.get(CFG)) unlockView();
else loginView();

// v5.6: the + (bar or side) sends what you typed here, through the same quick-add as before
window.addEventListener('sb-quick', (e) => quickAdd(e.detail.q, e.detail.kind));
