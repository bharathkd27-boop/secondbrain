// Shared pieces for every screen: state, escaping, toast, dialogs, and the screen registry.
export const $ = (sel) => document.querySelector(sel);
export const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const st = {
  repo: '', token: '', pass: '', salt: null,
  doc: null, base: null,
  syncing: false, lastSync: 0, error: '', tokenProblem: false,
  view: 'today', demo: false,
  ui: {},
};

// app.js plugs these in (save + sync after an edit, redraw)
let _changed = () => {}, _render = () => {};
export const changed = () => _changed();
export const render = () => _render();
export function setHooks(c, r) { _changed = c; _render = r; }

let toastTimer;
export function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${h(msg)}</span>` + (undo ? '<button class="link" id="undoBtn">Undo</button>' : '');
  t.classList.add('show');
  if (undo) $('#undoBtn').onclick = () => { undo(); t.classList.remove('show'); changed(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}

/** A form dialog. onSubmit(FormData) returns false to keep it open. */
export function modal(title, body, onSubmit, extra = '', wide = false) {
  $('#modal').innerHTML = `<div class="backdrop" data-a="closeModal"></div><div class="dialog ${wide ? 'wide-d' : ''}" role="dialog" aria-modal="true"><h3>${h(title)}</h3><form id="mform">${body}<div class="row gap end">${extra}<span class="grow"></span><button type="button" data-a="closeModal">Cancel</button><button class="primary">Save</button></div></form></div>`;
  const f = $('#mform');
  f.onsubmit = (e) => { e.preventDefault(); if (onSubmit(new FormData(f)) !== false) { closeModal(); changed(); } };
  setTimeout(() => f.querySelector('input,textarea,select')?.focus(), 30);
}
/** A dialog without a form (just content + Close). */
export function sheet(title, body, wide = false) {
  $('#modal').innerHTML = `<div class="backdrop" data-a="closeModal"></div><div class="dialog ${wide ? 'wide-d' : ''}" role="dialog" aria-modal="true"><div class="row gap"><h3 class="grow">${h(title)}</h3><button class="icon" data-a="closeModal">✕</button></div>${body}</div>`;
}
export function closeModal() { const m = $('#modal'); if (m) m.innerHTML = ''; }

/** Screens register here: nav entries, views (name → html), click actions, form handlers. */
export const registry = { nav: [], views: {}, actions: {}, forms: {}, after: {}, prep: [] };
/** prep: functions run on the data before every redraw (v6.2: recurring payments, routines → habits); return true when they changed it. */
export function register({ nav = [], views = {}, actions = {}, forms = {}, after = {}, prep = [] }) {
  registry.nav.push(...nav); Object.assign(registry.views, views); Object.assign(registry.actions, actions);
  Object.assign(registry.forms, forms); Object.assign(registry.after, after); registry.prep.push(...prep);
}

// ---------- java.util.Random, so daily puzzles / quizzes are the same as on the phone ----------
const MASK = (1n << 48n) - 1n, MULT = 0x5DEECE66Dn;
export class JRandom {
  constructor(seed) { this.s = (BigInt.asUintN(64, BigInt(seed)) ^ MULT) & MASK; }
  next(bits) {
    this.s = (this.s * MULT + 0xBn) & MASK;
    const r = Number(this.s >> BigInt(48 - bits));
    return bits === 32 && r >= 2 ** 31 ? r - 2 ** 32 : r;
  }
  nextInt(bound) {
    if ((bound & -bound) === bound) return Number((BigInt(bound) * BigInt(this.next(31))) >> 31n);
    let bits, val;
    do { bits = this.next(31); val = bits % bound; } while (((bits - val + (bound - 1)) | 0) < 0);
    return val;
  }
}
/** Kotlin's list.shuffled(java.util.Random) = Collections.shuffle. */
export function shuffled(list, rnd) {
  const a = [...list];
  for (let i = a.length; i > 1; i--) { const j = rnd.nextInt(i); const t = a[i - 1]; a[i - 1] = a[j]; a[j] = t; }
  return a;
}
/** LocalDate.toEpochDay for a local day. */
export function epochDay(ms) { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
export const floorMod = (a, n) => ((a % n) + n) % n;
