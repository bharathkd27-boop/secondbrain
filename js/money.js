// Money: spending, accounts (SBI / HDFC / Cash) with balances, money in / transfers, splits and who owes you.
import { st, h, register, changed, render, toast, modal, closeModal } from './core.js?v=6.1';
import * as D from './data.js?v=6.1';
import { moneyTop } from './layouts.js?v=6.1';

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
    <section class="card"><h3>History</h3>${[...doc.moves].sort((a, b) => b.t - a.t).slice(0, 40).map((m) => `<div class="item"><div class="grow"><div>${h(m.n || m.type)}</div><div class="muted small">${h({ INCOME: 'Added', TRANSFER: 'Transfer', ADJUST: 'Balance set' }[m.type] || m.type)} · ${m.from ? ACCTS[m.from] + ' → ' : ''}${m.to ? ACCTS[m.to] : ''} · ${h(D.dueLabel(m.t, true))}</div></div><b>${D.rupees(m.a)}</b><button class="icon" data-a="mMoveDel" data-id="${m.id}">🗑</button></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</section>`;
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
  <section class="card"><h3>Recent</h3>${[...doc.expenses].sort((a, b) => b.time - a.time).slice(0, 60).map((e) => `<div class="item"><span class="emoji">${catEmoji(doc, e.cat)}</span><div class="grow"><div>${h(e.what || e.cat)}${e.place ? ` <span class="muted small">· ${h(e.place)}</span>` : ''}</div><div class="muted small">${h([e.cat, e.card != null ? '💳 ' + (cardOf(doc, e.card)?.n || 'Card') : (ACCTS[e.src] || e.src), D.dueLabel(e.time, true)].join(' · '))}${(e.splits || []).length ? ` · split, your share ${D.rupees(D.myShare(e))}` : ''}</div></div><b>${D.rupees(e.amount)}</b><button class="icon" data-a="mExpDel" data-id="${e.id}">🗑</button></div>`).join('')}</section>`;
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
      ${acts.length ? `<h4>Recent</h4>${acts.map((a) => `<div class="item"><div class="grow"><div>${h(a.l)}</div><div class="muted small">${h(D.dueLabel(a.t, true))}</div></div><b class="${a.a < 0 ? 'ok' : ''}">${a.a < 0 ? '−' : '+'}${D.rupees(Math.abs(a.a))}</b>${a.id ? `<button class="icon" data-a="cEntryDel" data-id="${c.id}" data-e="${a.id}">✕</button>` : ''}</div>`).join('')}` : ''}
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
      toast(`💸 ${D.rupees(amount)} · ${cat}${names.length ? ` · ${names.length} owe you ${D.rupees(share)} each` : ''}`); changed();
    },
  },
  actions: {
    mTab(el) { st.ui.mtab = el.dataset.v; render(); },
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
