/* =====================================================================
   Forty out of Forty · level check (#level)
   Hub with the four areas, the questions, and what the result changes in
   the plan. The rules live in js/placement.js, the questions in data/placement.js.
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB || !JB.placement) return;
  const P = JB.placement, esc = JB.esc, $ = JB.$;
  const AREAS = P.AREAS, LEVELS = P.LEVELS;
  const chNum = (id) => { const c = JB.chapter(id); return c && c.num != null ? c.num : id; };
  const chLink = (id) => { const c = JB.chapter(id); return `<a href="#ch-${id.replace(/^ch/, '')}">${chNum(id)} ${esc(c ? c.title : id)}</a>`; };
  const areaOf = (id) => { const c = JB.chapter(id); return c && c.area; };
  const planned = (a) => { const out = []; for (const w of JB.book.meta.schedule || []) for (const it of w.items) if (it.ch && areaOf(it.ch) === a && !out.includes(it.ch)) out.push(it.ch); return out; };
  const hasWork = () => Object.values(JB.progress.all()).some((r) => (r.attempts || []).length || (r.status && r.status !== 'new')) || (JB.store.get('sessions', []) || []).length > 0;
  const same = (x, y) => JSON.stringify(x || {}) === JSON.stringify(y || {});

  /* one quiet card on Today: until the check is used or put away */
  P.homeCard = function () {
    const s = P.get(), done = AREAS.filter((a) => (s.areas || {})[a]).length;
    const started = done > 0 || s.cur;
    if (s.applied || (s.dismissed && !s.cur)) return '';
    return `<section class="lv-card card-flat"><div><b>${started ? 'Your level check is waiting' : 'Do you already know some of this?'}</b>
      <span>${started ? `${done} of 4 areas done. The plan changes when you accept the result.` : 'A short check finds your level in each area, and the plan starts from there instead of from zero.'}</span></div>
      <div class="lv-card-a"><a class="btn btn-sm btn-primary" href="#level">${started ? 'Continue' : 'Find my level'}</a><button class="btn btn-sm btn-ghost" type="button" data-lv-later>Not now</button></div></section>`;
  };

  /* ------------------------------------------------------------ hub */
  function meaning(a, areas) {
    const it = P.interpret(areas, areaOf), chs = planned(a), L = it.level(a);
    const known = chs.filter(it.known).sort(), late = it.catchUp.filter((c) => areaOf(c) === a), next = chs.find((c) => !it.passed(c));
    const rows = [];
    if (known.length) rows.push(`<b>Skipped:</b> chapter${known.length > 1 ? 's' : ''} ${known.map(chNum).join(', ')}. Only their Level 3 problems stay.`);
    if (late.length) rows.push(`<b>Catch-up:</b> ${late.map(chLink).join(', ')}. You missed a question there, so it stays in the plan.`);
    if (next) rows.push(`<b>${known.length || late.length ? 'New for you' : 'First chapter'}:</b> ${chLink(next)}.`);
    const base = P.LAYERS[a].base.filter((c) => it.floor(c) === 2);
    if (L === 1 && base.length) rows.push(`Level 1 problems of chapter${base.length > 1 ? 's' : ''} ${base.map(chNum).join(' and ')} are skipped; the techniques stay.`);
    if (L >= 2) rows.push('Practice starts at Level 2 in the other chapters.');
    return rows.map((r) => `<li>${r}</li>`).join('');
  }
  function areaCard(a, s) {
    const rec = (s.areas || {})[a], cur = s.cur && s.cur.area === a ? s.cur : null;
    const right = rec && !rec.manual ? rec.answers.filter((x) => x.ok).length : 0;
    const btn = cur ? `<button class="btn btn-sm btn-primary" data-go="${a}">Continue</button>` : rec ? `<button class="btn btn-sm btn-ghost" data-go="${a}">${rec.manual ? 'Take the check' : 'Take it again'}</button>` : `<button class="btn btn-sm" data-go="${a}">Take the check</button>`;
    return `<section class="lv-area card" id="lv-${a}">
      <div class="lv-area-h">${JB.areaBadge(a)}<h2>${JB.AREAS[a]}</h2>${btn}</div>
      <div class="lv-steps" role="radiogroup" aria-label="Level in ${JB.AREAS[a]}">${LEVELS.map((l, i) => `<button type="button" role="radio" aria-checked="${!!rec && rec.level === i}" class="${rec && rec.level === i ? 'on' : ''} ${rec && rec.level > i ? 'under' : ''}" data-set-level="${a}${i}" title="${esc(l.name)}">${esc(l.short)}</button>`).join('')}</div>
      ${rec ? `<p class="muted small">${rec.manual ? 'Set by you.' : `${right} of ${rec.answers.length} right.`}</p>
        <ul class="lv-mean">${meaning(a, s.areas)}</ul>
        ${rec.manual ? '' : `<button class="btn btn-sm btn-ghost lv-rev" type="button" data-review="${a}">${JB.icon('eye')}<span>Answers and solutions</span></button>`}`
      : `<p class="muted small">${cur ? `${cur.answers.length} answered so far.` : 'Not checked yet: the plan starts this area from its first chapter.'}</p>`}
    </section>`;
  }
  function planBox(s) {
    const done = AREAS.filter((a) => (s.areas || {})[a]);
    if (!done.length) return '';
    const w = P.recommend(), now = JB.plan.week(), inUse = s.applied && same(s.applied.areas, s.areas), work = hasWork();
    if (inUse) return `<section class="lv-plan card"><h2>Your plan uses this level</h2>
      <p>Accepted on ${esc(JB.fmtDate(s.applied.at))}. Today is week ${now} of 16.</p>
      <div class="row"><a class="btn btn-primary" href="#home">Today’s mission</a><button class="btn btn-ghost" type="button" data-clear>Use the book’s plan again</button></div></section>`;
    const left = Math.floor(JB.daysBetween(JB.today(), JB.profile.get().jbmoDate || JB.today()) / 7);
    const wd = JB.plan.weekData(w), what = wd ? wd.items.map((x) => x.text).join(' · ') : '';
    const missing = 4 - done.length;
    const jump = `<button class="btn ${work && w <= now ? '' : 'btn-primary'}" type="button" data-apply="${w}">Start at week ${w}</button>`;
    const keep = `<button class="btn ${work && w <= now ? 'btn-primary' : ''}" type="button" data-apply="0">Stay in week ${now}, use my level</button>`;
    return `<section class="lv-plan card"><h2>${w > 1 ? `You can start at week ${w} of 16` : 'Week 1 is the right place to start'}</h2>
      <p>${w > 1 ? `The earlier weeks hold only chapters you passed${P.interpret(s.areas, areaOf).catchUp.length ? ' or will catch up on along the way' : ''}. Week ${w}: ${esc(what)}.` : 'At least one area still needs its first chapter. In the areas you passed, the plan skips the easy part and gives you only hard problems.'}</p>
      ${missing ? `<p class="lv-warn">${missing === 1 ? 'One area is' : missing + ' areas are'} not checked yet and count${missing === 1 ? 's' : ''} as “from the start”. Finish the check for a better result.</p>` : ''}
      ${left > 0 && JB.profile.get().jbmoDate ? `<p class="muted small">From week ${w}, the plan needs ${17 - w} weeks. You have about ${left}.</p>` : ''}
      <p class="muted small">Short answers show what you can find, not how well you write a proof.${w > 4 ? ' So your first long weekend day is a real JBMO paper, and Chapter 24 on writing proofs stays in your first week.' : ''}</p>
      <div class="row">${w === now ? `<button class="btn btn-primary" type="button" data-apply="0">Use my level</button>` : work ? (w <= now ? keep + jump : jump + keep) : jump}</div></section>`;
  }
  function hub(el) {
    JB.shell.focus(false);
    JB.shell.title('Find your level');
    const s = P.get(), any = P.has();
    const nextA = s.cur ? s.cur.area : AREAS.find((a) => !(s.areas || {})[a]);
    el.innerHTML = `<div class="page lv">
      <div class="page-head"><a class="backlink" href="#home">${JB.icon('back')} Today</a><div class="eyebrow">Level check</div><h1>Start from your level</h1>
        <p>${any ? 'Your level in each area, and what it changes in the plan. If a level looks wrong, tap the right one.' : 'Each area has its own check: 2 to 8 questions, each with a short answer. It gets harder while you are right and stops when it has found your level. No clock, no calculator, no book. You can stop after any question and continue later.'}</p></div>
      ${nextA && !(any && !s.cur && P.complete()) ? `<p><button class="btn btn-primary btn-lg" type="button" data-go="${nextA}">${JB.icon('play')}<span>${s.cur ? 'Continue' : any ? 'Next' : 'Start'}: ${JB.AREAS[nextA]}</span></button></p>` : ''}
      ${planBox(s)}
      <div class="lv-areas">${AREAS.map((a) => areaCard(a, s)).join('')}</div>
      ${any ? '' : '<p class="muted small lv-foot">You already know your level? Tap it in each area and skip the questions.</p>'}
    </div>`;
    JB.typeset(el);
  }

  /* ------------------------------------------------------------ questions */
  async function ask(el, area) {
    const bank = (await JB.load('placement')).questions;
    const s = P.get();
    if (!s.cur || s.cur.area !== area) P.update((x) => { x.cur = { area, answers: [] }; });
    show(el, bank, area);
  }
  function show(el, bank, area) {
    const s = P.get(), an = s.cur.answers;
    const q = P.nextQuestion(bank, area, an, s.seen);
    if (!q) return finish(el, bank, area);
    JB.shell.focus(true);
    JB.shell.title('Level check · ' + JB.AREAS[area]);
    el.innerHTML = `<div class="page lv lv-q">
      <div class="lv-q-top"><button class="btn btn-sm btn-ghost" type="button" data-pause>${JB.icon('back')}<span>Stop for now</span></button><span class="muted small">Question ${an.length + 1} · at most 8</span></div>
      <form class="card rise" autocomplete="off">
        <div class="lv-q-h">${JB.areaBadge(area)}<b>${JB.AREAS[area]}</b><span class="muted small">${['', 'Foundations', 'JBMO Problems 1–2', 'Harder'][q.l]}</span></div>
        <div class="prose lv-q-t">${JB.texText(q.q)}</div>
        <label class="field"><span class="label">Your answer</span><input type="text" id="lv-ans" inputmode="${/\//.test(q.ans) ? 'text' : 'decimal'}" dir="ltr" maxlength="20" aria-describedby="lv-msg"></label>
        <p id="lv-msg" class="lv-msg small muted" aria-live="polite">A number or a fraction such as 3/7.</p>
        <div class="lv-q-a"><button class="btn btn-ghost" type="button" data-skip>I don’t know</button><button class="btn btn-primary btn-lg" type="submit">Next</button></div>
      </form></div>`;
    JB.typeset(el, { eager: true });
    window.scrollTo(0, 0);
    const inp = $('#lv-ans', el), msg = $('#lv-msg', el);
    inp.focus({ preventScroll: true });
    let sent = false;
    const save = (given) => {
      if (sent) return; sent = true;
      P.update((x) => {
        if (!x.cur || x.cur.area !== area) x.cur = { area, answers: an };
        x.cur.answers.push({ q: q.id, ch: q.ch, l: q.l, ok: given != null && P.isRight(q, given), given: given == null ? null : String(given).trim() });
        x.seen = x.seen || {}; x.seen[q.id] = Date.now();
      });
      show(el, bank, area);
    };
    $('form', el).addEventListener('submit', (e) => {
      e.preventDefault();
      if (P.parseAnswer(inp.value) == null) { msg.textContent = inp.value.trim() ? 'Write only a number or a fraction, such as 12 or 3/7.' : 'Write your answer, or choose “I don’t know”.'; msg.classList.add('lv-warn'); inp.focus(); return; }
      save(inp.value);
    });
    $('[data-skip]', el).addEventListener('click', () => save(null));
    $('[data-pause]', el).addEventListener('click', () => hub(el));
  }
  const reviewHtml = (bank, rec) => `<ol class="lv-review">${rec.answers.map((x) => { const q = bank.find((y) => y.id === x.q); if (!q) return ''; return `<li class="${x.ok ? 'ok' : 'no'}"><div class="lv-r-v">${x.ok ? JB.icon('check') + ' Right' : JB.icon('close') + (x.given == null ? ' Not answered' : ` You wrote <b dir="ltr">${esc(x.given)}</b>`)}<span class="muted small">${chLink(q.ch)}</span></div>
      <div class="prose">${JB.texText(q.q)}</div><details${x.ok ? '' : ' open'}><summary>Solution · answer <b dir="ltr">${esc(q.ans)}</b></summary><div class="prose">${JB.texText(q.sol)}</div></details></li>`; }).join('')}</ol>`;
  function finish(el, bank, area) {
    const answers = P.get().cur.answers, level = P.ladder(answers).level;
    P.update((x) => { x.areas = x.areas || {}; x.areas[area] = { level, answers, at: JB.today() }; delete x.cur; });
    JB.fx.good();
    result(el, bank, area);
  }
  function result(el, bank, area) {
    const s = P.get(), rec = s.areas[area], next = AREAS.find((a) => !s.areas[a]);
    JB.shell.focus(false);
    JB.shell.title('Level check · ' + JB.AREAS[area]);
    el.innerHTML = `<div class="page lv">
      <div class="page-head"><a class="backlink" href="#level" data-hub>${JB.icon('back')} All areas</a><div class="eyebrow">${JB.AREAS[area]}</div><h1>${esc(LEVELS[rec.level].name)}</h1><ul class="lv-mean">${meaning(area, s.areas)}</ul></div>
      <p><button class="btn btn-primary btn-lg" type="button" ${next ? `data-go="${next}"` : 'data-hub'}>${next ? `Next: ${JB.AREAS[next]}` : 'See what changes in the plan'}</button></p>
      <h2>Your answers</h2>${reviewHtml(bank, rec)}</div>`;
    JB.typeset(el, { eager: true });
    window.scrollTo(0, 0);
  }

  JB.route('level', (el) => {
    hub(el);
    el.onclick = async (e) => {
      const at = (sel) => e.target.closest(sel);
      let b;
      if (at('[data-hub]')) { e.preventDefault(); hub(el); window.scrollTo(0, 0); }
      else if ((b = at('[data-go]'))) { b.disabled = true; try { await ask(el, b.dataset.go); } catch (err) { b.disabled = false; JB.ui.note('The questions could not be loaded. Try again.'); } }
      else if ((b = at('[data-review]'))) result(el, (await JB.load('placement')).questions, b.dataset.review);
      else if ((b = at('[data-set-level]'))) {
        const a = b.dataset.setLevel[0], L = +b.dataset.setLevel[1], old = (P.get().areas || {})[a];
        if (old && old.level === L) return;
        P.update((x) => { x.areas = x.areas || {}; x.areas[a] = { level: L, manual: true, answers: [], at: JB.today() }; if (x.cur && x.cur.area === a) delete x.cur; });
        const y = window.scrollY; hub(el); window.scrollTo(0, y); const f = $(`[data-set-level="${a}${L}"]`, el); if (f) f.focus({ preventScroll: true });
      } else if ((b = at('[data-apply]'))) { P.apply(+b.dataset.apply || null); JB.ui.note('Your plan now starts from your level.'); JB.go('home'); }
      else if (at('[data-clear]')) { P.clear(); JB.ui.note('Back to the book’s plan. Your week did not change.'); hub(el); }
    };
  });
})();
