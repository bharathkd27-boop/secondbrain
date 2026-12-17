// Money: spending, accounts (SBI / HDFC / Cash) with balances, money in / transfers, splits and who owes you.
import { st, h, register, changed, render, toast, modal, closeModal } from './core.js?v=6.2';
import * as D from './data.js?v=6.2';
import { moneyTop } from './layouts.js?v=6.2';

const ACCTS = D.ACCOUNTS;
const CAT_EMOJI = { Food: '🍔', Travel: '🚕', Shopping: '🛍️', Academics: '📚', 'Health & Fitness': '💪', 'Bills & Recharge': '📱', Fun: '🎉', Other: '🏷️' };
const cats = (doc) => [...new Set([...D.EXPENSE_CATEGORIES, ...(doc.customCats || []).map((c) => c.n)])];
const catEmoji = (doc, c) => CAT_EMOJI[c] || (doc.customCats || []).find((x) => x.n === c)?.e || '🏷️';
const owed = (e) => (e.splits || []).filter((s) => s.s == null).reduce((a, s) => a + s.a, 0);

/** Same as Store.balance: money in/out of moves, minus what you paid from it, plus shares paid back into it. */
export function balance(doc, a) {
  return (doc.moves || []).reduce((s, m) => s + (m.to === a ? m.a : 0) - (m.from === a ? m.a : 0), 0)
    - doc.expenses.filter((e) => e.src === a && e.card == null).reduce((s, e) => s + e.amount, 0)   // v5.2: card spends wait for the bill payment
    + doc.expenses.reduce((s, e) => s + (e.splits || []).filter((x) => x.to === a).reduce((t, x) => t + x.a, 0), 0);
}
function owedByPerson(doc) {
  const m = new Map();
  for (const e of doc.expenses) for (const s of e.splits || []) if (s.s == null) {
    const p = s.p.trim().replace(/^./, (c) => c.toUpperCase());
    if (!m.has(p)) m.set(p, []); m.get(p).push([e, s]);
  }
  return m;
}
const people = (doc) => { const c = new Map(); for (const e of doc.expenses) for (const s of e.splits || []) c.set(s.p.trim(), (c.get(s.p.trim()) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]); };

function view() {
  const doc = st.doc; doc.moves ||= []; doc.moneyChecks ||= [];
  const tab = st.ui.mtab || 'spend';
  const now = new Date(), mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const totalOwed = doc.expenses.reduce((s, e) => s + owed(e), 0);
  const tabs = `<div class="seg">${[['spend', '💸 Spending'], ['accounts', '🏦 Accounts'], ['cards', '💳 Cards' + (cardsDue(doc).length ? ' · ' + cardsDue(doc).length + ' due' : '')], ['owed', '🤝 ' +  `Owed${totalOwed ? ' · ' + D.rupees(totalOwed) : ''}`]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="mTab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (tab === 'accounts') {
    const total = Object.keys(ACCTS).reduce((s, a) => s + balance(doc, a), 0);
    return `<header class="head"><h2>Money</h2>${tabs}</header>
    <section class="card"><div class="big">${D.rupees(total)} <span class="muted small">across accounts</span></div>
      ${Object.entries(ACCTS).map(([k, l]) => `<div class="item"><div class="grow"><b>${l}</b></div><b>${D.rupees(balance(doc, k))}</b><button data-a="mSet" data-v="${k}">Set balance</button></div>`).join('')}
      <div class="row gap end"><button data-a="mIn">+ Money in</button><button data-a="mTransfer">⇄ Transfer</button></div></section>
    <section class="card"><h3>History</h3>${[...doc.moves].sort((a, b) => b.t - a.t).slice(0, 40).map((m) => `<div class="item tight"><div class="grow"><div>${h(m.n || m.type)}</div><div class="muted small">${h({ INCOME: 'Added', TRANSFER: 'Transfer', ADJUST: 'Balance set' }[m.type] || m.type)} · ${m.from ? ACCTS[m.from] + ' → ' : ''}${m.to ? ACCTS[m.to] : ''} · ${h(D.dueLabel(m.t, true))}</div></div><b>${D.rupees(m.a)}</b><button class="icon" data-a="mMoveTime" data-id="${m.id}" title="Change date and time">🕒</button><button class="icon" data-a="mMoveDel" data-id="${m.id}">🗑</button></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</section>`;
  }
  if (tab === 'cards') return `<header class="head"><h2>Money</h2>${tabs}</header>` + cardsView(doc);
  if (tab === 'owed') {
    const by = owedByPerson(doc);
    return `<header class="head"><h2>Money</h2>${tabs}</header>
    ${[...by.entries()].map(([p, l]) => `<section class="card"><h3>${h(p)} <b>${D.rupees(l.reduce((s, x) => s + x[1].a, 0))}</b></h3>
      ${l.map(([e, s]) => `<div class="item"><div class="grow"><div>${h(e.what || e.cat)}</div><div class="muted small">${h(D.dueLabel(e.time, true))} · you paid ${D.rupees(e.amount)}</div></div><b>${D.rupees(s.a)}</b></div>`).join('')}
      <div class="row gap end"><span class="muted small">Paid back into</span>${Object.entries(ACCTS).map(([k, lab]) => `<button data-a="mSettle" data-p="${h(p)}" data-v="${k}">${lab}</button>`).join('')}</div></section>`).join('') || '<section class="card"><p class="muted">Nobody owes you anything 🎉</p></section>'}`;
  }
  const month = doc.expenses.filter((e) => e.time >= mStart), total = month.reduce((s, e) => s + D.myShare(e), 0);
  const byCat = {}; for (const e of month) byCat[e.cat] = (byCat[e.cat] || 0) + D.myShare(e);
  const top = Math.max(1, ...Object.values(byCat));
  const today = D.isoDate(Date.now()), checked = doc.moneyChecks.includes(today);
  const places = doc.places || {};
  // v6.0: the template's Money page — net position, 01 Accounts, 02 Credit cards on top of Spending
  return `<header class="head"><h2>Money</h2><div class="big">${D.rupees(total)} <span class="muted small">this month</span></div>${tabs}</header>
  ${moneyTop(doc)}
  <section class="card"><form id="mExp" class="grid-form">
    <input name="amount" type="number" step="0.01" min="0" placeholder="₹ amount" required>
    <input name="what" placeholder="What for?" required>
    <select name="cat" id="mCat">${cats(doc).map((c) => `<option ${c === (st.ui.mcat || 'Food') ? 'selected' : ''}>${h(c)}</option>`).join('')}</select>
    <input name="place" placeholder="Place (optional)" list="mPlaces"><datalist id="mPlaces">${(places[st.ui.mcat || 'Food'] || []).map((p) => `<option value="${h(p)}">`).join('')}</datalist>
    <select name="src">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}" ${doc.lastSource === k ? 'selected' : ''}>${l}</option>`).join('')}${(doc.cards || []).map((c) => `<option value="card:${c.id}">💳 ${h(c.n)}</option>`).join('')}</select>
    <input type="date" name="date" value="${today}">
    <input name="split" placeholder="Split with (names, comma separated)" list="mPeople"><datalist id="mPeople">${people(doc).map((p) => `<option value="${h(p)}">`).join('')}</datalist>
    <button class="primary">Add</button></form>
    <p class="muted small">Split: the amount is shared equally between you and the people named; their parts show under Owed.</p>
    <div class="row gap"><span class="grow muted small">${checked ? '✓ Today’s spending marked as all logged' : 'Logged everything for today?'}</span>${checked ? '' : '<button data-a="mChecked">✓ All logged</button>'}<button class="link" data-a="mCat">+ Category</button></div></section>
  <section class="card"><h3>This month by category</h3>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bar"><span>${catEmoji(doc, c)} ${h(c)}</span><div><i style="width:${(v / top) * 100}%"></i></div><b>${D.rupees(v)}</b></div>`).join('') || '<p class="muted">Nothing spent this month.</p>'}</section>
  ${budgetsCard(doc)}
  ${recurringCard(doc)}
  <section class="card"><h3>Recent</h3>${[...doc.expenses].sort((a, b) => b.time - a.time).slice(0, 60).map((e) => `<div class="item tight"><span class="emoji">${catEmoji(doc, e.cat)}</span><div class="grow"><div>${h(e.what || e.cat)}${e.place ? ` <span class="muted small">· ${h(e.place)}</span>` : ''}</div><div class="muted small">${h([e.cat, e.card != null ? '💳 ' + (cardOf(doc, e.card)?.n || 'Card') : (ACCTS[e.src] || e.src), D.dueLabel(e.time, true)].join(' · '))}${(e.splits || []).length ? ` · split, your share ${D.rupees(D.myShare(e))}` : ''}</div></div><b>${D.rupees(e.amount)}</b><button class="icon" data-a="mExpTime" data-id="${e.id}" title="Change date and time">🕒</button><button class="icon" data-a="mExpDel" data-id="${e.id}">🗑</button></div>`).join('')}</section>`;
}

// ---------- v5.2 credit cards (same data as the phone: doc.cards, expense.card) ----------
const cardOf = (doc, id) => (doc.cards || []).find((c) => c.id === id);
/** Same as Store.cardOwed: spends on the card + fees / corrections − payments and refunds. */
export function cardOwed(doc, c) {
  return doc.expenses.filter((e) => e.card === c.id).reduce((s, e) => s + e.amount, 0)
    + (c.entries || []).reduce((s, e) => s + (e.type === 'PAY' || e.type === 'REFUND' ? -e.a : e.a), 0);
}
/** Next date (today or later) on day `day` of a month, clamped to the month's length. */
export function nextMonthDay(day, from = D.startOfDay()) {
  const f = new Date(from);
  const inMonth = (y, m) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())).getTime();
  const d = inMonth(f.getFullYear(), f.getMonth());
  return d >= D.startOfDay(from) ? d : inMonth(f.getFullYear(), f.getMonth() + 1);
}
function cardsDue(doc) {
  return (doc.cards || []).filter((c) => c.bill > 0.005 && c.dd).map((c) => [c, nextMonthDay(c.dd)]).sort((a, b) => a[1] - b[1]);
}
const dueIn = (d) => { const n = Math.round((d - D.startOfDay()) / D.DAY); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; };
const nth = (d) => d + (d >= 11 && d <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[d % 10] || 'th'));
const SKINS = ['skin0', 'skin1', 'skin2', 'skin3', 'skin4'];

function cardsView(doc) {
  doc.cards ||= [];
  const owed = doc.cards.reduce((s, c) => s + cardOwed(doc, c), 0), limit = doc.cards.reduce((s, c) => s + (c.lim || 0), 0);
  const emis = doc.cards.reduce((s, c) => s + (c.emis || []).filter((e) => !(e.of > 0 && e.p >= e.of)).reduce((t, e) => t + e.m, 0), 0);
  const next = cardsDue(doc)[0];
  const hero = `<section class="hero lilac"><div class="over">ON YOUR CARDS</div><div class="hero-num">${D.rupees(owed)}</div>
    ${limit > 0 ? `<div class="meter"><i style="width:${Math.min(100, Math.max(0, owed / limit * 100))}%"></i></div><div class="small">${Math.round(Math.max(0, owed / limit) * 100)}% of ${D.rupees(limit)} limit used</div>` : ''}
    ${next ? `<div class="hero-line">⏰ ${h(next[0].n)} bill ${D.rupees(next[0].bill)} due ${dueIn(next[1])}</div>` : ''}
    ${emis ? `<div class="hero-line">🔁 EMIs ${D.rupees(emis)}/month</div>` : ''}</section>`;
  const list = doc.cards.map((c, i) => {
    const o = cardOwed(doc, c), due = c.dd ? nextMonthDay(c.dd) : null, warn = c.bill > 0 && due != null && (due - D.startOfDay()) / D.DAY <= 3;
    const acts = [...doc.expenses.filter((e) => e.card === c.id).map((e) => ({ t: e.time, l: `${catEmoji(doc, e.cat)} ${e.what || e.cat}`, a: e.amount })),
      ...(c.entries || []).map((e) => ({ t: e.t, id: e.id, a: e.type === 'PAY' || e.type === 'REFUND' ? -e.a : e.a,
        l: { PAY: '✅ Paid' + (e.from ? ' from ' + ACCTS[e.from] : '') + (e.n ? ' · ' + e.n : ''), ADJUST: '🎯 Correction', FEE: '⚠️ ' + (e.n || 'Fee'), REFUND: '↩️ ' + (e.n || 'Refund') }[e.type] || e.type }))]
      .sort((a, b) => b.t - a.t).slice(0, 12);
    return `<section class="card ccard">
      <div class="plastic ${SKINS[i % SKINS.length]}"><div class="row"><b class="grow pname">${h(c.n)}</b><span class="chip-gold"></span></div>
        <div class="digits">•••• ${h(c.l4 || '')}</div>
        <div class="row"><div class="grow"><div class="over">YOU OWE</div><div class="pnum">${D.rupees(o)}</div></div>
        ${c.lim > 0 ? `<div style="text-align:right"><div class="over">AVAILABLE</div><b>${D.rupees(Math.max(0, c.lim - o))}</b></div>` : ''}</div>
        ${c.lim > 0 ? `<div class="meter thin"><i style="width:${Math.min(100, Math.max(0, o / c.lim * 100))}%"></i></div>` : ''}</div>
      <div class="stats3"><div><small>BILL DUE</small><b>${c.bill > 0 ? D.rupees(c.bill) : '—'}</b></div><div><small>MINIMUM</small><b>${c.min > 0 ? D.rupees(c.min) : '—'}</b></div>
        <div class="${warn ? 'warn' : ''}"><small>DUE</small><b>${due != null ? (c.bill > 0 ? dueIn(due) : nth(c.dd)) : '—'}</b></div></div>
      <div class="row gap"><button class="primary grow" data-a="cPay" data-id="${c.id}">✅ Pay bill</button><button class="grow" data-a="cSpend" data-id="${c.id}">＋ Spend</button></div>
      <div class="row gap wrap mt-s"><button class="link" data-a="cEdit" data-id="${c.id}">✏️ Details</button><button class="link" data-a="cSet" data-id="${c.id}">🎯 Set owed</button><button class="link" data-a="cFee" data-id="${c.id}">± Fee / refund</button><span class="grow"></span><button class="link" data-a="cEmi" data-id="${c.id}">＋ EMI</button></div>
      ${[c.sd ? `Statement on the ${nth(c.sd)}` : '', c.dd ? `due on the ${nth(c.dd)}` : '', c.note || ''].filter(Boolean).length ? `<p class="muted small">${h([c.sd ? `Statement on the ${nth(c.sd)}` : '', c.dd ? `due on the ${nth(c.dd)}` : '', c.note || ''].filter(Boolean).join(' · '))}</p>` : ''}
      ${(c.emis || []).map((e) => { const done = e.of > 0 && e.p >= e.of; return `<div class="item"><div class="grow"><div><b>${h(e.n)}</b></div><div class="muted small">${D.rupees(e.m)}/month · ${e.p} ${e.of > 0 ? `of ${e.of} paid · ${D.rupees(e.m * Math.max(0, e.of - e.p))} left` : 'paid'}</div>${e.of > 0 ? `<div class="bar1"><i style="width:${Math.min(100, e.p / e.of * 100)}%"></i></div>` : ''}</div>
        ${done ? '<b class="ok">🎉 Done</b>' : `<button data-a="cEmiPaid" data-id="${c.id}" data-e="${e.id}">+1 paid</button>`}<button class="icon" data-a="cEmi" data-id="${c.id}" data-e="${e.id}" title="Edit">✎</button></div>`; }).join('')}
      ${acts.length ? `<h4>Recent</h4>${acts.map((a) => `<div class="item tight"><div class="grow"><div>${h(a.l)}</div><div class="muted small">${h(D.dueLabel(a.t, true))}</div></div><b class="${a.a < 0 ? 'ok' : ''}">${a.a < 0 ? '−' : '+'}${D.rupees(Math.abs(a.a))}</b>${a.id ? `<button class="icon" data-a="cEntryTime" data-id="${c.id}" data-e="${a.id}" title="Change date and time">🕒</button><button class="icon" data-a="cEntryDel" data-id="${c.id}" data-e="${a.id}">✕</button>` : ''}</div>`).join('')}` : ''}
    </section>`;
  }).join('');
  return hero + (doc.cards.length ? `<div class="grid2">${list}</div>` : `<section class="card center"><div style="font-size:40px">💳</div><h3 class="center">No cards yet</h3><p class="muted">Add a card with whatever details you like. Then pick it as “paid from” when you add an expense.</p></section>`)
    + `<button class="primary wide big-btn" data-a="cEdit">💳 Add a card</button><p class="muted small">Spends on a card don't touch your bank balance until you pay the bill. Paying from SBI / HDFC / Cash shows in Accounts.</p>`;
}

function cardDialog(c) {
  const doc = st.doc, v = (x) => (x == null || x === 0 ? '' : h(x));
  modal(c ? 'Card details' : 'Add a card', `<label>Name<input name="n" required value="${h(c?.n || '')}" placeholder="e.g. HDFC Millennia"></label>
    <label>Last 4 digits (optional)<input name="l4" value="${h(c?.l4 || '')}" inputmode="numeric"></label>
    <label>Credit limit (₹)<input name="lim" type="number" step="0.01" value="${v(c?.lim)}"></label>
    <div class="row gap"><label class="grow">Statement day<input name="sd" type="number" min="1" max="31" value="${v(c?.sd)}"></label><label class="grow">Due day<input name="dd" type="number" min="1" max="31" value="${v(c?.dd)}"></label></div>
    <div class="row gap"><label class="grow">Bill due (₹)<input name="bill" type="number" step="0.01" value="${v(c?.bill)}"></label><label class="grow">Minimum (₹)<input name="min" type="number" step="0.01" value="${v(c?.min)}"></label></div>
    <label>Note<input name="note" value="${h(c?.note || '')}"></label>`, (f) => {
    const num = (k) => Number(f.get(k)) || 0, day = (k) => { const x = Number(f.get(k)); return x >= 1 && x <= 31 ? Math.round(x) : null; };
    const card = c || { id: D.newId(doc), t: Date.now(), entries: [], emis: [] };
    Object.assign(card, { n: String(f.get('n')).trim() || 'Card', l4: String(f.get('l4')).trim(), lim: num('lim'), bill: num('bill'), min: num('min'), note: String(f.get('note')).trim() });
    card.sd = day('sd'); card.dd = day('dd'); D.clean(card);
    doc.cards ||= []; if (!c) doc.cards.push(card);
  }, c ? '<button type="button" class="danger" data-a="cDel" data-id="' + c.id + '">Remove card</button>' : '');
}
function payDialog(c) {
  const doc = st.doc, o = cardOwed(doc, c), sug = c.bill > 0 ? c.bill : Math.max(0, o);
  modal(`Pay ${c.n}`, `<label>Amount (₹)<input name="a" type="number" step="0.01" required value="${sug ? sug : ''}"></label>
    <div class="chips">${c.bill > 0 ? `<span class="chip">Full bill ${D.rupees(c.bill)}</span>` : ''}${c.min > 0 ? `<span class="chip">Minimum ${D.rupees(c.min)}</span>` : ''}<span class="chip">You owe ${D.rupees(o)}</span></div>
    <label>Paid from<select name="from">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}<option value="">Somewhere else (don't change balances)</option></select></label>
    <label>Note<input name="n"></label>`, (f) => {
    const a = Number(f.get('a')); if (!(a > 0)) return false;
    const from = String(f.get('from')) || null, note = String(f.get('n')).trim(), t = Date.now();
    let mv = null;
    if (from) { mv = D.newId(doc); doc.moves.push({ id: mv, t, type: 'TRANSFER', from, a, n: `💳 ${c.n} bill` + (note ? ' · ' + note : '') }); }
    (c.entries ||= []).push(D.clean({ id: D.newId(doc), t, type: 'PAY', a, n: note, from, mv }));
    c.bill = Math.max(0, (c.bill || 0) - a); c.min = Math.max(0, (c.min || 0) - a);
    toast(`Paid ${D.rupees(a)} to ${c.n}`);
  });
}

// ---------- v6.2 recurring payments (same data and ids as the phone's Recurring) ----------
const ymOf = (t) => D.isoDate(t).slice(0, 7);
function dateIn(r, y, m) { const day = Number(r.s.slice(8, 10)); return new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())).getTime(); }
/** Every payment day (start-of-day ms) from the first payment up to `to`, oldest first. */
export function recDates(r, to) {
  const start = D.parseIso(r.s), until = r.u ? D.parseIso(r.u) : null, out = [];
  const last = new Date(until != null && until < to ? until : to);
  let y = Number(r.s.slice(0, 4)), m = Number(r.s.slice(5, 7)) - 1;
  while ((y < last.getFullYear() || (y === last.getFullYear() && m <= last.getMonth())) && out.length < 1200) {
    const d = dateIn(r, y, m);
    if (d >= start && d <= to && (until == null || d <= until)) out.push(d);
    if (++m > 11) { m = 0; y++; }
  }
  return out;
}
/** The spending entry for a payment always gets the same id (id×1000 + months since the start), so two devices never add it twice. */
export function recExpenseId(r, d) {
  const s = new Date(D.parseIso(r.s)), x = new Date(d);
  return r.id * 1000 + Math.max(0, Math.min(999, (x.getFullYear() - s.getFullYear()) * 12 + x.getMonth() - s.getMonth()));
}
/** Next payment on or after `from`, or null once it has ended. */
export function recNext(r, from = D.startOfDay()) {
  const start = D.parseIso(r.s), until = r.u ? D.parseIso(r.u) : null, f = new Date(Math.max(from, start));
  for (let k = 0; k < 2; k++) {
    const d = dateIn(r, f.getFullYear(), f.getMonth() + k);
    if (d >= from && d >= start) return until == null || d <= until ? d : null;
  }
  return null;
}
const recEnded = (r, today = D.startOfDay()) => r.u != null && today > D.parseIso(r.u);
/** Adds every payment that has come due to spending (9 AM on the day), once per month. Returns what was added. */
export function runRecurring(doc, today = D.startOfDay()) {
  const added = [];
  for (const r of doc.recurring || []) {
    const lg = r.lg || [], due = recDates(r, today).filter((d) => !lg.includes(ymOf(d)));
    if (!due.length) continue;
    for (const d of due) {
      const id = recExpenseId(r, d);
      if (doc.expenses.some((e) => e.id === id)) continue;
      const e = { id, amount: r.a, what: '🔁 ' + r.w, cat: r.c || 'Bills & Recharge', time: D.at(d, 9 * 60), src: r.src || 'SBI', place: '', splits: [] };
      if (r.card != null && (doc.cards || []).some((c) => c.id === r.card)) e.card = r.card;
      doc.expenses.push(e); added.push(e);
    }
    r.lg = [...new Set([...lg, ...due.map(ymOf)])].sort().slice(-240);
  }
  for (const [c, t] of new Map(added.map((e) => [e.cat + '|' + ymOf(e.time), [e.cat, e.time]])).values()) budgetCheck(doc, c, t);
  return added;
}
const recPaidBy = (doc, r) => (r.card != null && cardOf(doc, r.card) ? '💳 ' + cardOf(doc, r.card).n : ACCTS[r.src] || r.src || 'SBI');

// ---------- v6.2 monthly budgets (doc.budgets: category or "All spending" → ₹ a month) ----------
export const TOTAL_BUDGET = 'All spending';
export const budgetLevel = (spent, limit) => (limit <= 0 ? null : spent >= limit - 0.005 ? 100 : spent >= limit * 0.8 ? 80 : null);
export function spentIn(doc, cat, ym = ymOf(Date.now())) {
  return doc.expenses.filter((e) => ymOf(e.time) === ym && (cat === TOTAL_BUDGET || e.cat === cat)).reduce((s, e) => s + D.myShare(e), 0);
}
/** Warnings at 80% and 100% for this month, once each (kept in doc.budgetAlerts, shared with the phone). Returns the messages. */
export function budgetCheck(doc, cat, time) {
  const ym = ymOf(time), out = [];
  if (ym !== ymOf(Date.now())) return out;
  doc.budgetAlerts ||= [];
  for (const key of [cat, TOTAL_BUDGET]) {
    const limit = (doc.budgets || {})[key]; if (!(limit > 0)) continue;
    const spent = spentIn(doc, key, ym), level = budgetLevel(spent, limit); if (!level) continue;
    const tag = `${ym}|${key}|${level}`; if (doc.budgetAlerts.includes(tag)) continue;
    doc.budgetAlerts.push(tag); if (doc.budgetAlerts.length > 200) doc.budgetAlerts.splice(0, doc.budgetAlerts.length - 200);
    out.push(level === 100 ? `⚠️ ${key} budget used up (${D.rupees(spent)} of ${D.rupees(limit)})` : `🟡 80% of your ${key} budget used`);
  }
  return out;
}
function budgetsCard(doc) {
  const b = doc.budgets || {}, keys = Object.keys(b).filter((k) => b[k] > 0).sort((x, y) => (x === TOTAL_BUDGET ? -1 : y === TOTAL_BUDGET ? 1 : x.localeCompare(y)));
  const now = new Date(), daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  return `<section class="card"><h3>Monthly budgets <button class="link" data-a="mBudget">+ Budget</button></h3>
    ${keys.map((k) => { const s = spentIn(doc, k), l = b[k], p = s / l, tone = p >= 1 ? 'over' : p >= 0.8 ? 'near' : '';
      return `<div class="budget ${tone}" data-a="mBudget" data-v="${h(k)}"><div class="row"><span class="grow">${k === TOTAL_BUDGET ? '💰' : catEmoji(doc, k)} ${h(k)}</span><b>${D.rupees(s)}</b><span class="muted small">&nbsp;/ ${D.rupees(l)}</span></div>
        <div class="bar1"><i style="width:${Math.min(100, p * 100)}%"></i></div>
        <div class="muted small">${p >= 1 ? `Over by ${D.rupees(s - l)}` : `${D.rupees(l - s)} left · about ${D.rupees(Math.floor((l - s) / daysLeft))} a day for ${daysLeft} day${daysLeft === 1 ? '' : 's'}`}</div></div>`; }).join('')
      || '<p class="muted">Set a monthly limit for all spending or for a category. You get a warning at 80% and at 100%.</p>'}</section>`;
}
function recurringCard(doc) {
  const list = [...(doc.recurring || [])].sort((a, b) => (recNext(a) ?? Infinity) - (recNext(b) ?? Infinity));
  const perMonth = list.filter((r) => !recEnded(r)).reduce((s, r) => s + r.a, 0);
  return `<section class="card"><h3>Recurring payments${perMonth ? ` <span class="muted small">${D.rupees(perMonth)}/mo</span>` : ''} <button class="link" data-a="mRec">+ Add</button></h3>
    ${list.map((r) => { const nx = recNext(r), left = r.u ? recDates(r, D.parseIso(r.u)).filter((d) => d >= D.startOfDay()).length : null;
      return `<div class="item clickable" data-a="mRec" data-id="${r.id}"><span class="emoji">🔁</span><div class="grow"><div>${h(r.w)}</div>
        <div class="muted small">${h([`${nth(Number(r.s.slice(8, 10)))} of each month`, recPaidBy(doc, r), r.c].join(' · '))}</div>
        <div class="muted small">${nx ? `Next ${D.fmtDate(nx)}${left != null ? ` · ${left} left` : ''}` : 'Ended'}</div></div><b>${D.rupees(r.a)}</b></div>`; }).join('')
      || '<p class="muted">Subscriptions, rent, insurance… they’re added to spending by themselves on their day each month.</p>'}</section>`;
}
function budgetDialog(key) {
  const doc = st.doc, b = doc.budgets || {};
  modal(key ? `${key} budget` : 'Monthly budget', `<label>For<select name="k">${[TOTAL_BUDGET, ...cats(doc)].map((c) => `<option ${c === (key || TOTAL_BUDGET) ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></label>
    <label>Limit a month (₹)<input name="a" type="number" step="1" min="0" value="${key && b[key] ? b[key] : ''}" placeholder="Leave empty to remove"></label>
    <p class="muted small">Counts your share of each expense in the calendar month.</p>`, (f) => {
    const k = String(f.get('k')), a = Number(f.get('a'));
    doc.budgets ||= {};
    if (key && key !== k) delete doc.budgets[key];
    if (a > 0) doc.budgets[k] = a; else delete doc.budgets[k];
  }, key ? `<button type="button" class="danger" data-a="mBudgetDel" data-v="${h(key)}">Remove budget</button>` : '');
}
function recurringDialog(r) {
  const doc = st.doc, src = r ? (r.card != null ? 'card:' + r.card : r.src) : doc.lastSource || 'SBI';
  const ends = r?.u ? 'date' : 'never';
  modal(r ? 'Recurring payment' : 'New recurring payment', `<label>What<input name="w" required value="${h(r?.w || '')}" placeholder="e.g. Netflix, rent, insurance"></label>
    <div class="row gap"><label class="grow">Amount (₹)<input name="a" type="number" step="0.01" min="0" required value="${r ? r.a : ''}"></label>
      <label class="grow">Category<select name="c">${cats(doc).map((c) => `<option ${c === (r?.c || 'Bills & Recharge') ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></label></div>
    <label>Paid from<select name="src">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}" ${src === k ? 'selected' : ''}>${l}</option>`).join('')}${(doc.cards || []).map((c) => `<option value="card:${c.id}" ${src === 'card:' + c.id ? 'selected' : ''}>💳 ${h(c.n)}</option>`).join('')}</select></label>
    <label>First payment<input name="s" type="date" required value="${r?.s || D.isoDate(Date.now())}"></label>
    <p class="muted small">It repeats on that day every month (the last day in shorter months).</p>
    <label>Ends<select name="end"><option value="never" ${ends === 'never' ? 'selected' : ''}>When I stop it</option><option value="n">After a number of payments</option><option value="date" ${ends === 'date' ? 'selected' : ''}>On a date</option></select></label>
    <div class="row gap"><label class="grow">Payments<input name="n" type="number" min="1" max="600" value="${r?.u ? recDates(r, D.parseIso(r.u)).length : 12}"></label>
      <label class="grow">Last date<input name="u" type="date" value="${r?.u || ''}"></label></div>
    <p class="muted small">Payments already due (back to the first one) are added to spending when you save.</p>`, (f) => {
    const a = Number(f.get('a')), s = String(f.get('s')); if (!(a > 0) || !s) return false;
    const x = r || { id: D.newId(doc), lg: [] };
    Object.assign(x, { w: String(f.get('w')).trim() || 'Subscription', a, c: String(f.get('c')), s });
    const sv = String(f.get('src'));
    if (sv.startsWith('card:')) { x.card = Number(sv.slice(5)); x.src = doc.lastSource || 'SBI'; } else { x.src = sv; delete x.card; }
    const end = String(f.get('end'));
    if (end === 'n') { const n = Math.max(1, Math.round(Number(f.get('n')) || 1)), st0 = new Date(D.parseIso(s)); x.u = D.isoDate(dateIn(x, st0.getFullYear(), st0.getMonth() + n - 1)); }
    else if (end === 'date' && f.get('u')) { if (String(f.get('u')) < s) return false; x.u = String(f.get('u')); }
    else delete x.u;
    doc.recurring ||= []; if (!r) doc.recurring.push(x);
    const added = runRecurring(doc);
    toast(`🔁 ${x.w} saved${added.length ? ` · ${added.length} payment${added.length > 1 ? 's' : ''} added to spending` : ''}`);
  }, r ? `<button type="button" class="danger" data-a="mRecDel" data-id="${r.id}">Delete</button>${r.u && recEnded(r) ? '' : `<button type="button" data-a="mRecStop" data-id="${r.id}">Stop it now</button>`}` : '');
}

// ---------- v6.2 change when something happened ----------
const dtl = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
function timeDialog(title, t, onSet) {
  modal(title, `<label>Date and time<input name="t" type="datetime-local" required value="${dtl(t)}"></label>`, (f) => {
    const v = new Date(String(f.get('t'))).getTime(); if (!isFinite(v)) return false; onSet(v);
  });
}

function moveDialog(type, acct) {
  const doc = st.doc;
  const sel = (n, v) => `<select name="${n}">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const title = type === 'INCOME' ? 'Money in' : type === 'TRANSFER' ? 'Transfer' : `Set ${ACCTS[acct]} balance`;
  modal(title, `<label>${type === 'ADJUST' ? 'Balance now' : 'Amount'}<input name="a" type="number" step="0.01" required value="${type === 'ADJUST' ? balance(doc, acct).toFixed(2) : ''}"></label>
    ${type === 'INCOME' ? `<label>Into${sel('to', doc.lastSource || 'SBI')}</label><label>Note<input name="n" placeholder="e.g. From home"></label>` : ''}
    ${type === 'TRANSFER' ? `<div class="row gap"><label class="grow">From${sel('from', 'SBI')}</label><label class="grow">To${sel('to', 'CASH')}</label></div><label>Note<input name="n"></label>` : ''}`,
  (f) => {
    const a = Number(f.get('a')); if (!isFinite(a)) return false;
    if (type === 'ADJUST') { const delta = a - balance(doc, acct); if (Math.abs(delta) < 0.005) return; doc.moves.push({ id: D.newId(doc), t: Date.now(), type: 'ADJUST', to: acct, a: delta, n: `Balance set to ${D.rupees(a)}` }); }
    else if (type === 'INCOME') doc.moves.push({ id: D.newId(doc), t: Date.now(), type: 'INCOME', to: String(f.get('to')), a, n: String(f.get('n')).trim() });
    else { const fr = String(f.get('from')), to = String(f.get('to')); if (fr === to) return false; doc.moves.push({ id: D.newId(doc), t: Date.now(), type: 'TRANSFER', from: fr, to, a, n: String(f.get('n')).trim() || `${ACCTS[fr]} → ${ACCTS[to]}` }); }
  });
}

register({
  nav: [['money', '💸', 'Money']],
  views: { money: view },
  forms: {
    mExp(fd) {
      const doc = st.doc, amount = Number(fd.get('amount')), d = D.parseIso(String(fd.get('date')));
      const time = d === D.startOfDay() ? Date.now() : D.at(d, 12 * 60), cat = String(fd.get('cat'));
      let src = String(fd.get('src')), card = null;
      if (src.startsWith('card:')) { card = Number(src.slice(5)); src = doc.lastSource || 'SBI'; }
      const names = String(fd.get('split') || '').split(',').map((x) => x.trim()).filter(Boolean);
      const share = names.length ? Math.round((amount / (names.length + 1)) * 100) / 100 : 0;
      const e = { id: D.newId(doc), amount, what: String(fd.get('what')).trim(), cat, time, src, place: String(fd.get('place') || '').trim(), splits: names.map((p) => ({ p, a: share })) };
      if (card != null) e.card = card;
      doc.expenses.push(e); if (card == null) doc.lastSource = src;
      if (e.place) { doc.places ||= {}; doc.places[cat] = [...new Set([...(doc.places[cat] || []), e.place])]; }
      const warn = budgetCheck(doc, cat, time);   // v6.2
      toast(`💸 ${D.rupees(amount)} · ${cat}${names.length ? ` · ${names.length} owe you ${D.rupees(share)} each` : ''}${warn.length ? ' · ' + warn.join(' · ') : ''}`); changed();
    },
  },
  // v6.2: payments that came due while the page was closed are added before it's drawn
  prep: [(doc) => (doc.recurring || []).length > 0 && runRecurring(doc).length > 0],
  actions: {
    mTab(el) { st.ui.mtab = el.dataset.v; render(); },
    // v6.2 budgets, recurring payments, editable times
    mBudget(el) { budgetDialog(el.dataset.v || null); },
    mBudgetDel(el) { const doc = st.doc, k = el.dataset.v, a = (doc.budgets || {})[k]; delete doc.budgets[k]; closeModal(); toast(`${k} budget removed`, () => { doc.budgets[k] = a; }); changed(); },
    mRec(el) { recurringDialog(el.dataset.id ? (st.doc.recurring || []).find((x) => x.id === Number(el.dataset.id)) : null); },
    mRecDel(el) {
      const doc = st.doc, r = (doc.recurring || []).find((x) => x.id === Number(el.dataset.id)); if (!r) return;
      doc.recurring = doc.recurring.filter((x) => x !== r); closeModal();
      toast(`${r.w} deleted · payments already added stay in spending`, () => doc.recurring.push(r)); changed();
    },
    mRecStop(el) {
      const doc = st.doc, r = (doc.recurring || []).find((x) => x.id === Number(el.dataset.id)); if (!r) return;
      const today = D.startOfDay(), before = r.u;
      const last = (r.lg || []).includes(ymOf(today)) && recDates(r, today).includes(today) ? today : D.addDays(today, -1);
      r.u = D.isoDate(last < D.parseIso(r.s) ? D.addDays(D.parseIso(r.s), -1) : last);
      closeModal(); toast(`${r.w} stopped`, () => { if (before) r.u = before; else delete r.u; }); changed();
    },
    mExpTime(el) {
      const e = st.doc.expenses.find((x) => x.id === Number(el.dataset.id)); if (!e) return;
      timeDialog(`When: ${e.what || e.cat}`, e.time, (t) => { e.time = t; });
    },
    mMoveTime(el) {
      const doc = st.doc, m = doc.moves.find((x) => x.id === Number(el.dataset.id)); if (!m) return;
      timeDialog(`When: ${m.n || m.type}`, m.t, (t) => { m.t = t; for (const c of doc.cards || []) for (const e of c.entries || []) if (e.mv === m.id) e.t = t; });
    },
    cEntryTime(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)), e = c && (c.entries || []).find((x) => x.id === Number(el.dataset.e)); if (!e) return;
      timeDialog('When was this?', e.t, (t) => { e.t = t; const m = e.mv != null ? doc.moves.find((x) => x.id === e.mv) : null; if (m) m.t = t; });
    },
    // v5.2 cards
    cEdit(el) { cardDialog(el.dataset.id ? cardOf(st.doc, Number(el.dataset.id)) : null); },
    cDel(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)); if (!c) return;
      doc.cards = doc.cards.filter((x) => x !== c); closeModal();
      toast(`${c.n} removed`, () => doc.cards.push(c)); changed();
    },
    cPay(el) { const c = cardOf(st.doc, Number(el.dataset.id)); if (c) payDialog(c); },
    cSpend(el) { st.ui.mtab = 'spend'; render(); const s = document.querySelector('#mExp select[name=src]'); if (s) { s.value = 'card:' + el.dataset.id; document.querySelector('#mExp input[name=amount]')?.focus(); } },
    cSet(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)); if (!c) return;
      modal(`What you owe on ${c.n}`, `<label>Outstanding now (₹)<input name="a" type="number" step="0.01" required value="${cardOwed(doc, c).toFixed(2)}"></label><p class="muted small">Type what the bank app shows; the difference is kept as a correction.</p>`, (f) => {
        const a = Number(f.get('a')); if (!isFinite(a)) return false;
        const delta = a - cardOwed(doc, c); if (Math.abs(delta) < 0.005) return;
        (c.entries ||= []).push({ id: D.newId(doc), t: Date.now(), type: 'ADJUST', a: delta, n: `Dues set to ${D.rupees(a)}` });
      });
    },
    cFee(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)); if (!c) return;
      modal(`Fee or refund on ${c.n}`, `<label>Type<select name="type"><option value="FEE">➕ Fee / interest</option><option value="REFUND">➖ Refund / cashback</option></select></label><label>Amount (₹)<input name="a" type="number" step="0.01" required></label><label>Note<input name="n" placeholder="e.g. Late fee, annual fee"></label>`, (f) => {
        const a = Number(f.get('a')); if (!(a > 0)) return false;
        const type = String(f.get('type'));
        (c.entries ||= []).push({ id: D.newId(doc), t: Date.now(), type, a, n: String(f.get('n')).trim() || (type === 'FEE' ? 'Fee / interest' : 'Refund') });
      });
    },
    cEntryDel(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)); if (!c) return;
      const e = (c.entries || []).find((x) => x.id === Number(el.dataset.e)); if (!e) return;
      const m = e.mv != null ? doc.moves.find((x) => x.id === e.mv) : null;
      c.entries = c.entries.filter((x) => x !== e); if (m) doc.moves = doc.moves.filter((x) => x !== m);
      toast('Removed', () => { c.entries.push(e); if (m) doc.moves.push(m); }); changed();
    },
    cEmi(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)); if (!c) return;
      const e = el.dataset.e ? (c.emis || []).find((x) => x.id === Number(el.dataset.e)) : null;
      modal(e ? 'Edit EMI' : `Add EMI on ${c.n}`, `<label>For<input name="n" value="${h(e?.n || '')}" placeholder="e.g. Phone"></label>
        <label>Per month (₹)<input name="m" type="number" step="0.01" required value="${e ? e.m : ''}"></label>
        <div class="row gap"><label class="grow">Months<input name="of" type="number" min="0" value="${e?.of || ''}"></label><label class="grow">Paid so far<input name="p" type="number" min="0" value="${e?.p || 0}"></label></div>
        <label>Note<input name="x" value="${h(e?.x || '')}"></label>`, (f) => {
        const m = Number(f.get('m')); if (!(m > 0)) return false;
        const x = { id: e?.id || D.newId(doc), n: String(f.get('n')).trim() || 'EMI', m, of: Math.max(0, Math.round(Number(f.get('of')) || 0)), p: Math.max(0, Math.round(Number(f.get('p')) || 0)), x: String(f.get('x')).trim() };
        c.emis ||= []; const i = c.emis.findIndex((y) => y.id === x.id); if (i >= 0) c.emis[i] = x; else c.emis.push(x);
      }, e ? `<button type="button" class="danger" data-a="cEmiDel" data-id="${c.id}" data-e="${e.id}">Remove EMI</button>` : '');
    },
    cEmiDel(el) {
      const doc = st.doc, c = cardOf(doc, Number(el.dataset.id)); if (!c) return;
      const e = (c.emis || []).find((x) => x.id === Number(el.dataset.e)); if (!e) return;
      c.emis = c.emis.filter((x) => x !== e); closeModal(); toast('EMI removed', () => c.emis.push(e)); changed();
    },
    cEmiPaid(el) {
      const c = cardOf(st.doc, Number(el.dataset.id)); const e = c && (c.emis || []).find((x) => x.id === Number(el.dataset.e)); if (!e) return;
      const before = e.p; e.p = e.of > 0 ? Math.min(e.of, e.p + 1) : e.p + 1;
      toast('Instalment ticked off', () => { e.p = before; }); changed();
    },
    'change:mCat'(el) { st.ui.mcat = el.value; },
    mSet(el) { moveDialog('ADJUST', el.dataset.v); },
    mIn() { moveDialog('INCOME'); },
    mTransfer() { moveDialog('TRANSFER'); },
    mMoveDel(el) { const doc = st.doc, m = doc.moves.find((x) => x.id === Number(el.dataset.id)); if (!m) return; doc.moves = doc.moves.filter((x) => x !== m); toast('Removed', () => doc.moves.push(m)); changed(); },
    mExpDel(el) { const doc = st.doc, x = doc.expenses.find((y) => y.id === Number(el.dataset.id)); if (!x) return; doc.expenses = doc.expenses.filter((y) => y !== x); toast('Expense deleted', () => doc.expenses.push(x)); changed(); },
    mSettle(el) {
      const doc = st.doc, p = el.dataset.p, to = el.dataset.v, now = Date.now();
      for (const e of doc.expenses) for (const s of e.splits || []) if (s.s == null && s.p.trim().toLowerCase() === p.toLowerCase()) { s.s = now; s.to = to; }
      toast(`${p} settled into ${ACCTS[to]}`); changed();
    },
    mChecked() { const doc = st.doc, t = D.isoDate(Date.now()); if (!doc.moneyChecks.includes(t)) doc.moneyChecks.push(t); changed(); },
    mCat() {
      modal('New category', '<div class="row gap"><label style="width:80px">Emoji<input name="e" value="🏷️" maxlength="4"></label><label class="grow">Name<input name="n" required></label></div>', (f) => {
        const doc = st.doc, n = String(f.get('n')).trim(); if (!n || cats(doc).some((c) => c.toLowerCase() === n.toLowerCase())) return false;
        doc.customCats ||= []; doc.customCats.push({ n, e: String(f.get('e')).trim() || '🏷️' }); st.ui.mcat = n;
      });
    },
  },
});
