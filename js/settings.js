// Settings: your name, goals, the phone's reminder switches (they sync to the phone), newspaper minutes, backup download.
import { st, h, register, changed, toast } from './core.js?v=5.3.1';
import * as D from './data.js?v=5.3.1';

const t2m = (v) => { const [a, b] = String(v || '').split(':').map(Number); return isFinite(a) ? a * 60 + (b || 0) : null; };
const m2t = (m) => (m == null ? '' : `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const SWITCHES = [
  ['classReminders', 'Class reminders (10 min before, “did you attend?”)', true],
  ['moneyReminder', 'Nightly money check', true],
  ['pcSummaryOn', 'PC daily summary', true, 'pcSummaryTime', 19 * 60],
  ['dayOn', 'End-of-day summary + jot / voice note', true, 'dayTime', 21 * 60 + 30],
  ['thaiReminder', 'Thai lesson nudge', true, 'thaiTime', 20 * 60],
  ['trackNudgeOn', 'Not-tracking reminder (20 min without a timer)', true],
  ['reviewReminder', 'Weekly review nudge (Sunday 7 PM)', true],
  ['sleepReminder', 'Sleep check-in (10 AM)', true],
  ['windDown', 'Wind-down reminder before bedtime', false],
];

function view() {
  const doc = st.doc, today = D.isoDate(Date.now()), ed = (doc.edzterLog || {})[today] || 0;
  return `<header class="head"><h2>Settings</h2></header>
  <section class="card"><form id="setForm">
    <label>Your name<input name="userName" value="${h(doc.userName || 'Mooonlight')}"></label>
    <div class="row gap wrap"><label>Water goal (ml)<input type="number" name="waterGoal" min="500" max="8000" step="250" value="${doc.waterGoal ?? 4000}"></label>
      <label>Sleep goal (hours)<input type="number" name="sleepGoal" min="4" max="12" step="0.25" value="${((doc.sleepGoal ?? 450) / 60).toFixed(2)}"></label>
      <label>Bedtime<input type="time" name="bedtime" value="${m2t((doc.bedtime ?? 1410) % 1440)}"></label>
      <label>Newspaper goal (min)<input type="number" name="edzterGoal" min="5" max="60" value="${doc.edzterGoal ?? 10}"></label></div>
    <h4>Phone reminders</h4><p class="muted small">These switches sync to your phone, which is where the reminders ring.</p>
    ${SWITCHES.map(([k, label, def, tk, tdef]) => `<div class="item"><label class="row gap grow"><input type="checkbox" name="${k}" ${(doc[k] ?? def) ? 'checked' : ''}> ${label}</label>${tk ? `<input type="time" name="${tk}" value="${m2t(doc[tk] ?? tdef)}">` : ''}</div>`).join('')}
    <div class="item"><span class="grow">Not-tracking reminder hours</span><input type="time" name="trackFrom" value="${m2t(doc.trackFrom ?? 540)}"> – <input type="time" name="trackTo" value="${m2t(doc.trackTo ?? 1320)}"></div>
    <div class="row"><span class="grow"></span><button class="primary">Save</button></div></form></section>
  <section class="card"><h3>📰 Newspaper today</h3><p>${ed} of ${doc.edzterGoal ?? 10} minutes${ed >= (doc.edzterGoal ?? 10) ? ' ✓' : ''}. On the phone it counts the time you spend in Edzter; here you can add minutes you read elsewhere.</p>
    <div class="chips">${[5, 10, 15].map((m) => `<button class="chipb" data-a="setEdz" data-v="${m}">+${m} min</button>`).join('')}</div></section>
  <section class="card"><h3>Backup</h3><p class="muted small">Download everything as a Second Brain backup file (plain JSON — keep it private). The phone can restore it in Settings → Backup.</p>
    <button data-a="setBackup">Download backup</button></section>
  <section class="card"><h3>Only on the phone</h3><p class="muted small">Reminders and notifications, home-screen widgets and the quick-settings tile, fingerprint lock, voice notes, the guided run, recording classes, importing the timetable PDF, Excel export, the news feed and opening Edzter.</p></section>`;
}

register({
  nav: [['settings', '⚙️', 'Settings']],
  views: { settings: view },
  forms: {
    setForm(fd) {
      const doc = st.doc;
      doc.userName = String(fd.get('userName')).trim() || 'Mooonlight';
      doc.waterGoal = Math.round(Number(fd.get('waterGoal')) || 4000);
      doc.sleepGoal = Math.round((Number(fd.get('sleepGoal')) || 7.5) * 60);
      doc.bedtime = t2m(fd.get('bedtime')) ?? 1410;
      doc.edzterGoal = Math.round(Number(fd.get('edzterGoal')) || 10);
      for (const [k, , , tk] of SWITCHES) { doc[k] = fd.get(k) === 'on'; if (tk && t2m(fd.get(tk)) != null) doc[tk] = t2m(fd.get(tk)); }
      if (t2m(fd.get('trackFrom')) != null) doc.trackFrom = t2m(fd.get('trackFrom'));
      if (t2m(fd.get('trackTo')) != null) doc.trackTo = t2m(fd.get('trackTo'));
      toast('Saved — the phone picks this up on its next sync'); changed();
    },
  },
  actions: {
    setEdz(el) { const doc = st.doc, k = D.isoDate(Date.now()); doc.edzterLog ||= {}; doc.edzterLog[k] = (doc.edzterLog[k] || 0) + Number(el.dataset.v); changed(); },
    setBackup() {
      const blob = new Blob([JSON.stringify(st.doc)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `SecondBrain-backup-${D.isoDate(Date.now())}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
  },
});
