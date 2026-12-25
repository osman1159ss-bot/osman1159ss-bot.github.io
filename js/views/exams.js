/* =====================================================================
   Forty out of Forty · exams
   Routes: #mocks, #papers, #mock-<n>, #paper-<year>, #results, #results-<runId>
   Store keys: mockActive (the run in progress), mockRuns (finished runs)
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB || !JB.route) return;
  const esc = JB.esc;
  const AREAS = ['A', 'C', 'G', 'N'];
  const LIMIT = 4.5 * 3600;
  const MARKS = [
    { at: 8100, key: 'half', text: 'Halfway: 2 h 15 min left. If a problem is still unread, read it now, then return to the most promising one.' },
    { at: 1800, key: 'thirty', text: 'Thirty minutes left. Stop exploring and write up what you have: proved partial results earn points.' },
    { at: 300, key: 'five', text: 'Five minutes. Number your pages and make sure every answer is stated clearly.' },
  ];
  const RUBRIC = [
    { v: 0, t: 'No real progress', d: 'Only restating the problem, examples that prove nothing, or a guessed answer.' },
    { v: 2, t: 'A useful first step', d: 'The correct answer with small cases checked, or one genuinely useful lemma proved.' },
    { v: 5, t: 'Substantial progress', d: 'The key idea found and about half of the proof written correctly.' },
    { v: 7, t: 'Nearly complete', d: 'A full solution with a gap or a missing case that could be fixed.' },
    { v: 10, t: 'Complete and rigorous', d: 'Every step justified, all cases covered, the answer stated.' },
  ];

  /* ---------------------------------------------------------------- lifecycle */
  let cleanups = [];
  const onLeave = (fn) => cleanups.push(fn);
  JB.on('beforeroute', () => { cleanups.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); cleanups = []; });

  /* ---------------------------------------------------------------- store */
  const runs = () => { const r = JB.store.get('mockRuns', []); return Array.isArray(r) ? r : []; };
  const getActive = () => { const a = JB.store.get('mockActive', null); return a && a.exam && JB.exam(a.exam) ? a : null; };
  const setActive = (a) => (a ? JB.store.set('mockActive', a) : JB.store.remove('mockActive'));

  /* ---------------------------------------------------------------- helpers */
  const examHash = (ex) => '#' + (ex.kind === 'mock' ? 'mock-' : 'paper-') + ex.num;
  const examShort = (ex) => (ex.kind === 'mock' ? 'Mock ' + ex.num : 'JBMO ' + ex.num);
  const host = (ex) => { const s = ex.sub || ''; const i = s.lastIndexOf('·'); return (i >= 0 ? s.slice(i + 1) : s).trim(); };
  const pmax = (pid) => { const l = JB.light(pid); return (l && +l.points) || 10; };
  const examMax = (ex) => ex.problems.reduce((s, p) => s + pmax(p), 0);
  const normOf = (r) => (r.max ? (r.total * 40) / r.max : r.total);
  const fmt1 = (x) => (Math.round(x * 10) / 10).toString();
  const ptsOf = (m) => parseFloat(m && m.pts) || 0;
  const chHref = (n) => '#ch-' + String(n).padStart(2, '0');
  const techHref = (id) => '#t-' + JB.idToHash(id);
  const sumHtml = (s) => esc(s || '').replace(/\$([^$]+)\$/g, '<span class="mi">$1</span>');
  const elapsed = (a, now = Date.now()) => { let p = a.pausedMs || 0; if (a.pauseStart) p += now - a.pauseStart; return Math.max(0, (now - a.start - p) / 1000); };
  const remaining = (a, now) => Math.max(0, (a.limit || LIMIT) - elapsed(a, now));
  const hms = (sec) => { sec = Math.max(0, Math.ceil(sec)); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); };
  const runsFor = (exId) => runs().filter((r) => r.exam === exId);
  const best = (exId) => runsFor(exId).reduce((b, r) => (!b || normOf(r) > normOf(b) ? r : b), null);
  const dateOf = (ms) => JB.fmtDate(JB.dateKey(new Date(ms)), { day: 'numeric', month: 'short', year: 'numeric' });
  const statusDot = (pid) => `<i class="ex-sd st-${JB.progress.status(pid)}" title="${esc(JB.progress.status(pid))}"></i>`;
  const areaChip = (pid) => { const l = JB.light(pid) || {}; return `<span class="ex-pp">${JB.areaBadge(l.area)}${statusDot(pid)}</span>`; };
  const mocks = () => JB.book.meta.exams.filter((e) => e.kind === 'mock').sort((a, b) => a.num - b.num);
  const papers = () => JB.book.meta.exams.filter((e) => e.kind === 'paper').sort((a, b) => a.num - b.num);

  function recommended() {
    const w = JB.plan.week();
    const sched = JB.book.meta.schedule || [];
    const done = new Set(runs().map((r) => r.exam));
    const planned = [];
    sched.filter((s) => s.week <= w).forEach((s) => (s.mocks || []).forEach((n) => planned.push({ n, week: s.week })));
    const due = planned.find((p) => !done.has('mock-' + p.n));
    if (due) return { n: due.n, why: `Planned for week ${due.week} of your 16-week schedule.`, week: w };
    const firstPlanned = sched.find((s) => (s.mocks || []).length);
    if (w < (firstPlanned ? firstPlanned.week : 9) && !done.has('mock-1')) return { n: 1, why: `Mocks start in week ${firstPlanned ? firstPlanned.week : 9} of the plan (you are in week ${w}). Until then the chapters come first, but Mock 1 is a gentle way to feel the format.`, week: w, early: true };
    const next = mocks().find((e) => !done.has(e.id));
    return next ? { n: next.num, why: 'The next mock you have not sat yet.', week: w } : null;
  }

  function activeBanner(exceptId) {
    const a = getActive();
    if (!a || a.exam === exceptId) return '';
    const ex = JB.exam(a.exam);
    const left = a.phase === 'grade' ? 'waiting to be marked' : (a.pauseStart ? 'paused · ' : '') + hms(remaining(a)) + ' left';
    return `<a class="ex-banner card-link" href="${examHash(ex)}">${JB.icon('clock')}<span><b>${esc(examShort(ex))} is in progress</b><span class="muted"> · ${esc(left)}</span></span><span class="ex-banner-go">${a.phase === 'grade' ? 'Mark it' : 'Resume'} ${JB.icon('next')}</span></a>`;
  }

  /* ---------------------------------------------------------------- #mocks */
  JB.route('mocks', async (el) => {
    JB.shell.title('Mock exams');
    const rec = recommended();
    const tiers = [[1, 10, 'Building up'], [11, 20, 'JBMO level'], [21, 30, 'Above the bar']];
    const row = (ex) => {
      const rs = runsFor(ex.id), b = best(ex.id), lvl = ex.level || 1;
      const isRec = rec && rec.n === ex.num;
      return `<a class="ex-mock ${isRec ? 'is-rec' : ''} ${rs.length ? 'is-done' : ''}" href="${examHash(ex)}">
        <span class="ex-mock-n">${ex.num}</span>
        <span class="ex-mock-b">
          <span class="ex-mock-t">Mock ${ex.num}${isRec ? ' <span class="badge badge-accent">next</span>' : ''}</span>
          <span class="ex-lvl" style="--lvl:${((lvl - 1) / 4).toFixed(3)}" title="Difficulty level ${lvl.toFixed(2).replace(/0$/, '')} of 5"><i></i></span>
          <span class="ex-mock-m"><span>level ${lvl.toFixed(2).replace(/0$/, '')}</span>${ex.problems.map(areaChip).join('')}</span>
        </span>
        <span class="ex-mock-r">${b ? `<b>${fmt1(normOf(b))}</b><span>/40</span><small>${rs.length > 1 ? rs.length + ' runs' : esc(dateOf(b.end))}</small>` : '<small class="faint">not sat</small>'}</span>
      </a>`;
    };
    const recEx = rec && JB.exam('mock-' + rec.n);
    el.innerHTML = `<div class="page ex-page">
      <header class="page-head"><div class="eyebrow">Exam simulator</div><h1>Mock exams</h1>
      <p>Thirty full papers in the JBMO format: four problems, one from each area, four and a half hours, marked with the book's schemes. They grow harder from 1 to 30.</p></header>
      ${activeBanner()}
      ${recEx ? `<section class="ex-rec card rise">
        <div class="ex-rec-l"><div class="eyebrow">Recommended next</div><h2>Mock ${recEx.num} <span class="muted">· level ${(recEx.level || 1).toFixed(2).replace(/0$/, '')}</span></h2><p class="muted">${esc(rec.why)}</p></div>
        <div class="ex-rec-a"><a class="btn btn-primary btn-lg" href="${examHash(recEx)}">${JB.icon('exam')} Open Mock ${recEx.num}</a></div></section>` : ''}
      <div class="ex-seg-row">${JB.ui.seg('exkind', [{ value: 'mocks', label: 'Mocks' }, { value: 'papers', label: 'Past papers' }, { value: 'results', label: 'Your runs' }], 'mocks')}</div>
      ${tiers.map(([a, b, name]) => { const list = mocks().filter((e) => e.num >= a && e.num <= b); const lo = list[0] && list[0].level, hi = list.length && list[list.length - 1].level; return `<section class="section ex-tier"><h2>Mocks ${a}–${b} <span class="muted ex-tier-s">${esc(name)} · level ${lo} to ${hi}</span></h2><div class="ex-list">${list.map(row).join('')}</div></section>`; }).join('')}
      ${historyBlock(6)}
    </div>`;
    JB.ui.bindSeg(el, 'exkind', (v) => JB.go(v));
    JB.typeset(el);
  });

  /* ---------------------------------------------------------------- #papers */
  JB.route('papers', async (el) => {
    JB.shell.title('Past papers');
    let order = JB.store.get('papersOrder', 'new') === 'old' ? 'old' : 'new';
    const render = () => {
      const list = order === 'new' ? papers().reverse() : papers();
      el.querySelector('.ex-plist').innerHTML = list.map((ex) => {
        const b = best(ex.id), solved = ex.problems.filter((p) => JB.progress.status(p) === 'solved').length;
        return `<a class="ex-paper-row" href="${examHash(ex)}">
          <span class="ex-yr">${ex.num}</span>
          <span class="ex-paper-b"><span class="ex-host">${esc(host(ex))}</span>
          <span class="ex-pps">${ex.problems.map((p, i) => `<span class="ex-ppn" title="${esc((JB.light(p) || {}).title || '')}"><small>P${i + 1}</small>${areaChip(p)}</span>`).join('')}</span></span>
          <span class="ex-mock-r">${b ? `<b>${fmt1(b.total)}</b><span>/${b.max}</span><small>best run</small>` : `<small class="faint">${solved}/${ex.problems.length} solved</small>`}</span>
        </a>`;
      }).join('');
      JB.typeset(el);
    };
    el.innerHTML = `<div class="page ex-page">
      <header class="page-head"><div class="eyebrow">Exam simulator</div><h1>Past JBMO papers</h1>
      <p>Every paper from 1997 to 2026 with the book's solutions. Sit any of them as a timed exam, or open a single problem from the problem bank.</p></header>
      ${activeBanner()}
      <div class="ex-seg-row">${JB.ui.seg('exkind', [{ value: 'mocks', label: 'Mocks' }, { value: 'papers', label: 'Past papers' }, { value: 'results', label: 'Your runs' }], 'papers')}
      ${JB.ui.seg('order', [{ value: 'new', label: 'Newest first' }, { value: 'old', label: 'Oldest first' }], order)}</div>
      <p class="ex-legend small muted"><span class="ex-pp"><span class="tb tA">A</span><i class="ex-sd st-solved"></i></span> solved <span class="ex-pp"><span class="tb tA">A</span><i class="ex-sd st-revisit"></i></span> to revisit <span class="ex-pp"><span class="tb tA">A</span><i class="ex-sd st-stuck"></i></span> stuck</p>
      <div class="ex-plist ex-list"></div>
    </div>`;
    JB.ui.bindSeg(el, 'exkind', (v) => JB.go(v));
    JB.ui.bindSeg(el, 'order', (v) => { order = v; JB.store.set('papersOrder', v); render(); });
    render();
  });

  /* ---------------------------------------------------------------- #mock-n, #paper-year */
  JB.route('mock-', (el, param) => examRoute(el, 'mock-' + param));
  JB.route('paper-', (el, param) => examRoute(el, 'paper-' + param));

  async function examRoute(el, exId) {
    const ex = JB.exam(exId);
    if (!ex) { el.innerHTML = `<div class="page"><div class="empty"><h2>No such exam</h2><p><a class="btn" href="#mocks">All mock exams</a></p></div></div>`; return; }
    JB.shell.title(examShort(ex));
    const a = getActive();
    if (a && a.exam === ex.id) return a.phase === 'grade' ? gradeView(el, ex, a) : runView(el, ex, a);
    return introView(el, ex);
  }

  function examHead(ex) {
    const n = ex.problems.length;
    return `<div class="examhead ex-head"><div class="et">${esc(ex.title)}</div><div class="es">${esc(ex.sub || '')}</div><div class="em">Time: 4 hours 30 minutes · ${n} problems · each problem is worth 10 points</div></div>`;
  }

  function introView(el, ex) {
    const other = getActive();
    const rs = runsFor(ex.id).slice().reverse();
    const back = ex.kind === 'mock' ? '#mocks' : '#papers';
    el.innerHTML = `<div class="page ex-page ex-intro">
      <a class="backlink" href="${back}">${JB.icon('back')} ${ex.kind === 'mock' ? 'Mock exams' : 'Past papers'}</a>
      ${examHead(ex)}
      ${ex.kind === 'mock' ? `<p class="ex-intro-lvl"><span class="ex-lvl ex-lvl-lg" style="--lvl:${(((ex.level || 1) - 1) / 4).toFixed(3)}"><i></i></span><span class="small muted">Difficulty level ${(ex.level || 1).toFixed(2).replace(/0$/, '')} of 5</span></p>` : ''}
      <div class="ex-areas">${ex.problems.map((p, i) => `<span class="ex-ppn"><small>P${i + 1}</small>${areaChip(p)}</span>`).join('')}</div>
      <ul class="ex-rules">
        <li>${JB.icon('clock')}<span><b>4 hours 30 minutes</b>, in one sitting. The clock is real and keeps running if you leave the page.</span></li>
        <li>${JB.icon('exam')}<span><b>${ex.problems.length} problems</b>, 10 points each. Read all of them in the first fifteen minutes.</span></li>
        <li>${JB.icon('close')}<span><b>No calculators</b>, no books, no notes, no searching.</span></li>
        <li>${JB.icon('note')}<span><b>Write full proofs on paper.</b> Afterwards you mark yourself against ${ex.kind === 'mock' ? "the book's marking scheme" : 'the solution and a JBMO-style rubric'}.</span></li>
        <li>${JB.icon('pause')}<span><b>Pausing is allowed but recorded</b>; the real exam has no pause. Solutions stay locked until you finish.</span></li>
      </ul>
      ${other && other.exam !== ex.id ? `<div class="ex-warn card-flat"><p><b>${esc(examShort(JB.exam(other.exam)))}</b> is still in progress. Starting this exam abandons it.</p><div class="row"><a class="btn btn-sm" href="${examHash(JB.exam(other.exam))}">Go back to it</a></div></div>` : ''}
      <div class="ex-start"><button class="btn btn-primary btn-xl" data-act="start">${JB.icon('play')} Start the clock</button><p class="small muted">Have paper, two pens and water ready. Phone on silent.</p></div>
      ${rs.length ? `<section class="section"><h2>Your earlier runs</h2><div class="ex-hist">${rs.map(histRow).join('')}</div></section>` : ''}
    </div>`;
    el.querySelector('[data-act=start]').addEventListener('click', async () => {
      if (other && other.exam !== ex.id) {
        const ok = await JB.ui.confirm('Abandon the other exam?', `${esc(examShort(JB.exam(other.exam)))} will be discarded without a result.`, 'Abandon and start', 'Cancel');
        if (!ok) return;
      }
      JB.fx.tap();
      setActive({ exam: ex.id, runId: JB.uid(), phase: 'run', start: Date.now(), limit: LIMIT, pausedMs: 0, pauseStart: null, pauses: [], marks: [], state: {} });
      runView(el, ex, getActive());
    });
    JB.typeset(el);
  }

  /* ---------------------------------------------------------------- running exam */
  async function runView(el, ex, a) {
    JB.shell.focus(true);
    const n = ex.problems.length;
    const STATES = [{ value: 'todo', label: 'Not started' }, { value: 'work', label: 'Working' }, { value: 'done', label: 'Written up' }];
    el.innerHTML = `<div class="ex-run">
      <div class="ex-bar" role="timer" aria-live="off">
        <div class="ex-bar-in">
          <a class="btn btn-ghost btn-icon ex-leave" href="${ex.kind === 'mock' ? '#mocks' : '#papers'}" aria-label="Leave the exam">${JB.icon('close')}</a>
          <div class="ex-bar-t"><span class="ex-bar-name">${esc(examShort(ex))}</span><span class="ex-clock" aria-label="Time left">${hms(remaining(a))}</span></div>
          <button class="btn btn-ghost btn-icon" data-act="pause" aria-label="Pause">${JB.icon('pause')}</button>
          <button class="btn btn-sm ex-finish" data-act="finish">Finish</button>
        </div>
        <div class="ex-tbar"><i></i></div>
        <div class="ex-marker" role="status" aria-live="polite"></div>
      </div>
      <div class="ex-sheet">
        ${examHead(ex)}
        ${ex.problems.map((pid, i) => `<section class="ex-q" id="q${i + 1}">
          <div class="ex-q-h"><span class="ex-q-n">Problem ${i + 1}</span><span class="ex-q-pts">${pmax(pid)} points</span></div>
          <div class="ex-q-body"><div class="loading"><span></span></div></div>
          <div class="ex-q-st">${JB.ui.seg('st' + i, STATES, (a.state && a.state[pid]) || 'todo')}</div>
        </section>`).join('')}
        <p class="ex-end small muted">End of the paper. Solutions open when you finish.</p>
      </div>
      <div class="ex-pause" hidden><div class="ex-pause-in"><div class="ex-pause-ic">${JB.icon('pause')}</div><h2>Paused</h2><p class="muted ex-pause-t"></p><p class="small muted">In the real exam the clock does not stop. The paper is hidden while you are paused.</p><button class="btn btn-primary btn-lg" data-act="resume">${JB.icon('play')} Resume</button></div></div>
    </div>`;
    const clock = el.querySelector('.ex-clock'), tbar = el.querySelector('.ex-tbar i'), marker = el.querySelector('.ex-marker'), pauseEl = el.querySelector('.ex-pause'), pauseT = el.querySelector('.ex-pause-t');
    const controllers = [];
    onLeave(() => controllers.forEach((c) => { try { c && c.destroy && c.destroy(); } catch (e) {} }));

    /* problems */
    ex.problems.forEach((pid, i) => {
      const body = el.querySelectorAll('.ex-q-body')[i];
      JB.ui.bindSeg(el, 'st' + i, (v) => { const cur = getActive(); if (!cur) return; cur.state = cur.state || {}; cur.state[pid] = v; setActive(cur); JB.fx.tap(); });
      mountStatement(body, pid).then((c) => controllers.push(c));
    });

    let lastMark = null;
    const showMarker = (m) => { marker.textContent = m.text; marker.classList.add('on'); lastMark = m.key; };
    (a.marks || []).slice(-1).forEach((k) => { const m = MARKS.find((x) => x.key === k); if (m) showMarker(m); });

    const tick = () => {
      const cur = getActive();
      if (!cur || cur.exam !== ex.id) return;
      const rem = remaining(cur);
      clock.textContent = hms(rem);
      tbar.style.transform = `scaleX(${(1 - rem / (cur.limit || LIMIT)).toFixed(4)})`;
      el.classList.toggle('ex-late', rem <= 1800);
      if (cur.pauseStart) { const ps = (Date.now() - cur.pauseStart) / 1000; pauseT.textContent = (ps < 60 ? 'Paused just now. ' : 'Paused for ' + JB.fmtDur(ps) + '. ') + hms(rem) + ' left.'; }
      for (const m of MARKS) if (rem <= m.at && !(cur.marks || []).includes(m.key)) {
        cur.marks = (cur.marks || []).concat(m.key); setActive(cur);
        showMarker(m);
        if (rem > m.at - 120) { JB.ui.note(m.text, 6000); JB.fx.chime(); }
      }
      if (rem <= 0) finish(true);
    };
    const setPaused = (on) => {
      const cur = getActive(); if (!cur || cur.phase !== 'run') return;
      if (on && !cur.pauseStart) { cur.pauseStart = Date.now(); }
      else if (!on && cur.pauseStart) { const d = Date.now() - cur.pauseStart; cur.pausedMs = (cur.pausedMs || 0) + d; cur.pauses = (cur.pauses || []).concat({ at: Math.round(elapsed(cur)), dur: Math.round(d / 1000) }); cur.pauseStart = null; }
      setActive(cur);
      pauseEl.hidden = !cur.pauseStart;
      el.querySelector('.ex-sheet').classList.toggle('ex-hidden', !!cur.pauseStart);
      const pb = el.querySelector('[data-act=pause]'); pb.innerHTML = JB.icon(cur.pauseStart ? 'play' : 'pause'); pb.setAttribute('aria-label', cur.pauseStart ? 'Resume' : 'Pause');
      if (cur.pauseStart) el.querySelector('[data-act=resume]').focus();
      tick();
    };
    let finished = false;
    const iv = setInterval(() => tick(), 1000);
    const finish = async (timeUp) => {
      if (finished) return; finished = true;
      clearInterval(iv);
      const cur = getActive(); if (!cur) return;
      if (cur.pauseStart) { cur.pausedMs = (cur.pausedMs || 0) + (Date.now() - cur.pauseStart); cur.pauses = (cur.pauses || []).concat({ at: Math.round(elapsed(cur)), dur: Math.round((Date.now() - cur.pauseStart) / 1000) }); cur.pauseStart = null; }
      cur.durSec = Math.round(Math.min(cur.limit || LIMIT, elapsed(cur)));
      cur.end = Date.now(); cur.phase = 'grade'; cur.timeUp = !!timeUp; cur.grade = cur.grade || {};
      setActive(cur);
      JB.setLeaveGuard(null);
      JB.fx.chime();
      JB.ui.note(timeUp ? 'Time. Pens down.' : 'Finished. Now mark your paper.', 3000);
      JB.shell.focus(false);
      gradeView(el, ex, cur);
      window.scrollTo(0, 0);
    };

    const togglePause = () => { const cur = getActive(); if (cur && cur.phase === 'run') setPaused(!cur.pauseStart); };
    el.querySelector('[data-act=pause]').addEventListener('click', togglePause);
    el.querySelector('[data-act=resume]').addEventListener('click', () => setPaused(false));
    el.querySelector('[data-act=finish]').addEventListener('click', async () => {
      const cur = getActive(); if (!cur) return;
      const rem = remaining(cur);
      const ok = await JB.ui.dialog({ title: 'Finish the exam?', body: `<p>You have <b>${hms(rem)}</b> left. ${rem > 1200 ? 'Spare time is best spent re-reading your proofs for gaps and missing cases.' : ''}</p><p class="muted">Once you finish, the clock stops and the solutions open.</p>`, actions: [{ label: 'Keep working', value: false }, { label: 'Finish and mark', value: true, primary: true }] });
      if (ok) finish(false);
    });
    JB.key('p', togglePause, 'Pause or resume the exam');

    JB.setLeaveGuard(async () => {
      const cur = getActive();
      if (!cur || cur.phase !== 'run') return true;
      const v = await JB.ui.dialog({ title: 'Leave the exam?', body: `<p>The clock keeps running while you are away, as in the real exam. You can pause first, and come back from <b>Mock exams</b> at any time.</p>`, actions: [{ label: 'Stay', value: 'stay', primary: true }, { label: 'Pause and leave', value: 'pause' }, { label: 'Leave, clock running', value: 'leave' }] });
      if (v === 'pause') { setPaused(true); return true; }
      return v === 'leave';
    });
    onLeave(() => JB.shell.focus(false));

    onLeave(() => clearInterval(iv));
    const vis = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', vis);
    onLeave(() => document.removeEventListener('visibilitychange', vis));
    setPaused(!!a.pauseStart);
    tick();
  }

  /* statement in exam mode: problemView if present, else our own */
  async function mountStatement(body, pid) {
    if (JB.problemView && JB.problemView.mount) {
      try { body.innerHTML = ''; const c = await JB.problemView.mount(body, pid, { mode: 'exam', showSolution: false }); if (body.childElementCount) return c; } catch (e) { console.warn('problemView failed, using fallback', e); }
    }
    try {
      const p = await JB.problem(pid);
      let html = p.st || '';
      (p.figs || []).forEach((f) => { if (html.indexOf('data-fig="' + f + '"') < 0) html += JB.figHtml(f); });
      body.innerHTML = `<div class="prose ex-st">${html}</div>${(p.flags || []).length ? `<div class="honesty">${JB.flagBadges(p.flags)}</div>` : ''}`;
      JB.typeset(body, { eager: true });
    } catch (e) { body.innerHTML = `<p class="muted">This statement could not be loaded (${esc(e.message)}).</p>`; }
    return null;
  }

  /* ---------------------------------------------------------------- self-grading */
  function scoreOf(rec, g, pid) {
    g = g || {};
    const max = pmax(pid);
    const items = (rec && rec.marking) || [];
    let base;
    if (items.length) base = (g.checks || []).reduce((s, i) => s + ptsOf(items[i]), 0);
    else base = g.rubric || 0;
    return JB.clamp(base + (g.adj || 0), 0, max);
  }

  async function gradeView(el, ex, a) {
    JB.shell.focus(false);
    JB.shell.title('Mark ' + examShort(ex));
    el.innerHTML = '<div class="loading"><span></span></div>';
    const recs = await Promise.all(ex.problems.map((pid) => JB.problem(pid).catch(() => null)));
    const isMock = ex.kind === 'mock';
    const g = (a.grade = a.grade || {});
    ex.problems.forEach((pid, i) => {
      if (!g[pid]) g[pid] = { checks: [], adj: 0, rubric: 0, log: true };
      if (!recs[i]) recs[i] = { id: pid, st: '', sol: '', marking: [] };
    });
    const save = () => { const cur = getActive(); if (cur && cur.exam === ex.id) { cur.grade = g; cur.notes = a.notes; setActive(cur); } };

    const probBlock = (pid, i) => {
      const rec = recs[i], l = JB.light(pid) || {}, gg = g[pid], items = rec.marking || [];
      const scheme = items.length
        ? `<div class="ex-scheme"><div class="ex-scheme-t">Marking scheme <span class="muted">· tick what your written solution really proves</span></div>
          ${items.map((m, k) => ptsOf(m) > 0
            ? `<label class="ex-mk"><input type="checkbox" data-pid="${esc(pid)}" data-k="${k}" ${gg.checks.includes(k) ? 'checked' : ''}><span class="ex-mk-p">${esc(m.pts)}</span><span class="ex-mk-t">${m.text}</span></label>`
            : `<div class="ex-mk ex-mk-zero"><span class="ex-mk-p">${esc(m.pts)}</span><span class="ex-mk-t">${m.text}</span></div>`).join('')}</div>`
        : `<div class="ex-scheme"><div class="ex-scheme-t">How far did you get? <span class="muted">· JBMO-style rubric (papers have no official scheme in the book)</span></div>
          <div class="ex-rub" role="radiogroup">${RUBRIC.map((r) => `<label class="ex-rb"><input type="radio" name="rb-${i}" value="${r.v}" data-pid="${esc(pid)}" ${gg.rubric === r.v ? 'checked' : ''}><span class="ex-rb-v">${r.v}</span><span class="ex-rb-b"><b>${esc(r.t)}</b><span class="muted">${esc(r.d)}</span></span></label>`).join('')}</div></div>`;
      return `<section class="ex-g card" data-pid="${esc(pid)}" id="g${i + 1}">
        <div class="ex-g-h"><span class="ex-q-n">Problem ${i + 1}</span>${JB.areaBadge(l.area)}<span class="ex-g-sc" aria-live="polite"></span></div>
        <details class="ex-det"><summary>Statement</summary><div class="prose ex-st">${rec.st || ''}</div></details>
        <details class="ex-det" ${i === 0 ? 'open' : ''}><summary>The book's solution</summary><div class="prose ex-sol">${rec.sol || '<p class="muted">No solution text.</p>'}</div></details>
        ${scheme}
        <div class="ex-adj"><span class="ex-adj-l"><b>Extra credit</b><span class="muted small">for proved progress the ${items.length ? 'scheme' : 'rubric'} does not list</span></span>
          <span class="ex-step"><button class="btn btn-icon btn-sm" data-adj="-1" data-pid="${esc(pid)}" aria-label="Less">${JB.icon('minus')}</button><output>${gg.adj}</output><button class="btn btn-icon btn-sm" data-adj="1" data-pid="${esc(pid)}" aria-label="More">${JB.icon('plus')}</button></span></div>
        <label class="ex-log" hidden><input type="checkbox" data-log="${esc(pid)}" ${gg.log !== false ? 'checked' : ''}><span>Add to my error log: it comes back in 1, 3, 7, 14 and 30 days</span></label>
        <a class="small" href="${JB.probHref(pid)}">Open this problem's page</a>
      </section>`;
    };

    el.innerHTML = `<div class="page ex-page ex-grade">
      <header class="page-head"><div class="eyebrow">${esc(examShort(ex))} · ${a.timeUp ? 'time is up' : 'finished'} · ${JB.fmtDur(a.durSec || 0)} used</div><h1>Mark your paper</h1>
      <p>Be the strict marker. Read the book's solution, then give yourself only what your written proof really contains. A correct answer without proof is worth little.</p></header>
      <nav class="ex-jump">${ex.problems.map((p, i) => `<a href="#" data-jump="g${i + 1}">P${i + 1} ${JB.areaBadge((JB.light(p) || {}).area)}</a>`).join('')}</nav>
      ${ex.problems.map(probBlock).join('')}
      <section class="card ex-notes"><label class="field"><span class="label">One note for next time (optional)</span><textarea data-notes placeholder="What would you do differently in the first hour?">${esc(a.notes || '')}</textarea></label></section>
      <div class="ex-total"><div class="ex-total-in"><span class="ex-total-n"><b>0</b><span>/${examMax(ex)}</span></span><button class="btn btn-ghost btn-sm" data-act="discard">Discard</button><button class="btn btn-primary" data-act="save">${JB.icon('check')} Save result</button></div></div>
    </div>`;

    const update = () => {
      let tot = 0;
      ex.problems.forEach((pid, i) => {
        const s = scoreOf(recs[i], g[pid], pid); tot += s;
        const sec = el.querySelector(`.ex-g[data-pid="${CSS.escape(pid)}"]`);
        sec.querySelector('.ex-g-sc').innerHTML = `<b>${fmt1(s)}</b><span>/${pmax(pid)}</span>`;
        sec.querySelector('output').textContent = (g[pid].adj > 0 ? '+' : '') + g[pid].adj;
        sec.querySelector('.ex-log').hidden = s >= 7;
        sec.classList.toggle('ex-g-low', s < 7);
      });
      el.querySelector('.ex-total-n b').textContent = fmt1(tot);
      save();
    };
    const root = el.querySelector('.ex-grade');
    root.addEventListener('change', (e) => {
      const t = e.target, pid = t.dataset.pid || t.dataset.log;
      if (!pid || !g[pid]) return;
      if (t.dataset.log) g[pid].log = t.checked;
      else if (t.type === 'checkbox') { const k = +t.dataset.k; g[pid].checks = g[pid].checks.filter((x) => x !== k); if (t.checked) g[pid].checks.push(k); }
      else if (t.type === 'radio') g[pid].rubric = +t.value;
      JB.fx.tap(); update();
    });
    root.addEventListener('click', async (e) => {
      const adj = e.target.closest('[data-adj]');
      if (adj) { const pid = adj.dataset.pid; g[pid].adj = JB.clamp((g[pid].adj || 0) + +adj.dataset.adj, 0, pmax(pid)); JB.fx.tap(); update(); return; }
      const j = e.target.closest('[data-jump]');
      if (j) { e.preventDefault(); const t = document.getElementById(j.dataset.jump); if (t) t.scrollIntoView({ behavior: JB.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); return; }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      if (act.dataset.act === 'discard') {
        const ok = await JB.ui.confirm('Discard this run?', 'Your marks for this sitting are deleted and nothing is saved.', 'Discard', 'Keep marking');
        if (ok) { setActive(null); JB.go(ex.kind === 'mock' ? 'mocks' : 'papers'); }
      }
      if (act.dataset.act === 'save') saveRun(ex, a, recs, g);
    });
    el.querySelector('[data-notes]').addEventListener('input', (e) => { a.notes = e.target.value; save(); });
    update();
    JB.typeset(el);
  }

  function saveRun(ex, a, recs, g) {
    const scores = {}, checks = {}, adj = {}, rubric = {}, byArea = {}, byAreaMax = {}, logged = [];
    let total = 0;
    ex.problems.forEach((pid, i) => {
      const s = scoreOf(recs[i], g[pid], pid), l = JB.light(pid) || {}, ar = l.area || '?';
      scores[pid] = s; total += s;
      checks[pid] = (g[pid].checks || []).slice(); adj[pid] = g[pid].adj || 0;
      if (!(recs[i].marking || []).length) rubric[pid] = g[pid].rubric || 0;
      byArea[ar] = (byArea[ar] || 0) + s; byAreaMax[ar] = (byAreaMax[ar] || 0) + pmax(pid);
    });
    const max = examMax(ex);
    const run = { id: a.runId || JB.uid(), exam: ex.id, kind: ex.kind, start: a.start, end: a.end || Date.now(), durSec: a.durSec || 0, limitSec: a.limit || LIMIT,
      pausedSec: Math.round((a.pausedMs || 0) / 1000), pauses: (a.pauses || []).length, timeUp: !!a.timeUp,
      scores, total, max, norm: Math.round((total * 400) / max) / 10, byArea, byAreaMax, checks, adj, rubric, notes: a.notes || '', logged };
    ex.problems.forEach((pid) => {
      const s = scores[pid];
      try {
        JB.progress.attempt(pid, { dur: Math.round(run.durSec / ex.problems.length), hints: 0, sawSolution: true, result: s >= 7 ? 'solved' : s > 0 ? 'partial' : 'stuck', exam: ex.id, pts: s });
        if (s < 7 && g[pid].log !== false) { JB.progress.mark(pid, s <= 2 ? 'stuck' : 'revisit'); logged.push(pid); }
        else if (s >= 7 && JB.progress.status(pid) !== 'solved') JB.progress.mark(pid, 'solved');
      } catch (e) { console.error(e); }
    });
    JB.store.update('mockRuns', [], (list) => { if (!Array.isArray(list)) list = []; list.push(run); return list; });
    try { JB.activity.add({ mins: Math.round(run.durSec / 60) }); } catch (e) {}
    setActive(null);
    JB.fx.good();
    JB.go('results-' + run.id);
  }

  /* ---------------------------------------------------------------- results */
  function histRow(r) {
    const ex = JB.exam(r.exam) || { title: r.exam, kind: 'mock', num: '' };
    return `<a class="ex-hrow" href="#results-${esc(r.id)}"><span class="ex-hrow-t"><b>${esc(examShort(ex))}</b><span class="muted small">${esc(dateOf(r.end || r.start))} · ${JB.fmtDur(r.durSec || 0)}</span></span>
      <span class="ex-hbars">${AREAS.map((A) => r.byAreaMax && r.byAreaMax[A] ? `<i class="t${A}" style="--f:${(r.byArea[A] || 0) / r.byAreaMax[A]}" title="${JB.AREAS[A]} ${r.byArea[A] || 0}/${r.byAreaMax[A]}"></i>` : '').join('')}</span>
      <span class="ex-hrow-s"><b>${fmt1(r.total)}</b>/${r.max || 40}</span></a>`;
  }
  function historyBlock(limit) {
    const rs = runs().slice().sort((a, b) => (b.end || 0) - (a.end || 0));
    if (!rs.length) return `<section class="section"><h2>Your runs</h2><p class="muted">No exams sat yet. Your results, with a breakdown by area, will collect here.</p></section>`;
    return `<section class="section"><div class="row-between"><h2>Your runs</h2>${limit && rs.length > limit ? '<a href="#results">All runs</a>' : ''}</div><div class="ex-hist">${rs.slice(0, limit || rs.length).map(histRow).join('')}</div></section>`;
  }

  function sparkline(list, curId) {
    if (list.length < 2) return '';
    const W = 280, H = 64, P = 6;
    const xs = (i) => P + (i * (W - 2 * P)) / (list.length - 1), ys = (v) => H - P - (v / 40) * (H - 2 * P);
    const pts = list.map((r, i) => `${xs(i).toFixed(1)},${ys(normOf(r)).toFixed(1)}`).join(' ');
    return `<svg class="ex-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Scores of your last ${list.length} runs, out of 40">
      <line x1="${P}" x2="${W - P}" y1="${ys(40)}" y2="${ys(40)}" class="ex-spark-g"/><line x1="${P}" x2="${W - P}" y1="${ys(20)}" y2="${ys(20)}" class="ex-spark-g"/>
      <polyline points="${pts}" class="ex-spark-l"/>
      ${list.map((r, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(normOf(r)).toFixed(1)}" r="${r.id === curId ? 4.5 : 2.6}" class="${r.id === curId ? 'ex-spark-c' : 'ex-spark-p'}"><title>${esc(examShort(JB.exam(r.exam) || { kind: 'mock', num: '' }))}: ${fmt1(normOf(r))}/40</title></circle>`).join('')}
    </svg>`;
  }

  function takeaway(run, ex, missed) {
    const n = normOf(run);
    const areas = AREAS.filter((A) => run.byAreaMax && run.byAreaMax[A]);
    const fr = (A) => (run.byArea[A] || 0) / run.byAreaMax[A];
    const weakest = areas.slice().sort((x, y) => fr(x) - fr(y))[0];
    const usedFrac = (run.durSec || 0) / (run.limitSec || LIMIT);
    if (n >= 38) return 'A near-perfect paper. Keep the routine exactly as it is, and protect it from tiredness.';
    if (n >= 34) return 'Gold-medal form. The last points are lost in write-ups: check every case and every equality condition.';
    if (usedFrac < 0.7 && missed.length) return `You stopped with ${JB.fmtDur((run.limitSec || LIMIT) - run.durSec)} unused and points still open. Next time spend the spare time extending partial work and checking cases.`;
    if (weakest && fr(weakest) < 0.5 && areas.length > 1) return `${JB.AREAS[weakest]} cost the most today. One focused session on the technique below will pay back first.`;
    if (n >= 25) return 'Solid. Two problems complete is the base of a medal; the next step is partial credit on the hardest one.';
    return 'Every point you marked honestly is real progress. Redo the missed problems from the error log before the next mock.';
  }

  JB.route('results', (el) => resultsView(el, ''));
  JB.route('results-', (el, param) => resultsView(el, param));

  async function resultsView(el, id) {
    const all = runs();
    const run = id && all.find((r) => r.id === id);
    if (!run) {
      JB.shell.title('Your runs');
      el.innerHTML = `<div class="page ex-page"><a class="backlink" href="#mocks">${JB.icon('back')} Mock exams</a>
        <header class="page-head"><div class="eyebrow">Exam simulator</div><h1>Your runs</h1>${id ? '<p>That result was not found on this device.</p>' : ''}</header>
        ${(() => { const s = all.slice().sort((a, b) => (a.end || 0) - (b.end || 0)); return s.length > 1 ? `<div class="card ex-trend-card"><div class="label">All runs, out of 40</div>${sparkline(s.slice(-20), null)}</div>` : ''; })()}
        ${historyBlock(0)}</div>`;
      return;
    }
    const ex = JB.exam(run.exam) || { id: run.exam, kind: 'mock', num: '?', problems: Object.keys(run.scores || {}), title: run.exam };
    JB.shell.title('Results · ' + examShort(ex));
    const sorted = all.slice().sort((a, b) => (a.end || 0) - (b.end || 0));
    const idx = sorted.findIndex((r) => r.id === run.id);
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const prevSame = sorted.slice(0, idx).filter((r) => r.exam === run.exam).pop();
    const missed = (ex.problems || []).filter((pid) => (run.scores[pid] || 0) < 7);
    const n40 = normOf(run);
    let techs = [];
    try { techs = await JB.techniques(); } catch (e) {}
    const techById = {}; techs.forEach((t) => (techById[t.id] = t));
    const areas = AREAS.filter((A) => run.byAreaMax && run.byAreaMax[A]);
    const delta = prev ? n40 - normOf(prev) : null;

    el.innerHTML = `<div class="page ex-page ex-res">
      <a class="backlink" href="${ex.kind === 'paper' ? '#papers' : '#mocks'}">${JB.icon('back')} ${ex.kind === 'paper' ? 'Past papers' : 'Mock exams'}</a>
      <section class="ex-hero card">
        <div class="ex-hero-ring">${JB.ui.ring(0, 168, 8, 'ex-ring')}<div class="ex-hero-n"><b>${fmt1(run.max === 40 ? run.total : n40)}</b><span>/40</span></div></div>
        <div class="ex-hero-b">
          <div class="eyebrow">${esc(ex.title || examShort(ex))}${ex.kind === 'mock' && ex.level ? ' · level ' + ex.level : ''}</div>
          ${run.max !== 40 ? `<p class="ex-raw">Raw score <b>${fmt1(run.total)}/${run.max}</b>, shown out of 40 for comparison.</p>` : ''}
          <p class="ex-meta">${JB.icon('clock')} ${JB.fmtDur(run.durSec || 0)} of ${JB.fmtDur(run.limitSec || LIMIT)}${run.timeUp ? ' · time ran out' : ''}${run.pauses ? ` · paused ${run.pauses === 1 ? 'once' : run.pauses + ' times'} (${JB.fmtDur(run.pausedSec || 0)})` : ''}</p>
          <p class="ex-meta muted">${esc(dateOf(run.end || run.start))}${delta != null ? ` · ${delta >= 0 ? '+' : '−'}${fmt1(Math.abs(delta))} on your previous run` : ''}${prevSame ? ` · last time on this paper: ${fmt1(normOf(prevSame))}` : ''}</p>
          <p class="ex-take serif">${esc(takeaway(run, ex, missed))}</p>
        </div>
      </section>

      <section class="section"><h2>By area</h2>
        <div class="ex-areas-bars">${areas.map((A) => `<div class="ex-abar"><span class="ex-abar-l">${JB.areaBadge(A)} ${JB.AREAS[A]}</span><span class="bar ex-bar-${A}"><i style="width:0" data-w="${(100 * (run.byArea[A] || 0)) / run.byAreaMax[A]}"></i></span><span class="ex-abar-v"><b>${fmt1(run.byArea[A] || 0)}</b>/${run.byAreaMax[A]}</span></div>`).join('')}</div>
      </section>

      <section class="section"><h2>Problem by problem</h2>
        <div class="ex-plist2">${(ex.problems || []).map((pid, i) => { const l = JB.light(pid) || {}; const s = run.scores[pid] || 0; return `<a class="ex-prow ${s >= 7 ? 'good' : s > 0 ? 'part' : 'zero'}" href="${JB.probHref(pid)}"><span class="ex-q-n">P${i + 1}</span>${JB.areaBadge(l.area)}<span class="ex-prow-t">${l.summary ? sumHtml(l.summary) : esc(l.title || pid)}</span>${JB.flagBadges(l.flags)}<span class="ex-prow-s"><b>${fmt1(s)}</b>/${pmax(pid)}</span></a>`; }).join('')}</div>
      </section>

      ${missed.length ? `<section class="section"><h2>What the missed problems needed</h2><div class="ex-need">${missed.map((pid) => {
        const l = JB.light(pid) || {}; const i = ex.problems.indexOf(pid);
        const tl = (l.tech || []).filter((t) => techById[t] || JB.book.techLight[t]);
        return `<div class="ex-need-i card-flat"><div class="ex-need-h"><span class="ex-q-n">P${i + 1}</span>${JB.areaBadge(l.area)}<span class="muted small">${fmt1(run.scores[pid] || 0)}/${pmax(pid)}${(run.logged || []).includes(pid) ? ' · in your error log' : ''}</span></div>
          ${l.techText ? `<p class="serif ex-need-tt">${l.techText}</p>` : ''}
          <div class="chips">${tl.map((t) => { const T = techById[t] || JB.book.techLight[t]; return `<a class="chip" href="${techHref(t)}">${JB.icon('target')} <span>${T.titleHtml || esc(T.title)}</span></a>`; }).join('')}
          ${(l.seeCh || []).map((c) => { const ch = JB.chapter('ch' + String(c).padStart(2, '0')); return `<a class="chip" href="${chHref(c)}">${JB.icon('read')} <span>Ch. ${c}${ch ? ' ' + esc(ch.title) : ''}</span></a>`; }).join('')}</div></div>`;
      }).join('')}</div></section>` : ''}

      ${sorted.length > 1 ? `<section class="section"><h2>Trend</h2><div class="card ex-trend-card">${sparkline(sorted.slice(-16), run.id)}<p class="small muted">Your last ${Math.min(16, sorted.length)} runs, each out of 40. The large dot is this one.</p></div></section>` : ''}
      ${run.notes ? `<section class="section"><h2>Your note</h2><p class="serif ex-note">${esc(run.notes)}</p></section>` : ''}
      <div class="row ex-res-a">${missed.length ? `<a class="btn btn-primary" href="#review">${JB.icon('refresh')} Open the error log</a>` : ''}<a class="btn" href="${ex.kind === 'paper' ? '#papers' : '#mocks'}">Back to ${ex.kind === 'paper' ? 'papers' : 'mocks'}</a><button class="btn btn-ghost" data-act="del">Delete this result</button></div>
      ${historyBlock(8)}
    </div>`;
    JB.typeset(el);
    const ring = el.querySelector('.ex-ring .ring-fg');
    const bars = el.querySelectorAll('.ex-areas-bars i');
    const fill = () => {
      if (ring) { const c = +ring.getAttribute('stroke-dasharray'); ring.setAttribute('stroke-dashoffset', String(c * (1 - JB.clamp(n40 / 40, 0, 1)))); }
      bars.forEach((b) => (b.style.width = b.dataset.w + '%'));
    };
    if (JB.reducedMotion()) fill(); else requestAnimationFrame(() => requestAnimationFrame(fill));
    el.querySelector('[data-act=del]').addEventListener('click', async () => {
      const ok = await JB.ui.confirm('Delete this result?', 'The run is removed from your history. Problems already added to the error log stay there.', 'Delete', 'Keep');
      if (ok) { JB.store.update('mockRuns', [], (l) => (Array.isArray(l) ? l : []).filter((r) => r.id !== run.id)); JB.go('results'); }
    });
  }

  /* expose a tiny API for the coach */
  JB.exams = { active: getActive, runs, recommended, remaining: (a) => remaining(a || getActive() || { start: Date.now() }) };
})();
