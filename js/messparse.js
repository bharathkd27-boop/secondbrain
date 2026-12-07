// Reads a pasted mess menu into { "MONDAY|LUNCH": [dishes] } (v5.3).
// A line-for-line copy of the phone's MessParse.fromText (Kotlin); web/test checks both give the same answers
// (the phone's tests write web/test/mess-vectors.json). Photos are read on the phone only.

const ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const DAY_RX = /\b(mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|rsday|urday)?\b\.?/gi;
const ALLDAYS_RX = /\b(?:daily|every\s*day|all\s*days|fixed(?:\s*items?)?|common\s*items?)\b/gi;   // "Fixed Items" = every day
const MEAL_RX = [
  ['BREAKFAST', /\b(?:break\s*fast|b\s*\/\s*f|bfast)\b/gi],
  ['LUNCH', /\blunch\b/gi],
  ['SNACK', /\b(?:evening\s+snacks?|snacks?|hi[\s-]?tea|high\s+tea)\b/gi],
  ['DINNER', /\b(?:dinner|supper)\b/gi],
];
const TIME_RX = /\(?\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\s*(?:-|–|—|to)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?\s*\)?/gi;
// "08/12", "8-12-2026", "8th Dec", "08 December 2026" — never "2 eggs" or "2 Marie biscuits"
const DATE_RX = /\(?\b\d{1,2}(?:st|nd|rd|th)?(?:[./\-]\d{1,2}(?:[./\-]\d{2,4})?\b|[\s\-]*(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?(?:[\s,\-]*\d{4}\b)?)\)?/gi;
const ONE_TIME_RX = /\b\d{1,2}[:.]\d{2}\s*(?:am|pm)?\b|\b\d{1,2}\s*(?:am|pm)\b/gi;   // "7:30", "8 pm"
// between dishes: , ; : + / | • & _ new line, or ". " (photos often turn a comma into ":", "." or "_")
const SEP_RX = /[,;:+/|•&_\n]|\.\s/;

const has = (s, rx) => s.search(rx) >= 0;          // (search ignores a /g regex's lastIndex)
const noTimes = (s) => s.replace(TIME_RX, (m) => (/[:.]|am|pm/i.test(m) ? ' ' : m)).replace(ONE_TIME_RX, ' ');
const clean = (s) => noTimes(s).replace(DATE_RX, ' ');
const trimChars = (s, cs, start = true, end = true) => {
  let a = 0, b = s.length;
  while (start && a < b && cs.includes(s[a])) a++;
  while (end && b > a && cs.includes(s[b - 1])) b--;
  return s.slice(a, b);
};
const dayOf = (t) => ({ mon: 'MONDAY', tue: 'TUESDAY', wed: 'WEDNESDAY', thu: 'THURSDAY', fri: 'FRIDAY', sat: 'SATURDAY', sun: 'SUNDAY' })[t.toLowerCase().slice(0, 3)] || null;

const leftover = (s, rx) => clean(s.replace(rx, ' ')).replace(/[\s:\-–—.,()[\]|*#_]+/g, '').replace(/menu|day/gi, '');

/** "Monday", "MON 08/12", "Tuesday:" → that day; anything with more text in it isn't a day label. */
export function dayLabel(s) {
  const m = s.match(new RegExp(DAY_RX.source, 'i'));
  return m && !leftover(s, DAY_RX) ? dayOf(m[1]) : null;
}
/** "Breakfast", "LUNCH (12:30-2:00)", "Evening Snacks" → that meal. */
export function mealLabel(s) {
  const f = MEAL_RX.find(([, rx]) => has(s, rx) && !leftover(s, rx));
  return f ? f[0] : null;
}
/** "Fixed Items", "Daily", "Common items" → a row / column that's served every day. */
export const allDaysLabel = (s) => has(s, ALLDAYS_RX) && !leftover(s, ALLDAYS_RX);
/** Dishes in a piece of text: split on , ; : + / | • & _ and new lines; times and stray punctuation dropped. */
export const dishes = (s) => noTimes(s).split(SEP_RX)
  .map((x) => trimChars(x.trim(), '-–—:.*·() ').replace(/\s{2,}/g, ' ').trim())
  .map((x) => (x.lastIndexOf('(') > x.lastIndexOf(')') ? `${x})` : x))
  .filter((x) => x.length >= 2 && /\p{L}/u.test(x));

function add(acc, days, meal, items) {
  if (!items.length) return;
  for (const d of days) {
    const k = `${d}|${meal}`;
    if (!acc.has(k)) acc.set(k, []);
    const l = acc.get(k);
    for (const x of items) if (!l.some((y) => y.toLowerCase() === x.toLowerCase())) l.push(x);
  }
}
const result = (acc, skipped) => ({ menu: Object.fromEntries(acc), skipped });

/** Text with day and meal names as headings (same shapes the phone reads), or a tab-separated table. */
export function fromText(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  if (lines.filter((l) => (l.match(/\t/g) || []).length >= 2).length >= 2) {
    const t = fromTable(lines.filter((l) => l.trim()).map((l) => l.split('\t')));
    if (t) return t;
  }
  const acc = new Map(), skipped = [];
  let days = null, meal = null;
  for (const raw of lines) {
    const line = trimChars(raw.trim(), '-•*·●▪ ', true, false).replace(/^\d{1,2}[.)]\s+/, '');
    if (!line.trim()) continue;
    const mk = (m, d, ml) => ({ a: m.index, z: m.index + m[0].length - 1, days: d, meal: ml });
    const marks = [
      ...[...line.matchAll(DAY_RX)].map((m) => mk(m, [dayOf(m[1])], null)),
      ...[...line.matchAll(ALLDAYS_RX)].map((m) => mk(m, ORDER, null)),
      ...MEAL_RX.flatMap(([k, rx]) => [...line.matchAll(rx)].map((m) => mk(m, null, k))),
    ].sort((x, y) => x.a - y.a);
    // "Mon-Wed" / "Monday to Friday": a range of days
    const merged = [];
    for (const m of marks) {
      const prev = merged[merged.length - 1];
      if (prev && prev.days && m.days && prev.days.length === 1 && m.days.length === 1 && /^\s*(?:-|–|to)\s*$/i.test(line.slice(prev.z + 1, m.a))) {
        const a = ORDER.indexOf(prev.days[0]), b = ORDER.indexOf(m.days[0]);
        merged[merged.length - 1] = { a: prev.a, z: m.z, days: ORDER.slice(Math.min(a, b), Math.max(a, b) + 1), meal: null };
      } else merged.push(m);
    }
    let pos = 0, dayOnly = merged.length > 0 && merged.every((m) => m.days);
    const take = (seg) => {
      const items = dishes(clean(seg));
      if (!items.length) return;
      if (days && meal) add(acc, days, meal, items); else skipped.push(seg.trim());
      dayOnly = false;
    };
    for (const m of merged) {
      take(line.slice(pos, m.a));
      if (m.days) days = m.days;
      if (m.meal) meal = m.meal;
      pos = m.z + 1;
    }
    const rest = line.slice(pos);
    if (merged.length && !dishes(clean(rest)).length && dayOnly) meal = null;   // a day heading: its meals follow
    take(rest);
  }
  return result(acc, skipped);
}

function fromTable(rows) {
  const acc = new Map();
  const header = rows.findIndex((r) => r.filter((c) => dayLabel(c)).length >= 3 || r.filter((c) => mealLabel(c)).length >= 2);
  if (header < 0) return null;
  const hd = rows[header], idx = hd.map((_, i) => i);
  const dayCols = idx.filter((i) => dayLabel(hd[i]));
  const firstOf = (r, f) => { for (const c of r) { const v = f(c); if (v) return v; } return null; };
  // a "Fixed Items" row / column counts for every day; it's added after each day's own dishes
  const daysIn = (s) => { const d = dayLabel(s); return d ? [d] : allDaysLabel(s) ? ORDER : null; };
  for (const fixed of [false, true]) {
    if (dayCols.length >= 3) {
      for (const r of rows.slice(header + 1)) {
        const m = firstOf(r, mealLabel); if (!m) continue;
        for (const c of idx) { const ds = daysIn(hd[c]); if (ds && (ds.length > 1) === fixed) add(acc, ds, m, dishes(r[c] ?? '')); }
      }
    } else {
      const mealCols = idx.filter((i) => mealLabel(hd[i]));
      for (const r of rows.slice(header + 1)) {
        const ds = firstOf(r, daysIn); if (!ds || (ds.length > 1) !== fixed) continue;
        for (const c of mealCols) add(acc, ds, mealLabel(hd[c]), dishes(r[c] ?? ''));
      }
    }
  }
  return acc.size ? result(acc, []) : null;
}
