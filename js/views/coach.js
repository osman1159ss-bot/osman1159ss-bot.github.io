/* =====================================================================
   Forty out of Forty · Coach
   Routes: #home (today's mission), #focus / #focus-<problem> (focus sessions),
   #plan (Road to 40/40), #me (progress hub), #stats (analytics), #settings.
   Exports JB.coach.nextMission() and JB.coach.startFocus({problemId, presetMin}).
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB) return;
  const esc = JB.esc, $ = JB.$, $$ = JB.$$;
  const C = (JB.coach = JB.coach || {});
  const AREAS = ['A', 'C', 'G', 'N'];
  const chHash = (id, anchor) => '#ch-' + String(id).replace(/^ch/, '') + (anchor ? '~' + anchor : '');
  const focusHref = (id) => '#focus-' + JB.idToHash(id);
  const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const PHASE = {
    1: { name: 'Learn', weeks: '1–8', blurb: 'The technique chapters, two areas a week. Every drill, every worked example before its solution, Level 1 and 2 problems.' },
    2: { name: 'Consolidate', weeks: '9–13', blurb: 'The remaining chapters, the past papers, and the first mock exams at the weekend.' },
    3: { name: 'Exam', weeks: '14–16', blurb: 'Mock exams under contest rules, Level 3 problems in your weakest area, and a light final week.' },
  };
  const CHECKPOINTS = {
    A: { week: 4, year: 2015, target: 'Problems 1 and 2 complete', need: 0 },
    B: { week: 8, year: 2019, target: '20 points or more', need: 20 },
    C: { week: 12, year: 2024, target: '30 points or more', need: 30 },
  };
  const PRESETS = {
    25: { work: 25, brk: 5, label: '25 / 5', name: 'Short rounds', blurb: 'Twenty-five minutes, then five off. Good on a tired day.' },
    50: { work: 50, brk: 10, label: '50 / 10', name: 'Standard', blurb: 'Fifty minutes, then ten off. The book’s main block.' },
    90: { work: 90, brk: 0, label: '90', name: 'Deep block', blurb: 'One long sitting for a hard problem. Contest stamina.' },
  };

  /* ------------------------------------------------------------ small helpers */
  const tpl = document.createElement('template');
  function plain(html) { tpl.innerHTML = String(html == null ? '' : html); return tpl.content.textContent.replace(/\s+/g, ' ').trim(); }
  /* book titles may hold $TeX$ and tags: keep the maths, escape the rest */
  function texify(s) {
    return plain(s).split(/(\$[^$]+\$)/).map((p) => (p.length > 2 && p[0] === '$' && p[p.length - 1] === '$' ? JB.tex(p.slice(1, -1)) : esc(p))).join('');
  }
  const cs = () => JB.store.get('coach', {}) || {};
  const csUpdate = (fn) => JB.store.update('coach', {}, (s) => { fn(s); return s; });
  const toMin = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '')); return m ? +m[1] * 60 + +m[2] : 0; };
  const fmtClock = (min) => { min = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); };
  const ts = (v) => (typeof v === 'number' ? v : (v ? Date.parse(v) || 0 : 0));
  const plural = (n, w, ws) => n + ' ' + (n === 1 ? w : ws || w + 's');
  const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const status = (id) => JB.progress.status(id);
  const meta = () => JB.book.meta;
  function levelNum(p) {
    const m = /Level (\d)/.exec(p.level || '');
    if (m) return +m[1];
    if (p.level === 'Warm-up') return 1;
    if (p.level === 'JBMO level') return 2;
    if (p.level === 'Hard') return 3;
    return p.diff ? (p.diff <= 2 ? 1 : p.diff <= 3 ? 2 : 3) : 2;
  }
  function chShort(chId) { const c = JB.chapter(chId); return c ? (c.num != null ? 'Ch. ' + c.num + ' · ' : '') + c.title : chId; }
  function ringSvg(size, stroke, cls) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    return `<svg class="co-ring ${cls || ''}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="co-ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="co-ring-fg" data-c="${c}" stroke-dasharray="${c}" stroke-dashoffset="${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
  }
  function setRing(svg, frac) {
    const fg = svg && svg.querySelector('.co-ring-fg'); if (!fg) return;
    const c = +fg.dataset.c; fg.setAttribute('stroke-dashoffset', String(c * (1 - JB.clamp(frac || 0, 0, 1))));
  }

  /* ------------------------------------------------------------ daily lines (Arabic + English, same meaning) */
  const LINES = [
    ['ركّز. مسألة واحدة الآن.', 'Focus. One problem, now.'],
    ['أربعون من أربعين تُبنى بمسألة كل يوم.', 'Forty out of forty is built one problem a day.'],
    ['التشتت يسرق منك أكثر مما تتخيل. أغلق الباب وابدأ.', 'Distraction steals more than you think. Close the door and begin.'],
    ['الفهم يأتي بعد المحاولة، لا قبلها.', 'Understanding comes after the attempt, not before it.'],
    ['حين تتعثر، فأنت تتعلم.', 'When you are stuck, you are learning.'],
    ['اكتب الحل كاملًا، فالفكرة وحدها لا تكفي.', 'Write the solution in full; the idea alone is not enough.'],
    ['ساعتان بتركيز خير من يوم كامل بلا تركيز.', 'Two focused hours beat a whole unfocused day.'],
    ['لا تقرأ الحل قبل أن تقاتل من أجله.', 'Do not read the solution before you have fought for it.'],
    ['كل خطأ تسجّله اليوم نقطة تحفظها في الامتحان.', 'Every mistake you log today is a point you keep in the exam.'],
    ['الصبر على المسألة الصعبة هو التدريب الحقيقي.', 'Patience with a hard problem is the real training.'],
    ['ابدأ صغيرًا، لكن ابدأ الآن.', 'Start small, but start now.'],
    ['جرّب حالات صغيرة؛ الأنماط لا تظهر للمستعجل.', 'Try small cases; patterns do not show themselves to the hurried.'],
    ['الهاتف بعيد، والقلم قريب.', 'Phone far away, pencil close.'],
    ['ما تكرره كل يوم يصبح جزءًا منك.', 'What you repeat every day becomes part of you.'],
    ['لا أحد يولد عارفًا بالهندسة؛ ارسم الشكل وابدأ.', 'Nobody is born knowing geometry; draw the figure and begin.'],
    ['الطريق إلى القمة خطوات صغيرة متتالية.', 'The road to the top is small steps, one after another.'],
    ['يوم ضعيف أفضل من يوم ضائع.', 'A weak day is better than a lost day.'],
    ['إذا تعبت فاسترح، لكن لا تستسلم.', 'If you are tired, rest; but do not give up.'],
    ['حالة المساواة تدلّك على الطريق.', 'The equality case shows you the way.'],
    ['اسأل نفسك: ماذا أعرف؟ وماذا أريد؟', 'Ask yourself: what do I know, and what do I want?'],
    ['اقرأ المسألة مرتين قبل أن تكتب حرفًا.', 'Read the problem twice before you write a word.'],
    ['الثقة تأتي من التدريب، لا من الأمنيات.', 'Confidence comes from training, not from wishing.'],
    ['كل دقيقة تركيز اليوم تُحسب لك في الامتحان.', 'Every focused minute today counts for you in the exam.'],
    ['العلامة الكاملة تحتاج برهانًا كاملًا.', 'Full marks need a full proof.'],
    ['لا بأس أن تكون بطيئًا، المهم ألا تتوقف.', 'It is fine to be slow; what matters is not to stop.'],
    ['أنت اليوم لا تنافس إلا نفسك بالأمس.', 'Today you compete with no one but yourself yesterday.'],
    ['الأخطاء معلّم صادق؛ أصغِ إليه.', 'Mistakes are an honest teacher; listen to them.'],
    ['جلسة واحدة الآن أفضل من خطة كاملة غدًا.', 'One session now is better than a perfect plan tomorrow.'],
    ['العقل الهادئ يرى ما لا يراه العقل المستعجل.', 'A calm mind sees what a hurried mind misses.'],
    ['إن لم تجد الفكرة، غيّر زاوية النظر.', 'If the idea will not come, change your point of view.'],
    ['تمرين اليوم الممل هو خطوة الغد السهلة.', 'Today’s dull exercise is tomorrow’s easy step.'],
    ['المراجعة تحفظ ما تعبت في تعلّمه.', 'Review keeps what you worked hard to learn.'],
    ['اسأل نفسك دائمًا: لماذا نجحت هذه الفكرة؟', 'Always ask yourself: why did this idea work?'],
    ['النوم الجيد جزء من التدريب.', 'Good sleep is part of the training.'],
    ['الطريق طويل، لكنك تمشيه كل يوم.', 'The road is long, but you walk it every day.'],
    ['لا تنتظر الحماس؛ ابدأ وسيأتي.', 'Do not wait for motivation; begin, and it will come.'],
    ['مسألة لم تحلّها اليوم ستعلّمك شيئًا غدًا.', 'A problem you did not solve today will teach you something tomorrow.'],
    ['الكتابة الواضحة احترام للمصحّح ولنفسك.', 'Clear writing respects the marker, and yourself.'],
    ['أنهِ ما بدأت، ثم استرح بضمير مرتاح.', 'Finish what you started, then rest with a clear conscience.'],
    ['خطوة اليوم صغيرة، لكنها تقرّبك من الأربعين.', 'Today’s step is small, but it brings you closer to forty.'],
  ];
  C.lines = LINES;
  C.lineFor = (day = JB.today()) => LINES[JB.hashStr('line:' + day) % LINES.length];
  const lineHtml = (day) => { const [ar, en] = C.lineFor(day); return `<div class="co-line"><span class="ar" lang="ar" dir="rtl">${esc(ar)}</span><span class="co-line-en">${esc(en)}</span></div>`; };

  /* ------------------------------------------------------------ profile, day plan, contest clock */
  const DAY_DEF = { schoolStart: '07:00', schoolEnd: '14:00', rest: 60, homework: 90, gap: 15, warm: 15, newMat: 60, problem: 30, log: 15, weekend: 'fri-sat', weekendStart: '09:00', sleep: '22:00' };
  C.DAY_DEF = DAY_DEF;
  const dayPlan = () => Object.assign({}, DAY_DEF, JB.profile.get().dayPlan || {});
  const weekendDays = () => (dayPlan().weekend === 'sat-sun' ? [6, 0] : [5, 6]);
  function defaultJbmo(day = JB.today()) { let y = JB.parseDate(day).getFullYear(); if (day > y + '-06-20') y++; return y + '-06-25'; }
  const jbmoDate = () => JB.profile.get().jbmoDate || defaultJbmo();
  const daysToJbmo = () => JB.daysBetween(JB.today(), jbmoDate());
  const planIdx = (day = JB.today()) => JB.daysBetween(JB.plan.start() || day, day);

  /* ------------------------------------------------------------ progress readers */
  const mockRuns = () => (JB.store.get('mockRuns', []) || []).filter((r) => r && r.exam);
  const runTotal = (r) => (r.total != null ? +r.total : r.scores ? Object.values(r.scores).reduce((a, b) => a + (+b || 0), 0) : null);
  const finishedRuns = () => mockRuns().filter((r) => r.end || r.total != null).sort((a, b) => ts(a.end || a.start) - ts(b.end || b.start));
  const runFor = (examId) => finishedRuns().filter((r) => r.exam === examId).pop() || null;
  const mockDone = (n) => !!runFor('mock-' + n);
  const runLabel = (r) => { const m = /^(mock|paper)-(\d+)$/.exec(r.exam || ''); return m ? (m[1] === 'mock' ? 'Mock ' + m[2] : 'JBMO ' + m[2]) : String(r.exam); };

  function checkpointState(key) {
    const cp = CHECKPOINTS[key], examId = 'paper-' + cp.year, run = runFor(examId), ex = JB.exam(examId);
    const probs = ex ? ex.problems : [];
    const touched = probs.some((id) => status(id) !== 'new');
    if (key === 'A') {
      const p12 = probs.slice(0, 2);
      const ok = (id) => status(id) === 'solved' || (run && run.scores && (+run.scores[id] || 0) >= 7);
      const n = p12.filter(ok).length;
      return { taken: !!run || touched, reached: p12.length === 2 && n === 2, frac: n / 2, total: run ? runTotal(run) : null, examId };
    }
    const total = run ? runTotal(run) : null;
    return { taken: !!run || touched, reached: total != null && total >= cp.need, frac: total != null ? Math.min(1, total / cp.need) : 0, total, examId };
  }
  function checkpointExclusions() {
    const ex = new Set();
    for (const k of Object.keys(CHECKPOINTS)) { if (!checkpointState(k).taken) { const e = JB.exam('paper-' + CHECKPOINTS[k].year); if (e) e.problems.forEach((id) => ex.add(id)); } }
    return ex;
  }

  /* technique progress: coach ticks, or the whole chapter read */
  function techIsDone(t) {
    const s = cs();
    if (s.techDone && s.techDone[t.id]) return true;
    const ch = JB.chapter(t.ch);
    return !!(ch && JB.reading && JB.reading.frac && JB.reading.frac(ch) >= 1);
  }
  /* the accepted level check, or null (then everything below follows the book's plan unchanged) */
  const placed = () => (JB.placement ? JB.placement.active() : null);
  function chapterTechs(chId, half) {
    const all = (meta().techniques || []).filter((t) => t.ch === chId);
    if (!half) return all;
    const m = Math.ceil(all.length / 2);
    return half === 1 ? all.slice(0, m) : all.slice(m);
  }

  function pickProblems(f, n = 1) {
    const out = [];
    const list = meta().problems;
    const pl = f.anyLevel ? null : placed();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (f.kinds && !f.kinds.includes(p.kind)) continue;
      if (f.chs && !f.chs.includes(p.ch)) continue;
      if (f.area && p.area !== f.area) continue;
      if (f.years && !(p.year >= f.years[0] && p.year <= f.years[1])) continue;
      const least = pl && (p.kind === 'practice' || p.kind === 'example') ? pl.floor(p.ch) : 1; /* below the student's level */
      if (levelNum(p) < least) continue;
      if (f.levels && (levelNum(p) < f.levels[0] || levelNum(p) > Math.max(f.levels[1], least))) continue;
      if (f.minDiff && (p.diff || 0) < f.minDiff) continue;
      if (f.exclude && f.exclude.has(p.id)) continue;
      const s = status(p.id);
      const r = s === 'new' ? 0 : s === 'revisit' ? 1 : 9;
      if (r === 9) continue;
      out.push({ p, i, r });
    }
    out.sort((a, b) => a.r - b.r || (f.order === 'book' ? 0 : levelNum(a.p) - levelNum(b.p)) || a.i - b.i);
    return out.slice(0, n).map((x) => x.p);
  }
  function coveredChapters(w) {
    const s = new Set();
    for (const wk of meta().schedule || []) if (wk.week <= w) for (const it of wk.items) if (it.ch && JB.chapter(it.ch) && JB.chapter(it.ch).area) s.add(it.ch);
    return Array.from(s);
  }
  function parseLevels(target, phase) {
    const m = /Level\s*(\d)(?:\s*[–-]\s*(\d))?/.exec(target || '');
    if (m) return [+m[1], +(m[2] || m[1])];
    return phase === 1 ? [1, 2] : [2, 3];
  }

  /* ------------------------------------------------------------ analytics (shared by stats, plan, mission) */
  function problemValue(rec) {
    const a = rec.attempts || [];
    const saw = a.some((x) => x.sawSolution);
    if (rec.status === 'solved') return saw ? 0.6 : 1;
    if (rec.status === 'stuck') return 0.1;
    if (rec.status === 'revisit') return 0.4;
    const last = a[a.length - 1];
    if (last) return last.result === 'solved' ? (last.sawSolution ? 0.6 : 1) : last.result === 'partial' ? 0.5 : 0.1;
    return null;
  }
  const K_SMOOTH = 4, PRIOR = 0.3;
  const mastery = (x) => (x ? (x.sw + K_SMOOTH * PRIOR) / (x.w + K_SMOOTH) : null);
  function analytics() {
    const by = { area: {}, ch: {}, tech: {} }, hard = {}, durs = { all: [], area: {}, diff: {} }, hints = [];
    let n = 0;
    const add = (map, k, w, v) => { const x = (map[k] = map[k] || { w: 0, sw: 0, n: 0 }); x.w += w; x.sw += w * v; x.n++; };
    for (const [id, rec] of Object.entries(JB.progress.all())) {
      const l = JB.light(id); if (!l) continue;
      const v = problemValue(rec);
      for (const at of rec.attempts || []) {
        if (at.dur > 20) { const mn = at.dur / 60; durs.all.push(mn); (durs.area[l.area] = durs.area[l.area] || []).push(mn); (durs.diff[l.diff || 0] = durs.diff[l.diff || 0] || []).push(mn); }
        if (at.hints != null) hints.push(at.hints);
      }
      if (v == null) continue;
      n++;
      const w = l.diff || 2;
      if (l.area) add(by.area, l.area, w, v);
      for (const ch of l.topics && l.topics.length ? l.topics : [l.ch]) add(by.ch, ch, w, v);
      for (const t of l.tech || []) add(by.tech, t, w, v);
      if (l.area && (l.diff || 0) >= 3) { const h = (hard[l.area] = hard[l.area] || { n: 0, s: 0 }); h.n++; h.s += v >= 0.99 ? 1 : v >= 0.5 ? 0.5 : 0; }
    }
    const areaM = AREAS.map((a) => ({ a, m: mastery(by.area[a]), n: by.area[a] ? by.area[a].n : 0 }));
    /* before there is enough work to judge by, the level check says which area is weaker */
    const pl = placed();
    const rank = (x) => { if (!pl) return x.n ? x.m : 0.25; const b = by.area[x.a] || { w: 0, sw: 0 }; return (b.sw + K_SMOOTH * [0.1, 0.3, 0.5, 0.7][pl.level(x.a)]) / (b.w + K_SMOOTH); };
    const ranked = areaM.slice().sort((x, y) => rank(x) - rank(y) || x.n - y.n);
    return { n, by, hard, durs, hints, areaM, weakAreas: ranked.map((x) => x.a), enough: n >= 6 };
  }
  C.analytics = analytics;
  function estimate(an) {
    an = an || analytics();
    const runs = finishedRuns().filter((r) => runTotal(r) != null).slice(-3);
    const hardN = AREAS.reduce((s, a) => s + (an.hard[a] ? an.hard[a].n : 0), 0);
    const areaPts = AREAS.map((a) => { const h = an.hard[a] || { n: 0, s: 0 }; return 10 * (h.s + 2 * 0.3) / (h.n + 2); });
    const sum = areaPts.reduce((a, b) => a + b, 0);
    if (!runs.length && hardN < 6) return null;
    let center, spread, how;
    if (runs.length) {
      const mean = runs.reduce((s, r) => s + runTotal(r), 0) / runs.length;
      center = hardN >= 6 ? 0.65 * mean + 0.35 * sum : mean;
      spread = runs.length >= 3 ? 4 : runs.length === 2 ? 5 : 7;
      how = `Average of your last ${plural(runs.length, 'mock')} (${Math.round(mean)}/40)` + (hardN >= 6 ? `, blended with your solve rate on ${hardN} problems of difficulty 3 or more` : '') + `, widened by ±${spread} for uncertainty.`;
    } else {
      center = sum; spread = Math.round(8 - Math.min(3, hardN / 8));
      how = `No mock yet: ten points per area times your smoothed solve rate on ${hardN} problems of difficulty 3 or more, ±${spread}.`;
    }
    const lo = JB.clamp(Math.round(center - spread), 0, 40), hi = JB.clamp(Math.round(center + spread), 0, 40);
    return { lo, hi, how, runs: runs.length, hardN };
  }
  C.estimate = estimate;

  /* ------------------------------------------------------------ the mission */
  const KIND = {
    review: { icon: 'refresh', tag: 'Warm-up' }, summary: { icon: 'refresh', tag: 'Warm-up' }, cards: { icon: 'cards', tag: 'Warm-up' },
    tech: { icon: 'compass', tag: 'New material' }, read: { icon: 'read', tag: 'Reading' }, example: { icon: 'star', tag: 'Worked example' },
    problem: { icon: 'target', tag: 'One problem, written in full' }, attempt: { icon: 'target', tag: 'Problem attempt' },
    log: { icon: 'note', tag: 'Error log' }, mock: { icon: 'exam', tag: 'Mock exam' }, exam: { icon: 'exam', tag: 'Checkpoint' },
    mark: { icon: 'check', tag: 'Self-marking' }, rest: { icon: 'moon', tag: 'Rest' }, cheats: { icon: 'list', tag: 'Cheat sheets' },
  };
  function probItem(kind, p, minutes, note) {
    return {
      kind, key: kind + ':' + p.id, id: p.id, ch: p.ch, minutes,
      label: esc(p.title) + (p.src && p.src !== p.title && !/^JBMO-style$/.test(p.src) ? ` <span class="co-src">· ${esc(p.src)}</span>` : ''),
      sub: `${JB.areaBadge(p.area)} ${note ? esc(note) : esc(chShort(p.ch === 'ch27' || p.ch === 'ch28' || p.ch === 'ch29' ? (p.topics && p.topics[0]) || p.ch : p.ch))} ${JB.diffDots(p.diff)} ${JB.flagBadges(p.flags)}`,
      href: focusHref(p.id),
    };
  }
  function summaryAnchor(chId) { const c = JB.chapter(chId); const s = c && c.sections.find((x) => /summary/i.test(x.title)); return s ? s.id : ''; }
  function warmItem(dp, w, day, chList) {
    const due = JB.srs.due();
    if (due.length) return { kind: 'review', key: 'warm', minutes: dp.warm, href: '#review', label: `${plural(due.length, 'error-log problem')} due for review`, sub: 'Redo each from memory, then grade yourself honestly.' };
    const earlier = coveredChapters(w - 1).filter((c) => !chList.includes(c));
    if (earlier.length) {
      const ch = earlier[JB.hashStr('warm:' + day) % earlier.length];
      return { kind: 'summary', key: 'warm', ch, anchor: summaryAnchor(ch), minutes: dp.warm, href: chHash(ch, summaryAnchor(ch)), label: `Reread the summary of ${esc(chShort(ch))}`, sub: 'Then do two of its drills from memory, without looking.' };
    }
    const ch = chList[0] || 'ch01';
    return { kind: 'cards', key: 'warm', ch, minutes: dp.warm, href: chHash(ch), label: `Read “At a glance” for ${esc(chShort(ch))}`, sub: 'Guess what each tool is for before you meet it.' };
  }
  const logItem = (dp, weekly) => ({ kind: 'log', key: 'log', minutes: dp.log, href: '#review', label: weekly ? 'Reread your whole error log' : 'Compare with the model solution', sub: weekly ? 'The weekly reread the book asks for: every rule, once.' : 'Write one line per mistake, and one rule for next time.' });

  function buildMission(day) {
    const dp = dayPlan();
    const w = JB.plan.week(day);
    const wd = JB.plan.weekData(w) || { items: [], mocks: [], phase: 1, target: '' };
    const phase = wd.phase || 1;
    const idx = planIdx(day);
    const beyond = idx >= 112;
    const calDow = JB.parseDate(day).getDay();
    const wk = weekendDays();
    const weekend = wk.includes(calDow), longDay = calDow === wk[0];
    const planDay = JB.plan.dayOfWeek(day);
    const toGo = daysToJbmo();
    const exclude = checkpointExclusions();
    const an = analytics();
    const pl = placed();
    const base = { day, week: w, phase, phaseName: PHASE[phase].name, beyond, weekend, longDay, dayName: WEEKDAY[calDow], target: wd.target || '', items: [], kind: 'session', preset: 50 };

    if (toGo >= 0 && toGo <= 2) {
      return Object.assign(base, {
        kind: 'rest', title: toGo === 0 ? 'Contest day' : 'Rest before the contest',
        why: toGo === 0 ? 'Read every problem twice. Secure the two easiest first. Check at minute 240.' : 'The book’s last rule: two rest days. Nothing new now.',
        items: [
          { kind: 'cheats', key: 'cheats', minutes: 20, href: '#cheats', label: 'Glance at the cheat sheets, only if you want to', sub: 'No new problems. Nothing that could shake your confidence.' },
          { kind: 'rest', key: 'sleep', minutes: 0, href: '#home', label: 'Sleep early; pack pens, ruler, compass and water', sub: 'A rested mind is worth more than one more problem.' },
        ],
        start: { href: '#cheats', label: 'Open the cheat sheets' },
      });
    }

    /* weekend: checkpoint paper or mock exam */
    if (weekend) {
      /* after a level check that jumps ahead, the first long day is a real paper: short answers cannot show how well proofs are written */
      const since = pl && pl.week ? JB.daysBetween(pl.at, day) : 0;
      const skippedCp = since >= 1 && since <= 7 && !beyond ? Object.keys(CHECKPOINTS).filter((k) => CHECKPOINTS[k].week < w).pop() : null;
      const cp = wd.checkpoint || skippedCp;
      if (longDay && cp && !checkpointState(cp).taken && !(pl && pl.week && since === 0)) { /* not on the day of the check itself */
        const c = CHECKPOINTS[cp];
        return Object.assign(base, {
          kind: 'exam', preset: 270, title: `Checkpoint ${cp}: JBMO ${c.year}`,
          why: `${wd.checkpoint ? `End of week ${c.week}.` : 'Your level check skipped the first weeks; this confirms it.'} One real paper under exam conditions tells you more than a week of reading. Target: ${c.target}.`,
          items: [
            { kind: 'exam', key: 'cp', minutes: 270, href: '#paper-' + c.year, label: `JBMO ${c.year}, under exam conditions`, sub: 'Four and a half hours, no book, no notes, no calculator. Use the plan of Chapter 25.' },
            { kind: 'mark', key: 'cpmark', minutes: 30, href: '#paper-' + c.year, label: 'Mark it honestly, then read the solutions', sub: `Target: ${esc(c.target)}. If you miss it, next week goes to the area that cost most.` },
          ],
          start: { href: '#paper-' + c.year, label: 'Start the checkpoint' },
        });
      }
      if (phase >= 2 || beyond) {
        const planned = [];
        for (const x of meta().schedule || []) if (x.week <= w) planned.push(...(x.mocks || []));
        if (beyond) for (let n = 18; n <= 30; n++) planned.push(n);
        const next = planned.find((n) => !mockDone(n));
        if (next && JB.exam('mock-' + next)) {
          const ex = JB.exam('mock-' + next);
          return Object.assign(base, {
            kind: 'mock', preset: 270, mock: next, title: `Mock Exam ${next}`,
            why: `${ex.sub || 'JBMO style'}. Contest rules: one sitting, four and a half hours, the 270-minute plan.` + (beyond ? ' A reserve mock: you are past the sixteen weeks.' : ''),
            items: [
              { kind: 'mock', key: 'mock', minutes: 270, href: '#mock-' + next, label: `Mock Exam ${next}, contest rules`, sub: 'Read all four twice, secure the two easiest, write as you go, check at minute 240.' },
              { kind: 'mark', key: 'mockmark', minutes: 30, href: '#mock-' + next, label: 'Self-mark with the marking scheme', sub: 'Before you read any solution. Then log every lost point.' },
            ],
            start: { href: '#mock-' + next, label: 'Start the mock exam' },
          });
        }
      }
    }

    const chItems = (wd.items || []).filter((it) => it.ch && JB.chapter(it.ch) && JB.chapter(it.ch).area);
    const chList = chItems.map((it) => it.ch);
    const items = [];
    let title = '', primary = null;

    /* Phase 1 long weekend day: calm review of the week's examples */
    if (longDay && phase === 1 && !beyond) {
      const exs = pickProblems({ kinds: ['example'], chs: coveredChapters(w), order: 'book' }, 9999).filter((p) => p.ch && chList.concat(coveredChapters(w)).includes(p.ch));
      const fresh = pl ? chList.filter((c) => !pl.known(c)) : chList;
      const mine = exs.filter((p) => (fresh.length ? fresh : chList).includes(p.ch));
      const pickEx = (mine.length ? mine : exs).slice(0, 2);
      items.push(warmItem(dp, w, day, chList));
      pickEx.forEach((p) => items.push(Object.assign(probItem('example', p, 40, 'Redo it yourself before rereading the solution'), {})));
      items.push(logItem(dp, true));
      primary = pickEx[0] ? pickEx[0].id : null;
      return Object.assign(base, { kind: 'review', title: 'Calm review', why: 'Weekend in Phase 1: redo the worked examples you could not solve during the week, then reread the error log.', items, primary, preset: 50 });
    }

    const weakArea = an.enough || pl ? an.weakAreas[0] : null;
    if (w >= 11 || beyond) {
      /* past papers, shortlists, Level 3 */
      const texts = (wd.items || []).map((it) => it.text).join(' · ');
      items.push(w >= 15 ? { kind: 'summary', key: 'warm', minutes: dp.warm, href: chHash(an.weakAreas[0] ? (coveredChapters(16).find((c) => JB.chapter(c).area === an.weakAreas[0]) || 'ch01') : 'ch01', ''), label: 'One chapter summary from your weakest area', sub: 'Then two drills from memory.' } : warmItem(dp, w, day, []));
      if (w === 16 && !beyond) {
        items.push({ kind: 'cheats', key: 'cheats', minutes: 30, href: '#cheats', label: 'Cheat sheets and chapter summaries', sub: 'Light week: refresh, do not cram.' });
        const p = pickProblems({ kinds: ['practice'], levels: [2, 2], area: AREAS[(planDay - 1) % 4], exclude }, 1)[0];
        if (p) { items.push(probItem('problem', p, 30, 'Something you can finish: end on a solved problem')); primary = p.id; }
        items.push(logItem(dp, weekend));
        return Object.assign(base, { kind: 'light', title: 'Light week', why: 'The plan’s last week: cheat sheets, summaries, sleep. Confidence comes from what you already know.', items, primary, preset: 25 });
      }
      const order = an.weakAreas.length ? an.weakAreas : AREAS;
      const second = /second-weakest/.test(texts) ? order[1] : null;
      let attemptP = null;
      if (/Shortlist/.test(texts) || beyond) {
        const area = /mixed/.test(texts) || beyond ? AREAS[(planDay - 1) % 4] : second || order[0];
        attemptP = pickProblems({ kinds: ['shortlist'], area, exclude }, 1)[0];
        if (attemptP) items.push(probItem('attempt', attemptP, dp.newMat, `Shortlist · ${JB.AREAS[area]}${!/mixed/.test(texts) && !beyond ? (second ? ', your second-weakest area' : ', your weakest area') : ''}`));
      }
      if (!attemptP && /Level 3/.test(texts)) {
        const area = /all areas/.test(texts) ? AREAS[(planDay - 1) % 4] : order[0];
        attemptP = pickProblems({ kinds: ['practice'], levels: [3, 3], area, exclude }, 1)[0];
        if (attemptP) items.push(probItem('attempt', attemptP, dp.newMat, `Level 3 · ${JB.AREAS[area]}`));
      }
      const yr = /(\d{4})\s*[–-]\s*(\d{4})/.exec(texts);
      let paperP = null;
      if (yr) {
        paperP = pickProblems({ kinds: ['paper'], years: [+yr[1], +yr[2]], exclude, order: 'book' }, 1)[0];
        if (paperP) items.push(probItem('problem', paperP, dp.problem + (attemptP ? 0 : 30), 'Past paper: write it as if for a marker'));
      }
      if (!attemptP && !paperP) {
        const p = pickProblems({ kinds: ['practice', 'shortlist'], levels: [2, 3], area: order[0], exclude }, 1)[0];
        if (p) { items.push(probItem('problem', p, dp.problem, 'Write it as if for a marker')); paperP = p; }
      }
      items.push(logItem(dp, weekend && !longDay));
      primary = (attemptP || paperP || {}).id || null;
      title = attemptP && paperP ? 'One attempt, one write-up' : paperP && paperP.kind === 'paper' ? `Past papers, ${yr ? yr[1] + '–' + yr[2] : ''}` : 'Hard problems';
      return Object.assign(base, { title, why: texts, items, primary, preset: 50 });
    }

    /* weeks 1-10: the book's two-hour session */
    const newItems = pl ? chItems.filter((it) => !pl.known(it.ch)) : chItems; /* chapters the level check did not pass */
    const learn = newItems.length ? newItems : chItems;
    const todayIt = learn.length ? learn[(planDay - 1) % learn.length] : null;
    const todayCh = todayIt ? todayIt.ch : 'ch01';
    const half = todayIt && /first half/.test(todayIt.text) ? 1 : todayIt && /second half/.test(todayIt.text) ? 2 : 0;
    items.push(warmItem(dp, w, day, chList));

    let readIt = (wd.items || []).find((it) => /^read /.test(it.text) && it.ch);
    if (!readIt && pl && pl.week === w && w > 3) readIt = { ch: 'ch24', text: 'read 24 Writing Proofs' }; /* week 3 was skipped, its proof chapter is not */
    const readCh = readIt && JB.chapter(readIt.ch);
    const readOpen = readCh && !(JB.reading && JB.reading.frac && JB.reading.frac(readCh) >= 1) && !(cs().ticks || {})['read:' + readIt.ch];
    if (readOpen && planDay >= 4) {
      items.push({ kind: 'read', key: 'read:' + readIt.ch, ch: readIt.ch, minutes: dp.newMat, href: chHash(readIt.ch), label: `Read ${esc(chShort(readIt.ch))}`, sub: 'This week’s reading chapter. Slowly, with a pencil.' });
    } else {
      const open = (c, h) => chapterTechs(c, h).find((x) => !techIsDone(x));
      let t = null, why = '';
      if (pl) {
        /* a chapter missed in the check comes back twice a week; when the whole week is already known, use it for what is not */
        const free = !newItems.length;
        if (free || planDay === 2 || planDay === 5) for (const c of pl.catchUp) { if (!chList.includes(c)) t = open(c); if (t) { why = 'Catch-up: a question of this chapter went wrong in your level check. '; break; } }
        if (!t && free) for (const c of coveredChapters(16)) { if (!pl.known(c)) t = open(c); if (t) { why = 'You already know this week’s chapters, so today goes to a chapter that is new for you. '; break; } }
      }
      if (!t && !(pl && pl.known(todayCh))) t = open(todayCh, half);
      if (!t) for (const c of chList) { if (pl && pl.known(c)) continue; t = open(c); if (t) break; }
      if (t) {
        items.push({ kind: 'tech', key: 'tech:' + t.id, techId: t.id, ch: t.ch, anchor: t.anchor, minutes: dp.newMat, href: chHash(t.ch, t.anchor), label: `${esc(t.num)} · ${texify(t.title)}`, sub: why + 'Read the technique box, do its drill, then try the worked example for 15–20 minutes before its solution.' });
      } else {
        const ex = pickProblems({ kinds: ['example'], chs: chList.length ? chList : [todayCh], order: 'book' }, 1)[0];
        if (ex) items.push(probItem('example', ex, dp.newMat, 'Try it yourself for 20 minutes before reading the solution'));
      }
    }

    const levels = parseLevels(wd.target, phase);
    let p = null, note = '';
    const weakDay = weakArea && w >= 5 && (planDay === 3 || planDay === 6);
    if (weakDay) {
      const chs = coveredChapters(w).filter((c) => JB.chapter(c).area === weakArea);
      p = pickProblems({ kinds: ['practice'], chs, levels: [2, 3], exclude }, 1)[0];
      if (p) note = `Weakest area (${JB.AREAS[weakArea]}): the book’s extra weekly session`;
    }
    if (!p && pl && (planDay === 2 || planDay === 5)) { /* keep a passed chapter sharp with its hard problems */
      p = pickProblems({ kinds: ['practice'], chs: chList.filter(pl.known), levels: [3, 3], exclude }, 1)[0];
      if (p) note = `Level 3 · you passed ${chShort(p.ch)} in the level check, so only its hard problems`;
    }
    if (!p) p = pickProblems({ kinds: ['practice'], chs: [todayCh], levels, exclude }, 1)[0];
    if (!p) p = pickProblems({ kinds: ['practice'], chs: chList, levels, exclude }, 1)[0];
    if (!p) p = pickProblems({ kinds: ['practice'], chs: coveredChapters(w), levels: [levels[0], 3], exclude }, 1)[0];
    if (!p && pl) p = pickProblems({ kinds: ['practice'], chs: coveredChapters(w), exclude, anyLevel: true }, 1)[0];
    if (p) { items.push(probItem('problem', p, dp.problem, note || `${p.level ? p.level.split('·')[0].trim() : 'Practice'} · write it as if for a marker`)); primary = p.id; }
    items.push(logItem(dp, weekend && !longDay));
    title = JB.chapter(todayCh) ? JB.chapter(todayCh).title : 'Today';
    return Object.assign(base, { title, why: wd.target ? 'Target this week: ' + plain(wd.targetHtml || wd.target) : '', items, primary, todayCh, preset: 50 });
  }

  function decorate(m) {
    const ticks = (cs().ticks || {})[m.day] || [];
    const s = cs();
    for (const it of m.items) {
      let done = ticks.includes(it.key);
      if (!done && it.id) { const r = JB.progress.get(it.id); if (r.status !== 'new' && r.statusAt && JB.dateKey(new Date(r.statusAt)) === m.day) done = true; }
      if (!done && it.techId && s.techDone && s.techDone[it.techId] === m.day) done = true;
      if (!done && (it.kind === 'mock') && m.mock && mockDone(m.mock)) done = true;
      if (!done && it.kind === 'review' && JB.srs.due().length === 0 && Object.values(JB.srs.all()).some((r) => r.last === m.day)) done = true;
      it.done = done;
    }
    m.minutes = m.items.reduce((a, it) => a + (it.minutes || 0), 0);
    m.doneCount = m.items.filter((it) => it.done).length;
    return m;
  }

  C.nextMission = function (opts = {}) {
    const day = opts.day || JB.today();
    const key = [day, JB.plan.start() || '', dayPlan().weekend, jbmoDate(), JB.version, 4].join('|');
    const s = cs();
    if (!opts.fresh && s.mission && s.mission.key === key && s.mission.data) return decorate(JSON.parse(JSON.stringify(s.mission.data)));
    let m;
    try { m = buildMission(day); } catch (e) { console.error(e); m = { day, week: JB.plan.week(day), phase: 1, phaseName: 'Learn', title: 'Today', why: '', items: [], kind: 'session' }; }
    csUpdate((x) => { x.mission = { key, data: m }; });
    return decorate(JSON.parse(JSON.stringify(m)));
  };
  C.resetMission = () => csUpdate((x) => { delete x.mission; });
  function toggleTick(m, key, on) {
    csUpdate((s) => {
      const t = (s.ticks = s.ticks || {});
      const list = (t[m.day] = t[m.day] || []);
      const i = list.indexOf(key);
      if (on && i < 0) list.push(key); if (!on && i >= 0) list.splice(i, 1);
      const it = m.items.find((x) => x.key === key);
      if (it && it.techId) { s.techDone = s.techDone || {}; if (on) s.techDone[it.techId] = m.day; else delete s.techDone[it.techId]; }
      if (it && it.kind === 'read') { if (on) t['read:' + it.ch] = m.day; else delete t['read:' + it.ch]; }
      for (const k of Object.keys(t)) if (/^\d{4}-/.test(k) && JB.daysBetween(k, m.day) > 60) delete t[k];
    });
  }

  /* ------------------------------------------------------------ #home */
  function topPills() {
    const p = JB.profile.get();
    const d = daysToJbmo();
    const streak = JB.activity.streak();
    const todayOk = JB.activity.counts(JB.today());
    const cd = d > 0 ? `<b>${d}</b> ${d === 1 ? 'day' : 'days'} to the JBMO` : d === 0 ? '<b>Today</b> is the JBMO' : 'Set your next JBMO date';
    return `<div class="co-pills">
      <a class="co-pill" href="#prefs~set-date" title="JBMO on ${esc(JB.fmtDate(jbmoDate(), { day: 'numeric', month: 'long', year: 'numeric' }))}">${JB.icon('clock')}<span>${cd}${!p.jbmoExact ? ' <i class="co-pill-q">· set your exact date</i>' : ''}</span></a>
      <a class="co-pill${todayOk ? ' on' : ''}" href="#me" title="One problem or ten focused minutes keeps a day">${JB.icon('flame')}<span>${streak ? `<b>${streak}</b>-day streak` : 'Start a streak today'}${todayOk ? ' · today counts' : ''}</span></a>
    </div>`;
  }
  function itemRow(it, i) {
    const k = KIND[it.kind] || KIND.problem;
    return `<li class="co-item${it.done ? ' done' : ''}" data-key="${esc(it.key)}" style="--i:${i}">
      <button class="co-tick" type="button" aria-pressed="${it.done ? 'true' : 'false'}" aria-label="Mark step ${i + 1} done">${JB.icon('check')}</button>
      <a class="co-item-b" href="${esc(it.href || '#home')}">
        <span class="co-item-k">${JB.icon(k.icon)}<span>${esc(k.tag)}</span>${it.minutes ? `<span class="co-item-m">${it.minutes} min</span>` : ''}</span>
        <span class="co-item-l">${it.label}</span>
        ${it.sub ? `<span class="co-item-s">${it.sub}</span>` : ''}
      </a></li>`;
  }
  function missionCard(m) {
    const allDone = m.items.length && m.doneCount === m.items.length;
    const startBtn = m.start
      ? `<a class="btn btn-primary btn-xl co-start" href="${esc(m.start.href)}">${JB.icon('play')}<span>${esc(m.start.label)}</span></a>`
      : m.primary ? `<button class="btn btn-primary btn-xl co-start" type="button" data-start>${JB.icon('play')}<span>Start</span><small>${PRESETS[m.preset] ? PRESETS[m.preset].work + ' min focus' : ''}</small></button>` : '';
    const h = Math.floor(m.minutes / 60), mm = m.minutes % 60;
    return `<section class="co-mission rise" aria-labelledby="co-mt">
      <div class="co-m-top">
        <div class="co-m-eye"><span class="co-m-ph co-ph${m.phase}">${m.beyond ? 'Reserve' : 'Week ' + m.week + ' of 16'}</span><span>${esc(m.phaseName)} · ${esc(m.dayName || '')}</span></div>
        <div class="co-m-prog" title="${m.doneCount} of ${m.items.length} done">${ringSvg(40, 4, 'co-m-ring')}<span>${m.doneCount}/${m.items.length}</span></div>
      </div>
      <div class="co-m-kicker">Today’s mission</div>
      <h1 id="co-mt" class="co-m-title">${esc(m.title)}</h1>
      ${m.why ? `<p class="co-m-why">${esc(m.why)}</p>` : ''}
      <ol class="co-items">${m.items.map(itemRow).join('')}</ol>
      <div class="co-m-foot">
        ${allDone ? `<p class="co-m-done">${JB.icon('check')} Today’s mission is done. That is a real day of training; rest well.</p>` : ''}
        ${startBtn}
        <div class="co-m-total">${m.minutes ? `About ${h ? h + ' h' : ''}${h && mm ? ' ' : ''}${mm ? mm + ' min' : ''} in ${plural(m.items.length, 'step')}` : ''}</div>
      </div>
    </section>`;
  }
  function timeline(m) {
    const dp = dayPlan();
    const rows = [];
    let t;
    const add = (min, what, kind) => { if (!min) return; rows.push({ a: t, b: t + min, what, kind }); t += min; };
    if (!m.weekend) {
      rows.push({ a: toMin(dp.schoolStart), b: toMin(dp.schoolEnd), what: 'School', kind: 'school' });
      t = toMin(dp.schoolEnd);
      add(+dp.rest, 'Lunch and rest, away from screens', 'rest');
      add(+dp.homework, 'Homework first, so the evening is free', 'home');
      add(+dp.gap, 'A short walk, water, phone into another room', 'rest');
    } else t = toMin(dp.weekendStart);
    const olyStart = t;
    if (m.kind === 'mock' || m.kind === 'exam') { add(270, 'Exam: four and a half hours, contest rules', 'exam'); add(45, 'Lunch and a real break', 'rest'); add(30, 'Self-mark with the marking scheme, then solutions', 'log'); }
    else for (const it of m.items) if (it.minutes) add(it.minutes, (KIND[it.kind] || KIND.problem).tag + ': ' + plain(it.label), it.kind);
    rows.push({ a: t, b: null, what: `Free. Screens off and sleep by ${dp.sleep}`, kind: 'rest' });
    return `<ol class="co-tl">${rows.map((r) => `<li class="co-tl-r k-${r.kind}${r.a === olyStart && r.kind !== 'rest' ? ' co-tl-start' : ''}"><span class="co-tl-t">${fmtClock(r.a)}${r.b != null ? '–' + fmtClock(r.b) : ''}</span><span class="co-tl-d"></span><span class="co-tl-w">${esc(r.what)}</span></li>`).join('')}</ol>
      <p class="co-tl-note muted small">${m.weekend ? 'Weekend day.' : 'School day.'} Times come from your day plan; change them in <a href="#prefs~day-plan">Settings</a>.</p>`;
  }
  /* rendering again in place: start from a new element, so the old listeners go with the old one */
  const fresh = (el) => { const d = document.createElement('div'); el.replaceWith(d); return d; };
  function renderHome(el) {
    const p = JB.profile.get();
    if (!p.why && !p.onboarded) return renderOnboarding(el);
    JB.shell.title('Today');
    const m = C.nextMission();
    const parked = (JB.store.get('parking', []) || []).filter((x) => !x.done).length;
    el.innerHTML = `<div class="page co-home">
      ${topPills()}
      ${p.why ? `<p class="co-why"><span class="co-why-l">Why I’m doing this</span>${esc(p.why)}</p>` : ''}
      ${lineHtml(JB.today())}
      ${JB.placement ? JB.placement.homeCard() : ''}
      ${missionCard(m)}
      <details class="co-day card-flat"${cs().dayOpen ? ' open' : ''}><summary><span>${JB.icon('clock')} Today’s plan</span><span class="muted small">${m.weekend ? 'weekend' : 'after school'}</span></summary>${timeline(m)}</details>
      ${parked ? `<p class="co-parked"><a href="#me~parking">${JB.icon('note')} ${plural(parked, 'parked thought')} waiting in Progress</a></p>` : ''}
    </div>`;
    setRing($('.co-m-ring', el), m.items.length ? m.doneCount / m.items.length : 0);
    JB.typeset(el);
    const day = $('.co-day', el);
    day.addEventListener('toggle', () => csUpdate((s) => { s.dayOpen = day.open; }));
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-lv-later]')) { JB.placement.update((s) => { s.dismissed = true; }); const c = $('.lv-card', el); if (c) c.remove(); JB.ui.note('You can take it any time from Settings.'); return; }
      const tick = e.target.closest('.co-tick');
      if (tick) {
        const li = tick.closest('.co-item'); const on = tick.getAttribute('aria-pressed') !== 'true';
        toggleTick(m, li.dataset.key, on);
        tick.setAttribute('aria-pressed', String(on)); li.classList.toggle('done', on);
        if (on) JB.fx.tap();
        const n = $$('.co-item.done', el).length;
        setRing($('.co-m-ring', el), n / m.items.length);
        $('.co-m-prog span', el).textContent = n + '/' + m.items.length;
        if (n === m.items.length) { JB.fx.chime(); renderHome(fresh(el)); }
        return;
      }
      if (e.target.closest('[data-start]')) C.startFocus({ problemId: m.primary, presetMin: m.preset });
    });
    JB.key('s', () => { const b = $('.co-start', el); if (b) b.click(); }, 'Start today’s mission');
  }

  /* first launch: three gentle steps inside the page */
  function renderOnboarding(el) {
    JB.shell.title('Welcome');
    const st = { step: 1, why: '', date: JB.profile.get().jbmoDate || defaultJbmo(), mode: JB.placement ? 'level' : 'today', week: 1 };
    const draw = () => {
      const weeks = Math.floor(JB.daysBetween(JB.today(), st.date) / 7);
      const body = st.step === 1 ? `
          <h1>Why are you doing this?</h1>
          <p class="co-ob-p">One sentence, in your own words. You will see it before every focus session, when it is easier to stop than to go on.</p>
          <textarea id="ob-why" maxlength="220" rows="3" placeholder="e.g. I want to find out how far I can go when I really try.">${esc(st.why)}</textarea>
          <div class="co-ob-a"><span></span><button class="btn btn-primary btn-lg" data-next ${st.why.trim().length < 3 ? 'disabled' : ''}>Next</button></div>`
        : st.step === 2 ? `
          <h1>When is your JBMO?</h1>
          <p class="co-ob-p">The date of the 2027 JBMO has not been announced yet. It is usually in late June, so that is the default. Set your exact date when it is published; you can change it any time in Settings.</p>
          <label class="field"><span class="label">Contest date</span><input type="date" id="ob-date" value="${esc(st.date)}" min="${JB.today()}"></label>
          <p class="co-ob-note">${weeks > 0 ? `That is about <b>${weeks} weeks</b> away.` : 'Pick a date in the future.'}</p>
          <div class="co-ob-a"><button class="btn btn-ghost" data-back>Back</button><button class="btn btn-primary btn-lg" data-next ${weeks > 0 ? '' : 'disabled'}>Next</button></div>`
        : `
          <h1>Where do you start?</h1>
          <p class="co-ob-p">The plan has sixteen weeks of about two hours a day, in three phases: learn, consolidate, exam.</p>
          <div class="co-ob-choice" role="radiogroup">
            ${JB.placement ? `<button type="button" role="radio" class="co-opt${st.mode === 'level' ? ' on' : ''}" aria-checked="${st.mode === 'level'}" data-mode="level"><b>Find my level first</b><span>A short check in each area, 8 to 32 questions. The plan then skips what you already know.</span></button>` : ''}
            <button type="button" role="radio" class="co-opt${st.mode === 'today' ? ' on' : ''}" aria-checked="${st.mode === 'today'}" data-mode="today"><b>Start at week 1 today</b><span>Inequalities and divisibility first.</span></button>
            <button type="button" role="radio" class="co-opt${st.mode === 'later' ? ' on' : ''}" aria-checked="${st.mode === 'later'}" data-mode="later"><b>I am already in week <select id="ob-week" aria-label="Current week">${Array.from({ length: 16 }, (_, i) => `<option${st.week === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></b><span>Week ${st.week}: ${esc(((JB.plan.weekData(st.week) || {}).items || []).map((x) => x.text).join(', '))}</span></button>
          </div>
          <p class="co-ob-note">${weeks > 16 ? `You have about ${weeks} weeks: more than the sixteen the plan needs. The extra weeks become reserve weeks with mocks 18–30 and Level 3 problems (Chapter 26, “More time”).` : weeks > 0 ? `You have about ${weeks} weeks. ${weeks < 12 ? 'Chapter 26 suggests drills, worked examples and Level 2 only in Phase 1, then mocks.' : 'That fits the plan.'}` : ''}</p>
          <div class="co-ob-a"><button class="btn btn-ghost" data-back>Back</button><button class="btn btn-primary btn-lg" data-done>${st.mode === 'level' ? 'Find my level' : 'Begin'}</button></div>`;
      el.innerHTML = `<div class="page co-ob">
        <div class="co-ob-brand"><span class="co-ob-mark">40<i>/</i>40</span><span class="muted small">Forty out of Forty</span></div>
        <div class="co-ob-steps" aria-label="Step ${st.step} of 3">${[1, 2, 3].map((i) => `<i class="${i <= st.step ? 'on' : ''}"></i>`).join('')}</div>
        <div class="co-ob-card rise">${body}</div>
        ${lineHtml(JB.today())}
      </div>`;
      const ta = $('#ob-why', el);
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.addEventListener('input', () => { st.why = ta.value; $('[data-next]', el).disabled = st.why.trim().length < 3; }); ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && st.why.trim().length >= 3) { e.preventDefault(); st.step = 2; draw(); } }); }
      const di = $('#ob-date', el);
      if (di) di.addEventListener('change', () => { if (/^\d{4}-\d{2}-\d{2}$/.test(di.value)) { st.date = di.value; st.dateSet = true; draw(); } });
      const ws = $('#ob-week', el);
      if (ws) { ws.addEventListener('click', (e) => e.stopPropagation()); ws.addEventListener('change', () => { st.week = +ws.value; st.mode = 'later'; draw(); }); }
    };
    el.onclick = (e) => {
      if (e.target.closest('[data-next]')) { st.step++; draw(); }
      else if (e.target.closest('[data-back]')) { st.step--; draw(); }
      else if (e.target.closest('[data-mode]')) { st.mode = e.target.closest('[data-mode]').dataset.mode; draw(); }
      else if (e.target.closest('[data-done]')) {
        const start = st.mode === 'later' ? JB.addDays(JB.today(), -7 * (st.week - 1)) : JB.today();
        JB.profile.set({ why: st.why.trim(), jbmoDate: st.date, jbmoExact: !!st.dateSet, startDate: start, onboarded: true });
        C.resetMission();
        el.onclick = null;
        if (st.mode === 'level') return JB.go('level');
        renderHome(el);
        window.scrollTo(0, 0);
      }
    };
    draw();
  }

  /* ------------------------------------------------------------ #focus */
  let pending = null;
  let S = null;
  C._timeScale = 1;
  C.startFocus = function ({ problemId, presetMin } = {}) {
    pending = { problemId, presetMin };
    JB.go(problemId ? 'focus-' + JB.idToHash(problemId) : 'focus');
  };
  C._session = () => S;

  const Noise = {
    src: null, gain: null,
    start() {
      const a = JB.fx.audio(); if (!a) return false;
      if (this.src) return true;
      const len = a.sampleRate * 6, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const wv = Math.random() * 2 - 1; last = (last + 0.02 * wv) / 1.02; d[i] = last * 3.5; }
      const fade = Math.floor(a.sampleRate * 0.05);
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] *= k; d[len - 1 - i] *= k; }
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
      const g = a.createGain(); g.gain.setValueAtTime(0, a.currentTime); g.gain.linearRampToValueAtTime(0.22, a.currentTime + 1.5);
      src.connect(lp).connect(g).connect(a.destination); src.start();
      this.src = src; this.gain = g; return true;
    },
    stop() {
      const a = JB.fx.audio(); const src = this.src, g = this.gain;
      this.src = null; this.gain = null;
      if (!src || !a) return;
      try { g.gain.cancelScheduledValues(a.currentTime); g.gain.setValueAtTime(g.gain.value, a.currentTime); g.gain.linearRampToValueAtTime(0, a.currentTime + 0.4); src.stop(a.currentTime + 0.45); } catch (e) { /* already stopped */ }
    },
    on() { return !!this.src; },
  };

  function focusSec() {
    if (!S) return 0;
    const now = Date.now();
    const cur = S.state === 'work' ? S.acc + (S.running ? now - S.t0 : 0) : 0;
    return (S.workDone + cur) / 1000;
  }
  function awaySec() { if (!S) return 0; return (S.away + (S.awayStart ? Date.now() - S.awayStart : 0)) / 1000; }
  function scoreNow() {
    const w = focusSec(); if (w < 30) return null;
    const present = JB.clamp((w - awaySec()) / w, 0, 1);
    return JB.clamp(Math.round(100 * present - 5 * S.leaves), 0, 100);
  }

  async function mountProblem(host, id, minSec) {
    if (JB.problemView && typeof JB.problemView.mount === 'function') {
      try {
        const ctrl = await JB.problemView.mount(host, id, { mode: 'focus', minStruggleSec: minSec, onStatus: (st) => { if (S) S.pvStatus = st; } });
        if (ctrl) return ctrl;
      } catch (e) { /* fall back to the simple view below */ }
    }
    return fallbackProblem(host, id, minSec);
  }
  async function fallbackProblem(host, id, minSec) {
    const l = JB.light(id) || {};
    const p = await JB.problem(id);
    const ladder = p.ladder && p.ladder.length ? p.ladder : (p.hints || []).map((h, i) => ({ label: 'Hint ' + (i + 1), html: h }));
    const figs = (p.figs || []).filter((f) => !String(p.st || '').includes(f)).map(JB.figHtml).join('');
    host.innerHTML = `<article class="fx-p">
      <div class="fx-p-h">${JB.areaBadge(l.area)}<span class="fx-p-t">${esc(l.title || id)}</span>${JB.diffDots(l.diff)}</div>
      <div class="fx-p-s">${esc(l.src || '')} ${JB.flagBadges(l.flags)}</div>
      <div class="prose fx-p-st">${p.st || ''}${figs}</div>
      <div class="fx-p-hints"></div>
      <div class="fx-p-act">
        ${ladder.length ? `<button class="btn" type="button" data-fx="hint">${JB.icon('hint')}<span>Hint 1 of ${ladder.length}</span></button>` : ''}
        <button class="btn btn-ghost" type="button" data-fx="sol" disabled>${JB.icon('eye')}<span class="fx-p-lock">Solution</span></button>
      </div>
      <div class="fx-p-sol prose" hidden><h3>Solution</h3>${p.sol || '<p class="muted">No written solution in the book for this one.</p>'}</div>
    </article>`;
    JB.typeset(host);
    let used = 0, saw = false, unlocked = false;
    const hb = $('[data-fx=hint]', host), sb = $('[data-fx=sol]', host), lock = $('.fx-p-lock', host);
    const nextHint = () => {
      if (used >= ladder.length) return;
      const h = ladder[used++];
      const d = document.createElement('div'); d.className = 'fx-hint rise';
      d.innerHTML = `<div class="fx-hint-l">${esc(h.label || 'Hint ' + used)}</div><div class="prose">${h.html || ''}</div>`;
      $('.fx-p-hints', host).appendChild(d); JB.typeset(d);
      if (hb) { if (used >= ladder.length) { hb.disabled = true; hb.lastElementChild.textContent = 'No more hints'; } else hb.lastElementChild.textContent = `Hint ${used + 1} of ${ladder.length}`; }
      d.scrollIntoView({ block: 'nearest', behavior: JB.reducedMotion() ? 'auto' : 'smooth' });
    };
    if (hb) hb.addEventListener('click', nextHint);
    sb.addEventListener('click', () => { if (!unlocked) return; saw = true; $('.fx-p-sol', host).hidden = false; sb.hidden = true; JB.typeset($('.fx-p-sol', host)); });
    return {
      destroy() {}, hintsUsed: () => used, sawSolution: () => saw, nextHint,
      tick(sec) {
        if (unlocked) return;
        const left = minSec - sec;
        if (left <= 0) { unlocked = true; sb.disabled = false; lock.textContent = 'Show the solution'; }
        else lock.textContent = 'Solution in ' + JB.fmtMin(left);
      },
    };
  }

  function focusRoute(el, param) {
    teardown(false);
    const pend = pending; pending = null;
    let pid = param ? JB.hashToId(param) : pend && pend.problemId;
    if (!pid || !JB.light(pid)) {
      const m = C.nextMission();
      pid = m.primary || (pickProblems({ kinds: ['practice'], levels: [1, 2] }, 1)[0] || meta().problems[0]).id;
    }
    const presetMin = (pend && PRESETS[pend.presetMin] && pend.presetMin) || cs().lastPreset || 50;
    JB.shell.title('Focus');
    S = {
      id: JB.uid(), pid, preset: PRESETS[presetMin] ? +presetMin : 50, state: 'setup', running: false, t0: 0, acc: 0, workDone: 0,
      leaves: 0, away: 0, awayStart: 0, rounds: 0, startT: 0, goal: '', ctrl: null, pvStatus: null, timer: null, ritualT0: 0,
      noise: !!JB.settings().ambient, el, alts: [], altI: 0, wake: null,
    };
    const l = JB.light(pid);
    const sameKind = pickProblems({ kinds: [l.kind], chs: [l.ch], exclude: new Set([pid]) }, 6);
    S.alts = [pid].concat(sameKind.map((x) => x.id));
    JB.problem(pid).catch(() => {});
    const why = JB.profile.get().why;
    el.innerHTML = `<div class="fx" data-state="setup">
      <header class="fx-bar">
        <a class="btn btn-ghost btn-sm fx-exit" href="#home">${JB.icon('back')}<span>Today</span></a>
        <div class="fx-clock" aria-live="off"><span class="fx-round"></span><b class="fx-time">--:--</b><span class="fx-bar-prog"><i></i></span></div>
        <div class="fx-tools">
          <button class="btn btn-ghost btn-icon" type="button" data-act="pause" aria-label="Pause (Space)" title="Pause (Space)">${JB.icon('pause')}</button>
          <button class="btn btn-ghost btn-icon" type="button" data-act="hint" aria-label="Next hint (H)" title="Next hint (H)">${JB.icon('hint')}</button>
          <button class="btn btn-ghost btn-icon" type="button" data-act="park" aria-label="Park a thought (P)" title="Park a thought (P)">${JB.icon('note')}</button>
          <button class="btn btn-ghost btn-icon fx-noise" type="button" data-act="noise" aria-pressed="false" aria-label="Brown noise" title="Brown noise">${JB.icon('mute')}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-act="end" title="End session (Esc)">End</button>
        </div>
      </header>

      <section class="fx-sec fx-setup">
        <div class="fx-narrow">
          <div class="eyebrow">Focus session</div>
          <h1 class="fx-h">One problem. One timer.</h1>
          <div class="fx-pick card" aria-live="polite"></div>
          <div class="fx-presets" role="radiogroup" aria-label="Session length">
            ${Object.entries(PRESETS).map(([k, p]) => `<button type="button" role="radio" class="fx-preset${+k === S.preset ? ' on' : ''}" aria-checked="${+k === S.preset}" data-preset="${k}"><b>${esc(p.label)}</b><span class="fx-preset-n">${esc(p.name)}</span><span class="fx-preset-b">${esc(p.blurb)}</span></button>`).join('')}
          </div>
          <label class="toggle fx-amb"><span>${JB.icon('sound')} Brown noise during the session <span class="muted small">(soft, generated on this device)</span></span><input type="checkbox" data-amb ${S.noise ? 'checked' : ''}></label>
          <button class="btn btn-primary btn-xl fx-go" type="button" data-act="begin">${JB.icon('play')}<span>Begin</span></button>
          <p class="fx-note muted small">A 30-second ritual comes first; you can skip it. The solution unlocks after ${Math.round(600 / 60)} minutes of honest struggle.</p>
        </div>
      </section>

      <section class="fx-sec fx-ritual" hidden>
        <div class="fx-narrow fx-center">
          <div class="fx-ring-wrap">${ringSvg(184, 6, 'fx-rit-ring')}<div class="fx-ring-in"><b class="fx-rit-n">30</b><span>sec</span></div></div>
          ${why ? `<blockquote class="fx-why">${esc(why)}</blockquote>` : ''}
          <ul class="fx-checks">
            <li><button type="button" class="fx-check" aria-pressed="false">${JB.icon('check')}<span>Phone in another room, or face down and silent</span></button></li>
            <li><button type="button" class="fx-check" aria-pressed="false">${JB.icon('check')}<span>Water within reach</span></button></li>
            <li><button type="button" class="fx-check" aria-pressed="false">${JB.icon('check')}<span>Paper and pencil ready; nothing else open</span></button></li>
          </ul>
          <label class="field fx-goal"><span class="label">Goal for this session</span><input type="text" maxlength="140" placeholder="e.g. find the equality case and write a full proof" data-goal></label>
          <div class="row fx-rit-a"><button class="btn btn-ghost" type="button" data-act="skip">Skip</button><button class="btn btn-primary btn-lg" type="button" data-act="start">Begin now</button></div>
        </div>
      </section>

      <section class="fx-sec fx-work" hidden>
        <div class="fx-read">
          <p class="fx-goal-line" hidden></p>
          <div class="fx-prob" tabindex="-1"></div>
          <div class="fx-paused" hidden><div>${JB.icon('pause')}<b>Paused</b><span>Space or the button to continue. Paused time does not count.</span><button class="btn btn-primary" type="button" data-act="pause">Resume</button></div></div>
        </div>
      </section>

      <section class="fx-sec fx-break" hidden>
        <div class="fx-narrow fx-center">
          <div class="eyebrow">Break</div>
          <div class="fx-ring-wrap">${ringSvg(184, 6, 'fx-brk-ring')}<div class="fx-ring-in"><b class="fx-brk-n">5:00</b><span>to rest</span></div></div>
          <p class="fx-brk-t"></p>
          <ul class="fx-tips"><li>Stand up and look at something far away.</li><li>Drink water.</li><li>Do not open a feed: it follows you back into the problem.</li></ul>
          <div class="row fx-rit-a"><button class="btn btn-ghost" type="button" data-act="finish">End session</button><button class="btn btn-primary btn-lg" type="button" data-act="round">Next round</button></div>
        </div>
      </section>

      <section class="fx-sec fx-end" hidden></section>

      <div class="fx-park" hidden role="dialog" aria-label="Park a thought">
        <label class="label" for="fx-park-in">Park a stray thought. It will wait for you in Progress.</label>
        <input id="fx-park-in" type="text" maxlength="200" autocomplete="off" placeholder="e.g. reply to Sami about Thursday">
        <span class="muted xs">Enter saves · Esc closes</span>
      </div>
    </div>`;
    drawPick();
    bindFocus(el);
  }

  function drawPick() {
    const l = JB.light(S.pid);
    const box = $('.fx-pick', S.el);
    box.innerHTML = `<div class="fx-pick-h">${JB.areaBadge(l.area)}<span class="fx-pick-t">${esc(l.title)}</span>${JB.diffDots(l.diff)}</div>
      <div class="fx-pick-s">${esc(l.src || '')} · ${esc(chShort((l.topics && l.topics[0]) || l.ch))} ${JB.flagBadges(l.flags)}</div>
      <div class="fx-pick-f"><span class="muted small">The statement appears when the session starts.</span>${S.alts.length > 1 ? `<button class="btn btn-ghost btn-sm" type="button" data-act="alt">${JB.icon('shuffle')}<span>Another problem</span></button>` : ''}</div>`;
    JB.typeset(box);
  }

  function setState(st) {
    S.state = st;
    const root = $('.fx', S.el); if (!root) return;
    root.dataset.state = st;
    for (const sec of ['setup', 'ritual', 'work', 'break', 'end']) $('.fx-' + sec, root).hidden = sec !== st;
    window.scrollTo(0, 0);
  }

  function bindFocus(el) {
    const root = $('.fx', el);
    root.addEventListener('click', (e) => {
      const pr = e.target.closest('[data-preset]');
      if (pr) { S.preset = +pr.dataset.preset; $$('.fx-preset', root).forEach((b) => { b.classList.toggle('on', b === pr); b.setAttribute('aria-checked', b === pr); }); csUpdate((s) => { s.lastPreset = S.preset; }); return; }
      const ck = e.target.closest('.fx-check');
      if (ck) { ck.setAttribute('aria-pressed', ck.getAttribute('aria-pressed') !== 'true'); JB.fx.tap(); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'alt') { S.altI = (S.altI + 1) % S.alts.length; S.pid = S.alts[S.altI]; drawPick(); JB.problem(S.pid).catch(() => {}); }
      else if (act === 'begin') { if (S.noise) setNoise(true); startRitual(); }
      else if (act === 'skip' || act === 'start') startWork();
      else if (act === 'pause') togglePause();
      else if (act === 'hint') nextHint();
      else if (act === 'park') openPark();
      else if (act === 'noise') setNoise(!Noise.on());
      else if (act === 'end') askLeave(null);
      else if (act === 'round') nextRound();
      else if (act === 'finish') finish('ended');
    });
    const amb = $('[data-amb]', root);
    amb.addEventListener('change', () => { S.noise = amb.checked; });
    const goal = $('[data-goal]', root);
    goal.addEventListener('input', () => { S.goal = goal.value.trim(); });
    goal.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); startWork(); } });
    const pin = $('#fx-park-in', root);
    pin.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const v = pin.value.trim(); if (v) { JB.store.update('parking', [], (a) => { a.unshift({ t: Date.now(), text: v, done: false }); return a; }); JB.ui.note('Parked. Back to the problem.'); } closePark(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePark(); }
    });
    JB.key(' ', () => { if (S && (S.state === 'work')) togglePause(); }, 'Pause or resume the timer');
    JB.key('h', () => nextHint(), 'Next hint');
    JB.key('p', () => openPark(), 'Park a stray thought');
    JB.key('Escape', () => { if (S && (S.state === 'work' || S.state === 'break')) askLeave(null); else if (S && S.state !== 'done') JB.go('home'); }, 'End or leave the session');
    S.onVis = () => { if (document.hidden) goneAway(Date.now()); else cameBack(); };
    S.onBlur = () => { const t = Date.now(); setTimeout(() => { if (S && !document.hasFocus() && !document.hidden) goneAway(t); }, 700); };
    S.onFocus = () => cameBack();
    S.onUnload = (e) => { if (S && (S.state === 'work' || S.state === 'break')) { e.preventDefault(); e.returnValue = ''; return ''; } };
    document.addEventListener('visibilitychange', S.onVis);
    window.addEventListener('blur', S.onBlur);
    window.addEventListener('focus', S.onFocus);
    window.addEventListener('beforeunload', S.onUnload);
    S.timer = setInterval(tick, 250);
  }

  function goneAway(t) { if (!S || S.state !== 'work' || !S.running || S.awayStart) return; S.leaves++; S.awayStart = t; }
  function cameBack() {
    if (!S || !S.awayStart) return;
    const d = Date.now() - S.awayStart; S.away += d; S.awayStart = 0;
    if (d > 2000) JB.ui.note(`Welcome back. Away ${JB.fmtMin(d / 1000)}; the problem waited for you.`, 3200);
  }

  function startRitual() {
    setState('ritual');
    S.ritualT0 = Date.now();
    S.ritualDone = false;
    const ring = $('.fx-rit-ring', S.el);
    setRing(ring, 0);
  }
  async function startWork() {
    if (!S || S.state === 'work') return;
    setState('work');
    S.startT = S.startT || Date.now();
    S.acc = 0; S.t0 = Date.now(); S.running = true;
    S.workLen = PRESETS[S.preset].work * 60000 * C._timeScale;
    const gl = $('.fx-goal-line', S.el);
    if (S.goal) { gl.hidden = false; gl.innerHTML = `${JB.icon('target')}<span>${esc(S.goal)}</span>`; }
    JB.setLeaveGuard(guard);
    try { if (navigator.wakeLock && !S.wake) S.wake = await navigator.wakeLock.request('screen'); } catch (e) { S.wake = null; }
    if (!S.ctrl && !S.mounting) {
      S.mounting = true;
      const host = $('.fx-prob', S.el);
      host.innerHTML = '<div class="loading"><span></span></div>';
      const minSec = Math.max(5, Math.round(600 * C._timeScale));
      S.minSec = minSec;
      try { S.ctrl = await mountProblem(host, S.pid, minSec); } catch (e) { host.innerHTML = `<p class="muted">Could not load this problem. ${esc(e.message)}</p>`; }
      S.mounting = false;
      if (S && S.state === 'work') host.focus({ preventScroll: true });
    }
    updateBar();
  }
  function togglePause() {
    if (!S || S.state !== 'work') return;
    const now = Date.now();
    if (S.running) { S.acc += now - S.t0; S.running = false; cameBack(); }
    else { S.t0 = now; S.running = true; }
    $('.fx-paused', S.el).hidden = S.running;
    $$('[data-act=pause]', S.el).forEach((b) => { if (b.classList.contains('btn-icon')) { b.innerHTML = JB.icon(S.running ? 'pause' : 'play'); b.setAttribute('aria-label', S.running ? 'Pause (Space)' : 'Resume (Space)'); } });
    updateBar();
  }
  function nextHint() {
    if (!S || S.state !== 'work' || !S.ctrl) return;
    if (typeof S.ctrl.nextHint === 'function') return S.ctrl.nextHint();
    const host = $('.fx-prob', S.el);
    const b = $('[data-hint-next],.hint-next,[data-act=hint],[data-action=hint]', host) || $$('button', host).find((x) => /hint/i.test(x.textContent) && !x.disabled);
    if (b) b.click(); else JB.ui.note('No more hints here.');
  }
  function openPark() {
    if (!S || S.state === 'setup' || S.state === 'done') return;
    const p = $('.fx-park', S.el); p.hidden = false;
    const i = $('#fx-park-in', S.el); i.value = ''; i.focus();
  }
  function closePark() {
    if (!S) return;
    $('.fx-park', S.el).hidden = true;
    const host = $('.fx-prob', S.el);
    if (S.state === 'work' && host) host.focus({ preventScroll: true });
  }
  function setNoise(on) {
    if (on) { if (!Noise.start()) { JB.ui.note('Sound is not available on this device.'); on = false; } } else Noise.stop();
    if (!S) return;
    S.noise = on;
    const b = $('.fx-noise', S.el);
    if (b) { b.setAttribute('aria-pressed', String(on)); b.innerHTML = JB.icon(on ? 'sound' : 'mute'); b.classList.toggle('on', on); }
  }
  function updateBar() {
    if (!S) return;
    const root = $('.fx', S.el); if (!root) return;
    const now = Date.now();
    if (S.state === 'work') {
      const el = S.acc + (S.running ? now - S.t0 : 0), left = Math.max(0, S.workLen - el);
      $('.fx-time', root).textContent = JB.fmtMin(left / 1000);
      $('.fx-round', root).textContent = (PRESETS[S.preset].brk ? 'Round ' + (S.rounds + 1) : 'Deep block') + (S.running ? '' : ' · paused');
      $('.fx-bar-prog i', root).style.transform = `scaleX(${JB.clamp(el / S.workLen, 0, 1)})`;
    } else if (S.state === 'break') {
      const left = Math.max(0, S.brkLen - (now - S.brk0));
      $('.fx-time', root).textContent = JB.fmtMin(left / 1000);
      $('.fx-round', root).textContent = 'Break';
      $('.fx-bar-prog i', root).style.transform = `scaleX(${JB.clamp((now - S.brk0) / S.brkLen, 0, 1)})`;
    }
  }
  function tick() {
    if (!S) return;
    const now = Date.now();
    if (S.state === 'ritual') {
      const total = 30000 * Math.max(C._timeScale, 0.02);
      const e = now - S.ritualT0, left = Math.max(0, total - e);
      setRing($('.fx-rit-ring', S.el), e / total);
      $('.fx-rit-n', S.el).textContent = Math.ceil(left / 1000 / Math.max(C._timeScale, 0.02) * Math.max(C._timeScale, 0.02));
      if (left <= 0 && !S.ritualDone) {
        S.ritualDone = true;
        const a = document.activeElement;
        if (a && a.matches && a.matches('[data-goal]')) { $('[data-act=start]', S.el).classList.add('fx-pulse'); }
        else startWork();
      }
    } else if (S.state === 'work') {
      updateBar();
      if (S.ctrl && S.ctrl.tick) S.ctrl.tick(focusSec());
      if (S.running && S.acc + (now - S.t0) >= S.workLen) endRound();
    } else if (S.state === 'break') {
      updateBar();
      const left = Math.max(0, S.brkLen - (now - S.brk0));
      $('.fx-brk-n', S.el).textContent = JB.fmtMin(left / 1000);
      setRing($('.fx-brk-ring', S.el), (now - S.brk0) / S.brkLen);
      if (left <= 0 && !S.brkRang) { S.brkRang = true; JB.fx.chime(); $('[data-act=round]', S.el).classList.add('fx-pulse'); $('.fx-brk-t', S.el).textContent = 'Break over. The problem is waiting where you left it.'; }
    }
  }
  function closeRound() {
    const now = Date.now();
    const el = S.acc + (S.running ? now - S.t0 : 0);
    if (S.awayStart) { S.away += now - S.awayStart; S.awayStart = 0; }
    S.workDone += el; S.acc = 0; S.running = false; S.rounds++;
  }
  function endRound() {
    closeRound();
    JB.fx.chime(); JB.fx.good();
    const p = PRESETS[S.preset];
    if (!p.brk) return finish('complete');
    setState('break');
    S.brk0 = Date.now(); S.brkLen = p.brk * 60000 * C._timeScale; S.brkRang = false;
    $('[data-act=round]', S.el).classList.remove('fx-pulse');
    $('[data-act=round]', S.el).textContent = 'Start round ' + (S.rounds + 1);
    $('.fx-brk-t', S.el).textContent = `Round ${S.rounds} done: ${Math.round(S.workDone / 60000)} focused minutes so far.`;
    setRing($('.fx-brk-ring', S.el), 0);
    updateBar();
  }
  function nextRound() {
    if (!S || S.state !== 'break') return;
    setState('work');
    S.acc = 0; S.t0 = Date.now(); S.running = true;
    $('.fx-paused', S.el).hidden = true;
    updateBar();
    const host = $('.fx-prob', S.el); if (host) host.focus({ preventScroll: true });
  }

  async function askLeave(nextHash) {
    if (!S) return true;
    const active = S.state === 'work' || S.state === 'break';
    if (!active) return true;
    let info = '';
    if (S.state === 'work') { const left = Math.max(0, S.workLen - (S.acc + (S.running ? Date.now() - S.t0 : 0))); info = `There are <b>${JB.fmtMin(left / 1000)}</b> left in this round.`; }
    else info = 'You are on a break between rounds.';
    const v = await JB.ui.dialog({
      title: nextHash ? 'Leave the session?' : 'End the session?',
      body: `<p>${info} Staying a little longer is usually where the idea comes from.</p><p class="muted small">If you ${nextHash ? 'leave' : 'end'} now, your ${Math.round(focusSec() / 60)} focused minutes are saved.</p>`,
      actions: [{ label: nextHash ? 'Save and leave' : 'End and save', value: 'end' }, { label: 'Stay', value: 'stay', primary: true }],
    });
    if (v !== 'end') { const host = S && $('.fx-prob', S.el); if (host && S.state === 'work') host.focus({ preventScroll: true }); return false; }
    finish(nextHash ? 'left' : 'ended', !!nextHash);
    return true;
  }
  const guard = (nextHash) => askLeave(nextHash);

  function finish(reason, silent) {
    if (!S || S.state === 'done') return;
    if (S.state === 'work') closeRound();
    if (S.awayStart) { S.away += Date.now() - S.awayStart; S.awayStart = 0; }
    const workSec = S.workDone / 1000, away = S.away / 1000;
    const focusMin = Math.max(0, (workSec - away) / 60);
    const minRec = 30 * Math.min(1, C._timeScale);
    const score = workSec >= minRec ? JB.clamp(Math.round(100 * JB.clamp((workSec - away) / workSec, 0, 1) - 5 * S.leaves), 0, 100) : null;
    const hints = S.ctrl && S.ctrl.hintsUsed ? S.ctrl.hintsUsed() : 0;
    const saw = S.ctrl && S.ctrl.sawSolution ? !!S.ctrl.sawSolution() : false;
    const rec = { id: S.id, start: S.startT || Date.now(), end: Date.now(), plannedMin: PRESETS[S.preset].work * (S.rounds || 1), focusMin: Math.round(focusMin * 10) / 10, workMin: Math.round(workSec / 6) / 10, leaves: S.leaves, awaySec: Math.round(away), score, problems: [S.pid], goal: S.goal, preset: S.preset, rounds: S.rounds, hints, sawSolution: saw, reason };
    S.rec = rec;
    S.state = 'done';
    JB.setLeaveGuard(null);
    Noise.stop();
    try { if (S.wake) S.wake.release(); } catch (e) {}
    S.wake = null;
    rec.recorded = workSec >= minRec;
    if (rec.recorded) {
      JB.store.update('sessions', [], (a) => { a.push(rec); return a.slice(-400); });
      JB.activity.add({ mins: rec.focusMin, sessions: 1 });
    }
    if (silent) return;
    setState('end');
    renderEnd();
  }
  function renderEnd() {
    const r = S.rec, l = JB.light(S.pid) || {};
    const short = !r.recorded;
    const pre = S.pvStatus === 'solved' ? 'solved' : S.pvStatus === 'stuck' ? 'stuck' : S.pvStatus === 'revisit' ? 'partial' : '';
    const sec = $('.fx-end', S.el);
    sec.innerHTML = `<div class="fx-narrow fx-center">
      <div class="eyebrow">${short ? 'Session ended' : 'Session complete'}</div>
      ${r.score != null ? `<div class="fx-ring-wrap fx-score">${ringSvg(184, 8, 'fx-end-ring')}<div class="fx-ring-in"><b>${r.score}</b><span>focus score</span></div></div>
      <p class="fx-score-how">100 × the share of the session you stayed on this page, minus 5 for each time you left. You left ${plural(r.leaves, 'time')}${r.leaves ? ` and were away ${JB.fmtMin(r.awaySec)}` : ''}.</p>` : `<p class="fx-score-how">Under half a minute of work, so there is no score and nothing was recorded. Next time, give the problem ten honest minutes.</p>`}
      <div class="fx-stats">
        <div class="stat"><b>${r.focusMin > 0 && r.focusMin < 1 ? '<1' : Math.round(r.focusMin)}</b><span>focused minutes</span></div>
        <div class="stat"><b>${r.rounds || (r.workMin ? 1 : 0)}</b><span>${r.rounds === 1 ? 'round' : 'rounds'}</span></div>
        <div class="stat"><b>${r.hints}</b><span>${r.hints === 1 ? 'hint' : 'hints'} used</span></div>
      </div>
      ${r.goal ? `<p class="fx-end-goal">${JB.icon('target')} <span>Your goal: ${esc(r.goal)}</span></p>` : ''}
      ${!short ? `<div class="fx-end-q">
        <h2>How did ${esc(l.title || 'it')} go?</h2>
        <div class="fx-status" role="group" aria-label="Problem status">
          <button class="fx-st${pre === 'solved' ? ' on' : ''}" type="button" data-st="solved">${JB.icon('check')}<b>Solved it</b><span>${r.sawSolution ? 'with the solution’s help' : 'on my own'}</span></button>
          <button class="fx-st${pre === 'partial' ? ' on' : ''}" type="button" data-st="partial">${JB.icon('steps')}<b>Part of it</b><span>revisit in a few days</span></button>
          <button class="fx-st${pre === 'stuck' ? ' on' : ''}" type="button" data-st="stuck">${JB.icon('refresh')}<b>Stuck</b><span>into the error log</span></button>
        </div>
        <p class="fx-st-msg muted small" aria-live="polite"></p>
      </div>` : ''}
      <div class="row fx-end-a"><a class="btn btn-ghost" href="${focusHref(S.pid)}">${JB.icon('refresh')}<span>Another session</span></a><a class="btn btn-primary btn-lg" href="#home">Back to today</a></div>
    </div>`;
    JB.typeset(sec);
    const ring = $('.fx-end-ring', sec);
    if (ring) requestAnimationFrame(() => requestAnimationFrame(() => setRing(ring, r.score / 100)));
    const msgs = { solved: 'Marked solved. That one is yours now.', partial: 'Marked to revisit. It comes back in your error log.', stuck: 'Logged. Being stuck honestly is how the error log learns what to show you.' };
    sec.addEventListener('click', (e) => {
      const b = e.target.closest('[data-st]'); if (!b) return;
      const st = b.dataset.st;
      $$('.fx-st', sec).forEach((x) => x.classList.toggle('on', x === b));
      const first = !S.marked;
      JB.progress.mark(S.pid, st === 'partial' ? 'revisit' : st);
      if (first) JB.progress.attempt(S.pid, { dur: Math.round(r.workMin * 60), hints: r.hints, sawSolution: r.sawSolution, result: st, focus: r.score });
      S.marked = st;
      JB.store.update('sessions', [], (a) => { const x = a.find((y) => y.id === r.id); if (x) x.status = st; return a; });
      $('.fx-st-msg', sec).textContent = msgs[st];
      if (st === 'solved') JB.fx.good(); else JB.fx.tap();
    });
  }

  function teardown(save) {
    if (!S) return;
    if (save !== false && (S.state === 'work' || S.state === 'break')) finish('left', true);
    clearInterval(S.timer);
    document.removeEventListener('visibilitychange', S.onVis);
    window.removeEventListener('blur', S.onBlur);
    window.removeEventListener('focus', S.onFocus);
    window.removeEventListener('beforeunload', S.onUnload);
    try { if (S.ctrl && S.ctrl.destroy) S.ctrl.destroy(); } catch (e) {}
    try { if (S.wake) S.wake.release(); } catch (e) {}
    Noise.stop();
    if (S.state === 'work' || S.state === 'break') JB.setLeaveGuard(null);
    S = null;
  }
  JB.on('beforeroute', (cur) => { if (S && !String(cur.name).startsWith('focus')) teardown(); });

  /* ------------------------------------------------------------ #plan · Road to 40/40 */
  function areaTargets(w) {
    const covered = new Set(coveredChapters(w));
    return AREAS.map((a) => {
      const pr = meta().problems.filter((p) => p.kind === 'practice' && p.area === a);
      const l12 = pr.filter((p) => levelNum(p) <= 2), l3 = pr.filter((p) => levelNum(p) >= 3);
      const reached = l12.filter((p) => covered.has(p.ch));
      const sv = (arr) => arr.filter((p) => status(p.id) === 'solved').length;
      return { a, l12: l12.length, l12s: sv(l12), l3: l3.length, l3s: sv(l3), reach: reached.length, reachS: sv(reached) };
    });
  }
  function milestones() {
    const sessions = JB.store.get('sessions', []) || [];
    const runs = finishedRuns().filter((r) => /^mock-/.test(r.exam));
    const best = runs.reduce((b, r) => Math.max(b, runTotal(r) || 0), 0);
    const planned = new Set(); (meta().schedule || []).forEach((x) => (x.mocks || []).forEach((n) => planned.add(n)));
    const plannedDone = Array.from(planned).filter(mockDone).length;
    const l1 = meta().problems.filter((p) => p.kind === 'practice' && levelNum(p) === 1);
    const l1s = l1.filter((p) => status(p.id) === 'solved').length;
    const cpA = checkpointState('A'), cpB = checkpointState('B'), cpC = checkpointState('C');
    const list = [
      { key: 'first-session', title: 'A first focused session', detail: 'Twenty-five honest minutes on one problem.', frac: sessions.length ? 1 : 0, done: 'The hardest session is the first. Done.' },
      { key: 'level1', title: 'Foundations', detail: `Level 1 problems solved: ${l1s} of ${l1.length}.`, frac: l1.length ? Math.min(1, l1s / Math.max(1, Math.round(l1.length * 0.6))) : 0, done: 'Most of the Level 1 problems are solved. The basics are now automatic.' },
      { key: 'cpA', title: 'Checkpoint A · week 4', detail: `JBMO 2015 under exam conditions: Problems 1 and 2 complete.${cpA.taken ? '' : ' Not taken yet.'}`, frac: cpA.frac, done: 'Problems 1 and 2 of a real paper, complete. That is the base of every medal.', href: '#paper-2015' },
      { key: 'cpB', title: 'Checkpoint B · week 8', detail: `JBMO 2019: 20 points or more.${cpB.total != null ? ' You scored ' + cpB.total + '.' : ' Not taken yet.'}`, frac: cpB.frac, done: 'Twenty on a real paper. Half-way there, honestly earned.', href: '#paper-2019' },
      { key: 'first-mock', title: 'A first full mock exam', detail: 'Four and a half hours in one sitting, self-marked.', frac: runs.length ? 1 : 0, done: 'You have sat a full mock. The contest will feel familiar.' },
      { key: 'cpC', title: 'Checkpoint C · week 12', detail: `JBMO 2024: 30 points or more.${cpC.total != null ? ' You scored ' + cpC.total + '.' : ' Not taken yet.'}`, frac: cpC.frac, done: 'Thirty on a real paper. That is medal territory.', href: '#paper-2024' },
      { key: 'mocks', title: 'The plan’s seventeen mocks', detail: `${plannedDone} of ${planned.size} done.`, frac: planned.size ? plannedDone / planned.size : 0, done: 'Every planned mock done. Nothing at the contest will be new.' },
      { key: 'forty', title: 'Forty out of forty', detail: runs.length ? `Your best mock: ${best} of 40.` : 'A full score on a mock exam.', frac: best / 40, done: 'Forty out of forty on a mock. Now do it once more, on the day.' },
    ];
    const s = cs(); const reached = Object.assign({}, s.reached || {}); let changed = false;
    for (const m of list) { m.reached = m.frac >= 1; if (m.reached && !reached[m.key]) { reached[m.key] = JB.today(); changed = true; } m.on = reached[m.key] && m.reached ? reached[m.key] : null; }
    if (changed) csUpdate((x) => { x.reached = reached; });
    return list;
  }
  function renderPlan(el) {
    JB.shell.title('Road to 40/40');
    const sched = meta().schedule || [];
    const w = JB.plan.week(), idx = planIdx(), start = JB.plan.start() || JB.today();
    const wd = JB.plan.weekData(w) || { phase: 1 };
    const est = estimate();
    const ms = milestones();
    const recent = ms.filter((m) => m.on && JB.daysBetween(m.on, JB.today()) <= 3).pop();
    const at = areaTargets(w);
    const pl = placed(), skipTo = pl && pl.week && JB.plan.start() === JB.addDays(pl.at, -7 * (pl.week - 1)) ? pl.week : 0;
    const runs = finishedRuns();
    const weekRow = (x) => {
      const st = idx >= x.week * 7 ? 'past' : x.week === w && idx >= 0 ? 'now' : 'future';
      const skipped = x.week < skipTo;
      const d0 = JB.addDays(start, 7 * (x.week - 1));
      const chips = [];
      if (x.mocks && x.mocks.length) chips.push(...x.mocks.map((n) => `<a class="co-chip${mockDone(n) ? ' ok' : ''}" href="#mock-${n}">${mockDone(n) ? JB.icon('check') : JB.icon('exam')}Mock ${n}</a>`));
      if (x.checkpoint) { const c = CHECKPOINTS[x.checkpoint], s2 = checkpointState(x.checkpoint); chips.push(`<a class="co-chip co-chip-cp${s2.reached ? ' ok' : ''}" href="#paper-${c.year}">${s2.reached ? JB.icon('check') : JB.icon('flame')}Checkpoint ${x.checkpoint}</a>`); }
      const chs = x.items.map((it) => (it.ch && JB.chapter(it.ch) ? `<a href="${chHash(it.ch)}">${esc(it.text)}</a>` : `<span>${esc(it.text)}</span>`)).join('<span class="co-dot">·</span>');
      const techChs = x.items.filter((it) => it.ch && JB.chapter(it.ch) && JB.chapter(it.ch).area).map((it) => it.ch);
      const detail = x.items.map((it) => {
        const c = it.ch && JB.chapter(it.ch);
        if (!c) return `<li class="co-wk-ch"><span class="co-wk-chn">${JB.icon('list')}</span><span>${esc(it.text)}</span></li>`;
        const f = JB.reading && JB.reading.frac ? JB.reading.frac(c) : 0;
        const pr = c.area ? meta().problems.filter((p) => p.kind === 'practice' && p.ch === c.id) : [];
        const sv = pr.filter((p) => status(p.id) === 'solved').length;
        return `<li class="co-wk-ch"><span class="co-wk-chn" title="${Math.round(f * 100)}% read">${JB.ui.ring(f, 28, 3)}</span><span><a href="${chHash(c.id)}">${esc(it.text)}</a>${pr.length ? `<span class="muted small"> · ${sv} of ${pr.length} practice problems solved</span>` : ''}${pl && pl.known(c.id) ? ' <span class="lv-tag">passed in your level check</span>' : pl && pl.catchUp.includes(c.id) ? ' <span class="lv-tag lv-tag-w">catch-up</span>' : ''}</span></li>`;
      }).join('');
      return `<div class="co-wk is-${st} ph${x.phase}${x.week % 2 ? '' : ' alt'}" id="week-${x.week}">
        <span class="co-wk-node" aria-hidden="true">${st === 'past' && !skipped ? JB.icon('check') : x.week}</span>
        <details class="co-wk-b"${st === 'now' ? ' open' : ''}>
          <summary><span class="co-wk-t"><b>Week ${x.week}</b><span class="muted small">${skipped ? 'skipped by your level check' : `${esc(JB.fmtDate(d0))} – ${esc(JB.fmtDate(JB.addDays(d0, 6)))}${st === 'now' ? ' · this week' : ''}`}</span></span>
            <span class="co-wk-chs">${chs}</span>${chips.length ? `<span class="co-chips">${chips.join('')}</span>` : ''}</summary>
          <div class="co-wk-x">
            <ul class="co-wk-list">${detail}</ul>
            <p class="co-wk-target"><b>Practice target</b> ${esc(plain(x.targetHtml || x.target))}</p>
            ${x.checkpoint ? `<p class="co-wk-target"><b>Checkpoint ${x.checkpoint}</b> JBMO ${CHECKPOINTS[x.checkpoint].year} under exam conditions. Target: ${esc(CHECKPOINTS[x.checkpoint].target)}.</p>` : ''}
            ${techChs.length ? `<a class="btn btn-sm" href="#bank">${JB.icon('train')}<span>Problems of these chapters</span></a>` : ''}
          </div>
        </details>
      </div>`;
    };
    const phaseHead = (ph) => `<div class="co-phase ph${ph}"><span class="co-phase-n">Phase ${ph} · weeks ${PHASE[ph].weeks}</span><h2>${PHASE[ph].name}</h2><p>${esc(PHASE[ph].blurb)}</p></div>`;
    const rows = [];
    let lastPh = 0;
    for (const x of sched) { if (x.phase !== lastPh) { rows.push(phaseHead(x.phase)); lastPh = x.phase; } rows.push(weekRow(x)); }
    const totalFrac = JB.clamp(idx / 112, 0, 1);
    el.innerHTML = `<div class="page co-plan">
      <div class="page-head"><div class="eyebrow">The plan</div><h1>Road to 40/40</h1><p>Sixteen weeks, three phases, about two hours a day. The road fills as the days pass; the rings fill only with real work.</p>${JB.placement ? `<p><a class="btn btn-sm" href="#level">${JB.icon('steps')}<span>${JB.placement.has() ? 'Your level' : 'Find your level'}</span></a></p>` : ''}</div>
      ${recent ? `<p class="co-calm rise">${JB.icon('check')}<span><b>${esc(recent.title)}.</b> ${esc(recent.done)}</span></p>` : ''}
      <div class="co-plan-sum">
        <div class="co-sum-card"><div class="co-sum-ring">${ringSvg(64, 6, 'co-sum-r')}<b>${idx < 0 ? 0 : Math.min(16, w)}</b></div><div><span class="co-sum-l">${idx >= 112 ? 'Plan complete · reserve weeks' : `Week ${w} of 16`}</span><span class="co-sum-v">Phase ${wd.phase}: ${PHASE[wd.phase].name}</span></div></div>
        <div class="co-sum-card"><div class="co-sum-ic">${JB.icon('clock')}</div><div><span class="co-sum-l">JBMO</span><span class="co-sum-v">${daysToJbmo() >= 0 ? plural(daysToJbmo(), 'day') + ' to go' : 'date passed'}</span></div></div>
        <div class="co-sum-card"><div class="co-sum-ic">${JB.icon('exam')}</div><div><span class="co-sum-l">Mock exams</span><span class="co-sum-v">${runs.filter((r) => /^mock-/.test(r.exam)).length} done${runs.length ? ' · last ' + runTotal(runs[runs.length - 1]) + '/40' : ''}</span></div></div>
        <div class="co-sum-card"><div class="co-sum-ic">${JB.icon('target')}</div><div><span class="co-sum-l">Estimated range</span><span class="co-sum-v">${est ? est.lo + '–' + est.hi + ' of 40' : 'not enough data yet'}</span></div></div>
      </div>

      <section class="section">
        <h2>Problems solved, by area</h2>
        <p class="muted small">Bars show Level 1–2 practice problems solved in the chapters you have reached; the faint part is the rest of the area.</p>
        <div class="co-areas">${at.map((x) => `<div class="co-area">
          <div class="co-area-h">${JB.areaBadge(x.a)}<b>${JB.AREAS[x.a]}</b><span class="muted small">${x.l12s} / ${x.l12} · Level 3: ${x.l3s} / ${x.l3}</span></div>
          <div class="co-area-bar" role="img" aria-label="${x.l12s} of ${x.l12} Level 1–2 problems solved"><i class="co-ab-reach" style="width:${(x.reach / Math.max(1, x.l12)) * 100}%"></i><i class="co-ab-done t${x.a}" style="width:${(x.l12s / Math.max(1, x.l12)) * 100}%"></i></div>
          <span class="co-area-n muted xs">${x.reach ? `${x.reachS} of ${x.reach} in the chapters reached so far` : 'Not reached yet in the plan'}</span>
        </div>`).join('')}</div>
      </section>

      <section class="section">
        <h2>Milestones</h2>
        <div class="co-ms">${ms.map((m) => `<${m.href ? 'a href="' + m.href + '"' : 'div'} class="co-mile${m.reached ? ' ok' : ''}">
          <span class="co-mile-r">${ringSvg(44, 4, 'co-mile-ring')}${m.reached ? JB.icon('check', 'co-mile-ic') : ''}</span>
          <span class="co-mile-b"><b>${esc(m.title)}</b><span>${esc(m.reached ? m.done : m.detail)}</span>${m.on ? `<span class="co-mile-on">Reached ${esc(JB.fmtDate(m.on))}</span>` : ''}</span>
        </${m.href ? 'a' : 'div'}>`).join('')}</div>
      </section>

      <section class="section">
        <h2>The sixteen weeks</h2>
        <div class="co-road" style="--fill:${totalFrac}">
          <svg class="co-road-svg" aria-hidden="true"><path class="co-road-base"/><path class="co-road-fill"/></svg>
          ${rows.join('')}
        </div>
        <p class="muted small">Mock exams 18–30 are reserves: for weeks beyond sixteen, or extra weekend practice in Phase 3. The plan is Chapter 26 of the book; read it <a href="#ch-26">here</a>.</p>
      </section>
    </div>`;
    JB.typeset(el);
    $$('.co-sum-r', el).forEach((r) => setRing(r, totalFrac));
    const rings = $$('.co-mile-ring', el);
    requestAnimationFrame(() => ms.forEach((m, i) => setRing(rings[i], m.frac)));
    const road = $('.co-road', el);
    let first = true, raf = 0;
    const draw = () => { raf = 0; drawRoad(road, w, idx, first); first = false; };
    draw();
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(draw); }); ro.observe(road); JB.on('beforeroute', () => ro.disconnect()); }
    road.addEventListener('toggle', () => { if (!raf) raf = requestAnimationFrame(draw); }, true);
    const cur = $('.co-wk.is-now', el);
    if (cur && !JB.current.anchor) setTimeout(() => { /* keep the summary in view; the current week is open below */ }, 0);
  }
  function drawRoad(road, w, idx, animate) {
    if (!road || !road.isConnected) return;
    const svg = $('.co-road-svg', road), box = road.getBoundingClientRect();
    const nodes = $$('.co-wk-node', road);
    if (!nodes.length) return;
    const pts = nodes.map((n) => { const b = n.getBoundingClientRect(); return [b.left - box.left + b.width / 2, b.top - box.top + b.height / 2]; });
    svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const seg = (a, b) => { const dy = (b[1] - a[1]) * 0.5; return `C ${a[0]} ${a[1] + dy} ${b[0]} ${b[1] - dy} ${b[0]} ${b[1]}`; };
    let d = `M ${pts[0][0]} ${pts[0][1] - 18} L ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) d += ' ' + seg(pts[i - 1], pts[i]);
    const base = $('.co-road-base', svg), fill = $('.co-road-fill', svg);
    base.setAttribute('d', d); fill.setAttribute('d', d);
    let total = 0, fillLen = 0;
    try {
      total = base.getTotalLength();
      const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.appendChild(tmp);
      const lenTo = (k) => { let dd = `M ${pts[0][0]} ${pts[0][1] - 18} L ${pts[0][0]} ${pts[0][1]}`; for (let i = 1; i <= k; i++) dd += ' ' + seg(pts[i - 1], pts[i]); tmp.setAttribute('d', dd); return tmp.getTotalLength(); };
      if (idx < 0) fillLen = 0;
      else if (idx >= 112) fillLen = total;
      else { const k = Math.min(15, w - 1), f = ((idx % 7) + 1) / 7; const a = lenTo(k), b = k < 15 ? lenTo(k + 1) : a; fillLen = a + f * (b - a); }
      tmp.remove();
    } catch (e) { total = 1; fillLen = 0; }
    fill.style.strokeDasharray = `${total} ${total}`;
    if (animate && !JB.reducedMotion()) {
      fill.style.transition = 'none'; fill.style.strokeDashoffset = String(total);
      fill.getBoundingClientRect();
      fill.style.transition = ''; requestAnimationFrame(() => { fill.style.strokeDashoffset = String(total - fillLen); });
    } else { fill.style.transition = 'none'; fill.style.strokeDashoffset = String(total - fillLen); }
  }

  /* ------------------------------------------------------------ #me · progress hub */
  function longestStreak() {
    const keys = Object.keys(JB.activity.all()).filter((k) => JB.activity.counts(k)).sort();
    let best = 0, run = 0, prev = null;
    for (const k of keys) { run = prev && JB.daysBetween(prev, k) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = k; }
    return best;
  }
  function heatmap() {
    const today = JB.today();
    const mi = (JB.parseDate(today).getDay() + 6) % 7;
    const weeks = 20;
    const start = JB.addDays(today, -mi - (weeks - 1) * 7);
    const log = JB.activity.all();
    const cells = [], months = [];
    let lastM = -1;
    for (let c = 0; c < weeks; c++) {
      const colStart = JB.addDays(start, c * 7), m = JB.parseDate(colStart).getMonth();
      months.push(m !== lastM ? JB.parseDate(colStart).toLocaleDateString('en-GB', { month: 'short' }) : '');
      lastM = m;
      for (let r = 0; r < 7; r++) {
        const k = JB.addDays(colStart, r);
        if (k > today) { cells.push('<i class="hm-f"></i>'); continue; }
        const d = log[k] || { mins: 0, problems: [] };
        const ok = JB.activity.counts(k);
        const lv = !ok ? (d.mins > 0 || (d.problems || []).length ? 1 : 0) : d.mins >= 90 ? 4 : d.mins >= 40 ? 3 : 2;
        const t = `${JB.fmtDate(k, { weekday: 'short', day: 'numeric', month: 'short' })}: ${Math.round(d.mins || 0)} min, ${plural((d.problems || []).length, 'problem')}${ok ? '' : d.mins || (d.problems || []).length ? ' (below the minimum)' : ''}`;
        cells.push(`<i class="hm-${lv}${k === today ? ' hm-today' : ''}" title="${esc(t)}"></i>`);
      }
    }
    return `<div class="co-hm" role="img" aria-label="Activity in the last ${weeks} weeks">
      <div class="co-hm-m">${months.map((m) => `<span>${esc(m)}</span>`).join('')}</div>
      <div class="co-hm-body"><div class="co-hm-d"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span>Sun</span></div><div class="co-hm-g">${cells.join('')}</div></div>
      <div class="co-hm-leg"><span>Less</span><i class="hm-0"></i><i class="hm-1"></i><i class="hm-2"></i><i class="hm-3"></i><i class="hm-4"></i><span>More</span></div>
    </div>`;
  }
  function parkingHtml() {
    const items = JB.store.get('parking', []) || [];
    if (!items.length) return `<p class="muted small co-park-empty">Nothing parked. During a focus session, press <kbd>P</kbd> to drop a stray thought here and get back to the problem.</p>`;
    return `<ul class="co-park">${items.map((x, i) => `<li class="${x.done ? 'done' : ''}" data-i="${i}">
      <button class="co-tick co-tick-sm" type="button" aria-pressed="${!!x.done}" aria-label="Mark done">${JB.icon('check')}</button>
      <span class="co-park-t">${esc(x.text)}<span class="muted xs">${esc(JB.fmtDate(JB.dateKey(new Date(x.t)), { day: 'numeric', month: 'short' }))}</span></span>
      <button class="btn btn-ghost btn-icon" type="button" data-del aria-label="Delete">${JB.icon('close')}</button></li>`).join('')}</ul>
      ${items.some((x) => x.done) ? '<button class="btn btn-ghost btn-sm" type="button" data-clear>Clear done</button>' : ''}`;
  }
  function renderMe(el) {
    JB.shell.title('Progress');
    const streak = JB.activity.streak(), best = longestStreak();
    const todayOk = JB.activity.counts(JB.today());
    const td = JB.activity.day();
    const sessions = (JB.store.get('sessions', []) || []).slice().reverse();
    const totMin = Object.values(JB.activity.all()).reduce((s, d) => s + (d.mins || 0), 0);
    const pc = JB.progress.counts();
    const due = JB.srs.due().length;
    el.innerHTML = `<div class="page co-me">
      <div class="page-head"><div class="eyebrow">Progress</div><h1>Your training</h1></div>
      <section class="co-streak card">
        <div class="co-streak-top">
          <div class="co-streak-n">${JB.icon('flame')}<b>${streak}</b><span>${streak === 1 ? 'day' : 'days'} in a row</span></div>
          <div class="co-streak-today ${todayOk ? 'ok' : ''}">${todayOk ? `${JB.icon('check')} Today counts` : `Today: ${Math.round(td.mins)} of 10 minutes, ${plural(td.problems.length, 'problem')}`}</div>
        </div>
        ${heatmap()}
        <p class="co-min muted small"><b>The minimum day.</b> One problem marked solved or stuck, or ten focused minutes, keeps the streak. Hard days still count: a weak day is better than a lost one. Longest run so far: ${plural(best, 'day')}.</p>
      </section>
      <div class="co-tiles">
        <div class="stat card-flat"><b>${Math.round(totMin / 6) / 10}</b><span>focused hours</span></div>
        <div class="stat card-flat"><b>${pc.solved}</b><span>problems solved</span></div>
        <div class="stat card-flat"><b>${sessions.length}</b><span>focus sessions</span></div>
        <div class="stat card-flat"><b>${pc.stuck + pc.revisit}</b><span>in the error log</span></div>
      </div>
      <nav class="co-links" aria-label="Progress pages">
        <a class="co-link card" href="#plan">${JB.icon('map')}<span><b>Road to 40/40</b><span>The sixteen weeks, milestones and checkpoints</span></span>${JB.icon('next')}</a>
        <a class="co-link card" href="#stats">${JB.icon('chart')}<span><b>Statistics</b><span>Mastery by area and chapter, mock trend, estimated range</span></span>${JB.icon('next')}</a>
        <a class="co-link card" href="#review">${JB.icon('refresh')}<span><b>Error log</b><span>${due ? plural(due, 'problem') + ' due for review today' : 'Nothing due today'}</span></span>${JB.icon('next')}</a>
        <a class="co-link card" href="#prefs">${JB.icon('settings')}<span><b>Settings</b><span>Your why, contest date, day plan, export and import</span></span>${JB.icon('next')}</a>
      </nav>
      <section class="section" id="sessions">
        <h2>Recent focus sessions</h2>
        ${sessions.length ? `<ul class="co-sess">${sessions.slice(0, 6).map((s) => { const l = JB.light((s.problems || [])[0]); return `<li><span class="co-sess-d">${esc(JB.fmtDate(JB.dateKey(new Date(s.start)), { weekday: 'short', day: 'numeric', month: 'short' }))}</span><span class="co-sess-p">${l ? `<a href="${JB.probHref(l.id)}">${esc(l.title)}</a>` : '—'}${s.status ? ` <span class="badge ${s.status === 'solved' ? 'badge-good' : s.status === 'stuck' ? 'badge-bad' : ''}">${esc(s.status)}</span>` : ''}</span><span class="co-sess-m">${s.focusMin < 1 ? '<1' : Math.round(s.focusMin)} min</span><span class="co-sess-s" title="focus score">${s.score != null ? s.score : '–'}</span></li>`; }).join('')}</ul>` : `<div class="co-empty"><p>No sessions yet. The first one is the hardest; it is also the only one you have to start.</p><a class="btn btn-primary" href="#focus">${JB.icon('play')}<span>Start a focus session</span></a></div>`}
      </section>
      <section class="section" id="parking">
        <h2>Parking lot</h2>
        <p class="muted small">Thoughts you parked during sessions, so they did not pull you away.</p>
        <div class="co-park-wrap">${parkingHtml()}</div>
        <form class="co-park-add" autocomplete="off"><input type="text" maxlength="200" placeholder="Add a thought" aria-label="Add a thought"><button class="btn btn-sm" type="submit">${JB.icon('plus')}<span>Add</span></button></form>
      </section>
    </div>`;
    const wrap = $('.co-park-wrap', el);
    const redraw = () => { wrap.innerHTML = parkingHtml(); };
    wrap.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]');
      if (e.target.closest('[data-clear]')) { JB.store.update('parking', [], (a) => a.filter((x) => !x.done)); redraw(); return; }
      if (!li) return;
      const i = +li.dataset.i;
      if (e.target.closest('[data-del]')) { JB.store.update('parking', [], (a) => { a.splice(i, 1); return a; }); redraw(); }
      else if (e.target.closest('.co-tick')) { JB.store.update('parking', [], (a) => { if (a[i]) a[i].done = !a[i].done; return a; }); redraw(); JB.fx.tap(); }
    });
    $('.co-park-add', el).addEventListener('submit', (e) => {
      e.preventDefault(); const inp = $('input', e.target); const v = inp.value.trim(); if (!v) return;
      JB.store.update('parking', [], (a) => { a.unshift({ t: Date.now(), text: v, done: false }); return a; }); inp.value = ''; redraw();
    });
  }

  /* ------------------------------------------------------------ #stats */
  function mockChart(host, runs) {
    const pts = runs.map((r) => ({ v: runTotal(r), label: runLabel(r), date: r.end || r.start, byArea: r.byArea }));
    let lastW = 0;
    const draw = () => {
      const W = Math.max(240, Math.round(host.clientWidth)); if (W === lastW) return; lastW = W;
      const H = W < 500 ? 200 : 240, pl = 30, pr = 18, pt = 16, pb = 30;
      const n = pts.length, iw = W - pl - pr, ih = H - pt - pb;
      const x = (i) => (n === 1 ? pl + iw / 2 : pl + (i * iw) / (n - 1));
      const y = (v) => pt + (1 - v / 40) * ih;
      const grid = [0, 10, 20, 30, 40].map((v) => `<line class="ch-grid" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ch-ax" x="${pl - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
      const step = Math.max(1, Math.ceil(n / Math.floor(iw / 64)));
      const xl = pts.map((p, i) => (i % step === 0 || i === n - 1 ? `<text class="ch-ax" x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.label.replace('Mock ', 'M').replace('JBMO ', '’').replace(/’(\d\d)(\d\d)/, '’$2'))}</text>` : '')).join('');
      const path = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(' ');
      const last = pts[n - 1];
      host.innerHTML = `<svg class="ch-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mock exam totals over time">
        ${grid}<line class="ch-cross" x1="0" x2="0" y1="${pt}" y2="${H - pb}" visibility="hidden"/>
        ${n > 1 ? `<path class="ch-line" d="${path}"/>` : ''}
        ${pts.map((p, i) => `<circle class="ch-dot" cx="${x(i)}" cy="${y(p.v)}" r="4.5"/>`).join('')}
        <text class="ch-last" x="${Math.min(x(n - 1), W - pr - 2)}" y="${y(last.v) - 12}" text-anchor="${n > 1 ? 'end' : 'middle'}">${last.v}</text>
        ${xl}<rect class="ch-hit" x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="transparent"/></svg>
        <div class="ch-tip" hidden></div>`;
      const svg = $('svg', host), tip = $('.ch-tip', host), cross = $('.ch-cross', host);
      const move = (e) => {
        const r = svg.getBoundingClientRect(); const mx = e.clientX - r.left;
        let bi = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.abs(x(i) - mx); if (d < bd) { bd = d; bi = i; } });
        const p = pts[bi];
        cross.setAttribute('x1', x(bi)); cross.setAttribute('x2', x(bi)); cross.setAttribute('visibility', 'visible');
        tip.hidden = false;
        tip.innerHTML = `<b>${esc(p.label)}</b> · ${p.v}/40${p.byArea ? '<br>' + AREAS.map((a) => `${a} ${p.byArea[a] != null ? p.byArea[a] : '–'}`).join(' · ') : ''}${p.date ? `<br><span>${esc(JB.fmtDate(JB.dateKey(new Date(ts(p.date)))))}</span>` : ''}`;
        const tx = JB.clamp(x(bi) - tip.offsetWidth / 2, 0, W - tip.offsetWidth);
        tip.style.transform = `translate(${tx}px, ${Math.max(0, y(p.v) - tip.offsetHeight - 14)}px)`;
      };
      svg.addEventListener('pointermove', move);
      svg.addEventListener('pointerdown', move);
      svg.addEventListener('pointerleave', () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
    };
    draw();
    if ('ResizeObserver' in window) { const ro = new ResizeObserver(() => requestAnimationFrame(draw)); ro.observe(host); JB.on('beforeroute', () => ro.disconnect()); }
  }
  function renderStats(el) {
    JB.shell.title('Statistics');
    const an = analytics();
    const runs = finishedRuns().filter((r) => runTotal(r) != null);
    const est = estimate(an);
    const head = `<div class="page-head"><a class="backlink" href="#me">${JB.icon('back')} Progress</a><div class="eyebrow">Statistics</div><h1>What the numbers say</h1><p>Honest, smoothed and small. They grow from your own attempts: nothing here is a grade.</p></div>`;
    if (!an.n && !runs.length) {
      const m = C.nextMission();
      el.innerHTML = `<div class="page co-stats">${head}
        <div class="co-empty co-empty-big card">
          <svg class="co-empty-art" viewBox="0 0 160 90" aria-hidden="true">${AREAS.map((a, i) => `<circle cx="${26 + i * 36}" cy="45" r="15" class="co-ea-bg"/><circle cx="${26 + i * 36}" cy="45" r="15" class="co-ea t${a}" style="--d:${i * 0.15}s"/><text x="${26 + i * 36}" y="50" text-anchor="middle">${a}</text>`).join('')}</svg>
          <h2>Your statistics start with your first problem</h2>
          <p>Attempt three or four problems in focus sessions and mark each one honestly. Mastery by area, your weakest topics and the time you spend per problem will appear here. After a mock exam, an estimated JBMO range appears too.</p>
          ${m.primary ? `<button class="btn btn-primary btn-lg" type="button" data-focus="${esc(m.primary)}">${JB.icon('play')}<span>Start today’s problem</span></button>` : ''}
        </div></div>`;
      el.onclick = (e) => { const b = e.target.closest('[data-focus]'); if (b) C.startFocus({ problemId: b.dataset.focus }); };
      return;
    }
    const pct = (v) => (v == null ? '–' : Math.round(v * 100) + '%');
    const areaCards = an.areaM.map((x) => `<div class="co-am card-flat">
      <div class="co-am-r">${ringSvg(64, 6, 'co-am-ring t' + x.a)}<b>${x.n ? pct(x.m) : '–'}</b></div>
      <div><div class="co-am-h">${JB.areaBadge(x.a)} ${JB.AREAS[x.a]}</div><span class="muted small">${x.n ? plural(x.n, 'problem') + ' tried' : 'no data yet'}</span></div></div>`).join('');
    const chRows = AREAS.map((a) => {
      const chs = meta().chapters.filter((c) => c.area === a);
      return `<div class="co-chm"><h3>${JB.areaBadge(a)} ${JB.AREAS[a]}</h3>${chs.map((c) => { const x = an.by.ch[c.id]; const m = mastery(x); return `<a class="co-chm-r${x ? '' : ' none'}" href="${chHash(c.id)}"><span class="co-chm-t">${c.num} · ${esc(c.title)}</span><span class="co-chm-bar"><i class="t${a}" style="width:${x ? Math.round(m * 100) : 0}%"></i></span><span class="co-chm-v">${x ? pct(m) : '–'}<span class="muted xs">${x ? ' · ' + x.n : ''}</span></span></a>`; }).join('')}</div>`;
    }).join('');
    const techs = Object.entries(an.by.tech).filter(([, x]) => x.n >= 2).map(([id, x]) => ({ id, m: mastery(x), n: x.n, t: JB.book.techLight[id] })).filter((x) => x.t).sort((a, b) => a.m - b.m);
    const weakCh = Object.entries(an.by.ch).filter(([id, x]) => x.n >= 2 && JB.chapter(id) && JB.chapter(id).area).map(([id, x]) => ({ id, m: mastery(x), n: x.n })).sort((a, b) => a.m - b.m).slice(0, 3);
    const sugg = weakCh.map((x) => ({ x, p: pickProblems({ kinds: ['practice'], chs: [x.id], levels: [1, 3] }, 1)[0] })).filter((s) => s.p);
    const durArea = AREAS.map((a) => ({ a, m: median(an.durs.area[a] || []), n: (an.durs.area[a] || []).length }));
    const maxDur = Math.max(1, ...durArea.map((d) => d.m || 0));
    const durDiff = [1, 2, 3, 4, 5].map((d) => ({ d, m: median(an.durs.diff[d] || []), n: (an.durs.diff[d] || []).length })).filter((x) => x.n);
    const avgHints = an.hints.length ? an.hints.reduce((a, b) => a + b, 0) / an.hints.length : null;
    el.innerHTML = `<div class="page co-stats">${head}
      <section class="co-est card">
        <div class="co-est-l"><span class="co-sum-l">Estimated JBMO score</span>${est ? `<b class="co-est-v">${est.lo}–${est.hi}</b><span class="co-est-of">of 40</span>` : '<b class="co-est-v co-est-na">Not yet</b>'}</div>
        <p class="co-est-how">${est ? esc(est.how) + ' A rough estimate, not a prediction: one good idea on the day moves it by ten.' : 'Take a mock exam, or mark at least six problems of difficulty 3 or more, for a first estimate.'}</p>
      </section>
      <section class="section"><h2>Mastery by area</h2>
        <p class="muted small">Solved without the solution counts 1, with it 0.6, part of it 0.4, stuck 0.1; harder problems weigh more, and every area starts from a cautious 30% that your work then outweighs.</p>
        <div class="co-ams">${areaCards}</div></section>
      ${sugg.length ? `<section class="section"><h2>Weakest topics</h2><p class="muted small">The chapters where your marked problems went worst. The suggested next mission is one problem from each.</p>
        <div class="co-weak">${sugg.map((s) => `<div class="co-weak-r card-flat"><div><b>${esc(chShort(s.x.id))}</b><span class="muted small">${pct(s.x.m)} mastery · ${plural(s.x.n, 'problem')}</span></div><button class="btn btn-primary btn-sm" type="button" data-focus="${esc(s.p.id)}">${JB.icon('play')}<span>${esc(s.p.title)}</span></button></div>`).join('')}</div></section>` : ''}
      <section class="section"><h2>Mock exams</h2>
        ${runs.length ? `<div class="co-chart"></div>
          <details class="co-table"><summary class="small">Show as a table</summary><div class="tw"><table><thead><tr><th>Exam</th><th>Date</th><th>A</th><th>C</th><th>G</th><th>N</th><th>Total</th></tr></thead><tbody>${runs.map((r) => `<tr><td>${esc(runLabel(r))}</td><td>${r.end || r.start ? esc(JB.fmtDate(JB.dateKey(new Date(ts(r.end || r.start))))) : '–'}</td>${AREAS.map((a) => `<td>${r.byArea && r.byArea[a] != null ? r.byArea[a] : '–'}</td>`).join('')}<td><b>${runTotal(r)}</b></td></tr>`).join('')}</tbody></table></div></details>`
          : `<div class="co-empty"><p>No mock exams yet. From week 9 the plan puts one on the weekend; the trend line appears after the first.</p><a class="btn" href="#mocks">${JB.icon('exam')}<span>See the mock exams</span></a></div>`}
      </section>
      <section class="section"><h2>Time per problem</h2>
        ${an.durs.all.length ? `<p class="muted small">Median minutes per attempt, from ${plural(an.durs.all.length, 'timed attempt')}${avgHints != null ? `; on average ${avgHints.toFixed(1)} hints per attempt` : ''}.</p>
          <div class="co-dur">${durArea.map((d) => `<div class="co-dur-r"><span>${JB.areaBadge(d.a)}</span><span class="co-dur-bar"><i class="t${d.a}" style="width:${d.m ? (d.m / maxDur) * 100 : 0}%"></i></span><span class="co-dur-v">${d.m ? Math.round(d.m) + ' min' : '–'}</span></div>`).join('')}</div>
          ${durDiff.length ? `<p class="small co-dur-d">By difficulty: ${durDiff.map((x) => `${JB.diffDots(x.d)} ${Math.round(x.m)} min`).join('<span class="co-dot">·</span>')}</p>` : ''}`
          : '<p class="muted">No timed attempts yet. Focus sessions record the time automatically.</p>'}
      </section>
      <section class="section"><h2>By chapter</h2><div class="co-chms">${chRows}</div></section>
      ${techs.length ? `<section class="section"><h2>Techniques to strengthen</h2><p class="muted small">Techniques tagged on at least two of your problems, weakest first.</p><ul class="co-techs">${techs.slice(0, 6).map((x) => `<li><a href="${chHash(x.t.ch, x.t.anchor)}"><span class="co-tech-n">${esc(x.t.num)}</span><span>${texify(x.t.title)}</span></a><span class="muted small">${pct(x.m)} · ${x.n}</span></li>`).join('')}</ul></section>` : ''}
    </div>`;
    JB.typeset(el);
    const rings = $$('.co-am-ring', el);
    requestAnimationFrame(() => an.areaM.forEach((x, i) => setRing(rings[i], x.n ? x.m : 0)));
    const ch = $('.co-chart', el); if (ch) mockChart(ch, runs);
    el.onclick = (e) => { const b = e.target.closest('[data-focus]'); if (b) C.startFocus({ problemId: b.dataset.focus }); };
  }

  /* ------------------------------------------------------------ #settings */
  const SHORTCUTS = [
    ['Anywhere', [['g', 'Today'], ['/', 'Search'], ['?', 'All shortcuts for this page']]],
    ['Today', [['s', 'Start today’s mission']]],
    ['Focus session', [['Space', 'Pause or resume'], ['h', 'Next hint'], ['p', 'Park a stray thought'], ['Esc', 'End or leave the session']]],
  ];
  function renderSettings(el) {
    JB.shell.title('Settings');
    const s = JB.settings(), p = JB.profile.get(), dp = dayPlan();
    const tog = (key, label, sub) => `<label class="toggle"><span>${esc(label)}${sub ? `<span class="co-set-sub">${esc(sub)}</span>` : ''}</span><input type="checkbox" data-set="${key}" ${s[key] ? 'checked' : ''}></label>`;
    const num = (key, label, min, max) => `<label class="co-dp-f"><span>${esc(label)}</span><input type="number" inputmode="numeric" min="${min}" max="${max}" step="5" data-dp="${key}" value="${esc(dp[key])}"><i>min</i></label>`;
    const time = (key, label) => `<label class="co-dp-f"><span>${esc(label)}</span><input type="time" data-dp="${key}" value="${esc(dp[key])}"></label>`;
    el.innerHTML = `<div class="page co-set">
      <div class="page-head"><a class="backlink" href="#me">${JB.icon('back')} Progress</a><div class="eyebrow">Settings</div><h1>Settings</h1></div>

      <section class="co-set-s card"><h2>Your why</h2>
        <p class="muted small">Shown on Today and before every focus session.</p>
        <textarea data-prof="why" maxlength="220" rows="2" placeholder="One sentence, in your own words.">${esc(p.why || '')}</textarea></section>

      <section class="co-set-s card" id="set-date"><h2>Contest and plan</h2>
        <label class="field"><span class="label">JBMO date</span><input type="date" data-prof="jbmoDate" value="${esc(jbmoDate())}"></label>
        <p class="muted small co-set-n">${p.jbmoExact ? `${plural(daysToJbmo(), 'day')} to go.` : 'The 2027 date is not announced yet; late June is the default. Set your exact date when it is published.'}</p>
        <label class="field"><span class="label">Week 1 started on</span><input type="date" data-prof="startDate" value="${esc(JB.plan.start() || JB.today())}"></label>
        <p class="muted small co-set-n">That makes today week ${JB.plan.week()} of 16${planIdx() >= 112 ? ' (the plan is complete; you are in reserve weeks)' : ''}.</p>
        ${JB.placement ? `<div class="co-set-row"><span>Level check</span><a class="btn btn-sm" href="#level">${JB.placement.has() ? 'See or change your level' : 'Find your level'}</a></div>` : ''}</section>

      <section class="co-set-s card"><h2>Appearance</h2>
        <div class="co-set-row"><span>Theme</span>${JB.ui.seg('theme', [{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], s.theme || 'auto')}</div>
        ${tog('minimal', 'Minimal mode', 'No colour, no motion: only the work.')}
        ${tog('reduceMotion', 'Reduce motion', 'Also follows your system setting.')}</section>

      <section class="co-set-s card"><h2>Sound and touch</h2>
        ${tog('sound', 'Sounds', 'A soft chime at the end of a round. Off by default.')}
        ${tog('haptics', 'Haptics', 'A light tap on phones that support it.')}
        ${tog('ambient', 'Brown noise in focus sessions', 'Starts only when you begin a session.')}</section>

      <section class="co-set-s card" id="day-plan"><h2>Your day</h2>
        <p class="muted small">Used for “Today’s plan”. The olympiad block follows the book: warm-up, new material, one problem in full, error log.</p>
        <div class="co-dp">
          ${time('schoolStart', 'School starts')}${time('schoolEnd', 'School ends')}
          ${num('rest', 'Lunch and rest', 0, 180)}${num('homework', 'Homework', 0, 240)}${num('gap', 'Break before training', 0, 60)}
          ${num('warm', 'Warm-up', 5, 60)}${num('newMat', 'New material', 15, 120)}${num('problem', 'One problem', 15, 120)}${num('log', 'Error log', 5, 60)}
          ${time('weekendStart', 'Weekend start')}${time('sleep', 'Sleep by')}
        </div>
        <div class="co-set-row"><span>Weekend</span>${JB.ui.seg('weekend', [{ value: 'fri-sat', label: 'Fri–Sat' }, { value: 'sat-sun', label: 'Sat–Sun' }], dp.weekend)}</div>
        <p class="muted small">The first weekend day holds mocks and checkpoints from week 9; the second has a normal session and the weekly error-log reread.</p></section>

      <section class="co-set-s card" id="data"><h2>Your data</h2>
        <p class="muted small">Everything stays on this device${JB.store.ok() ? '' : ' (storage is blocked here, so progress lasts only until you close the page; export it)'}. Export a copy now and then.</p>
        <div class="row"><button class="btn" type="button" data-x="download">${JB.icon('download')}<span>Download progress</span></button><button class="btn" type="button" data-x="copy">${JB.icon('copy')}<span>Copy as text</span></button></div>
        <textarea class="co-x-out" readonly hidden rows="5" aria-label="Progress as text"></textarea>
        <h3 class="co-set-h3">Import</h3>
        <div class="row"><label class="btn">${JB.icon('upload')}<span>Choose a file</span><input type="file" accept=".json,application/json,text/plain" data-x="file" class="sr"></label></div>
        <textarea data-x="paste" rows="3" placeholder="…or paste exported progress here"></textarea>
        <div class="row"><button class="btn btn-sm" type="button" data-x="import">Import pasted text</button></div>
        <p class="co-x-msg small" aria-live="polite"></p></section>

      <section class="co-set-s card"><h2>Keyboard shortcuts</h2>
        <div class="co-keys">${SHORTCUTS.map(([g, ks]) => `<div><h3 class="co-set-h3">${esc(g)}</h3>${ks.map(([k, d]) => `<div class="co-key"><kbd>${esc(k)}</kbd><span>${esc(d)}</span></div>`).join('')}</div>`).join('')}</div></section>

      <section class="co-set-s card co-danger"><h2>Start over</h2>
        <p class="muted small">Deletes all progress, sessions, error log and settings on this device.</p>
        <button class="btn btn-danger" type="button" data-x="reset">Reset everything</button></section>
    </div>`;
    const saved = () => JB.ui.note('Saved', 1200);
    $$('[data-set]', el).forEach((i) => i.addEventListener('change', () => { JB.profile.set({ [i.dataset.set]: i.checked }); saved(); }));
    JB.ui.bindSeg(el, 'theme', (v) => { JB.profile.set({ theme: v }); saved(); });
    JB.ui.bindSeg(el, 'weekend', (v) => { JB.profile.set({ dayPlan: Object.assign({}, JB.profile.get().dayPlan, { weekend: v }) }); C.resetMission(); saved(); });
    $$('[data-prof]', el).forEach((i) => i.addEventListener('change', () => {
      const k = i.dataset.prof, v = i.value.trim();
      if ((k === 'jbmoDate' || k === 'startDate') && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
      const patch = { [k]: v };
      if (k === 'jbmoDate') patch.jbmoExact = true;
      JB.profile.set(patch);
      if (k !== 'why') { C.resetMission(); renderSettings(fresh(el)); }
      saved();
    }));
    $$('[data-dp]', el).forEach((i) => i.addEventListener('change', () => {
      const k = i.dataset.dp; let v = i.value;
      if (i.type === 'number') { v = JB.clamp(Math.round(+v || 0), +i.min, +i.max); i.value = v; }
      else if (!/^\d{1,2}:\d{2}$/.test(v)) return;
      JB.profile.set({ dayPlan: Object.assign({}, JB.profile.get().dayPlan, { [k]: v }) });
      if (['warm', 'newMat', 'problem', 'log'].includes(k)) C.resetMission();
      saved();
    }));
    const msg = $('.co-x-msg', el);
    const exportText = () => JSON.stringify(JB.store.exportAll(), null, 1);
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      const x = b.dataset.x;
      if (x === 'download') {
        const ok = JB.ui.download(`forty-out-of-forty-progress-${JB.today()}.json`, exportText());
        msg.textContent = ok ? 'Download started. If nothing appears, your browser blocked it here: use Copy as text.' : 'Download is blocked here. Use Copy as text instead.';
      } else if (x === 'copy') {
        const t = exportText(); const ok = await JB.ui.copy(t);
        const out = $('.co-x-out', el);
        if (!ok) { out.hidden = false; out.value = t; out.focus(); out.select(); msg.textContent = 'Copying is blocked here: the text is selected below, copy it by hand.'; }
        else msg.textContent = 'Copied. Paste it into a note or a file to keep it safe.';
      } else if (x === 'import') {
        await doImport($('[data-x=paste]', el).value, el, msg);
      } else if (x === 'reset') {
        const a = await JB.ui.confirm('Reset everything?', 'All progress, sessions, the error log and your settings on this device will be deleted.', 'Continue', 'Cancel');
        if (!a) return;
        const b2 = await JB.ui.dialog({ title: 'Are you sure?', body: '<p>This cannot be undone. If you might want it back, export your progress first.</p>', actions: [{ label: 'Keep my data', value: false, primary: true }, { label: 'Delete everything', value: true, danger: true }] });
        if (!b2) return;
        for (const k of JB.store.keys()) JB.store.remove(k);
        JB.profile.set({ startDate: JB.today(), firstOpen: Date.now() });
        JB.ui.note('Everything was reset.');
        JB.go('home');
      }
    });
    $('[data-x=file]', el).addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => doImport(String(r.result || ''), el, msg);
      r.onerror = () => { msg.textContent = 'Could not read that file.'; };
      r.readAsText(f);
      e.target.value = '';
    });
  }
  async function doImport(text, el, msg) {
    let obj;
    try { obj = JSON.parse(String(text || '').trim()); } catch (e) { msg.textContent = 'That is not valid exported progress (it is not JSON).'; return; }
    if (!obj || obj.app !== 'forty-out-of-forty' || !obj.data || typeof obj.data !== 'object') { msg.textContent = 'That is not a Forty out of Forty progress file.'; return; }
    const d = obj.data;
    const solved = Object.values(d.prob || {}).filter((r) => r && r.status === 'solved').length;
    const sessions = (d.sessions || []).length;
    const when = obj.exported ? new Date(obj.exported).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'an unknown date';
    const v = await JB.ui.dialog({
      title: 'Import progress?',
      body: `<p>Exported on ${esc(when)}: ${plural(solved, 'solved problem')}, ${plural(sessions, 'focus session')}, ${plural(Object.keys(d).length, 'stored item')}.</p><p class="muted small"><b>Merge</b> keeps what is here and overwrites only the parts the file contains. <b>Replace</b> deletes everything here first.</p>`,
      actions: [{ label: 'Cancel', value: null }, { label: 'Replace', value: 'replace', danger: true }, { label: 'Merge', value: 'merge', primary: true }],
    });
    if (!v) return;
    try {
      JB.store.importAll(obj, { merge: v === 'merge' });
      if (!JB.profile.get().startDate) JB.profile.set({ startDate: JB.today() });
      JB.applySettings(); C.resetMission();
      JB.ui.note('Progress imported');
      el = fresh(el); renderSettings(el);
      const m2 = $('.co-x-msg', el); if (m2) m2.textContent = `Imported (${v}). ${plural(solved, 'solved problem')} in the file.`;
    } catch (e) { msg.textContent = 'Import failed: ' + e.message; }
  }

  /* ------------------------------------------------------------ routes */
  const safe = (fn) => async (el, param, anchor) => {
    if (!JB.book.meta) await JB.ready;
    fn(el, param, anchor);
  };
  JB.route('home', safe(renderHome));
  JB.route('focus', safe((el) => focusRoute(el, '')), { focus: true });
  JB.route('focus-', safe((el, param) => focusRoute(el, param)), { focus: true });
  JB.route('plan', safe(renderPlan));
  JB.route('road', safe(renderPlan));
  JB.route('me', safe(renderMe));
  JB.route('stats', safe(renderStats));
  JB.route('prefs', safe(renderSettings));
  JB.route('settings', safe(renderSettings));
  JB.on('imported', () => C.resetMission());
})();
