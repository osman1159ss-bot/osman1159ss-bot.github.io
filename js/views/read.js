/* Read mode: library (#read), chapter reader (#ch-NN~anchor), cheat sheets, glossary, index, search */
(function () {
  'use strict';
  const JB = window.JB, esc = JB.esc;
  const chHash = (id) => '#ch-' + id.replace(/^ch/, '');
  const idFromParam = (p) => (/^\d+$/.test(p) ? 'ch' + p.padStart(2, '0') : p);

  /* reading progress: {chId: {done:[sectionIds], last}} */
  const R = {
    all: () => JB.store.get('reading', {}),
    ch: (id) => R.all()[id] || { done: [] },
    markDone(chId, secId, on = true) { JB.store.update('reading', {}, (r) => { const c = (r[chId] = r[chId] || { done: [] }); c.done = c.done.filter((x) => x !== secId); if (on) c.done.push(secId); c.at = Date.now(); }); JB.emit('reading', chId); },
    setLast(chId, anchor) { JB.store.update('reading', {}, (r) => { const c = (r[chId] = r[chId] || { done: [] }); c.last = anchor; c.at = Date.now(); }); },
    frac(ch) { const secs = (ch.sections || []).filter((s) => s.level === 2); if (!secs.length) return 0; const d = new Set(R.ch(ch.id).done); return secs.filter((s) => d.has(s.id)).length / secs.length; },
  };
  JB.reading = R;

  /* ------------------------------------------------------------------ library */
  JB.route('read', async (el) => {
    JB.shell.title('Read');
    const meta = JB.book.meta;
    const lastAll = Object.entries(R.all()).filter(([, v]) => v.at).sort((a, b) => b[1].at - a[1].at)[0];
    const chCard = (c) => {
      const f = R.frac(c);
      const g = c.glance || {};
      return `<a class="card card-link chcard" href="${chHash(c.id)}">
        <div class="chcard-n">${c.num != null ? c.num : ''}</div>
        <div class="chcard-b"><div class="chcard-t">${esc(c.title)}</div>
        <div class="chcard-s">${esc(c.sub || '')}</div>
        <div class="chcard-m">${g.diff ? JB.diffDots(g.diff) : ''}${g.time ? `<span>${esc(g.time)}</span>` : ''}${c.counts && c.counts.practice ? `<span>${c.counts.practice} problems</span>` : ''}</div></div>
        <div class="chcard-r" title="${Math.round(f * 100)}% read">${JB.ui.ring(f, 36, 3.5)}</div></a>`;
    };
    const parts = meta.parts.map((p) => `
      <section class="part part-${p.num}">
        <div class="part-head"><div class="part-num">Part ${['I', 'II', 'III', 'IV', 'V', 'VI'][p.num - 1]}</div><h2>${esc(p.title)}</h2><p>${esc(p.blurb)}</p></div>
        <div class="chlist">${p.chapters.map((id) => chCard(JB.chapter(id))).join('')}</div>
      </section>`).join('');
    const front = ['how-to-use-this-book', 'ch00'].map((id) => JB.chapter(id)).filter(Boolean);
    el.innerHTML = `<div class="page">
      <div class="page-head"><div class="eyebrow">The book</div><h1>Forty out of Forty</h1>
      <p>Thirty chapters, every JBMO paper from 1997 to 2026, the Shortlists by topic and thirty mock exams. Read a chapter in small pieces: each section is one sitting.</p>
      <div class="row" style="margin-top:16px"><a class="btn btn-primary" href="${lastAll ? chHash(lastAll[0]) + (lastAll[1].last ? '~' + lastAll[1].last : '') : chHash('ch01')}">${JB.icon('read')} ${lastAll ? 'Continue reading' : 'Start with Chapter 1'}</a>
      <a class="btn" href="#search">${JB.icon('search')} Search the book</a></div></div>
      <section class="part"><div class="chlist">${front.map(chCard).join('')}</div></section>
      ${parts}
      <section class="part"><div class="part-head"><div class="part-num">Back matter</div><h2>Reference</h2></div>
      <div class="grid"><a class="card card-link" href="#cheats"><h3>Cheat sheets</h3><p class="muted small">One page per chapter: the routine, the formulas, what never to forget.</p></a>
      <a class="card card-link" href="#glossary"><h3>Glossary</h3><p class="muted small">${(JB.data.refs ? JB.data.refs.glossary.length : 281)} terms, searchable.</p></a>
      <a class="card card-link" href="#index"><h3>Index of techniques and theorems</h3><p class="muted small">Every named idea and where it is taught.</p></a>
      <a class="card card-link" href="#tech"><h3>Technique finder</h3><p class="muted small">“I see … — what do I try?”</p></a></div></section>
    </div>`;
  });

  /* ------------------------------------------------------------------ chapter reader */
  function fixSolof(container) {
    /* convert the <details> opening we inserted: the original closing </div> of .solof is now unmatched -> use DOM */
    container.querySelectorAll('div.solof').forEach((d) => {
      const det = document.createElement('details'); det.className = 'solof'; det.dataset.sol = d.dataset.sol;
      const ph = d.querySelector('.ph');
      const sum = document.createElement('summary'); sum.className = 'ph'; sum.innerHTML = (ph ? ph.innerHTML : 'Solution') + '<span class="reveal">Show solution</span>';
      if (ph) ph.remove();
      det.appendChild(sum);
      while (d.firstChild) det.appendChild(d.firstChild);
      d.replaceWith(det);
    });
    container.querySelectorAll('.hintrow').forEach((h) => {
      h.classList.add('hint-collapsed');
      h.addEventListener('click', () => h.classList.remove('hint-collapsed'), { once: true });
    });
  }

  function buildChapterHtml(ch, data) {
    const blocks = data.blocks;
    const out = [];
    let inSec = false, secId = null, solDetails = false;
    const closeSol = () => { if (solDetails) { out.push('</div></details>'); solDetails = false; } };
    const closeSec = () => { closeSol(); if (inSec) { out.push(`<div class="sec-end"><button class="btn btn-sm sec-done" data-sec="${secId}">${JB.icon('check')} <span>Mark section read</span></button></div></section>`); inSec = false; } };
    for (const b of blocks) {
      if (b.t === 'h2') {
        closeSec();
        secId = b.id;
        inSec = true;
        out.push(`<section class="rsec" id="${esc(b.id)}" data-sec="${esc(b.id)}"><h2 class="rh2">${b.num ? `<span class="hnum">${esc(b.num)}</span>` : ''}${b.html}</h2>`);
      } else if (b.t === 'h3' || b.t === 'h4') {
        closeSol();
        const isSol = /^Solutions?\b/.test(b.text) && (ch.id === 'ch27' || ch.id === 'ch29');
        out.push(`<${b.t === 'h3' ? 'h3' : 'h4'} class="r${b.t}" id="${esc(b.id)}">${b.num ? `<span class="hnum">${esc(b.num)}</span>` : ''}${b.html}</${b.t === 'h3' ? 'h3' : 'h4'}>`);
        if (isSol) { out.push(`<details class="solblock"><summary>Show the solutions and marking schemes</summary><div>`); solDetails = true; }
      } else if (b.t === 'glance') {
        const g = ch.glance || {};
        out.push(`<div class="glance-card"><div class="glance-l"><div class="glance-h">You will learn</div><ul>${(g.learn || []).map((x) => `<li>${x}</li>`).join('')}</ul></div>
          <div class="glance-r"><div class="glance-h">Key tools</div><div class="glance-tools">${(g.tools || []).map((t) => `<span>${t}</span>`).join('')}</div>
          <div class="glance-meta">${g.diff ? `<div><span class="glance-h">Difficulty</span> ${JB.diffDots(g.diff)}</div>` : ''}${g.time ? `<div><span class="glance-h">Study time</span> ${esc(g.time)}</div>` : ''}</div></div></div>`);
      } else {
        out.push(b.html);
      }
    }
    closeSec();
    return out.join('');
  }

  JB.route('ch-', async (el, param, anchor) => {
    const id = idFromParam(param);
    const ch = JB.chapter(id);
    if (!ch) { el.innerHTML = `<div class="page"><div class="empty"><h2>Chapter not found</h2><a class="btn" href="#read">Library</a></div></div>`; return; }
    JB.shell.title(ch.title);
    const data = await JB.load('c-' + id);
    const all = JB.book.meta.chapters.filter((c) => !c.back || c.id === 'cheat-sheets' || c.id === 'glossary');
    const idx = all.findIndex((c) => c.id === id);
    const prev = all[idx - 1], next = all[idx + 1];
    const labLinks = JB.labs ? JB.labs.linksFor({ ch: id }) : [];
    const secs = data.blocks.filter((b) => b.t === 'h2');
    el.innerHTML = `<div class="reader">
      <header class="ch-head ${ch.area ? 'area-' + ch.area : ''}">
        <div class="ch-head-in"><a class="backlink" href="#read">${JB.icon('back')} Library</a>
        ${ch.num != null ? `<div class="ch-num">${ch.num}</div>` : ''}
        <h1>${esc(ch.title)}</h1>${ch.sub ? `<p class="ch-sub">${esc(ch.sub)}</p>` : ''}<div class="ch-rule"></div></div>
      </header>
      <div class="reader-grid">
        <nav class="toc" aria-label="Sections"><div class="toc-h">In this chapter</div>${secs.map((s) => `<a href="${chHash(id)}~${esc(s.id)}" data-toc="${esc(s.id)}"><span class="toc-dot"></span><span>${s.html}</span></a>`).join('')}
        ${labLinks.length ? `<div class="toc-h" style="margin-top:20px">Try it in a lab</div>${labLinks.map((l) => `<a href="${l.href}" class="toc-lab">${JB.icon('labs')}<span>${esc(l.title)}</span></a>`).join('')}` : ''}
        </nav>
        <article class="prose chapter" id="chapter">${buildChapterHtml(ch, data)}
          ${labLinks.length ? `<aside class="lab-strip"><div class="lab-strip-h">${JB.icon('labs')} Experiment with this chapter</div><div class="chips">${labLinks.map((l) => `<a class="chip" href="${l.href}">${esc(l.title)}</a>`).join('')}</div></aside>` : ''}
          <nav class="ch-nav">${prev ? `<a class="card card-link" href="${chHash(prev.id)}"><span class="muted small">Previous</span><b>${esc(prev.title)}</b></a>` : '<span></span>'}${next ? `<a class="card card-link next" href="${chHash(next.id)}"><span class="muted small">Next</span><b>${esc(next.title)}</b></a>` : ''}</nav>
        </article>
      </div>
      <div class="nextbar" id="nextbar" role="region" aria-label="Next small step"><div class="nextbar-in"><div class="nextbar-t"><span class="muted xs">Now reading</span><span id="nb-title"></span></div><button class="btn btn-primary btn-sm" id="nb-btn">Done · next</button></div></div>
    </div>`;
    const art = el.querySelector('#chapter');
    fixSolof(art);
    /* problems in the text link to the trainer */
    art.querySelectorAll('.prob[data-prob], .box-example[data-prob]').forEach((p) => {
      const pid = p.dataset.prob;
      if (!JB.light(pid)) return;
      const st = JB.progress.status(pid);
      const a = document.createElement('a');
      a.className = 'train-link st-' + st; a.href = JB.probHref(pid);
      a.innerHTML = (st === 'solved' ? JB.icon('check') : JB.icon('target')) + '<span>' + (p.classList.contains('box-example') ? 'Try it yourself first' : 'Solve in the trainer') + '</span>';
      (p.querySelector('.ph') || p.querySelector('.bt') || p).appendChild(a);
      /* geometry problems without a figure in the book get the figure drawn for the site */
      const L = JB.light(pid);
      if (L.figDrawn) {
        const fid = 'g' + pid.replace(/[^A-Za-z0-9]+/g, '-');
        const fg = document.createElement('figure'); fg.className = 'fig-drawn';
        fg.innerHTML = JB.figHtml(fid) + '<figcaption>Figure drawn for this site, not in the book</figcaption>';
        const sol = p.querySelector(':scope > details.exsol, :scope > .exsol');
        const pb = p.querySelector('.pb');
        if (pb) pb.appendChild(fg); else if (sol) sol.before(fg); else p.appendChild(fg);
      }
    });
    JB.typeset(art);
    /* section tracking + next small step */
    const done = new Set(R.ch(id).done);
    const toc = el.querySelectorAll('.toc a[data-toc]');
    const paint = () => { const d = new Set(R.ch(id).done); toc.forEach((a) => a.classList.toggle('done', d.has(a.dataset.toc))); art.querySelectorAll('.sec-done').forEach((b) => { const on = d.has(b.dataset.sec); b.classList.toggle('on', on); b.querySelector('span').textContent = on ? 'Read' : 'Mark section read'; }); };
    paint();
    let current = secs[0] && secs[0].id;
    const nbTitle = el.querySelector('#nb-title'), nbBtn = el.querySelector('#nb-btn');
    const setCurrent = (sid) => {
      current = sid;
      const s = secs.find((x) => x.id === sid);
      nbTitle.innerHTML = s ? s.html : '';
      JB.typeset(nbTitle, { eager: true });
      toc.forEach((a) => a.classList.toggle('cur', a.dataset.toc === sid));
      R.setLast(id, sid);
    };
    if (secs.length) setCurrent(anchor && secs.some((s) => s.id === anchor) ? anchor : secs[0].id);
    const obs = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) setCurrent(e.target.dataset.sec); }, { rootMargin: '-35% 0px -60% 0px' });
    art.querySelectorAll('section.rsec').forEach((s) => obs.observe(s));
    JB.on('beforeroute', () => obs.disconnect());
    const goNextSection = () => {
      R.markDone(id, current, true); paint(); JB.fx.tap();
      const i = secs.findIndex((s) => s.id === current);
      if (i >= 0 && i < secs.length - 1) { document.getElementById(secs[i + 1].id).scrollIntoView({ behavior: JB.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); }
      else { JB.ui.note('Chapter finished. Well done: one more piece of the road.'); }
    };
    nbBtn.addEventListener('click', goNextSection);
    art.addEventListener('click', (e) => {
      const b = e.target.closest('.sec-done'); if (!b) return;
      const on = !R.ch(id).done.includes(b.dataset.sec); R.markDone(id, b.dataset.sec, on); paint(); if (on) JB.fx.tap();
    });
    JB.key('n', goNextSection, 'Mark section read and go to the next');
    JB.key('j', () => { const i = secs.findIndex((s) => s.id === current); if (secs[i + 1]) document.getElementById(secs[i + 1].id).scrollIntoView({ block: 'start' }); }, 'Next section');
    JB.key('k', () => { const i = secs.findIndex((s) => s.id === current); if (i > 0) document.getElementById(secs[i - 1].id).scrollIntoView({ block: 'start' }); }, 'Previous section');
    if (anchor) { const t = document.getElementById(anchor); if (t) { const det = t.closest('details'); if (det) det.open = true; } }
  });

  /* ------------------------------------------------------------------ cheat sheets */
  JB.route('cheats', async (el) => {
    JB.shell.title('Cheat sheets');
    const list = JB.book.meta.cheats;
    el.innerHTML = `<div class="page"><a class="backlink" href="#read">${JB.icon('back')} Library</a><div class="page-head"><div class="eyebrow">Back matter</div><h1>Cheat sheets</h1><p>One page per chapter, to keep next to you while you practise.</p></div>
      <div class="grid">${list.map((c) => { const [area, name] = c.title.split(/\s*·\s*/); return `<a class="card card-link" href="#cheat-${c.i}"><div class="muted small">${esc(area || '')}</div><h3>${esc(name || c.title)}</h3></a>`; }).join('')}</div></div>`;
  });
  JB.route('cheat-', async (el, param) => {
    const all = await JB.load('cheats');
    const i = +param, c = all[i];
    if (!c) return JB.go('cheats');
    JB.shell.title(c.title);
    el.innerHTML = `<div class="page"><a class="backlink" href="#cheats">${JB.icon('back')} Cheat sheets</a><div class="page-head"><h1>${esc(c.title.split(/\s*·\s*/).pop())}</h1><p>${esc(c.title.split(/\s*·\s*/)[0])}</p></div>
      <div class="prose cheat-sheet">${c.html.replace(/<div class="cheatpage">\s*<h3>.*?<\/h3>/, '<div class="cheatpage">')}</div>
      <nav class="ch-nav">${all[i - 1] ? `<a class="card card-link" href="#cheat-${i - 1}"><span class="muted small">Previous</span><b>${esc(all[i - 1].mark)}</b></a>` : '<span></span>'}${all[i + 1] ? `<a class="card card-link next" href="#cheat-${i + 1}"><span class="muted small">Next</span><b>${esc(all[i + 1].mark)}</b></a>` : ''}</nav></div>`;
    JB.typeset(el);
  });

  /* ------------------------------------------------------------------ glossary */
  JB.route('glossary', async (el) => {
    JB.shell.title('Glossary');
    const refs = await JB.load('refs');
    const g = refs.glossary;
    el.innerHTML = `<div class="page page-read"><a class="backlink" href="#read">${JB.icon('back')} Library</a><div class="page-head"><div class="eyebrow">Back matter</div><h1>Glossary</h1></div>
      <input type="search" id="gq" placeholder="Search ${g.length} terms…" aria-label="Search the glossary" autocomplete="off">
      <dl class="prose gloss" id="gl"></dl></div>`;
    const list = el.querySelector('#gl'), q = el.querySelector('#gq');
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      const rows = g.filter((x) => !s || x.plain.toLowerCase().includes(s) || x.def.toLowerCase().includes(s));
      list.innerHTML = rows.map((x) => `<dt>${x.term}</dt><dd>${x.def}</dd>`).join('') || '<p class="muted">No term matches.</p>';
      JB.typeset(list);
    };
    q.addEventListener('input', draw); draw();
  });

  /* ------------------------------------------------------------------ index */
  JB.route('index', async (el) => {
    JB.shell.title('Index');
    const refs = await JB.load('refs');
    const terms = Object.entries(refs.index);
    el.innerHTML = `<div class="page page-read"><a class="backlink" href="#read">${JB.icon('back')} Library</a><div class="page-head"><div class="eyebrow">Back matter</div><h1>Index of techniques and theorems</h1></div>
      <input type="search" id="iq" placeholder="Search ${terms.length} entries…" aria-label="Search the index" autocomplete="off"><div class="idx" id="il"></div></div>`;
    const list = el.querySelector('#il'), q = el.querySelector('#iq');
    const draw = () => {
      const s = q.value.trim().toLowerCase();
      let letter = '';
      list.innerHTML = terms.filter(([t]) => !s || t.toLowerCase().includes(s)).map(([t, refs]) => {
        const [main, sub] = t.split('!');
        const L = main.trim()[0].toUpperCase();
        const head = L !== letter && /[A-Z]/.test(L) ? ((letter = L), `<div class="idx-l">${L}</div>`) : '';
        const links = refs.slice(0, 8).map((r) => { const c = JB.chapter(r.ch); return `<a href="${chHash(r.ch)}~${r.anchor}">${c && c.num != null ? c.num : esc(c ? c.title : r.ch)}</a>`; }).join(', ');
        return `${head}<div class="idx-r${sub ? ' idx-sub' : ''}"><span>${esc(sub ? sub : main)}</span><span class="idx-links">${links}</span></div>`;
      }).join('');
    };
    q.addEventListener('input', draw); draw();
  });

  /* ------------------------------------------------------------------ search everything */
  JB.route('search', async (el) => {
    JB.shell.title('Search');
    el.innerHTML = `<div class="page page-read"><div class="page-head"><h1>Search</h1><p>Problems, techniques, theorems, glossary terms and chapter sections.</p></div>
      <input type="search" id="sq" placeholder="e.g. cyclic quadrilateral, abc=1, Vieta, invariant" aria-label="Search" autocomplete="off" autofocus>
      <div id="sr" class="search-res"></div></div>`;
    const q = el.querySelector('#sq'), res = el.querySelector('#sr');
    const [search, tech, refs, boxes] = await Promise.all([JB.load('search'), JB.load('tech'), JB.load('refs'), JB.load('boxes')]);
    const norm = (s) => String(s).toLowerCase().replace(/\$[^$]*\$/g, (m) => m.replace(/[\\{}^_]/g, ' ')).replace(/[^a-z0-9=+\-*/<>]+/g, ' ');
    const probIdx = Object.entries(search).map(([id, t]) => [id, norm(t + ' ' + ((JB.light(id) || {}).src || ''))]);
    const secIdx = [];
    for (const c of JB.book.meta.chapters) for (const s of c.sections || []) secIdx.push({ c, s, n: norm(s.title) });
    const run = () => {
      const s = norm(q.value).trim();
      if (s.length < 2) { res.innerHTML = '<p class="muted">Type at least two characters.</p>'; return; }
      const words = s.split(/\s+/);
      const hit = (t) => words.every((w) => t.includes(w));
      const T = tech.techniques.filter((t) => hit(norm(t.title + ' ' + (t.lookfor || '').replace(/<[^>]+>/g, ' ')))).slice(0, 8);
      const Bx = boxes.filter((b) => (b.kind === 'theorem' || b.kind === 'definition' || b.kind === 'lemma') && hit(norm(b.title))).slice(0, 8);
      const G = refs.glossary.filter((g) => hit(norm(g.plain + ' ' + g.def.replace(/<[^>]+>/g, ' ')))).slice(0, 6);
      const S = secIdx.filter((x) => hit(x.n)).slice(0, 8);
      const Pr = probIdx.filter(([, t]) => hit(t)).slice(0, 30);
      res.innerHTML = [
        T.length ? `<h3>Techniques</h3>${T.map((t) => `<a class="sres" href="#t-${JB.idToHash(t.id)}"><b>${t.titleHtml}</b><span class="muted small">Technique ${esc(t.num)} · ${esc(JB.chapter(t.ch).title)}</span></a>`).join('')}` : '',
        Bx.length ? `<h3>Theorems and definitions</h3>${Bx.map((b) => `<a class="sres" href="${chHash(b.ch)}~${b.anchor}"><b>${b.titleHtml || esc(b.title)}</b><span class="muted small">${esc(b.kind)} ${esc(b.num || '')} · ${esc(JB.chapter(b.ch).title)}</span></a>`).join('')}` : '',
        S.length ? `<h3>Sections</h3>${S.map((x) => `<a class="sres" href="${chHash(x.c.id)}~${x.s.id}"><b>${esc(x.s.title)}</b><span class="muted small">${esc(x.c.title)}</span></a>`).join('')}` : '',
        G.length ? `<h3>Glossary</h3>${G.map((g) => `<div class="sres"><b>${g.term}</b><span class="small">${g.def}</span></div>`).join('')}` : '',
        Pr.length ? `<h3>Problems</h3><div class="stack-s">${Pr.map(([id]) => JB.ui.probCard(JB.light(id))).join('')}</div>` : '',
      ].join('') || '<p class="muted">Nothing found. Try fewer words.</p>';
      JB.typeset(res);
    };
    let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 120); });
    q.focus();
  });
})();
