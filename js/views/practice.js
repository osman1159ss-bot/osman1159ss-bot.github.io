/* =====================================================================
   Forty out of Forty · practice
   Routes: #review, #cards, #quiz, #puzzles, #puzzle-<id>, #walk-<id>, #whatif-<id>
   Store keys written: quiz, puzzles (plus prob.note / prob.rule through JB.progress,
   srs through JB.srs, cards through JB.cards)
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB || !JB.route) return;
  const esc = JB.esc;
  const AREAS = ['A', 'C', 'G', 'N'];
  const STEPS = JB.SRS_STEPS || [1, 3, 7, 14, 30];

  let cleanups = [];
  const onLeave = (fn) => cleanups.push(fn);
  JB.on('beforeroute', () => { cleanups.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); cleanups = []; });

  const sumHtml = (s) => esc(s || '').replace(/\$([^$]+)\$/g, '<span class="mi">$1</span>');
  const techHref = (id) => '#t-' + JB.idToHash(id);
  const chArea = (ch) => { const c = JB.chapter(ch); return (c && c.area) || null; };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const flip = (root, fn) => {
    /* FLIP animation for reorders: fn changes the DOM, children animate from old to new places */
    const kids = Array.from(root.children), before = new Map(kids.map((k) => [k, k.getBoundingClientRect().top]));
    fn();
    if (JB.reducedMotion()) return;
    Array.from(root.children).forEach((k) => {
      const b = before.get(k); if (b == null) return;
      const d = b - k.getBoundingClientRect().top; if (!d) return;
      k.style.transition = 'none'; k.style.transform = `translateY(${d}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { k.style.transition = ''; k.style.transform = ''; }));
    });
  };

  /* ---------------------------------------------------------------- content + samples */
  const SAMPLES = {
    puzzles: [
      { id: 'sample-order', kind: 'order', title: 'Six divides n³ − n', sample: true,
        statement: '<p>Prove that <span class="mi">6 \\mid n^3-n</span> for every integer <span class="mi">n</span>. Put the steps of the proof in order.</p>',
        steps: ['<p>Factor: <span class="mi">n^3-n=(n-1)\\,n\\,(n+1)</span>.</p>', '<p>So <span class="mi">n^3-n</span> is a product of three consecutive integers.</p>', '<p>Among two consecutive integers one is even, so <span class="mi">2\\mid n^3-n</span>.</p>', '<p>Among three consecutive integers one is a multiple of <span class="mi">3</span>, so <span class="mi">3\\mid n^3-n</span>.</p>', '<p>Since <span class="mi">\\gcd(2,3)=1</span>, we get <span class="mi">6\\mid n^3-n</span>.</p>'],
        source: 'Sample puzzle (built in for testing).' },
      { id: 'sample-missing', kind: 'missing', title: 'The trivial inequality, one line missing', sample: true,
        statement: '<p>Prove that <span class="mi">a^2+b^2\\ge 2ab</span> for all real <span class="mi">a,b</span>. One step is missing.</p>',
        steps: ['<p><span class="mi">(a-b)^2\\ge 0</span> because a square is never negative.</p>', '<p>Expanding, <span class="mi">a^2-2ab+b^2\\ge 0</span>.</p>', '<p>Adding <span class="mi">2ab</span> to both sides gives <span class="mi">a^2+b^2\\ge 2ab</span>, with equality iff <span class="mi">a=b</span>.</p>'],
        missingIndex: 1, decoys: ['<p>By AM–GM, <span class="mi">a+b\\ge 2\\sqrt{ab}</span>.</p>', '<p>Expanding, <span class="mi">a^2+b^2\\ge 0</span>.</p>'], source: 'Sample puzzle (built in for testing).' },
      { id: 'sample-error', kind: 'error', title: 'A reciprocal that goes wrong', sample: true,
        statement: '<p>“Claim: <span class="mi">a+\\frac1a\\ge 2</span> for every non-zero real <span class="mi">a</span>.” Find the line where the proof breaks.</p>',
        flawed: ['<p>Let <span class="mi">a\\ne 0</span> be real.</p>', '<p>By AM–GM, <span class="mi">a+\\frac1a\\ge 2\\sqrt{a\\cdot\\frac1a}</span>.</p>', '<p>The right-hand side is <span class="mi">2\\sqrt1=2</span>.</p>', '<p>Hence <span class="mi">a+\\frac1a\\ge2</span>.</p>'],
        errorIndex: 1, explanation: '<p>AM–GM needs non-negative numbers. For <span class="mi">a=-1</span> the left side is <span class="mi">-2</span>. The claim is true only for <span class="mi">a&gt;0</span>.</p>', source: 'Sample puzzle (built in for testing).' },
    ],
    walks: [
      { id: 'sample-walk', problem: null, title: 'Primes p with p² + 2 prime', sample: true,
        intro: '<p>Find all primes <span class="mi">p</span> such that <span class="mi">p^2+2</span> is also prime.</p>',
        steps: [
          { prompt: '<p>You have just read the problem. What is the best first move?</p>', choices: [
            { text: 'Try small primes', correct: true, feedback: '<p><span class="mi">p=2,3,5,7</span> give <span class="mi">6, 11, 27, 51</span>. Only <span class="mi">p=3</span> works so far, and the failures are all multiples of <span class="mi">3</span>.</p>' },
            { text: 'Apply AM–GM', correct: false, feedback: '<p>There is no inequality here; AM–GM has nothing to bound.</p>' },
            { text: 'Induction on p', correct: false, feedback: '<p>Primes are not built one from the next, so induction has no step to stand on.</p>' }],
            after: '<p>Pattern: when <span class="mi">p\\ne3</span>, <span class="mi">p^2+2</span> seems divisible by <span class="mi">3</span>.</p>' },
          { prompt: '<p>Which modulus proves the pattern?</p>', choices: [
            { text: 'Modulo 3', correct: true, feedback: '<p>If <span class="mi">3\\nmid p</span> then <span class="mi">p^2\\equiv1\\pmod 3</span>, so <span class="mi">p^2+2\\equiv0\\pmod 3</span> and it is larger than <span class="mi">3</span>.</p>' },
            { text: 'Modulo 2', correct: false, feedback: '<p>Parity only says <span class="mi">p^2+2</span> is odd for odd <span class="mi">p</span>: true, but it decides nothing.</p>' },
            { text: 'Modulo 4', correct: false, feedback: '<p>Squares are <span class="mi">0</span> or <span class="mi">1</span> mod <span class="mi">4</span>, so <span class="mi">p^2+2\\equiv 3</span>: no contradiction.</p>' }],
            after: '<p>So <span class="mi">p=3</span> is forced, and <span class="mi">3^2+2=11</span> is prime.</p>' },
        ], outro: '<p><b>Answer:</b> only <span class="mi">p=3</span>. The habit: small cases show the pattern, and the pattern names the modulus.</p>' },
    ],
    whatifs: [
      { id: 'sample-whatif', problem: 'mock-3-p3', title: 'Only isosceles', sample: true,
        change: '<p>Keep <span class="mi">BD=CE=AF</span>, but let <span class="mi">ABC</span> be only isosceles, <span class="mi">AB=AC</span>, not equilateral.</p>',
        question: '<p>Is triangle <span class="mi">DEF</span> still equilateral?</p>',
        answer: '<p>No. Take <span class="mi">BD=CE=AF=0</span>: then <span class="mi">D=B</span>, <span class="mi">E=C</span>, <span class="mi">F=A</span>, and <span class="mi">DEF</span> is <span class="mi">ABC</span> itself, which is not equilateral. The proof needed the rotation through <span class="mi">120^\\circ</span> that maps the triangle to itself, and only an equilateral triangle has it.</p>' },
    ],
  };
  const content = () => (JB.data && JB.data.content) || {};
  const coll = (name) => { const c = content()[name]; return Array.isArray(c) && c.length ? c : SAMPLES[name] || []; };
  const usingSamples = (name) => { const c = content()[name]; return !(Array.isArray(c) && c.length); };

  /* puzzles store */
  const PZ = {
    all: () => JB.store.get('puzzles', {}),
    get: (id) => PZ.all()[id] || {},
    set: (id, patch) => JB.store.update('puzzles', {}, (s) => { s[id] = Object.assign({}, s[id], patch, { t: Date.now() }); }),
  };

  async function statementOf(pid) {
    if (!pid || !JB.light(pid)) return '';
    try {
      const p = await JB.problem(pid);
      let html = p.st || '';
      (p.figs || []).forEach((f) => { if (html.indexOf('data-fig="' + f + '"') < 0) html += JB.figHtml(f); });
      return html;
    } catch (e) { return ''; }
  }
  const probLine = (l) => l ? `<div class="pr-pl">${JB.areaBadge(l.area)}<a href="${JB.probHref(l.id)}">${esc(l.title)}</a>${JB.diffDots(l.diff)}${JB.flagBadges(l.flags)}</div>` : '';

  /* =============================================================== #review */
  JB.route('review', async (el) => {
    JB.shell.title('Review');
    const today = JB.today();
    const render = async () => {
      const srs = JB.srs.all(), probs = JB.progress.all();
      const entries = Object.entries(srs).map(([id, r]) => Object.assign({ id }, r)).filter((e) => JB.light(e.id));
      Object.entries(probs).forEach(([id, r]) => { if ((r.status === 'stuck' || r.status === 'revisit') && !srs[id] && JB.light(id)) entries.push({ id, loose: true, added: r.statusAt ? JB.dateKey(new Date(r.statusAt)) : null, step: 0 }); });
      const due = JB.srs.due(today).filter((e) => JB.light(e.id));
      const active = entries.filter((e) => !e.done && !e.loose), retired = entries.filter((e) => e.done);
      el.innerHTML = `<div class="page pr-page pr-review">
        <header class="page-head"><div class="eyebrow">Error log · spaced repetition</div><h1>Review</h1>
        <p>Every problem you marked stuck or to revisit comes back after 1, 3, 7, 14 and 30 days. Solve it each time and it retires; miss it and the ladder starts again.</p></header>
        <div class="pr-stats">
          <div class="stat"><b>${due.length}</b><span>due today</span></div>
          <div class="stat"><b>${active.length}</b><span>in the log</span></div>
          <div class="stat"><b>${retired.length}</b><span>retired</span></div>
        </div>
        <section class="section"><h2>Due today</h2><div class="rv-stage"></div></section>
        <section class="section"><h2>Next 30 days</h2><div class="rv-cal"></div></section>
        <section class="section"><div class="row-between"><h2>Your error log</h2>${JB.ui.seg('rvf', [{ value: 'active', label: 'Active' }, { value: 'retired', label: 'Retired' }, { value: 'all', label: 'All' }], 'active')}</div><div class="rv-list"></div></section>
      </div>`;
      const root = el.querySelector('.pr-review');
      renderCal(root.querySelector('.rv-cal'), entries);
      let filter = 'active';
      const list = root.querySelector('.rv-list');
      const renderList = () => {
        const rows = entries.filter((e) => (filter === 'all' ? true : filter === 'retired' ? e.done : !e.done)).sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1));
        list.innerHTML = rows.length ? rows.map(logRow).join('') : `<p class="muted">${filter === 'retired' ? 'Nothing retired yet. A problem retires after five good reviews in a row.' : 'Your error log is empty. Mark a problem “stuck” or “revisit” and it will come back here when it is due.'}</p>`;
        JB.typeset(list);
      };
      JB.ui.bindSeg(root, 'rvf', (v) => { filter = v; renderList(); });
      renderList();
      list.addEventListener('input', debounce((e) => {
        const t = e.target, id = t.dataset.id; if (!id) return;
        if (t.dataset.f === 'note') JB.progress.note(id, t.value); else if (t.dataset.f === 'rule') JB.progress.set(id, { rule: t.value });
        JB.ui.note('Saved', 1000);
      }, 500));
      list.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const id = b.dataset.id;
        if (b.dataset.act === 'remove') { const ok = await JB.ui.confirm('Remove from the error log?', 'It will no longer come back for review.', 'Remove', 'Keep'); if (ok) { JB.srs.remove(id); if (['stuck', 'revisit'].includes(JB.progress.status(id))) JB.progress.set(id, { status: 'new' }); render(); } }
        if (b.dataset.act === 'schedule') { JB.srs.add(id); JB.ui.note('Scheduled for tomorrow'); render(); }
        if (b.dataset.act === 'restart') { JB.srs.add(id, 'again'); JB.ui.note('Back in the log, due tomorrow'); render(); }
      });
      runQueue(root.querySelector('.rv-stage'), due, render);
    };
    await render();
  });

  function pips(step, done) { return `<span class="rv-pips" title="${done ? 'retired' : 'review ' + (step + 1) + ' of 5'}">${STEPS.map((d, i) => `<i class="${done || i < step ? 'on' : i === step ? 'cur' : ''}"></i>`).join('')}</span>`; }
  function dueText(e) {
    if (e.loose) return 'not scheduled';
    if (e.done) return 'retired ' + JB.fmtDate(e.done);
    const d = JB.daysBetween(JB.today(), e.due);
    return d < 0 ? 'overdue' : d === 0 ? 'due today' : d === 1 ? 'due tomorrow' : 'due in ' + d + ' days';
  }
  function logRow(e) {
    const l = JB.light(e.id), p = JB.progress.get(e.id);
    return `<details class="rv-item ${e.done ? 'is-done' : ''}">
      <summary><span class="rv-item-h">${JB.areaBadge(l.area)}<span class="rv-item-t"><b>${esc(l.title)}</b>${l.summary ? `<span class="muted small">${sumHtml(l.summary)}</span>` : ''}</span></span>
      <span class="rv-item-m">${pips(e.step || 0, e.done)}<span class="small muted">${esc(dueText(e))}</span></span></summary>
      <div class="rv-item-b">
        <p class="small muted">${e.added ? 'Added ' + esc(JB.fmtDate(e.added, { day: 'numeric', month: 'short', year: 'numeric' })) : ''}${e.reviews ? ' · ' + e.reviews + ' review' + (e.reviews > 1 ? 's' : '') : ''} · ${esc(l.src || '')} ${JB.flagBadges(l.flags)}</p>
        <label class="field"><span class="label">The rule for next time</span><textarea rows="2" data-id="${esc(e.id)}" data-f="rule" placeholder="One sentence you want to remember, e.g. “Squares mod 3 are 0 or 1: try mod 3 when a prime is squared.”">${esc(p.rule || '')}</textarea></label>
        <label class="field"><span class="label">Your notes</span><textarea rows="2" data-id="${esc(e.id)}" data-f="note" placeholder="Where did you get stuck?">${esc(p.note || '')}</textarea></label>
        <div class="row"><a class="btn btn-sm" href="${JB.probHref(e.id)}">Open the problem</a>${e.loose ? `<button class="btn btn-sm" data-act="schedule" data-id="${esc(e.id)}">Schedule reviews</button>` : ''}${e.done ? `<button class="btn btn-sm" data-act="restart" data-id="${esc(e.id)}">Review again</button>` : ''}<button class="btn btn-sm btn-ghost" data-act="remove" data-id="${esc(e.id)}">Remove</button></div>
      </div></details>`;
  }

  function renderCal(box, entries) {
    const today = JB.today(), days = [];
    for (let d = 0; d < 30; d++) {
      const k = JB.addDays(today, d);
      const list = entries.filter((e) => e.due && !e.done && (d === 0 ? e.due <= k : e.due === k));
      days.push({ k, d, list });
    }
    const max = Math.max(1, ...days.map((x) => x.list.length));
    const upcoming = days.filter((x) => x.d > 0 && x.list.length).slice(0, 5);
    box.innerHTML = `<div class="rv-strip" role="img" aria-label="Reviews due over the next 30 days">${days.map((x) => { const dt = JB.parseDate(x.k); const lab = x.d === 0 ? 'Today' : dt.getDate() === 1 || x.d % 7 === 0 ? JB.fmtDate(x.k) : ''; return `<div class="rv-day ${x.d === 0 ? 'is-today' : ''}" title="${esc(JB.fmtDate(x.k, { weekday: 'short', day: 'numeric', month: 'short' }))}: ${x.list.length} due"><i style="--h:${x.list.length / max}">${x.list.length ? `<b>${x.list.length}</b>` : ''}</i><span>${esc(lab)}</span></div>`; }).join('')}</div>
      ${upcoming.length ? `<ul class="rv-up">${upcoming.map((x) => `<li><span class="rv-up-d">${esc(JB.fmtDate(x.k, { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span>${x.list.slice(0, 4).map((e) => `${JB.areaBadge(JB.light(e.id).area)} <a href="${JB.probHref(e.id)}">${esc(JB.light(e.id).title)}</a>`).join(' · ')}${x.list.length > 4 ? ` <span class="muted">+${x.list.length - 4}</span>` : ''}</span></li>`).join('')}</ul>` : '<p class="small muted">Nothing else scheduled in the next 30 days.</p>'}`;
  }

  async function runQueue(stage, due, rerender) {
    let i = 0, did = 0;
    const next = async () => {
      if (i >= due.length) {
        const all = Object.entries(JB.srs.all()).filter(([, r]) => r.due && !r.done).map(([, r]) => r.due).sort();
        const nd = all[0];
        stage.innerHTML = `<div class="rv-empty card-flat">${JB.ui.ring(1, 44, 4)}<div><b>${did ? 'Today’s reviews are done.' : 'Nothing is due today.'}</b><p class="muted small">${nd ? 'Next review: ' + esc(JB.fmtDate(nd, { weekday: 'long', day: 'numeric', month: 'short' })) + '.' : 'Problems you mark stuck or to revisit will appear here when they are due.'}</p></div></div>`;
        if (did) setTimeout(rerender, 900);
        return;
      }
      const e = due[i], l = JB.light(e.id), p = JB.progress.get(e.id);
      stage.innerHTML = `<article class="rv-card card rise" aria-live="polite">
        <div class="rv-card-top"><span class="small muted">${i + 1} of ${due.length} today</span><span class="small muted">review ${(e.step || 0) + 1} of 5 ${pips(e.step || 0)}</span></div>
        <div class="rv-card-h">${JB.areaBadge(l.area)}<h3>${esc(l.title)}</h3>${JB.diffDots(l.diff)}</div>
        <div class="small muted">${esc(l.src || '')} · in your log since ${esc(JB.fmtDate(e.added || JB.today()))} ${JB.flagBadges(l.flags)}</div>
        <div class="prose rv-st"><div class="loading"><span></span></div></div>
        ${p.rule ? `<div class="rv-rule"><span class="label">Your rule</span><p class="serif">${esc(p.rule)}</p></div>` : ''}
        <div class="rv-try" hidden></div>
        <div class="row rv-a"><button class="btn" data-act="try">${JB.icon('hint')} Try it here</button><a class="btn btn-ghost" href="${JB.probHref(e.id)}">Open the full page ${JB.icon('next')}</a></div>
        <div class="rv-judge"><button class="btn" data-act="again">Still stuck</button><button class="btn btn-primary" data-act="good">${JB.icon('check')} I solved it</button></div>
        <div class="rv-after" hidden></div>
      </article>`;
      JB.typeset(stage);
      let rec = null;
      try { rec = await JB.problem(e.id); } catch (er) {}
      const st = stage.querySelector('.rv-st');
      if (st) { st.innerHTML = rec ? await statementOf(e.id) : '<p class="muted">Statement unavailable.</p>'; JB.typeset(st, { eager: true }); }
      const tryBox = stage.querySelector('.rv-try');
      let hintN = 0;
      const renderTry = () => {
        const lad = (rec && rec.ladder) || [];
        tryBox.innerHTML = `<p class="small muted">Work on paper first. Hints come one at a time; the solution is last.</p>
          ${lad.slice(0, hintN).map((h) => `<div class="rv-hint"><span class="label">${esc(h.label)}</span><div class="prose">${h.html}</div></div>`).join('')}
          <div class="row">${hintN < lad.length ? `<button class="btn btn-sm" data-act="hint">${JB.icon('hint')} ${hintN ? 'Next hint' : 'First hint'} (${hintN + 1} of ${lad.length})</button>` : ''}<button class="btn btn-sm btn-ghost" data-act="sol">${JB.icon('eye')} Show the solution</button></div>
          <div class="rv-sol prose" hidden>${(rec && rec.sol) || ''}</div>`;
        JB.typeset(tryBox, { eager: true });
      };
      const card = stage.querySelector('.rv-card');
      const judge = (outcome) => {
        JB.srs.review(e.id, outcome); did++;
        const r = JB.srs.all()[e.id] || {};
        if (outcome === 'good') {
          if (r.done) { JB.progress.mark(e.id, 'solved'); JB.ui.note('Retired: solved five times in a row'); }
          else JB.ui.note('Good. Back in ' + STEPS[r.step] + ' days');
          JB.fx.good();
          i++; next();
        } else {
          const after = card.querySelector('.rv-after');
          card.querySelector('.rv-judge').hidden = true;
          after.hidden = false;
          after.innerHTML = `<label class="field"><span class="label">Write the rule for next time</span><textarea rows="2" class="rv-rule-in" placeholder="What would have unlocked it? One sentence.">${esc(JB.progress.get(e.id).rule || '')}</textarea></label><div class="row"><button class="btn btn-primary" data-act="cont">Save and continue</button><span class="small muted">It comes back tomorrow.</span></div>`;
          after.querySelector('textarea').focus();
        }
      };
      card.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act;
        if (a === 'try') { tryBox.hidden = !tryBox.hidden; if (!tryBox.hidden) renderTry(); }
        if (a === 'hint') { hintN++; renderTry(); }
        if (a === 'sol') { const s = tryBox.querySelector('.rv-sol'); s.hidden = false; JB.typeset(s, { eager: true }); b.remove(); JB.progress.attempt(e.id, { sawSolution: true, result: 'stuck', review: true }); }
        if (a === 'good') judge('good');
        if (a === 'again') judge('again');
        if (a === 'cont') { const v = card.querySelector('.rv-rule-in').value.trim(); if (v) JB.progress.set(e.id, { rule: v }); i++; next(); }
      });
    };
    next();
  }

  /* =============================================================== #cards */
  let deckCache = null;
  async function buildDeck() {
    if (deckCache) return deckCache;
    const [bx, tech] = await Promise.all([JB.load('boxes').catch(() => []), JB.load('tech').catch(() => ({}))]);
    const boxes = Array.isArray(bx) ? bx : (bx && bx.boxes) || [];
    const cards = [];
    const KIND = { theorem: 'Theorem', lemma: 'Lemma', corollary: 'Corollary', definition: 'Definition' };
    boxes.forEach((b) => {
      if (!KIND[b.kind] || !/^ch\d\d$/.test(b.ch || '') || !chArea(b.ch) || !b.html) return;
      const lab = KIND[b.kind] + (b.num && !/None/.test(b.num) ? ' ' + b.num : '');
      cards.push({ id: 'b:' + b.id, type: 'thm', ch: b.ch, area: chArea(b.ch), kind: lab,
        front: `<div class="fc-kind">${esc(lab)}</div><div class="fc-q">${b.titleHtml || esc(b.title || '')}</div><p class="fc-ask">${b.kind === 'definition' ? 'Define it.' : 'State it, with its conditions.'}</p>`,
        back: `<div class="fc-kind">${esc(lab)} · ${b.titleHtml || esc(b.title || '')}</div><div class="prose fc-a">${b.html}</div>`, link: '#ch-' + b.ch.slice(2) + '~' + (b.anchor || '') });
    });
    (tech.techniques || []).forEach((t) => {
      if (!t.lookfor || !chArea(t.ch) || t.id === 'tech:read') return;
      cards.push({ id: 't:' + t.id, type: 'tech', ch: t.ch, area: chArea(t.ch), kind: 'Technique trigger',
        front: `<div class="fc-kind">Which technique?</div><div class="fc-lead">Look for</div><div class="prose fc-a">${t.lookfor}</div>`,
        back: `<div class="fc-kind">Technique ${esc(t.num || '')}</div><div class="fc-q">${t.titleHtml || esc(t.title)}</div>${t.works ? `<div class="fc-lead">Works</div><div class="prose fc-a">${t.works}</div>` : ''}`, link: techHref(t.id) });
    });
    (tech.signals || []).forEach((s) => {
      const plain = String(s.if || '').replace(/<[^>]+>/g, '').trim();
      if (!plain || /^if you see/i.test(plain) || !chArea(s.ch) || !s.try) return;
      cards.push({ id: 's:' + JB.hashStr((s.ch || '') + s.if + s.try).toString(36), type: 'sig', ch: s.ch, area: chArea(s.ch), kind: 'Signal',
        front: `<div class="fc-kind">When to use what</div><div class="fc-lead">If you see</div><div class="prose fc-a">${s.if}</div>`,
        back: `<div class="fc-kind">Signal · Chapter ${+s.ch.slice(2)}</div><div class="fc-lead">try</div><div class="prose fc-a">${s.try}</div>`, link: '#ch-' + s.ch.slice(2) });
    });
    deckCache = cards;
    return cards;
  }

  const cardFilter = { type: 'all', area: 'all', ch: 'all' };
  JB.route('cards', async (el) => {
    JB.shell.title('Flashcards');
    const deck = await buildDeck();
    el.innerHTML = `<div class="page pr-page pr-cards">
      <header class="page-head"><div class="eyebrow">Retrieval practice</div><h1>Flashcards</h1>
      <p>Theorems, definitions and the triggers that tell you which technique to reach for. Say the answer before you flip. Cards you know come back after 1, 3, 7, 14 and 30 days; the others tomorrow.</p></header>
      <div class="fc-filters">
        ${JB.ui.seg('ftype', [{ value: 'all', label: 'All' }, { value: 'thm', label: 'Theorems' }, { value: 'tech', label: 'Techniques' }, { value: 'sig', label: 'Signals' }], cardFilter.type)}
        <div class="chips fc-areas">${['all'].concat(AREAS).map((a) => `<button class="chip ${cardFilter.area === a ? 'on' : ''}" data-area="${a}">${a === 'all' ? 'All areas' : JB.areaBadge(a) + ' ' + JB.AREAS[a]}</button>`).join('')}</div>
        <label class="fc-ch"><span class="sr">Chapter</span><select data-ch></select></label>
      </div>
      <div class="fc-count"></div>
      <div class="fc-stage"></div>
    </div>`;
    const root = el.querySelector('.pr-cards');
    const sel = root.querySelector('[data-ch]');
    const fillCh = () => {
      const chs = Array.from(new Set(deck.filter((c) => cardFilter.area === 'all' || c.area === cardFilter.area).map((c) => c.ch))).sort();
      if (cardFilter.ch !== 'all' && !chs.includes(cardFilter.ch)) cardFilter.ch = 'all';
      sel.innerHTML = `<option value="all">All chapters</option>` + chs.map((c) => { const ch = JB.chapter(c); return `<option value="${c}" ${cardFilter.ch === c ? 'selected' : ''}>${ch ? ch.num + ' · ' + esc(ch.title) : c}</option>`; }).join('');
    };
    const filtered = () => deck.filter((c) => (cardFilter.type === 'all' || c.type === cardFilter.type) && (cardFilter.area === 'all' || c.area === cardFilter.area) && (cardFilter.ch === 'all' || c.ch === cardFilter.ch));
    const summary = () => {
      const f = filtered(); const today = JB.today();
      const due = f.filter((c) => { const r = JB.cards.get(c.id); return r && r.due && r.due <= today; });
      const fresh = f.filter((c) => !JB.cards.get(c.id));
      const known = f.length - fresh.length - due.length;
      return { f, due, fresh, known };
    };
    const showIntro = () => {
      const s = summary();
      root.querySelector('.fc-count').innerHTML = `<div class="pr-stats"><div class="stat"><b>${s.due.length}</b><span>due</span></div><div class="stat"><b>${s.fresh.length}</b><span>new</span></div><div class="stat"><b>${s.known}</b><span>resting</span></div></div>`;
      const n = Math.min(15, s.due.length + s.fresh.length);
      root.querySelector('.fc-stage').innerHTML = n ? `<div class="fc-start card-flat"><p>${s.due.length ? `<b>${Math.min(15, s.due.length)} due</b>${n > s.due.length ? ` and ${n - Math.min(15, s.due.length)} new` : ''}` : `<b>${n} new cards</b>`} in this session, about ${Math.max(2, Math.round(n * 0.4))} minutes.</p><button class="btn btn-primary btn-lg" data-act="start">${JB.icon('cards')} Start a session of ${n}</button></div>`
        : `<div class="fc-start card-flat"><p><b>Nothing due in this deck.</b> Every card here is resting until its next review. Pick another deck, or come back tomorrow.</p></div>`;
    };
    root.addEventListener('click', (e) => {
      const a = e.target.closest('button[data-area]');
      if (a) { cardFilter.area = a.dataset.area; root.querySelectorAll('[data-area]').forEach((x) => x.classList.toggle('on', x === a)); fillCh(); showIntro(); return; }
      const st = e.target.closest('[data-act=start]');
      if (st) { const s = summary(); const pick = s.due.slice(0, 15).concat(JB.shuffle(s.fresh).slice(0, Math.max(0, 15 - Math.min(15, s.due.length)))); runCards(root.querySelector('.fc-stage'), JB.shuffle(pick), showIntro); }
    });
    JB.ui.bindSeg(root, 'ftype', (v) => { cardFilter.type = v; showIntro(); });
    sel.addEventListener('change', () => { cardFilter.ch = sel.value; showIntro(); });
    fillCh(); showIntro();
  });

  function runCards(stage, list, done) {
    let i = 0, right = 0, flipped = false;
    const show = () => {
      if (i >= list.length) {
        stage.innerHTML = `<div class="fc-done card rise">${JB.ui.ring(right / list.length, 64, 5)}<div><h3>Session done</h3><p>You knew <b>${right} of ${list.length}</b>. ${right === list.length ? 'Every one. They rest for a while now.' : 'The others come back tomorrow; that is how they stick.'}</p><div class="row"><button class="btn btn-primary" data-act="again">Another session</button></div></div></div>`;
        stage.querySelector('[data-act=again]').addEventListener('click', done);
        JB.fx.chime();
        return;
      }
      const c = list[i]; flipped = false;
      stage.innerHTML = `<div class="fc-prog"><span class="small muted">${i + 1} / ${list.length}</span><span class="bar"><i style="width:${(100 * i) / list.length}%"></i></span></div>
        <div class="fc" data-carea="${c.area}"><div class="fc-in" role="button" tabindex="0" aria-label="Flip the card" aria-pressed="false">
          <div class="fc-face fc-front">${JB.areaBadge(c.area)}${c.front}<span class="fc-tap small muted">Tap or press Space to flip</span></div>
          <div class="fc-face fc-back" aria-hidden="true">${JB.areaBadge(c.area)}${c.back}${c.link ? `<a class="small fc-link" href="${c.link}" tabindex="-1">Open in the book</a>` : ''}</div>
        </div></div>
        <div class="fc-grade" hidden><button class="btn btn-lg" data-g="0">Not yet</button><button class="btn btn-primary btn-lg" data-g="1">${JB.icon('check')} I knew it</button></div>`;
      JB.typeset(stage, { eager: true });
      const fc = stage.querySelector('.fc'), btn = stage.querySelector('.fc-in');
      btn.addEventListener('click', (e) => { if (e.target.closest('a')) return; doFlip(); });
      btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.target.closest('a')) { e.preventDefault(); doFlip(); } });
      stage.querySelector('.fc-grade').addEventListener('click', (e) => { const g = e.target.closest('[data-g]'); if (g) grade(g.dataset.g === '1'); });
      btn.focus({ preventScroll: true });
      function doFlip() {
        flipped = !flipped; fc.classList.toggle('flipped', flipped); btn.setAttribute('aria-pressed', flipped);
        stage.querySelector('.fc-back').setAttribute('aria-hidden', !flipped); stage.querySelector('.fc-front').setAttribute('aria-hidden', flipped);
        { const lk = stage.querySelector('.fc-back .fc-link'); if (lk) lk.tabIndex = flipped ? 0 : -1; }
        if (flipped) stage.querySelector('.fc-grade').hidden = false;
        JB.fx.tap();
      }
      stage._flip = doFlip;
    };
    const grade = (good) => {
      if (!flipped) return;
      JB.cards.grade(list[i].id, good); if (good) { right++; JB.fx.good(); } else JB.fx.tap();
      i++; show();
    };
    JB.key(' ', () => stage._flip && i < list.length && stage._flip(), 'Flip the card');
    JB.key('ArrowRight', () => grade(true), 'I knew it');
    JB.key('ArrowLeft', () => grade(false), 'Not yet');
    JB.key('2', () => grade(true));
    JB.key('1', () => grade(false));
    show();
  }

  /* =============================================================== #quiz */
  const BAD_ANSWERS = new Set(['tech:read']);
  function quizPool(area) {
    const meta = JB.book.meta, out = [];
    meta.problems.forEach((p) => {
      if (!AREAS.includes(p.area) || !p.tech || !p.tech[0] || BAD_ANSWERS.has(p.tech[0]) || !JB.book.techLight[p.tech[0]]) return;
      if (!['example', 'practice', 'paper', 'shortlist', 'mock'].includes(p.kind)) return;
      if (area !== 'mix' && p.area !== area) return;
      out.push({ pid: p.id, correct: p.tech[0], avoid: p.tech, ck: p.ck });
    });
    (content().quizExtra || []).forEach((q) => {
      const l = q && JB.light(q.problem); if (!l || !Array.isArray(q.options) || !q.options.length) return;
      if (area !== 'mix' && l.area !== area) return;
      const correct = typeof q.correct === 'number' ? q.options[q.correct] : q.correct;
      if (!correct || !JB.book.techLight[correct]) return;
      out.push({ pid: l.id, correct, options: q.options.filter((o) => JB.book.techLight[o]), avoid: [correct], ck: l.ck, extra: true });
    });
    return out;
  }
  function distractors(item) {
    const l = JB.light(item.pid), area = l.area;
    const avoid = new Set(item.avoid || []);
    const mainCount = {};
    JB.book.meta.problems.forEach((p) => { if (p.tech && p.tech[0]) mainCount[p.tech[0]] = (mainCount[p.tech[0]] || 0) + 1; });
    let cand = Object.values(JB.book.techLight).filter((t) => !avoid.has(t.id) && !BAD_ANSWERS.has(t.id) && chArea(t.ch) === area && mainCount[t.id]);
    if (cand.length < 3) cand = Object.values(JB.book.techLight).filter((t) => !avoid.has(t.id) && !BAD_ANSWERS.has(t.id) && chArea(t.ch) === area);
    /* prefer techniques from other chapters than the correct one, so the options are not near-duplicates */
    const cc = (JB.book.techLight[item.correct] || {}).ch;
    const other = JB.shuffle(cand.filter((t) => t.ch !== cc)), same = JB.shuffle(cand.filter((t) => t.ch === cc));
    return other.slice(0, 2).concat(same.slice(0, 1)).concat(other.slice(2)).slice(0, 3).map((t) => t.id);
  }
  function pickRound(area, n = 8) {
    const pool = quizPool(area);
    const due = JB.shuffle(pool.filter((q) => { const r = JB.cards.get('q:' + q.pid); return r && r.due && r.due <= JB.today(); })).slice(0, 3);
    const used = new Set(due.map((q) => q.pid));
    const fresh = pool.filter((q) => !used.has(q.pid) && !JB.cards.get('q:' + q.pid));
    const rest = fresh.length >= n ? fresh : pool.filter((q) => !used.has(q.pid));
    const byCk = {};
    rest.forEach((q) => (byCk[q.ck] = byCk[q.ck] || []).push(q));
    let cks = JB.shuffle(Object.keys(byCk));
    if (area === 'mix') { /* interleave areas so a mixed round really is mixed */
      const byA = {}; cks.forEach((ck) => { const a = (JB.light(byCk[ck][0].pid) || {}).area; (byA[a] = byA[a] || []).push(ck); });
      const lists = JB.shuffle(Object.values(byA)); cks = [];
      for (let k = 0; lists.some((l) => l[k]); k++) lists.forEach((l) => l[k] && cks.push(l[k]));
    }
    const out = due.slice();
    const cap = area === 'mix' ? 2 : 4;
    for (let pass = 0; pass < 2 && out.length < n; pass++) for (const ck of cks) { let c = 0; for (const q of JB.shuffle(byCk[ck])) { if (out.length >= n || (pass === 0 && c >= cap)) break; if (!used.has(q.pid)) { out.push(q); used.add(q.pid); c++; } } if (out.length >= n) break; }
    return JB.shuffle(out).map((q) => Object.assign({}, q, { opts: JB.shuffle(q.options && q.options.length >= 2 ? q.options.slice(0, 4) : [q.correct].concat(distractors(q))) }));
  }

  let quizArea = 'mix';
  JB.route('quiz', async (el) => {
    JB.shell.title('Which technique?');
    const techs = await JB.techniques().catch(() => []);
    const T = {}; techs.forEach((t) => (T[t.id] = t));
    el.innerHTML = `<div class="page pr-page pr-quiz">
      <header class="page-head"><div class="eyebrow">Quick quiz</div><h1>Which technique?</h1>
      <p>Read the statement, then choose the idea you would try first. No solving needed: this trains the moment of recognition, which is where most contest time is lost.</p></header>
      <div class="qz-top">${JB.ui.seg('qarea', [{ value: 'mix', label: 'Mixed' }].concat(AREAS.map((a) => ({ value: a, label: JB.AREAS[a] }))), quizArea)}</div>
      <div class="qz-stage"></div>
      <section class="section qz-hist"></section>
    </div>`;
    const root = el.querySelector('.pr-quiz');
    const stage = root.querySelector('.qz-stage');
    const hist = () => {
      const q = JB.store.get('quiz', {}); const by = q.byArea || {};
      root.querySelector('.qz-hist').innerHTML = AREAS.some((a) => by[a] && by[a].n) ? `<h2>Your recognition so far</h2><div class="qz-areas">${AREAS.map((a) => { const r = by[a] || { n: 0, right: 0 }; return `<div class="ex-abar"><span class="ex-abar-l">${JB.areaBadge(a)} ${JB.AREAS[a]}</span><span class="bar"><i class="bg${a}" style="width:${r.n ? (100 * r.right) / r.n : 0}%"></i></span><span class="ex-abar-v">${r.n ? `<b>${r.right}</b>/${r.n}` : '<span class="faint">—</span>'}</span></div>`; }).join('')}</div>` : '';
    };
    const start = async () => {
      stage.innerHTML = '<div class="loading"><span></span></div>';
      const round = pickRound(quizArea, 8);
      if (!round.length) { stage.innerHTML = '<p class="muted">No questions available for this area.</p>'; return; }
      const recs = {};
      await Promise.all(round.map((q) => JB.problem(q.pid).then((r) => (recs[q.pid] = r)).catch(() => {})));
      playRound(stage, round.filter((q) => recs[q.pid]), recs, T, () => { hist(); }, start);
    };
    JB.ui.bindSeg(root, 'qarea', (v) => { quizArea = v; start(); });
    hist();
    start();
  });

  function playRound(stage, round, recs, T, onEnd, restart) {
    let i = 0, right = 0, answered = false;
    const per = {};
    const tt = (id) => (T[id] ? T[id].titleHtml || esc(T[id].title) : esc((JB.book.techLight[id] || {}).title || id));
    const show = () => {
      if (i >= round.length) return end();
      answered = false;
      const q = round[i], l = JB.light(q.pid), r = recs[q.pid];
      let st = r.st || '';
      (r.figs || []).forEach((f) => { if (st.indexOf('data-fig="' + f + '"') < 0) st += JB.figHtml(f); });
      stage.innerHTML = `<article class="qz card rise">
        <div class="qz-prog">${round.map((_, k) => `<i class="${k < i ? (round[k].ok ? 'ok' : 'no') : k === i ? 'cur' : ''}"></i>`).join('')}<span class="small muted">${i + 1} / ${round.length}</span></div>
        <div class="qz-h">${JB.areaBadge(l.area)}<span class="small muted">${esc(l.src || l.title)}</span>${JB.flagBadges(l.flags)}</div>
        <div class="prose qz-st">${st}</div>
        <div class="qz-q">Which technique would you try first?</div>
        <div class="qz-opts">${q.opts.map((o, k) => `<button class="qz-o" data-o="${esc(o)}"><kbd>${k + 1}</kbd><span>${tt(o)}</span></button>`).join('')}</div>
        <div class="qz-fb" hidden></div>
      </article>`;
      JB.typeset(stage, { eager: true });
      stage.querySelector('.qz-opts').addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b) answer(b.dataset.o); });
    };
    const answer = (o) => {
      if (answered) return; answered = true;
      const q = round[i], l = JB.light(q.pid), r = recs[q.pid], t = T[q.correct] || {};
      const ok = o === q.correct; q.ok = ok; if (ok) right++;
      per[l.area] = per[l.area] || { n: 0, right: 0 }; per[l.area].n++; if (ok) per[l.area].right++;
      JB.cards.grade('q:' + q.pid, ok);
      JB.store.update('quiz', {}, (s) => { s.byArea = s.byArea || {}; const a = (s.byArea[l.area] = s.byArea[l.area] || { n: 0, right: 0 }); a.n++; if (ok) a.right++; s.seen = s.seen || {}; const x = (s.seen[q.pid] = s.seen[q.pid] || { n: 0, right: 0 }); x.n++; if (ok) x.right++; x.last = JB.today(); });
      ok ? JB.fx.good() : JB.fx.tap();
      stage.querySelectorAll('.qz-o').forEach((b) => { b.disabled = true; if (b.dataset.o === q.correct) b.classList.add('good'); else if (b.dataset.o === o) b.classList.add('bad'); });
      const why = r.why || r.idea || '';
      const fb = stage.querySelector('.qz-fb');
      fb.hidden = false;
      fb.innerHTML = `<div class="qz-verdict ${ok ? 'ok' : 'no'}">${ok ? JB.icon('check') + ' Right.' : 'Not this time.'} The book’s main idea here is <a href="${techHref(q.correct)}">${tt(q.correct)}</a>.</div>
        ${t.lookfor ? `<div class="qz-why"><span class="lbl lbl-lookfor">Look for</span><div class="prose">${t.lookfor}</div></div>` : ''}
        ${t.works ? `<div class="qz-why"><span class="lbl lbl-works">Works</span><div class="prose">${t.works}</div></div>` : ''}
        ${why ? `<div class="qz-why"><span class="lbl lbl-idea">How the idea is found here</span><div class="prose">${why}</div></div>` : ''}
        <div class="row qz-a"><a class="btn btn-ghost" href="${JB.probHref(q.pid)}">${JB.icon('eye')} See the solution</a><button class="btn btn-primary" data-act="next">${i + 1 < round.length ? 'Next question' : 'See the round'} ${JB.icon('next')}</button></div>`;
      JB.typeset(fb, { eager: true });
      fb.querySelector('[data-act=next]').addEventListener('click', () => { i++; show(); });
      fb.querySelector('[data-act=next]').focus({ preventScroll: true });
      if (!JB.reducedMotion()) fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    const end = () => {
      JB.store.update('quiz', {}, (s) => { s.rounds = (s.rounds || []).concat({ t: Date.now(), day: JB.today(), area: quizArea, n: round.length, right }).slice(-100); s.last = JB.today(); });
      const line = right === round.length ? 'Every one recognised. That is the instinct the exam rewards.' : right >= round.length * 0.75 ? 'Strong recognition. Read the explanations of the ones you missed once more.' : right >= round.length / 2 ? 'Half the battle is recognition, and it is improving. The missed ones return in your next rounds.' : 'Recognition grows with exposure. The missed ones come back tomorrow, with their reasons.';
      stage.innerHTML = `<div class="qz-end card rise"><div class="qz-end-h">${JB.ui.ring(right / round.length, 72, 6)}<div><h3>${right} of ${round.length}</h3><p class="muted">${esc(line)}</p></div></div>
        <div class="qz-areas">${AREAS.filter((a) => per[a]).map((a) => `<div class="ex-abar"><span class="ex-abar-l">${JB.areaBadge(a)} ${JB.AREAS[a]}</span><span class="bar"><i class="bg${a}" style="width:${(100 * per[a].right) / per[a].n}%"></i></span><span class="ex-abar-v"><b>${per[a].right}</b>/${per[a].n}</span></div>`).join('')}</div>
        <div class="qz-miss">${round.filter((q) => !q.ok).map((q) => `<a class="pcard" href="${JB.probHref(q.pid)}"><div class="pcard-h">${JB.areaBadge(JB.light(q.pid).area)}<span class="pcard-t">${esc(JB.light(q.pid).title)}</span></div><div class="pcard-s">needed: ${tt(q.correct)}</div></a>`).join('')}</div>
        <div class="row"><button class="btn btn-primary" data-act="again">${JB.icon('refresh')} Another round</button><a class="btn btn-ghost" href="#cards">Flashcards</a></div></div>`;
      JB.typeset(stage, { eager: true });
      stage.querySelector('[data-act=again]').addEventListener('click', restart);
      onEnd();
    };
    [1, 2, 3, 4].forEach((k) => JB.key(String(k), () => { const b = stage.querySelectorAll('.qz-o')[k - 1]; if (b && !answered) answer(b.dataset.o); }, k === 1 ? 'Choose option 1–4' : ''));
    JB.key('Enter', () => { const b = stage.querySelector('[data-act=next]'); if (b && answered) b.click(); }, 'Next question');
    show();
  }

  /* =============================================================== #puzzles hub */
  const KIND = { order: 'Put the steps in order', missing: 'Fill in the missing step', error: 'Find the error' };
  JB.route('puzzles', async (el) => {
    JB.shell.title('Proof puzzles');
    const pz = coll('puzzles'), walks = coll('walks'), wf = coll('whatifs');
    const st = PZ.all();
    const tag = (key) => { const s = st[key] || {}; return s.solved || s.done ? `<span class="badge badge-good">${JB.icon('check')} done</span>` : s.tries ? '<span class="badge">tried</span>' : ''; };
    const areaOf = (it) => { const l = it.problem && JB.light(it.problem); return l ? JB.areaBadge(l.area) : ''; };
    const card = (href, it, kindLabel, key) => `<a class="pz-card card card-link" href="${href}"><div class="pz-card-k">${areaOf(it)}<span class="small muted">${esc(kindLabel)}</span>${it.sample ? '<span class="badge">sample</span>' : ''}${tag(key)}</div><h3>${esc(it.title || it.id)}</h3></a>`;
    const kinds = ['order', 'missing', 'error'];
    el.innerHTML = `<div class="page pr-page pr-puzzles">
      <header class="page-head"><div class="eyebrow">Proofs, hands-on</div><h1>Puzzles and walkthroughs</h1>
      <p>Proofs taken apart: put the steps in order, fill the gap, find the flaw. Walkthroughs ask you to make the key choice at each step, and the “what if?” variants change one condition to see what breaks.</p></header>
      ${usingSamples('puzzles') && usingSamples('walks') ? '<p class="small muted">Showing a few built-in samples; the full authored set has not been loaded.</p>' : ''}
      ${kinds.map((k) => { const items = pz.filter((p) => p.kind === k); return items.length ? `<section class="section"><h2>${JB.icon(k === 'order' ? 'steps' : k === 'missing' ? 'puzzle' : 'eye')} ${esc(KIND[k])} <span class="muted small">${items.length}</span></h2><div class="grid">${items.map((p) => card('#puzzle-' + p.id, p, KIND[k], p.id)).join('')}</div></section>` : ''; }).join('')}
      ${walks.length ? `<section class="section"><h2>${JB.icon('compass')} Walkthroughs <span class="muted small">${walks.length}</span></h2><div class="grid">${walks.map((w) => card('#walk-' + w.id, w, (w.steps || []).length + ' decisions', 'walk:' + w.id)).join('')}</div></section>` : ''}
      ${wf.length ? `<section class="section"><h2>${JB.icon('shuffle')} What if? <span class="muted small">${wf.length}</span></h2><div class="grid">${wf.map((w) => card('#whatif-' + w.id, w, 'Change one condition', 'whatif:' + w.id)).join('')}</div></section>` : ''}
    </div>`;
    JB.typeset(el);
  });

  const findIn = (name, id) => coll(name).find((x) => String(x.id) === String(id)) || SAMPLES[name].find((x) => x.id === id);
  const notFound = (el, what) => { el.innerHTML = `<div class="page"><div class="empty"><h2>${esc(what)} not found</h2><p><a class="btn" href="#puzzles">All puzzles</a></p></div></div>`; };

  /* =============================================================== #puzzle-<id> */
  JB.route('puzzle-', async (el, id) => {
    const pz = findIn('puzzles', id);
    if (!pz) return notFound(el, 'Puzzle');
    JB.shell.title(pz.title || 'Puzzle');
    const l = pz.problem && JB.light(pz.problem);
    let statement = pz.statement || '';
    if (!statement && l) statement = await statementOf(pz.problem);
    el.innerHTML = `<div class="page pr-page page-read pz-page">
      <a class="backlink" href="#puzzles">${JB.icon('back')} Puzzles</a>
      <div class="eyebrow">${esc(KIND[pz.kind] || 'Puzzle')}${pz.sample ? ' · sample' : ''}</div>
      <h1 class="pz-t">${esc(pz.title || '')}</h1>
      ${probLine(l)}
      <div class="prose pz-st">${statement}</div>
      <div class="pz-body"></div>
      <div class="pz-msg" role="status" aria-live="polite"></div>
      ${pz.source ? `<p class="small muted pz-src">${esc(pz.source)}</p>` : ''}
    </div>`;
    const body = el.querySelector('.pz-body'), msg = el.querySelector('.pz-msg');
    const say = (html, cls) => { msg.className = 'pz-msg ' + (cls || ''); msg.innerHTML = html; JB.typeset(msg, { eager: true }); if (cls === 'good' || cls === 'bad') { const r = msg.getBoundingClientRect(); if (r.bottom > innerHeight - 80) window.scrollBy({ top: r.bottom - innerHeight + 96, behavior: JB.reducedMotion() ? 'auto' : 'smooth' }); } };
    if (pz.kind === 'order') orderPuzzle(body, pz, say);
    else if (pz.kind === 'missing') missingPuzzle(body, pz, say);
    else if (pz.kind === 'error') errorPuzzle(body, pz, say);
    else body.innerHTML = '<p class="muted">Unknown puzzle type.</p>';
    JB.typeset(el, { eager: true });
  });

  function orderPuzzle(body, pz, say) {
    const steps = pz.steps || [];
    const rnd = JB.seeded(JB.hashStr(pz.id + ':' + Date.now()));
    let order = steps.map((_, k) => k);
    for (let t = 0; t < 10 && order.every((v, k) => v === k) && steps.length > 1; t++) order = JB.shuffle(order, rnd);
    let selected = -1, tries = PZ.get(pz.id).tries || 0, solved = false;
    body.innerHTML = `<p class="small muted pz-help">Drag the grip, or tap a step and use the arrows. Keyboard: focus a step, press Space to pick it up, then ↑ ↓.</p>
      <ol class="pz-list" aria-label="Proof steps"></ol>
      <div class="row pz-a"><button class="btn btn-primary" data-act="check">${JB.icon('check')} Check the order</button><button class="btn btn-ghost" data-act="reveal">Show the right order</button></div>`;
    const ol = body.querySelector('.pz-list');
    const draw = () => {
      ol.innerHTML = order.map((s, pos) => `<li class="pz-item ${selected === pos ? 'sel' : ''}" data-pos="${pos}" data-s="${s}" tabindex="0" aria-roledescription="draggable step" aria-label="Step in position ${pos + 1}">
        <span class="pz-grip" aria-hidden="true">${JB.icon('drag')}</span><span class="pz-num">${pos + 1}</span><div class="prose pz-step">${steps[s]}</div>
        <span class="pz-mv"><button class="btn btn-icon btn-sm" data-mv="-1" aria-label="Move up" ${pos === 0 ? 'disabled' : ''}>${upIc}</button><button class="btn btn-icon btn-sm" data-mv="1" aria-label="Move down" ${pos === order.length - 1 ? 'disabled' : ''}>${downIc}</button></span></li>`).join('');
      JB.typeset(ol, { eager: true });
    };
    const upIc = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
    const downIc = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    const clearMarks = () => { ol.querySelectorAll('.pz-item').forEach((x) => x.classList.remove('ok', 'wrong')); };
    const move = (pos, d) => {
      const to = pos + d; if (to < 0 || to >= order.length || solved) return;
      flip(ol, () => {
        const items = Array.from(ol.children);
        [order[pos], order[to]] = [order[to], order[pos]];
        if (d < 0) ol.insertBefore(items[pos], items[to]); else ol.insertBefore(items[to], items[pos]);
        renumber();
      });
      selected = to; markSel(); clearMarks();
      const it = ol.children[to]; it.focus({ preventScroll: false });
      say(`Moved to position ${to + 1}.`, 'quiet');
      JB.fx.tap();
    };
    const renumber = () => Array.from(ol.children).forEach((li, k) => { li.dataset.pos = k; li.querySelector('.pz-num').textContent = k + 1; li.setAttribute('aria-label', 'Step in position ' + (k + 1)); li.querySelector('[data-mv="-1"]').disabled = k === 0; li.querySelector('[data-mv="1"]').disabled = k === order.length - 1; });
    const markSel = () => Array.from(ol.children).forEach((li, k) => li.classList.toggle('sel', k === selected));
    draw();

    ol.addEventListener('click', (e) => {
      const mv = e.target.closest('[data-mv]');
      const li = e.target.closest('.pz-item'); if (!li || solved) return;
      const pos = +li.dataset.pos;
      if (mv) { move(pos, +mv.dataset.mv); return; }
      if (dragMoved) return;
      selected = selected === pos ? -1 : pos; markSel();
    });
    ol.addEventListener('keydown', (e) => {
      const li = e.target.closest('.pz-item'); if (!li || solved || e.target.closest('button')) return;
      const pos = +li.dataset.pos;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); selected = selected === pos ? -1 : pos; markSel(); say(selected >= 0 ? 'Picked up step ' + (pos + 1) + '. Use the arrow keys to move it.' : 'Dropped.', 'quiet'); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault(); const d = e.key === 'ArrowUp' ? -1 : 1;
        if (selected === pos) move(pos, d); else { const t = ol.children[pos + d]; if (t) t.focus(); }
      } else if (e.key === 'Escape') { selected = -1; markSel(); }
    });

    /* pointer drag */
    let drag = null, dragMoved = false;
    ol.addEventListener('pointerdown', (e) => {
      const li = e.target.closest('.pz-item'); if (!li || solved || e.target.closest('button') || e.button > 0) return;
      if (e.pointerType !== 'mouse' && !e.target.closest('.pz-grip')) return;
      const items = Array.from(ol.children);
      drag = { li, pos: +li.dataset.pos, y0: e.clientY, id: e.pointerId, rects: items.map((x) => x.getBoundingClientRect()), items, started: false, target: +li.dataset.pos };
      dragMoved = false;
      if (e.pointerType !== 'mouse') e.preventDefault();
    });
    const onMove = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = e.clientY - drag.y0;
      if (!drag.started) { if (Math.abs(dy) < 6) return; drag.started = true; dragMoved = true; try { drag.li.setPointerCapture(e.pointerId); } catch (er) {} drag.li.classList.add('dragging'); ol.classList.add('is-dragging'); clearMarks(); }
      e.preventDefault();
      const r = drag.rects, p = drag.pos, h = r[p].height + 8;
      const c = r[p].top + r[p].height / 2 + dy;
      let t = 0; r.forEach((rc, k) => { if (k !== p && rc.top + rc.height / 2 < c) t++; });
      drag.target = t;
      drag.li.style.transform = `translateY(${dy}px)`;
      drag.items.forEach((x, k) => { if (k === p) return; let s = 0; if (p < t && k > p && k <= t) s = -h; if (p > t && k < p && k >= t) s = h; x.style.transform = s ? `translateY(${s}px)` : ''; });
    };
    const onUp = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (!d.started) return;
      d.items.forEach((x) => { x.style.transition = 'none'; x.style.transform = ''; });
      d.li.classList.remove('dragging'); ol.classList.remove('is-dragging');
      const v = order.splice(d.pos, 1)[0]; order.splice(d.target, 0, v);
      const node = d.items[d.pos]; const rest = d.items.filter((x) => x !== node);
      rest.splice(d.target, 0, node); rest.forEach((x) => ol.appendChild(x));
      renumber(); selected = -1; markSel();
      requestAnimationFrame(() => d.items.forEach((x) => (x.style.transition = '')));
      if (d.target !== d.pos) { say(`Moved to position ${d.target + 1}.`, 'quiet'); JB.fx.tap(); }
      setTimeout(() => (dragMoved = false), 50);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    onLeave(() => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); });

    body.querySelector('.pz-a').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'check') {
        if (solved) return;
        tries++;
        let wrong = 0;
        Array.from(ol.children).forEach((li, k) => { const ok = order[k] === k; li.classList.toggle('ok', ok); li.classList.toggle('wrong', !ok); if (!ok) wrong++; });
        if (!wrong) { solved = true; PZ.set(pz.id, { solved: true, tries }); ol.classList.add('solved'); JB.fx.good(); say(`<b>Right order.</b> ${tries === 1 ? 'First try.' : 'Solved in ' + tries + ' tries.'} Read it once more from top to bottom: that is the proof.`, 'good'); b.disabled = true; }
        else { PZ.set(pz.id, { tries }); say(`${wrong} step${wrong > 1 ? 's are' : ' is'} out of place. Ask of each step: what does it need, and has that already been shown above it?`, 'bad'); }
      }
      if (b.dataset.act === 'reveal') {
        flip(ol, () => { order = steps.map((_, k) => k); Array.from(ol.children).sort((x, y) => +x.dataset.s - +y.dataset.s).forEach((x) => ol.appendChild(x)); renumber(); });
        selected = -1; markSel();
        solved = true; ol.classList.add('solved'); PZ.set(pz.id, { revealed: true, tries });
        Array.from(ol.children).forEach((li) => li.classList.add('ok'));
        body.querySelector('[data-act=check]').disabled = true;
        say('This is the order in the book. Try the puzzle again later from memory.', 'quiet');
      }
    });
  }

  function missingPuzzle(body, pz, say) {
    const steps = pz.steps || [], mi = JB.clamp(+pz.missingIndex || 0, 0, Math.max(0, steps.length - 1));
    const choices = JB.shuffle([{ html: steps[mi], ok: true }].concat((pz.decoys || []).map((d) => ({ html: d, ok: false }))));
    let tries = PZ.get(pz.id).tries || 0, done = false;
    body.innerHTML = `<ol class="pz-lines">${steps.map((s, k) => k === mi ? `<li class="pz-line pz-gap"><span class="pz-num">${k + 1}</span><div class="pz-slot">?</div></li>` : `<li class="pz-line"><span class="pz-num">${k + 1}</span><div class="prose">${s}</div></li>`).join('')}</ol>
      <div class="pz-choose"><div class="label">Which step fills the gap?</div>${choices.map((c, k) => `<button class="pz-choice" data-k="${k}"><div class="prose">${c.html}</div></button>`).join('')}</div>
      <div class="row pz-a"><button class="btn btn-ghost" data-act="reveal">Show the missing step</button></div>`;
    const fill = () => { const slot = body.querySelector('.pz-slot'); slot.outerHTML = `<div class="prose pz-filled">${steps[mi]}</div>`; body.querySelector('.pz-gap').classList.add('ok'); JB.typeset(body, { eager: true }); };
    body.addEventListener('click', (e) => {
      const c = e.target.closest('.pz-choice');
      if (c && !done) {
        tries++;
        const ch = choices[+c.dataset.k];
        if (ch.ok) { done = true; c.classList.add('good'); body.querySelectorAll('.pz-choice').forEach((x) => (x.disabled = true)); fill(); PZ.set(pz.id, { solved: true, tries }); JB.fx.good(); say(`<b>Yes.</b> ${tries === 1 ? 'First try.' : ''} The chain is complete: each line now follows from the one above.`, 'good'); }
        else { c.classList.add('bad'); c.disabled = true; PZ.set(pz.id, { tries }); JB.fx.tap(); say('That line does not connect the step before the gap to the step after it. Try another.', 'bad'); }
      }
      const r = e.target.closest('[data-act=reveal]');
      if (r && !done) { done = true; fill(); body.querySelectorAll('.pz-choice').forEach((x) => { x.disabled = true; if (choices[+x.dataset.k].ok) x.classList.add('good'); }); PZ.set(pz.id, { revealed: true, tries }); say('Here is the missing step.', 'quiet'); }
    });
  }

  function errorPuzzle(body, pz, say) {
    const lines = pz.flawed || pz.steps || [], ei = +pz.errorIndex || 0;
    let tries = PZ.get(pz.id).tries || 0, done = false;
    body.innerHTML = `<div class="label pz-lab">Tap the first line that is wrong.</div><ol class="pz-lines pz-flawed">${lines.map((s, k) => `<li><button class="pz-line pz-tap" data-k="${k}"><span class="pz-num">${k + 1}</span><div class="prose">${s}</div></button></li>`).join('')}</ol>
      <div class="pz-expl" hidden></div>
      <div class="row pz-a"><button class="btn btn-ghost" data-act="reveal">Show the error</button></div>`;
    const reveal = (found) => {
      done = true;
      body.querySelectorAll('.pz-tap').forEach((b) => { b.disabled = true; if (+b.dataset.k === ei) b.classList.add('bad', 'is-err'); });
      const ex = body.querySelector('.pz-expl'); ex.hidden = false;
      ex.innerHTML = `<div class="lbl lbl-fails">The error is in line ${ei + 1}</div><div class="prose">${pz.explanation || ''}</div>`;
      JB.typeset(ex, { eager: true });
      PZ.set(pz.id, found ? { solved: true, tries } : { revealed: true, tries });
      if (found) { JB.fx.good(); say(`<b>Found it.</b> ${tries === 1 ? 'First try.' : ''}`, 'good'); } else say('Here is the flaw.', 'quiet');
    };
    body.addEventListener('click', (e) => {
      const b = e.target.closest('.pz-tap');
      if (b && !done) { tries++; if (+b.dataset.k === ei) reveal(true); else { b.classList.add('fine'); b.disabled = true; PZ.set(pz.id, { tries }); JB.fx.tap(); say(`Line ${+b.dataset.k + 1} is correct as written. Keep looking: check every condition a theorem needs.`, 'bad'); } }
      if (e.target.closest('[data-act=reveal]') && !done) reveal(false);
    });
  }

  /* =============================================================== #walk-<id> */
  JB.route('walk-', async (el, id) => {
    const w = findIn('walks', id);
    if (!w) return notFound(el, 'Walkthrough');
    JB.shell.title(w.title || 'Walkthrough');
    const l = w.problem && JB.light(w.problem);
    const st = l ? await statementOf(w.problem) : '';
    el.innerHTML = `<div class="page pr-page page-read wk-page">
      <a class="backlink" href="#puzzles">${JB.icon('back')} Walkthroughs</a>
      <div class="eyebrow">Walkthrough${w.sample ? ' · sample' : ''}</div>
      <h1>${esc(w.title || '')}</h1>
      ${probLine(l)}
      ${w.intro ? `<div class="prose wk-intro">${w.intro}</div>` : ''}
      ${st ? `<div class="prob wk-st"><div class="ph"><span class="pn">Problem</span></div><div class="prose">${st}</div></div>` : ''}
      <ol class="wk-steps"></ol>
      <div class="wk-out"></div>
    </div>`;
    const ol = el.querySelector('.wk-steps'), out = el.querySelector('.wk-out');
    const steps = w.steps || [];
    let k = 0;
    const step = () => {
      if (k >= steps.length) {
        out.innerHTML = `<div class="wk-outro card rise"><div class="eyebrow">${JB.icon('check')} Walkthrough complete</div><div class="prose">${w.outro || ''}</div><div class="row">${l ? `<a class="btn btn-primary" href="${JB.probHref(l.id)}">Open the problem</a>` : ''}<a class="btn btn-ghost" href="#puzzles">More walkthroughs</a></div></div>`;
        JB.typeset(out, { eager: true });
        PZ.set('walk:' + w.id, { done: true });
        JB.fx.chime();
        return;
      }
      const s = steps[k], n = k;
      const choices = (s.choices || []).map((c, i) => Object.assign({ i }, c));
      const li = document.createElement('li');
      li.className = 'wk-step rise';
      li.innerHTML = `<div class="wk-n">Step ${n + 1} of ${steps.length}</div><div class="prose wk-prompt">${s.prompt || ''}</div>
        <div class="wk-choices">${choices.map((c) => `<button class="wk-c" data-i="${c.i}"><span class="prose">${c.text}</span></button>`).join('')}</div>
        <div class="wk-fb" aria-live="polite"></div><div class="wk-after"></div>`;
      ol.appendChild(li);
      JB.typeset(li, { eager: true });
      const fb = li.querySelector('.wk-fb');
      li.querySelector('.wk-choices').addEventListener('click', (e) => {
        const b = e.target.closest('.wk-c'); if (!b || li.classList.contains('answered')) return;
        const c = choices[+b.dataset.i];
        b.classList.add(c.correct ? 'good' : 'bad');
        fb.insertAdjacentHTML('beforeend', `<div class="wk-f ${c.correct ? 'good' : 'bad'}"><b>${c.correct ? 'Yes.' : 'Weaker.'}</b><div class="prose">${c.feedback || ''}</div></div>`);
        JB.typeset(fb, { eager: true });
        if (!c.correct) { b.disabled = true; JB.fx.tap(); return; }
        JB.fx.good();
        li.classList.add('answered');
        li.querySelectorAll('.wk-c').forEach((x) => (x.disabled = true));
        const others = choices.filter((x) => !x.correct && !li.querySelector(`.wk-c[data-i="${x.i}"]`).classList.contains('bad'));
        const after = li.querySelector('.wk-after');
        after.innerHTML = `${others.length ? `<details class="wk-others"><summary>Why the other choices are weaker</summary>${others.map((x) => `<div class="wk-f"><div class="prose"><b>${x.text}</b></div><div class="prose">${x.feedback || ''}</div></div>`).join('')}</details>` : ''}
          ${s.after ? `<div class="prose wk-afterh">${s.after}</div>` : ''}<button class="btn btn-primary wk-next">${n + 1 < steps.length ? 'Continue' : 'Finish'} ${JB.icon('next')}</button>`;
        JB.typeset(after, { eager: true });
        const nx = after.querySelector('.wk-next');
        nx.addEventListener('click', () => { nx.remove(); k++; step(); const last = ol.lastElementChild; if (k < steps.length && last && !JB.reducedMotion()) last.scrollIntoView({ behavior: 'smooth', block: 'start' }); else if (k >= steps.length) out.scrollIntoView({ behavior: JB.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); });
        nx.focus({ preventScroll: true });
      });
    };
    step();
    JB.typeset(el, { eager: true });
  });

  /* =============================================================== #whatif-<id> */
  JB.route('whatif-', async (el, id) => {
    const w = findIn('whatifs', id);
    if (!w) return notFound(el, '“What if?” variant');
    JB.shell.title(w.title || 'What if?');
    const l = w.problem && JB.light(w.problem);
    const st = l ? await statementOf(w.problem) : '';
    const lab = w.lab && w.lab.id ? `#lab-${w.lab.id}${w.lab.preset ? '~' + w.lab.preset : ''}` : '';
    el.innerHTML = `<div class="page pr-page page-read wf-page">
      <a class="backlink" href="#puzzles">${JB.icon('back')} What if?</a>
      <div class="eyebrow">What if?${w.sample ? ' · sample' : ''}</div>
      <h1>${esc(w.title || '')}</h1>
      ${probLine(l)}
      ${st ? `<div class="prob"><div class="ph"><span class="pn">The original problem</span></div><div class="prose">${st}</div></div>` : ''}
      <div class="wf-change"><div class="wf-lab">${JB.icon('shuffle')} The change</div><div class="prose">${w.change || ''}</div></div>
      <div class="wf-q"><div class="wf-lab">The question</div><div class="prose">${w.question || ''}</div></div>
      <p class="small muted">Decide before you reveal: does the result survive, and which step of the original proof would break?</p>
      <div class="row"><button class="btn btn-primary" data-act="reveal">${JB.icon('eye')} Reveal the answer</button>${lab ? `<a class="btn" href="${lab}">${JB.icon('labs')} Explore it in the lab</a>` : ''}</div>
      <div class="wf-ans" hidden><div class="wf-lab">Answer</div><div class="prose">${w.answer || ''}</div></div>
      <div class="row wf-more">${l ? `<a class="btn btn-ghost" href="${JB.probHref(l.id)}">The original problem and its solution</a>` : ''}</div>
    </div>`;
    const btn = el.querySelector('[data-act=reveal]');
    btn.addEventListener('click', () => { const a = el.querySelector('.wf-ans'); a.hidden = false; a.classList.add('rise'); btn.disabled = true; PZ.set('whatif:' + w.id, { done: true }); JB.typeset(a, { eager: true }); });
    JB.typeset(el, { eager: true });
  });
})();
