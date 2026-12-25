/* =====================================================================
   Forty out of Forty · Geometry Lab
   A small exact construction engine (SVG), live readouts, step-by-step
   builds, a stress test ("does the claim survive?") and a conjecture mode.
   Every preset is tied to the book (chapters 13-19). Vanilla JS, offline.
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB) return;

  /* ------------------------------------------------------------ vector maths (world coords, y up) */
  const P_ = (x, y) => ({ x, y });
  const add = (a, b) => P_(a.x + b.x, a.y + b.y);
  const sub = (a, b) => P_(a.x - b.x, a.y - b.y);
  const mul = (a, k) => P_(a.x * k, a.y * k);
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const crs = (a, b) => a.x * b.y - a.y * b.x;
  const len = (a) => Math.hypot(a.x, a.y);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const unit = (a) => { const l = len(a); return l < 1e-12 ? null : P_(a.x / l, a.y / l); };
  const rot = (a, t) => P_(a.x * Math.cos(t) - a.y * Math.sin(t), a.x * Math.sin(t) + a.y * Math.cos(t));
  const perpV = (a) => P_(-a.y, a.x);
  const midP = (a, b) => P_((a.x + b.x) / 2, (a.y + b.y) / 2);
  const DEG = 180 / Math.PI;
  const RAD = Math.PI / 180;
  const finite = (p) => p && isFinite(p.x) && isFinite(p.y);

  const L = (a, b, kind) => (!a || !b || dist(a, b) < 1e-12 ? null : { a, b, kind: kind || 'line' });
  function interLL(l, m) {
    const d1 = sub(l.b, l.a), d2 = sub(m.b, m.a);
    const den = crs(d1, d2);
    if (Math.abs(den) < 1e-11 * len(d1) * len(d2)) return null;
    const t = crs(sub(m.a, l.a), d2) / den;
    return add(l.a, mul(d1, t));
  }
  function interLC(l, c) {
    const d = sub(l.b, l.a), f = sub(l.a, c.c);
    const A = dot(d, d), B = 2 * dot(f, d), C = dot(f, f) - c.r * c.r;
    const disc = B * B - 4 * A * C;
    if (disc < -1e-10 * A * (c.r * c.r + 1e-9)) return [];
    const s = Math.sqrt(Math.max(0, disc));
    return [add(l.a, mul(d, (-B - s) / (2 * A))), add(l.a, mul(d, (-B + s) / (2 * A)))];
  }
  function interCC(c1, c2) {
    const d = dist(c1.c, c2.c);
    if (d < 1e-12) return [];
    if (d > c1.r + c2.r + 1e-10 || d < Math.abs(c1.r - c2.r) - 1e-10) return [];
    const a = (d * d + c1.r * c1.r - c2.r * c2.r) / (2 * d);
    const h = Math.sqrt(Math.max(0, c1.r * c1.r - a * a));
    const u = mul(sub(c2.c, c1.c), 1 / d);
    const m = add(c1.c, mul(u, a));
    return [add(m, mul(perpV(u), h)), add(m, mul(perpV(u), -h))];
  }
  const footP = (p, l) => { const d = sub(l.b, l.a); const t = dot(sub(p, l.a), d) / dot(d, d); return add(l.a, mul(d, t)); };
  const reflLine = (p, l) => { const f = footP(p, l); return P_(2 * f.x - p.x, 2 * f.y - p.y); };
  function circ3(a, b, c) {
    const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    const sc = dist(a, b) * dist(a, c) + 1e-300;
    if (Math.abs(d) / (2 * sc) < 1e-9) return null;
    const a2 = dot(a, a), b2 = dot(b, b), c2 = dot(c, c);
    const o = P_((a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d, (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d);
    return { c: o, r: dist(o, a) };
  }
  const centroidP = (a, b, c) => P_((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3);
  function incentreP(A, B, C) { const a = dist(B, C), b = dist(C, A), c = dist(A, B), s = a + b + c; return s < 1e-12 ? null : P_((a * A.x + b * B.x + c * C.x) / s, (a * A.y + b * B.y + c * C.y) / s); }
  function excentreP(A, B, C) { const a = dist(B, C), b = dist(C, A), c = dist(A, B), s = -a + b + c; return Math.abs(s) < 1e-12 ? null : P_((-a * A.x + b * B.x + c * C.x) / s, (-a * A.y + b * B.y + c * C.y) / s); }
  function orthoP(A, B, C) { const k = circ3(A, B, C); return k ? P_(A.x + B.x + C.x - 2 * k.c.x, A.y + B.y + C.y - 2 * k.c.y) : null; }

  /* measures used by readouts and claims */
  const ang = (a, b, c) => { const u = sub(a, b), v = sub(c, b); return Math.atan2(Math.abs(crs(u, v)), dot(u, v)) * DEG; };
  const lang = (p1, p2, q1, q2) => { const u = sub(p2, p1), v = sub(q2, q1); const t = Math.atan2(Math.abs(crs(u, v)), dot(u, v)) * DEG; return Math.min(t, 180 - t); };
  const side = (a, b, p) => crs(sub(b, a), sub(p, a));
  const powr = (p, c) => dot(sub(p, c.c), sub(p, c.c)) - c.r * c.r;
  const acute = (a, b, c) => ang(b, a, c) < 90 && ang(a, b, c) < 90 && ang(a, c, b) < 90;
  const crosses = (a, c, b, d) => side(a, c, b) * side(a, c, d) < 0 && side(b, d, a) * side(b, d, c) < 0;
  const M = { ang, lang, side, powr, dist, acute };

  /* ------------------------------------------------------------ scene + builder */
  function Scene() { this.objs = []; this.by = {}; this.val = {}; this.st = {}; this.steps = []; }
  Scene.prototype.compute = function () {
    const val = this.val;
    for (const o of this.objs) {
      let r = null;
      const args = o.deps.map((d) => val[d]);
      if (!args.some((a) => a == null)) {
        try { r = o.fn(args, this.st[o.id]); } catch (e) { r = null; }
        if (r) {
          if (o.kind === 'pt' && !finite(r)) r = null;
          else if (o.kind === 'line' && !(finite(r.a) && finite(r.b))) r = null;
          else if (o.kind === 'circle' && !(finite(r.c) && isFinite(r.r) && r.r > 1e-9)) r = null;
        }
      }
      val[o.id] = r || null;
    }
    return val;
  };

  function builder(S) {
    let step = -1, n = 0;
    const put = (o) => {
      o.id = o.id || '#' + n++;
      o.step = Math.max(step, 0);
      o.style = o.style || 'given';
      o.deps = o.deps || [];
      S.objs.push(o); S.by[o.id] = o;
      return o.id;
    };
    const pt = (name, deps, fn, o) => put(Object.assign({ id: name, kind: 'pt', label: name, deps, fn: (a) => fn(...a) }, o));
    const line = (deps, fn, o, kind) => put(Object.assign({ kind: 'line', sub: kind || 'line', deps, fn: (a) => { const l = fn(...a); if (l) l.kind = (o && o.sub) || kind || 'line'; return l; } }, o));
    const circle = (deps, fn, o) => put(Object.assign({ kind: 'circle', deps, fn: (a) => fn(...a) }, o));
    const mark = (type, deps, o) => put(Object.assign({ kind: 'mark', type, deps, fn: (a) => a, style: 'eq' }, o));
    const pick2 = (pts, other) => (pts.length ? (dist(pts[0], other) >= dist(pts[1], other) ? pts[0] : pts[1]) : null);
    const g = {
      step(text) { S.steps.push(text); step = S.steps.length - 1; },
      free(name, x, y, o) { S.st[name] = { type: 'free', x, y }; return put(Object.assign({ id: name, kind: 'pt', label: name, drag: 'free', fn: (a, s) => P_(s.x, s.y) }, o)); },
      fixed(name, x, y, o) { return put(Object.assign({ id: name, kind: 'pt', label: name, fn: () => P_(x, y) }, o)); },
      onCircle(name, c, degA, o) { S.st[name] = { type: 'circle', a: degA * RAD, host: c }; return put(Object.assign({ id: name, kind: 'pt', label: name, drag: 'circle', deps: [c], fn: (a, s) => add(a[0].c, P_(a[0].r * Math.cos(s.a), a[0].r * Math.sin(s.a))) }, o)); },
      onLine(name, l, t, o) {
        o = o || {};
        S.st[name] = { type: 'line', t, host: l, tmin: o.tmin != null ? o.tmin : 0, tmax: o.tmax != null ? o.tmax : 1 };
        return put(Object.assign({ id: name, kind: 'pt', label: name, drag: 'line', deps: [l], fn: (a, s) => add(a[0].a, mul(sub(a[0].b, a[0].a), s.t)) }, o));
      },
      pt,
      mid: (name, A, B, o) => pt(name, [A, B], midP, o),
      inter: (name, l1, l2, o) => pt(name, [l1, l2], interLL, o),
      lc: (name, l, c, other, o) => pt(name, [l, c, other], (l_, c_, p) => pick2(interLC(l_, c_), p), o),
      cc: (name, c1, c2, other, o) => pt(name, [c1, c2, other], (a, b, p) => pick2(interCC(a, b), p), o),
      foot: (name, P, l, o) => pt(name, [P, l], footP, o),
      refl: (name, P, l, o) => pt(name, [P, l], reflLine, o),
      reflP: (name, P, Q, o) => pt(name, [P, Q], (p, q) => P_(2 * q.x - p.x, 2 * q.y - p.y), o),
      rotate: (name, P, C, deg, o) => pt(name, [P, C], (p, c) => add(c, rot(sub(p, c), deg * RAD)), o),
      homo: (name, P, C, k, o) => pt(name, [P, C], (p, c) => add(c, mul(sub(p, c), k)), o),
      circumcentre: (name, A, B, C, o) => pt(name, [A, B, C], (a, b, c) => { const k = circ3(a, b, c); return k && k.c; }, o),
      incentre: (name, A, B, C, o) => pt(name, [A, B, C], incentreP, o),
      excentre: (name, A, B, C, o) => pt(name, [A, B, C], excentreP, o),
      centroid: (name, A, B, C, o) => pt(name, [A, B, C], centroidP, o),
      orthocentre: (name, A, B, C, o) => pt(name, [A, B, C], orthoP, o),
      ninePoint: (name, A, B, C, o) => pt(name, [A, B, C], (a, b, c) => { const k = circ3(a, b, c); return k && P_((a.x + b.x + c.x - k.c.x) / 2, (a.y + b.y + c.y - k.c.y) / 2); }, o),
      tangentFrom: (name, P, c, idx, o) => pt(name, [P, c], (p, c_) => { const d = dist(p, c_.c); if (d <= c_.r * (1 + 1e-9)) return null; const u = unit(sub(p, c_.c)); return add(c_.c, mul(rot(u, (idx ? -1 : 1) * Math.acos(c_.r / d)), c_.r)); }, o),
      line: (A, B, o) => line([A, B], (a, b) => L(a, b), o, 'line'),
      seg: (A, B, o) => line([A, B], (a, b) => L(a, b), o, 'seg'),
      ray: (A, B, o) => line([A, B], (a, b) => L(a, b), o, 'ray'),
      lineF: (deps, fn, o) => line(deps, fn, o, (o && o.sub) || 'line'),
      hull: (pts, o) => line(pts, (...ps) => {
        let u = null;
        for (let i = 1; i < ps.length && !u; i++) u = unit(sub(ps[i], ps[0]));
        if (!u) return null;
        let lo = Infinity, hi = -Infinity;
        for (const p of ps) { const t = dot(sub(p, ps[0]), u); lo = Math.min(lo, t); hi = Math.max(hi, t); }
        return L(add(ps[0], mul(u, lo)), add(ps[0], mul(u, hi)));
      }, o, 'seg'),
      perp: (P, l, o) => line([P, l], (p, l_) => L(p, add(p, perpV(sub(l_.b, l_.a)))), o, 'line'),
      par: (P, l, o) => line([P, l], (p, l_) => L(p, add(p, sub(l_.b, l_.a))), o, 'line'),
      perpBis: (A, B, o) => line([A, B], (a, b) => { const m = midP(a, b); return L(m, add(m, perpV(sub(b, a)))); }, o, 'line'),
      bisector: (A, B, C, o) => line([A, B, C], (a, b, c) => { const u = unit(sub(a, b)), v = unit(sub(c, b)); if (!u || !v) return null; const d = add(u, v); return len(d) < 1e-9 ? null : L(b, add(b, d)); }, o, 'line'),
      extBisector: (A, B, C, o) => line([A, B, C], (a, b, c) => { const u = unit(sub(a, b)), v = unit(sub(c, b)); if (!u || !v) return null; const d = sub(u, v); return len(d) < 1e-9 ? null : L(b, add(b, d)); }, o, 'line'),
      tangentAt: (P, c, o) => line([P, c], (p, c_) => L(p, add(p, perpV(sub(p, c_.c)))), o, 'line'),
      circle: (O, P, o) => circle([O, P], (c, p) => ({ c, r: dist(c, p) }), o),
      circleR: (O, r, o) => circle([O], (c) => ({ c, r }), o),
      circle3: (A, B, C, o) => circle([A, B, C], circ3, o),
      circleF: (deps, fn, o) => circle(deps, fn, o),
      angle: (A, B, C, o) => mark('angle', [A, B, C], o),
      right: (A, B, C, o) => mark('right', [A, B, C], Object.assign({ style: 'aux' }, o)),
      ticks: (A, B, n, o) => mark('tick', [A, B], Object.assign({ n }, o)),
    };
    return g;
  }

  function makeScene(p) {
    const S = new Scene();
    p.build(builder(S));
    if (!S.steps.length) S.steps.push('The figure');
    S.base = JSON.parse(JSON.stringify(S.st));
    S.compute();
    return S;
  }

  /* ------------------------------------------------------------ claims and the stress test (pure) */
  const TOL = 1e-6;
  function evalClaim(S, spec) {
    try {
      const l = spec.lhs(S.val), r = spec.rhs(S.val);
      if (!isFinite(l) || !isFinite(r)) return null;
      return { l, r, err: Math.abs(l - r) / Math.max(1, Math.abs(l), Math.abs(r)) };
    } catch (e) { return null; }
  }
  function isDegenerate(S, p) {
    const drag = [];
    for (const o of S.objs) {
      if (o.kind !== 'pt') continue;
      const v = S.val[o.id];
      if (v && (Math.abs(v.x) > 40 || Math.abs(v.y) > 40)) return true;
      if (o.drag && v) drag.push(v);
    }
    for (let i = 0; i < drag.length; i++) for (let j = i + 1; j < drag.length; j++) if (dist(drag[i], drag[j]) < 0.012) return true;
    if (p.tri) {
      const [a, b, c] = p.tri.map((k) => S.val[k]);
      if (!a || !b || !c) return true;
      const area2 = Math.abs(crs(sub(b, a), sub(c, a)));
      const mx = Math.max(dist(a, b), dist(b, c), dist(c, a));
      if (area2 / mx < 0.004) return true;
    }
    return false;
  }
  function condState(S, p) {
    return (p.conditions || []).map((c) => { try { return !!c.test(S.val); } catch (e) { return null; } });
  }

  /* random and deliberately awkward configurations */
  function sampleState(S, kind, rnd, B) {
    const st = JSON.parse(JSON.stringify(S.base));
    const keys = Object.keys(st);
    const frees = keys.filter((k) => st[k].type === 'free');
    const circs = keys.filter((k) => st[k].type === 'circle');
    const lines = keys.filter((k) => st[k].type === 'line');
    const U = (a, b) => a + (b - a) * rnd();
    const pickK = (arr) => arr[Math.floor(rnd() * arr.length)];
    const randomAll = () => {
      for (const k of frees) { st[k].x = U(-B.x, B.x); st[k].y = U(-B.y, B.y); }
      for (const k of circs) st[k].a = U(0, 2 * Math.PI);
      for (const k of lines) st[k].t = U(st[k].tmin, st[k].tmax);
    };
    const jitter = (amt) => {
      for (const k of frees) { st[k].x = JB.clamp(st[k].x + U(-amt, amt), -B.x, B.x); st[k].y = JB.clamp(st[k].y + U(-amt, amt), -B.y, B.y); }
      for (const k of circs) st[k].a += U(-amt * 1.6, amt * 1.6);
      for (const k of lines) st[k].t = JB.clamp(st[k].t + U(-amt, amt) * (st[k].tmax - st[k].tmin) * 0.6, st[k].tmin, st[k].tmax);
    };
    const three = () => { const a = frees.slice(); const out = []; while (out.length < 3 && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; };
    switch (kind) {
      case 'jitter': jitter(0.28); break;
      case 'random': randomAll(); break;
      case 'near': {
        randomAll();
        if (frees.length >= 3) {
          const [x, y, z] = three();
          const Y = st[y], Z = st[z], l = L(P_(Y.x, Y.y), P_(Z.x, Z.y));
          if (l) { const f = footP(P_(st[x].x, st[x].y), l); const u = unit(perpV(sub(l.b, l.a))); const e = U(0.008, 0.05) * (rnd() < 0.5 ? -1 : 1); st[x].x = f.x + u.x * e; st[x].y = f.y + u.y * e; }
        } else if (circs.length >= 2) { const [a, b] = JB.shuffle(circs, rnd); st[a].a = st[b].a + U(0.02, 0.06) * (rnd() < 0.5 ? -1 : 1); }
        else if (lines.length) { const k = pickK(lines); st[k].t = rnd() < 0.5 ? st[k].tmin + 0.004 : st[k].tmax - 0.004; }
        break;
      }
      case 'swap': {
        jitter(0.12);
        if (frees.length >= 3) {
          const [x, y, z] = three();
          const l = L(P_(st[y].x, st[y].y), P_(st[z].x, st[z].y));
          if (l) { const r = reflLine(P_(st[x].x, st[x].y), l); st[x].x = JB.clamp(r.x, -B.x, B.x); st[x].y = JB.clamp(r.y, -B.y, B.y); }
        }
        if (circs.length >= 2) { const [a, b] = JB.shuffle(circs, rnd); st[a].a = 2 * st[b].a - st[a].a; }
        else if (circs.length === 1) st[circs[0]].a += Math.PI + U(-0.4, 0.4);
        for (const k of lines) if (rnd() < 0.6) st[k].t = st[k].tmin + st[k].tmax - st[k].t;
        break;
      }
      case 'obtuse': {
        randomAll();
        if (frees.length >= 3) {
          const [x, y, z] = three();
          const m = P_((st[y].x + st[z].x) / 2, (st[y].y + st[z].y) / 2);
          const d = P_(st[z].x - st[y].x, st[z].y - st[y].y);
          const u = unit(perpV(d)); const h = len(d) * U(0.08, 0.3) * (rnd() < 0.5 ? -1 : 1);
          if (u) { st[x].x = JB.clamp(m.x + u.x * h, -B.x, B.x); st[x].y = JB.clamp(m.y + u.y * h, -B.y, B.y); }
        }
        if (circs.length >= 3) { const c = JB.shuffle(circs, rnd); const a0 = U(0, 6.3); st[c[0]].a = a0; st[c[1]].a = a0 + U(0.2, 0.9); st[c[2]].a = a0 + U(0.9, 2.4); }
        break;
      }
      case 'far': {
        randomAll();
        if (frees.length) { const k = pickK(frees); st[k].x = (rnd() < 0.5 ? -1 : 1) * U(0.95, 1) * B.x; st[k].y = U(-B.y, B.y); }
        if (circs.length >= 2) { const a0 = U(0, 6.3); for (const k of circs) st[k].a = a0 + U(-0.35, 0.35); }
        for (const k of lines) if (rnd() < 0.5) st[k].t = rnd() < 0.5 ? st[k].tmin : st[k].tmax;
        break;
      }
      default: randomAll();
    }
    return st;
  }
  const KINDS = ['jitter', 'random', 'near', 'jitter', 'swap', 'random', 'obtuse', 'jitter', 'far', 'random'];

  function stressRun(p, spec, n, seed) {
    const S = makeScene(p);
    const rnd = JB.seeded(seed || 12345);
    const B = { x: 1.15, y: 0.9 };
    const conds = p.conditions || [];
    const res = { n, valid: 0, pass: 0, fail: 0, skipped: 0, worst: null, worstFail: null, samples: [], condStats: conds.map(() => ({ failViol: 0, passViol: 0, passOk: 0, failOk: 0 })) };
    for (let i = 0; i < n; i++) {
      const kind = KINDS[i % KINDS.length];
      S.st = sampleState(S, kind, rnd, B);
      S.compute();
      if (isDegenerate(S, p)) { res.skipped++; continue; }
      const c = evalClaim(S, spec);
      if (!c) { res.skipped++; continue; }
      res.valid++;
      const ok = c.err <= TOL;
      if (ok) res.pass++; else res.fail++;
      const cs = condState(S, p);
      cs.forEach((v, j) => { const s = res.condStats[j]; if (v === false) { if (ok) s.passViol++; else s.failViol++; } else if (v === true) { if (ok) s.passOk++; else s.failOk++; } });
      const snap = { st: JSON.parse(JSON.stringify(S.st)), err: c.err, l: c.l, r: c.r, kind, ok };
      if (!res.worst || c.err > res.worst.err) res.worst = snap;
      if (!ok && (!res.worstFail || c.err > res.worstFail.err)) res.worstFail = snap;
      if (res.samples.length < 7 && (i % 3 === 0 || !ok)) res.samples.push(snap);
    }
    let verdict = 'survives', explained = -1;
    if (res.fail > 0) {
      explained = res.condStats.findIndex((s) => s.failViol === res.fail && s.failOk === 0);
      verdict = explained >= 0 ? 'depends' : 'breaks';
    }
    res.verdict = verdict; res.explained = explained;
    return res;
  }

  /* ------------------------------------------------------------ presets (each tied to the book) */
  const tx = (s) => String(s).replace(/\$([^$]+)\$/g, (m, t) => JB.tex(t));
  const PRESETS = [
    /* ---------------- Chapter 13 */
    {
      id: 'inscribed', title: 'The inscribed angle theorem', ch: 'ch13', anchor: 'theorem-angle-inscribed',
      problems: ['ex:angle-j2007', 'ex:angle-j2018', 'paper-2018-p4'],
      notice: 'Slide P anywhere on the big arc: the angle at P never changes, and it is always half the angle at the centre.',
      drag: 'Drag A, B and P along the circle.',
      build(g) {
        g.step('Draw the circle and mark its centre O.');
        g.fixed('O', 0, 0, { dir: 200 });
        g.circleR('O', 0.86, { id: 'w' });
        g.step('Choose a chord AB and a point P on the circle.');
        g.onCircle('A', 'w', 205); g.onCircle('B', 'w', -28); g.onCircle('P', 'w', 105);
        g.seg('A', 'B', { style: 'faint' });
        g.step('The inscribed angle at P.');
        g.seg('P', 'A'); g.seg('P', 'B'); g.angle('A', 'P', 'B', { style: 'key' });
        g.step('The central angle on the same chord.');
        g.seg('O', 'A', { style: 'aux' }); g.seg('O', 'B', { style: 'aux' }); g.angle('A', 'O', 'B', { style: 'eq', n: 2 });
        g.step('The proof: the diameter through P splits both angles into isosceles pieces.');
        g.reflP("P'", 'P', 'O', { style: 'aux' }); g.seg('P', "P'", { style: 'aux' });
      },
      readouts: [
        { label: '∠APB', type: 'deg', f: (v) => ang(v.A, v.P, v.B) },
        { label: '∠AOB', type: 'deg', f: (v) => ang(v.A, v.O, v.B) },
        { label: '∠APB ÷ ∠AOB', type: 'ratio', f: (v) => ang(v.A, v.P, v.B) / ang(v.A, v.O, v.B) },
      ],
      claim: { text: '∠APB = ½ ∠AOB', lhsLabel: '∠APB', rhsLabel: '½∠AOB', type: 'deg', lhs: (v) => ang(v.A, v.P, v.B), rhs: (v) => ang(v.A, v.O, v.B) / 2 },
      conditions: [{ text: 'P and the centre O are on the same side of AB (P is on the major arc)', fail: 'P is on the minor arc, so it sees the other arc AB', test: (v) => side(v.A, v.B, v.P) * side(v.A, v.B, v.O) > 0 }],
      expect: 'depends',
      why: 'Draw the diameter $PP\'$. Triangles $OPA$ and $OPB$ are isosceles, so the exterior angles give $\\angle AOP\'=2\\angle APO$ and $\\angle BOP\'=2\\angle BPO$. Adding (or subtracting, when $O$ is outside the angle) gives $\\angle AOB=2\\angle APB$.',
      stressNote: 'On the minor arc the same proof gives the reflex angle, so there $\\angle APB=180^\\circ-\\tfrac12\\angle AOB$. The theorem is about the arc that $P$ does not lie on.',
    },
    {
      id: 'cyclic-quad', title: 'Cyclic quadrilateral: opposite angles', ch: 'ch13', anchor: 'theorem-angle-cyclic',
      problems: ['ex:angle-sl13g1', 'ex:angle-j2010', 'pr:angle12', 'paper-2006-p2', 'paper-2007-p2'],
      notice: 'Opposite angles always add up to 180°, and the two green angles on the chord BC stay equal.',
      drag: 'Drag A, B, C and D along the circle.',
      build(g) {
        g.step('Draw a circle.');
        g.fixed('O', 0, 0, { style: 'hidden' });
        g.circleR('O', 0.86, { id: 'w' });
        g.step('Put four points on it, in order.');
        g.onCircle('A', 'w', 200); g.onCircle('B', 'w', 300); g.onCircle('C', 'w', 15); g.onCircle('D', 'w', 115);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'D'); g.seg('D', 'A');
        g.step('Mark the opposite angles at B and D.');
        g.angle('A', 'B', 'C', { style: 'key' }); g.angle('C', 'D', 'A', { style: 'key', n: 2 });
        g.step('Diagonals: equal angles on the same chord.');
        g.seg('A', 'C', { style: 'aux' }); g.seg('B', 'D', { style: 'aux' });
        g.angle('B', 'A', 'C', { style: 'eq' }); g.angle('B', 'D', 'C', { style: 'eq' });
      },
      readouts: [
        { label: '∠ABC', type: 'deg', f: (v) => ang(v.A, v.B, v.C) },
        { label: '∠CDA', type: 'deg', f: (v) => ang(v.C, v.D, v.A) },
        { label: '∠BAC', type: 'deg', f: (v) => ang(v.B, v.A, v.C) },
        { label: '∠BDC', type: 'deg', f: (v) => ang(v.B, v.D, v.C) },
      ],
      claim: { text: '∠ABC + ∠CDA = 180°', lhsLabel: '∠ABC + ∠CDA', rhsLabel: '180°', type: 'deg', lhs: (v) => ang(v.A, v.B, v.C) + ang(v.C, v.D, v.A), rhs: () => 180 },
      conditions: [{ text: 'ABCD is convex in this order (B and D on opposite sides of AC)', fail: 'B and D are on the same side of AC, so ABCD is crossed', test: (v) => side(v.A, v.C, v.B) * side(v.A, v.C, v.D) < 0 }],
      expect: 'depends',
      why: 'The inscribed angles at $B$ and $D$ stand on the two arcs $AC$, which together make the whole circle of $360^\\circ$. Each inscribed angle is half its arc, so they add up to $180^\\circ$.',
      stressNote: 'If $B$ and $D$ are on the same side of $AC$, they see the same arc and $\\angle ABC=\\angle ADC$ instead. Directed angles mod $180^\\circ$ cover both pictures at once.',
    },
    {
      id: 'tangent-chord', title: 'The tangent–chord angle', ch: 'ch13', anchor: 'theorem-angle-tangent',
      problems: ['ex:angle-sl15g1', 'pr:angle4', 'pr:angle11', 'paper-2001-p2', 'paper-2020-p2'],
      notice: 'The angle between the tangent and the chord AB equals the inscribed angle at C on the other side.',
      drag: 'Drag A, B, C on the circle and T along the tangent.',
      build(g) {
        g.step('A circle and a point A on it.');
        g.fixed('O', 0, 0.02, { dir: 200 });
        g.circleR('O', 0.8, { id: 'w' });
        g.onCircle('A', 'w', 250);
        g.step('The tangent at A: perpendicular to the radius OA.');
        g.tangentAt('A', 'w', { id: 't' });
        g.onLine('T', 't', 0.9, { tmin: -1.4, tmax: 1.4 });
        g.seg('O', 'A', { style: 'aux' }); g.right('O', 'A', 'T');
        g.step('A chord AB and a point C on the far side.');
        g.onCircle('B', 'w', 345); g.onCircle('C', 'w', 130);
        g.seg('A', 'B'); g.seg('C', 'A'); g.seg('C', 'B');
        g.step('The two equal angles.');
        g.angle('T', 'A', 'B', { style: 'key' }); g.angle('A', 'C', 'B', { style: 'key' });
        g.step('Proof: replace C by the antipode of A; the tangent makes a right angle with that diameter.');
        g.reflP("A'", 'A', 'O', { style: 'aux' }); g.seg('A', "A'", { style: 'aux' }); g.seg("A'", 'B', { style: 'aux' });
        g.angle('A', "A'", 'B', { style: 'eq' });
      },
      readouts: [
        { label: '∠TAB', type: 'deg', f: (v) => ang(v.T, v.A, v.B) },
        { label: '∠ACB', type: 'deg', f: (v) => ang(v.A, v.C, v.B) },
      ],
      claim: { text: '∠TAB = ∠ACB', lhsLabel: '∠TAB', rhsLabel: '∠ACB', type: 'deg', lhs: (v) => ang(v.T, v.A, v.B), rhs: (v) => ang(v.A, v.C, v.B) },
      conditions: [{ text: 'T and C lie on opposite sides of the chord AB', fail: 'T and C are on the same side of AB', test: (v) => side(v.A, v.B, v.T) * side(v.A, v.B, v.C) < 0 }],
      expect: 'depends',
      why: 'Let $A\'$ be the antipode of $A$. Then $\\angle ABA\'=90^\\circ$ and the tangent is perpendicular to $AA\'$, so $\\angle TAB=90^\\circ-\\angle BAA\'=\\angle AA\'B=\\angle ACB$ (same chord $AB$).',
      stressNote: 'Move $T$ to the other side of $A$ and the tangent–chord angle becomes $180^\\circ-\\angle ACB$: the angle must be taken on the side away from $C$. This is pitfall “the tangent–chord angle on the wrong side”.',
    },
    {
      id: 'hidden-circle', title: 'Two right angles, one hidden circle', ch: 'ch13', anchor: 'tech-angle-rightcircle',
      problems: ['ex:sim-orthic', 'pr:angle5', 'ex:angle-sl11g2', 'pr:angle8', 'paper-1999-p4'],
      notice: 'The feet of two altitudes are always the same distance from the midpoint of BC as B and C are.',
      drag: 'Drag A, B and C anywhere, even to make an obtuse triangle.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC.');
        g.free('A', -0.25, 0.8); g.free('B', -0.95, -0.55); g.free('C', 0.95, -0.55);
        g.seg('A', 'B', { id: 'AB' }); g.seg('B', 'C', { id: 'BC' }); g.seg('C', 'A', { id: 'CA' });
        g.line('A', 'B', { id: 'lAB', style: 'faint' }); g.line('C', 'A', { id: 'lCA', style: 'faint' });
        g.step('Two altitudes, BE and CF.');
        g.foot('E', 'B', 'lCA', { dir: 40 }); g.foot('F', 'C', 'lAB', { dir: 140 });
        g.seg('B', 'E'); g.seg('C', 'F'); g.right('B', 'E', 'A'); g.right('C', 'F', 'A');
        g.step('Both right angles stand on BC: look for the circle with diameter BC.');
        g.mid('M', 'B', 'C', { style: 'aux', dir: -90 });
        g.circle('M', 'B', { style: 'key' });
        g.seg('M', 'E', { style: 'aux' }); g.seg('M', 'F', { style: 'aux' });
        g.ticks('M', 'E', 1); g.ticks('M', 'F', 1); g.ticks('B', 'M', 1); g.ticks('M', 'C', 1);
      },
      readouts: [
        { label: 'ME', type: 'len', f: (v) => dist(v.M, v.E) },
        { label: 'MF', type: 'len', f: (v) => dist(v.M, v.F) },
        { label: 'MB', type: 'len', f: (v) => dist(v.M, v.B) },
        { label: '∠BEC', type: 'deg', f: (v) => ang(v.B, v.E, v.C) },
      ],
      claim: { text: 'ME = MF = MB (B, C, E, F concyclic)', lhsLabel: 'ME', rhsLabel: 'MB', type: 'len', lhs: (v) => Math.max(dist(v.M, v.E), dist(v.M, v.F)), rhs: (v) => dist(v.M, v.B) },
      expect: 'survives',
      why: 'Because $\\angle BEC=90^\\circ$, the point $E$ sees $BC$ at a right angle, so it lies on the circle with diameter $BC$ (Thales); the same holds for $F$. The centre of that circle is the midpoint $M$, hence $ME=MF=MB=MC$.',
      stressNote: 'It survives even for obtuse triangles, where the feet fall on the extensions of the sides: the right angles are still there.',
    },
    {
      id: 'reim', title: 'Reim’s theorem', ch: 'ch13', anchor: 'theorem-angle-reim',
      problems: ['ex:angle-twocirc', 'pr:angle2', 'paper-2002-p2'],
      notice: 'Two circles meet at P and Q. Whatever lines you draw through P and Q, the red chords stay parallel.',
      drag: 'Drag the centres, P, and the points A and C on the left circle.',
      build(g) {
        g.step('Two circles meeting at P and Q.');
        g.free('O_1', -0.48, 0.0, { style: 'aux', dir: 200 }); g.free('O_2', 0.5, -0.05, { style: 'aux', dir: -20 });
        g.free('P', 0.02, 0.55, { dir: 90 });
        g.line('O_1', 'O_2', { id: 'cl', style: 'hidden' });
        g.refl('Q', 'P', 'cl', { dir: -90 });
        g.circle('O_1', 'P', { id: 'w1' }); g.circle('O_2', 'P', { id: 'w2' });
        g.step('A line through P meets the circles at A and B.');
        g.onCircle('A', 'w1', 160);
        g.line('A', 'P', { id: 'lAP', style: 'hidden' });
        g.lc('B', 'lAP', 'w2', 'P');
        g.hull(['A', 'P', 'B']);
        g.step('A line through Q meets them at C and D.');
        g.onCircle('C', 'w1', 215);
        g.line('C', 'Q', { id: 'lCQ', style: 'hidden' });
        g.lc('D', 'lCQ', 'w2', 'Q');
        g.hull(['C', 'Q', 'D']);
        g.step('The chords AC and BD are parallel.');
        g.seg('A', 'C', { style: 'key' }); g.seg('B', 'D', { style: 'key' });
        g.step('Proof: the common chord PQ links the two circles.');
        g.seg('P', 'Q', { style: 'aux' });
      },
      pre(g) { },
      readouts: [
        { label: 'angle between AC and BD', type: 'deg', f: (v) => lang(v.A, v.C, v.B, v.D) },
        { label: '∠CAP', type: 'deg', f: (v) => ang(v.C, v.A, v.P) },
        { label: '∠DBP', type: 'deg', f: (v) => ang(v.D, v.B, v.P) },
      ],
      claim: { text: 'AC ∥ BD', lhsLabel: '∠(AC, BD)', rhsLabel: '0°', type: 'deg', lhs: (v) => lang(v.A, v.C, v.B, v.D), rhs: () => 0 },
      expect: 'survives',
      why: 'Chase through the common chord: in circle $\\omega_1$, $\\angle(CA,AP)=\\angle(CQ,QP)$, and in circle $\\omega_2$, $\\angle(DQ,QP)=\\angle(DB,BP)$. Since $C,Q,D$ and $A,P,B$ are collinear, $\\angle(CA,AB)=\\angle(DB,AB)$, so $AC\\parallel BD$.',
      stressNote: 'Stated with directed angles mod $180^\\circ$, the proof does not care where the points fall, and the stress test agrees: no configuration breaks it.',
    },
    {
      id: 'miquel', title: 'Miquel’s theorem', ch: 'ch13', anchor: 'theorem-angle-miquel',
      problems: ['paper-2021-p3', 'ex:angle-twocirc'],
      notice: 'Pick any point on each side: the three circles through a vertex and its two neighbours always share one point.',
      drag: 'Drag A, B, C and the points D, E, F along the side lines.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC.');
        g.free('A', -0.15, 0.82); g.free('B', -0.98, -0.6); g.free('C', 0.95, -0.55);
        g.seg('A', 'B', { id: 'sAB' }); g.seg('B', 'C', { id: 'sBC' }); g.seg('C', 'A', { id: 'sCA' });
        g.step('A point on each side.');
        g.onLine('D', 'sBC', 0.45, { tmin: -0.3, tmax: 1.3, dir: -90 }); g.onLine('E', 'sCA', 0.42, { tmin: -0.3, tmax: 1.3, dir: 30 }); g.onLine('F', 'sAB', 0.55, { tmin: -0.3, tmax: 1.3, dir: 150 });
        g.step('Circles AEF and BFD meet again at M.');
        g.circle3('A', 'E', 'F', { id: 'w1', style: 'aux' }); g.circle3('B', 'F', 'D', { id: 'w2', style: 'aux' });
        g.cc('M', 'w1', 'w2', 'F', { style: 'key' });
        g.step('The third circle CDE passes through M too.');
        g.circle3('C', 'D', 'E', { id: 'w3', style: 'key' });
        g.step('Proof: join M to D, E, F and chase angles.');
        g.seg('M', 'D', { style: 'aux' }); g.seg('M', 'E', { style: 'aux' }); g.seg('M', 'F', { style: 'aux' });
      },
      readouts: [
        { label: 'distance from M to circle CDE', type: 'len', f: (v) => Math.abs(dist(v.M, v.w3.c) - v.w3.r) },
        { label: '∠EMD', type: 'deg', f: (v) => ang(v.E, v.M, v.D) },
        { label: '180° − ∠C', type: 'deg', f: (v) => 180 - ang(v.A, v.C, v.B) },
      ],
      claim: { text: 'M lies on circle CDE', lhsLabel: 'CM-distance', rhsLabel: 'radius', type: 'len', lhs: (v) => dist(v.M, v.w3.c), rhs: (v) => v.w3.r },
      expect: 'survives',
      why: 'Work with directed angles. Circles $AEF$ and $BFD$ give $\\angle(ME,MF)=\\angle(AE,AF)$ and $\\angle(MF,MD)=\\angle(BF,BD)$, so $\\angle(ME,MD)=\\angle(AC,AB)+\\angle(AB,BC)=\\angle(CE,CD)$. Equal directed angles on $ED$ put $M$ on circle $CDE$.',
      stressNote: 'Even with $D,E,F$ pushed onto the extensions of the sides the three circles still concur: directed angles make the chase configuration-free.',
    },
    {
      id: 'simson', title: 'The Simson line', ch: 'ch13', anchor: 'tech-angle-collinear',
      problems: ['ex:angle-simson', 'pr:angle9', 'pr:angle13'],
      notice: 'Drop perpendiculars from P to the three side lines: when P is on the circumcircle, the three feet line up.',
      drag: 'Drag P (and A, B, C) around the circle.',
      build(g) {
        g.step('A triangle inscribed in a circle.');
        g.fixed('O', 0, 0.05, { style: 'hidden' });
        g.circleR('O', 0.78, { id: 'w' });
        g.onCircle('A', 'w', 105); g.onCircle('B', 'w', 210); g.onCircle('C', 'w', 330);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('B', 'C', { id: 'lBC', style: 'faint' }); g.line('C', 'A', { id: 'lCA', style: 'faint' }); g.line('A', 'B', { id: 'lAB', style: 'faint' });
        g.step('A point P on the circle.');
        g.onCircle('P', 'w', 58);
        g.step('Feet of the perpendiculars from P.');
        g.foot('X', 'P', 'lBC', { style: 'key' }); g.foot('Y', 'P', 'lCA', { style: 'key' }); g.foot('Z', 'P', 'lAB', { style: 'key' });
        g.seg('P', 'X', { style: 'aux' }); g.seg('P', 'Y', { style: 'aux' }); g.seg('P', 'Z', { style: 'aux' });
        g.right('P', 'X', 'B'); g.right('P', 'Y', 'C'); g.right('P', 'Z', 'A');
        g.step('They are collinear: the Simson line.');
        g.hull(['X', 'Y', 'Z'], { style: 'key' });
      },
      readouts: [
        { label: 'angle between XY and XZ', type: 'deg', f: (v) => lang(v.X, v.Y, v.X, v.Z) },
        { label: '∠PYZ', type: 'deg', f: (v) => ang(v.P, v.Y, v.Z) },
        { label: '∠PYX', type: 'deg', f: (v) => ang(v.P, v.Y, v.X) },
      ],
      claim: { text: 'X, Y, Z are collinear', lhsLabel: '∠(XY, XZ)', rhsLabel: '0°', type: 'deg', lhs: (v) => lang(v.X, v.Y, v.X, v.Z), rhs: () => 0 },
      expect: 'survives',
      why: 'The right angles at $Y$ and $Z$ put $P,Y,A,Z$ on a circle, and similarly $P,Y,C,X$. So $\\angle(YZ,YP)=\\angle(AZ,AP)$ and $\\angle(YX,YP)=\\angle(CX,CP)$, and these are equal because $ABCP$ is cyclic. Equal directed angles at $Y$ mean $X,Y,Z$ are collinear.',
      stressNote: 'Try the converse in your head: if $P$ leaves the circle, the three feet form a triangle whose area grows with $|OP^2-R^2|$.',
    },
    {
      id: 'spiral', title: 'Spiral similarity at an intersection point', ch: 'ch13', anchor: 'tech-angle-twocircles', chapters: ['ch14', 'ch18'],
      problems: ['ex:angle-twocirc', 'pr:angle2', 'paper-2002-p2'],
      notice: 'Swing the line through A: triangle BPQ changes size but never shape. B is the centre of a spiral similarity taking one circle to the other.',
      drag: 'Drag P around the left circle; drag the centres or A to change the circles.',
      build(g) {
        g.step('Two circles meeting at A and B.');
        g.free('O_1', -0.5, -0.05, { style: 'aux', dir: 200 }); g.free('O_2', 0.42, 0.0, { style: 'aux', dir: -20 });
        g.free('A', 0.02, 0.5, { dir: 70 });
        g.line('O_1', 'O_2', { id: 'cl', style: 'hidden' });
        g.refl('B', 'A', 'cl', { dir: -90 });
        g.circle('O_1', 'A', { id: 'w1' }); g.circle('O_2', 'A', { id: 'w2' });
        g.step('A line through A meets the circles again at P and Q.');
        g.onCircle('P', 'w1', 170);
        g.line('P', 'A', { id: 'lPA', style: 'hidden' });
        g.lc('Q', 'lPA', 'w2', 'A');
        g.hull(['P', 'A', 'Q']);
        g.step('Triangle BPQ.');
        g.seg('B', 'P', { style: 'key' }); g.seg('B', 'Q', { style: 'key' });
        g.angle('A', 'P', 'B', { style: 'eq' }); g.angle('A', 'Q', 'B', { style: 'eq', n: 2 });
        g.step('Compare with the triangle of centres O₁BO₂.');
        g.seg('O_1', 'B', { style: 'aux' }); g.seg('O_2', 'B', { style: 'aux' }); g.seg('O_1', 'O_2', { style: 'aux' });
      },
      readouts: [
        { label: 'BP ÷ BQ', type: 'ratio', f: (v) => dist(v.B, v.P) / dist(v.B, v.Q) },
        { label: 'r₁ ÷ r₂', type: 'ratio', f: (v) => v.w1.r / v.w2.r },
        { label: '∠PBQ', type: 'deg', f: (v) => ang(v.P, v.B, v.Q) },
        { label: '∠O₁BO₂', type: 'deg', f: (v) => ang(v.O_1, v.B, v.O_2) },
      ],
      claim: { text: 'BP : BQ = r₁ : r₂ (constant)', lhsLabel: 'BP/BQ', rhsLabel: 'r₁/r₂', type: 'ratio', lhs: (v) => dist(v.B, v.P) / dist(v.B, v.Q), rhs: (v) => v.w1.r / v.w2.r },
      expect: 'survives',
      why: 'The angle at $P$ is an inscribed angle on the fixed chord $AB$ of $\\omega_1$, and the angle at $Q$ is one on $AB$ in $\\omega_2$. Both are fixed, so all triangles $BPQ$ are similar; the sine rule in each circle gives $BP=2r_1\\sin\\angle BAP$ and $BQ=2r_2\\sin\\angle BAQ$, whose sines are equal.',
      stressNote: 'The angles of $BPQ$ are constant only as directed angles: when the line passes between the circles in a different order the inscribed angles switch arcs, but the ratio $BP:BQ=r_1:r_2$ never changes.',
    },
    /* ---------------- Chapter 14 */
    {
      id: 'bisector', title: 'The angle bisector theorem', ch: 'ch14', anchor: 'theorem-sim-bisector',
      problems: ['ex:sim-bis', 'ex:sim-p01', 'pr:sim3', 'paper-2010-p3'],
      notice: 'The bisector from A cuts BC in the ratio of the two sides at A.',
      drag: 'Drag A, B and C.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC.');
        g.free('A', -0.3, 0.78); g.free('B', -1.0, -0.6); g.free('C', 0.95, -0.6);
        g.seg('A', 'B'); g.seg('B', 'C', { id: 'sBC' }); g.seg('C', 'A');
        g.line('B', 'A', { id: 'lBA', style: 'faint' });
        g.step('The bisector of angle A meets BC at D.');
        g.bisector('B', 'A', 'C', { id: 'bis', style: 'hidden' });
        g.inter('D', 'bis', 'sBC', { style: 'key', dir: -90 });
        g.seg('A', 'D', { style: 'key' });
        g.angle('B', 'A', 'D', { style: 'eq' }); g.angle('D', 'A', 'C', { style: 'eq' });
        g.step('Proof: the parallel to AD through C makes an isosceles triangle ACE.');
        g.par('C', 'bis', { id: 'pc', style: 'hidden' });
        g.inter('E', 'pc', 'lBA', { style: 'aux' });
        g.seg('C', 'E', { style: 'aux' }); g.seg('A', 'E', { style: 'aux' });
        g.ticks('A', 'E', 2, { style: 'aux' }); g.ticks('A', 'C', 2, { style: 'aux' });
      },
      readouts: [
        { label: 'BD ÷ DC', type: 'ratio', f: (v) => dist(v.B, v.D) / dist(v.D, v.C) },
        { label: 'AB ÷ AC', type: 'ratio', f: (v) => dist(v.A, v.B) / dist(v.A, v.C) },
        { label: 'AE', type: 'len', f: (v) => dist(v.A, v.E) },
        { label: 'AC', type: 'len', f: (v) => dist(v.A, v.C) },
      ],
      claim: { text: 'BD : DC = AB : AC', lhsLabel: 'BD/DC', rhsLabel: 'AB/AC', type: 'ratio', lhs: (v) => dist(v.B, v.D) / dist(v.D, v.C), rhs: (v) => dist(v.A, v.B) / dist(v.A, v.C) },
      expect: 'survives',
      why: 'Draw $CE\\parallel AD$ with $E$ on line $BA$. Alternate and corresponding angles give $\\angle ACE=\\angle AEC$, so $AE=AC$. Thales in triangle $BCE$ then gives $BD:DC=BA:AE=AB:AC$.',
      stressNote: 'The external bisector divides $BC$ externally in the same ratio $AB:AC$; it is the same proof with $E$ on the other side of $A$.',
    },
    {
      id: 'trap-midpoint', title: 'Trap: the bisector halves the opposite side?', ch: 'ch14', anchor: 'pit763',
      problems: ['ex:sim-bis', 'pr:sim3'],
      notice: 'In the starting picture the bisector from A lands exactly on the midpoint of BC. Is that a theorem, or an accident of the picture?',
      drag: 'Drag A sideways and watch D and M separate.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle that happens to look symmetric.');
        g.free('A', 0, 0.8); g.free('B', -0.85, -0.55); g.free('C', 0.85, -0.55);
        g.seg('A', 'B'); g.seg('B', 'C', { id: 'sBC' }); g.seg('C', 'A');
        g.step('The bisector from A meets BC at D.');
        g.bisector('B', 'A', 'C', { id: 'bis', style: 'hidden' });
        g.inter('D', 'bis', 'sBC', { style: 'key', dir: -60 });
        g.seg('A', 'D', { style: 'key' }); g.angle('B', 'A', 'D', { style: 'eq' }); g.angle('D', 'A', 'C', { style: 'eq' });
        g.step('The midpoint M of BC.');
        g.mid('M', 'B', 'C', { style: 'aux', dir: -120 });
        g.seg('A', 'M', { style: 'aux' });
      },
      readouts: [
        { label: 'BD', type: 'len', f: (v) => dist(v.B, v.D) },
        { label: 'DC', type: 'len', f: (v) => dist(v.D, v.C) },
        { label: 'AB ÷ AC', type: 'ratio', f: (v) => dist(v.A, v.B) / dist(v.A, v.C) },
      ],
      claim: { text: 'BD = DC (D is the midpoint)', lhsLabel: 'BD', rhsLabel: 'DC', type: 'len', lhs: (v) => dist(v.B, v.D), rhs: (v) => dist(v.D, v.C) },
      expect: 'breaks',
      why: 'It is false. By the angle bisector theorem $BD:DC=AB:AC$, so $D$ is the midpoint only when $AB=AC$. The starting picture was isosceles, and a special picture proves nothing.',
      stressNote: 'This is the book’s pitfall “a special picture proves nothing”: always draw a scalene, slightly irregular triangle before you trust what you see.',
    },
    /* ---------------- Chapter 15 */
    {
      id: 'power', title: 'Power of a point', ch: 'ch15', anchor: 'theorem-pop-power',
      problems: ['ex:pop-t1', 'pr:pop9', 'pr:sim11', 'paper-2009-p1'],
      notice: 'Turn either line through P: the product PX·PY does not move. It works with P inside or outside the circle.',
      drag: 'Drag P inside and outside; drag X and Z around the circle.',
      build(g) {
        g.step('A circle with centre O and a point P.');
        g.fixed('O', 0, 0, { dir: 160 });
        g.circleR('O', 0.72, { id: 'w' });
        g.free('P', 0.18, -0.22, { style: 'key' });
        g.step('A first line through P cuts the circle at X and Y.');
        g.onCircle('X', 'w', 150);
        g.line('X', 'P', { id: 'lXP', style: 'hidden' });
        g.lc('Y', 'lXP', 'w', 'X');
        g.hull(['X', 'P', 'Y']);
        g.step('A second line through P cuts it at Z and W.');
        g.onCircle('Z', 'w', 245);
        g.line('Z', 'P', { id: 'lZP', style: 'hidden' });
        g.lc('W', 'lZP', 'w', 'Z');
        g.hull(['Z', 'P', 'W']);
        g.step('From outside, the tangent gives the same number: PT².');
        g.tangentFrom('T', 'P', 'w', 0, { style: 'aux' });
        g.seg('P', 'T', { style: 'aux' }); g.seg('O', 'T', { style: 'aux' }); g.right('O', 'T', 'P');
        g.seg('O', 'P', { style: 'aux' });
      },
      readouts: [
        { label: 'PX · PY', type: 'len2', f: (v) => dist(v.P, v.X) * dist(v.P, v.Y) },
        { label: 'PZ · PW', type: 'len2', f: (v) => dist(v.P, v.Z) * dist(v.P, v.W) },
        { label: '|OP² − r²|', type: 'len2', f: (v) => Math.abs(powr(v.P, v.w)) },
        { label: 'PT² (P outside)', type: 'len2', f: (v) => (v.T ? dist(v.P, v.T) ** 2 : NaN) },
      ],
      claim: { text: 'PX · PY = PZ · PW', lhsLabel: 'PX·PY', rhsLabel: 'PZ·PW', type: 'len2', lhs: (v) => dist(v.P, v.X) * dist(v.P, v.Y), rhs: (v) => dist(v.P, v.Z) * dist(v.P, v.W) },
      expect: 'survives',
      why: 'Triangles $PXZ$ and $PWY$ are similar (inscribed angles on the same chords give two equal angles), so $PX:PW=PZ:PY$. Both products equal $|OP^2-r^2|$, the power of $P$; from outside this is also $PT^2$ for the tangent length.',
      stressNote: 'With signed lengths the power is $OP^2-r^2$: negative inside, zero on the circle, positive outside. The unsigned products agree in every case, as the test shows.',
    },
    {
      id: 'radical', title: 'Radical axis and radical centre', ch: 'ch15', anchor: 'theorem-pop-radcentre',
      problems: ['ex:pop-t4', 'ex:pop-t5', 'ex:pop-g7', 'pr:pop4', 'pr:pop13', 'paper-2012-p2'],
      notice: 'The three common chords (radical axes) always pass through one point, and from it all tangents have the same length.',
      drag: 'Drag the centres O₁, O₂, O₃ and the small rim handles to resize.',
      build(g) {
        g.step('Three circles.');
        g.free('O_1', -0.52, 0.3, { dir: 160 }); g.free('U_1', -0.02, 0.32, { label: '', style: 'aux' });
        g.free('O_2', 0.5, 0.32, { dir: 20 }); g.free('U_2', 0.5, -0.12, { label: '', style: 'aux' });
        g.free('O_3', -0.02, -0.45, { dir: -90 }); g.free('U_3', 0.46, -0.45, { label: '', style: 'aux' });
        g.circle('O_1', 'U_1', { id: 'w1' }); g.circle('O_2', 'U_2', { id: 'w2' }); g.circle('O_3', 'U_3', { id: 'w3' });
        const rax = (c1, c2) => { const d = dist(c1.c, c2.c); if (d < 1e-9) return null; const u = mul(sub(c2.c, c1.c), 1 / d); const p = add(c1.c, mul(u, (d * d + c1.r * c1.r - c2.r * c2.r) / (2 * d))); return L(p, add(p, perpV(u))); };
        g.step('The radical axis of the first two circles: points with equal power.');
        g.lineF(['w1', 'w2'], rax, { id: 'r12', style: 'aux' });
        g.step('The radical axis of the second and third.');
        g.lineF(['w2', 'w3'], rax, { id: 'r23', style: 'aux' });
        g.inter('X', 'r12', 'r23', { style: 'key', dir: 45 });
        g.step('The third axis passes through the same point X.');
        g.lineF(['w1', 'w3'], rax, { id: 'r13', style: 'key' });
        g.step('From X (when outside) the three tangents are equal.');
        g.tangentFrom('T_1', 'X', 'w1', 0, { style: 'aux', label: '' }); g.tangentFrom('T_2', 'X', 'w2', 1, { style: 'aux', label: '' }); g.tangentFrom('T_3', 'X', 'w3', 0, { style: 'aux', label: '' });
        g.seg('X', 'T_1', { style: 'eq' }); g.seg('X', 'T_2', { style: 'eq' }); g.seg('X', 'T_3', { style: 'eq' });
      },
      readouts: [
        { label: 'pow(X, ω₁)', type: 'len2', f: (v) => powr(v.X, v.w1) },
        { label: 'pow(X, ω₂)', type: 'len2', f: (v) => powr(v.X, v.w2) },
        { label: 'pow(X, ω₃)', type: 'len2', f: (v) => powr(v.X, v.w3) },
        { label: 'XT₁ (tangent)', type: 'len', f: (v) => (v.T_1 ? dist(v.X, v.T_1) : NaN) },
      ],
      claim: { text: 'X is on the third axis: pow(X, ω₁) = pow(X, ω₃)', lhsLabel: 'pow(X,ω₁)', rhsLabel: 'pow(X,ω₃)', type: 'len2', lhs: (v) => powr(v.X, v.w1), rhs: (v) => powr(v.X, v.w3) },
      expect: 'survives',
      why: 'The radical axis of two circles is the set of points with equal power with respect to both; subtracting the two circle equations shows it is a line perpendicular to the line of centres. $X$ has equal power for $\\omega_1,\\omega_2$ and for $\\omega_2,\\omega_3$, hence for $\\omega_1,\\omega_3$.',
      stressNote: 'The only failure is when the three centres are collinear: the axes are then parallel and there is no radical centre (the test counts that as undefined, not as a counterexample).',
    },
    /* ---------------- Chapter 16 */
    {
      id: 'ceva', title: 'Ceva’s theorem', ch: 'ch16', anchor: 'theorem-ceva-ceva',
      problems: ['ex:ceva-gergonne', 'ex:ceva-alt', 'ex:ceva-iso', 'pr:ceva3'],
      notice: 'Three cevians through one point P: the product of the three side ratios is always exactly 1.',
      drag: 'Drag P (inside or outside) and the vertices.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC.');
        g.free('A', -0.25, 0.8); g.free('B', -1.0, -0.6); g.free('C', 1.0, -0.6);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('B', 'C', { id: 'lBC', style: 'faint' }); g.line('C', 'A', { id: 'lCA', style: 'faint' }); g.line('A', 'B', { id: 'lAB', style: 'faint' });
        g.step('A point P.');
        g.free('P', 0.02, -0.08, { style: 'key', dir: 20 });
        g.step('The three cevians through P.');
        g.line('A', 'P', { id: 'lAP', style: 'hidden' }); g.line('B', 'P', { id: 'lBP', style: 'hidden' }); g.line('C', 'P', { id: 'lCP', style: 'hidden' });
        g.inter('D', 'lAP', 'lBC', { dir: -90 }); g.inter('E', 'lBP', 'lCA', { dir: 30 }); g.inter('F', 'lCP', 'lAB', { dir: 150 });
        g.hull(['A', 'P', 'D']); g.hull(['B', 'P', 'E']); g.hull(['C', 'P', 'F']);
      },
      readouts: [
        { label: 'BD ÷ DC', type: 'ratio', f: (v) => dist(v.B, v.D) / dist(v.D, v.C) },
        { label: 'CE ÷ EA', type: 'ratio', f: (v) => dist(v.C, v.E) / dist(v.E, v.A) },
        { label: 'AF ÷ FB', type: 'ratio', f: (v) => dist(v.A, v.F) / dist(v.F, v.B) },
      ],
      claim: { text: '(BD/DC)·(CE/EA)·(AF/FB) = 1', lhsLabel: 'product', rhsLabel: '1', type: 'ratio', lhs: (v) => (dist(v.B, v.D) / dist(v.D, v.C)) * (dist(v.C, v.E) / dist(v.E, v.A)) * (dist(v.A, v.F) / dist(v.F, v.B)), rhs: () => 1 },
      expect: 'survives',
      why: 'By the area-ratio lemma $BD:DC=[ABP]:[ACP]$, and similarly $CE:EA=[BCP]:[BAP]$ and $AF:FB=[CAP]:[CBP]$. Multiplying, every area cancels and the product is $1$.',
      stressNote: 'With $P$ outside the triangle two of the feet move onto extensions; the signed product is still $+1$, which is why the unsigned product stays $1$ too.',
    },
    {
      id: 'menelaus', title: 'Menelaus’ theorem', ch: 'ch16', anchor: 'theorem-ceva-menelaus',
      problems: ['ex:ceva-med', 'pr:ceva2', 'ex:ceva-ext', 'pr:ceva7'],
      notice: 'Any line cuts the three side lines in three points whose ratios multiply to exactly 1.',
      drag: 'Drag U and V to move the transversal; drag the vertices.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC and its side lines.');
        g.free('A', -0.2, 0.8); g.free('B', -0.95, -0.6); g.free('C', 0.8, -0.6);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('B', 'C', { id: 'lBC', style: 'faint' }); g.line('C', 'A', { id: 'lCA', style: 'faint' }); g.line('A', 'B', { id: 'lAB', style: 'faint' });
        g.step('A transversal line UV.');
        g.free('U', -1.15, 0.05, { style: 'aux' }); g.free('V', 1.15, -0.35, { style: 'aux' });
        g.line('U', 'V', { id: 'tr', style: 'key' });
        g.step('It meets the side lines at D, E, F.');
        g.inter('D', 'tr', 'lBC', { style: 'key', dir: -60 }); g.inter('E', 'tr', 'lCA', { style: 'key', dir: 60 }); g.inter('F', 'tr', 'lAB', { style: 'key', dir: 150 });
      },
      readouts: [
        { label: 'BD ÷ DC', type: 'ratio', f: (v) => dist(v.B, v.D) / dist(v.D, v.C) },
        { label: 'CE ÷ EA', type: 'ratio', f: (v) => dist(v.C, v.E) / dist(v.E, v.A) },
        { label: 'AF ÷ FB', type: 'ratio', f: (v) => dist(v.A, v.F) / dist(v.F, v.B) },
      ],
      claim: { text: '(BD/DC)·(CE/EA)·(AF/FB) = 1', lhsLabel: 'product', rhsLabel: '1', type: 'ratio', lhs: (v) => (dist(v.B, v.D) / dist(v.D, v.C)) * (dist(v.C, v.E) / dist(v.E, v.A)) * (dist(v.A, v.F) / dist(v.F, v.B)), rhs: () => 1 },
      expect: 'survives',
      why: 'Drop perpendiculars from $A,B,C$ to the transversal, of lengths $h_A,h_B,h_C$. Similar right triangles give $BD:DC=h_B:h_C$, $CE:EA=h_C:h_A$ and $AF:FB=h_A:h_B$, and the product telescopes to $1$.',
      stressNote: 'A line meets either two sides and one extension, or all three extensions, so with signs the product is $-1$; Ceva gives $+1$. Unsigned, both are $1$.',
    },
    /* ---------------- Chapter 17 */
    {
      id: 'incentre-excentre', title: 'The incentre–excentre lemma', ch: 'ch17', anchor: 'theorem-centre-lemma', chapters: ['ch13', 'ch18'],
      problems: ['ex:angle-incex', 'ex:centre-t3', 'ex:centre-j2', 'paper-2003-p3'],
      notice: 'The arc midpoint D is the centre of a circle through B, C, the incentre I and the excentre Iₐ.',
      drag: 'Drag A, B and C.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle and its circumcircle.');
        g.free('A', -0.25, 0.78); g.free('B', -0.85, -0.3); g.free('C', 0.85, -0.3);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.circle3('A', 'B', 'C', { id: 'w' });
        g.step('The incentre I and the bisector AI.');
        g.incentre('I', 'A', 'B', 'C', { dir: 200 });
        g.line('A', 'I', { id: 'lAI', style: 'hidden' });
        g.step('AI meets the circle again at D, the midpoint of arc BC.');
        g.lc('D', 'lAI', 'w', 'A', { style: 'key', dir: -90 });
        g.seg('A', 'D', { style: 'aux' });
        g.step('The excentre Iₐ lies on the same line.');
        g.excentre('I_a', 'A', 'B', 'C', { style: 'aux', dir: -90 });
        g.seg('D', 'I_a', { style: 'aux' });
        g.step('The circle centred at D through B.');
        g.circle('D', 'B', { style: 'key' });
        g.seg('D', 'B', { style: 'eq' }); g.seg('D', 'C', { style: 'eq' });
        g.ticks('D', 'B', 1); g.ticks('D', 'C', 1); g.ticks('D', 'I', 1); g.ticks('D', 'I_a', 1);
      },
      readouts: [
        { label: 'DB', type: 'len', f: (v) => dist(v.D, v.B) },
        { label: 'DC', type: 'len', f: (v) => dist(v.D, v.C) },
        { label: 'DI', type: 'len', f: (v) => dist(v.D, v.I) },
        { label: 'DIₐ', type: 'len', f: (v) => dist(v.D, v.I_a) },
      ],
      claim: { text: 'DB = DC = DI = DIₐ', lhsLabel: 'DI', rhsLabel: 'DB', type: 'len', lhs: (v) => dist(v.D, v.I), rhs: (v) => dist(v.D, v.B) },
      expect: 'survives',
      why: 'Chase at $B$: $\\angle DBI=\\angle DBC+\\angle CBI=\\tfrac{\\alpha}{2}+\\tfrac{\\beta}{2}$, and the exterior angle at $I$ in triangle $ABI$ is $\\angle DIB=\\tfrac{\\alpha}{2}+\\tfrac{\\beta}{2}$. So triangle $DBI$ is isosceles, $DB=DI$. Since $BI\\perp BI_a$, $D$ is the centre of the circle on diameter $II_a$.',
      stressNote: 'It holds in every triangle, obtuse included: the lemma has no configuration conditions. Watch out only for the other arc midpoint (on the arc containing $A$), which belongs to the external bisector.',
    },
    {
      id: 'h-reflect', title: 'Reflections of the orthocentre', ch: 'ch17', anchor: 'theorem-centre-reflect', chapters: ['ch13', 'ch18'],
      problems: ['ex:centre-t5', 'ex:centre-j1', 'ex:trans-radii', 'pr:pop13', 'paper-2019-p3'],
      notice: 'Reflect H in the side BC, or in the midpoint of BC: both images land on the circumcircle.',
      drag: 'Drag A, B and C; make the triangle obtuse too.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle and its circumcircle.');
        g.free('A', -0.3, 0.78); g.free('B', -0.9, -0.35); g.free('C', 0.9, -0.35);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('B', 'C', { id: 'lBC', style: 'faint' });
        g.circle3('A', 'B', 'C', { id: 'w' }); g.circumcentre('O', 'A', 'B', 'C', { style: 'aux', dir: 160 });
        g.step('The orthocentre H.');
        g.orthocentre('H', 'A', 'B', 'C', { dir: 200 });
        g.foot('D', 'A', 'lBC', { style: 'aux', dir: -60 });
        g.hull(['A', 'H', 'D'], { style: 'aux' }); g.right('A', 'D', 'C');
        g.step('Reflect H in BC.');
        g.refl('H_1', 'H', 'lBC', { style: 'key', dir: -90 });
        g.seg('H', 'H_1', { style: 'aux' }); g.ticks('H', 'D', 1); g.ticks('D', 'H_1', 1);
        g.step('Reflect H in the midpoint M of BC: you reach the antipode of A.');
        g.mid('M', 'B', 'C', { style: 'aux', dir: -60 });
        g.reflP('H_2', 'H', 'M', { style: 'key', dir: -30 });
        g.seg('H', 'H_2', { style: 'aux' }); g.seg('A', 'H_2', { style: 'aux' });
      },
      readouts: [
        { label: 'OH₁', type: 'len', f: (v) => dist(v.O, v.H_1) },
        { label: 'OH₂', type: 'len', f: (v) => dist(v.O, v.H_2) },
        { label: 'R', type: 'len', f: (v) => v.w.r },
        { label: 'AH₂ ÷ 2R', type: 'ratio', f: (v) => dist(v.A, v.H_2) / (2 * v.w.r) },
      ],
      claim: { text: 'H₁ and H₂ lie on the circumcircle', lhsLabel: 'max(OH₁, OH₂)', rhsLabel: 'R', type: 'len', lhs: (v) => Math.max(dist(v.O, v.H_1), dist(v.O, v.H_2)), rhs: (v) => v.w.r },
      expect: 'survives',
      why: '$\\angle BHC=180^\\circ-\\alpha$ (the altitudes make right angles with the sides), and reflection keeps it, so $\\angle BH_1C+\\angle BAC=180^\\circ$: $H_1$ is on the circle. For $H_2$: $BHCH_2$ is a parallelogram, so $CH_2\\parallel BH\\perp AC$, giving $\\angle ACH_2=90^\\circ$ and $AH_2$ a diameter.',
      stressNote: 'Obtuse triangles put $H$ outside, yet both reflections stay on the circle. The angle facts behind them change form (for example $\\angle BHC=\\alpha$, not $180^\\circ-\\alpha$, when $\\beta$ or $\\gamma$ is obtuse), which is why the book warns about orthocentre facts in obtuse triangles.',
    },
    {
      id: 'euler', title: 'The Euler line', ch: 'ch17', anchor: 'theorem-centre-euler', chapters: ['ch18'],
      problems: ['ex:centre-t6', 'ex:centre-h2', 'pr:centre10', 'pr:centre12', 'pr:centre15'],
      notice: 'O, G and H are always collinear, and G cuts OH in the ratio 1 : 2.',
      drag: 'Drag A, B and C.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC.');
        g.free('A', -0.35, 0.8); g.free('B', -0.95, -0.5); g.free('C', 0.95, -0.5);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.step('The centroid G: medians.');
        g.mid('M_a', 'B', 'C', { style: 'aux', label: '' }); g.mid('M_b', 'C', 'A', { style: 'aux', label: '' }); g.mid('M_c', 'A', 'B', { style: 'aux', label: '' });
        g.seg('A', 'M_a', { style: 'faint' }); g.seg('B', 'M_b', { style: 'faint' }); g.seg('C', 'M_c', { style: 'faint' });
        g.centroid('G', 'A', 'B', 'C', { dir: 250 });
        g.step('The circumcentre O and the orthocentre H.');
        g.circumcentre('O', 'A', 'B', 'C', { dir: -60 }); g.orthocentre('H', 'A', 'B', 'C', { dir: 120 });
        g.circle3('A', 'B', 'C', { style: 'faint' });
        g.step('The Euler line through O, G, H.');
        g.line('O', 'H', { style: 'key' });
        g.step('Proof: the homothety at G with ratio −½ sends ABC to its medial triangle, and H to O.');
        g.seg('M_a', 'M_b', { style: 'aux' }); g.seg('M_b', 'M_c', { style: 'aux' }); g.seg('M_c', 'M_a', { style: 'aux' });
        g.ticks('O', 'G', 1); g.ticks('G', 'H', 2);
      },
      readouts: [
        { label: 'OG', type: 'len', f: (v) => dist(v.O, v.G) },
        { label: 'GH', type: 'len', f: (v) => dist(v.G, v.H) },
        { label: 'GH ÷ OG', type: 'ratio', f: (v) => dist(v.G, v.H) / dist(v.O, v.G) },
        { label: '∠OGH', type: 'deg', f: (v) => ang(v.O, v.G, v.H) },
      ],
      claim: { text: 'GH = 2·OG along one line (vector GH = 2·OG)', lhsLabel: '|GH⃗ − 2·OG⃗|', rhsLabel: '0', type: 'len', lhs: (v) => dist(sub(v.H, v.G), mul(sub(v.G, v.O), 2)), rhs: () => 0 },
      expect: 'survives',
      why: 'The homothety with centre $G$ and ratio $-\\tfrac12$ maps $A,B,C$ to the midpoints of the opposite sides. It maps each altitude to the perpendicular bisector of the opposite side, so it maps $H$ to $O$. Hence $O,G,H$ are collinear with $GH=2\\,OG$.',
      stressNote: 'In an equilateral triangle $O=G=H$ and the line is undefined; the vector form $\\vec{GH}=2\\vec{OG}$ still holds (both sides are zero).',
    },
    {
      id: 'nine-point', title: 'The nine-point circle', ch: 'ch17', anchor: 'theorem-centre-nine',
      problems: ['pr:centre12', 'ex:centre-h2', 'ex:centre-t5'],
      notice: 'Three midpoints, three feet of altitudes and the midpoints of AH, BH, CH: nine points, one circle of radius R/2.',
      drag: 'Drag A, B and C.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle with its orthocentre H.');
        g.free('A', -0.3, 0.82); g.free('B', -0.95, -0.55); g.free('C', 0.95, -0.55);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('B', 'C', { id: 'lBC', style: 'hidden' }); g.line('C', 'A', { id: 'lCA', style: 'hidden' }); g.line('A', 'B', { id: 'lAB', style: 'hidden' });
        g.orthocentre('H', 'A', 'B', 'C', { dir: 30 });
        g.step('The three midpoints of the sides.');
        g.mid('M_a', 'B', 'C', { style: 'key', label: '' }); g.mid('M_b', 'C', 'A', { style: 'key', label: '' }); g.mid('M_c', 'A', 'B', { style: 'key', label: '' });
        g.step('The three feet of the altitudes.');
        g.foot('D', 'A', 'lBC', { style: 'key', label: '' }); g.foot('E', 'B', 'lCA', { style: 'key', label: '' }); g.foot('F', 'C', 'lAB', { style: 'key', label: '' });
        g.hull(['A', 'H', 'D'], { style: 'faint' }); g.hull(['B', 'H', 'E'], { style: 'faint' }); g.hull(['C', 'H', 'F'], { style: 'faint' });
        g.step('The midpoints of AH, BH and CH.');
        g.mid('K_a', 'A', 'H', { style: 'key', label: '' }); g.mid('K_b', 'B', 'H', { style: 'key', label: '' }); g.mid('K_c', 'C', 'H', { style: 'key', label: '' });
        g.step('One circle through all nine, centred at the midpoint N of OH.');
        g.circumcentre('O', 'A', 'B', 'C', { style: 'aux', dir: -40 });
        g.ninePoint('N', 'A', 'B', 'C', { style: 'aux', dir: 200 });
        g.seg('O', 'H', { style: 'aux' });
        g.circle('N', 'M_a', { id: 'nc', style: 'key' });
        g.circle3('A', 'B', 'C', { id: 'w', style: 'faint' });
      },
      readouts: [
        { label: 'N to midpoint of BC', type: 'len', f: (v) => dist(v.N, v.M_a) },
        { label: 'N to foot from A', type: 'len', f: (v) => dist(v.N, v.D) },
        { label: 'N to midpoint of AH', type: 'len', f: (v) => dist(v.N, v.K_a) },
        { label: 'R ÷ 2', type: 'len', f: (v) => v.w.r / 2 },
      ],
      claim: { text: 'All nine points are at distance R/2 from N', lhsLabel: 'largest gap', rhsLabel: '0', type: 'len', lhs: (v) => Math.max(...['M_a', 'M_b', 'M_c', 'D', 'E', 'F', 'K_a', 'K_b', 'K_c'].map((k) => Math.abs(dist(v.N, v[k]) - v.w.r / 2))), rhs: () => 0 },
      expect: 'survives',
      why: 'The homothety with centre $H$ and ratio $\\tfrac12$ maps the circumcircle to a circle of radius $R/2$ centred at the midpoint $N$ of $OH$. It sends the reflections of $H$ in the sides and in the midpoints (all on the circumcircle) to the feet and the side midpoints, and sends $A,B,C$ to the midpoints of $AH,BH,CH$.',
      stressNote: 'It is a statement about every triangle: no condition was needed, and the obtuse cases (feet on extensions) pass as well.',
    },
    {
      id: 'in-ex-homothety', title: 'Incircle to excircle: the homothety at A', ch: 'ch17', anchor: 'theorem-centre-tangent', chapters: ['ch18'],
      problems: ['ex:centre-t8', 'ex:centre-w2', 'pr:centre3', 'paper-2016-p1', 'ex:trans-tangcirc'],
      notice: 'The diameter of the incircle through its touch point D, pushed from A, lands on the excircle’s touch point. And BD = CD′.',
      drag: 'Drag A, B and C.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle with its incircle.');
        g.free('A', -0.45, 0.85); g.free('B', -0.75, -0.2); g.free('C', 0.55, -0.2);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('B', 'C', { id: 'lBC', style: 'faint' }); g.line('A', 'B', { id: 'lAB', style: 'faint' }); g.line('A', 'C', { id: 'lAC', style: 'faint' });
        g.incentre('I', 'A', 'B', 'C', { style: 'aux', dir: 160 });
        g.foot('D', 'I', 'lBC', { dir: -100 });
        g.circle('I', 'D');
        g.step('The excircle opposite A touches BC at D′.');
        g.excentre('I_a', 'A', 'B', 'C', { style: 'aux', dir: -30 });
        g.foot("D'", 'I_a', 'lBC', { dir: 80 });
        g.circle('I_a', "D'", { style: 'aux' });
        g.step('The point X diametrically opposite D on the incircle.');
        g.reflP('X', 'D', 'I', { style: 'key', dir: 100 });
        g.seg('D', 'X', { style: 'aux' });
        g.step('The homothety at A maps the incircle to the excircle: X goes to D′.');
        g.seg('A', "D'", { style: 'key' });
        g.ticks('B', 'D', 1); g.ticks("D'", 'C', 1);
      },
      readouts: [
        { label: '∠XAD′ (collinear when 0)', type: 'deg', f: (v) => lang(v.A, v.X, v.A, v["D'"]) },
        { label: 'BD', type: 'len', f: (v) => dist(v.B, v.D) },
        { label: 'CD′', type: 'len', f: (v) => dist(v.C, v["D'"]) },
        { label: 's − b', type: 'len', f: (v) => (dist(v.B, v.C) + dist(v.C, v.A) + dist(v.A, v.B)) / 2 - dist(v.C, v.A) },
      ],
      claim: { text: 'A, X, D′ are collinear', lhsLabel: '∠(AX, AD′)', rhsLabel: '0°', type: 'deg', lhs: (v) => lang(v.A, v.X, v.A, v["D'"]), rhs: () => 0 },
      expect: 'survives',
      why: 'The tangent to the incircle at $X$ is parallel to $BC$. The homothety at $A$ taking the incircle to the excircle maps that tangent to the parallel tangent of the excircle, which is $BC$ itself, so it maps $X$ to $D\'$. Tangent lengths give $BD=s-b=CD\'$.',
      stressNote: 'No configuration condition is needed: both circles always lie inside angle $A$, so the homothety always exists.',
    },
    /* ---------------- Chapter 19 */
    {
      id: 'ptolemy', title: 'Ptolemy’s theorem', ch: 'ch19', anchor: 'theorem-trig-ptolemy', chapters: ['ch18'],
      problems: ['ex:trans-ptol', 'pr:trig11'],
      notice: 'For four points in order on a circle, the product of the diagonals equals the sum of the products of opposite sides.',
      drag: 'Drag A, B, C, D along the circle; try putting them out of order.',
      build(g) {
        g.step('A circle.');
        g.fixed('O', 0, 0, { style: 'hidden' });
        g.circleR('O', 0.86, { id: 'w' });
        g.step('Four points in order.');
        g.onCircle('A', 'w', 160); g.onCircle('B', 'w', 245); g.onCircle('C', 'w', 330); g.onCircle('D', 'w', 60);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'D'); g.seg('D', 'A');
        g.step('The diagonals.');
        g.seg('A', 'C', { style: 'key' }); g.seg('B', 'D', { style: 'key' });
        g.step('Proof idea: rotate triangle ABD about A to make a similar copy on the diagonal (or invert at A).');
      },
      readouts: [
        { label: 'AC · BD', type: 'len2', f: (v) => dist(v.A, v.C) * dist(v.B, v.D) },
        { label: 'AB · CD + AD · BC', type: 'len2', f: (v) => dist(v.A, v.B) * dist(v.C, v.D) + dist(v.A, v.D) * dist(v.B, v.C) },
      ],
      claim: { text: 'AC · BD = AB · CD + AD · BC', lhsLabel: 'AC·BD', rhsLabel: 'AB·CD + AD·BC', type: 'len2', lhs: (v) => dist(v.A, v.C) * dist(v.B, v.D), rhs: (v) => dist(v.A, v.B) * dist(v.C, v.D) + dist(v.A, v.D) * dist(v.B, v.C) },
      conditions: [{ text: 'A, B, C, D are in this order on the circle (the diagonals AC and BD cross)', fail: 'the points are out of order, so AC and BD are sides, not diagonals', test: (v) => crosses(v.A, v.C, v.B, v.D) }],
      expect: 'depends',
      why: 'Choose $K$ on $AC$ with $\\angle ABK=\\angle DBC$. Then $\\triangle ABK\\sim\\triangle DBC$ and $\\triangle KBC\\sim\\triangle ABD$, giving $AK\\cdot BD=AB\\cdot CD$ and $KC\\cdot BD=AD\\cdot BC$. Add them: $AC\\cdot BD=AB\\cdot CD+AD\\cdot BC$.',
      stressNote: 'Out of order, the “diagonals” are really sides and the equation fails. Ptolemy’s inequality $AC\\cdot BD\\le AB\\cdot CD+AD\\cdot BC$ holds for any four points, with equality exactly for this cyclic order.',
    },
    /* ---------------- Real book problems as live constructions */
    {
      id: 'sl12g2', title: 'Example 13.9: HK ⊥ AB', ch: 'ch13', anchor: 'tech-angle-rightcircle', real: true,
      problems: ['ex:angle-sl12g2'],
      notice: 'An isosceles triangle, a circle tangent to AC at C: the line HK is always perpendicular to AB.',
      drag: 'Drag B, C, the apex A (along the axis) and the centre K (along the normal at C).',
      build(g) {
        g.step('An isosceles triangle with AB = AC.');
        g.free('B', -0.9, -0.25); g.free('C', 0.8, -0.25);
        g.perpBis('B', 'C', { id: 'ax', style: 'hidden' });
        g.onLine('A', 'ax', 0.66, { tmin: 0.25, tmax: 1.6, dir: 90 });
        g.seg('A', 'B'); g.seg('B', 'C', { id: 'sBC' }); g.seg('C', 'A', { id: 'sCA' });
        g.ticks('A', 'B', 1); g.ticks('A', 'C', 1);
        g.step('A circle with centre K tangent to AC at C: K lies on the normal to AC at C.');
        g.perp('C', 'sCA', { id: 'nC', style: 'faint' });
        g.onLine('K', 'nC', 0.32, { tmin: -1.2, tmax: 1.2, style: 'aux', dir: 180 });
        g.circle('K', 'C', { id: 'k' });
        g.right('A', 'C', 'K');
        g.step('It meets BC again at H.');
        g.lc('H', 'sBC', 'k', 'C', { dir: -100 });
        g.step('Claim: HK is perpendicular to AB.');
        g.line('H', 'K', { style: 'key' });
        g.step('Proof: KH = KC, so ∠KHC = ∠KCH = 90° − ∠C = 90° − ∠B.');
        g.seg('K', 'C', { style: 'aux' }); g.angle('K', 'H', 'C', { style: 'eq' }); g.angle('K', 'C', 'H', { style: 'eq' });
      },
      readouts: [
        { label: 'angle between HK and AB', type: 'deg', f: (v) => lang(v.H, v.K, v.A, v.B) },
        { label: '∠KHC', type: 'deg', f: (v) => ang(v.K, v.H, v.C) },
        { label: '90° − ∠ABC', type: 'deg', f: (v) => 90 - ang(v.A, v.B, v.C) },
      ],
      claim: { text: 'HK ⊥ AB', lhsLabel: '∠(HK, AB)', rhsLabel: '90°', type: 'deg', lhs: (v) => lang(v.H, v.K, v.A, v.B), rhs: () => 90 },
      expect: 'survives',
      why: 'Since $KC\\perp AC$ and $KH=KC$, the base angles give $\\angle KHC=\\angle KCH=90^\\circ-\\angle ACB=90^\\circ-\\angle ABC$. So the line $HK$ meets $BC$ at $90^\\circ-\\beta$ while $AB$ meets it at $\\beta$: the two lines are perpendicular.',
      stressNote: 'The problem places $H$ inside segment $BC$, but as a statement about lines the claim survives everywhere: moving $K$ to the other side of $C$ just flips which base angle you chase, so the perpendicularity is really a directed-angle fact.',
    },
    {
      id: 'jbmo2015', title: 'JBMO 2015 P3: ∠ADB = ∠EMF', ch: 'ch14', anchor: 'tech-sim-start', real: true,
      problems: ['paper-2015-p3'],
      notice: 'Two perpendiculars from the midpoint M, two perpendiculars to AB: the angle at D always matches the angle at M.',
      drag: 'Drag A, B and C (the paper asks for an acute triangle).',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('An acute triangle and the midpoint M of AB.');
        g.free('A', -0.85, -0.5, { dir: 210 }); g.free('B', 0.85, -0.5, { dir: -30 }); g.free('C', 0.18, 0.72);
        g.seg('A', 'B', { id: 'sAB' }); g.seg('B', 'C', { id: 'sBC' }); g.seg('C', 'A', { id: 'sCA' });
        g.mid('M', 'A', 'B', { dir: -90 });
        g.step('ℓ₁ and ℓ₂: perpendicular to AB at A and at B.');
        g.perp('A', 'sAB', { id: 'l1', style: 'aux' }); g.perp('B', 'sAB', { id: 'l2', style: 'aux' });
        g.step('From M: perpendicular to AC meets ℓ₁ at E, perpendicular to BC meets ℓ₂ at F.');
        g.perp('M', 'sCA', { id: 'mE', style: 'hidden' }); g.perp('M', 'sBC', { id: 'mF', style: 'hidden' });
        g.inter('E', 'mE', 'l1', { dir: 160 }); g.inter('F', 'mF', 'l2', { dir: 20 });
        g.seg('M', 'E'); g.seg('M', 'F');
        g.step('D is where EF meets MC.');
        g.line('E', 'F', { id: 'lEF' }); g.line('M', 'C', { id: 'lMC', style: 'faint' });
        g.inter('D', 'lEF', 'lMC', { style: 'key', dir: 60 });
        g.seg('A', 'D', { style: 'key' }); g.seg('B', 'D', { style: 'key' });
        g.angle('A', 'D', 'B', { style: 'key' }); g.angle('E', 'M', 'F', { style: 'key' });
        g.step('Key idea: MD · MC = MA², so D is the inverse of C in the circle on diameter AB.');
        g.circle('M', 'A', { style: 'aux' });
        g.seg('M', 'C', { style: 'aux' });
      },
      readouts: [
        { label: '∠ADB', type: 'deg', f: (v) => ang(v.A, v.D, v.B) },
        { label: '∠EMF', type: 'deg', f: (v) => ang(v.E, v.M, v.F) },
        { label: '∠A + ∠B', type: 'deg', f: (v) => ang(v.B, v.A, v.C) + ang(v.A, v.B, v.C) },
        { label: 'MD · MC', type: 'len2', f: (v) => dist(v.M, v.D) * dist(v.M, v.C) },
        { label: 'MA²', type: 'len2', f: (v) => dist(v.M, v.A) ** 2 },
      ],
      claim: { text: '∠ADB = ∠EMF', lhsLabel: '∠ADB', rhsLabel: '∠EMF', type: 'deg', lhs: (v) => ang(v.A, v.D, v.B), rhs: (v) => ang(v.E, v.M, v.F) },
      expect: 'survives',
      why: 'In the right triangles $EAM$ and $FBM$ one finds $\\angle AME=90^\\circ-\\alpha$ and $\\angle BMF=90^\\circ-\\beta$, so $\\angle EMF=\\alpha+\\beta$. A short computation gives $MD\\cdot MC=MA^2=MB^2$, so triangles $MDA\\sim MAC$ and $MDB\\sim MBC$, which give $\\angle MDA=\\alpha$ and $\\angle MDB=\\beta$. Hence $\\angle ADB=\\alpha+\\beta=\\angle EMF$.',
      stressNote: 'The paper says “acute”, and the book’s proof uses it to fix the picture. The stress test finds the equality in every triangle it tried, obtuse ones included: the hypothesis tidies the configuration rather than making the statement true. Your written proof must still justify the picture it uses.',
    },
    {
      id: 'jbmo2019', title: 'JBMO 2019 P3: HM and AN meet on the circle', ch: 'ch17', anchor: 'tech-centre-refl', real: true,
      problems: ['paper-2019-p3'],
      notice: 'The line from H through the midpoint of BC and the line from A through N always cross on the circumcircle.',
      drag: 'Drag A, B and C.',
      tri: ['A', 'B', 'C'],
      build(g) {
        g.step('A triangle ABC (AB < AC) and its circumcircle.');
        g.free('A', -0.5, 0.75); g.free('B', -0.95, -0.4); g.free('C', 0.95, -0.4);
        g.seg('A', 'B'); g.seg('B', 'C'); g.seg('C', 'A');
        g.line('A', 'B', { id: 'lAB', style: 'faint' }); g.line('A', 'C', { id: 'lAC', style: 'faint' });
        g.circle3('A', 'B', 'C', { id: 'w' }); g.circumcentre('O', 'A', 'B', 'C', { style: 'hidden' });
        g.step('The perpendicular bisector of BC meets AB at P and AC at Q.');
        g.perpBis('B', 'C', { id: 'pb', style: 'aux' });
        g.mid('M', 'B', 'C', { dir: -90 });
        g.inter('P', 'pb', 'lAB', { dir: 180 }); g.inter('Q', 'pb', 'lAC', { dir: 20 });
        g.mid('N', 'P', 'Q', { dir: 0 });
        g.step('The orthocentre H.');
        g.orthocentre('H', 'A', 'B', 'C', { dir: 200 });
        g.step('The lines HM and AN.');
        g.line('H', 'M', { id: 'lHM', style: 'key' }); g.line('A', 'N', { id: 'lAN', style: 'key' });
        g.inter('X', 'lHM', 'lAN', { style: 'key', dir: -60 });
        g.step('Key idea: HM passes through the antipode of A (reflect H in M).');
        g.reflP('A\u2032', 'H', 'M', { style: 'aux', dir: -30 });
        g.seg('A', 'A\u2032', { style: 'aux' });
      },
      readouts: [
        { label: 'OX', type: 'len', f: (v) => dist(v.O, v.X) },
        { label: 'R', type: 'len', f: (v) => v.w.r },
        { label: '∠AXH', type: 'deg', f: (v) => ang(v.A, v.X, v.H) },
      ],
      claim: { text: 'X = HM ∩ AN lies on the circumcircle', lhsLabel: 'OX', rhsLabel: 'R', type: 'len', lhs: (v) => dist(v.O, v.X), rhs: (v) => v.w.r },
      expect: 'survives',
      why: 'Reflecting $H$ in $M$ gives the antipode $A\'$ of $A$, so line $HM$ passes through $A\'$, and a point $X$ of that line is on the circle exactly when $AX\\perp HM$. Now triangles $APQ$ and $HCB$ have pairwise perpendicular sides ($PQ\\perp BC$, $AQ\\perp BH$, $AP\\perp CH$), so they are similar by a $90^\\circ$ turn, and their medians $AN$ and $HM$ are perpendicular as well.',
      stressNote: 'The condition $AB<AC$ only fixes the labelling; with $AB>AC$ the mirror picture works the same way. The claim fails only when $AB=AC$, where $P=Q$ and the lines are not defined.',
    },
    {
      id: 'jbmo2002', title: 'JBMO 2002 P1: PA + PB = 2PD', ch: 'ch13', anchor: 'tech-angle-collinear', chapters: ['ch18'], real: true,
      problems: ['paper-2002-p1'],
      notice: 'In an isosceles triangle, a point on the lower arc: the two chords PA and PB add up to twice PD.',
      drag: 'Drag P along the circle; drag A, B and the apex C.',
      build(g) {
        g.step('A triangle with CA = CB and its circumcircle.');
        g.free('A', -0.72, -0.32, { dir: 200 }); g.free('B', 0.72, -0.32, { dir: -20 });
        g.perpBis('A', 'B', { id: 'ax', style: 'hidden' });
        g.onLine('C', 'ax', 0.72, { tmin: -1.4, tmax: 1.4, dir: 90 });
        g.seg('A', 'B'); g.seg('C', 'A'); g.seg('C', 'B');
        g.ticks('C', 'A', 1); g.ticks('C', 'B', 1);
        g.circle3('A', 'B', 'C', { id: 'w' });
        g.step('A point P on the arc AB not containing C.');
        g.onCircle('P', 'w', 290, { style: 'key' });
        g.seg('P', 'A'); g.line('P', 'B', { id: 'lPB', style: 'faint' }); g.seg('P', 'B');
        g.step('D is the foot of the perpendicular from C to PB.');
        g.foot('D', 'C', 'lPB', { style: 'key', dir: 0 });
        g.seg('C', 'D', { style: 'aux' }); g.right('C', 'D', 'P');
        g.step('Key idea: rotate about C taking A to B; P goes to E on line PB, with BE = PA.');
        g.reflP('E', 'P', 'D', { style: 'aux', dir: -40 });
        g.seg('C', 'E', { style: 'aux' }); g.seg('C', 'P', { style: 'aux' }); g.seg('B', 'E', { style: 'aux' }); g.ticks('B', 'E', 2, { style: 'aux' }); g.ticks('P', 'A', 2, { style: 'aux' });
      },
      readouts: [
        { label: 'PA + PB', type: 'len', f: (v) => dist(v.P, v.A) + dist(v.P, v.B) },
        { label: '2·PD', type: 'len', f: (v) => 2 * dist(v.P, v.D) },
        { label: 'BE', type: 'len', f: (v) => dist(v.B, v.E) },
        { label: 'PA', type: 'len', f: (v) => dist(v.P, v.A) },
      ],
      claim: { text: 'PA + PB = 2·PD', lhsLabel: 'PA + PB', rhsLabel: '2PD', type: 'len', lhs: (v) => dist(v.P, v.A) + dist(v.P, v.B), rhs: (v) => 2 * dist(v.P, v.D) },
      conditions: [{ text: 'P lies on the arc AB not containing C', fail: 'P is on the arc that contains C', test: (v) => side(v.A, v.B, v.P) * side(v.A, v.B, v.C) < 0 }],
      expect: 'depends',
      why: 'Rotate about $C$ so that $A$ goes to $B$ (possible since $CA=CB$); $P$ goes to a point $E$ with $BE=PA$ and $CE=CP$. As $ACBP$ is cyclic, $\\angle CBE=\\angle CAP=180^\\circ-\\angle CBP$, so $E$ lies on line $PB$ beyond $B$. Triangle $CPE$ is isosceles, so the foot $D$ is the midpoint of $PE$ and $2PD=PE=PB+BE=PB+PA$.',
      stressNote: 'On the other arc the same reflection argument gives $|PA-PB|=2PD$ instead. The arc condition in the statement is doing real work.',
    },
  ];

  /* ------------------------------------------------------------ formatting */
  const UNIT = 5; // world units -> displayed units (the board is about 13 units wide)
  const fixZ = (s) => (/^-0\.?0*°?$/.test(s) ? s.slice(1) : s);
  function fmt(type, x, dp) {
    if (x == null || !isFinite(x)) return '—';
    if (type === 'deg') return fixZ(x.toFixed(dp != null ? dp : 2)) + '°';
    if (type === 'len') return fixZ((x * UNIT).toFixed(dp != null ? dp : 3));
    if (type === 'len2') return fixZ((x * UNIT * UNIT).toFixed(dp != null ? dp : 3));
    return fixZ(x.toFixed(dp != null ? dp : 4));
  }
  const fmtErr = (e) => (e < 1e-15 ? '0' : e < 1e-3 ? e.toExponential(1).replace('e', '×10^').replace(/\^(-?\d+)/, (m, k) => sup(k)) : e.toFixed(4));
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const sup = (s) => String(s).split('').map((c) => SUP[c] || c).join('');
  const labelHtml = (s) => JB.esc(s).replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>');
  const chNum = (ch) => +String(ch).replace(/\D/g, '');

  /* ------------------------------------------------------------ the board (SVG renderer + input) */
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

  function Board(svg, S, view) {
    this.svg = svg; this.S = S; this.view = view;
    this.els = {}; this.vis = {}; this.active = null;
    svg.innerHTML = '';
    this.gC = mk('g', { class: 'L-circ' }, svg); this.gL = mk('g', { class: 'L-line' }, svg); this.gM = mk('g', { class: 'L-mark' }, svg);
    this.gP = mk('g', { class: 'L-pt' }, svg); this.gT = mk('g', { class: 'L-lbl', 'aria-hidden': 'true' }, svg);
    for (const o of S.objs) {
      if (o.style === 'hidden') continue;
      const cls = 's-' + o.style + (o.aux || o.style === 'aux' ? ' is-aux' : '');
      const e = {};
      if (o.kind === 'circle') e.el = mk('circle', { class: 'gc ' + cls, pathLength: '1' }, this.gC);
      else if (o.kind === 'line') e.el = mk('line', { class: 'gl ' + cls + ' k-' + o.sub, pathLength: '1' }, this.gL);
      else if (o.kind === 'mark') e.el = mk('path', { class: 'gm ' + cls + ' m-' + o.type }, this.gM);
      else if (o.kind === 'pt') {
        const g = mk('g', { class: 'gp ' + cls + (o.drag ? ' drag' : ''), 'data-id': o.id }, this.gP);
        if (o.drag) {
          g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
          g.setAttribute('aria-label', 'Point ' + (o.label || o.id).replace('_', ' ') + (o.drag === 'circle' ? ', moves along the circle' : o.drag === 'line' ? ', moves along a line' : '') + '. Use the arrow keys to move it.');
          mk('circle', { class: 'halo', r: 11 }, g);
        }
        mk('circle', { class: 'dot', r: o.drag ? 4.6 : 3.8 }, g);
        e.el = g;
        if (o.label) {
          const t = mk('text', { class: 'glb ' + cls }, this.gT);
          const m = /^(.*?)_(.+)$/.exec(o.label);
          if (m) { t.appendChild(document.createTextNode(m[1])); const ts = mk('tspan', { class: 'sub', dy: '0.32em' }, t); ts.textContent = m[2]; }
          else t.textContent = o.label;
          e.lbl = t;
        }
      }
      this.els[o.id] = e;
    }
    this.layout();
  }
  Board.prototype.layout = function () {
    const r = this.svg.getBoundingClientRect();
    this.W = Math.max(200, r.width || 360); this.H = Math.max(180, r.height || 320);
    this.s = Math.min(this.W / 2.7, this.H / 2.2); this.cx = this.W / 2; this.cy = this.H / 2;
    this.svg.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`);
  };
  Board.prototype.X = function (p) { return this.cx + p.x * this.s; };
  Board.prototype.Y = function (p) { return this.cy - p.y * this.s; };
  Board.prototype.toWorld = function (clientX, clientY) { const r = this.svg.getBoundingClientRect(); return P_((clientX - r.left - this.cx) / this.s, (this.cy - (clientY - r.top)) / this.s); };
  Board.prototype.bounds = function () { const m = 14 / this.s; return { x0: -this.cx / this.s + m, x1: (this.W - this.cx) / this.s - m, y0: -(this.H - this.cy) / this.s + m, y1: this.cy / this.s - m }; };
  Board.prototype.clip = function (l) {
    const ax = this.X(l.a), ay = this.Y(l.a), bx = this.X(l.b), by = this.Y(l.b);
    const dx = bx - ax, dy = by - ay; const m = 40;
    let t0 = -Infinity, t1 = Infinity;
    if (l.kind === 'seg') { t0 = 0; t1 = 1; }
    else {
      if (l.kind === 'ray') t0 = 0;
      const slab = (p, d, lo, hi) => { if (Math.abs(d) < 1e-12) return p >= lo && p <= hi; let u = (lo - p) / d, w = (hi - p) / d; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); return true; };
      if (!slab(ax, dx, -m, this.W + m) || !slab(ay, dy, -m, this.H + m) || t0 > t1) return null;
    }
    return [ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1];
  };
  Board.prototype.isVisible = function (o) {
    const v = this.S.val[o.id], vw = this.view;
    if (v == null || o.style === 'hidden') return false;
    if (o.step > vw.stepLimit) return false;
    if ((o.style === 'aux' || o.aux) && !vw.aux) return false;
    if (o.kind === 'mark' && !vw.marks) return false;
    return true;
  };
  Board.prototype.draw = function () {
    const S = this.S, val = S.val, vw = this.view;
    // label placement reference: centroid of visible points
    let gx = 0, gy = 0, gn = 0;
    for (const o of S.objs) if (o.kind === 'pt' && val[o.id] && o.style !== 'hidden') { gx += this.X(val[o.id]); gy += this.Y(val[o.id]); gn++; }
    gx /= gn || 1; gy /= gn || 1;
    for (const o of S.objs) {
      const e = this.els[o.id];
      if (!e) continue;
      let vis = this.isVisible(o);
      const v = val[o.id];
      if (vis) {
        if (o.kind === 'circle') {
          const r = v.r * this.s;
          if (r > 2e4) vis = false;
          else { e.el.setAttribute('cx', this.X(v.c).toFixed(1)); e.el.setAttribute('cy', this.Y(v.c).toFixed(1)); e.el.setAttribute('r', r.toFixed(1)); }
        } else if (o.kind === 'line') {
          const c = this.clip(v);
          if (!c) vis = false;
          else { e.el.setAttribute('x1', c[0].toFixed(1)); e.el.setAttribute('y1', c[1].toFixed(1)); e.el.setAttribute('x2', c[2].toFixed(1)); e.el.setAttribute('y2', c[3].toFixed(1)); }
        } else if (o.kind === 'mark') {
          const d = this.markPath(o, v);
          if (!d) vis = false; else e.el.setAttribute('d', d);
        } else if (o.kind === 'pt') {
          const x = this.X(v), y = this.Y(v);
          e.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
          e.el.classList.toggle('sel', vw.sel.includes(o.id));
          if (e.lbl) {
            let dx, dy;
            if (o.dir != null) { dx = Math.cos(o.dir * RAD); dy = -Math.sin(o.dir * RAD); }
            else if (o.drag === 'circle' && val[S.st[o.id].host]) { const c = val[S.st[o.id].host].c; dx = x - this.X(c); dy = y - this.Y(c); }
            else { dx = x - gx; dy = y - gy; }
            const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
            if (!isFinite(dx)) { dx = 0.7; dy = -0.7; }
            const off = o.drag ? 19 : 15;
            e.lbl.setAttribute('x', (x + dx * off).toFixed(1)); e.lbl.setAttribute('y', (y + dy * off + 1).toFixed(1));
          }
        }
      }
      if (this.vis[o.id] !== vis) {
        e.el.style.display = vis ? '' : 'none';
        if (e.lbl) e.lbl.style.display = vis && vw.labels ? '' : 'none';
        this.vis[o.id] = vis;
      } else if (e.lbl && vis) { const want = vw.labels ? '' : 'none'; if (e.lbl.style.display !== want) e.lbl.style.display = want; }
    }
  };
  Board.prototype.markPath = function (o, v) {
    const [A, B, C] = v;
    if (o.type === 'tick') {
      const ax = this.X(A), ay = this.Y(A), bx = this.X(B), by = this.Y(B);
      const L_ = Math.hypot(bx - ax, by - ay); if (L_ < 14) return null;
      const ux = (bx - ax) / L_, uy = (by - ay) / L_, mx = (ax + bx) / 2, my = (ay + by) / 2;
      const n = o.n || 1; let d = '';
      for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * 4; const px = mx + ux * k, py = my + uy * k; d += `M${(px - uy * 5).toFixed(1)} ${(py + ux * 5).toFixed(1)}L${(px + uy * 5).toFixed(1)} ${(py - ux * 5).toFixed(1)}`; }
      return d;
    }
    const bx = this.X(B), by = this.Y(B);
    const u = P_(this.X(A) - bx, this.Y(A) - by), w = P_(this.X(C) - bx, this.Y(C) - by);
    const lu = len(u), lw = len(w); if (lu < 8 || lw < 8) return null;
    const uu = mul(u, 1 / lu), ww = mul(w, 1 / lw);
    if (o.type === 'right') {
      const k = Math.min(10, lu * 0.4, lw * 0.4);
      return `M${(bx + uu.x * k).toFixed(1)} ${(by + uu.y * k).toFixed(1)}L${(bx + (uu.x + ww.x) * k).toFixed(1)} ${(by + (uu.y + ww.y) * k).toFixed(1)}L${(bx + ww.x * k).toFixed(1)} ${(by + ww.y * k).toFixed(1)}`;
    }
    const th = Math.atan2(Math.abs(crs(uu, ww)), dot(uu, ww));
    if (th < 0.02 || th > Math.PI - 0.005) return null;
    const sweep = crs(uu, ww) > 0 ? 1 : 0;
    let r0 = Math.min(22, lu * 0.45, lw * 0.45);
    if (th < 0.5) r0 = Math.min(Math.max(r0, 26), lu * 0.6, lw * 0.6);
    let d = '';
    for (let i = 0; i < (o.n || 1); i++) {
      const r = r0 + i * 4;
      d += `M${(bx + uu.x * r).toFixed(1)} ${(by + uu.y * r).toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweep} ${(bx + ww.x * r).toFixed(1)} ${(by + ww.y * r).toFixed(1)}`;
    }
    return d;
  };
  Board.prototype.pick = function (clientX, clientY, any) {
    const r = this.svg.getBoundingClientRect(); const x = clientX - r.left, y = clientY - r.top;
    let best = null, bd = 30;
    for (const o of this.S.objs) {
      if (o.kind !== 'pt' || !this.vis[o.id]) continue;
      if (any ? !o.label : !o.drag) continue;
      const v = this.S.val[o.id]; const d = Math.hypot(this.X(v) - x, this.Y(v) - y);
      const dd = o.drag ? d : d + 4; // prefer draggable points on ties
      if (dd < bd) { bd = dd; best = o.id; }
    }
    return best;
  };
  Board.prototype.setActive = function (id) {
    if (this.active && this.els[this.active]) this.els[this.active].el.classList.remove('active');
    this.active = id;
    if (id && this.els[id]) this.els[id].el.classList.add('active');
  };
  Board.prototype.reveal = function (step) {
    for (const o of this.S.objs) if (o.step === step && this.els[o.id]) { const el = this.els[o.id].el; el.classList.remove('geo-in'); void el.getBoundingClientRect; el.classList.add('geo-in'); setTimeout(() => el.classList.remove('geo-in'), 1100); }
  };

  /* move a draggable point to a world position (respecting its constraint) */
  function moveTo(S, id, w, bnd) {
    const s = S.st[id]; if (!s) return;
    if (s.type === 'free') { s.x = JB.clamp(w.x, bnd.x0, bnd.x1); s.y = JB.clamp(w.y, bnd.y0, bnd.y1); }
    else if (s.type === 'circle') { const c = S.val[s.host]; if (c) s.a = Math.atan2(w.y - c.c.y, w.x - c.c.x); }
    else if (s.type === 'line') { const l = S.val[s.host]; if (l) { const d = sub(l.b, l.a); s.t = JB.clamp(dot(sub(w, l.a), d) / dot(d, d), s.tmin, s.tmax); } }
  }
  function lerpState(a, b, t) {
    const out = JSON.parse(JSON.stringify(a));
    for (const k in out) {
      const x = a[k], y = b[k]; if (!y) continue;
      if (x.type === 'free') { out[k].x = x.x + (y.x - x.x) * t; out[k].y = x.y + (y.y - x.y) * t; }
      else if (x.type === 'circle') { let d = y.a - x.a; d = Math.atan2(Math.sin(d), Math.cos(d)); out[k].a = x.a + d * t; }
      else if (x.type === 'line') out[k].t = x.t + (y.t - x.t) * t;
    }
    return out;
  }

  /* static thumbnail (cards, hub art) */
  function thumb(p, W, H, pad) {
    const S = makeScene(p);
    const s = Math.min(W / (2.7 - (pad || 0)), H / (2.2 - (pad || 0))), cx = W / 2, cy = H / 2;
    const X = (q) => (cx + q.x * s).toFixed(1), Y = (q) => (cy - q.y * s).toFixed(1);
    const fake = { X: (q) => cx + q.x * s, Y: (q) => cy - q.y * s, W, H };
    let out = '';
    for (const o of S.objs) {
      const v = S.val[o.id]; if (!v || o.style === 'hidden' || o.kind === 'mark') continue;
      const c = 'gt-' + o.style;
      if (o.kind === 'circle') { if (v.r * s < 4000) out += `<circle class="${c}" cx="${X(v.c)}" cy="${Y(v.c)}" r="${(v.r * s).toFixed(1)}"/>`; }
      else if (o.kind === 'line') { const cl = Board.prototype.clip.call(fake, v); if (cl) out += `<line class="${c}" x1="${cl[0].toFixed(1)}" y1="${cl[1].toFixed(1)}" x2="${cl[2].toFixed(1)}" y2="${cl[3].toFixed(1)}"/>`; }
    }
    for (const o of S.objs) { const v = S.val[o.id]; if (o.kind === 'pt' && v && o.style !== 'hidden' && o.label !== '') out += `<circle class="gt-pt gt-${o.style}" cx="${X(v)}" cy="${Y(v)}" r="${o.drag ? 2.6 : 2.1}"/>`; }
    return `<svg class="geo-thumb" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${out}</svg>`;
  }

  /* ------------------------------------------------------------ persistence (labs key, geo subtree) */
  const saveGeo = (fn) => { try { JB.store.update('labs', {}, (s) => { s.geo = s.geo || {}; fn(s.geo); }); } catch (e) {} };
  const loadGeo = () => { try { return (JB.store.get('labs', {}) || {}).geo || {}; } catch (e) { return {}; } };

  /* ------------------------------------------------------------ start screen */
  const CH_NAMES = { ch13: 'Angles and cyclic quadrilaterals', ch14: 'Similar triangles', ch15: 'Power of a point', ch16: 'Ceva and Menelaus', ch17: 'Triangle centres', ch18: 'Transformations', ch19: 'Trigonometry' };
  function presetCard(p, small) {
    return `<a class="geo-card${small ? ' geo-card-sm' : ''}" href="#lab-geo~${p.id}">
      <span class="geo-card-art">${thumb(p, 240, 150, 0.2)}</span>
      <span class="geo-card-b"><span class="geo-card-k">${p.real ? 'Book problem' : 'Chapter ' + chNum(p.ch)}${p.expect === 'breaks' ? ' · a trap' : ''}</span>
      <span class="geo-card-t">${JB.esc(p.title)}</span>${small ? '' : `<span class="geo-card-n">${JB.esc(p.notice)}</span>`}</span></a>`;
  }
  function renderStart(el) {
    const saved = loadGeo();
    const last = saved.last && PRESETS.find((p) => p.id === saved.last);
    const groups = {};
    for (const p of PRESETS) { const k = p.real ? 'real' : p.ch; (groups[k] = groups[k] || []).push(p); }
    const order = ['ch13', 'ch14', 'ch15', 'ch16', 'ch17', 'ch18', 'ch19', 'real'];
    el.innerHTML = `<div class="geo geo-start">
      <header class="geo-hero">
        <div class="geo-hero-t">
          <div class="eyebrow">Geometry lab · Chapters 13–19</div>
          <h1>See it move before you prove it</h1>
          <p class="geo-lead">Every configuration here is a live construction from the book. Drag a point and the whole figure follows, exactly. Watch which quantities refuse to change: that is the theorem talking.</p>
          <ol class="geo-how">
            <li><span><b>Drag</b> the ringed points. Readouts update as you move.</span></li>
            <li><span><b>Predict</b>, then run the stress test: hundreds of strange pictures, one verdict.</span></li>
            <li><span><b>Conjecture</b>: measure anything, and ask the lab whether two quantities stay equal.</span></li>
          </ol>
          ${last ? `<a class="btn btn-primary" href="#lab-geo~${last.id}">${JB.icon('play')} Continue: ${JB.esc(last.title)}</a>` : `<a class="btn btn-primary" href="#lab-geo~inscribed">${JB.icon('play')} Start with the inscribed angle</a>`}
        </div>
        <div class="geo-hero-art" aria-hidden="true">${thumb(PRESETS.find((p) => p.id === 'simson'), 420, 300, 0.25)}</div>
      </header>
      ${order.filter((k) => groups[k]).map((k) => `<section class="geo-group"><h2 class="geo-group-h">${k === 'real' ? 'Book problems, live' : `<span class="geo-chn">${chNum(k)}</span>${JB.esc(CH_NAMES[k] || (JB.chapter(k) || {}).title || k)}`}</h2>
        <div class="geo-cards">${groups[k].map((p) => presetCard(p)).join('')}</div></section>`).join('')}
    </div>`;
  }

  /* ------------------------------------------------------------ the lab view */
  function renderPreset(el, p) {
    const S = makeScene(p);
    const view = { aux: true, marks: true, labels: true, hud: true, stepLimit: Infinity, sel: [], measure: null };
    const user = []; // user measurements
    const ch = JB.chapter(p.ch);
    const probs = (p.problems || []).map((id) => JB.light(id)).filter(Boolean);
    const chHref = '#ch-' + String(chNum(p.ch)).padStart(2, '0') + (p.anchor ? '~' + p.anchor : '');
    const others = PRESETS.filter((q) => q.id !== p.id);
    const saved = loadGeo();
    const prevRun = saved.runs && saved.runs[p.id];

    el.innerHTML = `<div class="geo geo-lab">
      <header class="geo-top">
        <div class="geo-top-t">
          <div class="eyebrow">${p.real ? 'Book problem · ' : ''}Chapter ${chNum(p.ch)}${ch ? ' · ' + JB.esc(ch.title) : ''}</div>
          <h1 class="geo-title">${JB.esc(p.title)}</h1>
          <p class="geo-notice">${JB.esc(p.notice)}</p>
        </div>
        <a class="btn btn-sm geo-all" href="#lab-geo">${JB.icon('list')} All configurations</a>
      </header>
      <div class="geo-main">
        <div class="geo-stage">
          <div class="geo-board">
            <svg class="geo-svg" role="group" aria-label="Interactive figure: ${JB.esc(p.title)}. ${JB.esc(p.drag)}"></svg>
            <div class="geo-hud" aria-live="off"></div>
            <div class="geo-hint">${JB.icon('drag')} ${JB.esc(p.drag)}</div>
            <div class="geo-buildbar" hidden>
              <div class="geo-build-cap" aria-live="polite"></div>
              <div class="geo-build-ctl">
                <button class="btn btn-icon btn-sm btn-ghost" data-b="prev" aria-label="Previous step">${JB.icon('back')}</button>
                <button class="btn btn-icon btn-sm btn-ghost" data-b="play" aria-label="Play or pause">${JB.icon('pause')}</button>
                <button class="btn btn-icon btn-sm btn-ghost" data-b="next" aria-label="Next step">${JB.icon('next')}</button>
                <button class="btn btn-icon btn-sm btn-ghost" data-b="done" aria-label="Show the whole figure">${JB.icon('close')}</button>
              </div>
            </div>
            <div class="geo-stressbar" hidden><span class="geo-spin"></span><span class="geo-stress-txt">Testing…</span></div>
          </div>
          <div class="geo-claim" aria-live="polite">
            <span class="geo-dot" aria-hidden="true"></span>
            <div class="geo-claim-b"><div class="geo-claim-t">${JB.esc(p.claim.text)}</div><div class="geo-claim-s"></div></div>
            <div class="geo-claim-v"></div>
          </div>
          <div class="geo-toolbar">
            <button class="btn btn-sm" data-act="build">${JB.icon('steps')} Build it</button>
            <button class="btn btn-sm" data-act="stress">${JB.icon('target')} Stress test</button>
            <button class="btn btn-sm btn-ghost" data-act="reset">${JB.icon('refresh')} Reset</button>
          </div>
          <div class="geo-toggles" role="group" aria-label="Show on the figure">
            <button class="chip on" data-t="aux" aria-pressed="true">Construction</button>
            <button class="chip on" data-t="marks" aria-pressed="true">Angle marks</button>
            <button class="chip on" data-t="labels" aria-pressed="true">Labels</button>
            <button class="chip on" data-t="hud" aria-pressed="true">Readouts</button>
          </div>
        </div>
        <aside class="geo-panel">
          <div class="geo-panel-h">
            ${JB.ui.seg('geotab', [{ value: 'read', label: 'Readouts' }, { value: 'stress', label: 'Stress' }, { value: 'conj', label: 'Conjecture' }, { value: 'why', label: 'Why' }], 'read')}
            <button class="btn btn-icon btn-sm btn-ghost geo-collapse" aria-expanded="true" aria-label="Collapse the panel">${JB.icon('minus')}</button>
          </div>
          <div class="geo-tabs">
            <section class="geo-tab" data-tab="read">
              <div class="geo-rows"></div>
              <div class="geo-measure">
                <div class="geo-sub">Measure something yourself</div>
                <div class="row geo-measure-row">
                  <button class="btn btn-sm" data-m="len">Length</button>
                  <button class="btn btn-sm" data-m="ang">Angle</button>
                  <span class="geo-measure-msg muted small">Choose a kind, then tap points on the figure.</span>
                </div>
                <div class="geo-urows"></div>
              </div>
            </section>
            <section class="geo-tab" data-tab="stress" hidden>
              <p class="geo-q">Does <b>${JB.esc(p.claim.text)}</b> survive every picture? Commit to a guess first.</p>
              <div class="geo-pred" role="radiogroup" aria-label="Your prediction">
                <button class="geo-pred-b" role="radio" aria-checked="false" data-p="survives"><b>Survives</b><span>true in every picture</span></button>
                <button class="geo-pred-b" role="radio" aria-checked="false" data-p="depends"><b>Depends</b><span>true only in some pictures</span></button>
                <button class="geo-pred-b" role="radio" aria-checked="false" data-p="breaks"><b>Breaks</b><span>a coincidence of this picture</span></button>
              </div>
              <button class="btn btn-primary geo-run" disabled>${JB.icon('play')} Run 400 configurations</button>
              <div class="geo-res"></div>
              ${prevRun ? `<p class="muted xs geo-prev">Last time you predicted “${JB.esc(prevRun.pred)}”; the verdict was “${JB.esc(prevRun.verdict)}”.</p>` : ''}
            </section>
            <section class="geo-tab" data-tab="conj" hidden>
              <p class="geo-q">Pick two quantities you suspect are related, then drag. The lab keeps score of the largest gap.</p>
              <div class="geo-conj-f">
                <label class="field"><span class="label">First</span><select class="geo-c1"></select></label>
                <label class="field"><span class="label">Relation</span><select class="geo-rel">
                  <option value="eq">are equal</option><option value="sum">add up to 180°</option><option value="ratio">have a constant ratio</option><option value="prod">have a constant product</option></select></label>
                <label class="field"><span class="label">Second</span><select class="geo-c2"></select></label>
              </div>
              <div class="geo-conj-live"></div>
              <div class="row"><button class="btn btn-sm geo-conj-reset">${JB.icon('refresh')} Restart tracking</button><button class="btn btn-sm btn-primary geo-conj-test">${JB.icon('target')} Stress-test it</button></div>
              <div class="geo-conj-res"></div>
              <p class="muted xs">Add your own lengths and angles in the Readouts tab; they appear in these lists.</p>
            </section>
            <section class="geo-tab" data-tab="why" hidden>
              <div class="geo-why prose">
                <p class="geo-why-claim"><span class="lbl lbl-idea">Claim.</span> ${JB.esc(p.claim.text)}</p>
                ${(p.conditions || []).length ? `<p class="geo-why-cond"><span class="lbl lbl-hint">Needs.</span> ${p.conditions.map((c) => JB.esc(c.text)).join('; ')}.</p>` : ''}
                <p><span class="lbl lbl-solution">Why it is true.</span> ${tx(p.why)}</p>
              </div>
              <a class="btn btn-sm geo-readlink" href="${chHref}">${JB.icon('read')} Read it in Chapter ${chNum(p.ch)}</a>
              ${probs.length ? `<div class="geo-sub">Problems that use this configuration</div><div class="geo-probs">${probs.map((l) => JB.ui.probCard(l)).join('')}</div>` : ''}
            </section>
          </div>
        </aside>
      </div>
      <section class="geo-more">
        <h2 class="geo-more-h">More configurations</h2>
        <div class="geo-scroller">${others.map((q) => presetCard(q, true)).join('')}</div>
      </section>
    </div>`;

    const $ = (s) => el.querySelector(s);
    const svg = $('.geo-svg');
    const board = new Board(svg, S, view);
    const cleanups = [];
    let alive = true, busy = false;

    /* ---------- readouts panel */
    const rowsEl = $('.geo-rows'), urowsEl = $('.geo-urows'), hud = $('.geo-hud');
    const presetRO = p.readouts.map((r, i) => Object.assign({ key: 'p' + i }, r));
    rowsEl.innerHTML = presetRO.map((r) => `<div class="geo-row"><span class="geo-row-l">${labelHtml(r.label)}</span><span class="geo-row-v" data-k="${r.key}">—</span></div>`).join('');
    const rowVals = {};
    rowsEl.querySelectorAll('[data-k]').forEach((x) => (rowVals[x.dataset.k] = x));
    const allRO = () => presetRO.concat(user);
    function renderUserRows() {
      urowsEl.innerHTML = user.map((r) => `<div class="geo-row geo-row-u"><span class="geo-row-l">${labelHtml(r.label)}</span><span class="geo-row-v" data-k="${r.key}">—</span><button class="btn btn-icon btn-sm btn-ghost" data-del="${r.key}" aria-label="Remove ${JB.esc(r.label)}">${JB.icon('close')}</button></div>`).join('');
      urowsEl.querySelectorAll('[data-k]').forEach((x) => (rowVals[x.dataset.k] = x));
      fillConjSelects();
      updatePanel();
    }
    urowsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (!b) return; const i = user.findIndex((r) => r.key === b.dataset.del); if (i >= 0) user.splice(i, 1); renderUserRows(); });

    const claimDot = $('.geo-dot'), claimV = $('.geo-claim-v'), claimS = $('.geo-claim-s'), claimBox = $('.geo-claim');
    let lastStatus = '';
    function updatePanel() {
      const v = S.val;
      for (const r of allRO()) { const x = rowVals[r.key]; if (!x) continue; let val; try { val = r.f(v); } catch (e) { val = NaN; } const t = fmt(r.type, val); if (x.textContent !== t) x.textContent = t; }
      const c = evalClaim(S, p.claim);
      let status, sTxt = '';
      if (!c) { status = 'undef'; sTxt = 'Not defined in this picture (something is degenerate).'; }
      else if (c.err <= TOL) status = 'ok';
      else {
        const cs = condState(S, p); const bad = (p.conditions || []).findIndex((x, i) => cs[i] === false);
        status = bad >= 0 ? 'cond' : 'bad';
        sTxt = bad >= 0 ? 'Fails here: ' + p.conditions[bad].fail + '.' : 'Not true in this picture.';
      }
      if (c) {
        const diff = c.l - c.r;
        const vtxt = (p.claim.type === 'ratio' ? 'gap ' : 'difference ') + fmt(p.claim.type, Math.abs(diff) < 5e-10 ? 0 : diff, 3);
        if (claimV.textContent !== vtxt) claimV.textContent = vtxt;
        const constR = /^[0-9.]+°?$/.test(p.claim.rhsLabel);
        const st2 = status === 'ok' ? (constR ? `${p.claim.lhsLabel} = ${fmt(p.claim.type, c.l)} (target ${p.claim.rhsLabel})` : `${p.claim.lhsLabel} = ${fmt(p.claim.type, c.l)} · ${p.claim.rhsLabel} = ${fmt(p.claim.type, c.r)}`) : sTxt;
        if (claimS.textContent !== st2) claimS.textContent = st2;
        const h = `<span>${labelHtml(p.claim.lhsLabel)}</span><b>${fmt(p.claim.type, c.l)}</b>` + (constR ? `<span>target</span><b>${labelHtml(p.claim.rhsLabel)}</b>` : `<span>${labelHtml(p.claim.rhsLabel)}</span><b>${fmt(p.claim.type, c.r)}</b>`);
        if (hud._h !== h) { hud.innerHTML = h; hud._h = h; }
      } else { claimV.textContent = '—'; claimS.textContent = sTxt; hud.innerHTML = ''; hud._h = ''; }
      if (status !== lastStatus) { claimBox.dataset.st = status; claimDot.title = status === 'ok' ? 'Holds' : status === 'cond' ? 'Condition fails' : 'Does not hold'; lastStatus = status; }
      trackConj();
    }

    /* ---------- refresh loop */
    let raf = 0, pending = null, dragging = null;
    const refresh = () => { S.compute(); board.draw(); updatePanel(); };
    function frame() { raf = 0; if (!alive) return; if (pending && dragging) { moveTo(S, dragging.id, pending, board.bounds()); pending = null; } refresh(); }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(frame); };

    /* ---------- pointer input */
    const hint = $('.geo-hint');
    let hinted = false;
    const hideHint = () => { if (!hinted) { hinted = true; hint.classList.add('gone'); } };
    svg.addEventListener('pointerdown', (e) => {
      if (busy) return;
      const id = board.pick(e.clientX, e.clientY, !!view.measure);
      if (!id) return;
      e.preventDefault();
      if (view.measure) { measurePick(id); return; }
      dragging = { id, pid: e.pointerId };
      try { svg.setPointerCapture(e.pointerId); } catch (err) {}
      board.setActive(id); hideHint(); JB.fx.tap();
      el.querySelector('.geo-board').classList.add('dragging');
    });
    svg.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== dragging.pid) {
        if (!dragging && e.pointerType === 'mouse') { const id = board.pick(e.clientX, e.clientY, !!view.measure); svg.style.cursor = id ? (view.measure ? 'pointer' : 'grab') : ''; }
        return;
      }
      pending = board.toWorld(e.clientX, e.clientY); schedule();
    });
    const endDrag = (e) => { if (!dragging || (e && e.pointerId !== dragging.pid)) return; dragging = null; board.setActive(null); el.querySelector('.geo-board').classList.remove('dragging'); schedule(); };
    svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag); svg.addEventListener('lostpointercapture', endDrag);

    /* keyboard: Tab cycles points (tabindex), arrows move the focused point */
    svg.addEventListener('keydown', (e) => {
      const g = e.target.closest && e.target.closest('.gp[data-id]'); if (!g || busy) return;
      const id = g.dataset.id, s = S.st[id]; if (!s) return;
      const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      if (e.key === 'Enter' || e.key === ' ') { if (view.measure) { e.preventDefault(); measurePick(id); } return; }
      const d = dirs[e.key]; if (!d) return;
      e.preventDefault(); e.stopPropagation(); hideHint();
      const k = e.shiftKey ? 5 : 1;
      if (s.type === 'free') { const v = S.val[id]; moveTo(S, id, P_(v.x + d[0] * 0.02 * k, v.y + d[1] * 0.02 * k), board.bounds()); }
      else if (s.type === 'circle') s.a += (d[0] || d[1]) * 0.025 * k;
      else if (s.type === 'line') s.t = JB.clamp(s.t + (d[0] || d[1]) * 0.01 * k, s.tmin, s.tmax);
      schedule();
    });
    svg.addEventListener('focusin', (e) => { const g = e.target.closest && e.target.closest('.gp[data-id]'); if (g) board.setActive(g.dataset.id); });
    svg.addEventListener('focusout', () => { if (!dragging) board.setActive(null); });

    /* ---------- measuring */
    const mMsg = $('.geo-measure-msg');
    const mBtns = el.querySelectorAll('[data-m]');
    let uid = 0;
    function setMeasure(m) {
      view.measure = view.measure === m ? null : m; view.sel = [];
      mBtns.forEach((b) => { const on = b.dataset.m === view.measure; b.classList.toggle('btn-primary', on); b.setAttribute('aria-pressed', on); });
      el.querySelector('.geo-board').classList.toggle('measuring', !!view.measure);
      mMsg.textContent = view.measure ? (view.measure === 'len' ? 'Tap two points on the figure.' : 'Tap three points: the middle one is the vertex.') : 'Choose a kind, then tap points on the figure.';
      board.draw();
    }
    mBtns.forEach((b) => b.addEventListener('click', () => setMeasure(b.dataset.m)));
    function measurePick(id) {
      if (view.sel.includes(id)) view.sel = view.sel.filter((x) => x !== id); else view.sel.push(id);
      const need = view.measure === 'len' ? 2 : 3;
      const names = view.sel.map((k) => S.by[k].label || k);
      mMsg.textContent = view.sel.length ? 'Chosen: ' + names.join(', ').replace(/_/g, '') : mMsg.textContent;
      if (view.sel.length >= need) {
        const ids = view.sel.slice(0, need);
        const nm = ids.map((k) => (S.by[k].label || k));
        const r = view.measure === 'len'
          ? { key: 'u' + uid++, label: nm.join(''), type: 'len', f: (v) => dist(v[ids[0]], v[ids[1]]) }
          : { key: 'u' + uid++, label: '∠' + nm.join(''), type: 'deg', f: (v) => ang(v[ids[0]], v[ids[1]], v[ids[2]]) };
        user.push(r); view.sel = [];
        mMsg.textContent = 'Added ' + r.label.replace(/_/g, '') + '. Tap more points to add another.';
        renderUserRows();
        JB.fx.tap();
      }
      board.draw();
    }

    /* ---------- toggles */
    el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => toggle(b.dataset.t)));
    function toggle(k) {
      view[k] = !view[k];
      const b = el.querySelector(`[data-t="${k}"]`); if (b) { b.classList.toggle('on', view[k]); b.setAttribute('aria-pressed', view[k]); }
      if (k === 'hud') hud.hidden = !view.hud;
      board.draw();
    }

    /* ---------- build step by step */
    const bar = $('.geo-buildbar'), cap = $('.geo-build-cap'), playBtn = bar.querySelector('[data-b="play"]');
    let bTimer = 0, playing = false;
    const nSteps = S.steps.length;
    function showStep(k, animate) {
      view.stepLimit = k;
      cap.innerHTML = `<span class="geo-build-n">Step ${k + 1} of ${nSteps}</span> ${JB.esc(S.steps[k])}`;
      board.draw();
      if (animate) board.reveal(k);
    }
    function startBuild() {
      if (busy) return;
      bar.hidden = false; showStep(0, true); setPlaying(true);
      $('.geo-board').classList.add('building');
    }
    function setPlaying(on) {
      playing = on; clearTimeout(bTimer);
      playBtn.innerHTML = JB.icon(on ? 'pause' : 'play');
      if (on) bTimer = setTimeout(tick, JB.reducedMotion() ? 1800 : 1500);
    }
    function tick() { if (!alive || !playing) return; if (view.stepLimit < nSteps - 1) { showStep(view.stepLimit + 1, true); bTimer = setTimeout(tick, JB.reducedMotion() ? 1800 : 1500); } else setPlaying(false); }
    function endBuild() { setPlaying(false); bar.hidden = true; view.stepLimit = Infinity; $('.geo-board').classList.remove('building'); board.draw(); }
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-b]'); if (!b) return;
      const a = b.dataset.b;
      if (a === 'play') { if (!playing && view.stepLimit >= nSteps - 1) showStep(0, true); setPlaying(!playing); }
      else if (a === 'next') { setPlaying(false); if (view.stepLimit < nSteps - 1) showStep(view.stepLimit + 1, true); else endBuild(); }
      else if (a === 'prev') { setPlaying(false); if (view.stepLimit > 0) showStep(view.stepLimit - 1, false); }
      else if (a === 'done') endBuild();
    });

    /* ---------- reset */
    function reset() {
      if (busy) return;
      S.st = JSON.parse(JSON.stringify(S.base));
      endBuild(); if (view.measure) setMeasure(view.measure);
      resetConj(); refresh(); JB.ui.note('Figure reset');
    }

    /* ---------- tabs and collapse */
    const tabs = el.querySelectorAll('.geo-tab');
    const showTab = (t) => { tabs.forEach((x) => (x.hidden = x.dataset.tab !== t)); const sg = el.querySelector('[data-seg="geotab"]'); sg.querySelectorAll('button').forEach((b) => { const on = b.dataset.v === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); };
    JB.ui.bindSeg(el, 'geotab', (t) => { showTab(t); panel.classList.remove('collapsed'); colBtn.setAttribute('aria-expanded', 'true'); });
    const panel = $('.geo-panel'), colBtn = $('.geo-collapse');
    colBtn.addEventListener('click', () => { const c = panel.classList.toggle('collapsed'); colBtn.setAttribute('aria-expanded', String(!c)); colBtn.innerHTML = JB.icon(c ? 'plus' : 'minus'); colBtn.setAttribute('aria-label', c ? 'Expand the panel' : 'Collapse the panel'); });

    /* ---------- toolbar */
    el.querySelector('.geo-toolbar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'build') startBuild();
      else if (b.dataset.act === 'reset') reset();
      else if (b.dataset.act === 'stress') { showTab('stress'); panel.classList.remove('collapsed'); const t = el.querySelector('.geo-tab[data-tab="stress"]'); if (window.matchMedia('(max-width: 899px)').matches) t.scrollIntoView({ block: 'nearest', behavior: JB.reducedMotion() ? 'auto' : 'smooth' }); const f = t.querySelector('.geo-pred-b'); if (f) f.focus({ preventScroll: true }); }
    });

    /* ---------- stress test */
    let pred = null;
    const runBtn = $('.geo-run'), resEl = $('.geo-res');
    el.querySelectorAll('.geo-pred-b').forEach((b) => b.addEventListener('click', () => {
      pred = b.dataset.p;
      el.querySelectorAll('.geo-pred-b').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
      runBtn.disabled = false;
    }));
    const VERD = { survives: 'It survives', depends: 'It depends on the picture', breaks: 'It breaks' };
    async function animateSamples(samples, label) {
      const sb = $('.geo-stressbar'), stxt = sb.querySelector('.geo-stress-txt');
      sb.hidden = false;
      const start = JSON.parse(JSON.stringify(S.st));
      if (!JB.reducedMotion()) {
        let from = start;
        for (let i = 0; i < samples.length && alive; i++) {
          const to = samples[i].st;
          stxt.textContent = `${label} · picture ${i + 1}: ${({ jitter: 'nearby', random: 'random', near: 'nearly degenerate', swap: 'points swapped over', obtuse: 'obtuse', far: 'stretched to the edge' })[samples[i].kind] || 'random'}`;
          await new Promise((res) => {
            const t0 = performance.now(), D = 520;
            const step = (now) => {
              if (!alive) return res();
              const t = Math.min(1, (now - t0) / D), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
              S.st = lerpState(from, to, e); refresh();
              if (t < 1) requestAnimationFrame(step); else setTimeout(res, 160);
            };
            requestAnimationFrame(step);
          });
          from = to;
        }
      }
      S.st = start; refresh();
      sb.hidden = true;
    }
    function resultHtml(r, spec, conds, predicted, isConj) {
      const verdict = r.verdict;
      const c = r.explained >= 0 ? conds[r.explained] : null;
      const cs = r.explained >= 0 ? r.condStats[r.explained] : null;
      let h = `<div class="geo-res-card v-${verdict}"><div class="geo-res-h">${VERD[verdict]}.</div>
        <div class="geo-res-n"><b>${r.pass}</b> of <b>${r.valid}</b> configurations passed${r.fail ? `, <b>${r.fail}</b> failed` : ''}.</div>
        <div class="geo-res-bar" aria-hidden="true"><i class="ok" style="width:${(100 * r.pass) / Math.max(1, r.valid)}%"></i></div>
        <p class="muted small">${r.skipped} more were skipped as degenerate or undefined (points almost on top of each other, parallel lines, a tangent that does not exist).</p>`;
      if (predicted) h += `<p class="geo-res-pred ${predicted === verdict ? 'match' : ''}">${predicted === verdict ? 'Your prediction was right.' : `You predicted “${predicted}”.`} ${predicted !== verdict && verdict === 'depends' ? 'A claim can be true in the usual picture and still need a condition.' : ''}</p>`;
      if (c) {
        h += `<p class="geo-res-cond"><b>Configuration issue.</b> Every failure had ${JB.esc(c.fail)}. The claim needs: ${JB.esc(c.text)}.</p>`;
        if (cs.passViol) h += `<p class="muted small">It still held in ${cs.passViol} pictures that break the condition (boundary cases, or by luck of the arc).</p>`;
      } else if (verdict === 'breaks') h += `<p class="geo-res-cond"><b>No condition from the statement explains the failures:</b> this is not a theorem.</p>`;
      if (r.worst) {
        const w = verdict === 'survives' ? r.worst : r.worstFail;
        h += `<p class="small">${verdict === 'survives' ? `Largest numerical error: <b>${fmtErr(r.worst.err)}</b> (rounding only).` : `Worst case: ${labelHtml(spec.lhsLabel)} = ${fmt(spec.type, w.l)} against ${labelHtml(spec.rhsLabel)} = ${fmt(spec.type, w.r)}.`}</p>
        <button class="btn btn-sm geo-show-worst">${JB.icon('eye')} Show ${verdict === 'survives' ? 'the strangest passing case' : 'a failing case'}</button>`;
      }
      if (!isConj && p.stressNote) h += `<p class="geo-res-note">${tx(p.stressNote)}</p>`;
      return h + '</div>';
    }
    async function runStress(spec, conds, target, label, predicted, isConj) {
      if (busy) return null;
      busy = true; endBuild();
      el.classList.add('geo-busy');
      target.innerHTML = '<p class="muted small">Testing…</p>';
      const r = stressRun(isConj ? Object.assign({}, p, { claim: spec, conditions: [] }) : p, spec, 400, (Date.now() & 0xffff) + 7);
      const show = r.samples.slice(0, 5);
      if (r.worstFail) show.push(r.worstFail);
      await animateSamples(show, label);
      busy = false; el.classList.remove('geo-busy');
      if (!alive) return null;
      target.innerHTML = resultHtml(r, spec, conds, predicted, isConj);
      JB.typeset(target);
      const sw = target.querySelector('.geo-show-worst');
      if (sw) sw.addEventListener('click', () => { const w = r.verdict === 'survives' ? r.worst : r.worstFail; S.st = JSON.parse(JSON.stringify(w.st)); refresh(); JB.ui.note('Showing that configuration. Reset to go back.'); if (window.matchMedia('(max-width: 899px)').matches) el.querySelector('.geo-board').scrollIntoView({ block: 'center', behavior: JB.reducedMotion() ? 'auto' : 'smooth' }); });
      if (predicted === r.verdict) JB.fx.good();
      return r;
    }
    runBtn.addEventListener('click', async () => {
      if (!pred) return;
      runBtn.disabled = true;
      const r = await runStress(p.claim, p.conditions || [], resEl, 'Stress test', pred, false);
      runBtn.disabled = false;
      if (r) saveGeo((g) => { g.runs = g.runs || {}; g.runs[p.id] = { pred, verdict: r.verdict, t: Date.now() }; });
    });

    /* ---------- conjecture mode */
    const c1 = $('.geo-c1'), c2 = $('.geo-c2'), rel = $('.geo-rel'), cLive = $('.geo-conj-live'), cRes = $('.geo-conj-res');
    let track = { n: 0, max: 0, ref: null };
    function fillConjSelects() {
      const ro = allRO(); const a = c1.value, b = c2.value;
      const opts = ro.map((r) => `<option value="${r.key}">${JB.esc(r.label.replace(/_/g, ''))}</option>`).join('');
      c1.innerHTML = opts; c2.innerHTML = opts;
      c1.value = ro.some((r) => r.key === a) ? a : (ro[0] || {}).key || '';
      c2.value = ro.some((r) => r.key === b) ? b : (ro[1] || ro[0] || {}).key || '';
      resetConj();
    }
    const roBy = (k) => allRO().find((r) => r.key === k);
    function conjSpec() {
      const A = roBy(c1.value), B = roBy(c2.value); if (!A || !B) return null;
      const r = rel.value;
      const fa = (v) => A.f(v), fb = (v) => B.f(v);
      const lab = (x) => x.label.replace(/_/g, '');
      if (r === 'eq') return { lhsLabel: lab(A), rhsLabel: lab(B), type: A.type === B.type ? A.type : 'num', lhs: fa, rhs: fb };
      if (r === 'sum') return { lhsLabel: lab(A) + ' + ' + lab(B), rhsLabel: '180°', type: 'deg', lhs: (v) => fa(v) + fb(v), rhs: () => 180 };
      const ref = track.ref;
      if (r === 'ratio') return { lhsLabel: lab(A) + ' ÷ ' + lab(B), rhsLabel: 'its starting value', type: 'num', lhs: (v) => fa(v) / fb(v), rhs: () => ref };
      return { lhsLabel: lab(A) + ' × ' + lab(B), rhsLabel: 'its starting value', type: 'num', lhs: (v) => fa(v) * fb(v), rhs: () => ref };
    }
    function resetConj() {
      track = { n: 0, max: 0, ref: null };
      const A = roBy(c1.value), B = roBy(c2.value);
      if (A && B && (rel.value === 'ratio' || rel.value === 'prod')) { try { const a = A.f(S.val), b = B.f(S.val); track.ref = rel.value === 'ratio' ? a / b : a * b; } catch (e) { track.ref = null; } }
      cRes.innerHTML = '';
      trackConj();
    }
    function trackConj() {
      if (!cLive || busy) return;
      const sp = conjSpec(); if (!sp) { cLive.textContent = 'Nothing to compare yet.'; return; }
      let l, r; try { l = sp.lhs(S.val); r = sp.rhs(S.val); } catch (e) { l = NaN; }
      if (!isFinite(l) || !isFinite(r)) { cLive.innerHTML = '<p class="muted small">Not defined in this picture.</p>'; return; }
      const gap = Math.abs(l - r), rg = gap / Math.max(1, Math.abs(l), Math.abs(r));
      track.n++; track.max = Math.max(track.max, rg);
      const keep = track.max <= TOL;
      const t = sp.type;
      const show = (x) => (t === 'num' ? fixZ(x.toFixed(4)) : fmt(t, x));
      const h = `<div class="geo-conj-card ${keep ? 'ok' : 'no'}"><div class="geo-conj-vals"><span>${JB.esc(sp.lhsLabel)}</span><b>${show(l)}</b><span>${JB.esc(sp.rhsLabel)}</span><b>${show(r)}</b></div>
        <div class="geo-conj-s">${keep ? `Holding so far: largest relative gap ${fmtErr(track.max)} over ${track.n} positions.` : `Broken: the largest relative gap so far is ${fmtErr(track.max)} (over ${track.n} positions).`}</div></div>`;
      if (cLive._h !== h) { cLive.innerHTML = h; cLive._h = h; }
    }
    [c1, c2, rel].forEach((s) => s.addEventListener('change', resetConj));
    $('.geo-conj-reset').addEventListener('click', resetConj);
    $('.geo-conj-test').addEventListener('click', async () => { const sp = conjSpec(); if (!sp) return; await runStress(sp, [], cRes, 'Conjecture test', null, true); });

    /* ---------- keys, resize, cleanup */
    JB.key('b', () => startBuild(), 'Geometry lab: build the figure step by step');
    JB.key('r', () => reset(), 'Geometry lab: reset the figure');
    JB.key('a', () => toggle('aux'), 'Geometry lab: show or hide the construction');
    JB.key('m', () => toggle('marks'), 'Geometry lab: show or hide angle marks');
    JB.key('l', () => toggle('labels'), 'Geometry lab: show or hide labels');
    let ro = null;
    if ('ResizeObserver' in window) { ro = new ResizeObserver(() => { if (!alive) return; board.layout(); board.draw(); }); ro.observe(svg); }
    else { const onR = () => { board.layout(); board.draw(); }; window.addEventListener('resize', onR); cleanups.push(() => window.removeEventListener('resize', onR)); }
    const off = JB.on('beforeroute', () => { alive = false; clearTimeout(bTimer); if (raf) cancelAnimationFrame(raf); if (ro) ro.disconnect(); cleanups.forEach((f) => f()); off(); });

    saveGeo((g) => { g.last = p.id; });
    fillConjSelects();
    board.layout(); refresh();
    requestAnimationFrame(() => { if (alive) { board.layout(); board.draw(); } });
  }

  /* ------------------------------------------------------------ register */
  const api = { PRESETS, makeScene, stressRun, evalClaim, M, sampleState };
  JB.geoLab = api;
  if (JB.labs && JB.labs.register) {
    let art = '';
    try { art = thumb(PRESETS.find((p) => p.id === 'simson'), 360, 120, 0.4); } catch (e) { art = ''; }
    JB.labs.register({
      id: 'geo', title: 'Geometry lab', area: 'G',
      blurb: 'Drag live constructions from chapters 13–19, stress-test every claim on hundreds of awkward pictures, and test your own conjectures.',
      art,
      chapters: ['ch13', 'ch14', 'ch15', 'ch16', 'ch17', 'ch18', 'ch19'],
      presets: PRESETS.map((p) => ({ id: p.id, title: p.title, ch: p.ch, chapters: [p.ch].concat(p.chapters || []), problems: p.problems.slice(), blurb: p.notice })),
      render(el, { preset }) {
        const p = PRESETS.find((x) => x.id === preset);
        if (p) renderPreset(el, p); else renderStart(el);
      },
    });
  }
})();
