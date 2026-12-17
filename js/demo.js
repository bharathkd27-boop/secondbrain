// Sample data for "Try it with sample data" — never synced anywhere.
import { at, addDays, startOfDay, chaseAt, isoDate } from './data.js?v=6.2';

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
      { id: nid(), title: 'Placement committee meeting', cat: 'PC', tag: 'ADMIN', due: at(addDays(t, 2), 17 * 60), hasTime: true, done: false, created: n },
      { id: nid(), title: 'Guesstimates: 5 a day', cat: 'PC', tag: 'PREP', due: at(t, 21 * 60), hasTime: false, done: false, created: n, rep: 1 },
      { id: nid(), title: 'Laundry', cat: 'HEALTH', due: at(t, 9 * 60), hasTime: false, done: true, doneAt: n - 3600000, created: n, rep: 7 },
    ],
    notes: [{ id: nid(), text: 'GD topics to read: EV policy, UPI abroad, AI in hiring.', time: n - 7200000 }],
    expenses: [
      { id: nid(), amount: 240, what: 'Zomato biryani', cat: 'Food', time: at(t, 13 * 60), src: 'SBI', place: '', splits: [] },
      { id: nid(), amount: 60, what: 'Auto', cat: 'Travel', time: at(t, 9 * 60), src: 'CASH', place: '', splits: [] },
      { id: nid(), amount: 899, what: 'Formal shirt', cat: 'Shopping', time: at(addDays(t, -3), 18 * 60), src: 'HDFC', place: '', splits: [] },
      { id: nid(), amount: 1899, what: 'Myntra jacket', cat: 'Shopping', time: at(addDays(t, -1), 20 * 60), src: 'SBI', place: '', splits: [], card: 9001 },
      { id: nid(), amount: 450, what: 'Swiggy', cat: 'Food', time: at(t, 12 * 60), src: 'SBI', place: '', splits: [], card: 9001 },
    ],
    // v6.2 sample budgets, a recurring payment and the three kinds of habit (made-up)
    budgets: { 'All spending': 12000, Food: 3000, Shopping: 2500 },
    recurring: [{ id: 9700, w: 'Spotify', a: 119, c: 'Fun', s: d(-40), src: 'SBI', lg: [] }],
    habits: [
      { id: 9800, n: 'Read 20 min', e: '📖', d: [], s: d(-60) },
      { id: 9801, n: 'Drink 8 glasses of water', e: '💧', d: [], s: d(-60), x: 8 },
      { id: 9802, n: 'Skincare', e: '🧴', d: [], s: d(-60), x: 3, st: ['Face wash', 'Moisturizer', 'Sunscreen'] },
    ],
    habitChecks: Array.from({ length: 60 }, (_, i) => i + 1).flatMap((k) => [k % 5 ? `${d(-k)}|9800` : null, k % 3 ? `${d(-k)}|9801` : null, k % 4 ? `${d(-k)}|9802` : null]).filter(Boolean),
    habitCounts: { [`${d(0)}|9801`]: 3 },
    moods: Array.from({ length: 40 }, (_, i) => ({ id: 9900 + i, t: at(addDays(t, -i - 1), 21 * 60), m: ['GOOD', 'CALM', 'GREAT', 'TIRED', 'OKAY', 'STRESSED', 'GOOD', 'LOW'][i % 8], n: '' })),
    moves: [
      { id: 9200, t: n - 86400000 * 5, type: 'ADJUST', to: 'SBI', a: 18500, n: 'Balance set to ₹18,500' },
      { id: 9201, t: n - 3600000, type: 'TRANSFER', from: 'SBI', a: 2000, n: '💳 HDFC Millennia bill' },
    ],
    // v5.8 sample revision, concept journal and reels (made-up)
    revLog: [['eco-mpt', -9, 1], ['eco-mpt', -8, 1], ['fin-wacc', -3, 0], ['mkt-stp', -1, 1], ['eco-cad', 0, 1], ['fin-npv', 0, 1], ['ib-tariff', 0, 0]]
      .map(([c, back, ok], i) => ({ id: 9500 + i, t: at(addDays(t, back), 8 * 60 + i), c, ok: !!ok })),
    conceptNotes: [{ id: 9600, t: at(addDays(t, -2), 22 * 60), c: 'mkt-pricing', h: 'Quick commerce apps deepen discounts in metro cities', u: '', x: 'Penetration pricing to win share before raising fees; works only if habits stick.' }],
    reels: Object.fromEntries([[1, 25, 10, 'L'], [2, 40, 0], [3, 30, 20, 'S'], [4, 20, 0], [5, 35, 0], [6, 15, 30, 'S'], [7, 30, 0],
      [8, 60, 30, 'S'], [9, 70, 0], [10, 55, 0], [11, 80, 20, 'S'], [12, 45, 0], [13, 65, 0], [14, 50, 0]].map(([b, i, y, s]) => [d(-b), { i, y, s: s || null, m: null }])),
    // v5.5 sample deep-focus history (made-up)
    focusTarget: 25, focusChecked: isoDate(addDays(t, -((new Date(t).getDay() + 6) % 7) - 7)),
    focusSessions: [[1, 34, 'VIDEO'], [2, 28, 'BOOK'], [4, 31, 'BOOK'], [5, 26, 'VIDEO'], [8, 40, 'BOOK'], [9, 22, 'READ'], [15, 29, 'BOOK'], [22, 18, 'VIDEO'], [30, 15, 'BOOK']]
      .map(([back, m, k], i) => ({ id: 9300 + i, s: at(addDays(t, -back), 21 * 60), e: at(addDays(t, -back), 21 * 60) + m * 60000, m, tg: 25,
        n: k === 'BOOK' ? 'Thinking, Fast and Slow' : k === 'VIDEO' ? 'Damodaran: Valuation lecture' : 'The Ken: quick commerce', k, p: k === 'BOOK' ? 14 : 0, x: '' })),
    focusQueue: [
      { id: 9401, n: 'Thinking, Fast and Slow', k: 'BOOK', m: 360, d: false, t: 1, u: '' },
      { id: 9402, n: 'The Ken: Why quick commerce burns cash', k: 'READ', m: 22, d: false, t: 2, u: '' },
      { id: 9403, n: 'Aswath Damodaran: Valuation lecture 3', k: 'VIDEO', m: 78, d: false, t: 3, u: '' },
    ],
    // v5.4 sample credit cards (made-up)
    cards: [
      { id: 9001, n: 'HDFC Millennia', l4: '4821', lim: 75000, sd: 20, dd: new Date(addDays(t, 2)).getDate(), bill: 6240, min: 320, note: '5% back on Swiggy', t: n,
        entries: [{ id: 9101, t: n - 3600000, type: 'PAY', a: 2000, n: '', from: 'SBI', mv: 9201 }],
        emis: [{ id: 9301, n: 'iPhone 15', m: 6650, of: 12, p: 4, x: '' }, { id: 9302, n: 'Course fee', m: 3000, of: 3, p: 3, x: '' }] },
      { id: 9002, n: 'Axis Neo', l4: '', lim: 40000, dd: 12, bill: 0, min: 0, note: '', t: n, entries: [], emis: [] },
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
