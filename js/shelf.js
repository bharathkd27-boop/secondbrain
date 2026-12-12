// Shelf: what you're reading / watching — same items as the phone. Search: Open Library (books) and TVmaze (series).
import { st, h, register, changed, render, toast, modal, sheet, closeModal } from './core.js?v=6.1';
import * as D from './data.js?v=6.1';
import { nsec, ltile } from './layouts.js?v=6.1';

const KINDS = { BOOK: ['Book', '📖'], MOVIE: ['Movie', '🎬'], SERIES: ['Series', '📺'], VIDEO: ['Video', '▶️'], OTHER: ['Other', '🎞️'] };
const READ = ['Kindle', 'Paperback', 'Hardcover', 'Kindle Unlimited', 'Audible', 'Google Play Books', 'Apple Books', 'Library', 'PDF / ePub', 'Borrowed', 'Other'];
const WATCH = ['Netflix', 'Prime Video', 'JioHotstar', 'YouTube', 'Apple TV+', 'SonyLIV', 'ZEE5', 'Theatre', 'TV', 'Other'];
const unit = (m) => (m.k === 'BOOK' ? 'page' : m.k === 'SERIES' ? 'episode' : 'min');
const pct = (m) => (m.tot > 0 ? Math.min(1, Math.max(0, (m.p || 0) / m.tot)) : null);
const safeImg = (u) => (/^https:\/\//.test(u || '') ? u : '');

function card(m) {
  const p = pct(m), [kl, ke] = KINDS[m.k] || KINDS.OTHER;
  return `<article class="card media clickable" data-a="shOpen" data-id="${m.id}">${safeImg(m.img) ? `<img src="${h(safeImg(m.img))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="cover">${ke}</div>`}
    <div class="grow"><b>${h(m.ti)}</b><div class="muted small">${h([m.by, m.y, m.src].filter(Boolean).join(' · '))}</div>
    ${m.f ? `<div class="small">✓ Finished ${h(D.fmtDate(m.f))}</div>` : `<div class="small">${m.p || 0}${m.tot ? ` / ${m.tot}` : ''} ${unit(m)}s${p != null ? ` · ${Math.round(p * 100)}%` : ''}</div>${p != null ? `<div class="bar1"><i style="width:${p * 100}%"></i></div>` : ''}`}
    ${(m.r || []).length ? `<div class="chips">${m.r.slice(0, 3).map((r) => `<span class="chip">${h(r.s)} ${h(r.v)}${h(r.o || '')}</span>`).join('')}</div>` : ''}</div></article>`;
}

/** v6.1: one item as a dense row — small cover, title, progress bar, % badge. */
function shRow(m) {
  const p = pct(m), [kl, ke] = KINDS[m.k] || KINDS.OTHER, img = safeImg(m.img);
  return `<div class="shrow clickable" data-a="shOpen" data-id="${m.id}"><span class="cov" ${img ? `style="background-image:url('${h(img)}')"` : ''}>${img ? '' : ke}</span>
    <div class="grow"><b>${h(m.ti)}</b><div class="muted small">${h([kl, `${m.p || 0}${m.tot ? ' / ' + m.tot : ''} ${unit(m)}s`, m.by].filter(Boolean).join(' · '))}</div>${p != null ? `<div class="pb"><i style="width:${p * 100}%"></i></div>` : ''}</div>
    <span class="pbd gold inl">${p != null ? Math.round(p * 100) + '%' : h(kl.toUpperCase())}</span></div>`;
}

function view() {
  const doc = st.doc; doc.media ||= [];
  const tab = st.ui.shTab || 'reading';
  const books = tab === 'reading', list = doc.media.filter((m) => (m.k === 'BOOK') === books);
  const cur = list.filter((m) => !m.f).sort((a, b) => (b.a || 0) - (a.a || 0)), fin = list.filter((m) => m.f).sort((a, b) => b.f - a.f);
  return `<header class="head"><h2>Shelf</h2><div class="seg">${[['reading', '📖 Reading'], ['watching', '🎬 Watching']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="shTab" data-v="${k}">${l}</button>`).join('')}</div>
    <button class="primary" data-a="shAdd">+ Add</button></header>
  ${nsec(books ? 'amber' : 'sky', 1, books ? 'Currently reading' : 'Currently watching', cur.map(shRow).join('') || `<p class="muted">Nothing ${books ? 'being read' : 'being watched'} right now.</p>`, cur.length)}
  ${(() => { const y = new Date().getFullYear(), yr = fin.filter((m) => new Date(m.f).getFullYear() === y);   // v6.1: the template's "Finished this year" tiles
    const kinds = books ? [['BOOK', 'Books']] : [['MOVIE', 'Films'], ['SERIES', 'Series'], ['VIDEO', 'Videos']];
    return fin.length ? nsec('green', 2, 'Finished this year', `<div class="ptiles ${kinds.length === 1 ? 'three' : 'three'}">${kinds.map(([k, l]) => ltile(l, String(yr.filter((m) => m.k === k).length), String(y))).join('')}${ltile('All time', String(fin.length), 'finished')}</div>
      <section class="cards" style="margin-top:10px">${fin.map(card).join('')}</section>`, yr.length) : ''; })()}`;
}

async function search(q, kind) {
  if (kind === 'BOOK') {
    const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=8&fields=title,author_name,first_publish_year,cover_i,key,number_of_pages_median,isbn`).then((x) => x.json());
    return (r.docs || []).map((d) => ({ k: 'BOOK', ti: d.title, by: (d.author_name || []).slice(0, 2).join(', '), y: d.first_publish_year ? String(d.first_publish_year) : '',
      img: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '', x: d.key || '', isbn: (d.isbn || [])[0] || '', tot: d.number_of_pages_median || null, url: d.key ? `https://openlibrary.org${d.key}` : '' }));
  }
  const r = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`).then((x) => x.json());
  return r.slice(0, 8).map(({ show: s }) => ({ k: 'SERIES', ti: s.name, by: (s.network || s.webChannel || {}).name || '', y: (s.premiered || '').slice(0, 4), img: s.image?.medium?.replace('http:', 'https:') || '',
    d: (s.summary || '').replace(/<[^>]+>/g, '').slice(0, 600), x: s.externals?.imdb || '', url: s.url || '', facts: (s.genres || []).slice(0, 3),
    r: s.rating?.average ? [{ s: 'TVmaze', v: String(s.rating.average), o: '/10' }] : [] }));
}

function addDialog() {
  const tab = st.ui.shTab || 'reading';
  sheet('Add to your shelf', `<form id="shSearch" class="row gap wrap"><select name="k">${Object.entries(KINDS).map(([k, [l, e]]) => `<option value="${k}" ${(tab === 'reading' ? k === 'BOOK' : k === 'SERIES') ? 'selected' : ''}>${e} ${l}</option>`).join('')}</select>
      <input name="q" placeholder="Title" required class="grow"><button class="primary">Search</button></form>
    <div id="shResults"><p class="muted small">Books search Open Library; series search TVmaze. Movies and videos: type the title and add it as it is.</p></div>`, true);
}
let results = [];
function addItem(base) {
  const doc = st.doc;
  const m = { id: D.newId(doc), k: base.k, ti: base.ti, by: base.by || '', y: base.y || '', img: base.img || '', d: base.d || '', x: base.x || '', isbn: base.isbn || '', p: 0, lk: false,
    src: '', url: base.url || '', a: Date.now(), facts: base.facts || [], r: base.r || [] };
  if (base.tot) m.tot = base.tot;
  doc.media.push(m); closeModal(); toast(`Added ${m.ti}`); changed(); setTimeout(() => openItem(m), 50);
}
function openItem(m) {
  const sources = m.k === 'BOOK' ? READ : WATCH;
  modal(m.ti, `${safeImg(m.img) ? `<img class="cover-lg" src="${h(safeImg(m.img))}" alt="" referrerpolicy="no-referrer">` : ''}
    <p class="muted small">${h([KINDS[m.k]?.[0], m.by, m.y].filter(Boolean).join(' · '))}${m.url ? ` · <a href="${h(m.url)}" target="_blank" rel="noopener noreferrer">Open</a>` : ''}</p>
    ${m.d ? `<p class="small">${h(m.d)}</p>` : ''}
    <div class="row gap"><label class="grow">${unit(m)} you’re on<input type="number" name="p" min="0" value="${m.p || 0}"></label><label class="grow">Total ${unit(m)}s<input type="number" name="tot" min="0" value="${m.tot || ''}"></label></div>
    <label>Where<select name="src"><option value=""></option>${sources.map((s) => `<option ${m.src === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="row gap"><input type="checkbox" name="fin" ${m.f ? 'checked' : ''}> Finished</label>`,
  (f) => {
    m.p = Math.max(0, Number(f.get('p')) || 0); const tot = Number(f.get('tot'));
    if (tot > 0) { if (tot !== m.tot) m.lk = true; m.tot = tot; } else delete m.tot;
    m.src = String(f.get('src'));
    if (f.get('fin')) { if (!m.f) { m.f = Date.now(); if (m.tot) m.p = m.tot; } } else delete m.f;
  }, `<button type="button" class="ghost danger" data-a="shDel" data-id="${m.id}">Remove</button>`);
}

register({
  nav: [['shelf', '📚', 'Shelf']],
  views: { shelf: view },
  forms: {
    async shSearch(fd) {
      const q = String(fd.get('q')).trim(), k = String(fd.get('k')), out = document.getElementById('shResults');
      const manual = `<div class="item clickable" data-a="shManual" data-k="${k}" data-t="${h(q)}"><span class="emoji">➕</span><div class="grow">Add “${h(q)}” as it is</div></div>`;
      if (k !== 'BOOK' && k !== 'SERIES') { out.innerHTML = manual; return; }
      out.innerHTML = '<p class="muted">Searching…</p>';
      try { results = await search(q, k); out.innerHTML = results.map((r, i) => `<div class="item clickable" data-a="shPick" data-i="${i}">${safeImg(r.img) ? `<img class="thumb" src="${h(r.img)}" alt="" referrerpolicy="no-referrer">` : `<span class="emoji">${KINDS[r.k][1]}</span>`}<div class="grow"><b>${h(r.ti)}</b><div class="muted small">${h([r.by, r.y].filter(Boolean).join(' · '))}</div></div></div>`).join('') + manual; }
      catch { out.innerHTML = '<p class="error">Couldn’t reach the search — check your connection.</p>' + manual; }
    },
  },
  actions: {
    shTab(el) { st.ui.shTab = el.dataset.v; render(); },
    shAdd: addDialog,
    shPick(el) { addItem(results[Number(el.dataset.i)]); },
    shManual(el) { addItem({ k: el.dataset.k, ti: el.dataset.t }); },
    shOpen(el) { const m = st.doc.media.find((x) => x.id === Number(el.dataset.id)); if (m) openItem(m); },
    shDel(el) { const doc = st.doc, m = doc.media.find((x) => x.id === Number(el.dataset.id)); if (!m) return; doc.media = doc.media.filter((x) => x !== m); closeModal(); toast('Removed', () => doc.media.push(m)); changed(); },
  },
});
