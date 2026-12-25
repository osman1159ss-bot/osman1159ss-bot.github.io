'use strict';
/* node --test js/placement.test.js : every answer of the level check is recomputed here, by search or numerically */
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const P = require('./placement.js');
const data = {};
for (const f of ['placement', 'meta']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../data', f + '.js'), 'utf8'), { JB: { put: (n, o) => { data[n] = o; } } });
const Q = data.placement.questions, meta = data.meta;

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const isPrime = (n) => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const powmod = (b, e, m) => { let r = 1n; b = BigInt(b) % BigInt(m); e = BigInt(e); while (e > 0n) { if (e & 1n) r = (r * b) % BigInt(m); b = (b * b) % BigInt(m); e >>= 1n; } return Number(r); };
/* random search with shrinking steps; f gets positive coordinates */
function minimise(f, n) {
  let best = Infinity, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 12; run++) {
    let x = range(1, n).map(() => 0.2 + 4 * rnd()), v = f(x), s = 1;
    for (let i = 0; i < 40000; i++) { const y = x.map((t) => Math.max(0, t + s * (rnd() - 0.5))); const w = f(y); if (w < v) { x = y; v = w; } else s = Math.max(1e-7, s * 0.9993); }
    best = Math.min(best, v);
  }
  return best;
}
/* plane geometry */
const sub = (p, q) => [p[0] - q[0], p[1] - q[1]], add = (p, q, t = 1) => [p[0] + t * q[0], p[1] + t * q[1]];
const cross = (u, v) => u[0] * v[1] - u[1] * v[0], dot = (u, v) => u[0] * v[0] + u[1] * v[1], len = (u) => Math.hypot(...u);
const on = (p, q, t) => add(p, sub(q, p), t), dist = (p, q) => len(sub(p, q));
const meet = (p, q, r, s) => on(p, q, cross(sub(r, p), sub(s, r)) / cross(sub(q, p), sub(s, r)));
const ang = (p, v, q) => (Math.acos(dot(sub(p, v), sub(q, v)) / dist(p, v) / dist(q, v)) * 180) / Math.PI;
const area = (p, q, r) => Math.abs(cross(sub(q, p), sub(r, p))) / 2;
const foot = (p, q, r) => on(q, r, dot(sub(p, q), sub(r, q)) / dot(sub(r, q), sub(r, q)));
const tri = (a, b, c) => { const x = (a * a + c * c - b * b) / (2 * a); return [[x, Math.sqrt(c * c - x * x)], [0, 0], [a, 0]]; }; /* A,B,C from BC, CA, AB */
const byAngles = (A, B) => { const r = Math.PI / 180, C = 180 - A - B; return tri(Math.sin(A * r), Math.sin(B * r), Math.sin(C * r)); };
const incentre = ([A, B, C]) => { const a = dist(B, C), b = dist(C, A), c = dist(A, B), s = a + b + c; return [0, 1].map((i) => (a * A[i] + b * B[i] + c * C[i]) / s); };
const ortho = ([A, B, C]) => meet(A, foot(A, B, C), B, foot(B, C, A));
const onCircle = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
const secondOn = (A, D, [X, Y, Z]) => { /* second meeting of line AD with circle XYZ */
  const d = 2 * (X[0] * (Y[1] - Z[1]) + Y[0] * (Z[1] - X[1]) + Z[0] * (X[1] - Y[1])), n = (p) => dot(p, p);
  const O = [(n(X) * (Y[1] - Z[1]) + n(Y) * (Z[1] - X[1]) + n(Z) * (X[1] - Y[1])) / d, (n(X) * (Z[0] - Y[0]) + n(Y) * (X[0] - Z[0]) + n(Z) * (Y[0] - X[0])) / d];
  return add(A, sub(foot(O, A, D), A), 2);
};
/* largest set of 1x4 rectangles is bounded by the rarest colour; the pinwheel reaches it */
const pinwheel = () => { const g = range(1, 10).map(() => Array(10).fill(0)); let n = 0; const put = (r, c, h) => { for (let i = 0; i < 4; i++) { const y = r + (h ? 0 : i), x = c + (h ? i : 0); assert.equal(g[y][x], 0); g[y][x] = 1; } n++; };
  for (let k = 0; k < 6; k++) { put(0, k, false); put(k, 6, true); put(6, 4 + k, false); put(4 + k, 0, true); } return n; };

const CHECK = {
  A1a: () => minimise(([x]) => x + 36 / x, 1),
  A1b: () => { const x = 2 + Math.sqrt(3); return x * x + 1 / (x * x); },
  A1c: () => { const d = Math.sqrt(29); return ((7 + d) / 2) ** 2 + ((7 - d) / 2) ** 2; },
  A2a: () => minimise((v) => { const s = 6 / (v[0] + v[1] + v[2]); return 1 / (v[0] * s) + 4 / (v[1] * s) + 9 / (v[2] * s); }, 3),
  A2b: () => Math.max(...[5, 6].map((s) => [s, 11 - s]).filter(([s, p]) => s * s >= 4 * p && s * p === 30).map(([s, p]) => s * s - 2 * p)),
  A2c: () => range(1, 50).reduce((s, k) => s + 1 / ((2 * k - 1) * (2 * k + 1)), 0),
  A2d: () => { /* the three numbers are the real roots of t^3-3t^2-3t+4 */ const f = (t) => t ** 3 - 3 * t * t - 3 * t + 4, root = (l, h) => { for (let i = 0; i < 200; i++) { const m = (l + h) / 2; if (f(l) * f(m) <= 0) h = m; else l = m; } return l; }; const r = [root(-2, 0), root(0, 1), root(1, 4)]; assert(Math.abs(r[0] * r[1] * r[2] + 4) < 1e-9 && Math.abs(r.reduce((s, t) => s + t * t, 0) - 15) < 1e-9); return r.reduce((s, t) => s + t ** 3, 0); },
  A2e: () => { let a = 1; for (let n = 1; n <= 100; n++) a = a / (1 + n * a); return 1 / a; },
  A3a: () => minimise(([x, y]) => { const z = 32 / (x * y); return x * x + 4 * x * y + 4 * y * y + 2 * z * z; }, 2),
  A3b: () => { /* bisection on x for the system */ const g = (x) => { const y = 1 / (4 - x), z = 1 / (1 - y); return [z + 1 / x - 7 / 3, x * y * z]; }; let best = [9, 0]; for (let x = 0.01; x < 3; x += 0.00001) { const [e, p] = g(x); if (p > 0 && Math.abs(e) < best[0]) best = [Math.abs(e), p]; } return Math.round(best[1] * 1000) / 1000; },
  A3c: () => range(1, 99).reduce((s, n) => s + Math.sqrt(1 + 1 / n ** 2 + 1 / (n + 1) ** 2), 0),
  A3d: () => -minimise((v) => { const s = 3 / (v[0] + v[1] + v[2] || 1), [a, b, c] = v.map((t) => t * s); return -(a * a * b + b * b * c + c * c * a); }, 3),
  C1a: () => { let n = 0; const go = (p) => { if (p.length === 5) { if (Math.abs(p.indexOf(0) - p.indexOf(1)) === 1) n++; return; } for (let i = 0; i < 5; i++) if (!p.includes(i)) go(p.concat(i)); }; go([]); return n; },
  C1b: () => range(100, 999).filter((n) => new Set(String(n)).size === 3).length,
  C1c: () => { let most = 0; for (let r = 0; r <= 10; r++) for (let b = 0; b <= 8; b++) for (let g = 0; g <= 5; g++) if (Math.max(r, b, g) < 3) most = Math.max(most, r + b + g); return most + 1; },
  C2a: () => { const go = (x, y) => (x > 5 || y > 4 || (x === 2 && y === 2) ? 0 : x === 5 && y === 4 ? 1 : go(x + 1, y) + go(x, y + 1)); return go(0, 0); },
  C2b: () => { /* chains k, k+5, ... : best set without neighbours in each */ let most = 0; for (let r = 1; r <= 5; r++) { let take = 0, skip = 0; for (let k = r; k <= 50; k += 5) [take, skip] = [skip + 1, Math.max(take, skip)]; most += Math.max(take, skip); } return most + 1; },
  C2c: () => { const b = range(1, 20); let s = 3; while (b.length > 1) { s = (s * 31 + 7) % 1009; const x = b.splice(s % b.length, 1)[0], y = b.splice(s % b.length, 1)[0]; b.push(x + y - 1); } return b[0]; },
  C2d: () => { const lost = [true]; for (let n = 1; n <= 2026; n++) lost[n] = !range(1, 6).some((k) => k <= n && lost[n - k]); const w = range(1, 6).filter((k) => lost[2026 - k]); assert.equal(w.length, 1); return w[0]; },
  C2e: () => range(0, 255).filter((n) => (n & (n >> 1)) === 0).length,
  C3a: () => range(0, 728).filter((n) => new Set(n.toString(3).padStart(6, '0')).size === 3).length,
  C3b: () => { const c = Array(7).fill(0); range(1, 50).forEach((n) => c[n % 7]++); let best = 0; for (let m = 0; m < 128; m++) { let s = 0, ok = true; for (let r = 0; r < 7; r++) if (m >> r & 1) { s += r === 0 ? 1 : c[r]; if (r && m >> (7 - r) & 1) ok = false; } if (ok) best = Math.max(best, s); } return best; },
  C3c: () => { const c = [0, 0, 0, 0]; for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) c[(i + j) % 4]++; assert.equal(pinwheel(), Math.min(...c)); return Math.min(...c); },
  C3d: () => { const lost = [true]; for (let n = 1; n <= 100; n++) lost[n] = ![1, 3, 4].some((k) => k <= n && lost[n - k]); return lost.slice(1).filter(Boolean).length; },
  G1a: () => { const [A, B, C] = byAngles(40, 70), D = meet(B, incentre([A, B, C]), A, C); return ang(B, D, C); },
  G1b: () => { /* arcs AD = 70, DC = 100 */ const D = onCircle(0), A = onCircle(-70), C = onCircle(100), B = onCircle(200); assert(Math.abs(ang(A, B, D) - 35) < 1e-9 && Math.abs(ang(C, B, D) - 50) < 1e-9); return ang(A, D, C); },
  G1c: () => { const [A, B, C] = tri(11, 9, 10), D = on(A, B, 0.4), E = on(A, C, 0.4); return (12 * area(A, B, C)) / area(A, D, E); },
  G2a: () => { const A = [0, 5], B = [6, 5], C = [11, 0], D = [2, 0], p = meet(A, C, B, D); return (16 * (area(A, B, C) + area(A, C, D))) / area(A, B, p); },
  G2b: () => { /* circle of radius 5: d^2 = 36 + 25; the two secants with those distances exist */ const d = Math.sqrt(61); const sec = (near) => { const far = 36 / near; assert(d - 5 <= near && far <= d + 5); return far - near; }; assert.equal(sec(4), 5); return sec(3); },
  G2c: () => { const T = byAngles(70, 60), I = incentre(T), H = ortho(T); assert(Math.abs(ang(T[1], I, T[2]) - 125) < 1e-9); return ang(T[1], H, T[2]); },
  G2d: () => { const [A, B, C] = tri(7, 8, 6), D = on(B, C, 1 / 3), E = on(C, A, 1 / 4), p = meet(A, D, B, E); return dist(A, p) / dist(p, D); },
  G2e: () => ang([1, 1], [0.5, Math.sqrt(3) / 2], [0, 1]),
  G3a: () => { const [A, B, C] = tri(7, 8, 6), D = on(B, C, 1 / 3), E = on(C, A, 1 / 3), F = on(A, B, 1 / 3); return (84 * area(meet(A, D, B, E), meet(B, E, C, F), meet(C, F, A, D))) / area(A, B, C); },
  G3b: () => { const T = tri(7, 8, 6), D = meet(T[0], incentre(T), T[1], T[2]); return dist(D, secondOn(T[0], D, T)); },
  G3c: () => { const T = tri(14, 15, 13); return dist(ortho(T), foot(T[0], T[1], T[2])); },
  G3d: () => { const [A, B, C] = byAngles(50, 60); return ang(foot(B, C, A), on(B, C, 0.5), foot(C, A, B)); },
  N1a: () => range(1, 360).filter((d) => 360 % d === 0).length,
  N1b: () => powmod(7, 2026, 10),
  N1c: () => { const s = range(1, 180).filter((n) => gcd(n, 36) === 12 && (n * 36) / 12 === 180); assert.equal(s.length, 1); return s[0]; },
  N2a: () => powmod(2, 100, 13),
  N2b: () => { let n = 0; for (let x = 1; x <= 100; x++) for (let y = 1; y <= 100; y++) if (6 * (x + y) === x * y) n++; return n; },
  N2c: () => Math.max(...range(1, 5000).filter((n) => (n ** 3 + 100) % (n + 10) === 0)),
  N2d: () => range(1, 500).filter((n) => isPrime(n * n - 14 * n + 24)).reduce((a, b) => a + b, 0),
  N2e: () => range(1, 120).filter((n) => (n * n - 1) % 24 === 0).length,
  N3a: () => { const s = new Set(); for (let y = 1; y <= 400; y++) for (let x = y + 1; x <= y + 60; x++) if (x ** 3 - y ** 3 === x * y + 61) s.add(x + y); assert.equal(s.size, 1); return [...s][0]; },
  N3b: () => powmod(7, 7 ** 7, 100),
  N3c: () => { let s = 0; for (let n = 1; n <= 200; n++) { const v = 2n ** BigInt(n) + 65n; let r = BigInt(Math.floor(Math.sqrt(Number(v)))); if (n > 50) { let x = v; for (let i = 0; i < 400; i++) { const y = (x + v / x) / 2n; if (y >= x) break; x = y; } r = x; } if (r * r === v) s += n; } return s; },
  N3d: () => range(1, 100).filter((n) => [1, 2, 3, 4].reduce((s, a) => s + powmod(a, n, 5), 0) % 5 === 0).length,
};

test('every answer is confirmed by an independent computation', () => {
  assert.deepEqual(Object.keys(CHECK).sort(), Q.map((q) => q.id).sort());
  for (const q of Q) { const got = CHECK[q.id](), want = P.parseAnswer(q.ans); assert(Math.abs(got - want) < 2e-4, `${q.id}: computed ${got}, answer says ${q.ans}`); }
});
test('the bank is complete and its chapters fit', () => {
  const ch = {}; meta.chapters.forEach((c) => (ch[c.id] = c));
  assert.equal(new Set(Q.map((q) => q.id)).size, Q.length);
  for (const a of P.AREAS) for (const [l, n] of [[1, 2], [2, 3], [3, 3]]) assert(Q.filter((q) => q.a === a && q.l === l).length >= n, a + l);
  for (const q of Q) { assert.equal(ch[q.ch].area, q.a, q.id); assert(P.LAYERS[q.a].base.concat(P.LAYERS[q.a].middle).includes(q.ch), q.id); }
  for (const a of P.AREAS) for (const c of P.LAYERS[a].base.concat(P.LAYERS[a].middle)) assert.equal(ch[c].area, a);
});
test('answers can be typed in the usual ways', () => {
  const half = { ans: '15/4' };
  for (const s of ['15/4', ' 15 / 4 ', '3.75', '3,75', '١٥/٤', '٣٫٧٥', '30/8', '15⁄4']) assert(P.isRight(half, s), s);
  assert(P.isRight({ ans: '5051' }, '5,051')); assert(P.isRight({ ans: '75' }, '75°'));
  for (const s of ['', 'abc', '1/0', '4/15', '--3', null]) assert(!P.isRight(half, s), String(s));
  assert.equal(P.parseAnswer('−3'), -3);
});

const run = (area, skill) => { const an = []; let q; while ((q = P.nextQuestion(Q, area, an, {}))) { assert(an.length < 9); an.push({ q: q.id, ch: q.ch, l: q.l, ok: skill(q, an) }); } return { level: P.ladder(an).level, answers: an }; };
test('the ladder finds the level, with few questions', () => {
  for (const a of P.AREAS) for (let L = 0; L <= 3; L++) { const r = run(a, (q) => q.l <= L); assert.equal(r.level, L); assert(r.answers.length <= 5); }
  assert.equal(run('A', () => false).answers.length, 2);
  /* one slip on each level does not lower the result */
  for (const a of P.AREAS) { const r = run(a, (q, an) => an.some((x) => x.l === q.l)); assert.equal(r.level, 3); assert.equal(r.answers.length, 8); }
});
test('questions seen before come last', () => {
  const first = P.nextQuestion(Q, 'A', [], {}).id;
  assert.notEqual(P.nextQuestion(Q, 'A', [], { [first]: 5 }).id, first);
});
const areaOf = (c) => (meta.chapters.find((x) => x.id === c) || {}).area, isTech = (c) => !!areaOf(c);
const all = (L) => Object.fromEntries(P.AREAS.map((a) => [a, { level: L, answers: [] }]));
test('the level gives a week of the real schedule', () => {
  const wk = (x) => P.startWeek(meta.schedule, x, isTech);
  assert.deepEqual([0, 1, 2, 3].map((L) => wk(all(L))), [1, 1, 5, 8]);
  assert.equal(wk(Object.assign(all(3), { A: { level: 0 } })), 1);
  assert.equal(wk(Object.assign(all(3), { G: { level: 0 } })), 3);
  assert.equal(wk({}), 1);
});
test('a missed chapter is caught up, never skipped', () => {
  const areas = all(2); areas.N.answers = [{ q: 'N1a', ch: 'ch20', l: 1, ok: false }, { q: 'N1b', ch: 'ch21', l: 1, ok: true }];
  const it = P.interpret(areas, areaOf);
  assert.deepEqual(it.catchUp, ['ch20']); assert(!it.known('ch20')); assert(it.known('ch21'));
  assert.equal(it.floor('ch21'), 3); assert.equal(it.floor('ch20'), 2); assert.equal(it.floor('ch22'), 2);
  areas.N.answers.push({ q: 'N2c', ch: 'ch20', l: 2, ok: true });
  assert.deepEqual(P.interpret(areas, areaOf).catchUp, []);
  /* a wrong Level 3 answer does not undo a chapter that Level 2 passed */
  areas.A.answers = [{ q: 'A1a', ch: 'ch01', l: 1, ok: true }, { q: 'A3a', ch: 'ch01', l: 3, ok: false }, { q: 'A3b', ch: 'ch03', l: 3, ok: false }];
  assert.deepEqual(P.interpret(areas, areaOf).catchUp, []);
  areas.N = { level: 2, manual: true, answers: [{ q: 'N1a', ch: 'ch20', l: 1, ok: false }] };
  assert.deepEqual(P.interpret(areas, areaOf).catchUp, []);
});
