/* =====================================================================
   Forty out of Forty · core runtime
   Shared by every view and lab. Vanilla JS, no build step, works from file://.
   Public API: see SPEC.md (window.JB).
   ===================================================================== */
(function () {
  'use strict';
  const JB = (window.JB = window.JB || {});
  JB.version = '1.0';

  /* ------------------------------------------------------------ utilities */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  JB.esc = esc;
  JB.$ = (sel, el) => (el || document).querySelector(sel);
  JB.$$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  JB.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  JB.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  JB.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  JB.shuffle = (a, rnd = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  JB.seeded = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  JB.hashStr = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

  /* dates: always LOCAL calendar dates, never toISOString */
  const pad = (n) => String(n).padStart(2, '0');
  JB.dateKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  JB.today = () => JB.dateKey(new Date());
  JB.parseDate = (key) => { const [y, m, d] = String(key).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  JB.addDays = (key, n) => { const d = JB.parseDate(key); d.setDate(d.getDate() + n); return JB.dateKey(d); };
  JB.daysBetween = (a, b) => Math.round((JB.parseDate(b) - JB.parseDate(a)) / 86400000);
  JB.fmtDate = (key, opts) => JB.parseDate(key).toLocaleDateString('en-GB', opts || { day: 'numeric', month: 'short' });
  JB.fmtMin = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return m + ':' + pad(s); };
  JB.fmtDur = (sec) => { const m = Math.round(sec / 60); if (m < 60) return m + ' min'; const h = Math.floor(m / 60); return h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };

  /* ------------------------------------------------------------ events */
  const bus = {};
  JB.on = (ev, fn) => { (bus[ev] = bus[ev] || []).push(fn); return () => (bus[ev] = bus[ev].filter((f) => f !== fn)); };
  JB.emit = (ev, data) => (bus[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } });

  /* ------------------------------------------------------------ storage (never trust it to exist) */
  const NS = 'jb40:';
  const mem = {};
  let lsOK = false;
  try { const k = NS + '__t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); lsOK = true; } catch (e) { lsOK = false; }
  const store = {
    ok: () => lsOK,
    get(key, def) {
      let raw = null;
      try { raw = lsOK ? localStorage.getItem(NS + key) : (key in mem ? mem[key] : null); } catch (e) { raw = key in mem ? mem[key] : null; }
      if (raw == null || raw === '') return def === undefined ? null : clone(def);
      try { const v = JSON.parse(raw); return v == null ? (def === undefined ? null : clone(def)) : v; } catch (e) { return def === undefined ? null : clone(def); }
    },
    set(key, val) {
      const raw = JSON.stringify(val);
      mem[key] = raw;
      try { if (lsOK) localStorage.setItem(NS + key, raw); } catch (e) { /* quota or private mode: keep in memory */ }
      JB.emit('store', key);
      return val;
    },
    update(key, def, fn) { const v = store.get(key, def); const r = fn(v); return store.set(key, r === undefined ? v : r); },
    remove(key) { delete mem[key]; try { if (lsOK) localStorage.removeItem(NS + key); } catch (e) {} JB.emit('store', key); },
    keys() {
      const out = new Set(Object.keys(mem));
      try { if (lsOK) for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(NS)) out.add(k.slice(NS.length)); } } catch (e) {}
      out.delete('__t');
      return Array.from(out);
    },
    exportAll() {
      const data = {};
      for (const k of store.keys()) data[k] = store.get(k);
      return { app: 'forty-out-of-forty', format: 1, exported: new Date().toISOString(), data };
    },
    importAll(obj, { merge = false } = {}) {
      if (typeof obj === 'string') { try { obj = JSON.parse(obj.trim()); } catch (e) { throw new Error('That text is not a progress file (it is not valid JSON).'); } }
      if (!obj || obj.app !== 'forty-out-of-forty' || !obj.data) throw new Error('This is not a Forty out of Forty progress file.');
      if (!merge) for (const k of store.keys()) store.remove(k);
      for (const [k, v] of Object.entries(obj.data)) store.set(k, v);
      JB.emit('imported');
    },
  };
  function clone(v) { return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; }
  JB.store = store;

  /* ------------------------------------------------------------ data chunks (JSONP style, file:// safe) */
  const chunks = {}, waiting = {};
  JB.data = chunks;
  JB.put = (name, obj) => { chunks[name] = obj; (waiting[name] || []).forEach((r) => r(obj)); delete waiting[name]; };
  const loading = {};
  JB.load = (name) => {
    if (chunks[name]) return Promise.resolve(chunks[name]);
    if (loading[name]) return loading[name];
    loading[name] = new Promise((resolve, reject) => {
      (waiting[name] = waiting[name] || []).push(resolve);
      const s = document.createElement('script');
      s.src = 'data/' + name + '.js?v=' + JB.version;
      s.async = true;
      s.onerror = () => { delete loading[name]; reject(new Error('Could not load data chunk ' + name)); };
      document.head.appendChild(s);
    });
    return loading[name];
  };
  JB.loadScript = (src) => new Promise((resolve, reject) => {
    if (JB.$('script[data-src="' + src + '"]')) return resolve();
    const s = document.createElement('script'); s.src = src; s.dataset.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load ' + src)); document.head.appendChild(s);
  });

  /* ------------------------------------------------------------ book model helpers */
  JB.idToHash = (id) => String(id).replace(/:/g, '--');
  JB.hashToId = (h) => String(h).replace(/--/g, ':');
  JB.probHref = (id) => '#p-' + JB.idToHash(id);
  JB.book = { meta: null, byId: {}, chapters: {}, exams: {}, techLight: {} };
  JB.light = (id) => JB.book.byId[id] || null;
  JB.chapter = (id) => JB.book.chapters[id] || null;
  JB.exam = (id) => JB.book.exams[id] || null;
  JB.problem = async (id) => {
    const l = JB.light(id);
    if (!l) throw new Error('Unknown problem ' + id);
    const ck = await JB.load('p-' + l.ck);
    return ck[id];
  };
  JB.techniques = async () => (await JB.load('tech')).techniques;
  JB.technique = async (id) => (await JB.techniques()).find((t) => t.id === id);
  JB.AREAS = { A: 'Algebra', C: 'Combinatorics', G: 'Geometry', N: 'Number theory' };
  JB.KIND_LABEL = { practice: 'Practice', example: 'Worked example', paper: 'JBMO paper', shortlist: 'Shortlist', mock: 'Mock exam' };
  JB.FLAG_INFO = {
    dagger: { label: '† single source', title: 'Statement restated from a single secondary source; it could not be compared with the official booklet. It was checked numerically and is true as written.' },
    computer: { label: 'computer-checked', title: 'An answer or a finite case in this solution was confirmed by computer enumeration.' },
    ocr: { label: 'read from OCR', title: 'The statement was read from an OCR copy of the official paper.' },
    unconfirmed: { label: 'condition unconfirmed', title: 'The original statement may carry a condition the book could not confirm; the solution covers the general case.' },
  };
  JB.flagBadges = (flags) => (flags || []).filter((f) => JB.FLAG_INFO[f]).map((f) => `<span class="badge badge-flag" title="${esc(JB.FLAG_INFO[f].title)}">${esc(JB.FLAG_INFO[f].label)}</span>`).join('');
  JB.areaBadge = (a) => a ? `<span class="tb t${a}" title="${JB.AREAS[a]}">${a}</span>` : '';
  JB.diffDots = (n) => (n ? `<span class="dd" data-n="${n}" title="difficulty ${n} of 5"></span>` : "");

  /* ------------------------------------------------------------ progress model (one schema for every view) */
  const P = (JB.progress = {});
  P.all = () => store.get('prob', {});
  P.get = (id) => P.all()[id] || { status: 'new', attempts: [] };
  P.status = (id) => (P.all()[id] || {}).status || 'new';
  P.set = (id, patch) => store.update('prob', {}, (all) => { all[id] = Object.assign({ status: 'new', attempts: [] }, all[id], patch); JB.emit('progress', id); });
  P.mark = (id, status) => {
    P.set(id, { status, statusAt: Date.now() });
    if (status === 'stuck' || status === 'revisit') JB.srs.add(id); else if (status === 'solved') JB.srs.solvedFresh(id);
    if (status === 'solved' || status === 'stuck') JB.activity.problem(id);
  };
  /* attempt: {dur (s), hints (n used), sawSolution (bool), result: 'solved'|'stuck'|'partial', focus (0-100)} */
  P.attempt = (id, a) => store.update('prob', {}, (all) => { const r = (all[id] = Object.assign({ status: 'new', attempts: [] }, all[id])); r.attempts.push(Object.assign({ t: Date.now(), day: JB.today() }, a)); JB.emit('progress', id); });
  P.toggleBookmark = (id) => { const v = !P.get(id).bm; P.set(id, { bm: v }); return v; };
  P.note = (id, text) => P.set(id, { note: text });
  P.counts = () => { const c = { solved: 0, stuck: 0, revisit: 0, attempted: 0 }; for (const r of Object.values(P.all())) { if (c[r.status] != null) c[r.status]++; if (r.attempts && r.attempts.length) c.attempted++; } return c; };

  /* spaced repetition for the error log: 1, 3, 7, 14, 30 days */
  const SRS_STEPS = [1, 3, 7, 14, 30];
  JB.SRS_STEPS = SRS_STEPS;
  JB.srs = {
    all: () => store.get('srs', {}),
    add(id, from) { store.update('srs', {}, (s) => { s[id] = { step: 0, due: JB.addDays(JB.today(), SRS_STEPS[0]), added: JB.today(), from: from || 'stuck', reviews: (s[id] && s[id].reviews) || 0 }; }); JB.emit('srs'); },
    /* outcome: 'good' (advance), 'again' (restart) */
    review(id, outcome) {
      store.update('srs', {}, (s) => {
        const r = s[id]; if (!r) return;
        r.reviews = (r.reviews || 0) + 1; r.last = JB.today();
        if (outcome === 'good') { r.step++; if (r.step >= SRS_STEPS.length) { r.done = JB.today(); r.due = null; } else r.due = JB.addDays(JB.today(), SRS_STEPS[r.step]); }
        else { r.step = 0; r.due = JB.addDays(JB.today(), SRS_STEPS[0]); }
      });
      JB.emit('srs');
    },
    remove(id) { store.update('srs', {}, (s) => { delete s[id]; }); JB.emit('srs'); },
    solvedFresh() {},
    due(day = JB.today()) { return Object.entries(JB.srs.all()).filter(([, r]) => r.due && r.due <= day).map(([id, r]) => Object.assign({ id }, r)).sort((a, b) => (a.due < b.due ? -1 : 1)); },
  };
  /* generic card SRS (flashcards, quizzes): Leitner-like with the same ladder */
  JB.cards = {
    all: () => store.get('cards', {}),
    get: (id) => JB.cards.all()[id] || null,
    grade(id, good) {
      store.update('cards', {}, (s) => {
        const r = s[id] || { step: -1, seen: 0, right: 0 };
        r.seen++; if (good) r.right++;
        r.step = good ? Math.min(r.step + 1, SRS_STEPS.length - 1) : 0;
        r.due = JB.addDays(JB.today(), good ? SRS_STEPS[r.step] : 0);
        r.last = JB.today(); s[id] = r;
      });
      JB.emit('cards');
    },
    isDue: (id, day = JB.today()) => { const r = JB.cards.get(id); return !r || !r.due || r.due <= day; },
  };

  /* daily activity log, streaks (a "minimum day" = at least one problem marked solved or stuck, or 10+ focused minutes) */
  JB.activity = {
    all: () => store.get('log', {}),
    day: (key = JB.today()) => JB.activity.all()[key] || { mins: 0, problems: [], sessions: 0 },
    add(patch, key = JB.today()) {
      store.update('log', {}, (log) => {
        const d = (log[key] = log[key] || { mins: 0, problems: [], sessions: 0 });
        if (patch.mins) d.mins = Math.round((d.mins + patch.mins) * 10) / 10;
        if (patch.sessions) d.sessions += patch.sessions;
        if (patch.problem && !d.problems.includes(patch.problem)) d.problems.push(patch.problem);
      });
      JB.emit('activity');
    },
    problem: (id) => JB.activity.add({ problem: id }),
    minutes: (m) => JB.activity.add({ mins: m }),
    counts: (key) => { const d = JB.activity.day(key); return d.problems.length > 0 || d.mins >= 10; },
    streak() {
      let n = 0, k = JB.today();
      if (!JB.activity.counts(k)) k = JB.addDays(k, -1); // today not done yet: streak still alive from yesterday
      while (JB.activity.counts(k)) { n++; k = JB.addDays(k, -1); }
      return n;
    },
  };

  /* profile and settings */
  JB.profile = {
    get: () => store.get('profile', {}),
    set: (patch) => { const p = store.update('profile', {}, (p) => Object.assign(p, patch)); JB.applySettings(); JB.emit('profile', p); return p; },
  };
  JB.settings = () => Object.assign({ theme: 'auto', minimal: false, sound: false, haptics: false, ambient: false, reduceMotion: false }, JB.profile.get());
  JB.applySettings = () => {
    const s = JB.settings(), root = document.documentElement;
    if (s.theme === 'light' || s.theme === 'dark') root.dataset.theme = s.theme; else delete root.dataset.theme;
    root.classList.toggle('minimal', !!s.minimal);
    root.classList.toggle('reduce-motion', !!s.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches || !!s.minimal);
  };
  JB.reducedMotion = () => document.documentElement.classList.contains('reduce-motion');

  /* study-plan clock: week of the 16-week schedule, from profile.startDate */
  JB.plan = {
    start: () => JB.profile.get().startDate || null,
    week(day = JB.today()) { const s = JB.plan.start(); if (!s) return 1; return JB.clamp(Math.floor(JB.daysBetween(s, day) / 7) + 1, 1, 16); },
    dayOfWeek(day = JB.today()) { const s = JB.plan.start(); if (!s) return 1; return (((JB.daysBetween(s, day) % 7) + 7) % 7) + 1; },
    weekData: (w) => (JB.book.meta.schedule || []).find((x) => x.week === w),
  };

  /* ------------------------------------------------------------ feedback (all optional, off by default) */
  let actx = null;
  JB.fx = {
    tap() { if (JB.settings().haptics && navigator.vibrate) try { navigator.vibrate(8); } catch (e) {} },
    good() { if (JB.settings().haptics && navigator.vibrate) try { navigator.vibrate([10, 40, 10]); } catch (e) {} if (JB.settings().sound) JB.fx.tone(660, 0.12, 0.05); },
    chime() { if (JB.settings().sound) { JB.fx.tone(523, 0.5, 0.05); setTimeout(() => JB.fx.tone(784, 0.7, 0.04), 160); } },
    audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } return actx; },
    tone(freq, dur, vol) {
      const a = JB.fx.audio(); if (!a) return;
      const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, a.currentTime); g.gain.linearRampToValueAtTime(vol, a.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
      o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur + 0.05);
    },
  };

  /* ------------------------------------------------------------ icons (inline SVG, 24x24, stroke) */
  const I = {
    today: '<path d="M4 7h16M4 7v12h16V7M8 3v4M16 3v4"/><path d="M8 12h3v3H8z"/>',
    train: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    read: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v13"/>',
    labs: '<path d="M9 3h6M10 3v6L5 18a2 2 0 002 3h10a2 2 0 002-3l-5-9V3"/><path d="M7.5 14h9"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>', note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 13h5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', flame: '<path d="M12 21c-4 0-6-2.7-6-6 0-4 4-6 3-11 3 1.5 4.5 4 4.5 6.5 1-1 1.5-2 1.5-3.5 2 2 3 4.5 3 7.5 0 3.8-2.5 6.5-6 6.5z"/>',
    map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>', chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-8"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0012 3z"/>',
    exam: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/>', refresh: '<path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6"/>',
    cards: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 012 2v12"/>', puzzle: '<path d="M4 8h4a2 2 0 114 0h4v4a2 2 0 110 4v4H4v-4a2 2 0 100-4z"/>',
    sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11"/>', mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', drag: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/>',
    eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>', download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>', target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l7-7"/>', compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>', expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', steps: '<path d="M4 18h5v-5h5V8h6"/>', shuffle: '<path d="M4 7h3c4 0 6 10 10 10h3M4 17h3c1.5 0 2.7-1.4 3.6-3M14 10c.9-1.6 2-3 3.4-3H20M18 5l2 2-2 2M18 15l2 2-2 2"/>',
  };
  JB.icon = (name, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[name] || I.star}</svg>`;
  JB.icons = I;

  /* ------------------------------------------------------------ math + figures rendering */
  let katexReady = false;
  const pendingMath = new Set();
  function renderMathEl(el) {
    if (el.dataset.done) return;
    const tex = el.textContent;
    const display = el.classList.contains('md');
    try {
      window.katex.render(tex, el, { displayMode: display, throwOnError: false, macros: Object.assign({}, window.JB_MACROS), strict: 'ignore', output: 'htmlAndMathml' });
      el.dataset.done = '1';
    } catch (e) { el.classList.add('math-err'); el.dataset.done = '1'; }
  }
  const mathObserver = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { mathObserver.unobserve(en.target); if (katexReady) renderMathEl(en.target); else pendingMath.add(en.target); }
  }, { rootMargin: '800px 0px' }) : null;
  /* typeset(el, {eager}) renders math (.mi/.md), figures (.fig[data-fig]), cross references (a.xref), difficulty dots */
  JB.typeset = (root, opts = {}) => {
    if (!root) return root;
    /* keep punctuation that follows inline math on the same line ("= DA." never wraps before the full stop) */
    root.querySelectorAll('.mi:not([data-done])').forEach((m) => {
      const t = m.nextSibling;
      if (!t || t.nodeType !== 3 || m.textContent.length > 40 || !/^[.,;:!?)\u2019\u201d]/.test(t.data) || m.parentNode.classList.contains('mi-glue')) return;
      const k = t.data.match(/^[.,;:!?)\u2019\u201d]+/)[0];
      const g = document.createElement('span'); g.className = 'mi-glue';
      m.before(g); g.appendChild(m); g.appendChild(document.createTextNode(k)); t.data = t.data.slice(k.length);
    });
    const maths = root.querySelectorAll('.mi:not([data-done]),.md:not([data-done])');
    if (opts.eager || !mathObserver || maths.length < 60) maths.forEach((m) => (katexReady ? renderMathEl(m) : pendingMath.add(m)));
    else maths.forEach((m) => mathObserver.observe(m));
    root.querySelectorAll('.fig[data-fig]:not([data-done])').forEach((f) => JB.renderFig(f));
    root.querySelectorAll('.dd:not([data-done])').forEach((d) => { d.dataset.done = '1'; const n = +d.dataset.n || 0; d.innerHTML = [1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join(''); d.setAttribute('aria-label', 'difficulty ' + n + ' of 5'); });
    root.querySelectorAll('a.xref:not([data-done])').forEach((a) => { a.dataset.done = '1'; const lab = a.dataset.ref; a.href = JB.refHref(lab); });
    root.querySelectorAll('.box-technique,.box-theorem,.box-definition,.box-lemma').forEach(() => {});
    return root;
  };
  JB.mathNow = (root) => { root.querySelectorAll('.mi:not([data-done]),.md:not([data-done])').forEach((m) => (katexReady ? renderMathEl(m) : pendingMath.add(m))); };
  /* render a TeX string to an element right away (labs, quizzes) */
  JB.tex = (tex, display) => `<span class="${display ? 'md' : 'mi'}">${esc(tex)}</span>`;
  JB.katexReady = () => katexReady;
  JB.onKatex = () => { katexReady = true; pendingMath.forEach(renderMathEl); pendingMath.clear(); };

  JB.figSize = (id) => (JB.book.meta && JB.book.meta.figSizes && JB.book.meta.figSizes[id]) || null;
  JB.renderFig = (el) => {
    const id = el.dataset.fig; el.dataset.done = '1';
    const sz = JB.figSize(id);
    const w = sz ? Math.round(sz[0] * 1.45) : null;
    const img = (src) => `<img src="${src}" alt="Figure" loading="lazy" decoding="async" ${w ? `style="width:${w}px"` : ''} onerror="this.parentNode.classList.add('fig-missing');this.remove()">`;
    if (!window.JB_FIGPACK) { el.innerHTML = img(`figs/${id}.svg`); return; }
    /* hosted copy: figures are packed into data/figs-N.js chunks (a host limit on file count); shown through blob URLs */
    let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    JB.load('figs-' + (h % window.JB_FIGPACK)).then((pack) => {
      const svg = pack && pack[id];
      if (!svg) { el.classList.add('fig-missing'); return; }
      if (!figURL[id]) figURL[id] = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      el.innerHTML = img(figURL[id]);
    }).catch(() => el.classList.add('fig-missing'));
  };
  const figURL = {};
  /* inline TeX in authored strings: $...$ -> <span class="mi">, $$...$$ -> <div class="md"> (text outside is left as is) */
  JB.texText = (s) => String(s == null ? '' : s)
    .replace(/\$\$([\s\S]+?)\$\$/g, (m, t) => `<div class="md">${esc(t)}</div>`)
    .replace(/(^|[^\\])\$([^$]+?)\$/g, (m, a, t) => `${a}<span class="mi">${esc(t)}</span>`);
  JB.figHtml = (id) => `<span class="fig" data-fig="${esc(id)}"></span>`;

  /* cross references: label -> route */
  JB.refHref = (label) => {
    const refs = JB.data.refs;
    if (JB.book.byId[label]) return JB.probHref(label);
    if (refs && refs.labels[label]) { const r = refs.labels[label]; return '#ch-' + r.ch.replace(/^ch/, '') + '~' + r.anchor; }
    return '#read';
  };

  /* ------------------------------------------------------------ router (hash = plain #name, ASCII letters/digits/hyphens; one optional ~anchor) */
  const routes = [];
  JB.route = (pattern, handler, opts = {}) => routes.push({ pattern, handler, opts });
  JB.current = { hash: '', name: '', param: '', anchor: '' };
  let leaveGuard = null;
  JB.setLeaveGuard = (fn) => { leaveGuard = fn; };
  JB.go = (hash) => { hash = hash.replace(/^#/, ''); if (location.hash.slice(1) === hash) JB.router(); else location.hash = hash; };
  let lastHash = null, guardBypass = false;
  JB.router = async () => {
    const full = location.hash.replace(/^#/, '') || 'home';
    if (leaveGuard && !guardBypass && lastHash !== null && full !== lastHash) {
      const ok = await leaveGuard(full);
      if (!ok) { guardBypass = true; history.replaceState(null, '', '#' + lastHash); guardBypass = false; return; }
      leaveGuard = null;
    }
    const [h, anchor] = full.split('~');
    let r = routes.find((x) => typeof x.pattern === 'string' && x.pattern === h);
    let param = '';
    if (!r) r = routes.find((x) => typeof x.pattern === 'string' && x.pattern.endsWith('-') && h.startsWith(x.pattern) && ((param = h.slice(x.pattern.length)), true));
    if (!r) { r = routes.find((x) => x.pattern === 'home') || routes.find((x) => x.pattern === 'read'); param = ''; }
    if (!r) return;
    const prevName = JB.current.name;
    JB.current = { hash: full, name: r.pattern, param, anchor: anchor || '' };
    lastHash = full;
    const view = JB.$('#view');
    JB.emit('beforeroute', JB.current);
    JB.shell.reset(r.opts);
    /* a new element for every visit: listeners of the page before must not act on this one */
    const page = document.createElement('div');
    page.innerHTML = '<div class="loading" role="status"><span></span></div>';
    view.replaceChildren(page);
    try {
      await r.handler(page, param, anchor || '');
      if (!anchor && prevName !== '' ) window.scrollTo(0, 0);
      if (anchor) { await JB.sleep(30); const t = document.getElementById(anchor); if (t) t.scrollIntoView({ block: 'start' }); }
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="page"><div class="empty"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p><p><a class="btn" href="#home">Back to today</a></p></div></div>`;
    }
    JB.emit('route', JB.current);
    document.title = (JB.shell.titleText ? JB.shell.titleText + ' · ' : '') + 'Forty out of Forty';
  };

  /* ------------------------------------------------------------ shell (nav, top bar, focus mode) */
  const NAV = [
    { id: 'home', label: 'Today', icon: 'today', match: ['home', 'focus', 'plan', 'level'] },
    { id: 'train', label: 'Train', icon: 'train', match: ['train', 'bank', 'p-', 'mocks', 'mock-', 'papers', 'paper-', 'review', 'cards', 'quiz', 'puzzles', 'puzzle-', 'tech', 't-', 'walk-'] },
    { id: 'read', label: 'Read', icon: 'read', match: ['read', 'ch-', 'cheats', 'cheat-', 'glossary', 'index', 'search'] },
    { id: 'labs', label: 'Labs', icon: 'labs', match: ['labs', 'lab-'] },
    { id: 'me', label: 'Progress', icon: 'chart', match: ['me', 'stats', 'prefs', 'settings', 'road', 'log'] },
  ];
  JB.NAV = NAV;
  JB.shell = {
    titleText: '',
    reset(opts) {
      document.body.classList.toggle('focus-mode', !!opts.focus);
      document.body.classList.toggle('wide', !!opts.wide);
      JB.shell.titleText = '';
      const cur = location.hash.replace(/^#/, '').split('~')[0] || 'home';
      JB.$$('.nav a').forEach((a) => { const it = NAV.find((n) => n.id === a.dataset.nav); const on = it.match.some((m) => (m.endsWith('-') ? cur.startsWith(m) : cur === m)); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    },
    title(t) { JB.shell.titleText = t; },
    focus(on) { document.body.classList.toggle('focus-mode', !!on); },
  };
  function buildShell() {
    const nav = NAV.map((n) => `<a href="#${n.id}" data-nav="${n.id}">${JB.icon(n.icon)}<span>${n.label}</span></a>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `
      <a class="skip" href="#view">Skip to content</a>
      <aside class="side" aria-label="Main">
        <a class="brand" href="#home" aria-label="Forty out of Forty, home"><span class="brand-mark">40<i>/</i>40</span><span class="brand-name">Forty out of Forty</span></a>
        <nav class="nav nav-side">${nav}</nav>
        <div class="side-foot"><a href="#prefs">${JB.icon('settings')}<span>Settings</span></a></div>
      </aside>
      <nav class="nav nav-bottom" aria-label="Main">${nav}</nav>`);
  }

  /* ------------------------------------------------------------ UI primitives */
  JB.ui = {};
  /* dialog: returns Promise resolving to the clicked action value (or null if dismissed) */
  JB.ui.dialog = ({ title = '', body = '', actions = [{ label: 'OK', value: true, primary: true }], dismissable = true, cls = '' } = {}) => new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg-wrap ' + cls;
    wrap.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}">${title ? `<h2 class="dlg-t">${esc(title)}</h2>` : ''}<div class="dlg-b">${body}</div><div class="dlg-a">${actions.map((a, i) => `<button class="btn ${a.primary ? 'btn-primary' : a.danger ? 'btn-danger' : 'btn-ghost'}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></div>`;
    const prev = document.activeElement;
    const close = (v) => { wrap.classList.add('out'); document.removeEventListener('keydown', onKey, true); setTimeout(() => wrap.remove(), 160); if (prev && prev.focus) prev.focus(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) { e.stopPropagation(); close(null); } };
    wrap.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) return close(actions[+b.dataset.i].value); if (e.target === wrap && dismissable) close(null); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    JB.typeset(wrap, { eager: true });
    const f = wrap.querySelector('.btn-primary') || wrap.querySelector('button'); if (f) f.focus();
    JB.ui.lastDialog = wrap;
  });
  JB.ui.confirm = (title, body, yes = 'Yes', no = 'Cancel') => JB.ui.dialog({ title, body: `<p>${body}</p>`, actions: [{ label: no, value: false }, { label: yes, value: true, primary: true }] });
  /* note: a quiet, self-dismissing line at the bottom (never a popup) */
  JB.ui.note = (text, ms = 2400) => {
    let n = JB.$('.note-line');
    if (!n) { n = document.createElement('div'); n.className = 'note-line'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
    n.textContent = text; n.classList.add('on'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('on'), ms);
  };
  JB.ui.copy = async (text) => { try { await navigator.clipboard.writeText(text); JB.ui.note('Copied'); return true; } catch (e) { return false; } };
  /* download a text file; inside sandboxed frames downloads may be blocked, so callers should also offer Copy */
  JB.ui.download = (name, text, type = 'application/json') => {
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); return true; } catch (e) { return false; }
  };
  /* segmented control helper */
  JB.ui.seg = (name, options, value) => `<div class="seg" role="radiogroup" data-seg="${esc(name)}">${options.map((o) => `<button type="button" role="radio" aria-checked="${o.value === value}" class="${o.value === value ? 'on' : ''}" data-v="${esc(o.value)}">${esc(o.label)}</button>`).join('')}</div>`;
  JB.ui.bindSeg = (root, name, fn) => { const s = root.querySelector(`[data-seg="${name}"]`); if (!s) return; s.addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (!b) return; s.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); fn(b.dataset.v); }); };
  /* progress ring svg */
  JB.ui.ring = (frac, size = 44, stroke = 4, cls = '') => { const r = (size - stroke) / 2, c = 2 * Math.PI * r, f = JB.clamp(frac || 0, 0, 1); return `<svg class="ring ${cls}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - f)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`; };
  /* problem card (shared look) */
  JB.ui.probCard = (l, extra = '') => {
    if (!l) return '';
    const st = JB.progress.status(l.id);
    return `<a class="pcard st-${st}" href="${JB.probHref(l.id)}"><div class="pcard-h">${JB.areaBadge(l.area)}<span class="pcard-t">${esc(l.title)}</span>${JB.diffDots(l.diff)}</div><div class="pcard-s">${esc(l.src || '')} ${JB.flagBadges(l.flags)}</div>${extra}<span class="pcard-st" title="${st}"></span></a>`;
  };

  /* keyboard shortcuts: views register with JB.key('k', fn, 'description') ; global ones below */
  const keys = [];
  JB.key = (combo, fn, desc, scope) => { const k = { combo, fn, desc, scope: scope || JB.current.name }; keys.push(k); return () => keys.splice(keys.indexOf(k), 1); };
  JB.on('beforeroute', () => { for (let i = keys.length - 1; i >= 0; i--) if (keys[i].scope !== '*') keys.splice(i, 1); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (JB.$('.dlg-wrap')) return;
    const k = keys.slice().reverse().find((x) => x.combo === e.key);
    if (k) { e.preventDefault(); k.fn(e); }
  });

  /* ------------------------------------------------------------ boot */
  /* stray inline TeX in short fields (technique titles, paper summaries): text "$...$" -> rendered math, wherever a view prints it */
  const TEX_RE = /\$([^$\n]{1,160}?)\$/;
  const SKIP_TEX = 'script,style,textarea,input,code,pre,.mi,.md,.katex,[contenteditable]';
  JB.fixTex = (root) => {
    if (!root || !root.ownerDocument) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.data.indexOf('$') >= 0 && TEX_RE.test(n.data) && !(n.parentElement && n.parentElement.closest(SKIP_TEX)) ? 1 : 3) });
    const nodes = []; let n; while ((n = tw.nextNode())) nodes.push(n);
    const touched = new Set();
    for (const t of nodes) {
      const frag = document.createDocumentFragment(); let s = t.data, m;
      while ((m = s.match(TEX_RE))) {
        if (m.index) frag.appendChild(document.createTextNode(s.slice(0, m.index)));
        const sp = document.createElement('span'); sp.className = 'mi'; sp.textContent = m[1]; frag.appendChild(sp);
        s = s.slice(m.index + m[0].length);
      }
      if (s) frag.appendChild(document.createTextNode(s));
      const par = t.parentNode; par.replaceChild(frag, t); touched.add(par);
    }
    touched.forEach((el) => JB.typeset(el, { eager: true }));
  };
  {
    let queued = new Set(), sched = false;
    const mo = new MutationObserver((recs) => {
      for (const r of recs) for (const a of r.addedNodes) if (a.nodeType === 1 ? a.textContent.indexOf('$') >= 0 : a.nodeType === 3 && a.data.indexOf('$') >= 0) queued.add(a.nodeType === 1 ? a : a.parentNode);
      if (queued.size && !sched) { sched = true; queueMicrotask(() => { sched = false; const q = queued; queued = new Set(); q.forEach((el) => el.isConnected && JB.fixTex(el)); }); }
    });
    const start = () => { const v = document.body; if (v) mo.observe(v, { childList: true, subtree: true }); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }

  JB.ready = (async function boot() {
    await new Promise((r) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()));
    JB.applySettings();
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener && matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', JB.applySettings);
    buildShell();
    const meta = await JB.load('meta');
    JB.book.meta = meta;
    for (const p of meta.problems) JB.book.byId[p.id] = p;
    for (const c of meta.chapters) JB.book.chapters[c.id] = c;
    for (const e of meta.exams) JB.book.exams[e.id] = e;
    for (const t of meta.techniques) JB.book.techLight[t.id] = t;
    if (!JB.profile.get().startDate) JB.profile.set({ startDate: JB.today(), firstOpen: Date.now() });
    JB.load('refs').catch(() => {});
    window.addEventListener('hashchange', JB.router);
    JB.emit('boot');
    await JB.router();
    document.documentElement.classList.add('booted');
  })();

  /* global keys */
  JB.key('/', () => JB.go('search'), 'Search', '*');
  JB.key('g', () => JB.go('home'), 'Today', '*');
  JB.key('?', () => JB.ui.dialog({ title: 'Keyboard shortcuts', body: '<div class="kbd-list">' + keys.filter((k) => k.desc).map((k) => `<div><kbd>${esc(k.combo === ' ' ? 'Space' : k.combo)}</kbd> ${esc(k.desc)}</div>`).join('') + '</div>' }), 'Show shortcuts', '*');
})();
