// News: the curated list your phone fetched last (browsers can't read the publishers' feeds themselves), shared via sync.
// Opening an article marks it read (the phone dims it too); ☆ saves it to the phone's Saved list.
import { st, h, register, changed, render } from './core.js?v=6.2';
import * as D from './data.js?v=6.2';
import { nsec } from './layouts.js?v=6.2';

function items(doc) {
  const seen = new Set();
  // a phone and a tablet may both have shared a list: one copy of each link, newest first
  return ((doc.newsFeed && doc.newsFeed.items) || []).filter((x) => x.l && !seen.has(x.l) && seen.add(x.l)).sort((a, b) => b.t - a.t);
}
const isSaved = (doc, l) => (doc.savedNews || []).some((x) => x.l === l);

function row(doc, x) {
  const read = (doc.readLinks || []).includes(x.l);
  return `<div class="item news ${read ? 'read' : ''}">
    <div class="grow"><a href="${h(x.l)}" target="_blank" rel="noopener noreferrer" data-a="nwOpen" data-l="${h(x.l)}"><b>${h(x.ti)}</b></a>
      ${x.su ? `<div class="small muted clamp2">${h(x.su)}</div>` : ''}
      <div class="muted small">${h(x.s)} · ${h(D.ago(x.t))}${x.m ? ` · ${x.m} min read` : ''}${read ? ' · read' : ''}</div></div>
    <button class="icon" data-a="nwSave" data-l="${h(x.l)}" title="${isSaved(doc, x.l) ? 'Remove from Saved' : 'Save'}">${isSaved(doc, x.l) ? '★' : '☆'}</button></div>`;
}

function view() {
  const doc = st.doc, tab = st.ui.nwTab || 'news', all = items(doc), at = doc.newsFeed && doc.newsFeed.t;
  const list = tab === 'saved' ? [...(doc.savedNews || [])] : all.filter((x) => (tab === 'long' ? x.k === 'LONG' : x.k !== 'LONG'));
  const unread = all.filter((x) => !(doc.readLinks || []).includes(x.l)).length;
  return `<header class="head"><div><h2>News</h2><p class="muted">${at ? `Picked by your phone ${h(D.ago(at))} · ${unread} unread` : ''}</p></div>
    <div class="seg">${[['news', 'News'], ['long', 'Long reads'], ['saved', `Saved ${(doc.savedNews || []).length}`]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="nwTab" data-v="${k}">${l}</button>`).join('')}</div></header>
  ${!at && tab !== 'saved' ? `<section class="card"><p>No list from your phone yet.</p><p class="muted small">Open <b>News</b> in the phone app (v4.9.2 or later) with sync on — the stories it picks appear here a few seconds later. Websites don't let a browser page read their feeds directly, so the phone does the fetching.</p></section>` : ''}
  ${(() => { const body = list.map((x) => row(doc, x)).join('') || (at || tab === 'saved' ? '<p class="muted">Nothing here.</p>' : '');   // v6.1: numbered box like the template
    return tab === 'news' ? nsec('red', 1, 'Breaking & top', body, list.length) : tab === 'long' ? nsec('amber', 1, 'Long reads', body, list.length) : nsec('sky', 1, 'Saved', body, list.length); })()}
  ${at ? '<p class="muted small">The list refreshes when you open News on your phone. Links open the publisher’s site, where your subscriptions work as usual.</p>' : ''}`;
}

register({
  nav: [['news', '📰', 'News']],
  views: { news: view },
  actions: {
    nwTab(el) { st.ui.nwTab = el.dataset.v; render(); },
    nwOpen(el) {
      const doc = st.doc, l = el.dataset.l; doc.readLinks ||= [];
      if (!doc.readLinks.includes(l)) { doc.readLinks.push(l); while (doc.readLinks.length > 600) doc.readLinks.shift(); setTimeout(changed, 100); }
    },
    nwSave(el) {
      const doc = st.doc, l = el.dataset.l; doc.savedNews ||= [];
      if (isSaved(doc, l)) doc.savedNews = doc.savedNews.filter((x) => x.l !== l);
      else { const x = items(doc).find((y) => y.l === l); if (x) doc.savedNews.unshift({ ti: x.ti, l: x.l, s: x.s, t: x.t, su: x.su || '', m: x.m || 0, k: x.k || 'NEWS' }); }
      changed();
    },
  },
});
