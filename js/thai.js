// Thai: the same daily lesson, quiz, letters, guide, words and tracing as the phone (own red / navy / gold look).
import { st, h, register, changed, render, toast, JRandom, shuffled, epochDay, floorMod } from './core.js?v=5.4.1';
import * as D from './data.js?v=5.4.1';
import { WORDS, LETTERS, PHRASES, TONES } from './content/thai.js?v=5.4.1';

const CLS = { MID: ['Mid class', 'gold'], HIGH: ['High class', 'red'], LOW: ['Low class', 'navy'] };
const GUIDE = [
  ['big', 'Thai in one minute', `Thai has no spaces between words, no verb endings and no plurals — you string words together. What it does have is <b>tones</b>: the same syllable means different things depending on its pitch, so “mài”, “mâi” and “mǎi” are new, not, and silk. Spelling tells you the tone, which is why letters come in three <b>classes</b>. Learn a handful of everyday words, the polite endings and the tone rules, and you can already get around.`],
  ['polite', 'Sounding polite: ครับ and ค่ะ', `End almost every sentence with a polite particle. Men say <b>ครับ (khráp)</b>; women say <b>ค่ะ (khâ)</b> for statements and <b>คะ (khá)</b> for questions. “Thank you” becomes ขอบคุณครับ / ขอบคุณค่ะ. Men say <b>ผม (phǒm)</b> for “I”, women <b>ฉัน (chǎn)</b>.`],
  ['tones', 'The five tones', null],
  ['classes', 'Letter classes decide the tone', `Every consonant is <b>mid</b>, <b>high</b> or <b>low</b> class. With no tone mark: mid and low class give a mid tone on a long open syllable; high class gives a rising tone. A syllable that ends in p, t or k (a “dead” syllable) is low tone for mid and high class. With ่ (mái èek): mid and high → low tone, low class → falling. With ้ (mái thoo): mid and high → falling, low class → high. Look at the Letters tab: each letter shows its class.`],
  ['vowels', 'Vowels wrap around consonants', `Vowels can sit after (กา gaa), before (เก gee), above (กิ gì) or below (กุ gù) the consonant — or around it (เกา gao). You always <i>say</i> the consonant first, whatever the vowel’s position. Short and long versions of a vowel are different words: ขาว (khǎao, white) vs เขา (khǎo, he).`],
  ['sentences', 'Build your own sentences', `Word order is like English: subject – verb – object. ผมกินข้าว (phǒm gin khâao) = I eat rice. Put <b>ไม่ (mâi)</b> before the verb to make it negative: ผมไม่กินข้าว. Add <b>ไหม (mǎi)</b> at the end to make a yes/no question: คุณกินข้าวไหม = Do you eat rice? Answer by repeating the verb: กิน (yes) or ไม่กิน (no).`],
  ['numbers', 'Numbers 1–99', null],
  ['plan', 'A plan that works', `Ten minutes a day beats an hour on Sunday. Do today’s lesson, say every word out loud, trace the letter of the day, and once a week read the My words list aloud. After a month you’ll know 150 words, all the consonants and how tones are written.`],
];

// ---------------- lesson logic (Thai.kt) ----------------
const known = (doc) => doc.thaiKnown || [];
const learnedBefore = (doc, day) => new Set(known(doc).filter((k) => (k.split('|')[0] || day) < day).map((k) => k.slice(k.indexOf('|') + 1)));
const learned = (doc) => new Set(known(doc).map((k) => k.slice(k.indexOf('|') + 1)));
export function wordsFor(dayMs, before) {
  const fresh = WORDS.filter((w) => !before.has(w.thai));
  if (fresh.length >= 5) return fresh.slice(0, 5);
  const review = shuffled(WORDS.filter((w) => before.has(w.thai)), new JRandom(epochDay(dayMs)));
  return [...fresh, ...review].slice(0, 5);
}
const letterFor = (dayMs) => LETTERS[floorMod(epochDay(dayMs), LETTERS.length)];
const phraseFor = (dayMs) => PHRASES[floorMod(epochDay(dayMs) * 7, PHRASES.length)];
export function quiz(dayMs, words) {
  const rnd = new JRandom(epochDay(dayMs) * 31 + 7);
  return words.map((w) => {
    const wrong = [...new Set(shuffled(WORDS.filter((x) => x.en !== w.en), rnd).map((x) => x.en))].slice(0, 3);
    const opts = shuffled([...wrong, w.en], rnd);
    return { prompt: w.thai, roman: w.roman, options: opts, answer: opts.indexOf(w.en) };
  });
}
const done = (doc, day) => (doc.thaiDays || []).includes(day);
function streak(doc) { let d = D.startOfDay(); if (!done(doc, D.isoDate(d))) d = D.addDays(d, -1); let n = 0; while (done(doc, D.isoDate(d))) { n++; d = D.addDays(d, -1); } return n; }
export function thaiNumber(n) {
  const th = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'], ro = ['sǔun', 'nùeng', 'sǎawng', 'sǎam', 'sìi', 'hâa', 'hòk', 'jèt', 'bpàet', 'gâo'];
  if (n < 10) return [th[n], ro[n]];
  const t = Math.floor(n / 10), u = n % 10;
  const [tt, tr] = t === 1 ? ['สิบ', 'sìp'] : t === 2 ? ['ยี่สิบ', 'yîi-sìp'] : [th[t] + 'สิบ', `${ro[t]}-sìp`];
  const [ut, ur] = u === 0 ? ['', ''] : u === 1 ? ['เอ็ด', 'èt'] : [th[u], ro[u]];
  return [tt + ut, ur ? `${tr}-${ur}` : tr];
}

// ---------------- voice ----------------
function speak(text) {
  const s = window.speechSynthesis; if (!s) return toast('This browser can’t speak');
  const v = s.getVoices().find((x) => x.lang?.toLowerCase().startsWith('th'));
  if (!v) toast('No Thai voice in this browser — Edge has one built in; on Windows add Thai under Settings → Time & language → Speech');
  const u = new SpeechSynthesisUtterance(text.replace(/…/g, '').replace(/\//g, ' ')); u.lang = 'th-TH'; if (v) u.voice = v; u.rate = 0.85;
  s.cancel(); s.speak(u);
}
const say = (t) => `<button class="say" data-a="thSay" data-t="${h(t)}" title="Listen">🔊</button>`;

// ---------------- tracing (TraceScore in Thai.kt) ----------------
const GRID = 72, PEN = 3.6;
function glyph(ctx, ch, size) {
  let fs = size * 0.8;
  ctx.font = `${fs}px sans-serif`;
  let m = ctx.measureText(ch), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, hgt = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  if (Math.max(w, hgt) > size * 0.7) { fs = fs * size * 0.7 / Math.max(w, hgt); ctx.font = `${fs}px sans-serif`; m = ctx.measureText(ch); w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; hgt = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent; }
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(ch, (size - w) / 2 + m.actualBoundingBoxLeft, (size - hgt) / 2 + m.actualBoundingBoxAscent);
}
function mask(ch) {
  const c = document.createElement('canvas'); c.width = c.height = GRID;
  const x = c.getContext('2d'); x.fillStyle = '#000'; glyph(x, ch, GRID);
  const px = x.getImageData(0, 0, GRID, GRID).data, out = new Array(GRID * GRID);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4 + 3] > 90;
  return out;
}
export function traceScore(m, strokes, radius = PEN) {
  const ink = m.filter(Boolean).length, pts = [];
  const step = Math.max(0.5, radius / 2);
  for (const s of strokes) { if (s.length < 2) { pts.push(...s); continue; } for (let i = 0; i < s.length - 1; i++) { const [x0, y0] = s[i], [x1, y1] = s[i + 1]; const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / step)); for (let k = 0; k < n; k++) pts.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]); } pts.push(s[s.length - 1]); }
  if (!ink || !pts.length) return { coverage: 0, accuracy: 0 };
  const r = Math.ceil(radius), r2 = radius * radius, near = radius * 0.65, n2 = near * near, nr = Math.ceil(near), cov = new Array(GRID * GRID).fill(false);
  let on = 0;
  for (const [px, py] of pts) {
    const cx = Math.trunc(px), cy = Math.trunc(py);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r2) continue; const x = cx + dx, y = cy + dy; if (x >= 0 && x < GRID && y >= 0 && y < GRID) cov[y * GRID + x] = true; }
    let hit = false;
    for (let dy = -nr; dy <= nr && !hit; dy++) for (let dx = -nr; dx <= nr; dx++) { if (dx * dx + dy * dy > n2) continue; const x = cx + dx, y = cy + dy; if (x >= 0 && x < GRID && y >= 0 && y < GRID && m[y * GRID + x]) { hit = true; break; } }
    if (hit) on++;
  }
  let got = 0; for (let i = 0; i < m.length; i++) if (m[i] && cov[i]) got++;
  return { coverage: got / ink, accuracy: on / pts.length };
}
const passed = (r) => r.coverage >= 0.6 && r.accuracy >= 0.7;
const stars = (r) => (!passed(r) ? 0 : r.coverage >= 0.85 && r.accuracy >= 0.88 ? 3 : r.coverage >= 0.72 ? 2 : 1);

let pad = null;   // the tracing pad on screen
function padHtml(ch, id = 'tracePad') {
  return `<div class="tracewrap"><canvas id="${id}" data-ch="${h(ch)}" width="320" height="320"></canvas><div id="${id}Msg" class="tracemsg"></div></div>
  <div class="row gap"><button data-a="thClear">Clear</button><button data-a="thGuide">${st.ui.thNoGuide ? 'Show guide' : 'Hide guide'}</button><span class="grow"></span><button class="tprimary" data-a="thCheck">Check</button></div>`;
}
function setupPad() {
  const c = document.getElementById('tracePad'); if (!c) { pad = null; return; }
  const ch = c.dataset.ch, size = c.width, ctx = c.getContext('2d');
  pad = { c, ch, strokes: [], drawing: false };
  const draw = () => {
    ctx.clearRect(0, 0, size, size); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#E6DEC8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size); ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2); ctx.stroke();
    if (!st.ui.thNoGuide) { ctx.fillStyle = 'rgba(201,162,39,.38)'; glyph(ctx, ch, size); }
    ctx.strokeStyle = pad.ok ? '#A51931' : '#2D2A4A'; ctx.lineWidth = size * PEN * 2 / GRID; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of pad.strokes) { ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]); for (const p of s.slice(1)) ctx.lineTo(p[0], p[1]); if (s.length === 1) ctx.lineTo(s[0][0] + 0.1, s[0][1]); ctx.stroke(); }
  };
  pad.draw = draw;
  const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * size / r.width, (e.clientY - r.top) * size / r.height]; };
  c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); pad.drawing = true; pad.ok = false; pad.strokes.push([pos(e)]); draw(); };
  c.onpointermove = (e) => { if (!pad.drawing) return; pad.strokes[pad.strokes.length - 1].push(pos(e)); draw(); };
  c.onpointerup = c.onpointercancel = () => { pad.drawing = false; };
  draw();
}

// ---------------- views ----------------
function wrap(inner) {
  const doc = st.doc, s = streak(doc), tab = st.ui.thTab || 'today';
  return `<div class="thai">
    <header class="thai-head"><div class="row gap"><span class="grow gold-soft">ภาษาไทย</span><span class="streakpill">${s ? `🔥 ${s}-day streak` : 'Start your streak'}</span></div>
      <h2>เรียนภาษาไทย</h2><p>Learn Thai · ${learned(doc).size} of ${WORDS.length} words · ${(doc.thaiGuide || []).length}/${GUIDE.length} guide sections</p><div class="flag"></div></header>
    <div class="thai-tabs">${[['today', 'Today'], ['trace', 'Trace'], ['guide', 'Guide'], ['letters', 'Letters'], ['words', 'My words']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="thTab" data-v="${k}">${l}</button>`).join('')}</div>
    ${inner}</div>`;
}
function today() {
  const doc = st.doc, dayMs = D.startOfDay(), day = D.isoDate(dayMs);
  const words = wordsFor(dayMs, learnedBefore(doc, day)), letter = letterFor(dayMs), phrase = phraseFor(dayMs), isDone = done(doc, day);
  const qs = quiz(dayMs, words), ans = st.ui.thAns || {};
  const right = qs.filter((q, i) => ans[i] === q.answer).length, answered = Object.keys(ans).length;
  return `<div class="tcard goldcard"><h3>${isDone ? 'Today’s lesson is done ✓' : 'Today’s lesson'}</h3><p class="tmuted">${isDone ? 'Come back tomorrow for 5 new words.' : 'Learn 5 words, a letter and a phrase, then get 4 of 5 right to keep your streak.'}</p></div>
  <div class="tcard"><h3>1 · 5 new words</h3>${words.map((w) => `<div class="word">${say(w.thai)}<div class="grow"><span class="th">${h(w.thai)}</span> <span class="roman">${h(w.roman)}</span><div>${h(w.en)}</div></div></div>`).join('')}</div>
  <div class="tcard"><h3>2 · Letter of the day</h3><div class="row gap"><span class="bigletter ${CLS[letter.cls][1]}">${h(letter.ch)}</span><div class="grow"><b>${h(letter.name)}</b><div>Key word: ${h(letter.meaning)} · sound: ${h(letter.sound)}</div><span class="clspill ${CLS[letter.cls][1]}">${CLS[letter.cls][0]}</span></div>${say(letter.ch)}</div>
    <h4>Trace it</h4>${padHtml(letter.ch)}</div>
  <div class="tcard"><h3>3 · Phrase of the day</h3><div class="row gap"><div class="grow"><span class="th">${h(phrase.thai)}</span><div class="roman">${h(phrase.roman)}</div><div>${h(phrase.en)}</div></div>${say(phrase.thai)}</div>${phrase.tip ? `<p class="tip">💡 ${h(phrase.tip)}</p>` : ''}</div>
  <div class="tcard"><h3>4 · Quick check ${isDone ? '✓' : ''}</h3>
    ${qs.map((q, i) => `<div class="q"><div><span class="th">${h(q.prompt)}</span> <span class="roman">${h(q.roman)}</span></div><div class="opts">${q.options.map((o, j) => {
      const a = ans[i]; const cls = a == null ? '' : j === q.answer ? 'right' : j === a ? 'wrong' : '';
      return `<button class="opt ${cls}" ${a != null ? 'disabled' : ''} data-a="thAns" data-q="${i}" data-o="${j}">${h(o)}</button>`; }).join('')}</div></div>`).join('')}
    ${answered === qs.length ? `<p><b>${right}/5 right.</b> ${right >= 4 ? (isDone ? 'Lesson done ✓' : '') : 'Need 4 — try again.'}</p>${right < 4 ? '<button data-a="thRetry">Try again</button>' : ''}` : ''}</div>`;
}
function trace() {
  const doc = st.doc, sel = st.ui.thLetter || letterFor(D.startOfDay()).ch, i = LETTERS.findIndex((l) => l.ch === sel), l = LETTERS[Math.max(0, i)];
  const traced = Object.keys(doc.thaiTraced || {}).filter((k) => LETTERS.some((x) => x.ch === k)).length;
  return `<div class="tcard goldcard"><h3>Trace the letters</h3><p class="tmuted">${traced} of 44 traced${(doc.thaiTraceDays || []).includes(D.isoDate(Date.now())) ? ' · traced today ✓' : ''}</p></div>
  <div class="tcard"><div class="row gap"><span class="bigletter ${CLS[l.cls][1]}">${h(l.ch)}</span><div class="grow"><b>${h(l.name)}</b><div>“${h(l.meaning)}” · ${h(l.sound)}</div></div>${say(l.ch)}</div>${padHtml(l.ch)}
    <div class="row gap"><button data-a="thLetterStep" data-v="-1">← Previous</button><span class="grow"></span><button class="tprimary" data-a="thLetterStep" data-v="1">Next letter →</button></div></div>
  <div class="lettergrid">${LETTERS.map((x) => `<button class="${x.ch === l.ch ? 'on' : ''} ${(doc.thaiTraced || {})[x.ch] ? 'done' : ''}" data-a="thPickLetter" data-v="${h(x.ch)}">${h(x.ch)}</button>`).join('')}</div>`;
}
function guide() {
  const doc = st.doc, read = doc.thaiGuide || [];
  return GUIDE.map(([id, title, body]) => `<div class="tcard"><h3>${read.includes(id) ? '✓ ' : ''}${h(title)}</h3>${body ? `<p>${body}</p>` : ''}
    ${id === 'tones' ? TONES.map((t) => `<div class="word">${say(t.thai)}<svg viewBox="0 0 60 30" class="tone"><polyline points="${t.shape.map((y, i) => `${5 + i * 25},${30 - y * 28}`).join(' ')}" fill="none" stroke="#A51931" stroke-width="3" stroke-linecap="round"/></svg><div class="grow"><b>${h(t.name)}</b> <span class="th">${h(t.thai)}</span> <span class="roman">${h(t.roman)}</span><div class="tmuted">${h(t.how)} · ${h(t.mark)}</div></div></div>`).join('') : ''}
    ${id === 'numbers' ? `<p>Learn 0–10 and you can count to 99. Ten is สิบ (sìp); 20 is ยี่สิบ (yîi-sìp); a 1 at the end of a bigger number is เอ็ด (èt).</p><input type="range" id="thNum" min="1" max="99" value="${st.ui.thNum || 21}" class="wide"><div class="numout" id="thNumOut">${numOut(st.ui.thNum || 21)}</div>` : ''}
    ${read.includes(id) ? '' : `<button data-a="thRead" data-v="${id}">Mark as read</button>`}</div>`).join('');
}
const numOut = (n) => { const [t, r] = thaiNumber(n); return `<b>${n}</b> <span class="th">${h(t)}</span> <span class="roman">${h(r)}</span> ${say(t)}`; };
function letters() {
  const sel = st.ui.thInfo || letterFor(D.startOfDay()).ch, l = LETTERS.find((x) => x.ch === sel);
  return `<div class="tcard"><div class="row gap"><span class="bigletter ${CLS[l.cls][1]}">${h(l.ch)}</span><div class="grow"><b>${h(l.name)}</b><div>“${h(l.meaning)}” · sound: ${h(l.sound)}</div><span class="clspill ${CLS[l.cls][1]}">${CLS[l.cls][0]}</span></div>${say(l.ch)}</div></div>
  <div class="lettergrid">${LETTERS.map((x) => `<button class="cls-${x.cls.toLowerCase()} ${x.ch === sel ? 'on' : ''}" data-a="thInfo" data-v="${h(x.ch)}">${h(x.ch)}</button>`).join('')}</div>`;
}
function myWords() {
  const doc = st.doc, l = learned(doc);
  const groups = {}; for (const w of WORDS) if (l.has(w.thai)) (groups[w.topic] ||= []).push(w);
  return `<div class="tcard goldcard"><h3>${l.size} words learned</h3><p class="tmuted">${(doc.thaiDays || []).length} lessons done</p></div>` +
    (Object.entries(groups).map(([t, ws]) => `<div class="tcard"><h3>${h(t)}</h3>${ws.map((w) => `<div class="word">${say(w.thai)}<div class="grow"><span class="th">${h(w.thai)}</span> <span class="roman">${h(w.roman)}</span><div>${h(w.en)}</div></div></div>`).join('')}</div>`).join('') || '<div class="tcard"><p>Finish today’s lesson and your words collect here.</p></div>');
}

register({
  nav: [['thai', '🐘', 'Thai']],
  views: { thai: () => wrap(({ today, trace, guide, letters, words: myWords }[st.ui.thTab || 'today'] || today)()) },
  after: { thai: setupPad },
  actions: {
    thTab(el) { st.ui.thTab = el.dataset.v; render(); },
    thSay(el) { speak(el.dataset.t); },
    thAns(el) {
      const doc = st.doc, a = st.ui.thAns ||= {}; a[el.dataset.q] = Number(el.dataset.o);
      const dayMs = D.startOfDay(), day = D.isoDate(dayMs), words = wordsFor(dayMs, learnedBefore(doc, day)), qs = quiz(dayMs, words);
      if (Object.keys(a).length === qs.length && qs.filter((q, i) => a[i] === q.answer).length >= 4 && !done(doc, day)) {
        const k = learned(doc); doc.thaiKnown ||= []; doc.thaiDays ||= [];
        for (const w of words) if (!k.has(w.thai)) doc.thaiKnown.push(`${day}|${w.thai}`);
        doc.thaiDays.push(day); toast('🎉 Lesson done — streak kept'); changed(); return;
      }
      render();
    },
    thRetry() { st.ui.thAns = {}; render(); },
    thRead(el) { const doc = st.doc; doc.thaiGuide ||= []; if (!doc.thaiGuide.includes(el.dataset.v)) doc.thaiGuide.push(el.dataset.v); changed(); },
    'input:thNum'(el) { st.ui.thNum = Number(el.value); document.getElementById('thNumOut').innerHTML = numOut(st.ui.thNum); },
    thInfo(el) { st.ui.thInfo = el.dataset.v; render(); },
    thPickLetter(el) { st.ui.thLetter = el.dataset.v; render(); },
    thLetterStep(el) { const cur = st.ui.thLetter || letterFor(D.startOfDay()).ch, i = LETTERS.findIndex((l) => l.ch === cur); st.ui.thLetter = LETTERS[floorMod(i + Number(el.dataset.v), LETTERS.length)].ch; render(); },
    thClear() { if (pad) { pad.strokes = []; pad.ok = false; pad.draw(); document.getElementById('tracePadMsg').textContent = ''; } },
    thGuide() { st.ui.thNoGuide = !st.ui.thNoGuide; render(); },
    thCheck() {
      if (!pad) return;
      const k = GRID / pad.c.width, r = traceScore(mask(pad.ch), pad.strokes.map((s) => s.map(([x, y]) => [x * k, y * k])));
      const msg = document.getElementById('tracePadMsg');
      if (passed(r)) {
        pad.ok = true; pad.draw(); msg.textContent = '★'.repeat(stars(r)) + '  Well traced!'; msg.className = 'tracemsg ok';
        const doc = st.doc; doc.thaiTraced ||= {}; doc.thaiTraceDays ||= [];
        doc.thaiTraced[pad.ch] = (doc.thaiTraced[pad.ch] || 0) + 1; const day = D.isoDate(Date.now()); if (!doc.thaiTraceDays.includes(day)) doc.thaiTraceDays.push(day);
        speak(pad.ch); setTimeout(changed, 900);
      } else { msg.textContent = r.coverage < 0.6 ? `Cover more of the letter · ${Math.round(r.coverage * 100)}%` : `Stay on the lines · ${Math.round(r.accuracy * 100)}% on`; msg.className = 'tracemsg'; }
    },
  },
});
