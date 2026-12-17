// Second Brain web — the same data and rules as the Android app (Store.kt / Model.kt), on the synced JSON document.
// Field names must match exactly: the phone reads what the web writes.

export const CATEGORIES = { PC: ['PC', '💼'], CURRICULUM: ['Curriculum', '📚'], HEALTH: ['Health', '💪'], NON_CURRICULAR: ['Non-curricular', '🎯'] };
export const STAGES = [
  { k: 'CONTACT', label: 'Get on a call', short: 'Calling', days: 2 },
  { k: 'UPDATES', label: 'Regular updates', short: 'Updates', days: 5 },
  { k: 'DATES', label: 'Said yes · get process dates', short: 'Get dates', days: 2 },
  { k: 'CONFIRMED', label: 'Process dates confirmed', short: 'Dates fixed', days: 3 },
  { k: 'PROCESS', label: 'Conducting process', short: 'In process', days: 1 },
  { k: 'SELECTED', label: 'Final select', short: 'Selected', days: null, closed: true },
  { k: 'REJECTED', label: 'Not interested', short: 'Rejected', days: null, closed: true },
];
export const stage = (k) => STAGES.find((s) => s.k === k) || STAGES[0];
export const OUTCOMES = [
  { k: 'SPOKE', label: 'Spoke', log: 'Spoke', noReply: false },
  { k: 'DNA', label: 'DNA', log: 'DNA (did not answer)', noReply: true },
  { k: 'DISCONNECTED', label: 'Disconnected', log: 'Disconnected', noReply: true },
  { k: 'CALL_BACK', label: 'Call back later', log: 'Call back later', noReply: false },
  { k: 'MAIL', label: 'Mail sent', log: 'Mail sent', noReply: false },
];
export const EXPENSE_CATEGORIES = ['Food', 'Travel', 'Shopping', 'Academics', 'Health & Fitness', 'Bills & Recharge', 'Fun', 'Other'];
export const ACCOUNTS = { SBI: 'SBI', HDFC: 'HDFC', CASH: 'Cash' };
export const ATT = { ATTENDED: ['Attended', '✓'], MISSED: ['Missed', '✗'], CANCELLED: ['Cancelled', '⊘'], PROXY: ['Proxy', '🙋'] };

// ---------- time ----------
export const now = () => Date.now();
export const DAY = 86400000;
export function startOfDay(t = now()) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function at(dayMs, minutes) { const d = new Date(dayMs); d.setHours(0, 0, 0, 0); d.setMinutes(minutes); return d.getTime(); }
export function addDays(dayMs, n) { const d = new Date(dayMs); d.setDate(d.getDate() + n); return d.getTime(); }
export const chaseAt = (days) => at(addDays(startOfDay(), days), 10 * 60);
export const isoDate = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function parseIso(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); }
const fmtD = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtT = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
export const fmtDate = (t) => fmtD.format(new Date(t));
export const fmtTime = (t) => fmtT.format(new Date(t)).replace('am', 'AM').replace('pm', 'PM');
export const fmtMinutes = (m) => fmtTime(at(startOfDay(), m));
export function dayLabel(t) {
  const d = Math.round((startOfDay(t) - startOfDay()) / DAY);
  return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : fmtDate(t);
}
export const dueLabel = (t, hasTime) => dayLabel(t) + (hasTime ? ', ' + fmtTime(t) : '');
export function fmtSpan(ms) { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : m > 0 ? `${m}m` : `${s}s`; }
export const rupees = (v) => '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v);
export function ago(t) { const m = Math.floor((now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`; }

// ---------- the document ----------
const LISTS = ['tasks', 'notes', 'expenses', 'companies', 'bookmarks', 'bookmarkTags', 'journal', 'classes', 'timeEntries', 'projects'];
export function ensure(doc) { for (const k of LISTS) if (!Array.isArray(doc[k])) doc[k] = []; if (!doc.attendance || typeof doc.attendance !== 'object') doc.attendance = {}; return doc; }
/** The phone leaves out empty values (org.json drops nulls); do the same. */
export function clean(o) { for (const k of Object.keys(o)) if (o[k] === null || o[k] === undefined) delete o[k]; return o; }

let lastId = 0;
export function newId(doc) {
  // v6.2: recurring payments' ids (id×1000+month, ≥ 1e14) are made from another id and never set the pace
  if (!lastId) for (const k of ['tasks', 'notes', 'expenses', 'companies', 'bookmarks', 'journal', 'classes', 'timeEntries', 'habits', 'recurring']) for (const x of doc[k] || []) if ((x.id || 0) < 1e14) lastId = Math.max(lastId, x.id || 0);
  lastId = Math.max(now(), lastId + 1);
  return lastId;
}

// ---------- tasks ----------
export function addTask(doc, title, cat, due, hasTime) {
  const t = clean({ id: newId(doc), title: title.trim(), cat, due, hasTime: !!hasTime, done: false, created: now() });
  doc.tasks.push(t); return t;
}
export function toggleTask(doc, t) {
  if (!t.done && t.rep > 0) {
    const base = new Date(t.due || at(startOfDay(), 9 * 60));
    const nd = new Date(addDays(startOfDay(), t.rep)); nd.setHours(base.getHours(), base.getMinutes(), 0, 0);
    const next = clean({ id: newId(doc), title: t.title, cat: t.cat, due: nd.getTime(), hasTime: !!t.hasTime, done: false, created: now(), tag: t.tag, rep: t.rep });
    doc.tasks.push(next);
    Object.assign(t, { done: true, doneAt: now(), next: next.id });
  } else if (t.done) {
    if (t.next) doc.tasks = doc.tasks.filter((x) => !(x.id === t.next && !x.done));
    t.done = false; delete t.doneAt; delete t.next;
  } else { t.done = true; t.doneAt = now(); }
}
export const isOverdue = (t) => !t.done && t.due && (t.hasTime ? t.due < now() : t.due < startOfDay());

// ---------- tags (PcTag / SubjectTag on the phone) ----------
/** Subjects you take: your course list plus anything on the schedule. */
export function subjects(doc) {
  const names = new Map(); for (const c of doc.classes || []) { const k = code(c.c); if (!names.has(k)) names.set(k, c.c.split(' · ')[0].replace(/\s*\([A-Z][A-Z0-9&]{1,7}\)\s*$/, '').trim()); }
  const codes = [...new Set([...(doc.myCourses || []), ...names.keys()].map((x) => x.trim()).filter(Boolean).map((x) => x.toUpperCase() === x ? x : x))];
  const seen = new Set(), out = [];
  for (const c of codes) { if (seen.has(c.toUpperCase())) continue; seen.add(c.toUpperCase()); out.push([c, names.get(c) || c]); }
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}
export function tagLabel(doc, tag) {
  if (!tag) return null;
  if (tag === 'ADMIN') return '🗂️ College admin';
  if (tag === 'PREP') return '🎯 Placement prep';
  if (tag.startsWith('course:')) return '📚 ' + tag.slice(7);
  if (tag.startsWith('co:')) { const c = (doc.companies || []).find((x) => String(x.id) === tag.slice(3)); return c ? '🏢 ' + c.name : null; }
  return null;
}
/** Tags that fit a category: PC tags on PC tasks, subjects on curriculum ones (Store.tagFits). */
export function tagOptions(doc, cat) {
  if (cat === 'PC') return [['ADMIN', 'College admin'], ['PREP', 'Placement prep'], ...(doc.companies || []).filter((c) => !stage(c.stage).closed).map((c) => ['co:' + c.id, c.name])];
  if (cat === 'CURRICULUM') return subjects(doc).map(([c, n]) => ['course:' + c, n === c ? c : `${c} · ${n}`]);
  return [];
}
export const tagFits = (cat, tag) => (tag && tag.startsWith('course:') ? cat === 'CURRICULUM' : cat === 'PC');

// ---------- classes / attendance ----------
export function code(course) {
  const m = [...course.matchAll(/\(([A-Z][A-Z0-9&]{1,7})\)/g)].pop();
  return m ? m[1] : course.split(' · ')[0].trim();
}
export const classKey = (c) => `${c.d}|${c.s}|${code(c.c)}`;
export const classStart = (c) => at(parseIso(c.d), c.s);
export const classesOn = (doc, dayMs) => doc.classes.filter((c) => c.d === isoDate(dayMs)).sort((a, b) => a.s - b.s);

// ---------- companies ----------
export const company = (doc, id) => doc.companies.find((c) => c.id === id);
export function dueChases(doc) {
  const end = addDays(startOfDay(), 1) - 1;
  return doc.companies.filter((c) => !stage(c.stage).closed && c.next && c.next <= end).sort((a, b) => a.next - b.next);
}
export function addCompany(doc, name) {
  const c = clean({ id: newId(doc), name: name.trim(), contact: '', phone: '', stage: 'CONTACT', next: chaseAt(0), attempts: 0, created: now(),
    ptime: false, chT: false, dom: '', log: [{ t: now(), x: `Added · ${STAGES[0].label}` }], pocs: [] });
  doc.companies.push(c); return c;
}
function logEntry(text, who) { const e = { t: now(), x: text }; if (who && who.trim()) e.w = who.trim(); return e; }
export function logOutcome(c, kind, note, next, hasTime, who) {
  const o = OUTCOMES.find((x) => x.k === kind);
  const text = o.log + (note && note.trim() ? ` — ${note.trim()}` : '');
  const closed = stage(c.stage).closed;
  if (!o.noReply) { c.log.push(logEntry(text, who)); c.last = now(); c.attempts = 0; }
  else { c.log.push(logEntry(`${text} · unanswered #${(c.attempts || 0) + 1}`, who)); c.attempts = (c.attempts || 0) + 1; }
  if (closed || !next) { delete c.next; c.chT = false; } else { c.next = next; c.chT = !!hasTime; }
}
export function logNoReply(c) {
  const gap = [2, 3, 5, 7][Math.min(c.attempts || 0, 3)];
  c.log.push(logEntry(`no reply (#${(c.attempts || 0) + 1}) · retry in ${gap}d`));
  c.attempts = (c.attempts || 0) + 1; c.next = chaseAt(gap); c.chT = false;
}
export function setStage(c, k) {
  if (c.stage === k) return;
  const s = stage(k);
  c.stage = k; c.log.push(logEntry(`Stage → ${s.label}`)); c.last = now(); c.attempts = 0; c.chT = false;
  if (s.days != null) c.next = chaseAt(s.days); else delete c.next;
}
export function setNextChase(c, t, hasTime) { c.next = t; c.chT = !!hasTime; c.log.push(logEntry(`Next chase → ${dueLabel(t, hasTime)}`)); }
export function moveChases(doc, ids, dayMs) {
  for (const c of doc.companies) {
    if (!ids.has(c.id) || stage(c.stage).closed) continue;
    const t = c.next && c.chT ? new Date(c.next) : null;
    const nt = at(dayMs, t ? t.getHours() * 60 + t.getMinutes() : 600);
    c.next = nt; c.log.push(logEntry(`Next chase → ${dueLabel(nt, !!c.chT)}`));
  }
}

// ---------- deadline radar (same words as Deadlines.kt) ----------
export const KINDS = {
  EXAM: ['Exam', '📝', 3], QUIZ: ['Quiz', '❓', 2], ASSIGNMENT: ['Assignment', '📄', 2], PRESENTATION: ['Presentation', '🎤', 2], PROCESS: ['Process', '🏢', 3], OTHER: ['Deadline', '⏰', 1],
};
export function kindOf(title) {
  if (/\bquiz(zes)?\b/i.test(title)) return 'QUIZ';
  if (/\b(exams?|end[- ]?terms?|mid[- ]?terms?|midsems?|endsems?|viva|tests?)\b/i.test(title)) return 'EXAM';
  if (/\b(presentations?|ppt|pitch|deck)\b/i.test(title)) return 'PRESENTATION';
  if (/\b(assignments?|submission|submit|report|essay|write[- ]?up|case (study|analysis)|project|deliverable)\b/i.test(title)) return 'ASSIGNMENT';
  if (/\b(deadline|due|last date)\b/i.test(title)) return 'OTHER';
  return null;
}
export function deadlines(doc, back = 14, ahead = 60) {
  const from = addDays(startOfDay(), -back), to = addDays(startOfDay(), ahead + 1), today = startOfDay();
  const ts = doc.tasks.filter((t) => !t.done && t.due && t.due >= from && t.due < to && kindOf(t.title))
    .map((t) => ({ key: 't' + t.id, title: t.title, kind: kindOf(t.title), due: t.due, hasTime: !!t.hasTime, task: t }));
  const cs = doc.companies.filter((c) => !stage(c.stage).closed && c.pdate && c.pdate >= today && c.pdate < to)
    .map((c) => ({ key: 'c' + c.id, title: `${c.name} process`, kind: 'PROCESS', due: c.pdate, hasTime: !!c.ptime, company: c }));
  return [...ts, ...cs].sort((a, b) => a.due - b.due);
}
export function daysLeft(d) {
  const n = Math.round((startOfDay(d.due) - startOfDay()) / DAY);
  return n < -1 ? `${-n} days late` : n === -1 ? '1 day late' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
}

// ---------- money ----------
export const myShare = (e) => Math.max(0, e.amount - (e.splits || []).reduce((s, x) => s + (x.a || 0), 0));
export const spentBetween = (doc, from, to) => doc.expenses.filter((e) => e.time >= from && e.time <= to).reduce((s, e) => s + myShare(e), 0);
export function addExpense(doc, amount, what, cat, time, src) {
  const e = { id: newId(doc), amount, what: what.trim(), cat, time, src, place: '', splits: [] };
  doc.expenses.push(e); doc.lastSource = src; return e;
}

// ---------- bookmarks ----------
export function hostOf(url) { const m = (url || '').trim().match(/^https?:\/\/([^/?#:]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '').replace(/^m\./, '') : ''; }
export function linkKind(url) {
  if (!url) return ['Note', '📝'];
  const h = hostOf(url), u = url.toLowerCase();
  if (h.includes('instagram.com') && (u.includes('/reel') || u.includes('/tv/'))) return ['Reel', '🎬'];
  if (h.includes('instagram.com')) return ['Instagram', '📸'];
  if (h.includes('youtube.com') || h === 'youtu.be') return ['YouTube', '▶️'];
  if (h === 'x.com' || h.includes('twitter.com')) return ['X / Twitter', '𝕏'];
  if (h.includes('linkedin.com')) return ['LinkedIn', '💼'];
  if (h.includes('reddit.com')) return ['Reddit', '👽'];
  if (u.split('?')[0].endsWith('.pdf')) return ['PDF', '📄'];
  return ['Web page', '🔗'];
}
export const extractUrl = (s) => { const m = (s || '').match(/https?:\/\/[^\s<>"']+/i); return m ? m[0].replace(/[.,)\]!?]+$/, '') : null; };
export function addTag(doc, name) {
  const t = (name || '').trim().replace(/^#/, '').trim();
  if (!t) return null;
  const ex = doc.bookmarkTags.find((x) => x.toLowerCase() === t.toLowerCase());
  if (ex) return ex;
  doc.bookmarkTags.push(t); return t;
}
export function renameTag(doc, old, name) {
  const t = (name || '').trim().replace(/^#/, '').trim();
  if (!t || !doc.bookmarkTags.includes(old)) return;
  const target = doc.bookmarkTags.find((x) => x.toLowerCase() === t.toLowerCase() && x !== old) || t;
  const i = doc.bookmarkTags.indexOf(old);
  if (target === t && !doc.bookmarkTags.some((x) => x === t && x !== old)) doc.bookmarkTags[i] = t; else doc.bookmarkTags.splice(i, 1);
  for (const b of doc.bookmarks) if ((b.tags || []).includes(old)) b.tags = [...new Set(b.tags.map((x) => (x === old ? target : x)))];
}
export function deleteTag(doc, name) {
  doc.bookmarkTags = doc.bookmarkTags.filter((x) => x !== name);
  for (const b of doc.bookmarks) if ((b.tags || []).includes(name)) b.tags = b.tags.filter((x) => x !== name);
}

// ---------- end of day ----------
export function daySummary(doc, dayMs) {
  const from = startOfDay(dayMs), to = addDays(from, 1);
  const byP = new Map();
  for (const e of doc.timeEntries) {
    if (e.s < from || e.s >= to) continue;
    const ms = (e.e || now()) - e.s;
    byP.set(e.p ?? null, (byP.get(e.p ?? null) || 0) + Math.max(0, ms));
  }
  const projects = [...byP.entries()].filter(([, ms]) => ms > 0).sort((a, b) => b[1] - a[1])
    .map(([p, ms]) => [(doc.projects.find((x) => x.id === p) || {}).n || 'No project', ms]);
  const cls = classesOn(doc, from).filter((c) => doc.attendance[classKey(c)] !== 'CANCELLED');
  let calls = 0, connected = 0;
  for (const c of doc.companies) for (const e of c.log || []) {
    if (e.t < from || e.t >= to) continue;
    const x = e.x.replace(/^[^A-Za-z]+/, '');
    if (/^(Spoke|Call back later)/.test(x)) { calls++; connected++; }
    else if (/^(DNA|Disconnected)/.test(x) || x.startsWith('no reply (#')) calls++;
  }
  return {
    tracked: projects.reduce((s, p) => s + p[1], 0), projects,
    classes: cls.length, attended: cls.filter((c) => ['ATTENDED', 'PROXY'].includes(doc.attendance[classKey(c)])).length,
    missed: cls.filter((c) => doc.attendance[classKey(c)] === 'MISSED').length, unmarked: cls.filter((c) => !doc.attendance[classKey(c)]).length,
    calls, connected, spent: spentBetween(doc, from, to - 1),
    done: doc.tasks.filter((t) => t.done && t.doneAt >= from && t.doneAt < to).length,
    dueTomorrow: deadlines(doc).filter((d) => startOfDay(d.due) === to),
  };
}
