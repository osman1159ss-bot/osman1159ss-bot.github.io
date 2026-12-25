/* =====================================================================
   Forty out of Forty · Train module
   - JB.problemView.mount(el, id, opts): the shared problem view (page / focus / exam)
   - routes: #train (hub), #bank (problem bank), #p-<id> (problem page),
             #tech (technique finder), #t-<id> (technique page)
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB) return;
  const esc = JB.esc;

  /* ------------------------------------------------------------ helpers */
  const content = () => (JB.data && JB.data.content) || {};
  const cArr = (k) => { const c = content()[k]; return Array.isArray(c) ? c : []; };
  const cMap = (k) => { const c = content()[k]; return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; };
  const isCh = (ch) => /^ch\d+$/.test(ch || '');
  const chNum = (ch) => String(ch || '').replace(/^ch/, '');
  const chHash = (ch, anchor) => (isCh(ch) ? '#ch-' + chNum(ch) + (anchor ? '~' + anchor : '') : '#read');
  const techHref = (id) => '#t-' + String(id || '').replace(/^tech:/, '');
  const cleanSrc = (s) => String(s || '').replace(/\^?\{?\\dagger\}?/g, '†').replace(/\$/g, '');
  const lightClean = (l) => (l ? Object.assign({}, l, { src: cleanSrc(l.src) }) : l);
  const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  const plain = (html) => decode(String(html || '').replace(/<[^>]*>/g, ' ')).replace(/\\([a-zA-Z]+)/g, ' $1 ').replace(/[{}$\\^_&~]/g, ' ').replace(/\s+/g, ' ').replace(/ ?([=+<>]) ?/g, '$1').toLowerCase().trim();
  const mathify = (s) => String(s || '').split('$').map((seg, i) => (i % 2 ? JB.tex(seg) : esc(seg))).join('');
  const STOP = new Set('i im see a an the of to is are and or in on with for that it there some my have has be as at by this when if we you from into its can want which what how do does find given let'.split(' '));
  const tokens = (q) => String(q || '').toLowerCase().replace(/\s*([=+<>])\s*/g, '$1').replace(/[…]/g, ' ').split(/[\s,.;:!?()[\]"“”'’]+/).filter((w) => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w)));
  const raf = (fn) => requestAnimationFrame(() => requestAnimationFrame(fn));
  const fmtN = (n) => Number(n).toLocaleString('en-GB');
  const techL = (id) => (JB.book.techLight && JB.book.techLight[id]) || null;
  const chTitle = (ch) => { const c = JB.chapter(ch); return c ? c.title : ''; };
  const chShort = (ch) => { const c = JB.chapter(ch); return c ? (c.num != null ? c.num + ' · ' : '') + c.title : ''; };
  let ORDER = null;
  const order = () => { if (!ORDER) { ORDER = {}; JB.book.meta.problems.forEach((p, i) => (ORDER[p.id] = i)); } return ORDER; };
  const smooth = () => (JB.reducedMotion() ? 'auto' : 'smooth');
  const scrollToEl = (el, block) => { if (el && el.scrollIntoView) el.scrollIntoView({ behavior: smooth(), block: block || 'start' }); };
  const ORIGIN = { book: 'from the book', technique: 'from the technique', solution: "first step of the book's solution" };
  const STATUS_LABEL = { new: 'New', solved: 'Solved', stuck: 'Stuck', revisit: 'Revisit', bm: 'Bookmarked' };

  /* problem lists (prev / next); the bank and other modules can set the current one */
  let currentList = null;
  JB.problemList = {
    set(ids, label, back) { currentList = { ids: (ids || []).slice(), label: label || 'List', back: back || '#bank' }; },
    get: () => currentList,
  };
  function listFor(id) {
    if (currentList && currentList.ids.includes(id)) return currentList;
    const l = JB.light(id);
    if (l && l.exam && JB.exam(l.exam)) { const e = JB.exam(l.exam); return { ids: e.problems.slice(), label: e.title, back: '#' + e.id }; }
    const ids = JB.book.meta.problems.filter((p) => p.ch === l.ch && p.kind === l.kind).map((p) => p.id);
    const kl = (JB.KIND_LABEL[l.kind] || 'Problems').replace(/^Practice$/, 'Practice problems').replace(/^Worked example$/, 'Worked examples').replace(/^Shortlist$/, 'Shortlist problems');
    return { ids, label: (JB.chapter(l.ch) ? 'Ch ' + chNum(l.ch).replace(/^0/, '') + ' · ' : '') + kl, back: chHash(l.ch) };
  }

  /* ------------------------------------------------------------ predict-then-check */
  function predictSpec(l, p) {
    const pre = cMap('predicts')[l.id];
    if (pre && Array.isArray(pre.options) && pre.options.length > 1) return { kind: 'mc', q: JB.texText(pre.question || 'Make a guess'), options: pre.options.map(JB.texText), correct: pre.correct | 0, explain: JB.texText(pre.explain || '') };
    if (p.ans) return { kind: 'ans' };
    const tid = (p.tech || l.tech || [])[0];
    const tl = techL(tid);
    if (!tl) return null;
    const rnd = JB.seeded(JB.hashStr(l.id));
    const own = new Set(p.tech || []);
    const all = Object.values(JB.book.techLight).filter((t) => !own.has(t.id) && t.id !== 'tech:read');
    const area = l.area || (JB.chapter(tl.ch) || {}).area;
    const sameCh = JB.shuffle(all.filter((t) => t.ch === tl.ch), rnd);
    const sameArea = JB.shuffle(all.filter((t) => t.ch !== tl.ch && area && (JB.chapter(t.ch) || {}).area === area), rnd);
    const pool = sameCh.slice(0, 1).concat(sameArea, sameCh.slice(1), JB.shuffle(all, rnd));
    const pick = [], seen = new Set([tl.title.toLowerCase()]);
    for (const t of pool) { if (pick.length >= 3) break; const k = t.title.toLowerCase(); if (seen.has(k)) continue; seen.add(k); pick.push(t); }
    if (pick.length < 3) return null;
    const opts = JB.shuffle([tl].concat(pick), rnd);
    return { kind: 'tech', options: opts.map((t) => t.id), correct: opts.findIndex((t) => t.id === tid) };
  }

  /* ------------------------------------------------------------ proof self-check */
  function selfChecks(l, p) {
    const t = plain(p.st), raw = String(p.st || '');
    const spec = [];
    const findAll = /\b(find|determine|describe)\b[^.]{0,40}\ball\b|\bfor which\b|\bfind every\b/.test(t);
    const extremal = /\b(largest|smallest|greatest|least|maximum|minimum|maximal|minimal|max|min)\b/.test(t);
    const ineq = /\\(ge|le|geq|leq)\b|&lt;|&gt;|≥|≤/.test(raw) && /\bprove|show\b/.test(t);
    if (findAll) spec.push({ k: 'both', t: 'Both directions: every answer works, and nothing else does' });
    if (extremal) spec.push({ k: 'bound', t: 'Both halves of an extremal answer: the bound is proved and an example reaches it' });
    else if (ineq) spec.push({ k: 'eq', t: 'The equality case is found and checked' });
    if (p.ans && !findAll) spec.push({ k: 'verify', t: 'The answer is checked by putting it back into the problem' });
    if (l.area === 'G') { spec.push({ k: 'fig', t: 'No claim is read off the figure' }); spec.push({ k: 'config', t: 'Configuration handled: order of points, acute and obtuse cases' }); }
    if (l.area === 'C') spec.push({ k: 'cases', t: 'Every case is covered, including small and degenerate ones' });
    if (l.area === 'N') spec.push({ k: 'cases', t: 'Small values, parity and signs are covered; nothing is divided by zero' });
    if (l.area === 'A' && (l.ch === 'ch04' || /\bfunction/.test(t))) spec.push({ k: 'fe', t: 'Each function you found is checked in the original equation' });
    const gen = [
      { k: 'just', t: 'Every step is justified, not just asserted' },
      { k: 'concl', t: 'The conclusion is stated in a full sentence' },
      { k: 'notation', t: 'Notation is defined before it is used' },
      { k: 'cases', t: 'All cases are covered' },
    ];
    const out = spec.slice(0, 3);
    for (const g of gen) { if (out.length >= 6) break; if (!out.some((x) => x.k === g.k)) out.push(g); }
    return out;
  }

  /* ------------------------------------------------------------ the problem view */
  async function mount(root, id, opts = {}) {
    const mode = opts.mode || 'page';
    const l = JB.light(id);
    const dead = { destroy() {}, hintsUsed: () => 0, sawSolution: () => false, elapsed: () => 0, canStep: () => false, step() {}, nextAction: () => null };
    if (!root) return dead;
    if (!l) { root.innerHTML = `<div class="empty"><h2>Problem not found</h2><p class="muted">There is no problem called ${esc(id)}.</p></div>`; return dead; }
    let p;
    try { p = await JB.problem(id); } catch (e) { p = null; }
    if (!p) { root.innerHTML = `<div class="empty"><h2>Could not load this problem</h2><p class="muted">The data chunk for ${esc(l.title)} did not load.</p></div>`; return dead; }

    const prog0 = JB.progress.get(id);
    const minS = opts.minStruggleSec != null ? +opts.minStruggleSec : mode === 'focus' ? 600 : 300;
    const waived = prog0.status === 'solved' || (prog0.attempts || []).some((a) => a.sawSolution);
    const canSol = mode !== 'exam' && opts.showSolution !== false;
    const ladder = (p.ladder || []).filter((h) => h && h.html);
    const steps = (p.steps && p.steps.length ? p.steps : [p.sol || '']).filter(Boolean);
    const keyStep = steps.length === 1 ? 0 : JB.clamp(p.keyStep | 0, 0, steps.length - 1);
    const spec = mode === 'exam' ? null : predictSpec(l, p);
    const S = {
      hints: 0, solOpen: false, sawSol: false, shown: 0, guess: prog0.guess && spec && prog0.guess.kind === spec.kind ? prog0.guess : null,
      predSkip: false, predRevealed: false, logged: false, override: false, active: 0, last: Date.now(), dead: false, lastStage: '', marked: null,
    };
    const unsub = [];
    let routeChanged = false;
    unsub.push(JB.on('beforeroute', () => { routeChanged = true; }));
    const keyOff = [];

    const elapsed = () => S.active / 1000;
    const unlocked = () => waived || minS <= 0 || elapsed() >= minS || S.override;
    const flags = l.flags || [];
    const figsSt = (p.figs || []).filter((f) => !String(p.st).includes(f));
    const figsSol = (p.solFigs || []).filter((f) => !steps.join('').includes(f));
    const isGeo = l.area === 'G';

    /* ---- header + statement */
    const head = `<header class="pv-head">
      <div class="pv-kicker">${JB.areaBadge(l.area)}<span class="pv-kind">${esc(JB.KIND_LABEL[l.kind] || '')}</span>${l.src ? `<span class="pv-sep" aria-hidden="true">·</span><span class="pv-src">${esc(cleanSrc(l.src))}</span>` : ''}${l.diff ? JB.diffDots(l.diff) : ''}</div>
      <div class="pv-title-row"><h1 class="pv-title">${esc(l.title)}</h1>${mode !== 'exam' ? `<button type="button" class="btn btn-ghost btn-icon pv-bm" data-act="bm" aria-pressed="${!!prog0.bm}" aria-label="Bookmark" title="Bookmark (B)">${JB.icon('bookmark')}</button>` : ''}</div>
      ${flags.length ? `<div class="pv-flags honesty">${JB.flagBadges(flags)}</div><p class="pv-flag-exp" hidden></p>` : ''}
      ${mode === 'page' && p.level ? `<div class="pv-level">${esc(p.level)}</div>` : ''}
    </header>`;
    let figBlock = '';
    if (figsSt.length) figBlock = `<div class="pv-figs ${isGeo ? 'pv-figs-geo' : ''}">${figsSt.map(JB.figHtml).join('')}</div>`;
    else if (isGeo && mode !== 'exam' && !(p.figs || []).length) {
      figBlock = (p.solFigs || []).length
        ? `<div class="pv-figask"><button type="button" class="btn btn-sm pv-figbtn" data-act="solfig">${JB.icon('eye')} Show the book's figure</button><span class="xs muted">Draw it yourself first: this figure comes from the solution and may show extra lines.</span><div class="pv-figs pv-figs-geo" hidden></div></div>`
        : `<p class="pv-drawtip">${JB.icon('compass')} No figure in the book for this one. Draw your own, large and accurate, before you start.</p>`;
    }
    const statement = `<section class="pv-st prose" aria-label="Statement">${p.st}${figBlock}</section>`;

    if (mode === 'exam') {
      root.innerHTML = `<article class="pv pv-exam" data-area="${esc(l.area || '')}">${head}${statement}</article>`;
      JB.typeset(root, { eager: true });
      bindFlagExp();
      return { destroy() { S.dead = true; unsub.forEach((f) => f()); }, hintsUsed: () => 0, sawSolution: () => false, elapsed: () => 0, canStep: () => false, step() {}, nextAction: () => null };
    }

    /* ---- the rest of the skeleton */
    const checks = selfChecks(l, p);
    const sc0 = Array.isArray(prog0.selfcheck) ? prog0.selfcheck : [];
    const st0 = prog0.status || 'new';
    root.innerHTML = `<article class="pv pv-${mode}" data-area="${esc(l.area || '')}">
      ${head}
      ${statement}
      ${spec ? `<section class="pv-predict" aria-label="Predict"></section>` : ''}
      ${canSol || ladder.length ? `<section class="pv-ladder" aria-label="Hints">
        <div class="pv-sec-h"><h2>${JB.icon('hint')} Hints</h2><span class="pv-count"></span></div>
        <ol class="pv-hints"></ol>
        <div class="pv-ladder-act"></div>
        ${canSol ? `<div class="pv-gate"><button type="button" class="btn btn-primary pv-solbtn" data-act="sol">${JB.icon('steps')} Open the solution</button><span class="pv-gate-t" aria-live="polite"></span><button type="button" class="pv-override" data-act="override" hidden>I really want to see it</button></div>` : ''}
      </section>` : ''}
      ${canSol ? `<section class="pv-sol" aria-label="Solution" hidden>
        <div class="pv-sec-h"><h2>Solution</h2><div class="pv-dots" aria-hidden="true">${steps.map((s, i) => `<i class="${i === keyStep ? 'k' : ''}"></i>`).join('')}</div></div>
        <div class="pv-sol-pred"></div>
        <div class="pv-steps prose"></div>
        <div class="pv-stepctl"><button type="button" class="btn btn-primary pv-next" data-act="next">Next step <span class="pv-next-n"></span></button><button type="button" class="btn btn-ghost pv-all" data-act="all">Show whole solution</button></div>
        <div class="pv-final" hidden></div>
      </section>` : ''}
      <section class="pv-after" aria-label="How did it go">
        <details class="pv-check" ${sc0.length ? 'open' : ''}>
          <summary><span>${JB.icon('check')} Check your write-up</span><span class="pv-check-n xs muted"></span></summary>
          <p class="xs muted pv-check-p">Before you call it solved, read your proof as a strict marker would.</p>
          <div class="pv-checks">${checks.map((c) => `<label class="pv-ck"><input type="checkbox" data-ck="${c.k}" ${sc0.includes(c.k) ? 'checked' : ''}><span>${esc(c.t)}</span></label>`).join('')}</div>
        </details>
        <h2 class="pv-status-h">How did it go?</h2>
        <div class="pv-stbtns" role="group" aria-label="Mark this problem">
          <button type="button" class="pv-stb" data-st="solved" aria-pressed="false">${JB.icon('check')}<span>Solved<small>on my own</small></span></button>
          <button type="button" class="pv-stb" data-st="hints" aria-pressed="false">${JB.icon('hint')}<span>Solved<small>with hints</small></span></button>
          <button type="button" class="pv-stb" data-st="stuck" aria-pressed="false">${JB.icon('close')}<span>Stuck<small>to the error log</small></span></button>
          <button type="button" class="pv-stb" data-st="revisit" aria-pressed="false">${JB.icon('refresh')}<span>Revisit<small>later</small></span></button>
        </div>
        <p class="pv-ack" aria-live="polite">${st0 !== 'new' ? esc(prevStatusLine(st0, prog0)) : ''}</p>
      </section>
      <section class="pv-aha" aria-label="The idea" hidden></section>
      ${mode === 'page' ? `<section class="pv-links" aria-label="Go further"></section>` : ''}
      <section class="pv-notebox"><label class="pv-note-l" for="pv-note-${esc(JB.idToHash(id))}">${JB.icon('note')} Your note <span class="pv-saved xs faint" aria-live="polite"></span></label>
        <textarea id="pv-note-${esc(JB.idToHash(id))}" class="pv-note" rows="3" placeholder="The idea in one line, where you got stuck, what to remember…">${esc(prog0.note || '')}</textarea></section>
    </article>`;
    const A = root.querySelector('.pv');
    const q = (s) => A.querySelector(s);
    JB.typeset(A);
    bindFlagExp();
    markStatusButtons(prog0.status === 'solved' ? (lastResultHints(prog0) ? 'hints' : 'solved') : st0);
    updateCheckCount();

    function bindFlagExp() {
      const fe = root.querySelector('.pv-flag-exp');
      root.querySelectorAll('.pv-flags .badge-flag').forEach((b) => {
        b.setAttribute('tabindex', '0'); b.setAttribute('role', 'button');
        const show = () => { if (!fe) return; const same = !fe.hidden && fe.textContent === b.title; fe.textContent = b.title; fe.hidden = same; };
        b.addEventListener('click', show);
        b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
      });
    }
    function lastResultHints(pr) { const a = (pr.attempts || []).slice(-1)[0]; return a && a.hints > 0 && a.result === 'solved'; }
    function prevStatusLine(st, pr) {
      const n = (pr.attempts || []).length;
      const when = pr.statusAt ? ' on ' + JB.fmtDate(JB.dateKey(new Date(pr.statusAt))) : '';
      const base = { solved: 'You marked this solved' + when + '.', stuck: 'You were stuck on this' + when + '. It is in your error log.', revisit: 'You saved this to revisit' + when + '.' }[st] || '';
      return base + (n > 1 ? ' ' + n + ' attempts so far.' : '');
    }

    /* ---- predict */
    function renderPredict() {
      const el = q('.pv-predict'); if (!el || !spec) return;
      const g = S.guess;
      if (S.predSkip && !g) { el.hidden = true; return; }
      el.hidden = false;
      if (!g) {
        let body = '';
        if (spec.kind === 'mc') body = `<div class="pv-pq prose">${spec.q}</div><div class="pv-opts">${spec.options.map((o, i) => `<button type="button" class="pv-opt" data-guess="${i}">${o}</button>`).join('')}</div>`;
        else if (spec.kind === 'tech') body = `<div class="pv-pq">Which technique will crack it?</div><div class="pv-opts">${spec.options.map((tid, i) => `<button type="button" class="pv-opt" data-guess="${i}">${esc((techL(tid) || {}).title || tid)}</button>`).join('')}</div>`;
        else body = `<div class="pv-pq">What do you think the answer is?</div><form class="pv-ansform" autocomplete="off"><input type="text" class="pv-ansin" placeholder="e.g. n = 3, or 2 and 7, or 1/8" aria-label="Your guess for the answer" maxlength="140"><button type="submit" class="btn btn-sm btn-primary">Lock it in</button></form>`;
        el.innerHTML = `<div class="pv-pred-h"><span class="pv-pred-k">${JB.icon('target')} Make a guess first</span><button type="button" class="pv-skip" data-act="skippred">Skip</button></div><p class="pv-pred-sub">A ten-second prediction makes the solution stick, right or wrong.</p>${body}`;
      } else {
        const label = guessLabel(g);
        el.innerHTML = `<div class="pv-pred-h"><span class="pv-pred-k">${JB.icon('target')} Your guess is locked in</span>${S.predRevealed ? '' : `<button type="button" class="pv-skip" data-act="regress">Change</button>`}</div><div class="pv-locked">${label}</div><p class="pv-pred-sub">${S.predRevealed ? 'Checked below.' : spec.kind === 'ans' ? 'It is checked against the book when you reach the answer.' : spec.kind === 'tech' ? 'It is checked when a hint names the technique, or when you open the solution.' : 'It is checked when you open the solution.'}</p>`;
      }
      JB.typeset(el, { eager: true });
    }
    function guessLabel(g) {
      if (spec.kind === 'mc') return `<span class="prose pv-gl">${spec.options[g.v] || ''}</span>`;
      if (spec.kind === 'tech') return `<b>${esc((techL(spec.options[g.v]) || {}).title || '')}</b>`;
      return `<code class="pv-gtxt">${esc(g.v)}</code>`;
    }
    function saveGuess(v) {
      S.guess = { kind: spec.kind, v, t: Date.now() };
      JB.progress.set(id, { guess: S.guess });
      JB.fx.tap();
      renderPredict(); stage();
    }
    async function revealPredict(where) {
      if (!spec || !S.guess || S.predRevealed || !where) return;
      if (spec.kind === 'ans') return; // compared in the final answer block
      S.predRevealed = true;
      const ok = S.guess.v === spec.correct;
      S.guess.ok = ok; JB.progress.set(id, { guess: S.guess });
      let explain = '';
      if (spec.kind === 'mc') explain = spec.explain || '';
      else {
        const tid = spec.options[spec.correct];
        try { const t = await JB.technique(tid); if (t && t.lookfor) explain = `<p class="pv-lf"><span class="lbl lbl-lookfor">Look for:</span></p>${t.lookfor}`; } catch (e) { /* tech chunk missing: no explanation */ }
      }
      if (S.dead) return;
      const right = spec.kind === 'tech' ? `<b>${esc((techL(spec.options[spec.correct]) || {}).title || '')}</b>` : `<span class="prose">${spec.options[spec.correct] || ''}</span>`;
      const box = document.createElement('div');
      box.className = 'pv-pres ' + (ok ? 'ok' : 'no');
      box.innerHTML = `<div class="pv-pres-h">${JB.icon(ok ? 'check' : 'compass')}<span>${ok ? 'Your guess was right' : 'Your guess was different'}</span></div><div class="pv-pres-b">${ok ? '' : `You guessed ${guessLabel(S.guess)}. `}${spec.kind === 'tech' ? 'The book uses ' + right + '.' : ok ? '' : 'The expected answer: ' + right}</div>${explain ? `<div class="pv-pres-x prose">${explain}</div>` : ''}`;
      where.appendChild(box);
      JB.typeset(box, { eager: true });
      raf(() => box.classList.add('in'));
      renderPredict();
    }

    /* ---- hints */
    function renderLadder() {
      const cnt = q('.pv-count'), act = q('.pv-ladder-act');
      if (cnt) cnt.textContent = ladder.length ? `${S.hints} of ${ladder.length} used` : '';
      if (act) {
        if (S.hints < ladder.length) {
          const h = ladder[S.hints];
          act.innerHTML = `<button type="button" class="btn pv-hintbtn" data-act="hint">${JB.icon('plus')} Show ${esc(h.label.replace(/ · .*/, '').toLowerCase())}<small>${esc(h.label.includes(' · ') ? h.label.split(' · ').slice(1).join(' · ') : ORIGIN[h.from] || '')}</small></button>`;
        } else act.innerHTML = ladder.length ? `<p class="xs muted pv-ladder-done">That is every hint the book has. Give it one more honest try.</p>` : `<p class="xs muted">The book gives no hints for this one.</p>`;
      }
      gate();
    }
    function showHint() {
      if (S.hints >= ladder.length) return false;
      const h = ladder[S.hints++];
      const li = document.createElement('li');
      li.className = 'pv-hint';
      li.innerHTML = `<div class="pv-hint-h"><b>${esc(h.label)}</b><span class="pv-origin o-${esc(h.from || 'book')}">${esc(ORIGIN[h.from] || 'from the book')}</span></div><div class="prose pv-hint-b">${h.html}</div>`;
      q('.pv-hints').appendChild(li);
      JB.typeset(li, { eager: true });
      raf(() => li.classList.add('in'));
      JB.fx.tap();
      renderLadder();
      if (spec && spec.kind === 'tech' && (h.from === 'technique' || /technique|look for/i.test(h.label))) revealPredict(li);
      stage();
      return true;
    }

    /* ---- gate + timer */
    function gate() {
      const b = q('.pv-solbtn'), t = q('.pv-gate-t'), o = q('.pv-override');
      if (!b) return;
      if (S.solOpen) { b.hidden = true; if (t) t.textContent = ''; if (o) o.hidden = true; return; }
      const u = unlocked();
      b.disabled = !u;
      b.setAttribute('aria-disabled', String(!u));
      if (t) t.textContent = u ? (waived ? '' : 'Ready when you are.') : `Opens in ${JB.fmtMin(minS - elapsed())}. The struggle is where the learning happens.`;
      if (o) o.hidden = u || mode !== 'page' || S.hints < ladder.length;
    }
    const iv = setInterval(() => {
      if (S.dead) return;
      if (!root.isConnected) { ctrl.destroy(); return; }
      const now = Date.now();
      if (document.visibilityState !== 'hidden') S.active += now - S.last;
      S.last = now;
      if (!S.solOpen) gate();
      stage();
    }, 1000);

    /* ---- solution */
    function openSolution() {
      if (!canSol || S.solOpen) return;
      if (!unlocked()) { gate(); return; }
      S.solOpen = true; S.sawSol = true;
      const sec = q('.pv-sol'); sec.hidden = false;
      gate();
      if (spec && spec.kind !== 'ans' && S.guess) revealPredict(q('.pv-sol-pred'));
      nextStep(true);
      openCheck();
      scrollToEl(sec);
    }
    function stepHtml(i) {
      const key = i === keyStep && steps.length > 1;
      const why = p.why || p.idea || '';
      return `${key ? `<div class="pv-key-l">${JB.icon('star')} The key insight</div>` : ''}${steps[i]}${key && why ? `<details class="pv-why"><summary>Why did we think of this?</summary><div class="pv-why-b">${why}</div></details>` : ''}`;
    }
    function nextStep(first) {
      if (!S.solOpen) { if (!first) openSolution(); return; }
      if (S.shown >= steps.length) return;
      const i = S.shown++;
      const d = document.createElement('div');
      d.className = 'pv-step' + (i === keyStep && steps.length > 1 ? ' pv-keystep' : '');
      d.dataset.i = i;
      d.innerHTML = stepHtml(i);
      q('.pv-steps').appendChild(d);
      JB.typeset(d, { eager: true });
      raf(() => d.classList.add('in'));
      if (!first) setTimeout(() => scrollToEl(d, 'nearest'), 30);
      afterStep();
    }
    function showAll() {
      if (!S.solOpen) { openSolution(); if (!S.solOpen) return; }
      while (S.shown < steps.length) {
        const i = S.shown++;
        const d = document.createElement('div');
        d.className = 'pv-step in' + (i === keyStep && steps.length > 1 ? ' pv-keystep' : '');
        d.innerHTML = stepHtml(i);
        q('.pv-steps').appendChild(d);
        JB.typeset(d, { eager: true });
      }
      afterStep();
    }
    function afterStep() {
      q('.pv-dots').querySelectorAll('i').forEach((dot, k) => dot.classList.toggle('on', k < S.shown));
      const nb = q('.pv-next'), all = q('.pv-all');
      const left = steps.length - S.shown;
      if (left > 0) { q('.pv-next-n').textContent = `${S.shown + 1} of ${steps.length}`; }
      else { nb.hidden = true; all.hidden = true; showFinal(); }
      stage();
    }
    function showFinal() {
      const f = q('.pv-final'); if (!f || !f.hidden) return;
      let h = '';
      if (p.ans) h += `<div class="pv-ans"><div class="pv-ans-k">Answer</div><div class="prose">${p.ans}</div><div class="pv-anscmp"></div></div>`;
      if (p.eq) h += `<div class="pv-ans pv-eq"><div class="pv-ans-k">Equality</div><div class="prose">${p.eq}</div></div>`;
      if (figsSol.length) h += `<div class="pv-figs">${figsSol.map(JB.figHtml).join('')}</div>`;
      if (p.marking && p.marking.length) h += `<div class="marking pv-marking"><div class="mt">Marking scheme · ${esc(String(l.points || 10))} points</div>${p.marking.map((m) => `<div class="mk"><span class="mkp">${esc(m.pts)}</span><span>${m.text}</span></div>`).join('')}</div>`;
      h += `<p class="pv-end">${JB.icon('check')} End of solution.${(l.flags || []).includes('computer') ? ' Part of this answer was confirmed by computer enumeration.' : ''}</p>`;
      f.innerHTML = h; f.hidden = false;
      JB.typeset(f, { eager: true });
      raf(() => f.classList.add('in'));
      if (spec && spec.kind === 'ans' && S.guess) {
        const c = q('.pv-anscmp');
        S.predRevealed = true;
        c.innerHTML = `<div class="pv-pres in"><div class="pv-pres-h">${JB.icon('target')}<span>You guessed <code class="pv-gtxt">${esc(S.guess.v)}</code></span></div><div class="pv-ansq"><span class="small">Did it match?</span><button type="button" class="btn btn-sm" data-act="ansok" data-v="1">It matched</button><button type="button" class="btn btn-sm btn-ghost" data-act="ansok" data-v="0">It didn't</button></div></div>`;
        renderPredict();
      }
      showAha();
    }

    /* ---- self-check */
    function openCheck() { const d = q('.pv-check'); if (d) d.open = true; }
    function updateCheckCount() {
      const all = A.querySelectorAll('[data-ck]'), on = A.querySelectorAll('[data-ck]:checked');
      const n = q('.pv-check-n'); if (n) n.textContent = `${on.length} of ${all.length}`;
      A.querySelector('.pv-check').classList.toggle('done', all.length > 0 && on.length === all.length);
    }

    /* ---- status */
    function markStatusButtons(key) {
      A.querySelectorAll('.pv-stb').forEach((b) => { const on = b.dataset.st === key; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    }
    function setStatus(key) {
      const status = key === 'hints' ? 'solved' : key;
      const result = key === 'solved' || key === 'hints' ? 'solved' : key === 'stuck' ? 'stuck' : 'partial';
      const info = { dur: Math.round(elapsed()), hints: key === 'hints' ? Math.max(S.hints, 1) : S.hints, sawSolution: S.sawSol, result };
      if (!S.logged) { JB.progress.attempt(id, info); S.logged = true; }
      JB.progress.mark(id, status);
      S.marked = key;
      markStatusButtons(key);
      const ack = {
        solved: S.sawSol ? 'Marked solved. You read the solution too, so try it again cold in a week.' : 'Solved on your own. That one is yours now.',
        hints: 'Solved with hints. A hint used well is still your work; try it cold again in a few days.',
        stuck: 'In your error log. It comes back tomorrow, and it will look different then.',
        revisit: 'Saved to revisit. It will come back in your reviews tomorrow.',
      }[key];
      const a = q('.pv-ack'); a.textContent = ack; a.classList.remove('in'); raf(() => a.classList.add('in'));
      if (result === 'solved') { JB.fx.good(); openCheck(); showAha(); } else JB.fx.tap();
      if (typeof opts.onStatus === 'function') { try { opts.onStatus(key, info); } catch (e) { console.error(e); } }
      stage();
    }

    /* ---- aha */
    let ahaDone = false;
    async function showAha() {
      if (ahaDone) return; ahaDone = true;
      const el = q('.pv-aha'); if (!el) return;
      const c = cMap('aha')[id];
      const note = (c && c.note) || p.idea || steps[keyStep] || '';
      let seeIds = (c && Array.isArray(c.seeAlso) ? c.seeAlso : []).filter((x) => x !== id && JB.light(x));
      let tech = null;
      const tid = (p.tech || [])[0];
      if (tid) { try { tech = await JB.technique(tid); } catch (e) { tech = null; } }
      if (S.dead) return;
      if (!seeIds.length && tech && tech.problems) {
        const pool = tech.problems.filter((x) => x !== id && JB.light(x));
        const fresh = pool.filter((x) => JB.progress.status(x) !== 'solved');
        seeIds = fresh.concat(pool.filter((x) => !fresh.includes(x))).slice(0, 5);
        seeIds.sort((a, b) => order()[a] - order()[b]);
      }
      seeIds = seeIds.slice(0, 5);
      const tl = tech || techL(tid);
      const links = mode === 'page';
      el.innerHTML = `<div class="pv-aha-card">
        <div class="pv-aha-k">${JB.icon('leaf')} The idea to keep</div>
        <div class="prose pv-aha-note">${note}</div>
        ${c && c.history ? `<div class="pv-aha-hist prose">${c.history}</div>` : ''}
        ${links && seeIds.length ? `<h3 class="pv-aha-h">Where else this idea shows up</h3><div class="pv-aha-list">${seeIds.map((x) => JB.ui.probCard(lightClean(JB.light(x)))).join('')}</div>` : ''}
        ${links && tl ? `<div class="pv-aha-tech"><a class="pv-chip-link" href="${techHref(tl.id)}">${JB.icon('compass')} Technique ${esc(tl.num || '')} · ${esc(tl.title)}</a><a class="pv-chip-link" href="${chHash(tl.ch, tl.anchor)}">${JB.icon('read')} The box in Chapter ${esc(chNum(tl.ch).replace(/^0/, ''))}</a></div>` : !links && tl ? `<p class="xs muted">Technique ${esc(tl.num || '')} · ${esc(tl.title)}</p>` : ''}
      </div>`;
      el.hidden = false;
      JB.typeset(el, { eager: true });
      raf(() => el.classList.add('in'));
    }

    /* ---- links (page mode) */
    function renderLinks() {
      const el = q('.pv-links'); if (!el) return;
      const items = [];
      if (p.anchor && isCh(l.ch)) items.push({ href: chHash(l.ch, p.anchor), icon: 'read', t: 'Read it in the book', s: chShort(l.ch) });
      (p.tech || []).slice(0, 2).forEach((tid) => { const t = techL(tid); if (t) items.push({ href: techHref(tid), icon: 'compass', t: 'Technique ' + (t.num || '') + ' · ' + t.title, s: 'Look for, when it works, when it fails' }); });
      try {
        if (JB.labs && typeof JB.labs.linksFor === 'function') {
          const seen = new Set();
          [l.ch].concat(l.topics || []).forEach((ch) => (JB.labs.linksFor({ ch, problemId: id }) || []).forEach((x) => { if (x && x.href && !seen.has(x.href)) { seen.add(x.href); items.push({ href: x.href, icon: 'labs', t: 'Try it in a lab', s: x.title }); } }));
        }
      } catch (e) { /* labs not ready */ }
      cArr('walks').filter((w) => w && w.problem === id).forEach((w) => items.push({ href: '#walk-' + w.id, icon: 'steps', t: 'Find the idea, step by step', s: w.title || 'Guided walkthrough' }));
      cArr('whatifs').filter((w) => w && w.problem === id).forEach((w) => items.push({ href: '#whatif-' + w.id, icon: 'shuffle', t: 'What if…?', s: w.title || 'Change one condition' }));
      if (JB.coach && typeof JB.coach.startFocus === 'function') items.push({ act: 'focus', icon: 'clock', t: 'Start a focus session on this', s: 'Timer on, everything else off' });
      el.innerHTML = items.length ? `<h2 class="pv-links-h">Go further</h2><div class="pv-linkgrid">${items.map((x) => (x.href ? `<a class="pv-link" href="${esc(x.href)}">` : `<button type="button" class="pv-link" data-act="${x.act}">`) + `${JB.icon(x.icon)}<span><b>${esc(x.t)}</b><small>${esc(x.s || '')}</small></span>${JB.icon('next', 'pv-link-go')}` + (x.href ? '</a>' : '</button>')).join('')}</div>` : '';
    }

    /* ---- next small step */
    function nextAction() {
      if (S.dead) return null;
      if (!S.solOpen) {
        if (spec && !S.guess && !S.predSkip) return { key: 'guess', label: 'Make a guess first', icon: 'target', fn: () => { const e = q('.pv-predict'); scrollToEl(e, 'center'); const f = e && e.querySelector('input,button.pv-opt'); if (f) f.focus({ preventScroll: true }); } };
        if (S.hints < ladder.length) { const h = ladder[S.hints]; return { key: 'hint' + S.hints, label: 'Show ' + h.label.replace(/ · .*/, '').toLowerCase(), icon: 'hint', fn: () => { showHint(); const li = A.querySelector('.pv-hint:last-child'); scrollToEl(li, 'center'); } }; }
        if (canSol && unlocked()) return { key: 'sol', label: 'Open the solution', icon: 'steps', fn: openSolution };
        if (canSol) return { key: 'wait', label: 'Keep going · solution in ' + JB.fmtMin(minS - elapsed()), icon: 'clock', quiet: true, fn: () => scrollToEl(q('.pv-st')) };
        if (!S.marked) return { key: 'mark', label: 'Mark how it went', icon: 'check', fn: () => scrollToEl(q('.pv-status-h'), 'center') };
        return null;
      }
      if (S.shown < steps.length) return { key: 'step' + S.shown, label: `Next step · ${S.shown + 1} of ${steps.length}`, icon: 'next', fn: () => nextStep() };
      if (!S.marked) return { key: 'mark', label: 'Mark how it went', icon: 'check', fn: () => scrollToEl(q('.pv-status-h'), 'center') };
      if (typeof opts.onNext === 'function') return { key: 'nextp', label: 'Next problem', icon: 'next', fn: opts.onNext };
      return null;
    }
    function stage() {
      if (typeof opts.onStage !== 'function') return;
      const a = nextAction();
      const sig = a ? a.key + '|' + a.label : '';
      if (sig === S.lastStage) return;
      S.lastStage = sig;
      try { opts.onStage(a); } catch (e) { console.error(e); }
    }

    /* ---- events */
    A.addEventListener('click', (e) => {
      const g = e.target.closest('[data-guess]');
      if (g) { saveGuess(+g.dataset.guess); return; }
      const st = e.target.closest('.pv-stb');
      if (st) { setStatus(st.dataset.st); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'bm') { const v = JB.progress.toggleBookmark(id); b.setAttribute('aria-pressed', String(v)); JB.ui.note(v ? 'Bookmarked' : 'Bookmark removed', 1400); JB.fx.tap(); }
      else if (act === 'hint') showHint();
      else if (act === 'sol') openSolution();
      else if (act === 'override') { S.override = true; gate(); openSolution(); }
      else if (act === 'next') nextStep();
      else if (act === 'all') showAll();
      else if (act === 'skippred') { S.predSkip = true; renderPredict(); stage(); }
      else if (act === 'regress') { S.guess = null; renderPredict(); stage(); }
      else if (act === 'solfig') { const f = b.parentNode.querySelector('.pv-figs'); f.innerHTML = (p.solFigs || []).slice(0, 1).map(JB.figHtml).join(''); f.hidden = false; JB.typeset(f); b.remove(); }
      else if (act === 'ansok') { S.guess.ok = b.dataset.v === '1'; JB.progress.set(id, { guess: S.guess }); const c = b.closest('.pv-ansq'); if (c) c.innerHTML = `<span class="small">${S.guess.ok ? 'Good prediction. Noted.' : 'Noted. A wrong guess you check is worth more than no guess.'}</span>`; }
      else if (act === 'focus') { try { JB.coach.startFocus({ problemId: id }); } catch (err) { console.error(err); } }
    });
    A.addEventListener('submit', (e) => {
      const f = e.target.closest('.pv-ansform'); if (!f) return;
      e.preventDefault();
      const v = f.querySelector('input').value.trim();
      if (!v) { f.querySelector('input').focus(); return; }
      saveGuess(v);
    });
    A.addEventListener('change', (e) => {
      const c = e.target.closest('[data-ck]'); if (!c) return;
      const on = Array.from(A.querySelectorAll('[data-ck]:checked')).map((x) => x.dataset.ck);
      JB.progress.set(id, { selfcheck: on });
      updateCheckCount();
    });
    let noteT = null;
    const noteEl = q('.pv-note');
    noteEl.addEventListener('input', () => {
      clearTimeout(noteT);
      noteT = setTimeout(() => { JB.progress.note(id, noteEl.value); const s = q('.pv-saved'); if (s) { s.textContent = 'saved'; setTimeout(() => { if (s.isConnected) s.textContent = ''; }, 1500); } }, 500);
    });
    noteEl.addEventListener('blur', () => { if (noteT) { clearTimeout(noteT); noteT = null; JB.progress.note(id, noteEl.value); } });

    /* keyboard: scoped to the current route */
    const canStep = () => S.solOpen && S.shown < steps.length;
    keyOff.push(JB.key('h', () => showHint(), 'Next hint'));
    keyOff.push(JB.key('s', () => (S.solOpen ? nextStep() : openSolution()), 'Next solution step'));
    keyOff.push(JB.key(' ', () => { if (canStep()) nextStep(); else window.scrollBy({ top: innerHeight * 0.8, behavior: smooth() }); }, 'Next solution step'));
    keyOff.push(JB.key('b', () => { const b = q('.pv-bm'); if (b) b.click(); }, 'Bookmark'));
    if (mode === 'focus') keyOff.push(JB.key('ArrowRight', () => { if (canStep()) nextStep(); }, 'Next solution step'));

    renderPredict();
    renderLadder();
    renderLinks();
    stage();

    const ctrl = {
      destroy() {
        if (S.dead) return;
        S.dead = true; clearInterval(iv);
        if (noteT) { clearTimeout(noteT); JB.progress.note(id, noteEl.value); }
        if (!routeChanged) keyOff.forEach((f) => f());
        unsub.forEach((f) => f());
      },
      hintsUsed: () => S.hints,
      sawSolution: () => S.sawSol,
      elapsed: () => Math.round(elapsed()),
      status: () => S.marked,
      canStep,
      step: () => nextStep(),
      nextAction,
      showHint,
      openSolution,
    };
    return ctrl;
  }
  JB.problemView = { mount };

  /* ------------------------------------------------------------ #p-<id> problem page */
  JB.route('p-', async (el, param) => {
    const id = JB.hashToId(param);
    const l = JB.light(id);
    if (!l) { el.innerHTML = `<div class="page"><div class="empty"><h2>Problem not found</h2><p class="muted">Nothing is called ${esc(id)}.</p><p><a class="btn" href="#bank">Open the problem bank</a></p></div></div>`; return; }
    JB.store.set('lastProblem', { id, t: Date.now() });
    const list = listFor(id);
    const i = list.ids.indexOf(id);
    const prev = i > 0 ? list.ids[i - 1] : null, next = i >= 0 && i < list.ids.length - 1 ? list.ids[i + 1] : null;
    const pl = prev && JB.light(prev), nl = next && JB.light(next);
    el.innerHTML = `<div class="page pv-page">
      <nav class="pv-top" aria-label="Problem navigation">
        <a class="backlink" href="${esc(list.back)}">${JB.icon('back')} ${esc(list.label)}</a>
        ${i >= 0 && list.ids.length > 1 ? `<div class="pv-pn"><a class="btn btn-ghost btn-icon ${prev ? '' : 'off'}" ${prev ? `href="${JB.probHref(prev)}"` : 'aria-disabled="true"'} aria-label="Previous problem" title="Previous (←)">${JB.icon('back')}</a><span class="pv-pos">${i + 1} <span class="faint">/ ${list.ids.length}</span></span><a class="btn btn-ghost btn-icon ${next ? '' : 'off'}" ${next ? `href="${JB.probHref(next)}"` : 'aria-disabled="true"'} aria-label="Next problem" title="Next (→)">${JB.icon('next')}</a></div>` : ''}
      </nav>
      <div class="pv-mount"></div>
      ${pl || nl ? `<nav class="pv-pager" aria-label="Previous and next">${pl ? `<a class="pv-pg prev" href="${JB.probHref(prev)}"><small>${JB.icon('back')} Previous</small><span>${esc(pl.title)}</span></a>` : '<span></span>'}${nl ? `<a class="pv-pg next" href="${JB.probHref(next)}"><small>Next ${JB.icon('next')}</small><span>${esc(nl.title)}</span></a>` : ''}</nav>` : ''}
    </div>
    <div class="pv-nextbar" hidden><button type="button" class="pv-nb"><span class="pv-nb-ic"></span><span class="pv-nb-t"></span></button></div>`;
    JB.shell.title(l.title);
    const bar = el.querySelector('.pv-nextbar'), nb = el.querySelector('.pv-nb');
    let action = null;
    nb.addEventListener('click', () => { if (action && action.fn) action.fn(); });
    const ctrl = await mount(el.querySelector('.pv-mount'), id, {
      mode: 'page',
      onNext: next ? () => JB.go(JB.probHref(next)) : null,
      onStage: (a) => {
        action = a;
        if (!a) { bar.hidden = true; return; }
        bar.hidden = false;
        nb.classList.toggle('quiet', !!a.quiet);
        nb.querySelector('.pv-nb-ic').innerHTML = JB.icon(a.icon || 'next');
        nb.querySelector('.pv-nb-t').textContent = a.label;
      },
    });
    const off = JB.on('beforeroute', () => { off(); ctrl.destroy(); });
    JB.key('ArrowRight', () => { if (ctrl.canStep()) ctrl.step(); else if (next) JB.go(JB.probHref(next)); }, 'Next step, then next problem');
    JB.key('ArrowLeft', () => { if (prev) JB.go(JB.probHref(prev)); }, 'Previous problem');
  });

  /* ------------------------------------------------------------ #bank problem bank */
  const DEF_F = { q: '', area: [], kind: [], comp: [], diff: [], status: [], flags: [], y0: null, y1: null, tech: '', ch: '', sort: 'book' };
  const getF = () => Object.assign({}, DEF_F, JB.store.get('bankFilters', {}) || {});
  JB.bank = {
    open(patch) { JB.store.set('bankFilters', Object.assign({}, DEF_F, patch || {})); JB.go('bank'); },
  };
  let HAY = null, hayFull = false;
  function buildHay(search) {
    HAY = {};
    for (const l of JB.book.meta.problems) {
      const tl = (l.tech || []).map((t) => (techL(t) || {}).title || '').join(' ');
      HAY[l.id] = plain([l.title, cleanSrc(l.src), l.summary, l.techText, l.id, JB.KIND_LABEL[l.kind], l.comp, tl, search ? search[l.id] : ''].join(' '));
    }
    hayFull = !!search;
  }
  let TECHCOUNT = null;
  const techCount = () => { if (!TECHCOUNT) { TECHCOUNT = {}; for (const l of JB.book.meta.problems) for (const t of l.tech || []) TECHCOUNT[t] = (TECHCOUNT[t] || 0) + 1; } return TECHCOUNT; };

  function matcher(f, skip) {
    const toks = tokens(f.q);
    const all = JB.progress.all();
    return (l) => {
      if (skip !== 'area' && f.area.length && !f.area.includes(l.area || '-')) return false;
      if (skip !== 'kind' && f.kind.length && !f.kind.includes(l.kind)) return false;
      if (skip !== 'comp' && f.comp.length && !f.comp.includes(l.comp)) return false;
      if (skip !== 'diff' && f.diff.length && !f.diff.includes(String(l.diff || 0))) return false;
      if (skip !== 'year' && (f.y0 || f.y1)) { if (!l.year) return false; if (f.y0 && l.year < f.y0) return false; if (f.y1 && l.year > f.y1) return false; }
      if (skip !== 'tech' && f.tech && !(l.tech || []).includes(f.tech)) return false;
      if (skip !== 'ch' && f.ch && l.ch !== f.ch && !(l.topics || []).includes(f.ch)) return false;
      if (skip !== 'flags' && f.flags.length && !(l.flags || []).some((x) => f.flags.includes(x))) return false;
      if (skip !== 'status' && f.status.length) {
        const r = all[l.id] || {};
        const st = r.status || 'new';
        if (!f.status.some((s) => (s === 'bm' ? !!r.bm : s === st))) return false;
      }
      if (toks.length) { const h = HAY[l.id] || ''; for (const t of toks) if (!h.includes(t)) return false; }
      return true;
    };
  }
  function sortList(arr, how) {
    const o = order();
    const by = {
      book: (a, b) => o[a.id] - o[b.id],
      easy: (a, b) => (a.diff || 9) - (b.diff || 9) || o[a.id] - o[b.id],
      hard: (a, b) => (b.diff || 0) - (a.diff || 0) || o[a.id] - o[b.id],
      new: (a, b) => (b.year || 0) - (a.year || 0) || o[a.id] - o[b.id],
      old: (a, b) => (a.year || 9999) - (b.year || 9999) || o[a.id] - o[b.id],
    }[how] || ((a, b) => o[a.id] - o[b.id]);
    return arr.slice().sort(by);
  }

  let exportFn = null;
  JB.on('beforeroute', () => {
    document.body.classList.remove('bank-sheet-open');
    if (exportFn) { window.removeEventListener('claude:export', exportFn); exportFn = null; }
  });

  JB.route('bank', async (el) => {
    const meta = JB.book.meta;
    const P = meta.problems;
    let f = getF();
    if (!HAY) buildHay(JB.data.search || null);
    else if (!hayFull && JB.data.search) buildHay(JB.data.search);
    const comps = Object.entries(P.reduce((m, l) => ((m[l.comp] = (m[l.comp] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter(Boolean);
    const years = Array.from(new Set(P.map((l) => l.year).filter(Boolean))).sort((a, b) => a - b);
    const chs = meta.chapters.filter((c) => isCh(c.id) && P.some((l) => l.ch === c.id || (l.topics || []).includes(c.id)));
    const FACETS = [
      { k: 'area', t: 'Area', opts: ['A', 'C', 'G', 'N'].map((a) => ({ v: a, t: JB.AREAS[a], badge: a })) },
      { k: 'status', t: 'Your status', opts: ['new', 'solved', 'stuck', 'revisit', 'bm'].map((s) => ({ v: s, t: STATUS_LABEL[s] })) },
      { k: 'kind', t: 'Kind', opts: ['practice', 'example', 'paper', 'shortlist', 'mock'].map((k) => ({ v: k, t: { practice: 'Practice', example: 'Worked examples', paper: 'JBMO papers', shortlist: 'Shortlists', mock: 'Mock exams' }[k] })) },
      { k: 'comp', t: 'Source', opts: comps.map((c) => ({ v: c, t: c })) },
      { k: 'diff', t: 'Difficulty', opts: ['1', '2', '3', '4', '5', '0'].map((d) => ({ v: d, t: d === '0' ? 'Unrated' : d, dots: +d })) },
      { k: 'flags', t: 'Honesty markers', opts: Object.keys(JB.FLAG_INFO).map((x) => ({ v: x, t: JB.FLAG_INFO[x].label, title: JB.FLAG_INFO[x].title })) },
    ];
    const chipHtml = (fc) => fc.opts.map((o) => `<button type="button" class="chip bf-chip" data-f="${fc.k}" data-v="${esc(o.v)}" aria-pressed="false" ${o.title ? `title="${esc(o.title)}"` : ''}>${o.badge ? JB.areaBadge(o.badge) : ''}${o.dots ? JB.diffDots(o.dots) : ''}<span>${esc(o.dots ? '' : o.t)}</span><em class="bf-n"></em></button>`).join('');
    const yearOpts = (sel) => `<option value="">Any</option>` + years.map((y) => `<option value="${y}" ${sel === y ? 'selected' : ''}>${y}</option>`).join('');
    const chOpts = `<option value="">All chapters</option>` + meta.parts.map((pt) => { const cs = chs.filter((c) => pt.chapters.includes(c.id)); return cs.length ? `<optgroup label="${esc(pt.title)}">${cs.map((c) => `<option value="${c.id}">${c.num} · ${esc(c.title)}</option>`).join('')}</optgroup>` : ''; }).join('');

    el.innerHTML = `<div class="page bank">
      <header class="page-head bank-head"><div class="eyebrow">Train</div><h1>Problem bank</h1><p>All ${fmtN(P.length)} problems of the book in one place: practice sets, worked examples, every JBMO paper, the Shortlists and the mocks.</p></header>
      <div class="bank-bar">
        <label class="bank-search">${JB.icon('search')}<input type="search" id="bank-q" placeholder="Search statements, sources, ideas…" value="${esc(f.q)}" aria-label="Search problems" autocomplete="off"></label>
        <button type="button" class="btn bank-fbtn" data-act="sheet" aria-controls="bank-filters" aria-expanded="false">${JB.icon('list')} Filters <span class="bank-fn"></span></button>
        <label class="bank-sort"><span class="sr">Sort</span><select id="bank-sort"><option value="book">Book order</option><option value="easy">Easiest first</option><option value="hard">Hardest first</option><option value="new">Newest first</option><option value="old">Oldest first</option></select></label>
      </div>
      <div class="bank-active" aria-live="polite"></div>
      <div class="bank-layout">
        <div class="bank-scrim" data-act="close"></div>
        <aside class="bank-filters" id="bank-filters" aria-label="Filters">
          <div class="bf-head"><h2>Filters</h2><button type="button" class="btn btn-ghost btn-sm" data-act="reset">Reset</button><button type="button" class="btn btn-ghost btn-icon bf-close" data-act="close" aria-label="Close filters">${JB.icon('close')}</button></div>
          <div class="bf-body">
            ${FACETS.slice(0, 3).map((fc) => `<fieldset class="bf-g"><legend>${fc.t}</legend><div class="chips">${chipHtml(fc)}</div></fieldset>`).join('')}
            <fieldset class="bf-g"><legend>Technique</legend>
              <div class="bf-tech"><button type="button" class="bf-techbtn" data-act="techopen" aria-expanded="false"><span class="bf-techv">Any technique</span>${JB.icon('next')}</button>
              <div class="bf-techpanel" hidden><input type="search" class="bf-techq" placeholder="Search 237 techniques" aria-label="Search techniques" autocomplete="off"><div class="bf-techlist" role="listbox" aria-label="Techniques"></div></div></div>
            </fieldset>
            <fieldset class="bf-g"><legend>Chapter</legend><select id="bf-ch" aria-label="Chapter">${chOpts}</select></fieldset>
            ${FACETS.slice(3, 5).map((fc) => `<fieldset class="bf-g"><legend>${fc.t}</legend><div class="chips">${chipHtml(fc)}</div></fieldset>`).join('')}
            <fieldset class="bf-g"><legend>Year</legend><div class="bf-years"><label><span class="xs muted">From</span><select id="bf-y0">${yearOpts(f.y0)}</select></label><label><span class="xs muted">To</span><select id="bf-y1">${yearOpts(f.y1)}</select></label></div></fieldset>
            ${FACETS.slice(5).map((fc) => `<fieldset class="bf-g"><legend>${fc.t}</legend><div class="chips">${chipHtml(fc)}</div></fieldset>`).join('')}
          </div>
          <div class="bf-foot"><button type="button" class="btn btn-primary btn-lg bf-show" data-act="close">Show problems</button></div>
        </aside>
        <section class="bank-main" aria-label="Results">
          <div class="bank-count" aria-live="polite"></div>
          <div id="bank-list" class="bank-list"></div>
          <div class="bank-more-wrap"><button type="button" class="btn bank-more" data-act="more" hidden>Show more</button></div>
        </section>
      </div>
    </div>`;
    JB.shell.title('Problem bank');
    const $ = (s) => el.querySelector(s);
    $('#bank-sort').value = f.sort;
    $('#bf-ch').value = f.ch;
    const listEl = $('#bank-list');
    let rows = [], shown = 0;
    const PAGE = 40;

    function save() { JB.store.set('bankFilters', f); }
    function activeCount() { return ['area', 'kind', 'comp', 'diff', 'status', 'flags'].reduce((n, k) => n + f[k].length, 0) + (f.y0 || f.y1 ? 1 : 0) + (f.tech ? 1 : 0) + (f.ch ? 1 : 0); }
    function extra(l) {
      const bits = [];
      if (l.kind !== 'paper' && l.kind !== 'mock') bits.push(JB.KIND_LABEL[l.kind]);
      const home = l.exam || l.kind === 'shortlist' ? (l.topics || [])[0] : l.ch;
      if (isCh(home) && JB.chapter(home)) bits.push('Ch ' + JB.chapter(home).num + ' · ' + JB.chapter(home).title);
      const t = (l.tech || [])[0] && techL(l.tech[0]);
      const sum = l.summary ? `<div class="pcard-sum">${mathify(l.summary)}</div>` : t ? `<div class="pcard-sum pcard-tech">${JB.icon('compass')} ${esc(t.title)}</div>` : '';
      return `<div class="pcard-x">${esc(bits.join(' · '))}</div>${sum}`;
    }
    function renderMore() {
      const chunk = rows.slice(shown, shown + PAGE);
      const frag = document.createElement('div');
      frag.innerHTML = chunk.map((l) => JB.ui.probCard(lightClean(l), extra(l))).join('');
      const nodes = Array.from(frag.children);
      nodes.forEach((n, k) => { n.style.setProperty('--d', Math.min(k, 12) * 18 + 'ms'); listEl.appendChild(n); });
      JB.typeset(listEl);
      shown += chunk.length;
      const more = $('.bank-more');
      more.hidden = shown >= rows.length;
      more.textContent = `Show ${Math.min(PAGE, rows.length - shown)} more · ${fmtN(rows.length - shown)} left`;
    }
    function apply(keepScroll) {
      const m = matcher(f);
      rows = sortList(P.filter(m), f.sort);
      shown = 0; listEl.innerHTML = '';
      if (!rows.length) listEl.innerHTML = `<div class="empty bank-empty"><h3>No problems match</h3><p>Loosen a filter, or <button type="button" class="linklike" data-act="reset">reset them all</button>.</p></div>`;
      else renderMore();
      const n = rows.length;
      $('.bank-count').innerHTML = `<b>${fmtN(n)}</b> ${n === 1 ? 'problem' : 'problems'}${n !== P.length ? ` <span class="faint">of ${fmtN(P.length)}</span>` : ''}${f.q && !hayFull ? ' <span class="faint">· loading statements…</span>' : ''}`;
      $('.bf-show').textContent = n ? `Show ${fmtN(n)} ${n === 1 ? 'problem' : 'problems'}` : 'No problems match';
      const ac = activeCount();
      $('.bank-fn').textContent = ac ? String(ac) : '';
      $('.bank-fbtn').classList.toggle('has', !!ac);
      facetCounts();
      renderActive();
      JB.problemList.set(rows.map((r) => r.id), 'Problem bank', '#bank');
      if (!keepScroll) save();
    }
    function facetCounts() {
      for (const fc of FACETS) {
        const m = matcher(f, fc.k);
        const sub = P.filter(m);
        const all = JB.progress.all();
        el.querySelectorAll(`.bf-chip[data-f="${fc.k}"]`).forEach((b) => {
          const v = b.dataset.v;
          let n;
          if (fc.k === 'status') n = sub.filter((l) => { const r = all[l.id] || {}; return v === 'bm' ? !!r.bm : (r.status || 'new') === v; }).length;
          else if (fc.k === 'diff') n = sub.filter((l) => String(l.diff || 0) === v).length;
          else if (fc.k === 'flags') n = sub.filter((l) => (l.flags || []).includes(v)).length;
          else n = sub.filter((l) => l[fc.k] === v).length;
          const on = f[fc.k].includes(v);
          b.querySelector('.bf-n').textContent = n;
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
          b.classList.toggle('zero', !n && !on);
        });
      }
      const tv = $('.bf-techv'); const t = f.tech && techL(f.tech);
      tv.textContent = t ? t.num + ' · ' + t.title : 'Any technique';
      $('.bf-techbtn').classList.toggle('on', !!t);
    }
    function renderActive() {
      const chips = [];
      for (const fc of FACETS) for (const v of f[fc.k]) { const o = fc.opts.find((x) => x.v === v); chips.push({ k: fc.k, v, t: fc.k === 'diff' ? (v === '0' ? 'Unrated' : 'Difficulty ' + v) : o ? o.t : v }); }
      if (f.tech) { const t = techL(f.tech); chips.push({ k: 'tech', v: f.tech, t: t ? t.title : f.tech }); }
      if (f.ch) chips.push({ k: 'ch', v: f.ch, t: 'Ch ' + chShort(f.ch) });
      if (f.y0 || f.y1) chips.push({ k: 'year', v: '', t: (f.y0 || '…') + '–' + (f.y1 || '…') });
      $('.bank-active').innerHTML = chips.length ? `<div class="chips">${chips.map((c) => `<button type="button" class="chip on bank-ac" data-rk="${c.k}" data-rv="${esc(c.v)}" aria-label="Remove filter ${esc(c.t)}"><span>${esc(c.t)}</span>${JB.icon('close')}</button>`).join('')}<button type="button" class="chip bank-clear" data-act="reset">Clear all</button></div>` : '';
    }
    function techList() {
      const box = $('.bf-techlist');
      const qq = tokens($('.bf-techq').value);
      const tc = techCount();
      const techs = meta.techniques.filter((t) => tc[t.id]);
      let h = `<button type="button" class="bf-ti ${!f.tech ? 'on' : ''}" data-tech="">Any technique</button>`;
      let lastCh = '';
      for (const t of techs) {
        const hay = (t.num + ' ' + t.title + ' ' + chTitle(t.ch)).toLowerCase();
        if (qq.length && !qq.every((w) => hay.includes(w))) continue;
        if (t.ch !== lastCh) { lastCh = t.ch; h += `<div class="bf-tg">${esc(chShort(t.ch))}</div>`; }
        h += `<button type="button" class="bf-ti ${f.tech === t.id ? 'on' : ''}" data-tech="${esc(t.id)}" role="option" aria-selected="${f.tech === t.id}"><span class="bf-tn">${esc(t.num)}</span><span class="bf-tt">${esc(t.title)}</span><em>${tc[t.id]}</em></button>`;
      }
      box.innerHTML = h;
    }
    function openSheet(on) {
      el.querySelector('.bank').classList.toggle('sheet-on', on);
      document.body.classList.toggle('bank-sheet-open', on && innerWidth < 900);
      $('.bank-fbtn').setAttribute('aria-expanded', String(on));
      if (on) setTimeout(() => { const c = $('.bf-close'); if (c && innerWidth < 900) c.focus(); }, 50);
    }

    let qT = null;
    $('#bank-q').addEventListener('input', (e) => {
      clearTimeout(qT);
      qT = setTimeout(async () => {
        f.q = e.target.value;
        apply();
        if (f.q.trim() && !hayFull) {
          try { const s = await JB.load('search'); buildHay(s); if (el.isConnected) apply(); } catch (err) { /* metadata search still works */ }
        }
      }, 160);
    });
    $('#bank-sort').addEventListener('change', (e) => { f.sort = e.target.value; apply(); });
    $('#bf-ch').addEventListener('change', (e) => { f.ch = e.target.value; apply(); });
    $('#bf-y0').addEventListener('change', (e) => { f.y0 = +e.target.value || null; apply(); });
    $('#bf-y1').addEventListener('change', (e) => { f.y1 = +e.target.value || null; apply(); });
    $('.bf-techq').addEventListener('input', techList);
    el.addEventListener('click', (e) => {
      const chip = e.target.closest('.bf-chip');
      if (chip) { const k = chip.dataset.f, v = chip.dataset.v; f[k] = f[k].includes(v) ? f[k].filter((x) => x !== v) : f[k].concat(v); JB.fx.tap(); apply(); return; }
      const ti = e.target.closest('.bf-ti');
      if (ti) { f.tech = ti.dataset.tech; $('.bf-techpanel').hidden = true; $('.bf-techbtn').setAttribute('aria-expanded', 'false'); apply(); return; }
      const ac = e.target.closest('.bank-ac');
      if (ac) {
        const k = ac.dataset.rk, v = ac.dataset.rv;
        if (k === 'tech') f.tech = ''; else if (k === 'ch') { f.ch = ''; $('#bf-ch').value = ''; } else if (k === 'year') { f.y0 = f.y1 = null; $('#bf-y0').value = ''; $('#bf-y1').value = ''; } else f[k] = f[k].filter((x) => x !== v);
        apply(); return;
      }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'sheet') openSheet(!el.querySelector('.bank').classList.contains('sheet-on'));
      else if (act === 'close') openSheet(false);
      else if (act === 'more') renderMore();
      else if (act === 'reset') { f = Object.assign({}, DEF_F, { sort: f.sort }); $('#bank-q').value = ''; $('#bf-ch').value = ''; $('#bf-y0').value = ''; $('#bf-y1').value = ''; apply(); }
      else if (act === 'techopen') { const pn = $('.bf-techpanel'); pn.hidden = !pn.hidden; b.setAttribute('aria-expanded', String(!pn.hidden)); if (!pn.hidden) { techList(); $('.bf-techq').focus({ preventScroll: true }); } }
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.querySelector('.bank').classList.contains('sheet-on')) { e.stopPropagation(); openSheet(false); $('.bank-fbtn').focus(); } });
    const more = $('.bank-more');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((en) => { if (en[0].isIntersecting && !more.hidden && el.isConnected) renderMore(); }, { rootMargin: '400px 0px' });
      io.observe(more);
      const off = JB.on('beforeroute', () => { off(); io.disconnect(); });
    }
    exportFn = (e) => {
      try {
        e.detail.setRows('#bank-list', rows.map((l) => ({ id: l.id, title: l.title, area: l.area ? JB.AREAS[l.area] : '', kind: JB.KIND_LABEL[l.kind] || l.kind, source: cleanSrc(l.src), year: l.year || '', difficulty: l.diff || '', technique: ((l.tech || [])[0] && (techL(l.tech[0]) || {}).title) || '', status: JB.progress.status(l.id), flags: (l.flags || []).join(' ') })));
      } catch (err) { /* export host not ready */ }
    };
    window.addEventListener('claude:export', exportFn);
    JB.key('f', () => $('#bank-q').focus(), 'Search the bank');
    apply(true);
    if (f.q.trim() && !hayFull) JB.load('search').then((s) => { buildHay(s); if (el.isConnected) apply(true); }).catch(() => {});
  });

  /* ------------------------------------------------------------ #train hub */
  JB.route('train', async (el) => {
    const meta = JB.book.meta, P = meta.problems;
    const all = JB.progress.all();
    const due = (JB.srs && JB.srs.due ? JB.srs.due() : []).length;
    const last = JB.store.get('lastProblem', null);
    const lastL = last && JB.light(last.id);
    let start = null;
    if (!lastL) {
      try {
        const w = JB.plan.weekData(JB.plan.week());
        const ch = w && w.items && w.items[0] && w.items[0].ch;
        start = P.find((l) => l.ch === ch && l.kind === 'practice' && (all[l.id] || {}).status !== 'solved') || null;
      } catch (e) { start = null; }
      if (!start) start = P.find((l) => l.kind === 'practice' && (all[l.id] || {}).status !== 'solved') || null;
    }
    const cnt = { solved: 0, stuck: 0, revisit: 0, bm: 0 };
    for (const r of Object.values(all)) { if (cnt[r.status] != null) cnt[r.status]++; if (r.bm) cnt.bm++; }
    const areas = ['A', 'C', 'G', 'N'].map((a) => { const ps = P.filter((l) => l.area === a); const s = ps.filter((l) => (all[l.id] || {}).status === 'solved').length; return { a, n: ps.length, s }; });
    const nMock = meta.exams.filter((e) => e.kind === 'mock').length, nPaper = meta.exams.filter((e) => e.kind === 'paper').length;
    const entries = [
      { href: '#bank', icon: 'list', t: 'Problem bank', s: fmtN(P.length) + ' problems, every filter you need' },
      { href: '#tech', icon: 'compass', t: 'Technique finder', s: 'Describe what you see; get the tool' },
      { href: '#mocks', icon: 'exam', t: 'Mock exams', s: nMock + ' full papers under real time' },
      { href: '#papers', icon: 'clock', t: 'Past papers', s: 'JBMO ' + (meta.exams.find((e) => e.kind === 'paper') || {}).num + '–' + Math.max.apply(null, meta.exams.filter((e) => e.kind === 'paper').map((e) => e.num)) + ' · ' + nPaper + ' papers' },
      { href: '#cards', icon: 'cards', t: 'Flashcards', s: 'Theorems and techniques, spaced' },
      { href: '#quiz', icon: 'target', t: 'Which technique?', s: 'Read a problem, name the tool' },
      { href: '#puzzles', icon: 'puzzle', t: 'Proof puzzles', s: 'Order the steps, find the gap' },
    ];
    const contL = lastL || start;
    el.innerHTML = `<div class="page train">
      <header class="page-head"><div class="eyebrow">Train</div><h1>Where the points are made</h1><p>One problem, honestly attempted, is worth more than ten solutions read.</p><span class="ar" lang="ar" dir="rtl">قليلٌ دائمٌ خيرٌ من كثيرٍ منقطع</span></header>
      <div class="train-top">
        ${contL ? `<section class="card train-cont"><div class="eyebrow">${lastL ? 'Continue where you left off' : 'A good place to start'}</div>${JB.ui.probCard(lightClean(contL), `<div class="pcard-x">${esc(JB.KIND_LABEL[contL.kind] || '')}${isCh(contL.ch) && JB.chapter(contL.ch) ? ' · ' + esc(chShort(contL.ch)) : ''}</div>`)}<a class="btn btn-primary" href="${JB.probHref(contL.id)}">${JB.icon('play')} ${lastL ? 'Continue' : 'Start'}</a></section>` : ''}
        <a class="card card-link train-due ${due ? 'has' : ''}" href="#review"><div class="train-due-n">${due}</div><div><b>${due === 1 ? 'review due' : 'reviews due'}</b><p class="small muted">${due ? 'Problems from your error log, back at the right moment.' : 'Nothing due. Problems you mark stuck come back here.'}</p></div>${JB.icon('next')}</a>
      </div>
      <section class="section"><h2>Ways to train</h2><div class="train-grid">${entries.map((x) => `<a class="train-tile" href="${x.href}">${JB.icon(x.icon)}<span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span></a>`).join('')}</div></section>
      <section class="section"><h2>Your progress by area</h2><div class="train-areas">${areas.map((x) => `<button type="button" class="train-area" data-area="${x.a}" style="--ac:var(--topic-${x.a})"><span class="train-ring">${JB.ui.ring(x.n ? x.s / x.n : 0, 64, 5)}<span class="train-ring-l">${JB.areaBadge(x.a)}</span></span><span><b>${JB.AREAS[x.a]}</b><small>${x.s} of ${x.n} solved</small></span></button>`).join('')}</div></section>
      <section class="section"><h2>Your lists</h2><div class="train-lists">
        ${[['bm', 'Bookmarked', 'bookmark'], ['stuck', 'Stuck', 'close'], ['revisit', 'To revisit', 'refresh'], ['solved', 'Solved', 'check']].map(([k, t, ic]) => `<button type="button" class="train-list" data-status="${k}">${JB.icon(ic)}<span>${t}</span><b>${cnt[k]}</b></button>`).join('')}
      </div></section>
    </div>`;
    JB.shell.title('Train');
    el.addEventListener('click', (e) => {
      const a = e.target.closest('.train-area'); if (a) { JB.bank.open({ area: [a.dataset.area] }); return; }
      const s = e.target.closest('.train-list'); if (s) JB.bank.open({ status: [s.dataset.status] });
    });
    JB.typeset(el);
  });

  /* ------------------------------------------------------------ #tech technique finder */
  let TECH_IDX = null;
  async function techIndex() {
    if (TECH_IDX) return TECH_IDX;
    const d = await JB.load('tech');
    const techs = d.techniques.map((t) => ({ t, hay: plain([t.num, t.title, t.lookfor, t.desc, t.works, chTitle(t.ch)].join(' ')), title: plain(t.title + ' ' + t.lookfor) }));
    const sigs = (d.signals || []).filter((s) => !/If you see/.test(s.if) && !/^try/.test(plain(s.try))).map((s) => ({ s, hay: plain(s.if + ' ' + s.try), ifp: plain(s.if) }));
    TECH_IDX = { techs, sigs, byId: Object.fromEntries(d.techniques.map((t) => [t.id, t])) };
    return TECH_IDX;
  }
  function score(toks, hay, strong) {
    let s = 0, hit = 0;
    for (const w of toks) { if (hay.includes(w)) { hit++; s += 1 + (strong && strong.includes(w) ? 1.5 : 0) + (w.length > 5 ? 0.5 : 0); } }
    return hit && hit >= Math.ceil(toks.length / 2) ? s * (hit / toks.length) : 0;
  }
  const EXAMPLES = ['abc = 1', 'sum of fractions', 'find all functions', 'four points on a circle', 'a prime p', 'two players take turns', 'colour the board', 'x^2 + y^2', 'divisible by', 'tangent to the circle', 'largest possible', 'recurrence'];

  JB.route('tech', async (el) => {
    el.innerHTML = '<div class="loading" role="status"><span></span></div>';
    const X = await techIndex();
    const st = JB.store.get('techFinder', { q: '', area: '', tab: 'sig' }) || {};
    let q = st.q || '', area = st.area || '', tab = st.tab || 'sig', limit = 40;
    el.innerHTML = `<div class="page tf">
      <header class="page-head"><div class="eyebrow">Train</div><h1>Technique finder</h1><p>Describe what you see in the problem. The answers come from the “when do I use this?” tables at the end of each chapter, and from the ${X.techs.length} technique boxes.</p></header>
      <div class="tf-search"><label class="bank-search tf-q">${JB.icon('search')}<input type="search" id="tf-q" placeholder="I see a product condition abc = 1…" value="${esc(q)}" aria-label="Describe what you see" autocomplete="off"></label>
      <div class="tf-ex chips" aria-label="Examples">${EXAMPLES.map((x) => `<button type="button" class="chip tf-exb" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>
      <div class="tf-ctl">${JB.ui.seg('tfarea', [{ value: '', label: 'All' }, { value: 'A', label: 'Algebra' }, { value: 'C', label: 'Combinatorics' }, { value: 'G', label: 'Geometry' }, { value: 'N', label: 'Number theory' }], area)}
      <div class="seg tf-tabs" role="tablist"><button type="button" role="tab" data-tab="sig">If you see…<em class="tf-n1"></em></button><button type="button" role="tab" data-tab="cards">Techniques<em class="tf-n2"></em></button></div></div>
      <div class="tf-res" aria-live="polite"></div>
    </div>`;
    JB.shell.title('Technique finder');
    const res = el.querySelector('.tf-res');
    const areaOf = (ch) => (JB.chapter(ch) || {}).area || '';
    function sigRow(x, showCh) { return `<div class="tf-row">${showCh ? `<a class="tf-rch" href="${chHash(x.s.ch)}">${JB.areaBadge(areaOf(x.s.ch))} Ch ${esc(chNum(x.s.ch).replace(/^0/, ''))}</a>` : ''}<div class="tf-if prose">${x.s.if}</div><div class="tf-arrow" aria-hidden="true">${JB.icon('next')}</div><div class="tf-try prose">${x.s.try}</div></div>`; }
    function card(t) {
      const n = (t.problems || []).filter((x) => JB.light(x)).length;
      return `<a class="tf-card" href="${techHref(t.id)}" style="--ac:var(--topic-${areaOf(t.ch) || 'A'})"><div class="tf-cn">${JB.areaBadge(areaOf(t.ch))}<span>Technique ${esc(t.num)} · ${esc(chTitle(t.ch))}</span></div><h3>${t.titleHtml || esc(t.title)}</h3>${t.lookfor ? `<div class="tf-cl prose"><span class="lbl lbl-lookfor">Look for</span> ${t.lookfor}</div>` : ''}<div class="tf-cwf">${t.works ? `<div class="prose"><span class="lbl lbl-works">Works</span> ${t.works}</div>` : ''}${t.fails ? `<div class="prose"><span class="lbl lbl-fails">Fails</span> ${t.fails}</div>` : ''}</div><div class="tf-cf"><span>${n} ${n === 1 ? 'problem' : 'problems'}</span>${t.drill ? `<span>${JB.icon('target')} drill inside</span>` : ''}</div></a>`;
    }
    function render() {
      JB.store.set('techFinder', { q, area, tab });
      const toks = tokens(q);
      let sigs = X.sigs.filter((x) => !area || areaOf(x.s.ch) === area);
      let techs = X.techs.filter((x) => !area || areaOf(x.t.ch) === area);
      if (toks.length) {
        sigs = sigs.map((x) => ({ x, sc: score(toks, x.hay, x.ifp) })).filter((y) => y.sc > 0).sort((a, b) => b.sc - a.sc).map((y) => y.x);
        techs = techs.map((x) => ({ x, sc: score(toks, x.hay, x.title) })).filter((y) => y.sc > 0).sort((a, b) => b.sc - a.sc).map((y) => y.x);
      }
      el.querySelector('.tf-n1').textContent = sigs.length;
      el.querySelector('.tf-n2').textContent = techs.length;
      el.querySelectorAll('.tf-tabs button').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      let h = '';
      if (tab === 'sig') {
        if (!sigs.length) h = `<div class="empty"><h3>Nothing matches yet</h3><p>Try fewer words, or the name of an object: “circle”, “prime”, “board”, “fractions”.</p></div>`;
        else if (toks.length) h = `<div class="tf-sigs">${sigs.slice(0, limit).map((x) => sigRow(x, true)).join('')}</div>`;
        else {
          const groups = [];
          for (const x of sigs) { let g = groups.find((y) => y.ch === x.s.ch); if (!g) groups.push((g = { ch: x.s.ch, rows: [] })); g.rows.push(x); }
          h = groups.map((g) => `<section class="tf-group"><h3><a href="${chHash(g.ch)}">${JB.areaBadge(areaOf(g.ch))} ${esc(chShort(g.ch))}</a></h3><div class="tf-sigs">${g.rows.map((x) => sigRow(x, false)).join('')}</div></section>`).join('');
        }
        if (toks.length && sigs.length > limit) h += `<div class="bank-more-wrap"><button type="button" class="btn" data-act="more">Show more</button></div>`;
        if (toks.length && sigs.length) h = `<p class="small muted tf-hint">Best matches first. Tap a chapter to read its toolbox.</p>` + h;
      } else {
        if (!techs.length) h = `<div class="empty"><h3>No technique matches</h3><p>Try a different word.</p></div>`;
        else h = `<div class="tf-cards">${techs.slice(0, limit).map((x) => card(x.t)).join('')}</div>` + (techs.length > limit ? `<div class="bank-more-wrap"><button type="button" class="btn" data-act="more">Show more · ${techs.length - limit} left</button></div>` : '');
      }
      res.innerHTML = h;
      JB.typeset(res);
    }
    let t = null;
    el.querySelector('#tf-q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value; limit = 40; render(); }, 140); });
    JB.ui.bindSeg(el, 'tfarea', (v) => { area = v; limit = 40; render(); });
    el.addEventListener('click', (e) => {
      const ex = e.target.closest('.tf-exb'); if (ex) { q = ex.dataset.q; el.querySelector('#tf-q').value = q; limit = 40; render(); return; }
      const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; limit = 40; render(); return; }
      const m = e.target.closest('[data-act="more"]'); if (m) { limit += 60; render(); }
    });
    JB.key('f', () => el.querySelector('#tf-q').focus(), 'Search techniques');
    render();
  });

  /* ------------------------------------------------------------ #t-<id> technique page */
  JB.route('t-', async (el, param) => {
    const X = await techIndex();
    const id = param.includes('--') ? JB.hashToId(param) : 'tech:' + param;
    const t = X.byId[id];
    if (!t) { el.innerHTML = `<div class="page"><div class="empty"><h2>Technique not found</h2><p><a class="btn" href="#tech">Open the technique finder</a></p></div></div>`; return; }
    const area = (JB.chapter(t.ch) || {}).area || '';
    const ids = (t.problems || []).filter((x) => JB.light(x));
    const ex = ids.filter((x) => JB.light(x).kind === 'example'), rest = ids.filter((x) => JB.light(x).kind !== 'example');
    const solved = ids.filter((x) => JB.progress.status(x) === 'solved').length;
    let drill = '';
    if (t.drill) {
      const m = String(t.drill).match(/^([\s\S]*?)(Answers?:)([\s\S]*)$/);
      drill = m ? `${m[1]}${/<\/p>\s*$/.test(m[1]) ? '' : '</p>'}<details class="t-ans"><summary>${JB.icon('eye')} Show the answers</summary><div><p><span class="lbl lbl-answer">${m[2]}</span>${m[3]}</div></details>` : t.drill;
    }
    const sib = X.techs.map((x) => x.t).filter((x) => x.ch === t.ch);
    const si = sib.indexOf(t), prev = sib[si - 1], next = sib[si + 1];
    el.innerHTML = `<div class="page page-read tp" style="--ac:var(--topic-${area || 'A'})">
      <a class="backlink" href="#tech">${JB.icon('back')} Technique finder</a>
      <header class="page-head"><div class="eyebrow">${JB.areaBadge(area)} Technique ${esc(t.num)} · <a href="${chHash(t.ch)}">${esc(chShort(t.ch))}</a></div><h1>${t.titleHtml || esc(t.title)}</h1></header>
      <div class="box box-technique tp-box"><div class="bt"><span class="bk">Technique ${esc(t.num)}</span>${t.subsec ? `<span class="bn">${esc(t.subsec)}</span>` : ''}</div><div class="bb prose">${t.desc || ''}</div></div>
      <div class="tp-grid">
        ${t.lookfor ? `<section class="tp-part tp-look"><h2>${JB.icon('eye')} Look for</h2><div class="prose">${t.lookfor}</div></section>` : ''}
        ${t.works ? `<section class="tp-part tp-works"><h2>${JB.icon('check')} When it works</h2><div class="prose">${t.works}</div></section>` : ''}
        ${t.fails ? `<section class="tp-part tp-fails"><h2>${JB.icon('close')} When it fails</h2><div class="prose">${t.fails}</div></section>` : ''}
      </div>
      ${drill ? `<section class="tp-drill box box-hintbox"><div class="bt"><span class="bk">Drill</span><span class="bn">Two minutes, pen on paper</span></div><div class="bb prose">${drill}</div></section>` : ''}
      <div class="tp-act row">
        ${ids.length ? `<button type="button" class="btn btn-primary" data-act="practise">${JB.icon('target')} Practise this technique</button>` : ''}
        <a class="btn" href="${chHash(t.ch, t.anchor)}">${JB.icon('read')} Read it in the chapter</a>
      </div>
      ${ids.length ? `<section class="section"><div class="row-between"><h2>Problems that use it</h2><span class="small muted">${solved} of ${ids.length} solved</span></div>
        ${ex.length ? `<h3 class="tp-sub">Worked examples</h3><div class="tp-list">${ex.map((x) => JB.ui.probCard(lightClean(JB.light(x)))).join('')}</div>` : ''}
        ${rest.length ? `<h3 class="tp-sub">To solve</h3><div class="tp-list">${rest.map((x) => { const l = JB.light(x); return JB.ui.probCard(lightClean(l), `<div class="pcard-x">${esc(JB.KIND_LABEL[l.kind] || '')}</div>`); }).join('')}</div>` : ''}
      </section>` : `<p class="muted">The book has no tagged problems for this technique yet; its chapter's practice set uses it alongside others.</p>`}
      <nav class="pv-pager tp-pager">${prev ? `<a class="pv-pg prev" href="${techHref(prev.id)}"><small>${JB.icon('back')} ${esc(prev.num)}</small><span>${esc(prev.title)}</span></a>` : '<span></span>'}${next ? `<a class="pv-pg next" href="${techHref(next.id)}"><small>${esc(next.num)} ${JB.icon('next')}</small><span>${esc(next.title)}</span></a>` : ''}</nav>
    </div>`;
    JB.shell.title('Technique ' + t.num);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act="practise"]');
      if (b) { JB.problemList.set(rest.concat(ex), 'Technique ' + t.num, techHref(t.id)); JB.bank.open({ tech: t.id, sort: 'easy' }); }
    });
    if (prev) JB.key('ArrowLeft', () => JB.go(techHref(prev.id)), 'Previous technique');
    if (next) JB.key('ArrowRight', () => JB.go(techHref(next.id)), 'Next technique');
    JB.typeset(el);
  });
})();
