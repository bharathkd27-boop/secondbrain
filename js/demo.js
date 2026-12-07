// Sample data for "Try it with sample data" — never synced anywhere.
import { at, addDays, startOfDay, chaseAt, isoDate } from './data.js?v=5.3.1';

export function sampleDoc() {
  const t = startOfDay(), n = Date.now();
  let id = n - 100000;
  const nid = () => ++id;
  const d = (k) => isoDate(addDays(t, k));
  return {
    v: 3, userName: 'Mooonlight', lastSource: 'SBI',
    tasks: [
      { id: nid(), title: 'Deloitte JD review', cat: 'PC', due: at(t, 18 * 60), hasTime: true, done: false, created: n },
      { id: nid(), title: 'CEG quiz', cat: 'CURRICULUM', due: at(addDays(t, 1), 10 * 60), hasTime: true, done: false, created: n },
      { id: nid(), title: 'Submit FM assignment', cat: 'CURRICULUM', due: at(addDays(t, 3), 9 * 60), hasTime: false, done: false, created: n },
      { id: nid(), title: 'Exam: MOS end-term', cat: 'CURRICULUM', due: at(addDays(t, 9), 9 * 60), hasTime: false, done: false, created: n },
      { id: nid(), title: 'BM report', cat: 'CURRICULUM', due: at(addDays(t, -1), 9 * 60), hasTime: false, done: false, created: n },
      { id: nid(), title: 'Laundry', cat: 'HEALTH', due: at(t, 9 * 60), hasTime: false, done: true, doneAt: n - 3600000, created: n, rep: 7 },
    ],
    notes: [{ id: nid(), text: 'GD topics to read: EV policy, UPI abroad, AI in hiring.', time: n - 7200000 }],
    expenses: [
      { id: nid(), amount: 240, what: 'Zomato biryani', cat: 'Food', time: at(t, 13 * 60), src: 'SBI', place: '', splits: [] },
      { id: nid(), amount: 60, what: 'Auto', cat: 'Travel', time: at(t, 9 * 60), src: 'CASH', place: '', splits: [] },
      { id: nid(), amount: 899, what: 'Formal shirt', cat: 'Shopping', time: at(addDays(t, -3), 18 * 60), src: 'HDFC', place: '', splits: [] },
    ],
    companies: [
      { id: nid(), name: 'Deloitte', contact: 'Asha Rao', phone: '', stage: 'UPDATES', next: chaseAt(0), attempts: 0, created: n, ptime: false, chT: false, dom: '',
        log: [{ t: n - 86400000 * 3, x: 'Added · Get on a call' }, { t: n - 86400000, x: 'Spoke — JD by Friday', w: 'Asha Rao (HR)' }], pocs: [{ n: 'Asha Rao', r: 'HR', p: '', e: '', x: '' }] },
      { id: nid(), name: 'KPMG', contact: '', phone: '', stage: 'CONFIRMED', next: chaseAt(0), attempts: 1, created: n, pdate: at(addDays(t, 1), 9 * 60 + 30), ptime: true, chT: false, dom: '',
        log: [{ t: n - 86400000 * 5, x: 'Added · Get on a call' }, { t: n - 86400000 * 2, x: 'Stage → Process dates confirmed' }], pocs: [] },
      { id: nid(), name: 'EY', contact: '', phone: '', stage: 'CONTACT', next: chaseAt(2), attempts: 2, created: n, ptime: false, chT: false, dom: '',
        log: [{ t: n - 86400000 * 4, x: 'Added · Get on a call' }, { t: n - 86400000, x: 'DNA (did not answer) · unanswered #2' }], pocs: [] },
    ],
    classes: [
      { id: nid(), c: 'Marketing of Services (MOS) · S5', d: d(0), s: 9 * 60, e: 10 * 60 + 30, room: 'Room-6' },
      { id: nid(), c: 'Competitive Strategy (CS) · S3', d: d(0), s: 12 * 60 + 30, e: 14 * 60, room: 'Room-5' },
    ],
    attendance: {},
    bookmarks: [
      { id: nid(), u: 'https://www.instagram.com/reel/Cx12ab/', t: '', n: 'Funny GD fails — show the batch 😂', tags: ['Fun'], a: n - 3600000, r: false },
      { id: nid(), u: 'https://hbr.org/2023/negotiation', t: '15 rules for negotiating a job offer', n: 'Read before final placement offers', tags: ['Placements', 'Read later'], a: n - 86400000, r: false },
      { id: nid(), u: 'https://youtu.be/abc', t: "Porter's five forces in 10 minutes", n: '', tags: ['Learning'], a: n - 2 * 86400000, r: true },
    ],
    bookmarkTags: ['Read later', 'Placements', 'Learning', 'Ideas', 'Fun'],
    journal: [{ id: nid(), t: n - 600000, x: 'Deloitte call went well; push KPMG for dates tomorrow.', d: 0 }],
    projects: [{ id: 1, n: 'PC work', c: 4291080442 }, { id: 2, n: 'Academics', c: 4288339926 }],
    timeEntries: [{ id: nid(), d: 'Case prep Deloitte', p: 1, s: n - 7200000, e: n - 3600000 }],
    messMenu: Object.fromEntries(['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].flatMap((d) => [
      [`${d}|BREAKFAST`, ['Poha', 'Boiled egg', 'Tea']], [`${d}|LUNCH`, ['Rice', 'Rajma', 'Aloo gobi', 'Roti', 'Curd']], [`${d}|DINNER`, ['Jeera rice', 'Dal tadka', 'Paneer butter masala', 'Roti']]])),
    newsFeed: { t: n - 25 * 60000, items: [
      { ti: 'RBI holds repo rate, signals room to cut in February', l: 'https://example.com/rbi', s: 'Mint', t: n - 3 * 3600000, su: 'The MPC kept the repo rate unchanged and changed its stance to neutral.', m: 3, k: 'NEWS' },
      { ti: 'India’s services exports hit a record in October', l: 'https://example.com/exports', s: 'The Hindu', t: n - 5 * 3600000, su: '', m: 4, k: 'NEWS' },
      { ti: 'How quick commerce rewired India’s grocery habit', l: 'https://example.com/qcom', s: 'The Ken', t: n - 26 * 3600000, su: 'A long look at dark stores, margins and what comes next.', m: 12, k: 'LONG' },
    ] },
    readLinks: [], savedNews: [],
  };
}
