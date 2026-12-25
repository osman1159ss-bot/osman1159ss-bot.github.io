/* =====================================================================
   Forty out of Forty · level check (logic only, no DOM)
   A short adaptive check per area sets a level 0-3. The level says which
   chapters the plan may skip, which problems are too easy to be useful,
   and in which week of the 16-week plan the student starts.
   Store key: placement = { areas: {A: {level, answers[], at, manual}}, cur, seen, applied, dismissed }
   ===================================================================== */
(function (root) {
  'use strict';
  const AREAS = ['A', 'C', 'G', 'N'];
  /* chapters of an area in three layers: what level 1 covers, what level 2 adds, what stays new for everyone */
  const LAYERS = {
    A: { base: ['ch01', 'ch03'], middle: ['ch02'] },
    C: { base: ['ch05', 'ch06'], middle: ['ch07', 'ch08', 'ch09', 'ch10'] },
    G: { base: ['ch13', 'ch14'], middle: ['ch15', 'ch16', 'ch17'] },
    N: { base: ['ch20', 'ch21'], middle: ['ch22'] },
  };
  const LEVELS = [
    { name: 'From the start', short: 'New to me' },
    { name: 'Foundations are there', short: 'Basics' },
    { name: 'JBMO Problems 1–2', short: 'Problems 1–2' },
    { name: 'Harder problems', short: 'Harder' },
  ];

  /* ------------------------------------------------------------ answers */
  function parseAnswer(s) {
    let t = String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, (c) => c.charCodeAt(0) - 0x6F0)
      .replace(/\u066B/g, '.').replace(/\u066C/g, '').replace(/[\u2212\u2013]/g, '-').replace(/[\u2044\u2215\u00F7]/g, '/')
      .replace(/[\s\u00B0\u200E\u200F]/g, '');
    t = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    const m = /^([+-]?\d+(?:\.\d+)?)(?:\/(\d+))?$/.exec(t);
    if (!m || (m[2] && +m[2] === 0)) return null;
    return +m[1] / (m[2] ? +m[2] : 1);
  }
  function isRight(q, given) { const a = parseAnswer(q.ans), b = parseAnswer(given); return b != null && Math.abs(a - b) < 1e-9; }

  /* ------------------------------------------------------------ the ladder of one area
     Level 1: one right answer is enough, two wrong end the check.
     Levels 2 and 3: best of three.  answers = [{q, l, ok}] in the order given. */
  const NEED = { 1: 1, 2: 2, 3: 2 }, MISS = 2;
  function ladder(answers) {
    let level = 0;
    for (const l of [1, 2, 3]) {
      const mine = answers.filter((x) => x.l === l);
      if (mine.filter((x) => x.ok).length >= NEED[l]) { level = l; continue; }
      if (mine.filter((x) => !x.ok).length >= MISS) return { level, done: true, next: null };
      return { level, done: false, next: l };
    }
    return { level, done: true, next: null };
  }
  /* next question: right level, longest unseen first, then a chapter not asked yet */
  function nextQuestion(bank, area, answers, seen) {
    const st = ladder(answers);
    if (st.done) return null;
    const asked = new Set(answers.map((x) => x.q)), chs = {};
    answers.forEach((x) => { chs[x.ch] = (chs[x.ch] || 0) + 1; });
    const list = bank.filter((q) => q.a === area && q.l === st.next && !asked.has(q.id));
    list.sort((a, b) => ((seen || {})[a.id] || 0) - ((seen || {})[b.id] || 0) || (chs[a.ch] || 0) - (chs[b.ch] || 0));
    return list[0] || null;
  }

  /* ------------------------------------------------------------ level -> plan */
  /* chapters missed: a wrong answer at a level the student has reached (above it, a miss is expected),
     with no right answer of the same chapter that is at least as hard, or at least Level 2 */
  function missed(rec) {
    if (!rec || rec.manual) return [];
    const an = rec.answers || [], out = [];
    for (const x of an) if (!x.ok && x.l <= Math.max(1, rec.level) && !an.some((y) => y.ok && y.ch === x.ch && y.l >= Math.min(x.l, 2)) && !out.includes(x.ch)) out.push(x.ch);
    return out;
  }
  function layerOf(ch) { for (const a of AREAS) { if (LAYERS[a].base.includes(ch)) return { a, k: 1 }; if (LAYERS[a].middle.includes(ch)) return { a, k: 2 }; } return null; }
  /* profile = {A: rec, ...} -> what the coach needs */
  function interpret(areas, areaOf) {
    const rec = (a) => (areas || {})[a];
    const lvl = (a) => (rec(a) ? rec(a).level : 0);
    /* passed by level alone / passed and nothing missed there */
    const passed = (ch) => { const y = layerOf(ch); return !!y && lvl(y.a) >= y.k + 1; };
    const catchUp = [];
    for (const a of AREAS) for (const ch of missed(rec(a))) if (passed(ch)) catchUp.push(ch);
    const known = (ch) => passed(ch) && !catchUp.includes(ch);
    /* lowest problem level still worth doing in a chapter */
    const floor = (ch) => {
      if (known(ch)) return 3;
      const a = areaOf ? areaOf(ch) : (layerOf(ch) || {}).a, L = lvl(a);
      if (L >= 2) return 2;
      if (L === 1) return LAYERS[a].base.includes(ch) && !missed(rec(a)).includes(ch) ? 2 : 1;
      return 1;
    };
    return { passed, known, catchUp, floor, level: lvl };
  }
  /* first week of the schedule with a technique chapter that is not passed yet */
  function startWeek(schedule, areas, isTech) {
    const it = interpret(areas);
    for (const w of schedule) if (w.items.some((x) => x.ch && isTech(x.ch) && !it.passed(x.ch))) return w.week;
    return 1;
  }

  const api = { AREAS, LAYERS, LEVELS, parseAnswer, isRight, ladder, nextQuestion, missed, interpret, startWeek };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  /* ------------------------------------------------------------ browser side: stored state */
  const JB = root.JB; if (!JB) return;
  const get = () => JB.store.get('placement', {}) || {};
  const isTech = (ch) => { const c = JB.chapter(ch); return !!(c && c.area); };
  const areaOf = (ch) => { const c = JB.chapter(ch); return c && c.area; };
  JB.placement = Object.assign({}, api, {
    get,
    update: (fn) => { const s = JB.store.update('placement', {}, (x) => { fn(x); return x; }); JB.emit('placement'); return s; },
    has: () => AREAS.some((a) => (get().areas || {})[a]),
    complete: () => AREAS.every((a) => (get().areas || {})[a]),
    /* the plan listens only to a result the student accepted; null = the book's plan, unchanged */
    active() {
      const s = get(); if (!s.applied || !s.applied.areas) return null;
      return Object.assign(interpret(s.applied.areas, areaOf), { week: s.applied.week, at: s.applied.at });
    },
    recommend: () => startWeek(JB.book.meta.schedule || [], get().areas || {}, isTech),
    /* accept the result; week = the plan week today should be (null keeps the calendar as it is) */
    apply(week) {
      JB.placement.update((s) => { s.applied = { areas: JSON.parse(JSON.stringify(s.areas || {})), week: week || null, at: JB.today() }; s.dismissed = true; });
      if (week) JB.profile.set({ startDate: JB.addDays(JB.today(), -7 * (week - 1)) });
      if (JB.coach && JB.coach.resetMission) JB.coach.resetMission();
    },
    clear() { JB.placement.update((s) => { delete s.applied; }); if (JB.coach && JB.coach.resetMission) JB.coach.resetMission(); },
  });
})(typeof window !== 'undefined' ? window : globalThis);
