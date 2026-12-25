/* Labs registry + hub (#labs) + lab route (#lab-<id>~<preset>) */
(function () {
  'use strict';
  const JB = window.JB;
  const labs = [];
  JB.labs = {
    list: labs,
    register(def) {
      if (!def || !def.id || labs.some((l) => l.id === def.id)) return;
      def.presets = def.presets || [];
      labs.push(def);
    },
    get: (id) => labs.find((l) => l.id === id),
    /* links from a chapter or a problem to matching lab presets */
    linksFor({ ch, problemId } = {}) {
      const out = [];
      for (const l of labs) {
        for (const p of l.presets) {
          if ((problemId && p.problem === problemId) || (problemId && (p.problems || []).includes(problemId))) out.unshift({ href: '#lab-' + l.id + '~' + p.id, title: p.title, lab: l.title, exact: true });
          else if (ch && (p.ch === ch || (p.chapters || []).includes(ch))) out.push({ href: '#lab-' + l.id + '~' + p.id, title: p.title, lab: l.title });
        }
        if (ch && (l.chapters || []).includes(ch) && !out.some((o) => o.lab === l.title)) out.push({ href: '#lab-' + l.id, title: l.title, lab: l.title });
      }
      const seen = new Set();
      return out.filter((o) => (seen.has(o.href) ? false : seen.add(o.href))).slice(0, 8);
    },
  };

  const AREA_LAB = { G: 'Geometry', A: 'Inequalities and algebra', C: 'Combinatorics', N: 'Number theory' };

  JB.route('labs', async (el) => {
    JB.shell.title('Labs');
    const cards = labs.map((l) => `
      <a class="card card-link lab-card" href="#lab-${JB.esc(l.id)}">
        <div class="lab-card-art lab-art-${JB.esc(l.area || 'x')}" aria-hidden="true">${l.art || ''}</div>
        <div class="row" style="gap:8px">${JB.areaBadge(l.area)}<h3 style="margin:0">${JB.esc(l.title)}</h3></div>
        <p class="muted small" style="margin:8px 0 10px">${JB.esc(l.blurb || '')}</p>
        <div class="chips">${l.presets.slice(0, 4).map((p) => `<span class="badge">${JB.esc(p.title)}</span>`).join('')}${l.presets.length > 4 ? `<span class="badge">+${l.presets.length - 4} more</span>` : ''}</div>
      </a>`).join('');
    el.innerHTML = `<div class="page">
      <div class="page-head"><div class="eyebrow">Labs</div><h1>Experiment before you prove</h1>
      <p>Drag, test and break things. Every lab is tied to the chapters: try a conjecture here first, then write the proof.</p></div>
      <div class="grid-2">${cards || '<div class="empty">The labs are loading.</div>'}</div></div>`;
  });

  JB.route('lab-', async (el, param, anchor) => {
    const lab = JB.labs.get(param);
    if (!lab) { el.innerHTML = `<div class="page"><div class="empty"><h2>Lab not found</h2><p><a class="btn" href="#labs">All labs</a></p></div></div>`; return; }
    JB.shell.title(lab.title);
    let preset = anchor || '';
    if (preset && !lab.presets.some((p) => p.id === preset)) preset = '';
    el.innerHTML = `<div class="page lab-page"><a class="backlink" href="#labs">${JB.icon('back')} Labs</a><div class="lab-root" id="lab-root"></div></div>`;
    const root = el.querySelector('#lab-root');
    try { await lab.render(root, { preset }); }
    catch (e) { console.error(e); root.innerHTML = `<div class="empty"><p>This lab could not start: ${JB.esc(e.message)}</p></div>`; }
    JB.typeset(root);
    // anchor was used as preset; do not scroll to it
    window.scrollTo(0, 0);
  }, { wide: true });
})();
