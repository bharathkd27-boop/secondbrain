// Money: spending, accounts (SBI / HDFC / Cash) with balances, money in / transfers, splits and who owes you.
import { st, h, register, changed, render, toast, modal, closeModal } from './core.js?v=5.3.1';
import * as D from './data.js?v=5.3.1';

const ACCTS = D.ACCOUNTS;
const CAT_EMOJI = { Food: '🍔', Travel: '🚕', Shopping: '🛍️', Academics: '📚', 'Health & Fitness': '💪', 'Bills & Recharge': '📱', Fun: '🎉', Other: '🏷️' };
const cats = (doc) => [...new Set([...D.EXPENSE_CATEGORIES, ...(doc.customCats || []).map((c) => c.n)])];
const catEmoji = (doc, c) => CAT_EMOJI[c] || (doc.customCats || []).find((x) => x.n === c)?.e || '🏷️';
const owed = (e) => (e.splits || []).filter((s) => s.s == null).reduce((a, s) => a + s.a, 0);

/** Same as Store.balance: money in/out of moves, minus what you paid from it, plus shares paid back into it. */
export function balance(doc, a) {
  return (doc.moves || []).reduce((s, m) => s + (m.to === a ? m.a : 0) - (m.from === a ? m.a : 0), 0)
    - doc.expenses.filter((e) => e.src === a).reduce((s, e) => s + e.amount, 0)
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
  const tabs = `<div class="seg">${[['spend', 'Spending'], ['accounts', 'Accounts'], ['owed', `Owed${totalOwed ? ' · ' + D.rupees(totalOwed) : ''}`]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="mTab" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (tab === 'accounts') {
    const total = Object.keys(ACCTS).reduce((s, a) => s + balance(doc, a), 0);
    return `<header class="head"><h2>Money</h2>${tabs}</header>
    <section class="card"><div class="big">${D.rupees(total)} <span class="muted small">across accounts</span></div>
      ${Object.entries(ACCTS).map(([k, l]) => `<div class="item"><div class="grow"><b>${l}</b></div><b>${D.rupees(balance(doc, k))}</b><button data-a="mSet" data-v="${k}">Set balance</button></div>`).join('')}
      <div class="row gap end"><button data-a="mIn">+ Money in</button><button data-a="mTransfer">⇄ Transfer</button></div></section>
    <section class="card"><h3>History</h3>${[...doc.moves].sort((a, b) => b.t - a.t).slice(0, 40).map((m) => `<div class="item"><div class="grow"><div>${h(m.n || m.type)}</div><div class="muted small">${h({ INCOME: 'Added', TRANSFER: 'Transfer', ADJUST: 'Balance set' }[m.type] || m.type)} · ${m.from ? ACCTS[m.from] + ' → ' : ''}${m.to ? ACCTS[m.to] : ''} · ${h(D.dueLabel(m.t, true))}</div></div><b>${D.rupees(m.a)}</b><button class="icon" data-a="mMoveDel" data-id="${m.id}">🗑</button></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</section>`;
  }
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
  return `<header class="head"><h2>Money</h2><div class="big">${D.rupees(total)} <span class="muted small">this month</span></div>${tabs}</header>
  <section class="card"><form id="mExp" class="grid-form">
    <input name="amount" type="number" step="0.01" min="0" placeholder="₹ amount" required>
    <input name="what" placeholder="What for?" required>
    <select name="cat" id="mCat">${cats(doc).map((c) => `<option ${c === (st.ui.mcat || 'Food') ? 'selected' : ''}>${h(c)}</option>`).join('')}</select>
    <input name="place" placeholder="Place (optional)" list="mPlaces"><datalist id="mPlaces">${(places[st.ui.mcat || 'Food'] || []).map((p) => `<option value="${h(p)}">`).join('')}</datalist>
    <select name="src">${Object.entries(ACCTS).map(([k, l]) => `<option value="${k}" ${doc.lastSource === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input type="date" name="date" value="${today}">
    <input name="split" placeholder="Split with (names, comma separated)" list="mPeople"><datalist id="mPeople">${people(doc).map((p) => `<option value="${h(p)}">`).join('')}</datalist>
    <button class="primary">Add</button></form>
    <p class="muted small">Split: the amount is shared equally between you and the people named; their parts show under Owed.</p>
    <div class="row gap"><span class="grow muted small">${checked ? '✓ Today’s spending marked as all logged' : 'Logged everything for today?'}</span>${checked ? '' : '<button data-a="mChecked">✓ All logged</button>'}<button class="link" data-a="mCat">+ Category</button></div></section>
  <section class="card"><h3>This month by category</h3>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="bar"><span>${catEmoji(doc, c)} ${h(c)}</span><div><i style="width:${(v / top) * 100}%"></i></div><b>${D.rupees(v)}</b></div>`).join('') || '<p class="muted">Nothing spent this month.</p>'}</section>
  <section class="card"><h3>Recent</h3>${[...doc.expenses].sort((a, b) => b.time - a.time).slice(0, 60).map((e) => `<div class="item"><span class="emoji">${catEmoji(doc, e.cat)}</span><div class="grow"><div>${h(e.what || e.cat)}${e.place ? ` <span class="muted small">· ${h(e.place)}</span>` : ''}</div><div class="muted small">${h([e.cat, ACCTS[e.src] || e.src, D.dueLabel(e.time, true)].join(' · '))}${(e.splits || []).length ? ` · split, your share ${D.rupees(D.myShare(e))}` : ''}</div></div><b>${D.rupees(e.amount)}</b><button class="icon" data-a="mExpDel" data-id="${e.id}">🗑</button></div>`).join('')}</section>`;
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
      const time = d === D.startOfDay() ? Date.now() : D.at(d, 12 * 60), cat = String(fd.get('cat')), src = String(fd.get('src'));
      const names = String(fd.get('split') || '').split(',').map((x) => x.trim()).filter(Boolean);
      const share = names.length ? Math.round((amount / (names.length + 1)) * 100) / 100 : 0;
      const e = { id: D.newId(doc), amount, what: String(fd.get('what')).trim(), cat, time, src, place: String(fd.get('place') || '').trim(), splits: names.map((p) => ({ p, a: share })) };
      doc.expenses.push(e); doc.lastSource = src;
      if (e.place) { doc.places ||= {}; doc.places[cat] = [...new Set([...(doc.places[cat] || []), e.place])]; }
      toast(`💸 ${D.rupees(amount)} · ${cat}${names.length ? ` · ${names.length} owe you ${D.rupees(share)} each` : ''}`); changed();
    },
  },
  actions: {
    mTab(el) { st.ui.mtab = el.dataset.v; render(); },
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
