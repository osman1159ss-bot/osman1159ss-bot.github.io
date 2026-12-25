/* =====================================================================
   Forty out of Forty · Number theory lab (area N)
   Modular clock, residue tables, "which modulus kills it?", sieve, Euclid,
   Legendre, LTE, and a brute-force small-case explorer for Diophantine problems.
   Uses JB.expr (defined in ineq.js) for typed expressions; degrades if absent.
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB) return;

  /* ---------------------------------------------------------------- helpers */
  const esc = JB.esc, tex = (t, display) => `<span class="${display ? 'md' : 'mi'}">${esc(t)}</span>`;
  const K = JB.labkit || {};
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const sup = (n) => String(n).split('').map((c) => SUP[c] || c).join('');
  const fmt = K.fmt || ((x) => String(x));
  const nf = (n) => (typeof n === 'bigint' ? n.toString() : Number(n).toLocaleString('en-GB'));
  let probe = null;
  const rgb = K.rgb || function (token) {
    if (!probe || !probe.isConnected) { probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe); }
    probe.style.color = ''; probe.style.color = 'var(' + token + ')';
    const m = (getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return [m[0], m[1], m[2]];
  };
  const palette = K.palette || function () {
    const P = {};
    for (const k of ['ink', 'ink-2', 'muted', 'faint', 'line', 'line-2', 'accent', 'accent-soft', 'warm', 'good', 'bad', 'surface', 'surface-2', 'sunk', 'topic-G']) P[k] = rgb('--' + k);
    P.css = (k, a) => { const c = P[k]; return a == null ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
    return P;
  };
  const setupCanvas = K.setupCanvas || function (cv, w, h) { const d = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.width = w + 'px'; cv.style.height = h + 'px'; const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return c; };
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; };
  const mod = (a, m) => ((a % m) + m) % m;
  function factor(n) {
    const out = []; n = Math.abs(n);
    if (n < 2) return out;
    for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) if (n % p === 0) { let e = 0; while (n % p === 0) { n /= p; e++; } out.push([p, e]); }
    if (n > 1) out.push([n, 1]);
    return out;
  }
  const factorText = (n) => { const f = factor(n); return f.length ? f.map(([p, e]) => p + (e > 1 ? sup(e) : '')).join(' · ') : String(n); };
  const phi = (n) => factor(n).reduce((r, [p, e]) => r * (p - 1) * Math.pow(p, e - 1), 1);
  const divisors = (n) => { const d = []; for (let i = 1; i * i <= n; i++) if (n % i === 0) { d.push(i); if (i * i !== n) d.push(n / i); } return d.sort((a, b) => a - b); };
  function sieve(n) { const c = new Uint8Array(n + 1); c[0] = c[1] = 1; for (let p = 2; p * p <= n; p++) if (!c[p]) for (let q = p * p; q <= n; q += p) c[q] = 1; return c; }
  const isPrimeN = (n) => { if (n < 2 || !Number.isInteger(n)) return false; for (let p = 2; p * p <= n; p++) if (n % p === 0) return false; return true; };
  function lifecycle() {
    const fns = [];
    const off = JB.on('beforeroute', () => { fns.forEach((f) => { try { f(); } catch (e) {} }); fns.length = 0; off(); });
    return { add: (f) => fns.push(f) };
  }
  const onResize = (el, fn, life) => {
    if (!('ResizeObserver' in window)) { fn(); return; }
    const ro = new ResizeObserver(() => { const w = el.clientWidth; if (w && w !== ro.w) { ro.w = w; fn(); } });
    ro.observe(el); life.add(() => ro.disconnect());
  };
  const saveNT = (patch) => JB.store.update('labs', {}, (s) => { s.nt = Object.assign(s.nt || {}, patch); return s; });
  const loadNT = () => (JB.store.get('labs', {}) || {}).nt || {};

  /* ================================================================
     presets
     ================================================================ */
  const TOOL_PRESETS = [
    { id: 'clock-pow', title: 'Powers and orders', tab: 'clock', ch: 'ch21', set: { mode: 'pow', n: 13, a: 2 }, problems: ['pr:mod3'], blurb: 'Step through 2, 4, 8, … mod 13 and find the order.' },
    { id: 'clock-mult', title: 'Multiplying on a clock', tab: 'clock', ch: 'ch21', set: { mode: 'mult', n: 12, a: 5 }, problems: ['pr:mod5'], blurb: 'Units permute the clock; non-units collapse it.' },
    { id: 'clock-add', title: 'Adding on a clock', tab: 'clock', ch: 'ch21', set: { mode: 'add', n: 12, a: 8 }, blurb: 'gcd(a, n) cycles of length n / gcd(a, n).' },
    { id: 'squares', title: 'Squares, cubes, fourth powers', tab: 'res', ch: 'ch21', set: { k: 2, m: 8 }, problems: ['pr:mod2'], blurb: 'The cheat-sheet residues, computed.' },
    { id: 'kill-2026', title: 'Which modulus kills x² − y² = 2026?', tab: 'res', ch: 'ch22', set: { kill: 'x^2 - y^2 = 2026' }, problems: ['pr:dio6'], blurb: 'Try moduli 2 to 40.' },
    { id: 'kill-3sq', title: 'Three squares and 8w + 7', tab: 'res', ch: 'ch21', set: { kill: 'x^2 + y^2 + z^2 = 8w + 7' }, problems: ['pr:mod7', 'pr:mod2'], blurb: 'Squares mod 8 are 0, 1, 4.' },
    { id: 'kill-y2', title: 'y² = x³ + 7: when no modulus helps', tab: 'res', ch: 'ch21', set: { kill: 'y^2 = x^3 + 7' }, problems: ['pr:mod14'], blurb: 'Residues are not always enough.' },
    { id: 'sieve', title: 'Sieve of Eratosthenes', tab: 'primes', ch: 'ch20', problems: ['pr:div6'], blurb: 'Cross out multiples; watch the gaps.' },
    { id: 'euclid', title: 'Euclid’s algorithm, step by step', tab: 'tools', ch: 'ch20', set: { tool: 'euclid' }, problems: ['pr:div2', 'pr:div18'], blurb: 'Squares cut from a rectangle.' },
    { id: 'legendre', title: 'Legendre: vₚ(n!)', tab: 'tools', ch: 'ch23', set: { tool: 'legendre' }, problems: ['pr:val1', 'ex:val-2024', 'pr:val7'], blurb: 'Count the multiples of p, p², p³, …' },
    { id: 'lte', title: 'Lifting the exponent', tab: 'tools', ch: 'ch23', set: { tool: 'lte' }, problems: ['ex:val-4n', 'pr:val3', 'pr:val4'], blurb: 'Predict vₚ(xⁿ − yⁿ), then check exactly.' },
  ];
  const V = (n, d, lo, hi) => ({ n, d, lo, hi });
  const perms3 = (t) => { const [a, b, c] = t; return [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]].filter((x, i, A) => A.findIndex((y) => y.join() === x.join()) === i); };
  const DIO = [
    { id: 'd-j2015', title: 'JBMO 2015, Problem 1', ch: 'ch21', problems: ['paper-2015-p1', 'ex:mod-j2015'], expr: 'a^2 + b^2 + 16c^2 = 9k^2 + 1',
      vars: [V('a', 'P', 2, 60), V('b', 'P', 2, 60), V('c', 'P', 2, 20), V('k', 'N', 1, 40)],
      ans: '(a,b,c,k)=(3,3,2,3),\\ (3,17,3,7),\\ (17,3,3,7),\\ (3,37,3,13),\\ (37,3,3,13)', list: [[3, 3, 2, 3], [3, 17, 3, 7], [17, 3, 3, 7], [3, 37, 3, 13], [37, 3, 3, 13]],
      why: 'Mod 3: the right side is ≡ 1 and a prime other than 3 has square ≡ 1, so exactly two of a, b, c equal 3. What remains are two factorisations of a difference of squares.' },
    { id: 'd-j2026', title: 'JBMO 2026, Problem 2', ch: 'ch20', problems: ['paper-2026-p2', 'ex:div-j2026'], expr: 'a + 1 | b + 2, b | 2a^2',
      vars: [V('a', 'N', 1, 60), V('b', 'N', 1, 200)],
      ans: '(a,2a)\\text{ for every }a\\ge1,\\ \\text{and }(2,1),\\ (3,2),\\ (3,18)', list: [[2, 1], [3, 2], [3, 18]], family: (r) => { const o = []; for (let a = r[0].lo; a <= r[0].hi; a++) if (2 * a >= r[1].lo && 2 * a <= r[1].hi) o.push([a, 2 * a]); return o; },
      why: 'Name the quotients: b + 2 = k(a + 1) and 2a² = bm. Substituting a = s − 1 links k, m and s, and the divisibility turns into an equation with only a few solutions besides the family b = 2a.' },
    { id: 'd-j2001', title: 'JBMO 2001, Problem 1', ch: 'ch21', problems: ['paper-2001-p1', 'ex:mod-j2001'], expr: 'a^3 + b^3 + c^3 = 2001',
      vars: [V('a', 'N', 1, 13), V('b', 'N', 1, 13), V('c', 'N', 1, 13)], ans: '(10,10,1)\\text{ and its permutations}', list: perms3([10, 10, 1]),
      why: 'Cubes mod 9 are 0, ±1 and 2001 ≡ 3 (mod 9), so all three cubes are ≡ 1. That pins each variable to ≡ 1 (mod 3) and a size bound does the rest.' },
    { id: 'd-j2005', title: 'JBMO 2005, Problem 1', ch: 'ch22', problems: ['paper-2005-p1', 'ex:dio-j2005'], expr: '9(x^2 + y^2 + 1) + 2(3xy + 2) = 2005',
      vars: [V('x', 'N', 1, 20), V('y', 'N', 1, 20)], ans: '(x,y)=(11,7),\\ (7,11)', list: [[11, 7], [7, 11]],
      why: 'It becomes 3x² + 2xy + 3y² = 664, that is 2(x + y)² + (x − y)²: weighted squares, then parity halves the equation three times.' },
    { id: 'd-j2018', title: 'JBMO 2018, Problem 1', ch: 'ch22', problems: ['paper-2018-p1', 'ex:dio-j2018'], expr: 'm^5 - n^5 = 16mn',
      vars: [V('m', 'Z', -40, 40), V('n', 'Z', -40, 40)], ans: '(m,n)=(0,0),\\ (-2,2)', list: [[0, 0], [-2, 2]],
      why: 'Divide by d = gcd(m, n): d³(a⁵ − b⁵) = 16ab with a⁵ − b⁵ coprime to ab, so a⁵ − b⁵ divides 16.' },
    { id: 'd-j2009', title: 'JBMO 2009, Problem 2', ch: 'ch22', problems: ['paper-2009-p2', 'ex:dio-j2009'], expr: '2^a * 3^b + 9 = c^2',
      vars: [V('a', 'N0', 0, 10), V('b', 'N0', 0, 6), V('c', 'N0', 0, 870)], ans: '(a,b,c)=(4,0,5),\\ (0,3,6),\\ (3,2,9),\\ (3,3,15),\\ (4,3,21),\\ (5,4,51)',
      list: [[4, 0, 5], [0, 3, 6], [3, 2, 9], [3, 3, 15], [4, 3, 21], [5, 4, 51]],
      why: '(c − 3)(c + 3) = 2ᵃ3ᵇ: two numbers of the form 2ⁱ3ʲ that differ by 6. With c = 3d it becomes (d − 1)(d + 1) = 2ᵃ3ᵇ⁻², factors differing by 2.' },
    { id: 'd-j2014', title: 'JBMO 2014, Problem 1', ch: 'ch21', problems: ['paper-2014-p1', 'ex:mod-j2014'], expr: '3p^4 - 5q^4 - 4r^2 = 26',
      vars: [V('p', 'P', 2, 40), V('q', 'P', 2, 40), V('r', 'P', 2, 1400)], ans: '(p,q,r)=(5,3,19)', list: [[5, 3, 19]],
      why: 'Mod 3 forces q = 3 (fourth powers and squares have few residues); then mod 5 forces p = 5, and r = 19 follows.' },
    { id: 'd-j2008', title: 'JBMO 2008, Problem 3', ch: 'ch22', problems: ['paper-2008-p3', 'ex:dio-j2008'], expr: 'p/q - 4/(r + 1) = 1',
      vars: [V('p', 'P', 2, 100), V('q', 'P', 2, 100), V('r', 'P', 2, 100)], ans: '(p,q,r)=(7,3,2),\\ (5,3,5),\\ (3,2,7)', list: [[7, 3, 2], [5, 3, 5], [3, 2, 7]],
      why: 'Clear denominators: (p − q)(r + 1) = 4q. So r + 1 divides 4q, and q is prime: only a few cases.' },
    { id: 'd-j2023', title: 'JBMO 2023, Problem 1', ch: 'ch21', problems: ['paper-2023-p1', 'ex:mod-j2023'], expr: 'ispow(a! + b, 5) and ispow(b! + a, 5)',
      vars: [V('a', 'N', 1, 18), V('b', 'N', 1, 18)], ans: '(a,b)=(1,4),\\ (4,1),\\ (5,5)', list: [[1, 4], [4, 1], [5, 5]],
      why: 'If b ≥ 5 then 5 | b!, so 5 | a, and then 5 | b. Both terms of b! + a = 5ⁿ are smaller than 5ⁿ, so they carry the same power of 5: compare v₅.' },
    { id: 'd-j2022', title: 'JBMO 2022, Problem 3', ch: 'ch22', problems: ['paper-2022-p3', 'ex:dio-j2022'], expr: 'p^a = 1 + 5q^b',
      vars: [V('p', 'P', 2, 30), V('q', 'P', 2, 30), V('a', 'N', 2, 10), V('b', 'N', 1, 10)], ans: '(p,q,a,b)=(2,3,4,1),\\ (3,2,4,4)', list: [[2, 3, 4, 1], [3, 2, 4, 4]],
      why: 'Parity: if p and q are both odd the two sides differ in parity, so one of them is 2. Then factor pᵃ − 1 (or 2ᵃ − 1).' },
    { id: 'd-j1998', title: 'JBMO 1998, Problem 3', ch: 'ch22', problems: ['paper-1998-p3', 'ex:dio-j1998b'], expr: 'x^y = y^(x - y)',
      vars: [V('x', 'N', 1, 12), V('y', 'N', 1, 12)], ans: '(x,y)=(1,1),\\ (8,2),\\ (9,3)', list: [[1, 1], [8, 2], [9, 3]],
      why: 'If x ≤ y the right side is at most 1. For x > y write x = ga, y = gb with gcd(a, b) = 1 and compare prime exponents.' },
    { id: 'd-j2000', title: 'JBMO 2000, Problem 2', ch: 'ch22', problems: ['paper-2000-p2', 'ex:dio-j2000'], expr: 'issq(n^2 + 3^n)',
      vars: [V('n', 'N', 1, 33)], ans: 'n=1\\text{ and }n=3', list: [[1], [3]],
      why: '3ⁿ = (m − n)(m + n): both factors are powers of 3, and their difference 2n is tiny compared with 3ⁿ.' },
    { id: 'd-j2010', title: 'JBMO 2010, Problem 2', ch: 'ch22', problems: ['paper-2010-p2', 'ex:dio-j2010'], expr: 'issq(n * 2^(n + 1) + 1)',
      vars: [V('n', 'N', 1, 45)], ans: 'n=3', list: [[3]],
      why: 'The square is odd: n·2ⁿ⁺¹ + 1 = (2t + 1)² gives t(t + 1) = n·2ⁿ⁻¹, and the whole power of 2 sits in one of the coprime factors t, t + 1.' },
    { id: 'd-sl17n3', title: 'JBMO Shortlist 2017, N3', ch: 'ch21', problems: ['ex:mod-sl17n3'], expr: 'issq(2^x + 3^y)',
      vars: [V('x', 'N', 1, 50), V('y', 'N', 1, 33)], ans: '(x,y)=(4,2)', list: [[4, 2]],
      why: 'Mod 3 forces x even; then 3ʸ = (s − 2ᵏ)(s + 2ᵏ), two powers of 3 whose difference 2ᵏ⁺¹ is not divisible by 3.' },
    { id: 'd-sl19n6', title: 'JBMO Shortlist 2019, N6', ch: 'ch21', problems: ['ex:mod-sl19n6'], expr: 'a! + 5^b = 7^c',
      vars: [V('a', 'N0', 0, 18), V('b', 'N0', 0, 22), V('c', 'N0', 0, 18)], ans: '(a,b,c)=(2,1,1),\\ (3,0,1),\\ (4,2,2)', list: [[2, 1, 1], [3, 0, 1], [4, 2, 2]],
      why: 'For a ≥ 7, a! vanishes mod 7; parity and residues mod 3 and 8 pin down b and c, and when both are even the equation is a difference of squares equal to a!.' },
    { id: 'd-dio3', title: '1/x + 1/y = 1/7', ch: 'ch22', problems: ['pr:dio3'], expr: '1/x + 1/y = 1/7',
      vars: [V('x', 'N', 1, 100), V('y', 'N', 1, 100)], ans: '(x,y)=(8,56),\\ (14,14),\\ (56,8)', list: [[8, 56], [14, 14], [56, 8]],
      why: 'Clear denominators: 7x + 7y = xy, that is (x − 7)(y − 7) = 49 (Simon’s trick).' },
    { id: 'd-dio10', title: 'xyz = 2(x + y + z)', ch: 'ch22', problems: ['pr:dio10'], expr: 'xyz = 2(x + y + z), x <= y, y <= z',
      vars: [V('x', 'N', 1, 30), V('y', 'N', 1, 30), V('z', 'N', 1, 30)], ans: '(1,3,8),\\ (1,4,5),\\ (2,2,4)', list: [[1, 3, 8], [1, 4, 5], [2, 2, 4]],
      why: 'Bound first: with x ≤ y ≤ z, xyz = 2(x + y + z) ≤ 6z, so xy ≤ 6: a short list of pairs, each linear in z.' },
    { id: 'd-sl14n3', title: 'JBMO Shortlist 2014, N3', ch: 'ch22', problems: ['ex:dio-sl14n3'], expr: 'x^2 = y^2(x + y^4 + 2y^2)',
      vars: [V('x', 'Z', -1200, 1200), V('y', 'Z', -10, 10)], ans: '(x,y)=(0,0),\\ (12,\\pm2),\\ (-8,\\pm2)', list: [[0, 0], [12, 2], [12, -2], [-8, 2], [-8, -2]],
      why: 'For fixed y it is a quadratic in x; its discriminant must be a square, which gives 4y² + 9 = t²: a difference of squares equal to 9.' },
    { id: 'd-j2024', title: 'JBMO 2024, Problem 3', ch: 'ch23', problems: ['paper-2024-p3', 'ex:val-j2024'], expr: '2020^x + 2^y = 2024^z',
      vars: [V('x', 'N', 1, 4), V('y', 'N', 1, 50), V('z', 'N', 1, 4)], ans: '(x,y,z)=(1,2,1)', list: [[1, 2, 1]],
      why: 'Look at the prime 2: the terms have v₂ equal to 2x, y and 3z, and in a sum the smaller valuation wins unless the two are equal.' },
  ];

  /* ================================================================
     1. modular clock
     ================================================================ */
  function mountClock(box, life, set) {
    const s = Object.assign({ mode: 'pow', n: 13, a: 2 }, set || {});
    let step = 0, prog = 1, sel = -1, playT = 0, raf = 0;
    box.innerHTML = `
      <div class="nt-grid">
        <div class="card nt-clock">
          <div class="row-between">${JB.ui.seg('nt-cm', [{ value: 'mult', label: 'x ↦ a·x' }, { value: 'pow', label: 'powers aᵏ' }, { value: 'add', label: 'x ↦ x + a' }], s.mode)}</div>
          <div class="nt-cv"><canvas tabindex="0" aria-label="Modular clock. Tap a residue to see its inverse."></canvas></div>
          <label class="ia-sl"><span class="ia-sl-n">${tex('n')}</span><input type="range" class="nt-n" min="2" max="60" step="1" value="${s.n}" aria-label="modulus n"><output class="ia-num"></output></label>
          <label class="ia-sl"><span class="ia-sl-n">${tex('a')}</span><input type="range" class="nt-a" min="0" max="${s.n - 1}" step="1" value="${s.a}" aria-label="a"><output class="ia-num"></output></label>
          <div class="row nt-steprow"><button class="btn btn-sm nt-step" type="button">${JB.icon('next')} Step</button><button class="btn btn-sm nt-play" type="button">${JB.icon('play')} Play</button><button class="btn btn-sm btn-ghost nt-reset" type="button">${JB.icon('refresh')} Reset</button></div>
        </div>
        <div class="card nt-side">
          <div class="nt-info" role="status"></div>
          <div class="nt-seq"></div>
          <div class="nt-pred"></div>
          <div class="nt-sel muted small"></div>
        </div>
      </div>`;
    const $ = (q) => box.querySelector(q);
    const cv = $('canvas');
    let W = 320, ctx, pal = palette();
    const unit = (x) => gcd(x, s.n) === 1;
    const powSeq = () => { const seq = [1 % s.n]; const seen = new Map([[seq[0], 0]]); for (let k = 1; k <= 2 * s.n + 2; k++) { const v = (seq[k - 1] * s.a) % s.n; if (seen.has(v)) { seq.push(v); return { seq, start: seen.get(v) }; } seen.set(v, k); seq.push(v); } return { seq, start: 0 }; };
    const target = (x) => (s.mode === 'mult' ? (s.a * x) % s.n : (x + s.a) % s.n);
    function cycles() {
      const seen = new Uint8Array(s.n), cyc = [];
      for (let x = 0; x < s.n; x++) { if (seen[x]) continue; const c = []; let y = x; while (!seen[y]) { seen[y] = 1; c.push(y); y = target(y); } if (y === x) cyc.push(c); else cyc.push(null); }
      return cyc;
    }
    const pos = (i, R, c) => { const t = -Math.PI / 2 + (2 * Math.PI * i) / s.n; return [c + R * Math.cos(t), c + R * Math.sin(t)]; };
    function resize() { const w = Math.floor($('.nt-cv').clientWidth) || 320; W = Math.max(240, Math.min(w, 460)); ctx = setupCanvas(cv, W, W); pal = palette(); draw(); }
    const COLS = ['accent', 'warm', 'good', 'bad', 'topic-G', 'ink-2'];
    function arrow(x1, y1, x2, y2, t, col, w) {
      const xe = x1 + (x2 - x1) * t, ye = y1 + (y2 - y1) * t;
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(xe, ye); ctx.stroke();
      if (t > 0.98) { const a = Math.atan2(y2 - y1, x2 - x1), L = 7; const bx = x2 - Math.cos(a) * 7, by = y2 - Math.sin(a) * 7; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - L * Math.cos(a - 0.4), by - L * Math.sin(a - 0.4)); ctx.lineTo(bx - L * Math.cos(a + 0.4), by - L * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill(); }
    }
    function draw() {
      if (!ctx) return;
      const c = W / 2, R = W / 2 - (s.n <= 40 ? 30 : 18);
      ctx.clearRect(0, 0, W, W);
      ctx.strokeStyle = pal.css('line'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(c, c, R, 0, 7); ctx.stroke();
      const pr = JB.reducedMotion() ? 1 : prog;
      if (s.mode === 'pow') {
        const { seq } = powSeq();
        const upto = Math.min(step, seq.length - 1);
        for (let k = 0; k < upto; k++) {
          const [x1, y1] = pos(seq[k], R, c), [x2, y2] = pos(seq[k + 1], R, c);
          const last = k === upto - 1;
          if (seq[k] === seq[k + 1]) { ctx.strokeStyle = pal.css('accent'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x1 + (x1 - c) * 0.08, y1 + (y1 - c) * 0.08, 8, 0, 7); ctx.stroke(); continue; }
          arrow(x1, y1, x2, y2, last ? pr : 1, pal.css(last ? 'warm' : 'accent', last ? 1 : 0.75), last ? 3 : 2);
        }
        if (upto > 0 && pr < 1) { const [x1, y1] = pos(seq[upto - 1], R, c), [x2, y2] = pos(seq[upto], R, c); ctx.beginPath(); ctx.arc(x1 + (x2 - x1) * pr, y1 + (y2 - y1) * pr, 6, 0, 7); ctx.fillStyle = pal.css('warm'); ctx.fill(); }
      } else {
        const cyc = cycles(), colOf = new Array(s.n).fill(-1);
        let ci = 0; cyc.forEach((cy) => { if (cy && cy.length > 1) { cy.forEach((x) => { colOf[x] = ci % COLS.length; }); ci++; } });
        for (let x = 0; x < s.n; x++) {
          const y = target(x);
          const [x1, y1] = pos(x, R, c), [x2, y2] = pos(y, R, c);
          const col = colOf[x] >= 0 ? pal.css(COLS[colOf[x]], 0.85) : pal.css('muted', 0.55);
          if (x === y) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x1 + (x1 - c) * 0.08, y1 + (y1 - c) * 0.08, 7, 0, 7); ctx.stroke(); continue; }
          arrow(x1, y1, x2, y2, pr, col, s.n > 36 ? 1.3 : 2);
        }
      }
      const r0 = s.n <= 24 ? 7 : s.n <= 40 ? 5.5 : 4;
      const inv = sel >= 0 && unit(sel) ? (() => { for (let y = 1; y < s.n; y++) if ((sel * y) % s.n === 1 % s.n) return y; return -1; })() : -1;
      ctx.font = '600 ' + (s.n <= 24 ? 13 : 11) + 'px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let x = 0; x < s.n; x++) {
        const [px, py] = pos(x, R, c);
        ctx.beginPath(); ctx.arc(px, py, r0, 0, 7);
        ctx.fillStyle = unit(x) ? pal.css('accent') : pal.css('surface'); ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = unit(x) ? pal.css('accent') : pal.css('faint'); ctx.stroke();
        if (x === sel || x === inv) { ctx.beginPath(); ctx.arc(px, py, r0 + 5, 0, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = pal.css('warm'); if (x === inv && x !== sel) ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]); }
        if (s.n <= 40) { const [lx, ly] = pos(x, R + (s.n <= 24 ? 18 : 15), c); ctx.fillStyle = pal.css(x === sel ? 'ink' : 'muted'); ctx.fillText(String(x), lx, ly); }
      }
      ctx.textBaseline = 'alphabetic';
    }
    function animate() {
      cancelAnimationFrame(raf);
      if (JB.reducedMotion()) { prog = 1; draw(); return; }
      const t0 = performance.now(), T = s.mode === 'pow' ? 380 : 650;
      const f = (t) => { if (!box.isConnected) return; prog = Math.min(1, (t - t0) / T); prog = 1 - Math.pow(1 - prog, 3); draw(); if (prog < 1) raf = requestAnimationFrame(f); };
      raf = requestAnimationFrame(f);
    }
    life.add(() => { cancelAnimationFrame(raf); clearInterval(playT); });
    function info() {
      const el = $('.nt-info'), seqEl = $('.nt-seq');
      const u = unit(s.a), g = gcd(s.a, s.n);
      if (s.mode === 'pow') {
        const { seq, start } = powSeq(), per = seq.length - 1 - start;
        const shown = seq.slice(0, Math.min(step + 1, seq.length));
        seqEl.innerHTML = `<div class="nt-chips">${shown.map((v, k) => `<span class="nt-pw ${k === shown.length - 1 ? 'on' : ''}"><small>${esc(String(s.a))}${sup(k)}</small>${v}</span>`).join('')}${step < seq.length - 1 ? '<span class="nt-pw muted">…</span>' : ''}</div>`;
        if (step >= seq.length - 1) {
          el.innerHTML = u ? `<p><b>Order of ${s.a} mod ${s.n}: ${per}.</b> It divides ${tex('\\varphi(' + s.n + ')=' + phi(s.n))}${per === phi(s.n) ? `, and equals it: ${s.a} is a <i>primitive root</i> mod ${s.n}` : ''}. So ${tex(s.a + '^{k}')} depends only on ${tex('k \\bmod ' + per)}.</p>`
            : `<p><b>${s.a} is not coprime to ${s.n}</b> (gcd ${g}), so its powers never return to 1. ${start > 0 ? `After ${start} step${start > 1 ? 's' : ''} they repeat with period ${per}.` : `They repeat with period ${per}.`}</p>`;
        } else el.innerHTML = `<p class="muted">Step through ${tex(s.a + '^0,\\ ' + s.a + '^1,\\ ' + s.a + '^2,\\dots')} mod ${s.n}. ${u ? 'Units (filled dots) only ever land on units.' : ''}</p>`;
      } else if (s.mode === 'mult') {
        seqEl.innerHTML = '';
        if (u) {
          const cyc = cycles().filter(Boolean).filter((c) => c.length > 1);
          let inv = 1; for (let y = 1; y < s.n; y++) if ((s.a * y) % s.n === 1 % s.n) { inv = y; break; }
          el.innerHTML = `<p><b>${s.a} is a unit mod ${s.n}</b> (gcd 1): ${tex('x\\mapsto ' + s.a + 'x')} permutes the residues, with inverse ${tex('x\\mapsto ' + inv + 'x')} because ${tex(s.a + '\\cdot' + inv + '\\equiv1')}.</p><p class="small muted">Cycles: ${cyc.length ? cyc.slice(0, 12).map((c) => '(' + c.join(' ') + ')').join(' ') + (cyc.length > 12 ? ' …' : '') : 'every residue is fixed'}</p>`;
        } else {
          const img = [...new Set(Array.from({ length: s.n }, (_, x) => (s.a * x) % s.n))].sort((p, q) => p - q);
          el.innerHTML = `<p><b>gcd(${s.a}, ${s.n}) = ${g} > 1</b>: ${tex('x\\mapsto ' + s.a + 'x')} is not one-to-one. It only hits the multiples of ${g}: {${img.slice(0, 20).join(', ')}${img.length > 20 ? ', …' : ''}}, so ${s.a} has no inverse mod ${s.n}.</p>`;
        }
      } else {
        seqEl.innerHTML = '';
        el.innerHTML = `<p>${tex('x\\mapsto x+' + s.a)} splits the clock into ${tex('\\gcd(' + s.a + ',' + s.n + ')=' + g)} cycle${g > 1 ? 's' : ''} of length ${tex(s.n / g)}. ${g === 1 ? 'One cycle visits every residue: that is why a·x + b runs through everything when gcd(a, n) = 1.' : ''}</p>`;
      }
      JB.typeset(box, { eager: true });
    }
    function predict() {
      const el = $('.nt-pred');
      if (s.mode !== 'pow' || s.a === 0 || s.n < 3) { el.innerHTML = ''; return; }
      const u = unit(s.a);
      let q, opts, correct;
      if (u) { const { seq, start } = powSeq(); const ord = seq.length - 1 - start; opts = divisors(phi(s.n)).slice(0, 10); correct = opts.indexOf(ord); q = `Predict the order of ${s.a} mod ${s.n} before stepping. (It divides ${tex('\\varphi(' + s.n + ')=' + phi(s.n))}.)`; opts = opts.map(String); }
      else { q = `${s.a} shares a factor with ${s.n}. Will its powers ever come back to 1?`; opts = ['Yes', 'No']; correct = 1; }
      el.innerHTML = `<div class="ia-q"><b>Predict.</b> ${q}</div><div class="chips">${opts.map((o, i) => `<button type="button" class="chip" data-i="${i}">${esc(o)}</button>`).join('')}</div><div class="small nt-pres" role="status"></div>`;
      el.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
        el.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b));
        const ok = +b.dataset.i === correct;
        el.querySelector('.nt-pres').innerHTML = ok ? '<b style="color:var(--good)">Right.</b> Now step through and watch it happen.' : `<b style="color:var(--bad)">Not quite.</b> Step through to see: the answer is ${esc(opts[correct])}.`;
        if (ok) JB.fx.good();
      }));
      JB.typeset(el, { eager: true });
    }
    function sync() {
      $('.nt-n').nextElementSibling.textContent = s.n; const ai = $('.nt-a'); ai.max = s.n - 1; if (s.a > s.n - 1) s.a = s.n - 1; ai.value = s.a; ai.nextElementSibling.textContent = s.a;
      box.querySelector('.nt-steprow').style.visibility = s.mode === 'pow' ? 'visible' : 'hidden';
    }
    function full() { step = s.mode === 'pow' ? 0 : 1; sel = -1; $('.nt-sel').textContent = 'Tap a residue on the clock to see its inverse.'; sync(); info(); predict(); prog = 0; animate(); saveNT({ clock: { mode: s.mode, n: s.n, a: s.a } }); }
    function doStep() { if (s.mode !== 'pow') return; const { seq } = powSeq(); if (step < seq.length - 1) { step++; info(); animate(); JB.fx.tap(); } else { clearInterval(playT); playT = 0; $('.nt-play').innerHTML = JB.icon('play') + ' Play'; } }
    JB.ui.bindSeg(box, 'nt-cm', (v) => { s.mode = v; clearInterval(playT); playT = 0; full(); });
    $('.nt-n').addEventListener('input', (e) => { s.n = +e.target.value; full(); });
    $('.nt-a').addEventListener('input', (e) => { s.a = +e.target.value; full(); });
    $('.nt-step').addEventListener('click', doStep);
    $('.nt-reset').addEventListener('click', () => { clearInterval(playT); playT = 0; $('.nt-play').innerHTML = JB.icon('play') + ' Play'; step = 0; info(); prog = 1; draw(); });
    $('.nt-play').addEventListener('click', () => {
      if (playT) { clearInterval(playT); playT = 0; $('.nt-play').innerHTML = JB.icon('play') + ' Play'; return; }
      const { seq } = powSeq(); if (step >= seq.length - 1) step = 0;
      $('.nt-play').innerHTML = JB.icon('pause') + ' Pause'; doStep(); playT = setInterval(doStep, JB.reducedMotion() ? 300 : 700);
    });
    cv.addEventListener('pointerdown', (e) => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left - W / 2, y = e.clientY - r.top - W / 2;
      let t = Math.atan2(y, x) + Math.PI / 2; if (t < 0) t += 2 * Math.PI;
      sel = Math.round((t / (2 * Math.PI)) * s.n) % s.n; showSel();
    });
    cv.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') sel = (sel + 1) % s.n; else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') sel = (sel - 1 + s.n) % s.n; else return; e.preventDefault(); showSel(); });
    function showSel() {
      const el = $('.nt-sel');
      if (unit(sel)) { let inv = 0; for (let y = 1; y < s.n; y++) if ((sel * y) % s.n === 1 % s.n) { inv = y; break; } el.innerHTML = `${tex(String(sel))} is a unit mod ${s.n}; its inverse is ${tex(String(inv))}, since ${tex(sel + '\\cdot' + inv + '=' + sel * inv + '\\equiv1\\pmod{' + s.n + '}')}.`; }
      else el.innerHTML = `${tex(String(sel))} is not a unit mod ${s.n}: ${tex('\\gcd(' + sel + ',' + s.n + ')=' + gcd(sel, s.n))}, so no ${tex('y')} has ${tex(sel + 'y\\equiv1')}.`;
      JB.typeset(el, { eager: true }); draw();
    }
    onResize($('.nt-cv'), resize, life);
    life.add(JB.on('profile', () => { if (box.isConnected) { pal = palette(); draw(); } }));
    resize(); full();
    return { step: doStep };
  }

  /* ================================================================
     2. residues: power tables, operation tables, modulus killer
     ================================================================ */
  function polyCheck(ast) {
    let bad = null;
    const ok = (n) => {
      switch (n.t) {
        case 'num': if (!Number.isInteger(n.v)) bad = 'only integer coefficients'; return;
        case 'var': return;
        case 'par': case 'neg': ok(n.a); return;
        case 'bin':
          if (n.op === '/' || n.op === '%') { bad = 'no division'; return; }
          if (n.op === '^') { if (n.b.t !== 'num' || !Number.isInteger(n.b.v) || n.b.v < 0) { bad = 'exponents must be fixed whole numbers'; return; } ok(n.a); return; }
          ok(n.a); ok(n.b); return;
        default: bad = 'only +, −, × and fixed powers';
      }
    };
    if (ast.t !== 'cmp' || ast.op !== '=') throw new Error('Type an equation with “=”, for example x^2 + y^2 = 4z + 3.');
    ok(ast.a); ok(ast.b);
    if (bad) throw new Error('This helper works with polynomial equations: ' + bad + '.');
  }
  function compileMod(n) {
    switch (n.t) {
      case 'num': { const v = n.v; return (x, m) => mod(v, m); }
      case 'var': { const i = n.i; return (x) => x[i]; }
      case 'par': return compileMod(n.a);
      case 'neg': { const a = compileMod(n.a); return (x, m) => (m - a(x, m)) % m; }
      case 'bin': {
        const a = compileMod(n.a);
        if (n.op === '^') { const e = n.b.v; return (x, m) => { let r = 1 % m; const b = a(x, m); for (let k = 0; k < e; k++) r = (r * b) % m; return r; }; }
        const b = compileMod(n.b);
        if (n.op === '+') return (x, m) => (a(x, m) + b(x, m)) % m;
        if (n.op === '-') return (x, m) => (a(x, m) - b(x, m) + m) % m;
        return (x, m) => (a(x, m) * b(x, m)) % m;
      }
    }
    throw new Error('Cannot reduce this expression.');
  }
  function varsOf(n) { const s = new Set(); JB.expr.walk(n, (k) => { if (k.t === 'var') s.add(k.i); }); return s; }
  function exponentsOf(n) { const s = new Set(); JB.expr.walk(n, (k) => { if (k.t === 'bin' && k.op === '^' && k.b.t === 'num') s.add(k.b.v); }); return [...s].filter((e) => e > 1).sort((a, b) => a - b); }
  /* analyse an equation modulo 2..maxM; returns killers with proof data */
  function killScan(src) {
    const r = JB.expr.parse(src, null);
    polyCheck(r.ast);
    const k = r.vars.length;
    if (!k) throw new Error('Use at least one variable.');
    if (k > 5) throw new Error('At most five variables.');
    const maxM = k <= 3 ? 40 : k === 4 ? 24 : 12;
    const L = compileMod(r.ast.a), R = compileMod(r.ast.b);
    const sepL = varsOf(r.ast.a), sepR = varsOf(r.ast.b), separate = [...sepL].every((i) => !sepR.has(i));
    return { vars: r.vars, ast: r.ast, k, maxM, L, R, separate, exps: exponentsOf(r.ast),
      test(m) {
        const x = new Array(k).fill(0), Ls = new Set(), Rs = new Set(), Ds = new Set();
        let ok = false;
        for (;;) {
          const l = L(x, m), rr = R(x, m);
          if (l === rr) ok = true;
          if (separate) { Ls.add(l); Rs.add(rr); } else Ds.add((l - rr + m) % m);
          let i = k - 1; while (i >= 0 && ++x[i] === m) { x[i] = 0; i--; } if (i < 0) break;
        }
        return { m, ok, Ls, Rs, Ds };
      } };
  }

  function mountResidues(box, life, set) {
    const s = Object.assign({ k: 2, m: 8, op: 'mul', om: 9, kill: 'x^2 - y^2 = 2026' }, set || {});
    const QUICK = [[2, 3], [2, 4], [2, 5], [2, 7], [2, 8], [2, 9], [2, 16], [3, 7], [3, 9], [4, 5], [4, 16]];
    box.innerHTML = `
      <div class="nt-stack">
        <section class="card">
          <h3 class="ia-h">Power residues</h3>
          <p class="muted small">Which remainders can ${tex('x^k')} leave mod ${tex('m')}? The cheat-sheet lists, computed. Equations die when the two sides have no residue in common.</p>
          <div class="chips nt-quick">${QUICK.map(([k, m]) => `<button type="button" class="chip" data-k="${k}" data-m="${m}">${tex('x^{' + k + '}\\bmod ' + m)}</button>`).join('')}</div>
          <div class="row nt-km"><label class="row"><span class="label">${tex('k')}</span><input type="number" class="nt-k" min="1" max="12" value="${s.k}" aria-label="exponent k"></label><label class="row"><span class="label">${tex('m')}</span><input type="number" class="nt-m" min="2" max="60" value="${s.m}" aria-label="modulus m"></label></div>
          <div class="nt-ptab"></div>
          <div class="nt-psum"></div>
        </section>
        <section class="card">
          <div class="row-between"><h3 class="ia-h">Operation tables</h3>${JB.ui.seg('nt-op', [{ value: 'add', label: 'addition' }, { value: 'mul', label: 'multiplication' }], s.op)}</div>
          <div class="row nt-km"><label class="row"><span class="label">${tex('m')}</span><input type="number" class="nt-om" min="2" max="24" value="${s.om}" aria-label="modulus for the table"></label><span class="muted small nt-ohint"></span></div>
          <div class="nt-otab scroll"></div>
          <div class="nt-ocell muted small" role="status"></div>
        </section>
        <section class="card nt-kill">
          <h3 class="ia-h">Which modulus kills this equation?</h3>
          <p class="muted small">Type a polynomial equation in integer unknowns. The lab tries every modulus ${tex('m=2,\\dots,40')} and every residue of every variable; a modulus with no solution proves there are no integer solutions at all.</p>
          <div class="field"><label for="nt-kin">Equation</label><input id="nt-kin" type="text" spellcheck="false" autocomplete="off" value="${esc(s.kill)}"></div>
          <div class="nt-kread small muted"></div>
          <div class="ia-q"><b>Predict.</b> Which modulus would you try first? ${['2', '3', '4', '5', '7', '8', '9'].map((m) => `<button type="button" class="chip nt-kp" data-m="${m}">${m}</button>`).join('')}</div>
          <div class="row"><button type="button" class="btn btn-primary nt-krun">${JB.icon('search')} Try moduli</button><div class="bar nt-kbar" style="flex:1;min-width:120px"><i style="width:0"></i></div></div>
          <div class="chips nt-kex">${['x^2 - y^2 = 2026', 'x^2 + y^2 = 4z + 3', 'x^2 + y^2 + z^2 = 8w + 7', 'x^3 + y^3 + z^3 = 9w + 4', 'x^2 = 5y^2 + 2', 'y^2 = x^3 + 7', 'x^2 + y^2 = 7z^2'].map((e) => `<button type="button" class="chip" data-e="${esc(e)}">${tex(JB.expr ? JB.expr.toTeX(e) : e)}</button>`).join('')}</div>
          <div class="nt-kres" role="status"></div>
        </section>
      </div>`;
    const $ = (q) => box.querySelector(q);
    function ptab() {
      const k = JB.clamp(Math.round(+$('.nt-k').value || 2), 1, 12), m = JB.clamp(Math.round(+$('.nt-m').value || 8), 2, 60);
      s.k = k; s.m = m;
      const vals = []; for (let x = 0; x < m; x++) { let r = 1 % m; for (let i = 0; i < k; i++) r = (r * x) % m; vals.push(r); }
      const set = [...new Set(vals)].sort((a, b) => a - b);
      $('.nt-ptab').innerHTML = `<div class="nt-ptw scroll"><table class="nt-pt"><tr><th scope="row">${tex('x')}</th>${vals.map((v, x) => `<td>${x}</td>`).join('')}</tr><tr><th scope="row">${tex('x^{' + k + '}')}</th>${vals.map((v) => `<td class="nt-hit" style="--h:${set.indexOf(v) / Math.max(1, set.length - 1)}">${v}</td>`).join('')}</tr></table></div>`;
      const missing = []; for (let r = 0; r < m; r++) if (!set.includes(r)) missing.push(r);
      $('.nt-psum').innerHTML = `<p>${tex('x^{' + k + '}\\bmod ' + m + '\\in\\{' + set.join(',') + '\\}')} <span class="muted small">(${set.length} of ${m} residues)</span></p>${missing.length ? `<p class="small muted">Never: ${missing.slice(0, 30).join(', ')}${missing.length > 30 ? ', …' : ''}. ${k === 2 && isPrimeN(m) && m > 2 ? `For an odd prime there are ${tex('\\frac{p+1}2=' + (m + 1) / 2)} square residues (counting 0), a quick check from Chapter 21.` : ''}</p>` : '<p class="small muted">Every residue occurs: this modulus tells you nothing about this power.</p>'}`;
      JB.typeset(box.querySelector('.nt-ptab').parentNode, { eager: true });
    }
    $('.nt-quick').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; $('.nt-k').value = b.dataset.k; $('.nt-m').value = b.dataset.m; box.querySelectorAll('.nt-quick .chip').forEach((c) => c.classList.toggle('on', c === b)); ptab(); });
    $('.nt-k').addEventListener('input', ptab); $('.nt-m').addEventListener('input', ptab);
    function otab() {
      const m = JB.clamp(Math.round(+$('.nt-om').value || 9), 2, 24); s.om = m;
      const f = s.op === 'add' ? (a, b) => (a + b) % m : (a, b) => (a * b) % m;
      let h = `<table class="nt-ot ${s.op}"><tr><th>${s.op === 'add' ? '+' : '×'}</th>${Array.from({ length: m }, (_, b) => `<th>${b}</th>`).join('')}</tr>`;
      for (let a = 0; a < m; a++) {
        const u = gcd(a, m) === 1;
        h += `<tr class="${s.op === 'mul' && !u ? 'nt-nu' : ''}"><th>${a}</th>`;
        for (let b = 0; b < m; b++) { const v = f(a, b); h += `<td data-a="${a}" data-b="${b}" style="--v:${(v / (m - 1)).toFixed(3)}" class="${s.op === 'mul' && v === 1 ? 'nt-one' : ''}${s.op === 'mul' && v === 0 && a && b ? ' nt-zd' : ''}">${v}</td>`; }
        h += '</tr>';
      }
      $('.nt-otab').innerHTML = h + '</table>';
      $('.nt-ohint').textContent = s.op === 'mul' ? 'Outlined 1s pair each unit with its inverse; faded rows are non-units; red 0s are zero divisors.' : 'Each row is the row above shifted by one: adding is rotating the clock.';
    }
    JB.ui.bindSeg(box, 'nt-op', (v) => { s.op = v; otab(); });
    $('.nt-om').addEventListener('input', otab);
    $('.nt-otab').addEventListener('click', (e) => {
      const td = e.target.closest('td[data-a]'); if (!td) return;
      const a = +td.dataset.a, b = +td.dataset.b, m = s.om;
      const el = $('.nt-ocell');
      el.innerHTML = s.op === 'add' ? `${tex(a + '+' + b + '=' + (a + b) + '\\equiv' + ((a + b) % m) + '\\pmod{' + m + '}')}` : `${tex(a + '\\cdot' + b + '=' + a * b + '\\equiv' + ((a * b) % m) + '\\pmod{' + m + '}')}${(a * b) % m === 1 ? ': ' + a + ' and ' + b + ' are inverses.' : (a * b) % m === 0 && a && b ? ': two non-zero residues with product 0, impossible mod a prime.' : ''}`;
      JB.typeset(el, { eager: true });
    });
    /* killer */
    let kTimer = 0; life.add(() => clearTimeout(kTimer));
    let predM = null;
    box.querySelectorAll('.nt-kp').forEach((b) => b.addEventListener('click', () => { predM = +b.dataset.m; box.querySelectorAll('.nt-kp').forEach((c) => c.classList.toggle('on', c === b)); }));
    const kin = $('#nt-kin');
    const kread = () => { if (!JB.expr) return; try { const r = JB.expr.parse(kin.value, null); $('.nt-kread').innerHTML = 'I read: ' + tex(JB.expr.toTeX(r.ast)); JB.typeset($('.nt-kread'), { eager: true }); } catch (e) { $('.nt-kread').textContent = e.message; } };
    kin.addEventListener('input', kread);
    function runKill() {
      clearTimeout(kTimer);
      const out = $('.nt-kres'), bar = $('.nt-kbar i');
      if (!JB.expr) { out.textContent = 'The expression parser did not load.'; return; }
      let sc;
      try { sc = killScan(kin.value); } catch (e) { out.innerHTML = `<p class="ia-err">${esc(e.message)}</p>`; return; }
      const killers = [], results = {};
      let m = 2;
      out.innerHTML = '<p class="muted">Trying moduli…</p>';
      const tick = () => {
        const t0 = performance.now();
        while (m <= sc.maxM && performance.now() - t0 < 14) { const r = sc.test(m); results[m] = r; if (!r.ok) killers.push(m); m++; }
        bar.style.width = (100 * (m - 2)) / (sc.maxM - 1) + '%';
        if (m <= sc.maxM) { kTimer = setTimeout(tick, 0); return; }
        show();
      };
      const show = () => {
        const minimal = killers.filter((k) => !killers.some((j) => j < k && k % j === 0));
        let h = '';
        if (!killers.length) {
          h = `<div class="ia-res-h">No modulus up to ${sc.maxM} rules it out</div><p>For every ${tex('m\\le' + sc.maxM)} some choice of residues satisfies the equation. That does not mean integer solutions exist: ${/y\^2\s*=\s*x\^3\s*\+\s*7/.test(kin.value.replace(/\s/g, ' ')) ? 'y² = x³ + 7 has none, but the proof needs a factorisation (x³ + 8 = (x + 2)(x² − 2x + 4)) and a prime ≡ 3 (mod 4).' : 'try factoring, bounding or descent (for example, if all variables must be divisible by p, divide and repeat).'}</p>`;
        } else {
          const m0 = minimal[0], r = results[m0];
          h = `<div class="ia-res-h good">No solutions modulo ${minimal.join(', ')}</div><p class="small muted">All killing moduli: ${killers.join(', ')} (multiples of a killer kill too).</p>`;
          h += `<p><b>Proof modulo ${m0}.</b> `;
          if (sc.separate) h += `${tex('\\text{LHS}\\bmod ' + m0 + '\\in\\{' + [...r.Ls].sort((a, b) => a - b).join(',') + '\\}')} but ${tex('\\text{RHS}\\bmod ' + m0 + '\\in\\{' + [...r.Rs].sort((a, b) => a - b).join(',') + '\\}')}: no common value.</p>`;
          else h += `${tex('\\text{LHS}-\\text{RHS}\\bmod ' + m0)} only takes the values ${tex('\\{' + [...r.Ds].sort((a, b) => a - b).join(',') + '\\}')}, never 0.</p>`;
          if (sc.exps.length) {
            h += '<div class="scroll"><table class="nt-pt">' + `<tr><th>${tex('x')}</th>${Array.from({ length: m0 }, (_, x) => `<td>${x}</td>`).join('')}</tr>` + sc.exps.map((e) => `<tr><th>${tex('x^{' + e + '}')}</th>${Array.from({ length: m0 }, (_, x) => { let v = 1 % m0; for (let i = 0; i < e; i++) v = (v * x) % m0; return `<td>${v}</td>`; }).join('')}</tr>`).join('') + '</table></div>';
          }
          if (predM) h += `<p class="small">${killers.includes(predM) ? `<b style="color:var(--good)">Your modulus ${predM} works.</b>` : `Your modulus ${predM} does not kill it${minimal.length ? `; ${minimal[0]} does` : ''}. ${sc.exps.includes(2) ? 'For squares, 4 and 8 (and 3, 5) are the usual suspects; for cubes, 7 and 9.' : ''}`}</p>`;
        }
        out.innerHTML = h; JB.typeset(out, { eager: true });
        saveNT({ lastKill: kin.value });
      };
      tick();
    }
    $('.nt-krun').addEventListener('click', runKill);
    kin.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runKill(); } });
    $('.nt-kex').addEventListener('click', (e) => { const b = e.target.closest('[data-e]'); if (!b) return; kin.value = b.dataset.e; kread(); runKill(); });
    ptab(); otab(); kread();
    JB.typeset(box, { eager: true });
    if (set && set.kill) setTimeout(() => { if (box.isConnected) { runKill(); box.querySelector('.nt-kill').scrollIntoView({ block: 'start', behavior: 'auto' }); } }, 60);
  }

  /* ================================================================
     3. primes: animated sieve, gaps, factorisations
     ================================================================ */
  function mountPrimes(box, life) {
    let N = 120, timers = [], comp = null;
    box.innerHTML = `
      <div class="nt-stack">
        <section class="card">
          <div class="row-between"><h3 class="ia-h">Sieve of Eratosthenes</h3><span class="muted small nt-sv-st"></span></div>
          <label class="ia-sl"><span class="ia-sl-n">${tex('N')}</span><input type="range" class="nt-N" min="30" max="1000" step="10" value="${N}" aria-label="N"><output class="ia-num"></output></label>
          <div class="row"><button type="button" class="btn btn-primary nt-sv-go">${JB.icon('play')} Sieve</button><button type="button" class="btn btn-ghost nt-sv-now">Show result</button></div>
          <div class="ia-q nt-sv-pred"><b>Predict.</b> How many primes are there up to <span class="nt-Nv"></span>? <input type="number" class="nt-sv-guess" min="0" aria-label="your guess" style="max-width:110px"></div>
          <div class="nt-sieve" role="grid" aria-label="Numbers up to N"></div>
          <div class="nt-sv-info small" role="status">Tap a number to see its factorisation.</div>
        </section>
        <section class="card nt-sv-stats"></section>
      </div>`;
    const $ = (q) => box.querySelector(q);
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    life.add(clear);
    function grid() {
      clear(); comp = null;
      $('.nt-N').nextElementSibling.textContent = N; $('.nt-Nv').textContent = N;
      $('.nt-sieve').innerHTML = Array.from({ length: N }, (_, i) => `<button type="button" class="nt-c${i === 0 ? ' nt-one' : ''}" data-n="${i + 1}">${i + 1}</button>`).join('');
      $('.nt-sv-st').textContent = ''; $('.nt-sv-stats').innerHTML = '<p class="muted small">Run the sieve to see the statistics.</p>';
    }
    const cell = (n) => $('.nt-sieve').children[n - 1];
    function finish() {
      comp = sieve(N);
      for (let n = 2; n <= N; n++) { const c = cell(n); c.classList.toggle('nt-p', !comp[n]); c.classList.toggle('nt-x', !!comp[n]); c.classList.remove('nt-cur'); }
      const primes = []; for (let n = 2; n <= N; n++) if (!comp[n]) primes.push(n);
      let gmax = 0, gp = 0, twins = 0; const hist = {};
      for (let i = 1; i < primes.length; i++) { const g = primes[i] - primes[i - 1]; hist[g] = (hist[g] || 0) + 1; if (g > gmax) { gmax = g; gp = primes[i - 1]; } if (g === 2) twins++; }
      const guess = +$('.nt-sv-guess').value;
      const hmax = Math.max(...Object.values(hist));
      $('.nt-sv-stats').innerHTML = `<h3 class="ia-h">What the sieve shows</h3>
        <div class="nt-kvs"><div class="stat"><b>${primes.length}</b><span>primes up to ${N}</span></div><div class="stat"><b>${twins}</b><span>twin pairs (gap 2)</span></div><div class="stat"><b>${gmax}</b><span>largest gap: ${gp} → ${gp + gmax}</span></div></div>
        ${$('.nt-sv-guess').value ? `<p class="small">You guessed ${guess}; there are ${primes.length}. ${Math.abs(guess - primes.length) <= Math.max(2, primes.length * 0.1) ? 'Very close.' : `For comparison, ${tex('N/\\ln N\\approx' + Math.round(N / Math.log(N)))}.`}</p>` : ''}
        <div class="nt-hist">${Object.keys(hist).map(Number).sort((a, b) => a - b).map((g) => `<div class="nt-hb"><i style="transform:scaleY(${(hist[g] / hmax).toFixed(3)})"></i><span>${g}</span><small>${hist[g]}</small></div>`).join('')}</div>
        <p class="small muted">Gaps between consecutive primes (count above each). Apart from 2, 3 every gap is even. Gaps grow without bound: ${tex('n!+2,\\dots,n!+n')} are ${tex('n-1')} composites in a row (Practice 20.6).</p>`;
      $('.nt-sv-st').textContent = primes.length + ' primes';
      JB.typeset($('.nt-sv-stats'), { eager: true });
      saveNT({ sieveN: N });
    }
    function run() {
      grid();
      if (JB.reducedMotion()) { finish(); return; }
      const ps = []; for (let p = 2; p * p <= N; p++) if (isPrimeN(p)) ps.push(p);
      let t = 80;
      const per = Math.max(260, Math.min(900, 4000 / ps.length));
      ps.forEach((p) => {
        timers.push(setTimeout(() => { if (!box.isConnected) return; const c = cell(p); c.classList.add('nt-p', 'nt-cur'); $('.nt-sv-st').textContent = 'crossing out multiples of ' + p; }, t));
        const mults = []; for (let q = p * p; q <= N; q += p) mults.push(q);
        const dt = Math.min(14, (per - 60) / Math.max(1, mults.length));
        mults.forEach((q, i) => timers.push(setTimeout(() => { if (box.isConnected) cell(q).classList.add('nt-x'); }, t + 60 + i * dt)));
        timers.push(setTimeout(() => { if (box.isConnected) cell(p).classList.remove('nt-cur'); }, t + per));
        t += per;
      });
      timers.push(setTimeout(() => { if (box.isConnected) finish(); }, t + 100));
    }
    $('.nt-N').addEventListener('input', (e) => { N = +e.target.value; grid(); });
    $('.nt-sv-go').addEventListener('click', run);
    $('.nt-sv-now').addEventListener('click', () => { grid(); finish(); });
    $('.nt-sieve').addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]'); if (!b) return;
      const n = +b.dataset.n, el = $('.nt-sv-info');
      box.querySelectorAll('.nt-sieve .nt-hl').forEach((c) => c.classList.remove('nt-hl'));
      if (n === 1) { el.textContent = '1 is neither prime nor composite.'; return; }
      const f = factor(n);
      f.forEach(([p]) => cell(p).classList.add('nt-hl'));
      el.innerHTML = f.length === 1 && f[0][1] === 1 ? `<b>${n} is prime.</b>${n * n <= N ? ' It crosses out its multiples from ' + n * n + '.' : ' It is never needed for crossing out (since ' + n + '² > ' + N + ').'}` : `<b>${n} = ${factorText(n)}</b>; crossed out by its smallest prime factor ${f[0][0]}. It has ${f.reduce((t, [, e]) => t * (e + 1), 1)} divisors.`;
    });
    grid();
  }

  /* ================================================================
     4. tools: Euclid, Legendre, LTE
     ================================================================ */
  function mountTools(box, life, set) {
    let tool = (set && set.tool) || 'euclid';
    box.innerHTML = `<div class="nt-stack"><div>${JB.ui.seg('nt-tool', [{ value: 'euclid', label: 'gcd · Euclid' }, { value: 'legendre', label: 'vₚ(n!) · Legendre' }, { value: 'lte', label: 'LTE' }], tool)}</div><div class="nt-tool"></div></div>`;
    const host = box.querySelector('.nt-tool');
    let sub = null;
    const show = () => { if (sub) sub(); const fns = []; const L = { add: (f) => fns.push(f) }; sub = () => fns.forEach((f) => f()); life.add(() => sub && sub()); ({ euclid: euclidUI, legendre: legendreUI, lte: lteUI })[tool](host, L); JB.typeset(host, { eager: true }); };
    JB.ui.bindSeg(box, 'nt-tool', (v) => { tool = v; show(); });
    show();
  }
  function euclidUI(host, life) {
    host.innerHTML = `
      <div class="nt-grid">
        <section class="card">
          <h3 class="ia-h">Euclid’s algorithm</h3>
          <p class="muted small">${tex('\\gcd(a,b)=\\gcd(b,\\,a\\bmod b)')}. Geometrically: cut the largest possible squares from an ${tex('a\\times b')} rectangle; the last square’s side is the gcd.</p>
          <div class="row nt-km"><label class="row"><span class="label">${tex('a')}</span><input type="number" class="nt-ea" value="1071" min="1" aria-label="a"></label><label class="row"><span class="label">${tex('b')}</span><input type="number" class="nt-eb" value="462" min="1" aria-label="b"></label></div>
          <div class="row"><button type="button" class="btn btn-primary btn-sm nt-enext">${JB.icon('next')} Next step</button><button type="button" class="btn btn-sm nt-eall">All steps</button><button type="button" class="btn btn-ghost btn-sm nt-ereset">${JB.icon('refresh')} Reset</button></div>
          <div class="nt-ecv"><canvas aria-label="Rectangle cut into squares"></canvas></div>
        </section>
        <section class="card">
          <div class="nt-esteps"></div>
          <div class="nt-eout" role="status"></div>
          <div class="chips nt-eex"><button class="chip" data-ab="1071,462" type="button">1071, 462</button><button class="chip" data-ab="89,55" type="button">89, 55 (Fibonacci)</button><button class="chip" data-ab="2026,1000" type="button">2026, 1000</button><button class="chip" data-ab="17,5" type="button">17, 5</button></div>
          <p class="small muted">Try ${tex('\\gcd(3n+2,\\,5n+1)')} for a few ${tex('n')} (Practice 20.2): the possible values are the divisors of a fixed number. Why?</p>
        </section>
      </div>`;
    const $ = (q) => host.querySelector(q);
    let steps = [], shown = 0, a0, b0, ctx, W = 320, H = 200, pal = palette();
    function compute() {
      a0 = Math.max(1, Math.min(1e12, Math.floor(+$('.nt-ea').value || 1))); b0 = Math.max(1, Math.min(1e12, Math.floor(+$('.nt-eb').value || 1)));
      steps = []; let a = Math.max(a0, b0), b = Math.min(a0, b0);
      while (b) { const q = Math.floor(a / b), r = a % b; steps.push({ a, b, q, r }); a = b; b = r; }
      shown = 0; render();
    }
    function bezout() { let [or, r] = [Math.max(a0, b0), Math.min(a0, b0)], [os, s1] = [1, 0], [ot, t] = [0, 1]; while (r) { const q = Math.floor(or / r); [or, r] = [r, or - q * r]; [os, s1] = [s1, os - q * s1]; [ot, t] = [t, ot - q * t]; } return { g: or, x: os, y: ot, A: Math.max(a0, b0), B: Math.min(a0, b0) }; }
    function render() {
      $('.nt-esteps').innerHTML = `<table class="nt-et">${steps.map((s, i) => `<tr class="${i < shown ? 'on' : ''} ${i === shown - 1 ? 'cur' : ''}"><td>${tex(nf(s.a) + '=' + s.q + '\\cdot' + nf(s.b) + '+' + nf(s.r))}</td></tr>`).join('')}</table>`;
      const done = shown >= steps.length;
      if (done) { const z = bezout(); $('.nt-eout').innerHTML = `<p><b>${tex('\\gcd(' + a0 + ',' + b0 + ')=' + z.g)}</b> after ${steps.length} step${steps.length > 1 ? 's' : ''}; ${tex('\\operatorname{lcm}=' + nf((a0 / z.g) * b0))}.</p><p class="small">Running the steps backwards (Bézout): ${tex(z.g + '=' + nf(z.A) + '\\cdot(' + z.x + ')+' + nf(z.B) + '\\cdot(' + z.y + ')')}.</p>`; }
      else $('.nt-eout').innerHTML = `<p class="muted small">${shown ? 'Remainder ' + nf(steps[shown - 1].r) + ' becomes the new divisor.' : 'Press Next step.'}</p>`;
      JB.typeset(host, { eager: true });
      draw();
    }
    function draw() {
      const w = Math.floor($('.nt-ecv').clientWidth) || 320; W = Math.max(240, Math.min(w, 560));
      const A = Math.max(a0, b0), B = Math.min(a0, b0), k = (W - 2) / A; H = Math.max(40, Math.min(360, B * k + 2));
      const kk = Math.min(k, (H - 2) / B);
      ctx = setupCanvas($('.nt-ecv canvas'), W, H); pal = palette();
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = pal.css('ink'); ctx.lineWidth = 1.5; ctx.strokeRect(1, 1, A * kk, B * kk);
      let x = 0, y = 0, w0 = A, h0 = B, horiz = true;
      const cols = ['accent', 'warm', 'good', 'topic-G'];
      for (let i = 0; i < Math.min(shown, steps.length); i++) {
        const st = steps[i], side = st.b;
        for (let j = 0; j < Math.min(st.q, 400); j++) {
          const sx = horiz ? x + j * side : x, sy = horiz ? y : y + j * side;
          ctx.fillStyle = pal.css(cols[i % cols.length], i === shown - 1 ? 0.55 : 0.28); ctx.fillRect(1 + sx * kk, 1 + sy * kk, side * kk, side * kk);
          if (side * kk > 2.5) { ctx.strokeStyle = pal.css('surface'); ctx.lineWidth = 1; ctx.strokeRect(1 + sx * kk, 1 + sy * kk, side * kk, side * kk); }
        }
        if (horiz) { x += st.q * side; w0 = st.r; } else { y += st.q * side; h0 = st.r; }
        horiz = !horiz;
      }
    }
    $('.nt-enext').addEventListener('click', () => { if (shown < steps.length) { shown++; render(); JB.fx.tap(); } });
    $('.nt-eall').addEventListener('click', () => { shown = steps.length; render(); });
    $('.nt-ereset').addEventListener('click', compute);
    $('.nt-ea').addEventListener('change', compute); $('.nt-eb').addEventListener('change', compute);
    $('.nt-eex').addEventListener('click', (e) => { const b = e.target.closest('[data-ab]'); if (!b) return; const [x, y] = b.dataset.ab.split(','); $('.nt-ea').value = x; $('.nt-eb').value = y; compute(); });
    onResize($('.nt-ecv'), draw, life);
    compute();
  }
  function legendreUI(host) {
    host.innerHTML = `
      <section class="card">
        <h3 class="ia-h">Legendre’s formula</h3>
        <p class="muted small">${tex('v_p(n!)=\\left\\lfloor\\frac np\\right\\rfloor+\\left\\lfloor\\frac n{p^2}\\right\\rfloor+\\left\\lfloor\\frac n{p^3}\\right\\rfloor+\\cdots')}: each multiple of ${tex('p')} gives one factor, each multiple of ${tex('p^2')} one more, and so on.</p>
        <div class="row nt-km"><label class="row"><span class="label">${tex('n')}</span><input type="number" class="nt-ln" value="100" min="1" max="1000000000000" aria-label="n"></label><label class="row"><span class="label">${tex('p')}</span><input type="number" class="nt-lp" value="5" min="2" max="997" aria-label="prime p"></label></div>
        <div class="chips nt-lex"><button class="chip" type="button" data-np="100,5">zeros of 100!</button><button class="chip" type="button" data-np="1000,5">zeros of 1000!</button><button class="chip" type="button" data-np="100,3">v₃(100!)</button><button class="chip" type="button" data-np="2024,23">v₂₃(2024!)</button><button class="chip" type="button" data-np="40,2">v₂(40!)</button></div>
        <div class="ia-q"><b>Predict.</b> Your guess for ${tex('v_p(n!)')}: <input type="number" class="nt-lg" aria-label="your guess" style="max-width:110px"></div>
        <div class="nt-lout" role="status"></div>
        <div class="nt-lvis scroll"></div>
      </section>`;
    const $ = (q) => host.querySelector(q);
    function go() {
      const n = Math.max(1, Math.min(1e12, Math.floor(+$('.nt-ln').value || 1))), p = Math.floor(+$('.nt-lp').value || 2);
      const out = $('.nt-lout');
      if (!isPrimeN(p)) { out.innerHTML = `<p class="ia-err">${p} is not a prime.</p>`; $('.nt-lvis').innerHTML = ''; return; }
      const terms = []; let q = p; while (q <= n) { terms.push(Math.floor(n / q)); q *= p; }
      const v = terms.reduce((s, t) => s + t, 0);
      let ds = 0, t = n; while (t) { ds += t % p; t = Math.floor(t / p); }
      const g = $('.nt-lg').value;
      let h = `<p>${tex('v_{' + p + '}(' + nf(n) + '!)=' + (terms.length ? terms.map(nf).join('+') : '0') + '=' + nf(v))}</p><p class="small muted">Check with the digit form: ${tex('\\frac{n-s_p(n)}{p-1}=\\frac{' + nf(n) + '-' + ds + '}{' + (p - 1) + '}=' + nf((n - ds) / (p - 1)))}, where ${tex('s_p(n)')} is the digit sum of ${tex('n')} in base ${tex(String(p))}.</p>`;
      if (p === 5 || p === 2) { const o = p === 5 ? 2 : 5; let v2 = 0, qq = o; while (qq <= n) { v2 += Math.floor(n / qq); qq *= o; } const z = Math.min(v, v2); h += `<p class="small">${tex(nf(n) + '!')} ends in ${tex('\\min(v_2,v_5)=' + nf(z))} zeros.</p>`; }
      if (g !== '') h += `<p class="small">${+g === v ? '<b style="color:var(--good)">Exactly right.</b>' : `You guessed ${esc(g)}. ${+g === terms[0] ? 'That counts only the multiples of p: the multiples of p² contribute again.' : ''}`}</p>`;
      out.innerHTML = h;
      if (n <= 64) {
        const vp = (k) => { let e = 0; while (k % p === 0) { k /= p; e++; } return e; };
        const maxE = Math.max(1, ...Array.from({ length: n }, (_, i) => vp(i + 1)));
        $('.nt-lvis').innerHTML = `<div class="nt-lv">${Array.from({ length: n }, (_, i) => { const e = vp(i + 1); return `<div class="nt-lc ${e ? 'on' : ''}">${Array.from({ length: maxE }, (_, j) => `<i class="${j < e ? 'nt-ld l' + (j % 4) : ''}"></i>`).reverse().join('')}<span>${i + 1}</span></div>`; }).join('')}</div><p class="small muted">Each dot is one factor ${tex(String(p))}. Row ${tex('i')} (from the bottom) has ${terms.map((t, i) => tex('\\lfloor n/' + p + (i ? '^{' + (i + 1) + '}' : '') + '\\rfloor=' + t)).join(', ') || 'no'} dots: count by rows, not by columns.</p>`;
      } else $('.nt-lvis').innerHTML = '<p class="small muted">(The dot picture is drawn for n ≤ 64.)</p>';
      JB.typeset(host, { eager: true });
    }
    ['.nt-ln', '.nt-lp', '.nt-lg'].forEach((q) => $(q).addEventListener('input', go));
    $('.nt-lex').addEventListener('click', (e) => { const b = e.target.closest('[data-np]'); if (!b) return; const [n, p] = b.dataset.np.split(','); $('.nt-ln').value = n; $('.nt-lp').value = p; go(); });
    go();
  }
  function vpBig(V, p) { if (V === 0n) return Infinity; let e = 0; const P = BigInt(p); if (V < 0n) V = -V; while (V % P === 0n) { V /= P; e++; } return e; }
  const vpN = (n, p) => { n = Math.abs(n); if (!n) return Infinity; let e = 0; while (n % p === 0) { n /= p; e++; } return e; };
  function lteUI(host) {
    host.innerHTML = `
      <section class="card">
        <h3 class="ia-h">Lifting the exponent</h3>
        <p class="muted small">For an odd prime ${tex('p')} with ${tex('p\\mid x-y')} and ${tex('p\\nmid xy')}: ${tex('v_p(x^n-y^n)=v_p(x-y)+v_p(n)')}. For ${tex('p=2')}, ${tex('x,y')} odd and ${tex('n')} even: ${tex('v_2(x^n-y^n)=v_2(x-y)+v_2(x+y)+v_2(n)-1')}.</p>
        <div class="row nt-km nt-lte-in"><label class="row"><span class="label">${tex('x')}</span><input type="number" class="nt-tx" value="4" aria-label="x"></label><label class="row"><span class="label">${tex('y')}</span><input type="number" class="nt-ty" value="1" aria-label="y"></label><label class="row"><span class="label">${tex('n')}</span><input type="number" class="nt-tn" value="2025" min="1" max="5000" aria-label="n"></label><label class="row"><span class="label">${tex('p')}</span><input type="number" class="nt-tp" value="3" min="2" aria-label="prime p"></label>${JB.ui.seg('nt-sg', [{ value: '-', label: 'xⁿ − yⁿ' }, { value: '+', label: 'xⁿ + yⁿ' }], '-')}</div>
        <div class="chips nt-tex"><button class="chip" type="button" data-t="4,1,2025,3,-">v₃(4²⁰²⁵ − 1)</button><button class="chip" type="button" data-t="3,1,2024,2,-">v₂(3²⁰²⁴ − 1)</button><button class="chip" type="button" data-t="5,1,64,2,-">v₂(5⁶⁴ − 1)</button><button class="chip" type="button" data-t="2,1,81,3,+">v₃(2⁸¹ + 1)</button><button class="chip" type="button" data-t="7,2,25,5,-">v₅(7²⁵ − 2²⁵)</button><button class="chip" type="button" data-t="3,1,6,3,-">p | x − y fails</button></div>
        <div class="nt-tout" role="status"></div>
      </section>`;
    const $ = (q) => host.querySelector(q);
    let sg = '-';
    JB.ui.bindSeg(host, 'nt-sg', (v) => { sg = v; go(); });
    function go() {
      const x = Math.trunc(+$('.nt-tx').value || 0), y = Math.trunc(+$('.nt-ty').value || 0), n = Math.max(1, Math.min(5000, Math.trunc(+$('.nt-tn').value || 1))), p = Math.trunc(+$('.nt-tp').value || 2);
      const out = $('.nt-tout');
      if (!isPrimeN(p)) { out.innerHTML = `<p class="ia-err">${p} is not a prime.</p>`; return; }
      if (Math.abs(x) > 1e6 || Math.abs(y) > 1e6) { out.innerHTML = '<p class="ia-err">Keep |x|, |y| ≤ 10⁶.</p>'; return; }
      const X = BigInt(x), Y = BigInt(y), N = BigInt(n);
      const Vv = sg === '-' ? X ** N - Y ** N : X ** N + Y ** N;
      const actual = vpBig(Vv, p);
      // reduce + to − when n is odd: x^n + y^n = x^n − (−y)^n
      const yy = sg === '+' ? -y : y;
      const conds = [], sym = sg === '-' ? '-' : '+';
      let pred = null, formula = '';
      if (sg === '+' && n % 2 === 0) conds.push([false, `${tex('n')} is odd (needed to write ${tex('x^n+y^n=x^n-(-y)^n')})`]);
      else if (p > 2) {
        const c1 = (x - yy) % p === 0, c2 = x % p !== 0 && yy % p !== 0;
        conds.push([c1, `${tex('p\\mid x' + (sg === '-' ? '-' : '+') + 'y')}`], [c2, `${tex('p\\nmid x')} and ${tex('p\\nmid y')}`]);
        if (c1 && c2) { pred = vpN(x - yy, p) + vpN(n, p); formula = `v_{${p}}(${x}${sym}${y})+v_{${p}}(${n})=${vpN(x - yy, p)}+${vpN(n, p)}`; }
      } else {
        const c1 = Math.abs(x) % 2 === 1 && Math.abs(yy) % 2 === 1;
        conds.push([c1, `${tex('x,y')} odd`]);
        if (c1) {
          if (n % 2 === 0) { pred = vpN(x - yy, 2) + vpN(x + yy, 2) + vpN(n, 2) - 1; formula = `v_2(x-y)+v_2(x+y)+v_2(n)-1=${vpN(x - yy, 2)}+${vpN(x + yy, 2)}+${vpN(n, 2)}-1`; conds.push([true, `${tex('n')} even`]); }
          else { pred = vpN(x - yy, 2); formula = `v_2(x${sym}y)\\ (n\\text{ odd})`; conds.push([true, `${tex('n')} odd: then ${tex('v_2(x^n-y^n)=v_2(x-y)')}`]); }
        }
      }
      const digits = Vv === 0n ? 1 : (Vv < 0n ? -Vv : Vv).toString().length;
      let h = `<p>${tex(`${x}^{${n}}${sym}${y < 0 ? '(' + y + ')' : y}^{${n}}`)} has ${nf(digits)} digit${digits > 1 ? 's' : ''}.</p><ul class="nt-conds">${conds.map(([ok, t]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'} ${t}</li>`).join('')}</ul>`;
      if (pred != null) h += `<p>LTE predicts ${tex(`v_{${p}}=${formula}=${pred}`)}.</p>`;
      else h += '<p class="muted">A condition fails, so LTE does not apply as stated: compute directly (or factor first).</p>';
      h += `<p><b>Exact computation: ${tex(`v_{${p}}=${actual === Infinity ? '\\infty' : actual}`)}</b>${pred != null ? (pred === actual ? ' <span class="badge badge-good">matches</span>' : ' <span class="badge badge-bad">differs</span>') : ''}</p>`;
      out.innerHTML = h; JB.typeset(out, { eager: true });
    }
    host.querySelectorAll('.nt-lte-in input').forEach((i) => i.addEventListener('input', go));
    $('.nt-tex').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      const [x, y, n, p, s] = b.dataset.t.split(',');
      $('.nt-tx').value = x; $('.nt-ty').value = y; $('.nt-tn').value = n; $('.nt-tp').value = p; sg = s;
      host.querySelectorAll('[data-seg="nt-sg"] button').forEach((c) => { c.classList.toggle('on', c.dataset.v === s); c.setAttribute('aria-checked', c.dataset.v === s); });
      go();
    });
    go();
  }

  /* ================================================================
     5. small-case explorer
     ================================================================ */
  const DOMS = [{ v: 'N', l: 'positive' }, { v: 'N0', l: '≥ 0' }, { v: 'Z', l: 'integers' }, { v: 'P', l: 'primes' }];
  function valuesFor(v) {
    const lo = Math.ceil(Math.min(v.lo, v.hi)), hi = Math.floor(Math.max(v.lo, v.hi)), out = [];
    const a = v.d === 'N' ? Math.max(1, lo) : v.d === 'N0' ? Math.max(0, lo) : v.d === 'P' ? Math.max(2, lo) : lo;
    if (v.d === 'P') { if (hi > 2e6) return null; const c = sieve(Math.max(2, hi)); for (let n = a; n <= hi; n++) if (!c[n]) out.push(n); return out; }
    if (hi - a > 3e6) return null;
    for (let n = a; n <= hi; n++) out.push(n);
    return out;
  }
  function inRange(t, vars) {
    return t.every((x, i) => { const v = vars[i]; if (x < v.lo || x > v.hi) return false; if (v.d === 'N' && x < 1) return false; if (v.d === 'N0' && x < 0) return false; if (v.d === 'P' && !isPrimeN(x)) return false; return true; });
  }
  function bookInRange(p, vars) {
    let L = (p.list || []).filter((t) => inRange(t, vars));
    if (p.family) L = L.concat(p.family(vars).filter((t) => inRange(t, vars)));
    const seen = new Set(); return L.filter((t) => { const k = t.join(','); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  function patterns(sols, vars) {
    const out = [], n = sols.length;
    if (!n) return out;
    const names = vars.map((v) => v.n);
    names.forEach((nm, i) => {
      const col = sols.map((s) => s[i]), d = [...new Set(col)].sort((a, b) => a - b);
      if (n >= 2 && d.length === 1) { out.push(`${nm} is always ${d[0]}`); return; }
      if (n >= 2 && d.length <= 4 && d.length < n) { out.push(`${nm} only takes the values ${d.join(', ')}`); return; }
      if (n >= 3) for (const m of [2, 3, 4, 5, 7, 8, 9]) { const r = new Set(col.map((x) => mod(x, m))); if (r.size === 1) { out.push(`every ${nm} ≡ ${[...r][0]} (mod ${m})${m === 2 ? ([...r][0] ? ': all odd' : ': all even') : ''}`); break; } }
    });
    for (let i = 0; i < names.length; i++) for (let j = 0; j < names.length; j++) {
      if (i === j) continue;
      const cnt = {}; sols.forEach((s) => { if (s[i] !== 0 && Number.isInteger(s[j] / s[i])) { const k = s[j] / s[i]; cnt[k] = (cnt[k] || 0) + 1; } });
      for (const [k, c] of Object.entries(cnt)) if (+k !== 1 && +k !== 0 && c >= Math.max(3, Math.ceil(n * 0.5))) out.push(`${names[j]} = ${k === '-1' ? '−' : k}${names[i]} in ${c} of ${n} solutions: a family? Prove it works for every ${names[i]}, then hunt the exceptions`);
    }
    if (n >= 2) {
      const keys = new Set(sols.map((s) => s.join(',')));
      for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
        if (!sols.some((s) => s[i] !== s[j])) continue;
        if (sols.every((s) => { const t = s.slice(); [t[i], t[j]] = [t[j], t[i]]; return keys.has(t.join(',')); })) out.push(`symmetric in ${names[i]} and ${names[j]}: you may assume ${names[i]} ≤ ${names[j]}`);
      }
    }
    vars.forEach((v, i) => { if (v.hi - v.lo > 8 && sols.some((s) => s[i] === v.hi || (v.d === 'Z' && s[i] === v.lo))) out.push(`a solution sits at the edge of the range of ${v.n}: widen it before you trust the list`); });
    return out.slice(0, 7);
  }
  const CHECK = [
    ['small', 'Try small cases', 'Run the search; list the solutions by hand for the smallest values.'],
    ['res', 'Look at residues', 'Check the parity and the residues mod 3, 4, 8, 9 of the solutions (the patterns above), then reduce the equation mod that number.'],
    ['fact', 'Factor', 'Move terms so that one side is a product: (x − 7)(y − 7) = 49, (c − 3)(c + 3) = 2ᵃ3ᵇ, a difference of squares.'],
    ['bound', 'Bound', 'Show that large values make one side too big: then only finitely many cases remain, and the search above covers them.'],
  ];
  function mountSmall(box, life, presetId) {
    let cur = DIO.find((p) => p.id === presetId) || null;
    if (!cur && !presetId) cur = DIO.find((p) => p.id === loadNT().dio) || DIO[0];
    let vars = [], timer = 0, running = false, predict = null;
    life.add(() => clearTimeout(timer));
    box.innerHTML = `
      <div class="nt-stack">
        <div class="alg-chips nt-dchips">${DIO.map((p) => `<button type="button" class="chip ${p === cur ? 'on' : ''}" data-d="${p.id}">${esc(p.title.replace('JBMO Shortlist', 'SL'))}</button>`).join('')}<button type="button" class="chip ${!cur ? 'on' : ''}" data-d="">your own</button></div>
        <section class="card nt-dst"></section>
        <div class="nt-grid">
          <section class="card nt-din">
            <h3 class="ia-h">Search</h3>
            <div class="field"><label for="nt-dex">Condition <span class="muted small">(use = and &lt; &gt;, “a | b” for divides, commas for “and”, a!, issq( ), isprime( ), ispow(n, b), gcd( ))</span></label><input id="nt-dex" type="text" spellcheck="false" autocomplete="off"></div>
            <div class="nt-dread small muted"></div>
            <div class="nt-dvars"></div>
            <div class="nt-dcost small"></div>
            <div class="ia-q nt-dpred"><b>Predict.</b> How many solutions do you expect in this range? <span class="chips">${['0', '1–3', '4–10', 'more than 10'].map((t, i) => `<button type="button" class="chip" data-g="${i}">${t}</button>`).join('')}</span></div>
            <div class="row"><button type="button" class="btn btn-primary nt-drun" disabled>${JB.icon('play')} Search</button><button type="button" class="btn btn-ghost nt-dstop" hidden>Stop</button><span class="muted xs">or press <kbd>s</kbd></span></div>
            <div class="bar nt-dbar"><i style="width:0"></i></div>
            <div class="nt-dstat small muted" role="status"></div>
          </section>
          <section class="card nt-dres"><h3 class="ia-h">Solutions</h3><p class="muted small">Run a search to see the solutions here.</p></section>
        </div>
        <section class="card nt-dcheck"></section>
      </div>`;
    const $ = (q) => box.querySelector(q);
    const exIn = $('#nt-dex');
    function statement() {
      const el = $('.nt-dst');
      if (!cur) { el.innerHTML = `<div class="ia-st-h"><span class="ia-src">Your own equation</span></div><p class="small muted">Type any condition in up to four integer unknowns. Example: ${tex('x^2+y^2=z^2,\\ x\\le y')} (Pythagorean triples), ${tex('2^x+1=y^2')}, ${tex('p^2+2=q,\\ \\text{isprime}(q)')} with ${tex('p')} prime.</p>`; JB.typeset(el, { eager: true }); return; }
      const ls = cur.problems.map((id) => JB.light(id)).filter(Boolean), l = ls[0];
      el.innerHTML = `<div class="ia-st-h">${JB.areaBadge('N')}<span class="ia-src">${esc(l ? l.src : cur.title)}</span>${ls.map((x) => JB.flagBadges(x.flags)).join('')}</div><div class="nt-dstb prose"><span class="muted small">Loading the statement…</span></div><div class="ia-links">${ls.map((x) => `<a class="chip" href="${JB.probHref(x.id)}">${esc(JB.KIND_LABEL[x.kind] || 'Problem')}: ${esc(x.title)}</a>`).join('')}</div>`;
      if (l) JB.problem(l.id).then((p) => { const b = el.querySelector('.nt-dstb'); if (b && cur && cur.problems[0] === l.id) { b.innerHTML = p.st || ''; JB.typeset(b, { eager: true }); } }).catch(() => { const b = el.querySelector('.nt-dstb'); if (b) b.textContent = ''; });
    }
    function varRows() {
      $('.nt-dvars').innerHTML = vars.map((v, i) => `<div class="nt-dv" data-i="${i}"><span class="nt-dvn">${tex(v.n)}</span><select aria-label="domain of ${esc(v.n)}">${DOMS.map((d) => `<option value="${d.v}" ${d.v === v.d ? 'selected' : ''}>${d.l}</option>`).join('')}</select><input type="number" class="nt-dlo" value="${v.lo}" aria-label="${esc(v.n)} from"><span class="muted">to</span><input type="number" class="nt-dhi" value="${v.hi}" aria-label="${esc(v.n)} to"><span class="nt-dvc muted xs"></span></div>`).join('');
      box.querySelectorAll('.nt-dv').forEach((row) => {
        const i = +row.dataset.i;
        row.querySelector('select').addEventListener('change', (e) => { vars[i].d = e.target.value; cost(); });
        row.querySelector('.nt-dlo').addEventListener('input', (e) => { vars[i].lo = Math.trunc(+e.target.value); cost(); });
        row.querySelector('.nt-dhi').addEventListener('input', (e) => { vars[i].hi = Math.trunc(+e.target.value); cost(); });
      });
      JB.typeset($('.nt-dvars'), { eager: true });
      cost();
    }
    let lists = null, total = 0;
    function cost() {
      lists = vars.map(valuesFor);
      total = lists.every(Boolean) ? lists.reduce((t, l) => t * l.length, 1) : Infinity;
      box.querySelectorAll('.nt-dv').forEach((row, i) => { row.querySelector('.nt-dvc').textContent = lists[i] ? lists[i].length + ' values' : 'too many'; });
      const ok = total > 0 && total <= 2e6;
      $('.nt-dcost').innerHTML = !vars.length ? '' : ok ? `<span class="muted">${nf(total)} cases to check.</span>` : `<span class="ia-err">${total === Infinity ? 'A range is too large.' : nf(total) + ' cases: please narrow the ranges to at most 2 000 000.'}</span>`;
      $('.nt-drun').disabled = !ok || predict == null || running;
      if (predict == null && ok) $('.nt-dcost').innerHTML += ' <span class="muted">Make your prediction to start.</span>';
    }
    function parseExpr() {
      if (!JB.expr) { $('.nt-dread').textContent = 'The expression parser did not load.'; return null; }
      try {
        let r = JB.expr.parse(exIn.value, null);
        if (cur && r.vars.length === cur.vars.length && cur.vars.every((v) => r.vars.includes(v.n))) r = JB.expr.parse(exIn.value, cur.vars.map((v) => v.n));
        $('.nt-dread').innerHTML = 'I read: ' + tex(JB.expr.toTeX(r.ast)); JB.typeset($('.nt-dread'), { eager: true });
        if (r.vars.length > 4) throw new Error('At most four unknowns, please.');
        const old = vars;
        vars = r.vars.map((n) => old.find((v) => v.n === n) || (cur && cur.vars.find((v) => v.n === n)) || V(n, 'N', 1, 30));
        if (vars.map((v) => v.n).join() !== old.map((v) => v.n).join()) varRows(); else cost();
        return r;
      } catch (e) { $('.nt-dread').innerHTML = `<span class="ia-err">${esc(e.message)}</span>`; return null; }
    }
    exIn.addEventListener('input', parseExpr);
    box.querySelectorAll('.nt-dpred .chip').forEach((b) => b.addEventListener('click', () => { predict = +b.dataset.g; box.querySelectorAll('.nt-dpred .chip').forEach((c) => c.classList.toggle('on', c === b)); cost(); }));
    function checklist() {
      const st = (loadNT().check || {})[cur ? cur.id : 'own'] || {};
      $('.nt-dcheck').innerHTML = `<h3 class="ia-h">Experiment before proving</h3><div class="nt-cl">${CHECK.map(([k, t, d]) => `<label class="nt-cli"><input type="checkbox" data-k="${k}" ${st[k] ? 'checked' : ''}><span><b>${t}.</b> <span class="muted small">${d}</span></span></label>`).join('')}</div>${cur ? `<details class="nt-why"><summary><b>The book’s key idea</b> <span class="muted small">(after you have tried)</span></summary><p>${esc(cur.why)}</p></details>` : ''}`;
      $('.nt-dcheck').querySelectorAll('input').forEach((c) => c.addEventListener('change', () => JB.store.update('labs', {}, (s) => { s.nt = s.nt || {}; s.nt.check = s.nt.check || {}; const r = (s.nt.check[cur ? cur.id : 'own'] = s.nt.check[cur ? cur.id : 'own'] || {}); r[c.dataset.k] = c.checked; return s; })));
    }
    function load(p) {
      cur = p; predict = null; box.querySelectorAll('.nt-dpred .chip').forEach((c) => c.classList.remove('on'));
      box.querySelectorAll('.nt-dchips .chip').forEach((c) => c.classList.toggle('on', c.dataset.d === (p ? p.id : '')));
      exIn.value = p ? p.expr : 'x^2 + y^2 = z^2, x <= y';
      vars = p ? p.vars.map((v) => Object.assign({}, v)) : [V('x', 'N', 1, 40), V('y', 'N', 1, 40), V('z', 'N', 1, 60)];
      statement(); varRows(); parseExpr(); checklist();
      $('.nt-dres').innerHTML = '<h3 class="ia-h">Solutions</h3><p class="muted small">Run a search to see the solutions here.</p>';
      $('.nt-dstat').textContent = ''; $('.nt-dbar i').style.width = '0';
      if (p) saveNT({ dio: p.id });
      try { history.replaceState(null, '', '#lab-nt~' + (p ? p.id : 'd-own')); } catch (e) {}
    }
    $('.nt-dchips').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b || running) return; load(DIO.find((p) => p.id === b.dataset.d) || null); });
    function run() {
      if (running || $('.nt-drun').disabled) return;
      const r = parseExpr(); if (!r) return;
      cost(); if (!(total <= 2e6)) return;
      const fn = JB.expr.compileAst(r.ast), isBool = ['cmp', 'and', 'or', 'dvd'].includes(r.ast.t), eqv = JB.expr.util.eqv, OV = JB.expr.overflow;
      const k = vars.length, idx = new Array(k).fill(0), x = new Array(k), sols = [], unsafe = [];
      let done = 0, over = 0, stop = false;
      running = true; $('.nt-drun').disabled = true; $('.nt-dstop').hidden = false;
      $('.nt-dstop').onclick = () => { stop = true; };
      const t0 = performance.now();
      const chunk = () => {
        const ts = performance.now();
        while (done < total) {
          for (let i = 0; i < k; i++) x[i] = lists[i][idx[i]];
          OV.reset();
          let ok = false;
          try { const v = fn(x); ok = isBool || typeof v === 'boolean' ? !!v : eqv(v, 0); } catch (e) { ok = false; }
          const o = OV.get(); if (o) over++;
          if (ok) (o ? unsafe : sols).push(x.slice());
          done++;
          for (let i = k - 1; i >= 0; i--) { if (++idx[i] < lists[i].length) break; idx[i] = 0; }
          if ((done & 511) === 0 && performance.now() - ts > 12) break;
          if (sols.length > 20000) { stop = true; break; }
        }
        $('.nt-dbar i').style.width = ((100 * done) / total).toFixed(1) + '%';
        $('.nt-dstat').textContent = `${nf(done)} of ${nf(total)} cases · ${sols.length} found`;
        if (done < total && !stop) { timer = setTimeout(chunk, 0); return; }
        running = false; $('.nt-dstop').hidden = true; cost();
        results(sols, unsafe, over, done < total, performance.now() - t0);
      };
      chunk();
    }
    $('.nt-drun').addEventListener('click', run);
    function results(sols, unsafe, over, partial, ms) {
      const names = vars.map((v) => v.n), el = $('.nt-dres');
      const n = sols.length;
      let h = `<h3 class="ia-h">Solutions <span class="muted small">(${n}${partial ? ', search stopped early' : ''}, ${Math.round(ms)} ms)</span></h3>`;
      if (n) h += `<div class="nt-dtw scroll"><table class="nt-dt"><thead><tr>${names.map((nm) => `<th>${tex(nm)}</th>`).join('')}</tr></thead><tbody>${sols.slice(0, 300).map((s) => `<tr>${s.map((v) => `<td>${nf(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${n > 300 ? `<p class="small muted">Showing 300 of ${n}.</p>` : ''}`;
      else h += '<p>No solutions in this range.</p>';
      if (unsafe.length || over) h += `<p class="small ia-err">${over ? nf(over) + ' cases involved numbers above 9·10¹⁵, where this browser’s arithmetic is no longer exact' : ''}${unsafe.length ? `; ${unsafe.length} of them looked like solutions (${unsafe.slice(0, 3).map((s) => '(' + s.join(', ') + ')').join(', ')}) and need checking by hand` : ''}. Narrow the ranges to be safe.</p>`;
      const G = ['0', '1–3', '4–10', 'more than 10'], gi = n === 0 ? 0 : n <= 3 ? 1 : n <= 10 ? 2 : 3;
      if (predict != null) h += `<p class="small">${predict === gi ? '<b style="color:var(--good)">Your prediction was right</b>' : `You predicted ${G[predict]}`}: there ${n === 1 ? 'is' : 'are'} ${n}.</p>`;
      const pats = patterns(sols, vars);
      if (pats.length) h += `<div class="nt-pats"><b>Patterns noticed</b><ul>${pats.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>`;
      if (cur) {
        const book = bookInRange(cur, vars), found = new Set(sols.map((s) => s.join(','))), bk = new Set(book.map((s) => s.join(',')));
        const missing = book.filter((t) => !found.has(t.join(','))), extra = sols.filter((s) => !bk.has(s.join(',')));
        h += `<div class="nt-cmp ${!missing.length && !extra.length && !partial ? 'ok' : ''}"><b>The book’s answer:</b> ${tex(cur.ans, false)}<br>`;
        if (partial) h += '<span class="muted small">The search did not finish, so no comparison.</span>';
        else if (!missing.length && !extra.length) h += `<span class="small">In this range the book’s answer has ${book.length} solution${book.length === 1 ? '' : 's'}; the search found exactly ${book.length === 1 ? 'it' : 'these'}. ${cur.family ? 'The family continues beyond the range; the search cannot show that, the proof must.' : 'A search can only cover a finite range: the proof has to rule out everything larger.'}</span>`;
        else h += `<span class="small ia-err">${missing.length ? `Not found here: ${missing.slice(0, 6).map((t) => '(' + t.join(', ') + ')').join(', ')} (check the domains).` : ''} ${extra.length ? `Found but not in the book’s list: ${extra.slice(0, 6).map((t) => '(' + t.join(', ') + ')').join(', ')}.` : ''}</span>`;
        h += '</div>';
      }
      el.innerHTML = h; JB.typeset(el, { eager: true });
      if (predict === gi) JB.fx.good();
      const st = (loadNT().check || {})[cur ? cur.id : 'own'] || {};
      if (!st.small) { const c = $('.nt-dcheck input[data-k="small"]'); if (c) { c.checked = true; c.dispatchEvent(new Event('change')); } }
    }
    load(cur);
    return { run };
  }

  /* ================================================================
     6. lab shell
     ================================================================ */
  function render(root, { preset }) {
    const life = lifecycle();
    const tp = TOOL_PRESETS.find((p) => p.id === preset), dp = DIO.find((p) => p.id === preset);
    let tab = tp ? tp.tab : dp || preset === 'd-own' ? 'small' : loadNT().tab || 'clock';
    root.innerHTML = `
      <div class="alg-lab nt">
        <header class="alg-head">
          <div class="eyebrow">Number theory lab · Chapters 20–23</div>
          <h1>Number theory lab</h1>
          <p class="muted">Integers are full of patterns you can see before you can prove. Step around a modular clock, read residue tables, sieve primes, and let the computer list small solutions of real JBMO equations.</p>
        </header>
        <div class="alg-tabs">${JB.ui.seg('nt-tab', [{ value: 'clock', label: 'Clock' }, { value: 'res', label: 'Residues' }, { value: 'primes', label: 'Primes' }, { value: 'tools', label: 'gcd · vₚ · LTE' }, { value: 'small', label: 'Small cases' }], tab)}</div>
        <div class="nt-body"></div>
      </div>`;
    const body = root.querySelector('.nt-body');
    let api = null, wl = null;
    const sub = () => { if (wl) wl.stop(); const fns = []; wl = { add: (f) => fns.push(f), stop: () => { fns.forEach((f) => { try { f(); } catch (e) {} }); fns.length = 0; } }; life.add(() => wl.stop()); return wl; };
    const setHash = (id) => { try { history.replaceState(null, '', '#lab-nt' + (id ? '~' + id : '')); } catch (e) {} };
    function show(t, p) {
      tab = t; saveNT({ tab: t });
      const L = sub(); api = null;
      if (t === 'clock') { api = mountClock(body, L, p && p.set); setHash(p ? p.id : 'clock-pow'); }
      else if (t === 'res') { mountResidues(body, L, p && p.set); setHash(p ? p.id : 'squares'); }
      else if (t === 'primes') { mountPrimes(body, L); setHash('sieve'); }
      else if (t === 'tools') { mountTools(body, L, p && p.set); setHash(p ? p.id : 'euclid'); }
      else { api = mountSmall(body, L, p ? p.id : preset === 'd-own' ? '' : null); }
      JB.typeset(body, { eager: true });
    }
    JB.ui.bindSeg(root, 'nt-tab', (v) => show(v, null));
    show(tab, tp || dp || null);
    JB.key('s', () => { if (api && api.step) api.step(); else if (api && api.run) api.run(); }, 'Number theory lab: step / search');
  }

  const ART = `<svg viewBox="0 0 200 90" width="100%" height="90" fill="none">
    <rect x="0" y="0" width="200" height="90" rx="10" fill="var(--bad)" opacity=".07"/>
    <circle cx="52" cy="45" r="32" stroke="var(--line-2)" stroke-width="1.5"/>
    ${Array.from({ length: 7 }, (_, i) => { const t = -Math.PI / 2 + (2 * Math.PI * i) / 7; return `<circle cx="${(52 + 32 * Math.cos(t)).toFixed(1)}" cy="${(45 + 32 * Math.sin(t)).toFixed(1)}" r="4" fill="${i ? 'var(--accent)' : 'var(--surface)'}" stroke="var(--accent)" stroke-width="1.5"/>`; }).join('')}
    ${[1, 3, 2, 6, 4, 5].map((v, i, A) => { const w = A[(i + 1) % A.length]; const p = (k) => [52 + 32 * Math.cos(-Math.PI / 2 + (2 * Math.PI * k) / 7), 45 + 32 * Math.sin(-Math.PI / 2 + (2 * Math.PI * k) / 7)]; const [x1, y1] = p(v), [x2, y2] = p(w); return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="var(--warm)" stroke-width="1.6" opacity=".85"/>`; }).join('')}
    ${Array.from({ length: 24 }, (_, i) => { const n = i + 2, x = 104 + (i % 8) * 11, y = 20 + Math.floor(i / 8) * 18; const p = isPrimeN(n); return `<rect x="${x}" y="${y}" width="9" height="13" rx="2" fill="${p ? 'var(--bad)' : 'var(--line)'}" opacity="${p ? 0.8 : 0.6}"/>`; }).join('')}
  </svg>`;

  JB.labs && JB.labs.register({
    id: 'nt', title: 'Number theory lab', area: 'N',
    blurb: 'A modular clock for orders and inverses, residue tables and a “which modulus kills it?” helper, an animated sieve, Euclid, Legendre and LTE, and a small-case explorer that brute-forces real JBMO equations and compares with the book’s answers.',
    art: ART, chapters: ['ch20', 'ch21', 'ch22', 'ch23'],
    presets: DIO.map((p) => ({ id: p.id, title: p.title + ': small cases', ch: p.ch, problems: p.problems, blurb: p.expr }))
      .concat(TOOL_PRESETS.map((p) => ({ id: p.id, title: p.title, ch: p.ch, problems: p.problems || [], blurb: p.blurb })))
      .concat([{ id: 'd-own', title: 'Your own Diophantine search', ch: 'ch22', problems: [], blurb: 'Brute-force any equation.' }]),
    render,
  });
  JB.labs && (JB.labs._nt = { DIO, TOOL_PRESETS, killScan, valuesFor, bookInRange, patterns });
})();
