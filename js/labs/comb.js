/* =====================================================================
   Forty out of Forty · Combinatorics Lab
   Four workbenches: Boards (colourings and tilings), Invariants (track a
   quantity move by move), Graphs (build and analyse), Games (play the
   computer, then see the P-positions). Vanilla JS + SVG, no libraries.
   The pure logic (first part) is also exported for Node unit tests.
   ===================================================================== */
(function (root) {
  'use strict';

  /* =================================================================
     PART 1 · pure logic (no DOM)
     ================================================================= */
  const L = {};

  /* ---------- polyominoes ---------- */
  const TILES = {
    domino: { label: 'Domino', short: '1×2', cells: [[0, 0], [0, 1]] },
    tromI: { label: '1×3 bar', short: '1×3', cells: [[0, 0], [0, 1], [0, 2]] },
    tromL: { label: 'L-tromino', short: 'L', cells: [[0, 0], [1, 0], [1, 1]] },
    bar4: { label: '1×4 bar', short: '1×4', cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
    sq2: { label: '2×2 square', short: '2×2', cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
    tetT: { label: 'T-tetromino', short: 'T', cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
    tetL: { label: 'L-tetromino', short: 'L4', cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  };
  function norm(cells) {
    const mr = Math.min(...cells.map((c) => c[0])), mc = Math.min(...cells.map((c) => c[1]));
    return cells.map(([r, c]) => [r - mr, c - mc]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  const keyOf = (cells) => norm(cells).map((c) => c.join(',')).join(';');
  const SYM = [([r, c]) => [r, c], ([r, c]) => [c, -r], ([r, c]) => [-r, -c], ([r, c]) => [-c, r], ([r, c]) => [r, -c], ([r, c]) => [-c, -r], ([r, c]) => [-r, c], ([r, c]) => [c, r]];
  function orients(cells) {
    const out = new Map();
    for (const t of SYM) { const n = norm(cells.map(t)); out.set(keyOf(n), n); }
    return [...out.values()];
  }
  for (const t of Object.values(TILES)) { t.size = t.cells.length; t.orients = orients(t.cells); t.keys = new Set(t.orients.map(keyOf)); }
  L.TILES = TILES;
  L.keyOf = keyOf;
  /* rc: [[r,c],...] → the tile type among `types` with that exact shape, or null */
  L.matchTile = (rc, types) => { const k = keyOf(rc); return types.find((t) => TILES[t].size === rc.length && TILES[t].keys.has(k)) || null; };
  /* every placement (list of cell indices) of a tile type on an R×C board avoiding removed cells */
  L.placements = (R, C, removed, type) => {
    const out = [];
    for (const o of TILES[type].orients) {
      const h = Math.max(...o.map((c) => c[0])) + 1, w = Math.max(...o.map((c) => c[1])) + 1;
      for (let r = 0; r + h <= R; r++) for (let c = 0; c + w <= C; c++) {
        const cells = o.map(([a, b]) => (r + a) * C + (c + b));
        if (cells.some((x) => removed.has(x))) continue;
        out.push(cells);
      }
    }
    return out;
  };

  /* ---------- colourings: f(i, j) with 1-based row i (from the top) and column j ---------- */
  const COLOURINGS = {
    chess: { label: 'Chessboard', k: 2, f: (i, j) => (i + j) % 2, names: ['light', 'dark'] },
    cols: { label: 'Column stripes', k: 2, f: (i, j) => j % 2, names: ['even column', 'odd column'] },
    rows: { label: 'Row stripes', k: 2, f: (i) => i % 2, names: ['even row', 'odd row'] },
    diag3: { label: '(i+j) mod 3', k: 3, f: (i, j) => (i + j) % 3 },
    anti3: { label: '(i−j) mod 3', k: 3, f: (i, j) => (((i - j) % 3) + 3) % 3 },
    diag4: { label: '(i+j) mod 4', k: 4, f: (i, j) => (i + j) % 4 },
    mod5: { label: '(i+2j) mod 5', k: 5, f: (i, j) => (i + 2 * j) % 5 },
    oddodd: { label: 'Odd row and odd column', k: 2, f: (i, j) => (i % 2 && j % 2 ? 1 : 0), names: ['plain', 'marked'] },
  };
  L.COLOURINGS = COLOURINGS;
  L.colourCounts = (R, C, removed, colAt, k) => {
    const n = new Array(k).fill(0);
    for (let x = 0; x < R * C; x++) if (!removed.has(x)) n[colAt(x)]++;
    return n;
  };
  /* distinct colour-count vectors of all placements of `type` */
  L.coverVectors = (R, C, removed, type, colAt, k) => {
    const seen = new Map();
    for (const cells of L.placements(R, C, removed, type)) {
      const v = new Array(k).fill(0); cells.forEach((x) => v[colAt(x)]++);
      seen.set(v.join(','), v);
    }
    return [...seen.values()].sort((a, b) => (a.join(',') < b.join(',') ? 1 : -1));
  };

  /* ---------- tiling solvers ---------- */
  /* dominoes: exact, by bipartite matching (Kuhn) */
  L.dominoMatch = (R, C, removed) => {
    const N = R * C, match = new Int32Array(N).fill(-1);
    const black = [];
    let white = 0;
    for (let i = 0; i < N; i++) if (!removed.has(i)) { if ((Math.floor(i / C) + (i % C)) % 2 === 0) black.push(i); else white++; }
    if (black.length !== white) return { status: 'none', tiles: [], steps: 0, exact: true, reason: 'count' };
    const nb = (i) => { const r = Math.floor(i / C), c = i % C, o = []; if (r > 0) o.push(i - C); if (r < R - 1) o.push(i + C); if (c > 0) o.push(i - 1); if (c < C - 1) o.push(i + 1); return o.filter((x) => !removed.has(x)); };
    let steps = 0;
    function aug(u, seen) {
      for (const v of nb(u)) {
        if (seen[v]) continue; seen[v] = 1; steps++;
        if (match[v] < 0 || aug(match[v], seen)) { match[v] = u; return true; }
      }
      return false;
    }
    for (const u of black) { if (!aug(u, new Uint8Array(N))) return { status: 'none', tiles: [], steps, exact: true, reason: 'matching' }; }
    const tiles = [];
    for (let v = 0; v < N; v++) if (match[v] >= 0) tiles.push({ t: 'domino', cells: [match[v], v].sort((a, b) => a - b) });
    return { status: 'found', tiles, steps, exact: true };
  };
  /* any tiles: backtracking, always covering the first empty cell in reading order */
  L.solveTiling = ({ R, C, removed, types, min = {}, max = {}, limit = 400000 }) => {
    removed = removed || new Set();
    const N = R * C;
    if (types.length === 1 && types[0] === 'domino' && !Object.keys(min).length) return L.dominoMatch(R, C, removed);
    const free = N - removed.size;
    const sizes = types.map((t) => TILES[t].size);
    // quick area check
    const can = new Uint8Array(free + 1); can[0] = 1;
    for (let a = 1; a <= free; a++) for (const s of sizes) if (a >= s && can[a - s]) { can[a] = 1; break; }
    if (!can[free]) return { status: 'none', tiles: [], steps: 0, exact: true, reason: 'area' };
    const anchored = Array.from({ length: N }, () => []);
    for (const t of types) for (const cells of L.placements(R, C, removed, t)) { const s = cells.slice().sort((a, b) => a - b); anchored[s[0]].push({ t, cells: s }); }
    const occ = new Uint8Array(N); removed.forEach((x) => (occ[x] = 1));
    const cnt = {}; types.forEach((t) => (cnt[t] = 0));
    const stack = []; let steps = 0; const STOP = {};
    function rec(from) {
      let i = from; while (i < N && occ[i]) i++;
      if (i === N) { for (const t in min) if ((cnt[t] || 0) < min[t]) return false; return true; }
      for (const p of anchored[i]) {
        if (++steps > limit) throw STOP;
        if (max[p.t] != null && cnt[p.t] >= max[p.t]) continue;
        let ok = true; for (const x of p.cells) if (occ[x]) { ok = false; break; }
        if (!ok) continue;
        for (const x of p.cells) occ[x] = 1; cnt[p.t]++; stack.push(p);
        if (rec(i + 1)) return true;
        for (const x of p.cells) occ[x] = 0; cnt[p.t]--; stack.pop();
      }
      return false;
    }
    try {
      const ok = rec(0);
      return ok ? { status: 'found', tiles: stack.map((p) => ({ t: p.t, cells: p.cells })), steps, exact: true } : { status: 'none', tiles: [], steps, exact: true };
    } catch (e) { if (e === STOP) return { status: 'limit', tiles: [], steps: limit, exact: false }; throw e; }
  };

  /* ---------- graphs (vertices 0..n-1, edges [{a,b,...}]) ---------- */
  L.adj = (n, E) => { const a = Array.from({ length: n }, () => []); E.forEach((e, i) => { a[e.a].push([e.b, i]); a[e.b].push([e.a, i]); }); return a; };
  L.degrees = (n, E) => { const d = new Array(n).fill(0); E.forEach((e) => { d[e.a]++; d[e.b]++; }); return d; };
  L.components = (n, E) => {
    const A = L.adj(n, E), comp = new Array(n).fill(-1); let k = 0;
    for (let s = 0; s < n; s++) if (comp[s] < 0) { const q = [s]; comp[s] = k; while (q.length) { const u = q.pop(); for (const [v] of A[u]) if (comp[v] < 0) { comp[v] = k; q.push(v); } } k++; }
    return { comp, count: k };
  };
  /* bipartite test: {ok:true, side} or {ok:false, cycle:[v...]} (an odd cycle) */
  L.bipartite = (n, E) => {
    const A = L.adj(n, E), side = new Array(n).fill(-1), par = new Array(n).fill(-1), dep = new Array(n).fill(0);
    for (let s = 0; s < n; s++) {
      if (side[s] >= 0) continue;
      side[s] = 0; const q = [s];
      for (let h = 0; h < q.length; h++) {
        const u = q[h];
        for (const [v] of A[u]) {
          if (side[v] < 0) { side[v] = 1 - side[u]; par[v] = u; dep[v] = dep[u] + 1; q.push(v); }
          else if (side[v] === side[u]) {
            let x = u, y = v; const px = [x], py = [y];
            while (dep[x] > dep[y]) { x = par[x]; px.push(x); }
            while (dep[y] > dep[x]) { y = par[y]; py.push(y); }
            while (x !== y) { x = par[x]; y = par[y]; px.push(x); py.push(y); }
            py.pop();
            return { ok: false, cycle: px.concat(py.reverse()), side };
          }
        }
      }
    }
    return { ok: true, side };
  };
  /* a shortest cycle (vertex list) or null */
  L.shortestCycle = (n, E) => {
    const A = L.adj(n, E); let best = null;
    // parallel edges are not created by the UI; ignore them
    for (let s = 0; s < n; s++) {
      const dist = new Array(n).fill(-1), par = new Array(n).fill(-1), pe = new Array(n).fill(-1);
      dist[s] = 0; const q = [s];
      for (let h = 0; h < q.length; h++) {
        const u = q[h];
        for (const [v, ei] of A[u]) {
          if (dist[v] < 0) { dist[v] = dist[u] + 1; par[v] = u; pe[v] = ei; q.push(v); }
          else if (pe[u] !== ei && pe[v] !== ei) {
            const len = dist[u] + dist[v] + 1;
            if (best && len >= best.length) continue;
            const pu = []; for (let x = u; x >= 0; x = par[x]) pu.push(x);
            const pv = []; for (let x = v; x >= 0; x = par[x]) pv.push(x);
            // walk to the meeting point
            const setU = new Map(pu.map((x, i) => [x, i]));
            let j = 0; while (j < pv.length && !setU.has(pv[j])) j++;
            if (j === pv.length) continue;
            const cyc = pu.slice(0, setU.get(pv[j]) + 1).concat(pv.slice(0, j).reverse());
            if (cyc.length >= 3 && new Set(cyc).size === cyc.length && (!best || cyc.length < best.length)) best = cyc;
          }
        }
      }
    }
    return best;
  };
  L.adjMatrix = (n, E) => { const M = Array.from({ length: n }, () => new Int32Array(n).fill(-1)); E.forEach((e, i) => { M[e.a][e.b] = i; M[e.b][e.a] = i; }); return M; };
  L.triangles = (n, E) => {
    const M = L.adjMatrix(n, E), out = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (M[a][b] >= 0) for (let c = b + 1; c < n; c++) if (M[a][c] >= 0 && M[b][c] >= 0) out.push([a, b, c]);
    return out;
  };
  /* triangles whose three edges carry the same non-zero colour e.col */
  L.monoTriangles = (n, E) => {
    const M = L.adjMatrix(n, E);
    return L.triangles(n, E).filter(([a, b, c]) => { const x = E[M[a][b]].col, y = E[M[a][c]].col, z = E[M[b][c]].col; return x && x === y && y === z; });
  };
  L.complement = (n, E) => { const M = L.adjMatrix(n, E), out = []; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (M[a][b] < 0) out.push({ a, b }); return out; };
  /* Euler: minimum number of strokes and a decomposition into that many trails.
     Returns {ok:false, why} if the edges are not in one component. trails: [[{e, from, to}]] */
  L.euler = (n, E) => {
    const deg = L.degrees(n, E);
    if (!E.length) return { ok: true, odd: [], strokes: 0, trails: [] };
    const used = deg.map((d) => d > 0);
    const { comp } = L.components(n, E);
    const comps = new Set(); used.forEach((u, v) => u && comps.add(comp[v]));
    const odd = []; deg.forEach((d, v) => d % 2 && odd.push(v));
    if (comps.size > 1) return { ok: false, odd, why: 'The edges fall into ' + comps.size + ' separate pieces.', strokes: null };
    const k = Math.max(1, odd.length / 2);
    const EE = E.map((e) => ({ a: e.a, b: e.b, dummy: false }));
    for (let i = 0; i < odd.length; i += 2) EE.push({ a: odd[i], b: odd[i + 1], dummy: true });
    const A = L.adj(n, EE), ptr = new Array(n).fill(0), usedE = new Uint8Array(EE.length);
    const start = odd.length ? odd[0] : used.indexOf(true);
    const stack = [[start, -1]], out = [];
    while (stack.length) {
      const [v] = stack[stack.length - 1];
      while (ptr[v] < A[v].length && usedE[A[v][ptr[v]][1]]) ptr[v]++;
      if (ptr[v] < A[v].length) { const [w, ei] = A[v][ptr[v]]; usedE[ei] = 1; stack.push([w, ei]); }
      else out.push(stack.pop());
    }
    out.reverse(); // [ [v0,-1], [v1,e1], ... ] closed circuit
    const steps = [];
    for (let i = 1; i < out.length; i++) steps.push({ e: out[i][1], from: out[i - 1][0], to: out[i][0] });
    // rotate so the circuit starts right after a dummy edge (if any)
    let r = steps.findIndex((s) => EE[s.e].dummy);
    const rot = r >= 0 ? steps.slice(r + 1).concat(steps.slice(0, r + 1)) : steps;
    const trails = []; let cur = [];
    for (const s of rot) { if (EE[s.e].dummy) { if (cur.length) trails.push(cur); cur = []; } else cur.push(s); }
    if (cur.length) trails.push(cur);
    return { ok: true, odd, strokes: odd.length ? odd.length / 2 : 1, trails, k };
  };
  /* Hamiltonian path / cycle by backtracking (small graphs) */
  L.hamPath = (n, E, cycle = false, limit = 200000) => {
    const A = L.adj(n, E).map((l) => l.map((x) => x[0]));
    const deg = A.map((l) => l.length);
    const order = [...Array(n).keys()].sort((a, b) => deg[a] - deg[b]);
    const inP = new Uint8Array(n), path = []; let steps = 0;
    const M = L.adjMatrix(n, E);
    function rec(v) {
      if (++steps > limit) return false;
      path.push(v); inP[v] = 1;
      if (path.length === n && (!cycle || M[v][path[0]] >= 0)) return true;
      const nx = A[v].filter((w) => !inP[w]).sort((a, b) => deg[a] - deg[b]);
      for (const w of nx) if (rec(w)) return true;
      path.pop(); inP[v] = 0; return false;
    }
    for (const s of cycle ? [order[0]] : order) if (rec(s)) return path.slice();
    return null;
  };
  /* tournaments: edges {a,b} mean a beat b */
  L.scores = (n, E) => { const s = new Array(n).fill(0); E.forEach((e) => s[e.a]++); return s; };
  L.tourHamPath = (n, E) => {
    const W = Array.from({ length: n }, () => new Uint8Array(n)); E.forEach((e) => (W[e.a][e.b] = 1));
    const path = [];
    for (let v = 0; v < n; v++) {
      let i = 0; while (i < path.length && W[path[i]][v]) i++;
      path.splice(i, 0, v);
    }
    return path;
  };
  L.cyclicTriples = (n, E) => {
    const W = Array.from({ length: n }, () => new Uint8Array(n)); E.forEach((e) => (W[e.a][e.b] = 1));
    const out = [];
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) if (a < b && a < c && b !== c && W[a][b] && W[b][c] && W[c][a]) out.push([a, b, c]);
    return out;
  };

  /* ---------- games ---------- */
  L.nimSum = (p) => p.reduce((a, b) => a ^ b, 0);
  L.subP = (N, moves) => { const P = []; for (let n = 0; n <= N; n++) P[n] = !moves.some((m) => m <= n && P[n - m]); return P; };
  L.properDivisors = (x) => { const d = []; for (let i = 1; i < x; i++) if (x % i === 0) d.push(i); return d; };
  L.divisorP = (N) => { const P = [false, true]; for (let x = 2; x <= N; x++) P[x] = !L.properDivisors(x).some((d) => P[x - d]); return P; };
  L.kingP = (X, Y) => { const P = []; for (let x = 0; x <= X; x++) { P[x] = []; for (let y = 0; y <= Y; y++) { const opts = []; if (x) opts.push(P[x - 1][y]); if (y) opts.push(P[x][y - 1]); if (x && y) opts.push(P[x - 1][y - 1]); P[x][y] = !opts.some(Boolean); } } return P; };
  /* domino-placing game on an R×C board: memoised win/lose on bitmasks (R*C <= 20) */
  L.dominoGame = (R, C) => {
    const N = R * C, moves = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; if (c + 1 < C) moves.push((1 << i) | (1 << (i + 1))); if (r + 1 < R) moves.push((1 << i) | (1 << (i + C))); }
    const memo = new Int8Array(1 << N); // 0 unknown, 1 win for player to move, 2 lose
    function win(mask) {
      if (memo[mask]) return memo[mask] === 1;
      let w = false;
      for (const m of moves) if (!(mask & m) && !win(mask | m)) { w = true; break; }
      memo[mask] = w ? 1 : 2; return w;
    }
    return { moves, win, N };
  };

  /* ---------- exact fractions (BigInt) ---------- */
  const big = (x) => BigInt(x);
  const bgcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { [a, b] = [b, a % b]; } return a; };
  function Fr(n, d = 1n) { n = big(n); d = big(d); if (d < 0n) { n = -n; d = -d; } const g = bgcd(n, d) || 1n; return { n: n / g, d: d / g }; }
  Fr.add = (x, y) => Fr(x.n * y.d + y.n * x.d, x.d * y.d);
  Fr.mul = (x, y) => Fr(x.n * y.n, x.d * y.d);
  Fr.div = (x, y) => Fr(x.n * y.d, x.d * y.n);
  Fr.inv = (x) => Fr(x.d, x.n);
  Fr.num = (x) => Number(x.n) / Number(x.d);
  Fr.str = (x) => (x.d === 1n ? String(x.n) : x.n + '/' + x.d);
  Fr.eq = (x, y) => x.n === y.n && x.d === y.d;
  L.Fr = Fr;
  L.inversions = (a) => { let k = 0; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] > a[j]) k++; return k; };
  L.gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };

  if (typeof module === 'object' && module.exports) module.exports = L;

  /* =================================================================
     PART 2 · the lab UI
     ================================================================= */
  const JB = root && root.JB;
  if (!JB || !JB.labs) return;
  const esc = JB.esc;
  const tx = (s) => `<span class="mi">${esc(s)}</span>`;
  const RM = () => JB.reducedMotion();
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const chHref = (ch) => '#ch-' + String(ch).replace(/^ch/, '');
  const chNum = (ch) => +String(ch).replace(/^ch/, '');
  let live = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); live.push(() => clearTimeout(t)); return t; };
  function teardown() { live.forEach((f) => { try { f(); } catch (e) { /* ignore */ } }); live = []; }
  JB.on('beforeroute', teardown);
  const ring = (n, r, cx, cy, start = -Math.PI / 2) => Array.from({ length: n }, (_, i) => ({ x: cx + r * Math.cos(start + (2 * Math.PI * i) / n), y: cy + r * Math.sin(start + (2 * Math.PI * i) / n) }));
  const svgPt = (svg, e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 }; };
  const store = { get: () => ((JB.store.get('labs', {}) || {}).comb || {}), set: (patch) => JB.store.update('labs', {}, (s) => { s.comb = Object.assign({}, s.comb, patch); }) };

  const WB = [
    { id: 'boards', title: 'Boards', sub: 'Colourings and tilings', ch: 'ch09', icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>' },
    { id: 'inv', title: 'Invariants', sub: 'What changes, what never does', ch: 'ch07', icon: '<path d="M3 17l5-5 4 3 8-9"/><path d="M3 21h18"/>' },
    { id: 'graphs', title: 'Graphs', sub: 'Build, colour, traverse', ch: 'ch11', icon: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.3 7l7.3.3M7.3 8.2l3.6 7.6M16.8 9.2L13 15.8"/>' },
    { id: 'games', title: 'Games', sub: 'Play, lose, find the P-positions', ch: 'ch10', icon: '<circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><circle cx="12" cy="8" r="3"/>' },
  ];
  const wbIcon = (w) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${w.icon}</svg>`;

  /* =================================================================
     PRESETS
     ================================================================= */
  const P = [];
  const add = (wb, def) => P.push(Object.assign({ wb }, def));

  /* ---------- Boards ---------- */
  add('boards', { id: 'mutilated', title: 'The mutilated chessboard', ch: 'ch09', problems: ['ex:col-mutil', 'pr:col1', 'pr:col11'],
    notice: 'Every domino covers one light and one dark cell. Count what is left after the cuts.',
    why: 'Two neighbouring cells always have opposite colours, so every domino covers one light and one dark cell. Removing a1 and h8 removes two dark cells and leaves 30 dark and 32 light: 31 dominoes would need 31 of each. When the two removed cells have different colours (a1 and h1) a tiling always exists: this is Gomory’s theorem, and the solver finds one.',
    R: 8, C: 8, colouring: 'chess', types: ['domino'],
    scen: [{ label: 'Remove a1 and h8', cells: [[8, 1], [1, 8]] }, { label: 'a1 and h1', cells: [[8, 1], [8, 8]] }, { label: 'a1 and c1', cells: [[8, 1], [8, 3]] }] });
  add('boards', { id: 'seven', title: '7×7 minus one cell', ch: 'ch09', problems: ['ex:col-seven', 'pr:col2'],
    notice: 'The corner colour has one cell more. Which cells can you remove and still tile with dominoes?',
    why: 'A 7×7 chessboard has 25 cells of the corner colour and 24 of the other. Each domino covers one of each, so 24 dominoes cover 24 + 24 cells and the removed cell must have the corner colour. Every such cell really works: remove one, then ask the solver.',
    R: 7, C: 7, colouring: 'chess', types: ['domino'],
    scen: [{ label: 'Remove a corner', cells: [[1, 1]] }, { label: 'Remove (1,2)', cells: [[1, 2]] }, { label: 'Remove the centre', cells: [[4, 4]] }, { label: 'Remove (2,4)', cells: [[2, 4]] }] });
  add('boards', { id: 'bars8', title: '1×3 bars on 8×8 minus one', ch: 'ch09', problems: ['ex:col-bars8', 'pr:col14', 'pr:col13'],
    notice: 'A bar covers three consecutive diagonals, so it covers one cell of every colour. Then try the mirror colouring.',
    why: 'With colour (i+j) mod 3 every bar covers one cell of each colour, so the 63 covered cells are 21 + 21 + 21. The board has 22 cells of colour 0, so the removed cell has i+j ≡ 0. The mirror colouring (i−j) mod 3 forces i−j ≡ 0 as well, so i and j are both multiples of 3: only (3,3), (3,6), (6,3) and (6,6) survive, and each of them works. Try (2,7): it passes the first colouring and fails the second.',
    R: 8, C: 8, colouring: 'diag3', types: ['tromI'], colourings: ['diag3', 'anti3'],
    scen: [{ label: 'Remove (3,3)', cells: [[3, 3]] }, { label: 'Remove (1,1)', cells: [[1, 1]] }, { label: 'Remove (2,7)', cells: [[2, 7]] }] });
  add('boards', { id: 'l55', title: 'L-trominoes on 5×5 minus one', ch: 'ch09', problems: ['ex:col-55', 'pr:col15'],
    notice: 'Mark the nine cells with both coordinates odd. Can one L ever cover two of them?',
    why: 'Every L-tromino lies inside a 2×2 square, and every 2×2 square contains exactly one marked cell. So eight trominoes cover at most 8 of the 9 marked cells, and the removed cell must be marked. All nine marked cells work: corners, side middles and the centre.',
    R: 5, C: 5, colouring: 'oddodd', types: ['tromL'],
    scen: [{ label: 'Remove a corner', cells: [[1, 1]] }, { label: 'Remove the centre', cells: [[3, 3]] }, { label: 'Remove (1,3)', cells: [[1, 3]] }, { label: 'Remove (2,2)', cells: [[2, 2]] }] });
  add('boards', { id: 'j2010', title: 'JBMO 2010: L-trominoes and 2×2 squares', ch: 'ch09', problems: ['ex:col-j2010', 'paper-2010-p4', 'pr:col15'],
    notice: 'Twenty marked cells, and no tile covers two of them. How many 2×2 squares can a tiling of 9×7 use?',
    why: 'With a L-tiles and n squares, 3a + 4n = 63, so 3 divides n. Each tile covers at most one of the 20 marked cells, so a + n ≥ 20; with a = 21 − 4n/3 this gives n ≤ 3. Hence n = 0 or n = 3, and both occur: ask the solver for each.',
    R: 9, C: 7, colouring: 'oddodd', types: ['tromL', 'sq2'],
    solve: [{ label: 'n = 0', min: { sq2: 0 }, max: { sq2: 0 } }, { label: 'n = 3', min: { sq2: 3 }, max: { sq2: 3 } }, { label: 'n = 6', min: { sq2: 6 }, max: { sq2: 6 } }] });
  add('boards', { id: 'bars4', title: 'Fifteen 1×4 bars and one 2×2', ch: 'ch09', problems: ['ex:col-bars4', 'pr:col12'],
    notice: 'Four colours along the diagonals: a bar takes one of each. What does the square take?',
    why: 'Colour (i,j) by (i+j) mod 4. Each colour occurs 16 times and every bar covers four consecutive diagonals, one cell of each colour, so fifteen bars cover 15 of each. The square would then have to cover one cell of each colour, but a 2×2 square covers the diagonals i+j, i+j+1, i+j+1, i+j+2: one colour twice.',
    R: 8, C: 8, colouring: 'diag4', types: ['bar4', 'sq2'],
    solve: [{ label: 'exactly one square', min: { sq2: 1 }, max: { sq2: 1 } }, { label: 'bars only', min: {}, max: { sq2: 0 } }] });
  add('boards', { id: 't10', title: 'T-tetrominoes and parity', ch: 'ch09', problems: ['ex:col-T10', 'pr:col8', 'pr:col16'],
    notice: 'A T covers 3 + 1 cells of the two colours. Watch the difference dark − light.',
    why: 'On a chessboard a T covers three cells of one colour and one of the other, so it changes (dark − light) by +2 or −2. Twenty-five such numbers add up to 2 × (a sum of 25 odd numbers ±1), which is 2 × odd, never 0. But a 10×10 board has dark − light = 0. On 4×4 or 8×8 the number of T’s is even and tilings exist.',
    R: 10, C: 10, colouring: 'chess', types: ['tetT'],
    sizes: [[4, 4], [8, 8], [10, 10], [6, 6]] });
  add('boards', { id: 'l4', title: 'L-tetrominoes on 6×6', ch: 'ch09', problems: ['ex:col-L4', 'pr:col9'],
    notice: 'Colour the columns alternately. How many dark cells can one L cover?',
    why: 'With columns coloured alternately, an L-tetromino covers three cells of one colour and one of the other: an odd number of dark cells. Nine pieces cover an odd number of dark cells, but the 6×6 board has 18. So no tiling exists. (On 4×4 or 4×6 the number of pieces is even, and tilings exist.)',
    R: 6, C: 6, colouring: 'cols', types: ['tetL'], sizes: [[6, 6], [4, 4], [4, 6], [8, 8]] });
  add('boards', { id: 'l3n', title: '3×n by L-trominoes', ch: 'ch09', problems: ['ex:col-3n', 'pr:col4', 'ex:col-nn'],
    notice: 'Change n and ask the solver. Look at the two left corners: what do they force?',
    why: 'The pieces covering the top-left and bottom-left corners must lie in the first two columns, and together they fill all six cells there. So a tiling of 3×n peels off a 3×2 block and leaves 3×(n−2). Repeating, n must be even, and for even n the 3×2 blocks tile the board.',
    R: 3, C: 6, colouring: 'chess', types: ['tromL'], sizes: [[3, 2], [3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [3, 9]] });
  add('boards', { id: 'board-free', title: 'Free board', ch: 'ch09', problems: ['ex:col-fault', 'pr:col7', 'ex:col-stair'],
    notice: 'Any size, any colouring, any tile. Paint your own colouring and look for the counting argument.',
    why: 'The method of the chapter: find a colouring (or weights) for which every tile covers the same pattern, then compare with the board. If the board’s counts disagree, no tiling exists, however clever.',
    R: 6, C: 6, colouring: 'chess', types: ['domino', 'tromI', 'tromL', 'bar4', 'sq2', 'tetT', 'tetL'], free: true });

  /* ---------- Invariants and monovariants ---------- */
  const F = L.Fr;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  add('inv', { id: 'absdiff', title: 'Replace a, b by |a − b|', ch: 'ch07', problems: ['ex:inv-absdiff', 'pr:inv1'], kind: 'inv',
    notice: 'Tap two numbers to replace them by their difference. One number will be left. Can it be 0?',
    q: 'Which quantity never changes?', answer: 'par',
    why: 'Since |a − b| ≡ a + b (mod 2), each move changes the sum by an even amount, so the parity of the sum never changes. Here 1 + 2 + … + 10 = 55 is odd, so the last number is odd and never 0. (The book does 1, …, 2026: the same argument, and 1 is reachable.)',
    view: 'nums', init: () => ({ v: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }), combine: (a, b) => [Math.abs(a - b)],
    cands: [{ id: 'sum', label: 'The sum', f: (s) => sum(s.v) }, { id: 'par', label: 'Parity of the sum (0 = even, 1 = odd)', f: (s) => sum(s.v) % 2 },
      { id: 'max', label: 'The largest number', f: (s) => Math.max(...s.v) }, { id: 'ev', label: 'How many numbers are even', f: (s) => s.v.filter((x) => x % 2 === 0).length }],
    end: (s) => (s.v.length === 1 ? `One number is left: ${s.v[0]}. It is odd, as the parity of the sum said.` : null) });
  add('inv', { id: 'abab', title: 'Replace a, b by a + b + ab', ch: 'ch07', problems: ['ex:inv-ab', 'pr:inv9', 'pr:inv1'], kind: 'inv',
    notice: 'Start with 1, ½, …, ⅙. Whatever order you choose, the last number is the same. Why?',
    q: 'Which quantity never changes?', answer: 'p1',
    why: 'Since 1 + (a + b + ab) = (1 + a)(1 + b), the product of all the numbers 1 + x never changes. At the start it is 2 · 3/2 · 4/3 · … · 7/6 = 7, so the last number x satisfies 1 + x = 7: it is 6, whatever you do. With 1, ½, …, 1/100 the same telescoping gives 100.',
    view: 'nums', init: () => ({ v: [1, 2, 3, 4, 5, 6].map((k) => F(1, k)) }), frac: true,
    combine: (a, b) => [F.add(F.add(a, b), F.mul(a, b))],
    cands: [{ id: 'sum', label: 'The sum', f: (s) => s.v.reduce((x, y) => x + F.num(y), 0) },
      { id: 'prod', label: 'The product', f: (s) => s.v.reduce((x, y) => x * F.num(y), 1) },
      { id: 'p1', label: 'The product of all ' + tx('(1+x)'), f: (s) => F.num(s.v.reduce((x, y) => F.mul(x, F.add(y, F(1))), F(1))) },
      { id: 'cnt', label: 'How many numbers are left', f: (s) => s.v.length }],
    end: (s) => (s.v.length === 1 ? `One number is left: ${F.str(s.v[0])}. Try again in another order: it is always 6.` : null) });
  add('inv', { id: 'resist', title: 'Segments: replace a, b by ab/(a+b)', ch: 'ch07', problems: ['ex:inv-sl14c1'], kind: 'inv',
    notice: 'Like resistors in parallel. The final length does not depend on the order. Find the hidden quantity.',
    q: 'Which quantity never changes?', answer: 'rec',
    why: 'Since 1 / (ab/(a+b)) = (a+b)/(ab) = 1/a + 1/b, the sum of the reciprocals never changes. Here 1 + 1/2 + 1/3 + 1/6 = 2, so the last segment always has length 1/2.',
    view: 'nums', init: () => ({ v: [1, 2, 3, 6].map((k) => F(k)) }), frac: true,
    combine: (a, b) => [F.div(F.mul(a, b), F.add(a, b))],
    cands: [{ id: 'sum', label: 'The total length', f: (s) => s.v.reduce((x, y) => x + F.num(y), 0) },
      { id: 'rec', label: 'The sum of the reciprocals ' + tx('\\sum 1/x'), f: (s) => F.num(s.v.reduce((x, y) => F.add(x, F.inv(y)), F(0))) },
      { id: 'max', label: 'The longest segment', f: (s) => Math.max(...s.v.map(F.num)) },
      { id: 'prod', label: 'The product of the lengths', f: (s) => s.v.reduce((x, y) => x * F.num(y), 1) }],
    end: (s) => (s.v.length === 1 ? `One segment is left, of length ${F.str(s.v[0])}.` : null) });
  add('inv', { id: 'chameleons', title: 'The chameleons', ch: 'ch07', problems: ['ex:inv-chameleons'], kind: 'inv',
    notice: '13 grey, 15 brown, 17 crimson. When two of different colours meet, both take the third colour. Can all 45 end up alike?',
    q: 'Which quantity never changes?', answer: 'gb',
    why: 'Each meeting changes two counts by −1 and the third by +2, so every difference of two counts changes by 0 or ±3: the differences mod 3 never change. All alike would need two counts equal to 0, a difference ≡ 0 (mod 3). But 13 − 15, 15 − 17 and 13 − 17 are all non-zero mod 3. So it never happens.',
    view: 'cham', init: () => ({ c: [13, 15, 17] }),
    cands: [{ id: 'g', label: 'Number of grey ones', f: (s) => s.c[0] }, { id: 'gb', label: '(grey − brown) mod 3', f: (s) => (((s.c[0] - s.c[1]) % 3) + 3) % 3 },
      { id: 'gpb', label: 'grey + brown', f: (s) => s.c[0] + s.c[1] }, { id: 'bp', label: 'Parity of brown', f: (s) => s.c[1] % 2 }],
    end: (s) => (s.c.filter((x) => x === 0).length >= 2 ? 'All the same colour!' : null) });
  add('inv', { id: 'chips', title: 'Chips on a strip', ch: 'ch07', problems: ['ex:inv-chips', 'pr:inv12'], kind: 'inv',
    notice: 'Split: one chip on cell k becomes two on k + 1. Merge: the reverse. Can you reach one chip on each of cells 2…8?',
    q: 'Which quantity never changes?', answer: 'w',
    why: 'Give a chip on cell k the weight 1/2^k. One chip on k weighs as much as two chips on k + 1, so both moves keep the total weight W = 1/2. One chip on each of the cells 2, …, 8 weighs 1/2 − 1/256, so it is out of reach; add one more chip on cell 8 and W = 1/2 again, and that position is reachable.',
    view: 'strip', init: () => ({ c: [0, 1, 0, 0, 0, 0, 0, 0, 0] }),
    cands: [{ id: 'n', label: 'Number of chips', f: (s) => sum(s.c) }, { id: 'w', label: 'Weight ' + tx('W=\\sum 2^{-k}') + ' (over all chips)', f: (s) => s.c.reduce((x, c, k) => x + c / 2 ** k, 0), show: (s) => { const n = s.c.reduce((x, c, k) => x + c * 2 ** (8 - k), 0); return F.str(F(n, 256)); } },
      { id: 'far', label: 'The furthest occupied cell', f: (s) => s.c.reduce((m, c, k) => (c ? k : m), 0) }, { id: 'odd', label: 'Chips on odd cells', f: (s) => s.c.reduce((x, c, k) => x + (k % 2 ? c : 0), 0) }],
    end: (s) => { const a = s.c.every((c, k) => (k >= 2 ? c === 1 : c === 0)); const b = s.c.every((c, k) => (k >= 2 && k < 8 ? c === 1 : k === 8 ? c === 2 : c === 0)); return b ? 'Reached: one chip on each of 2…7 and two on 8 (weight 1/2).' : a ? 'Reached one chip on each of 2…8?! (impossible)' : null; } });
  add('inv', { id: 'rowcol', title: 'Flip a row or a column', ch: 'ch07', problems: ['ex:inv-rowcol', 'pr:inv14', 'pr:inv4', 'pr:inv8'], kind: 'inv',
    notice: 'A move recolours a whole row or column. Can you reach a board with exactly one black cell?',
    q: 'Which quantity never changes?', answer: 'q',
    why: 'A row or column meets any 2×2 square in 0 or 2 of its cells, so the number of black cells in every 2×2 square keeps its parity. It starts even (0). A board with exactly one black cell has a 2×2 square with one black cell: unreachable. In fact the boards you can reach are exactly those in which every 2×2 square has an even number of black cells.',
    view: 'flip', init: () => ({ g: Array.from({ length: 8 }, () => new Array(8).fill(0)) }),
    cands: [{ id: 'b', label: 'Number of black cells', f: (s) => sum(s.g.map(sum)) }, { id: 'r1', label: 'Black cells in the top row', f: (s) => sum(s.g[0]) },
      { id: 'q', label: 'Black cells in the top-left 2×2, mod 2', f: (s) => (s.g[0][0] + s.g[0][1] + s.g[1][0] + s.g[1][1]) % 2 }, { id: 'dg', label: 'Black cells on the main diagonal', f: (s) => s.g.reduce((a, r, i) => a + r[i], 0) }] });
  add('inv', { id: 'hexagon', title: 'Numbers on a hexagon', ch: 'ch07', problems: ['ex:inv-hexagon', 'pr:inv10'], kind: 'inv',
    notice: 'Tap a side to add 1 to its two ends. Can all six numbers become equal?',
    q: 'Which quantity never changes?', answer: 'alt',
    why: 'Let W = x₁ − x₂ + x₃ − x₄ + x₅ − x₆. Neighbours carry opposite signs, so every move changes W by +1 − 1 = 0. At the start W = 2, while six equal numbers give W = 0. So they never become equal.',
    view: 'hex', init: () => ({ v: [1, 0, 1, 0, 0, 0] }),
    cands: [{ id: 'sum', label: 'The sum', f: (s) => sum(s.v) }, { id: 'alt', label: 'Alternating sum ' + tx('x_1-x_2+x_3-x_4+x_5-x_6'), f: (s) => s.v[0] - s.v[1] + s.v[2] - s.v[3] + s.v[4] - s.v[5] },
      { id: 'spread', label: 'Largest − smallest', f: (s) => Math.max(...s.v) - Math.min(...s.v) }, { id: 'z', label: 'How many zeros', f: (s) => s.v.filter((x) => !x).length }],
    end: (s) => (s.v.every((x) => x === s.v[0]) ? 'All six are equal?!' : null) });
  add('inv', { id: 'swaps', title: 'Swaps and the parity of a permutation', ch: 'ch07', problems: ['ex:inv-swaps', 'pr:inv7'], kind: 'inv',
    notice: 'Swap any two numbers. After an odd number of swaps, can the row be sorted again?',
    q: 'Which quantity never changes?', answer: 'pm',
    why: 'Every swap changes the number of inversions by an odd amount (swapping the entries in places i < j changes it by 2m + 1, where m counts what lies between them). So inversions + moves keeps its parity. The sorted row has 0 inversions, so it can only come back after an even number of swaps; 10, 9, …, 1 has 45 inversions, so it needs an odd number.',
    view: 'perm', init: () => ({ a: [1, 2, 3, 4, 5, 6, 7, 8], m: 0 }),
    cands: [{ id: 'inv', label: 'Number of inversions', f: (s) => L.inversions(s.a) }, { id: 'ip', label: 'Parity of the inversions', f: (s) => L.inversions(s.a) % 2 },
      { id: 'pm', label: 'Parity of (inversions + moves)', f: (s) => (L.inversions(s.a) + s.m) % 2 }, { id: 'p1', label: 'Position of the 1', f: (s) => s.a.indexOf(1) + 1 }] });
  add('inv', { id: 'gcd', title: 'Subtract the smaller from the larger', ch: 'ch08', problems: ['pr:mono1'], kind: 'inv',
    notice: 'Tap two different numbers: the larger becomes their difference. The moves must stop. Where?',
    q: 'Which quantity never changes?', answer: 'g',
    why: 'Replacing a by a − b keeps every common divisor of the numbers, so the gcd never changes (an invariant), while the sum strictly falls (a monovariant), so the moves stop. They stop when all numbers are equal, and then each equals the gcd: 6 here.',
    view: 'nums', init: () => ({ v: [12, 18, 30, 42] }), keep: true,
    combine: (a, b) => (a === b ? null : a > b ? [a - b, b] : [a, b - a]),
    cands: [{ id: 'sum', label: 'The sum', f: (s) => sum(s.v) }, { id: 'g', label: 'The gcd of all the numbers', f: (s) => s.v.reduce(L.gcd) },
      { id: 'max', label: 'The largest number', f: (s) => Math.max(...s.v) }, { id: 'm4', label: 'How many are multiples of 4', f: (s) => s.v.filter((x) => x % 4 === 0).length }],
    end: (s) => (s.v.every((x) => x === s.v[0]) ? `Stuck: all equal to ${s.v[0]}, the gcd.` : null) });
  add('inv', { id: 'piles', title: 'Levelling piles', ch: 'ch08', problems: ['ex:mono-piles'], kind: 'mono',
    notice: 'Tap two piles that differ by at least 2: one stone moves from the larger to the smaller. Why must this stop?',
    q: 'Which quantity strictly decreases at every move?', answer: 'sq',
    why: 'Moving a stone from a pile of a to a pile of b (a ≥ b + 2) changes the sum of squares by (a−1)² + (b+1)² − a² − b² = −2(a − b − 1) ≤ −2. A non-negative integer cannot fall forever, so the moves stop, and they stop exactly when all piles are within 1 of each other.',
    view: 'piles', init: () => ({ p: [9, 1, 6, 2, 7] }),
    cands: [{ id: 'tot', label: 'Total number of stones', f: (s) => sum(s.p) }, { id: 'sq', label: 'Sum of the squares of the piles', f: (s) => sum(s.p.map((x) => x * x)) },
      { id: 'max', label: 'The largest pile', f: (s) => Math.max(...s.p) }, { id: 'one', label: 'Piles with a single stone', f: (s) => s.p.filter((x) => x === 1).length }],
    end: (s) => (Math.max(...s.p) - Math.min(...s.p) <= 1 ? 'No move left: all piles are within 1 of each other.' : null) });
  add('inv', { id: 'signs', title: 'Flip a row with a negative sum', ch: 'ch08', problems: ['ex:mono-signs'], kind: 'mono',
    notice: 'You may flip the signs of a row or column whose sum is negative. Can you make every line sum non-negative?',
    q: 'Which quantity strictly increases at every move?', answer: 'tot',
    why: 'Flipping a line with sum −s < 0 changes the total of the table by +2s > 0. The table has only finitely many sign patterns, so the total takes finitely many values and cannot rise forever: the moves stop, and when they do every row and column has a non-negative sum.',
    view: 'signs', init: () => ({ g: [[3, -4, 2, -1, -2], [-5, 1, -2, 4, -1], [2, -3, -1, -2, 6], [-1, 2, -4, 1, -3]] }),
    cands: [{ id: 'tot', label: 'Sum of all the numbers', f: (s) => sum(s.g.map(sum)) }, { id: 'neg', label: 'How many entries are negative', f: (s) => s.g.flat().filter((x) => x < 0).length },
      { id: 'r1', label: 'Sum of the first row', f: (s) => sum(s.g[0]) }, { id: 'max', label: 'The largest entry', f: (s) => Math.max(...s.g.flat()) }],
    end: (s) => (s.g.every((r) => sum(r) >= 0) && s.g[0].every((_, j) => sum(s.g.map((r) => r[j])) >= 0) ? 'Done: every row and column has a non-negative sum.' : null) });
  add('inv', { id: 'sorting', title: 'Fix one wrong pair at a time', ch: 'ch08', problems: ['pr:mono2'], kind: 'mono',
    notice: 'Swap two numbers that are in the wrong order (larger on the left). Why can you not go on forever?',
    q: 'Which quantity strictly decreases at every move?', answer: 'inv',
    why: 'Swapping a larger number on the left with a smaller one on the right removes their own inversion, and every number between them loses as many inversions as it gains, or more. So the number of inversions strictly falls, from at most C(n,2), and the row is sorted after at most C(n,2) moves.',
    view: 'perm', sortOnly: true, init: () => ({ a: [5, 8, 2, 7, 1, 6, 3, 4], m: 0 }),
    cands: [{ id: 'inv', label: 'Number of inversions', f: (s) => L.inversions(s.a) }, { id: 'p1', label: 'Position of the 1', f: (s) => s.a.indexOf(1) + 1 },
      { id: 'fix', label: 'Numbers already in their place', f: (s) => s.a.filter((x, i) => x === i + 1).length }, { id: 'ip', label: 'Parity of the inversions', f: (s) => L.inversions(s.a) % 2 }],
    end: (s) => (s.a.every((x, i) => x === i + 1) ? `Sorted after ${s.m} moves.` : null) });

  /* ---------- Graphs ---------- */
  const K = (n) => { const E = []; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) E.push({ a, b, col: 0 }); return E; };
  add('graphs', { id: 'ramsey6', title: 'R(3,3) = 6: colour K₆', ch: 'ch11', problems: ['ex:col-goodman', 'ex:graph-goodman', 'pr:graph17', 'pr:php15', 'ex:graph-r34'],
    notice: 'Colour all 15 edges red or blue with no one-colour triangle. Tap an edge to colour it.',
    why: 'Look at one vertex: it has 5 edges, so by pigeonhole 3 of them share a colour, say red, going to A, B, C. If any edge of ABC is red it closes a red triangle; if none is, ABC is a blue triangle. So K₆ always has a one-colour triangle, while K₅ can avoid one (pentagon red, pentagram blue). Goodman’s count gives even more: at least two such triangles.',
    graph: () => ({ V: ring(6, 185, 250, 250), E: K(6) }), mode: 'colour', ramsey: true });
  add('graphs', { id: 'ramsey5', title: 'K₅ without a one-colour triangle', ch: 'ch11', problems: ['ex:col-goodman', 'pr:graph17'],
    notice: 'Five vertices are not enough to force a monochromatic triangle. Find the colouring.',
    why: 'Colour the five sides of the pentagon red and the five diagonals (the pentagram) blue. Any triangle uses two vertices that are neighbours and two that are not, so it has a side and a diagonal: never one colour. That is why R(3,3) = 6 and not 5.',
    graph: () => ({ V: ring(5, 185, 250, 255), E: K(5) }), mode: 'colour', ramsey: true });
  add('graphs', { id: 'handshake', title: 'Handshakes and degrees', ch: 'ch11', problems: ['pr:graph1', 'ex:graph-couples', 'pr:graph2'],
    notice: 'Add edges and watch the degree sum. Can you ever get an odd number of odd vertices?',
    why: 'Every edge has two ends, so the degrees add up to 2 × (number of edges), an even number. Hence the number of odd-degree vertices is even. Fifteen people with exactly 3 friends each would give a degree sum 45, which is odd: impossible.',
    graph: () => ({ V: ring(6, 170, 250, 250), E: [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 0, b: 3 }, { a: 2, b: 4 }] }), mode: 'build' });
  add('graphs', { id: 'squares', title: 'Neighbours that sum to a square', ch: 'ch11', problems: ['ex:graph-squares', 'mock-7-p2'],
    notice: 'Join two numbers from 1 to 15 when their sum is a square. Can you walk through all of them? Around a circle?',
    why: 'Vertex 8 has only one neighbour (1) and vertex 9 only one (7). A path through every vertex must therefore start at 8 and end at 9, and one exists: 8, 1, 15, 10, 6, 3, 13, 12, 4, 5, 11, 14, 2, 7, 9. Around a circle every number needs two neighbours, which 8 does not have.',
    graph: () => { const V = ring(15, 200, 250, 250).map((p, i) => Object.assign(p, { label: String(i + 1) })); const E = []; for (let a = 1; a <= 15; a++) for (let b = a + 1; b <= 15; b++) if ([4, 9, 16, 25].includes(a + b)) E.push({ a: a - 1, b: b - 1 }); return { V, E }; }, mode: 'build', ham: true });
  add('graphs', { id: 'gears', title: 'Gears and odd cycles', ch: 'ch11', problems: ['ex:graph-gears', 'pr:graph6'],
    notice: 'Meshing gears turn in opposite directions: a 2-colouring. Twenty-five gears in a ring: do they turn?',
    why: 'Gears can turn exactly when the graph is bipartite: colour by the direction of turning. A graph is bipartite exactly when it has no odd cycle, and a ring of 25 gears is a cycle of odd length, so the 2-colouring fails somewhere and the ring is jammed. Delete one gear and it turns.',
    graph: () => ({ V: ring(25, 205, 250, 250), E: Array.from({ length: 25 }, (_, i) => ({ a: i, b: (i + 1) % 25 })) }), mode: 'build', overlay: 'bip' });
  add('graphs', { id: 'strokes', title: 'Strokes of the pen', ch: 'ch11', problems: ['ex:graph-strokes', 'pr:graph3', 'pr:graph12', 'mock-23-p2'],
    notice: 'A 4×4 grid of points with 24 unit segments. How many strokes do you need to draw it all?',
    why: 'Every odd vertex is an end of some stroke, and a stroke has only two ends. The grid has 8 odd vertices (the middle points of the sides), so at least 4 strokes are needed, and pairing the odd vertices shows 4 suffice. A connected graph can be drawn in one stroke exactly when it has 0 or 2 odd vertices.',
    graph: () => { const V = [], E = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) V.push({ x: 85 + c * 110, y: 85 + r * 110 }); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const i = r * 4 + c; if (c < 3) E.push({ a: i, b: i + 1 }); if (r < 3) E.push({ a: i, b: i + 4 }); } return { V, E }; }, mode: 'build', overlay: 'euler' });
  add('graphs', { id: 'petersen', title: 'The Petersen graph', ch: 'ch11', problems: ['ex:graph-petersen', 'ex:graph-evencycle'],
    notice: 'Everybody has 3 friends, no triangle, no two people with two common friends. Check the shortest cycle.',
    why: 'With degree 3 and no cycles of length 3 or 4, a vertex has 3 neighbours and these have 6 further neighbours, all different: at least 1 + 3 + 6 = 10 vertices. The Petersen graph reaches 10: its shortest cycle has length 5.',
    graph: () => { const o = ring(5, 200, 250, 255), i = ring(5, 92, 250, 255); const V = o.concat(i); const E = []; for (let k = 0; k < 5; k++) { E.push({ a: k, b: (k + 1) % 5 }); E.push({ a: k, b: k + 5 }); E.push({ a: k + 5, b: ((k + 2) % 5) + 5 }); } return { V, E }; }, mode: 'build', overlay: 'cycle' });
  add('graphs', { id: 'tournament', title: 'A tournament', ch: 'ch11', problems: ['pr:mono4', 'ex:graph-tricycle', 'pr:graph5', 'pr:graph10', 'pr:graph16', 'paper-2000-p4'],
    notice: 'Every pair played once; the arrow points at the loser. Tap an edge to change the result. Is there always a chain through everyone?',
    why: 'Yes: insert the players one by one into a chain P₁ → P₂ → … (each beat the next). A new player goes in front of the first player he beat, or at the end; the arrows before and after him fit. A tournament has no cyclic triple exactly when it is transitive, which happens exactly when all scores are different.',
    graph: () => { const V = ring(5, 185, 250, 255); const E = []; for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) E.push(Math.random() < 0.5 ? { a, b } : { a: b, b: a }); return { V, E }; }, mode: 'orient', directed: true });
  add('graphs', { id: 'complement', title: 'A graph or its complement', ch: 'ch11', problems: ['ex:graph-complement'],
    notice: 'This graph is disconnected. Take the complement. Try to make both disconnected.',
    why: 'If G is disconnected, take two vertices u, v. If they lie in different components of G, they are adjacent in the complement. If they lie in the same component, pick w in another component: u–w–v is a path in the complement. So the complement is connected.',
    graph: () => ({ V: ring(6, 175, 250, 250), E: [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 0, b: 2 }, { a: 3, b: 4 }] }), mode: 'build', overlay: 'none' });
  add('graphs', { id: 'tree', title: 'Trees, leaves and edges', ch: 'ch11', problems: ['ex:graph-leaves', 'pr:graph2', 'pr:graph9'],
    notice: 'A tree has n − 1 edges. Add a vertex of high degree and count the leaves.',
    why: 'A connected graph with n vertices has a cycle exactly when it has n or more edges, so a tree has n − 1 edges and degree sum 2n − 2. If the largest degree is Δ, the Δ paths leaving that vertex each end at a different leaf, so there are at least Δ leaves.',
    graph: () => { const V = [{ x: 250, y: 250 }, { x: 140, y: 175 }, { x: 360, y: 175 }, { x: 175, y: 370 }, { x: 325, y: 370 }, { x: 55, y: 110 }, { x: 110, y: 60 }, { x: 390, y: 60 }, { x: 445, y: 110 }]; return { V, E: [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 0, b: 3 }, { a: 0, b: 4 }, { a: 1, b: 5 }, { a: 1, b: 6 }, { a: 2, b: 7 }, { a: 2, b: 8 }] }; }, mode: 'build' });
  add('graphs', { id: 'graph-free', title: 'Free graph', ch: 'ch11', problems: ['ex:graph-twenty', 'pr:graph4', 'pr:graph11'],
    notice: 'Tap to add vertices, drag between vertices to add edges. Everything is measured live.',
    why: 'Most graph problems turn on a handful of facts you can watch here: the degree sum is twice the number of edges; a graph is bipartite exactly when it has no odd cycle; it can be drawn in one stroke exactly when it is connected with 0 or 2 odd vertices; a tree has n − 1 edges.',
    graph: () => ({ V: [], E: [] }), mode: 'build' });

  /* ---------- Games ---------- */
  add('games', { id: 'nim', title: 'Nim', ch: 'ch10', problems: ['ex:game-nim', 'pr:game3', 'pr:game12'], game: 'nim',
    notice: 'Take any number of stones from one pile. Whoever takes the last stone wins.',
    why: 'Write the piles in binary and add them without carrying (XOR): the nim-sum. A position is lost for the player to move exactly when the nim-sum is 0. A move changes one pile and so one row, which makes a zero nim-sum non-zero; and from a non-zero nim-sum you can always shrink one pile to make it 0 again.' });
  add('games', { id: 'take-k', title: 'Take 1 to k', ch: 'ch10', problems: ['pr:game1', 'pr:game2'], game: 'take', moves: 'k',
    notice: 'Remove between 1 and k stones. Whoever takes the last stone wins.',
    why: 'The losing positions are the multiples of k + 1. From a multiple of k + 1 every move leaves a non-multiple; from a non-multiple you remove the remainder and leave a multiple. The winner keeps the pile a multiple of k + 1 after each of his moves, answering a removal of m by k + 1 − m.' });
  add('games', { id: 'take-134', title: 'Take 1, 3 or 4', ch: 'ch10', problems: ['ex:game-134', 'pr:game5'], game: 'take', moves: [1, 3, 4],
    notice: 'Remove 1, 3 or 4 stones; last stone wins. The losing positions are not what you first guess.',
    why: 'Build the table from 0 upwards: a position is losing (P) when every move leads to a winning one (N). You get P at 0, 2, 7, 9, 14, 16, …: exactly s ≡ 0 or 2 (mod 7). From those residues every move lands on 6, 4, 3 or 1, 6, 5; from every other residue some move lands on 0 or 2.' });
  add('games', { id: 'take-pow2', title: 'Take a power of 2', ch: 'ch10', problems: ['ex:game-pow2', 'pr:game11'], game: 'take', moves: 'pow2',
    notice: 'Remove 1, 2, 4, 8, … stones; last stone wins. Who wins from 21? From 24?',
    why: 'No power of 2 is a multiple of 3, so from a multiple of 3 every move leaves a non-multiple; and from a non-multiple, removing 1 or 2 stones (both powers of 2) restores a multiple of 3. So the losing positions are exactly the multiples of 3.' });
  add('games', { id: 'race100', title: 'Race to 100', ch: 'ch10', problems: ['ex:game-100'], game: 'race',
    notice: 'Add a number from 1 to 10 to the running total. Whoever makes it exactly 100 wins.',
    why: 'Work backwards. Whoever says 89 wins: the opponent adds 1 to 10 and you reach 100. So 89 is a target, and so are 78, 67, …, 12, 1: the numbers ≡ 1 (mod 11). The first player says 1 and then always answers a by 11 − a.' });
  add('games', { id: 'king', title: 'The king’s walk', ch: 'ch10', problems: ['ex:game-king', 'ex:game-chomp'], game: 'king',
    notice: 'Move the king left, down or diagonally left-down. Whoever reaches the bottom-left corner wins.',
    why: 'Mark the cells whose distances x, y to the corner are both even. The corner is marked; from a marked cell every move makes some distance odd; from any other cell one move (left, down or diagonal) makes both even. The king starts at (7, 7), unmarked, so the first player wins by moving diagonally and staying on marked cells.' });
  add('games', { id: 'divisor', title: 'Subtract a divisor', ch: 'ch10', problems: ['ex:game-divisor', 'pr:game14'], game: 'divisor',
    notice: 'Replace x by x − d, where d divides x and d < x. Who cannot move (at 1) loses.',
    why: 'The losing positions are the odd numbers. At 1 there is no move. From an odd x every divisor is odd, so x − d is even. From an even x, subtracting d = 1 gives an odd number. So the first player wins exactly when the starting number is even.' });
  add('games', { id: 'dominoes', title: 'Domino placing and symmetry', ch: 'ch10', problems: ['ex:game-domino', 'ex:game-table', 'pr:game9'], game: 'dominoes',
    notice: 'Place dominoes in turn; whoever cannot place one loses. Watch where the computer answers.',
    why: 'Turn the board half a turn about its centre. If both sides are even, no domino meets its own image, so the second player copies every move by its image and always has a reply. If exactly one side is even, the first player takes the one domino that is its own image (through the centre), then copies. The computer here plays perfectly and prefers the copying move.' });

  /* =================================================================
     page frame
     ================================================================= */
  const probIds = (ids) => (ids || []).filter((id) => JB.light(id));
  function probList(ids) {
    const ok = probIds(ids);
    if (!ok.length) return '';
    return `<div class="cl-probs"><div class="cl-h">Problems that use this idea</div><div class="cl-plist">${ok.map((id) => JB.ui.probCard(JB.light(id))).join('')}</div></div>`;
  }
  function whyBlock(p, open) {
    return `<details class="cl-why" ${open ? 'open' : ''}><summary>${JB.icon('hint')} Why it works</summary><p>${esc(p.why)}</p>
      <a class="cl-chlink" href="${chHref(p.ch)}">${JB.icon('read')} Chapter ${chNum(p.ch)}: ${esc((JB.chapter(p.ch) || {}).title || 'Read')}</a></details>`;
  }

  function startScreen(el) {
    const s = store.get();
    let tab = WB.some((w) => w.id === s.tab) ? s.tab : 'boards';
    const draw = () => {
      el.innerHTML = `<div class="cl cl-start">
        <header class="cl-hero"><div class="eyebrow">Combinatorics lab</div><h1>Count, colour, move, play</h1>
          <p class="muted">Four workbenches built from Chapters 7–11. Try things with your hands first; the argument usually shows itself in the numbers.</p></header>
        <div class="cl-wbgrid" role="tablist">${WB.map((w) => `<button type="button" role="tab" aria-selected="${w.id === tab}" class="cl-wbcard ${w.id === tab ? 'on' : ''}" data-tab="${w.id}">${wbIcon(w)}<b>${w.title}</b><span>${w.sub}</span></button>`).join('')}</div>
        <div class="cl-pgrid" role="tabpanel">${P.filter((p) => p.wb === tab).map((p) => `<a class="cl-pcard" href="#lab-comb~${p.id}"><b>${esc(p.title)}</b><span>${esc(p.notice)}</span><i>Chapter ${chNum(p.ch)}${probIds(p.problems).length ? ' · ' + probIds(p.problems).length + ' problems' : ''}</i></a>`).join('')}</div>
      </div>`;
      el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; store.set({ tab }); draw(); el.querySelector('.cl-wbcard.on').focus(); }));
    };
    draw();
  }

  function framePage(el, p) {
    const w = WB.find((x) => x.id === p.wb);
    const sibs = P.filter((x) => x.wb === p.wb);
    el.innerHTML = `<div class="cl cl-wb-${p.wb}">
      <nav class="cl-tabs" aria-label="Workbenches">${WB.map((x) => `<a href="#lab-comb~${P.find((q) => q.wb === x.id).id}" class="${x.id === p.wb ? 'on' : ''}" ${x.id === p.wb ? 'aria-current="page"' : ''}>${wbIcon(x)}<span>${x.title}</span></a>`).join('')}</nav>
      <div class="cl-chips" role="list">${sibs.map((x) => `<a role="listitem" class="chip ${x.id === p.id ? 'on' : ''}" href="#lab-comb~${x.id}">${esc(x.title)}</a>`).join('')}</div>
      <header class="cl-head"><div class="eyebrow">${esc(w.title)} · Chapter ${chNum(p.ch)}</div><h1>${esc(p.title)}</h1><p class="cl-notice">${JB.icon('eye')}<span>${esc(p.notice)}</span></p></header>
      <div class="cl-main"><div class="cl-stage" id="cl-stage"></div><aside class="cl-panel" id="cl-panel"></aside></div>
    </div>`;
    store.set({ tab: p.wb });
    return { stage: el.querySelector('#cl-stage'), panel: el.querySelector('#cl-panel') };
  }

  /* =================================================================
     WORKBENCH 1 · Boards
     ================================================================= */
  function boards(stage, panel, p) {
    const S = 40;
    const st = { R: p.R, C: p.C, colouring: p.colouring, paint: null, pk: 3, brush: 0, removed: new Set(), tiles: [], occ: [], sel: [], cursor: 0, mode: 'tile', type: p.types[0], nums: false, scen: 0, solveIdx: 0, msg: '', hist: [] };
    const idx = (r, c) => r * st.C + c;
    const rcOf = (x) => [Math.floor(x / st.C), x % st.C];
    const kOf = () => (st.paint ? st.pk : COLOURINGS[st.colouring].k);
    const colAt = (x) => { if (st.paint) return st.paint[x]; const [r, c] = rcOf(x); return COLOURINGS[st.colouring].f(r + 1, c + 1); };
    const colName = (c) => (!st.paint && COLOURINGS[st.colouring].names ? COLOURINGS[st.colouring].names[c] : 'colour ' + c);
    function rebuildOcc() { st.occ = new Array(st.R * st.C).fill(0); st.tiles.forEach((t, i) => t.cells.forEach((x) => (st.occ[x] = i + 1))); }
    function applyScen(i) {
      st.scen = i; st.removed = new Set(); st.tiles = []; st.sel = []; st.hist = [];
      const sc = p.scen && p.scen[i]; if (sc) sc.cells.forEach(([a, b]) => st.removed.add(idx(a - 1, b - 1)));
      rebuildOcc();
    }
    function resize(R, C) { st.R = R; st.C = C; st.paint = null; if (st.colouring === 'custom') st.colouring = p.colouring; st.cursor = 0; applyScen(-1); }
    applyScen(p.scen ? 0 : -1);

    stage.innerHTML = `<div class="cl-boardwrap"><svg class="cl-board" tabindex="0" role="application" aria-label="Board. Arrow keys move, Enter selects a cell, Delete removes a tile."></svg></div>
      <div class="cl-tools">
        <div class="seg" data-k="mode" role="radiogroup" aria-label="Mode">${[['tile', 'Place tiles'], ['remove', 'Remove cells'], ['paint', 'Paint']].map(([v, l]) => `<button type="button" role="radio" data-v="${v}">${l}</button>`).join('')}</div>
        <div class="cl-tiles-pick" data-k="types"></div>
        <div class="cl-actions"><button class="btn btn-sm" data-a="undo">${JB.icon('back')} Undo</button><button class="btn btn-sm" data-a="clear">${JB.icon('refresh')} Clear tiles</button><button class="btn btn-sm btn-primary" data-a="solve">${JB.icon('target')} Find a tiling</button></div>
      </div>
      <p class="cl-msg" role="status" aria-live="polite"></p>`;
    const svg = stage.querySelector('svg'), msgEl = stage.querySelector('.cl-msg');
    const say = (t, cls) => { msgEl.textContent = t || ''; msgEl.className = 'cl-msg ' + (cls || ''); };

    function cellsSvg() {
      const k = kOf(); let h = '';
      for (let r = 0; r < st.R; r++) for (let c = 0; c < st.C; c++) {
        const x = idx(r, c);
        if (st.removed.has(x)) { h += `<g class="cl-hole"><rect x="${c * S + 2}" y="${r * S + 2}" width="${S - 4}" height="${S - 4}" rx="5"/><path d="M${c * S + 12} ${r * S + 12}L${c * S + S - 12} ${r * S + S - 12}M${c * S + S - 12} ${r * S + 12}L${c * S + 12} ${r * S + S - 12}"/></g>`; continue; }
        const col = colAt(x);
        h += `<rect class="cl-cell k${col} kk${k}" x="${c * S}" y="${r * S}" width="${S}" height="${S}"/>`;
        if (st.colouring === 'oddodd' && !st.paint && col === 1) h += `<circle class="cl-mark" cx="${c * S + S / 2}" cy="${r * S + S / 2}" r="5"/>`;
        if (st.nums) h += `<text class="cl-num" x="${c * S + 5}" y="${r * S + 13}">${col}</text>`;
      }
      return h;
    }
    function tileSvg(t, i, anim, delay) {
      const set = new Set(t.cells); let f = '', d = '';
      for (const x of t.cells) {
        const [r, c] = rcOf(x);
        f += `<rect x="${c * S}" y="${r * S}" width="${S}" height="${S}"/>`;
        const X = c * S, Y = r * S;
        if (r === 0 || !set.has(x - st.C)) d += `M${X} ${Y}H${X + S}`;
        if (r === st.R - 1 || !set.has(x + st.C)) d += `M${X} ${Y + S}H${X + S}`;
        if (c === 0 || !set.has(x - 1)) d += `M${X} ${Y}V${Y + S}`;
        if (c === st.C - 1 || !set.has(x + 1)) d += `M${X + S} ${Y}V${Y + S}`;
      }
      return `<g class="cl-tile ${anim ? 'drop' : ''}" data-i="${i}" style="${anim ? `animation-delay:${delay || 0}ms` : ''}"><g class="cl-tf">${f}</g><path class="cl-te" d="${d}"/></g>`;
    }
    function draw(animFrom = -1, stagger = 0) {
      svg.setAttribute('viewBox', `-3 -3 ${st.C * S + 6} ${st.R * S + 6}`);
      const [cr, cc] = rcOf(st.cursor);
      svg.innerHTML = `<g>${cellsSvg()}</g><rect class="cl-frame" x="0" y="0" width="${st.C * S}" height="${st.R * S}"/>
        <g>${st.tiles.map((t, i) => tileSvg(t, i, animFrom >= 0 && i >= animFrom && !RM(), stagger ? Math.min((i - animFrom) * stagger, 1400) : 0)).join('')}</g>
        <g class="cl-selg">${st.sel.map((x) => { const [r, c] = rcOf(x); return `<rect class="cl-sel" x="${c * S + 3}" y="${r * S + 3}" width="${S - 6}" height="${S - 6}" rx="6"/>`; }).join('')}</g>
        <rect class="cl-cursor" x="${cc * S + 1.5}" y="${cr * S + 1.5}" width="${S - 3}" height="${S - 3}" rx="4"/>`;
      updatePanel();
    }

    /* tile picker + mode */
    const typesEl = stage.querySelector('[data-k="types"]');
    function drawTools() {
      stage.querySelectorAll('[data-k="mode"] button').forEach((b) => { const on = b.dataset.v === st.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      typesEl.innerHTML = st.mode === 'tile' ? p.types.map((t) => `<button type="button" class="chip ${t === st.type ? 'on' : ''}" data-t="${t}" aria-pressed="${t === st.type}">${miniTile(t)}${esc(TILES[t].label)}</button>`).join('')
        : st.mode === 'paint' ? `<span class="muted small">Brush</span>${Array.from({ length: st.pk }, (_, c) => `<button type="button" class="cl-brush k${c} kk${st.pk} ${c === st.brush ? 'on' : ''}" data-b="${c}" aria-label="Colour ${c}">${c}</button>`).join('')}<label class="cl-inl">colours <select data-k="pk">${[2, 3, 4, 5].map((n) => `<option ${n === st.pk ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`
          : '<span class="muted small">Tap cells to cut them out or put them back.</span>';
    }
    function miniTile(t) {
      const o = TILES[t].orients[0], h = Math.max(...o.map((c) => c[0])) + 1, w = Math.max(...o.map((c) => c[1])) + 1;
      return `<svg class="cl-mini" viewBox="0 0 ${w * 6} ${h * 6}" aria-hidden="true">${o.map(([r, c]) => `<rect x="${c * 6 + .5}" y="${r * 6 + .5}" width="5" height="5" rx="1"/>`).join('')}</svg>`;
    }
    stage.querySelector('[data-k="mode"]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.mode = b.dataset.v; st.sel = []; if (st.mode === 'paint' && !st.paint) { const k = COLOURINGS[st.colouring].k; st.pk = Math.max(2, k); st.paint = Array.from({ length: st.R * st.C }, (_, x) => colAt(x)); st.colouring = 'custom'; } drawTools(); draw(); });
    typesEl.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { st.type = b.dataset.t; st.sel = []; drawTools(); draw(); } const br = e.target.closest('[data-b]'); if (br) { st.brush = +br.dataset.b; drawTools(); } });
    typesEl.addEventListener('change', (e) => { if (e.target.dataset.k === 'pk') { st.pk = +e.target.value; st.brush = 0; st.paint = st.paint.map((c) => c % st.pk); drawTools(); draw(); } });

    /* placing */
    function place(cells, type, silent) {
      st.hist.push(st.tiles.slice());
      st.tiles.push({ t: type, cells: cells.slice().sort((a, b) => a - b) }); rebuildOcc(); st.sel = [];
      draw(st.tiles.length - 1);
      if (!silent) JB.fx.tap();
      const free = st.R * st.C - st.removed.size, cov = st.tiles.reduce((a, t) => a + t.cells.length, 0);
      if (cov === free) { say('Tiled: every cell is covered.', 'good'); JB.fx.good(); } else say('');
    }
    function trySel(fromDrag) {
      const need = TILES[st.type].size;
      const rc = st.sel.map(rcOf);
      const allowed = p.types;
      if (fromDrag && st.sel.length > 1) { const m = L.matchTile(rc, allowed); if (m) return place(st.sel, m); if (st.sel.length >= need) return invalid(); return draw(); }
      if (st.sel.length === need) { const m = L.matchTile(rc, allowed.filter((t) => TILES[t].size === need)); if (m) return place(st.sel, m); return invalid(); }
      if (st.sel.length > need) return invalid();
      draw();
    }
    function invalid() { say('That is not a ' + TILES[st.type].label + '. Try again.', 'bad'); st.sel = []; draw(); svg.classList.remove('shake'); void svg.getBoundingClientRect(); if (!RM()) svg.classList.add('shake'); }
    function removeTileAt(x) { const i = st.occ[x] - 1; if (i < 0) return; st.hist.push(st.tiles.slice()); st.tiles.splice(i, 1); rebuildOcc(); draw(); say(''); }
    const adjSel = (x) => !st.sel.length || st.sel.some((y) => { const [a, b] = rcOf(x), [c, d] = rcOf(y); return Math.abs(a - c) + Math.abs(b - d) === 1; });
    function cellFromEvent(e) { const pt = svgPt(svg, e); const c = Math.floor(pt.x / S), r = Math.floor(pt.y / S); return r >= 0 && r < st.R && c >= 0 && c < st.C ? idx(r, c) : -1; }
    let drag = null;
    function down(x) {
      if (x < 0) return;
      st.cursor = x;
      if (st.mode === 'remove') { if (st.removed.has(x)) st.removed.delete(x); else { if (st.occ[x]) { st.tiles.splice(st.occ[x] - 1, 1); } st.removed.add(x); } st.hist = []; rebuildOcc(); st.sel = []; draw(); return; }
      if (st.mode === 'paint') { st.paint[x] = st.brush; drag = { paint: true }; draw(); return; }
      if (st.removed.has(x)) return;
      if (st.occ[x]) { if (!st.sel.length) drag = { rm: x }; return; }
      if (st.sel.includes(x)) { st.sel = st.sel.filter((y) => y !== x); draw(); return; }
      if (!adjSel(x)) st.sel = [];
      st.sel.push(x); drag = { moved: false }; draw();
    }
    function move(x) {
      if (!drag || x < 0) return;
      if (drag.paint) { if (st.paint[x] !== st.brush) { st.paint[x] = st.brush; draw(); } return; }
      if (drag.rm != null) return;
      const maxSize = Math.max(...p.types.map((t) => TILES[t].size));
      if (!st.sel.includes(x) && !st.occ[x] && !st.removed.has(x) && adjSel(x) && st.sel.length < maxSize) { st.sel.push(x); drag.moved = true; draw(); }
    }
    function up(x) {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.paint) return;
      if (d.rm != null) { if (x === d.rm) removeTileAt(x); return; }
      trySel(d.moved);
    }
    svg.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } down(cellFromEvent(e)); });
    svg.addEventListener('pointermove', (e) => { if (drag) move(cellFromEvent(e)); });
    svg.addEventListener('pointerup', (e) => up(cellFromEvent(e)));
    svg.addEventListener('pointercancel', () => { drag = null; });
    svg.addEventListener('keydown', (e) => {
      const [r, c] = rcOf(st.cursor); let n = -1;
      if (e.key === 'ArrowUp') n = idx(Math.max(0, r - 1), c); else if (e.key === 'ArrowDown') n = idx(Math.min(st.R - 1, r + 1), c);
      else if (e.key === 'ArrowLeft') n = idx(r, Math.max(0, c - 1)); else if (e.key === 'ArrowRight') n = idx(r, Math.min(st.C - 1, c + 1));
      if (n >= 0) { e.preventDefault(); st.cursor = n; if (drag && drag.paint) drag = null; draw(); return; }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const x = st.cursor; down(x); up(x); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeTileAt(st.cursor); }
      else if (e.key === 'Escape') { st.sel = []; draw(); }
    });

    stage.querySelector('.cl-actions').addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'undo') { if (st.hist.length) { st.tiles = st.hist.pop(); rebuildOcc(); st.sel = []; draw(); say(''); } else say('Nothing to undo.'); }
      if (b.dataset.a === 'clear') { st.hist.push(st.tiles.slice()); st.tiles = []; st.sel = []; rebuildOcc(); draw(); say(''); }
      if (b.dataset.a === 'solve') solve();
    });
    function solve() {
      const opt = p.solve ? p.solve[st.solveIdx] : { min: {}, max: {} };
      say('Searching…');
      later(() => {
        const t0 = performance.now();
        const res = L.solveTiling({ R: st.R, C: st.C, removed: st.removed, types: p.types.filter((t) => p.free ? t === st.type : true), min: opt.min || {}, max: opt.max || {} });
        const ms = Math.round(performance.now() - t0);
        st.hist.push(st.tiles.slice());
        if (res.status === 'found') {
          st.tiles = res.tiles; rebuildOcc(); st.sel = []; draw(0, 45);
          say(`Found a tiling (${res.steps.toLocaleString('en-GB')} search steps). Look at what each tile covers.`, 'good'); JB.fx.good();
        } else if (res.status === 'none') {
          st.tiles = []; rebuildOcc(); draw();
          say(res.reason === 'area' ? 'No tiling: the number of cells does not fit the tile sizes.' : res.reason === 'count' || res.reason === 'matching' ? 'No tiling exists (checked exactly by matching light cells to dark cells).' : `No tiling exists: the search checked every case (${res.steps.toLocaleString('en-GB')} steps, ${ms} ms).`, 'bad');
        } else {
          st.hist.pop();
          say(`The search stopped after ${res.steps.toLocaleString('en-GB')} steps without a tiling. Too many cases for brute force: this is where the colouring argument earns its keep.`, 'warn');
        }
      }, 30);
    }

    /* panel */
    function updatePanel() {
      const k = kOf(), free = st.R * st.C - st.removed.size;
      const board = L.colourCounts(st.R, st.C, st.removed, colAt, k);
      const cov = new Array(k).fill(0); st.tiles.forEach((t) => t.cells.forEach((x) => cov[colAt(x)]++));
      const sw = (c) => `<i class="cl-sw k${c} kk${k}" aria-hidden="true"></i>`;
      const vecHtml = (v) => v.map((n, c) => (n ? `${sw(c)}${n}` : '')).filter(Boolean).join(' ');
      const types = st.mode === 'tile' || !p.free ? (p.free ? [st.type] : p.types) : [st.type];
      let analysis = '', verdict = '';
      for (const t of types) {
        const vs = L.coverVectors(st.R, st.C, st.removed, t, colAt, k);
        if (!vs.length) continue;
        const desc = vs.length === 1 ? 'always covers' : vs.length <= 4 ? 'covers either' : `covers one of ${vs.length} patterns, e.g.`;
        analysis += `<li>${miniTile(t)}<span>Every ${esc(/^[A-Z][a-z]/.test(TILES[t].label) ? TILES[t].label.toLowerCase() : TILES[t].label)} ${desc} ${vs.slice(0, 4).map((v) => `<span class="cl-vec">${vecHtml(v)}</span>`).join(' <em>or</em> ')}</span></li>`;
        if (types.length === 1 && vs.length === 1) {
          const v = vs[0], size = TILES[t].size;
          if (free % size) verdict = `${free} cells is not a multiple of ${size}: no tiling.`;
          else { const n = free / size; const bad = v.findIndex((x, c) => x * n !== board[c]); if (bad >= 0) verdict = `${n} tiles would cover ${v[bad] * n} cells of ${sw(bad)}${colName(bad)}, but the board has ${board[bad]}. No tiling exists.`; else verdict = `The counts agree (${n} tiles × the pattern). The colouring does not forbid a tiling; try to find one.`; }
        }
      }
      const colourings = p.colourings || (p.free ? Object.keys(COLOURINGS) : [p.colouring]);
      panel.innerHTML = `
        ${p.scen ? `<section class="cl-card"><div class="cl-h">Start from</div><div class="chips">${p.scen.map((s, i) => `<button type="button" class="chip ${i === st.scen ? 'on' : ''}" data-scen="${i}">${esc(s.label)}</button>`).join('')}</div></section>` : ''}
        ${p.sizes || p.free ? `<section class="cl-card"><div class="cl-h">Board size</div>${p.sizes ? `<div class="chips">${p.sizes.map(([R, C]) => `<button type="button" class="chip ${R === st.R && C === st.C ? 'on' : ''}" data-size="${R}x${C}">${R}×${C}</button>`).join('')}</div>` : ''}
          ${p.free ? `<div class="cl-steppers">${['R', 'C'].map((d) => `<div class="cl-step"><span>${d === 'R' ? 'Rows' : 'Columns'}</span><button class="btn btn-icon btn-sm" data-dim="${d}" data-d="-1" aria-label="Fewer ${d === 'R' ? 'rows' : 'columns'}">${JB.icon('minus')}</button><b>${st[d]}</b><button class="btn btn-icon btn-sm" data-dim="${d}" data-d="1" aria-label="More ${d === 'R' ? 'rows' : 'columns'}">${JB.icon('plus')}</button></div>`).join('')}</div>` : ''}</section>` : ''}
        ${p.solve ? `<section class="cl-card"><div class="cl-h">Ask the solver for</div><div class="chips">${p.solve.map((s, i) => `<button type="button" class="chip ${i === st.solveIdx ? 'on' : ''}" data-solve="${i}">${esc(s.label)}</button>`).join('')}</div></section>` : ''}
        <section class="cl-card"><div class="row-between"><div class="cl-h">Colouring</div><label class="cl-inl small"><input type="checkbox" data-k="nums" ${st.nums ? 'checked' : ''}> numbers</label></div>
          <div class="chips">${colourings.map((c) => `<button type="button" class="chip ${c === st.colouring ? 'on' : ''}" data-col="${c}">${esc(COLOURINGS[c].label)}</button>`).join('')}${st.paint ? '<button type="button" class="chip on">Your painting</button>' : ''}</div>
          <table class="cl-count"><thead><tr><th>Colour</th><th>On the board</th><th>Covered</th></tr></thead><tbody>
          ${board.map((n, c) => `<tr><td>${sw(c)} ${esc(colName(c))}</td><td>${n}</td><td><span class="cl-cbar"><i style="width:${n ? (100 * cov[c]) / n : 0}%"></i></span>${cov[c]}</td></tr>`).join('')}
          </tbody></table>
          <p class="small muted">${st.tiles.length} tiles · ${cov.reduce((a, b) => a + b, 0)} of ${free} cells covered</p>
          ${analysis ? `<ul class="cl-anal">${analysis}</ul>` : ''}
          ${verdict ? `<p class="cl-verdict ${/No tiling/.test(verdict) ? 'bad' : ''}">${verdict}</p>` : ''}
        </section>
        <section class="cl-card cl-how"><div class="cl-h">How to place</div><p class="small muted">Drag across the cells of a piece, or tap its cells one by one. Tap a placed tile to lift it. Keyboard: arrows, Enter, Delete.</p></section>
        ${whyBlock(p)}${probList(p.problems)}`;
      JB.typeset(panel);
    }
    panel.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.scen != null) { applyScen(+t.dataset.scen); say(''); draw(); }
      if (t.dataset.size) { const [R, C] = t.dataset.size.split('x').map(Number); resize(R, C); say(''); draw(); }
      if (t.dataset.dim) { const v = JB.clamp(st[t.dataset.dim] + +t.dataset.d, 1, 12); if (v !== st[t.dataset.dim]) { if (t.dataset.dim === 'R') resize(v, st.C); else resize(st.R, v); draw(); } }
      if (t.dataset.solve != null) { st.solveIdx = +t.dataset.solve; updatePanel(); }
      if (t.dataset.col) { st.colouring = t.dataset.col; st.paint = null; if (st.mode === 'paint') st.mode = 'tile'; drawTools(); draw(); }
    });
    panel.addEventListener('change', (e) => { if (e.target.dataset.k === 'nums') { st.nums = e.target.checked; draw(); } });
    JB.key('u', () => stage.querySelector('[data-a="undo"]').click(), 'Undo the last tile');
    JB.key('s', () => solve(), 'Find a tiling');
    drawTools(); draw();
  }

  /* =================================================================
     WORKBENCH 2 · Invariants and monovariants
     ================================================================= */
  function invariants(stage, panel, p) {
    let hist = [p.init()], labels = ['start'], sel = [], op = 'split', predicted = null, chartId = null, autoT = null;
    const cur = () => hist[hist.length - 1];
    const vals = (c) => hist.map((s) => c.f(s));
    const fmtNum = (x) => (Number.isInteger(x) ? String(x) : (Math.round(x * 1e4) / 1e4).toString());
    const showVal = (c, s) => (c.show ? c.show(s) : p.frac && c.id !== 'cnt' ? fracGuess(c.f(s)) : fmtNum(c.f(s)));
    function fracGuess(x) { for (let d = 1; d <= 5040; d++) { const n = Math.round(x * d); if (Math.abs(n / d - x) < 1e-9) return d === 1 ? String(n) : n + '/' + d; } return fmtNum(x); }
    const fmtV = (v) => (p.frac ? F.str(v) : String(v));

    stage.innerHTML = `<div class="cl-invstage" aria-live="off"></div>
      <div class="cl-tools"><div class="cl-actions">
        <button class="btn btn-sm" data-a="undo">${JB.icon('back')} Undo</button>
        <button class="btn btn-sm" data-a="rand">${JB.icon('shuffle')} Random move</button>
        <button class="btn btn-sm" data-a="rand10">${JB.icon('play')} 10 random moves</button>
        <button class="btn btn-sm btn-ghost" data-a="reset">${JB.icon('refresh')} Reset</button></div></div>
      <p class="cl-msg" role="status" aria-live="polite"></p>
      <section class="cl-chart-card"><div class="row-between"><div class="cl-h" id="cl-chart-t"></div><span class="small muted" id="cl-chart-n"></span></div><div id="cl-chart"></div></section>`;
    const box = stage.querySelector('.cl-invstage'), msgEl = stage.querySelector('.cl-msg');
    const say = (t, cls) => { msgEl.textContent = t || ''; msgEl.className = 'cl-msg ' + (cls || ''); };

    function push(s, label) { hist.push(s); labels.push(label); sel = []; JB.fx.tap(); render(true); const e = p.end && p.end(s); if (e) { say(e, 'good'); JB.fx.good(); } else say(''); }

    /* --- legal moves per view (for random play) --- */
    function moves(s) {
      const out = [];
      if (p.view === 'nums') { for (let i = 0; i < s.v.length; i++) for (let j = i + 1; j < s.v.length; j++) { const r = p.combine(s.v[i], s.v[j]); if (r) out.push(() => doNums(s, i, j, r)); } }
      if (p.view === 'cham') [[0, 1], [0, 2], [1, 2]].forEach(([a, b]) => { if (s.c[a] && s.c[b]) out.push(() => doCham(s, a, b)); });
      if (p.view === 'strip') for (let k = 1; k <= 8; k++) { if (s.c[k] && k < 8) out.push(() => doStrip(s, k, 'split')); if (s.c[k] >= 2 && k > 1) out.push(() => doStrip(s, k, 'merge')); }
      if (p.view === 'flip') for (let i = 0; i < 8; i++) { out.push(() => doFlip(s, 'r', i)); out.push(() => doFlip(s, 'c', i)); }
      if (p.view === 'hex') for (let i = 0; i < 6; i++) out.push(() => doHex(s, i));
      if (p.view === 'perm') for (let i = 0; i < s.a.length; i++) for (let j = i + 1; j < s.a.length; j++) if (!p.sortOnly || s.a[i] > s.a[j]) out.push(() => doSwap(s, i, j));
      if (p.view === 'piles') for (let i = 0; i < s.p.length; i++) for (let j = 0; j < s.p.length; j++) if (s.p[i] - s.p[j] >= 2) out.push(() => doPile(s, i, j));
      if (p.view === 'signs') { s.g.forEach((r, i) => { if (sum(r) < 0) out.push(() => doSign(s, 'r', i)); }); s.g[0].forEach((_, j) => { if (sum(s.g.map((r) => r[j])) < 0) out.push(() => doSign(s, 'c', j)); }); }
      return out;
    }
    function doNums(s, i, j, r) { const v = s.v.slice(); const a = v[i], b = v[j]; if (p.keep) { v[i] = r[0]; v[j] = r[1]; } else { v.splice(j, 1); v.splice(i, 1, r[0]); } push({ v }, `${fmtV(a)}, ${fmtV(b)} → ${r.map(fmtV).join(', ')}`); }
    function doCham(s, a, b) { const c = s.c.slice(); const t = 3 - a - b; c[a]--; c[b]--; c[t] += 2; push({ c }, ['grey', 'brown', 'crimson'][a] + ' meets ' + ['grey', 'brown', 'crimson'][b]); }
    function doStrip(s, k, o) { const c = s.c.slice(); if (o === 'split') { c[k]--; c[k + 1] += 2; } else { c[k] -= 2; c[k - 1]++; } push({ c }, o + ' at ' + k); }
    function doFlip(s, t, i) { const g = s.g.map((r) => r.slice()); if (t === 'r') g[i] = g[i].map((x) => 1 - x); else g.forEach((r) => (r[i] = 1 - r[i])); push({ g }, (t === 'r' ? 'row ' : 'column ') + (i + 1)); }
    function doHex(s, i) { const v = s.v.slice(); v[i]++; v[(i + 1) % 6]++; push({ v }, 'side ' + (i + 1)); }
    function doSwap(s, i, j) { const a = s.a.slice(); [a[i], a[j]] = [a[j], a[i]]; push({ a, m: s.m + 1 }, `swap ${s.a[i]} and ${s.a[j]}`); }
    function doPile(s, i, j) { const q = s.p.slice(); q[i]--; q[j]++; push({ p: q }, `${s.p[i]} → ${s.p[j]}`); }
    function doSign(s, t, i) { const g = s.g.map((r) => r.slice()); if (t === 'r') g[i] = g[i].map((x) => -x); else g.forEach((r) => (r[i] = -r[i])); push({ g }, (t === 'r' ? 'row ' : 'column ') + (i + 1)); }

    /* --- views --- */
    function render(anim) {
      const s = cur();
      if (p.view === 'nums') {
        box.innerHTML = `<div class="cl-nums">${s.v.map((x, i) => `<button type="button" class="cl-numchip ${sel.includes(i) ? 'on' : ''} ${anim && i === lastNew() ? 'pop' : ''}" data-i="${i}" aria-pressed="${sel.includes(i)}">${p.frac ? fracHtml(x) : x}</button>`).join('')}</div>
          <p class="cl-hint small muted">${s.v.length > 1 ? (sel.length ? 'Now tap a second number.' : 'Tap two numbers.') : ''}</p>`;
      } else if (p.view === 'cham') {
        const names = ['grey', 'brown', 'crimson'];
        box.innerHTML = `<div class="cl-cham">${s.c.map((n, i) => `<div class="cl-chcol"><div class="cl-dots">${'<i></i>'.repeat(n)}</div><b>${n}</b><span>${names[i]}</span></div>`).join('')}</div>
          <div class="cl-meet">${[[0, 1], [0, 2], [1, 2]].map(([a, b]) => `<button class="btn btn-sm" data-m="${a}${b}" ${s.c[a] && s.c[b] ? '' : 'disabled'}><i class="cl-cd c${a}"></i><i class="cl-cd c${b}"></i> ${names[a]} meets ${names[b]}</button>`).join('')}</div>`;
        box.querySelectorAll('.cl-chcol').forEach((c, i) => c.classList.add('c' + i));
      } else if (p.view === 'strip') {
        box.innerHTML = `<div class="seg" data-k="op" role="radiogroup" aria-label="Move">${[['split', 'Split: 1 on k → 2 on k+1'], ['merge', 'Merge: 2 on k → 1 on k−1']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${op === v}" class="${op === v ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
          <div class="cl-strip">${s.c.slice(1).map((n, j) => { const k = j + 1; const ok = op === 'split' ? n > 0 && k < 8 : n >= 2 && k > 1; return `<button type="button" class="cl-scell" data-k="${k}" ${ok ? '' : 'aria-disabled="true"'}><span class="cl-stack">${'<i></i>'.repeat(Math.min(n, 12))}${n > 12 ? '<em>+' + (n - 12) + '</em>' : ''}</span><b>${k}</b><small>${n}</small></button>`; }).join('')}</div>
          <p class="small muted">Targets: (a) one chip on each of 2…8; (b) one on each of 2…7 and two on 8.</p>`;
      } else if (p.view === 'flip' || p.view === 'signs') {
        const g = s.g, R = g.length, C = g[0].length, sg = p.view === 'signs';
        const rs = g.map(sum), cs = g[0].map((_, j) => sum(g.map((r) => r[j])));
        box.innerHTML = `<div class="cl-grid ${sg ? 'signs' : ''}" style="--C:${C}">
          <span></span>${cs.map((x, j) => `<button type="button" class="cl-lbtn" data-t="c" data-i="${j}" ${sg && x >= 0 ? 'disabled' : ''} aria-label="Flip column ${j + 1}">${sg ? `<small>${x}</small>` : '↓'}</button>`).join('')}
          ${g.map((r, i) => `<button type="button" class="cl-lbtn" data-t="r" data-i="${i}" ${sg && rs[i] >= 0 ? 'disabled' : ''} aria-label="Flip row ${i + 1}">${sg ? `<small>${rs[i]}</small>` : '→'}</button>${r.map((x) => `<span class="cl-gc ${sg ? (x < 0 ? 'neg' : 'pos') : x ? 'blk' : ''}">${sg ? x : ''}</span>`).join('')}`).join('')}
        </div><p class="small muted">${sg ? 'Line sums are shown on the buttons; only lines with a negative sum can be flipped.' : 'Tap an arrow to flip that row or column.'}</p>`;
      } else if (p.view === 'hex') {
        const pts = ring(6, 110, 160, 150);
        box.innerHTML = `<svg class="cl-hex" viewBox="0 0 320 300" role="group" aria-label="Hexagon">
          ${pts.map((a, i) => { const b = pts[(i + 1) % 6], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="cl-hexe"/><g class="cl-hexbtn" data-i="${i}" tabindex="0" role="button" aria-label="Add 1 to vertices ${i + 1} and ${((i + 1) % 6) + 1}"><circle cx="${mx}" cy="${my}" r="17"/><text x="${mx}" y="${my + 5}">+1</text></g>`; }).join('')}
          ${pts.map((a, i) => `<g class="cl-hexv ${i % 2 ? 'minus' : 'plus'}"><circle cx="${a.x}" cy="${a.y}" r="24"/><text x="${a.x}" y="${a.y + 7}">${s.v[i]}</text><text class="cl-sgn" x="${a.x + (a.x - 160) * 0.38}" y="${a.y + (a.y - 150) * 0.38 + 5}">${i % 2 ? '−' : '+'}</text></g>`).join('')}</svg>`;
      } else if (p.view === 'perm') {
        box.innerHTML = `<div class="cl-perm">${s.a.map((x, i) => `<button type="button" class="cl-numchip ${sel.includes(i) ? 'on' : ''}" data-i="${i}" aria-pressed="${sel.includes(i)}" style="--h:${x}">${x}</button>`).join('')}</div>
          <p class="cl-hint small muted">${p.sortOnly ? 'Tap a larger number and a smaller one to its right.' : 'Tap two numbers to swap them.'} Moves so far: ${s.m}.</p>`;
      } else if (p.view === 'piles') {
        const mx = Math.max(...s.p, 1);
        box.innerHTML = `<div class="cl-piles">${s.p.map((n, i) => `<button type="button" class="cl-pile ${sel.includes(i) ? 'on' : ''}" data-i="${i}" aria-pressed="${sel.includes(i)}" aria-label="Pile of ${n}"><span class="cl-pst" style="--n:${n};--m:${mx}">${'<i></i>'.repeat(n)}</span><b>${n}</b></button>`).join('')}</div>
          <p class="cl-hint small muted">Tap two piles that differ by at least 2.</p>`;
      }
      renderPanel();
    }
    function lastNew() { const s = cur(); if (hist.length < 2 || p.keep) return -1; const prev = hist[hist.length - 2]; return p.view === 'nums' && prev.v.length > s.v.length ? lastI : -1; }
    let lastI = -1;
    function fracHtml(x) { return x.d === 1n ? String(x.n) : `<span class="cl-frac"><sup>${x.n}</sup><span>/</span><sub>${x.d}</sub></span>`; }

    box.addEventListener('click', (e) => {
      const s = cur();
      const b = e.target.closest('button,[data-i]'); if (!b || b.disabled) return;
      if (p.view === 'nums' || p.view === 'perm' || p.view === 'piles') {
        const i = +b.dataset.i; if (Number.isNaN(i)) return;
        if (sel.includes(i)) { sel = sel.filter((x) => x !== i); render(); return; }
        sel.push(i);
        if (sel.length < 2) { render(); return; }
        const [i1, j1] = sel;
        if (p.view === 'nums') {
          const [a, c] = [Math.min(i1, j1), Math.max(i1, j1)]; const r = p.combine(s.v[a], s.v[c]);
          if (!r) { sel = []; say('Choose two different numbers.', 'bad'); render(); return; }
          lastI = a; doNums(s, a, c, r);
        } else if (p.view === 'perm') {
          const [a, c] = [Math.min(i1, j1), Math.max(i1, j1)];
          if (p.sortOnly && s.a[a] < s.a[c]) { sel = []; say('These two are already in the right order.', 'bad'); render(); return; }
          doSwap(s, a, c);
        } else {
          const [a, c] = s.p[i1] >= s.p[j1] ? [i1, j1] : [j1, i1];
          if (s.p[a] - s.p[c] < 2) { sel = []; say('These piles differ by less than 2.', 'bad'); render(); return; }
          doPile(s, a, c);
        }
        return;
      }
      if (p.view === 'cham' && b.dataset.m) doCham(s, +b.dataset.m[0], +b.dataset.m[1]);
      if (p.view === 'strip') {
        if (b.dataset.v) { op = b.dataset.v; render(); return; }
        const k = +b.dataset.k; if (!k) return;
        if (op === 'split' && s.c[k] && k < 8) doStrip(s, k, 'split'); else if (op === 'merge' && s.c[k] >= 2 && k > 1) doStrip(s, k, 'merge'); else say(op === 'split' ? (k === 8 ? 'The strip ends at cell 8 here.' : 'No chip on that cell.') : 'Merging needs two chips on that cell (and a cell to its left).', 'bad');
      }
      if ((p.view === 'flip' || p.view === 'signs') && b.dataset.t) (p.view === 'flip' ? doFlip : doSign)(s, b.dataset.t, +b.dataset.i);
      if (p.view === 'hex' && b.dataset.i != null) doHex(s, +b.dataset.i);
    });
    box.addEventListener('keydown', (e) => { const g = e.target.closest('.cl-hexbtn'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); doHex(cur(), +g.dataset.i); later(() => { const n = box.querySelector(`.cl-hexbtn[data-i="${g.dataset.i}"]`); if (n) n.focus(); }, 0); } });

    function randomMove() { const m = moves(cur()); if (!m.length) { say((p.end && p.end(cur())) || 'No move is possible.', 'good'); return false; } pick(m)(); return true; }
    stage.querySelector('.cl-actions').addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      clearTimeout(autoT);
      if (b.dataset.a === 'undo') { if (hist.length > 1) { hist.pop(); labels.pop(); sel = []; render(); say(''); } }
      if (b.dataset.a === 'reset') { hist = [p.init()]; labels = ['start']; sel = []; render(); say(''); }
      if (b.dataset.a === 'rand') randomMove();
      if (b.dataset.a === 'rand10') { let n = 10; const step = () => { if (n-- > 0 && randomMove()) autoT = later(step, RM() ? 0 : 220); }; step(); }
    });

    /* --- panel: predict, candidates, chart --- */
    function status(c) {
      const v = vals(c); if (v.length < 2) return { t: 'no moves yet', k: '' };
      let up = 0, dn = 0, eq = 0; for (let i = 1; i < v.length; i++) { const d = v[i] - v[i - 1]; if (Math.abs(d) < 1e-9) eq++; else if (d > 0) up++; else dn++; }
      if (!up && !dn) return { t: 'never changed', k: 'flat' };
      if (dn === v.length - 1) return { t: 'fell at every move', k: 'mono' };
      if (up === v.length - 1) return { t: 'rose at every move', k: 'mono' };
      const first = v.findIndex((x, i) => i && Math.abs(x - v[i - 1]) > 1e-9);
      return { t: 'changed at move ' + first, k: 'moved' };
    }
    function spark(c, w = 96, h = 28) {
      const v = vals(c), n = v.length; const lo = Math.min(...v), hi = Math.max(...v), rg = hi - lo || 1;
      const pts = v.map((y, i) => `${n === 1 ? w / 2 : (i * (w - 6)) / (n - 1) + 3},${hi === lo ? h / 2 : h - 4 - ((y - lo) * (h - 8)) / rg}`).join(' ');
      return `<svg class="cl-spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}"/></svg>`;
    }
    function renderPanel() {
      const n = hist.length - 1;
      const ans = p.cands.find((c) => c.id === p.answer);
      const ok = predicted && predicted === p.answer;
      const verdictReady = predicted && (n >= 4 || (p.end && p.end(cur())));
      panel.innerHTML = `
        <section class="cl-card cl-predict"><div class="cl-h">${predicted ? 'Your prediction' : 'Predict first'}</div><p class="cl-q">${esc(p.q)}</p>
          <div class="cl-cands">${p.cands.map((c) => { const s = status(c); return `<button type="button" class="cl-cand ${predicted === c.id ? 'picked' : ''} ${chartId === c.id ? 'charted' : ''} ${predicted ? 'st-' + s.k : ''}" data-c="${c.id}" aria-pressed="${predicted === c.id}">
            <span class="cl-cl">${c.label}</span>${predicted ? `<span class="cl-cv"><b>${esc(showVal(c, cur()))}</b>${spark(c)}<small>${s.t}</small></span>` : ''}</button>`; }).join('')}</div>
          ${predicted ? `<p class="small muted">Tap a row to chart it. ${verdictReady ? '' : 'Make a few moves (or random ones) to test your guess.'}</p>` : `<button class="btn btn-sm btn-ghost" data-skip="1">Skip and show the numbers</button>`}
          ${verdictReady ? `<p class="cl-verdict ${ok ? 'good' : ''}">${ok ? (p.kind === 'mono' ? 'Right: it moved the same way at every step. ' : 'Right: it stayed flat at every move. ') : 'The one to watch is “' + ans.label + '”. '}${predicted === 'skip' ? '' : ''}</p>` : ''}
        </section>
        ${whyBlock(p, verdictReady)}
        ${hist.length > 1 ? `<section class="cl-card"><div class="cl-h">Moves</div><ol class="cl-log">${labels.slice(1).map((l) => `<li>${esc(l)}</li>`).join('')}</ol></section>` : ''}
        ${probList(p.problems)}`;
      const log = panel.querySelector('.cl-log'); if (log) log.scrollTop = log.scrollHeight;
      JB.typeset(panel);
      drawChart();
    }
    panel.addEventListener('click', (e) => {
      const c = e.target.closest('[data-c]');
      if (c) { if (!predicted) { predicted = c.dataset.c; chartId = predicted; } else chartId = c.dataset.c; JB.fx.tap(); renderPanel(); return; }
      if (e.target.closest('[data-skip]')) { predicted = 'skip'; chartId = p.answer; renderPanel(); }
    });
    function drawChart() {
      const el = stage.querySelector('#cl-chart'), tEl = stage.querySelector('#cl-chart-t'), nEl = stage.querySelector('#cl-chart-n');
      const card = stage.querySelector('.cl-chart-card');
      if (!predicted) { card.classList.add('locked'); tEl.textContent = 'Chart'; nEl.textContent = ''; el.innerHTML = '<p class="small muted cl-lockmsg">Make your prediction on the right (below on a phone), then watch the quantities move by move.</p>'; return; }
      card.classList.remove('locked');
      const c = p.cands.find((x) => x.id === (chartId || p.answer)) || p.cands[0];
      tEl.innerHTML = c.label; JB.typeset(tEl); nEl.textContent = (hist.length - 1) + ' moves';
      const v = vals(c), W = 340, H = 150, pl = 40, pr = 14, pt = 14, pb = 24;
      let lo = Math.min(...v), hi = Math.max(...v); if (hi === lo) { lo -= 1; hi += 1; }
      const n = Math.max(v.length - 1, 1);
      const X = (i) => pl + (i * (W - pl - pr)) / n, Y = (y) => pt + (H - pt - pb) * (1 - (y - lo) / (hi - lo));
      const pts = v.map((y, i) => `${X(i).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
      const flat = status(c).k === 'flat';
      el.innerHTML = `<svg class="cl-chart ${flat ? 'flat' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.label.replace(/<[^>]+>/g, ''))}: ${v.map(fmtNum).join(', ')}">
        <line class="cl-ax" x1="${pl}" y1="${H - pb}" x2="${W - pr}" y2="${H - pb}"/>
        <line class="cl-gl" x1="${pl}" y1="${Y(Math.max(...v))}" x2="${W - pr}" y2="${Y(Math.max(...v))}"/>
        <text class="cl-tk" x="${pl - 6}" y="${Y(Math.max(...v)) + 4}" text-anchor="end">${esc(fmtNum(Math.max(...v)))}</text>
        ${Math.min(...v) !== Math.max(...v) ? `<line class="cl-gl" x1="${pl}" y1="${Y(Math.min(...v))}" x2="${W - pr}" y2="${Y(Math.min(...v))}"/><text class="cl-tk" x="${pl - 6}" y="${Y(Math.min(...v)) + 4}" text-anchor="end">${esc(fmtNum(Math.min(...v)))}</text>` : ''}
        <text class="cl-tk" x="${pl}" y="${H - 6}">0</text><text class="cl-tk" x="${W - pr}" y="${H - 6}" text-anchor="end">move ${v.length - 1}</text>
        <polyline class="cl-line" points="${pts}"/>
        ${v.length <= 40 ? v.map((y, i) => `<circle class="cl-pt ${i === v.length - 1 ? 'last' : ''}" cx="${X(i)}" cy="${Y(y)}" r="${i === v.length - 1 ? 5 : 4}"><title>Move ${i}: ${esc(fmtNum(y))}</title></circle>`).join('') : `<circle class="cl-pt last" cx="${X(v.length - 1)}" cy="${Y(v[v.length - 1])}" r="5"/>`}
      </svg>`;
    }
    JB.key('u', () => stage.querySelector('[data-a="undo"]').click(), 'Undo the last move');
    JB.key('m', () => randomMove(), 'Random move');
    render();
  }

  /* =================================================================
     WORKBENCH 3 · Graphs
     ================================================================= */
  function graphs(stage, panel, p) {
    const g0 = p.graph();
    const st = { V: g0.V.map((v) => Object.assign({}, v)), E: g0.E.map((e) => Object.assign({ col: 0 }, e)), mode: p.mode, overlay: p.overlay || (p.ramsey ? 'mono' : 'none'), selV: -1, hist: [], anim: null, hamPath: null, hint: null };
    const n = () => st.V.length;
    const snapshot = () => ({ V: st.V.map((v) => Object.assign({}, v)), E: st.E.map((e) => Object.assign({}, e)) });
    const save = () => { st.hist.push(snapshot()); if (st.hist.length > 60) st.hist.shift(); st.hamPath = null; st.hint = null; stopAnim(); };
    const modes = p.ramsey ? [['colour', 'Colour edges'], ['move', 'Move']] : p.directed ? [['orient', 'Flip results'], ['move', 'Move']] : [['build', 'Build'], ['move', 'Move'], ['delete', 'Delete']];
    stage.innerHTML = `<div class="cl-graphwrap"><svg class="cl-graph" viewBox="0 0 500 500" tabindex="0" role="application" aria-label="Graph canvas"></svg></div>
      <div class="cl-tools">
        <div class="seg" data-k="gmode" role="radiogroup" aria-label="Mode">${modes.map(([v, l]) => `<button type="button" role="radio" data-v="${v}">${l}</button>`).join('')}</div>
        <div class="cl-actions">
          <button class="btn btn-sm" data-a="undo">${JB.icon('back')} Undo</button>
          ${p.ramsey ? `<button class="btn btn-sm" data-a="rcol">${JB.icon('shuffle')} Random colouring</button><button class="btn btn-sm" data-a="clearcol">Clear colours</button>` : ''}
          ${p.directed ? `<button class="btn btn-sm" data-a="rtour">${JB.icon('shuffle')} Random results</button>` : ''}
          ${!p.ramsey && !p.directed ? `<button class="btn btn-sm" data-a="comp">Complement</button><button class="btn btn-sm btn-ghost" data-a="clear">Clear</button>` : ''}
        </div></div>
      <p class="cl-msg" role="status" aria-live="polite"></p>`;
    const svg = stage.querySelector('svg'), msgEl = stage.querySelector('.cl-msg');
    const say = (t, cls) => { msgEl.textContent = t || ''; msgEl.className = 'cl-msg ' + (cls || ''); };
    const edgeIdx = (a, b) => st.E.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
    function stopAnim() { if (st.anim) { st.anim.stop = true; st.anim = null; } }

    function info() {
      const N = n(), E = st.E, deg = L.degrees(N, E);
      const comps = L.components(N, E), bip = L.bipartite(N, E), tri = L.triangles(N, E);
      const cyc = L.shortestCycle(N, E), eu = L.euler(N, E);
      return { N, E, deg, comps, bip, tri, cyc, eu, mono: p.ramsey ? L.monoTriangles(N, E) : [] };
    }
    function draw() {
      const I = info(), R = 15;
      const hl = new Set(), hlV = new Set(); let hlCls = '';
      const cycleEdges = (vs, closed = true) => { for (let i = 0; i < vs.length - (closed ? 0 : 1); i++) { const k = edgeIdx(vs[i], vs[(i + 1) % vs.length]); if (k >= 0) hl.add(k); } vs.forEach((v) => hlV.add(v)); };
      if (st.overlay === 'bip' && !I.bip.ok) { cycleEdges(I.bip.cycle); hlCls = 'bad'; }
      if (st.overlay === 'cycle' && I.cyc) { cycleEdges(I.cyc); hlCls = 'acc'; }
      if (st.overlay === 'tri' && I.tri.length) { cycleEdges(I.tri[0]); hlCls = 'acc'; }
      if (st.hamPath) { cycleEdges(st.hamPath, false); hlCls = 'acc'; }
      if (p.directed && st.overlay === 'ham') { cycleEdges(L.tourHamPath(I.N, I.E), false); hlCls = 'acc'; }
      if (p.ramsey && I.mono.length) { I.mono.forEach((t) => cycleEdges(t)); hlCls = 'mono'; }
      const oddV = new Set(); if (st.overlay === 'euler') I.deg.forEach((d, v) => d % 2 && oddV.add(v));
      const side = st.overlay === 'bip' ? I.bip.side : null;
      const eu = (st.anim && st.anim.done) || {};
      let h = '<defs><marker id="cl-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="cl-arrh"/></marker></defs>';
      h += st.E.map((e, i) => {
        const A = st.V[e.a], B = st.V[e.b]; let x1 = A.x, y1 = A.y, x2 = B.x, y2 = B.y;
        if (p.directed) { const dx = x2 - x1, dy = y2 - y1, L0 = Math.hypot(dx, dy) || 1; x2 -= (dx / L0) * (R + 3); y2 -= (dy / L0) * (R + 3); x1 += (dx / L0) * R; y1 += (dy / L0) * R; }
        const cls = ['cl-e', e.col ? 'col' + e.col : '', hl.has(i) ? 'hl ' + hlCls : '', eu[i] != null ? 'eu s' + (eu[i] % 4) : '', st.hint && st.hint.edges.includes(i) ? 'hint' : ''].join(' ');
        return `<g class="cl-eg" data-e="${i}"><line class="cl-ehit" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/><line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${p.directed ? 'marker-end="url(#cl-arr)"' : ''}/></g>`;
      }).join('');
      h += '<line class="cl-rubber" x1="0" y1="0" x2="0" y2="0" style="display:none"/>';
      h += st.V.map((v, i) => {
        const cls = ['cl-v', i === st.selV ? 'sel' : '', side ? 's' + side[i] : '', hlV.has(i) && hlCls ? 'hl ' + hlCls : '', oddV.has(i) ? 'odd' : '', st.hint && st.hint.v === i ? 'hint' : ''].join(' ');
        const lab = v.label != null ? v.label : p.directed ? String.fromCharCode(65 + i) : '';
        const degTxt = !p.ramsey && !v.label && !p.directed && n() <= 16 ? I.deg[i] : '';
        return `<g class="${cls}" data-v="${i}" tabindex="-1"><circle class="cl-vhit" cx="${v.x}" cy="${v.y}" r="27"/><circle class="cl-vc" cx="${v.x}" cy="${v.y}" r="${R}"/><text x="${v.x}" y="${v.y + 5}">${esc(lab || degTxt)}</text>${p.directed ? `<text class="cl-score" x="${v.x}" y="${v.y - 22}">${L.scores(I.N, I.E)[i]}</text>` : ''}</g>`;
      }).join('');
      if (!n()) h += '<text class="cl-empty" x="250" y="250">Tap anywhere to add a vertex</text>';
      svg.innerHTML = h;
      renderPanel(I);
    }
    function renderPanel(I) {
      const { N, E, deg, comps, bip, tri, cyc, eu } = I;
      const odd = deg.filter((d) => d % 2).length, m = E.length;
      const seq = deg.slice().sort((a, b) => b - a);
      const isTree = N > 0 && comps.count === 1 && m === N - 1;
      const leaves = deg.filter((d) => d === 1).length, D = Math.max(0, ...deg);
      const rows = [];
      if (p.ramsey) {
        const unc = E.filter((e) => !e.col).length;
        rows.push(['One-colour triangles', `<b class="${I.mono.length ? 'bad' : 'good'}">${I.mono.length}</b>`]);
        rows.push(['Uncoloured edges', unc]);
        rows.push(['Red · blue', `${E.filter((e) => e.col === 1).length} · ${E.filter((e) => e.col === 2).length}`]);
      } else if (p.directed) {
        const sc = L.scores(N, E), cy = L.cyclicTriples(N, E);
        rows.push(['Scores (wins)', st.V.map((_, i) => String.fromCharCode(65 + i) + ' ' + sc[i]).join(' · ')]);
        rows.push(['Sum of scores', `${sc.reduce((a, b) => a + b, 0)} = C(${N},2) matches`]);
        rows.push(['Cyclic triples', `${cy.length}${cy.length ? ' (e.g. ' + cy[0].map((v) => String.fromCharCode(65 + v)).join('→') + '→' + String.fromCharCode(65 + cy[0][0]) + ')' : ''}`]);
        rows.push(['All scores different?', new Set(sc).size === N ? 'yes: transitive' : 'no']);
        rows.push(['A chain through everyone', L.tourHamPath(N, E).map((v) => String.fromCharCode(65 + v)).join(' → ')]);
      } else {
        rows.push(['Vertices · edges', `${N} · ${m}`]);
        rows.push(['Degree sequence', seq.length ? seq.join(', ') : '–']);
        rows.push(['Sum of degrees', `${2 * m} = 2 × ${m} edges`]);
        rows.push(['Odd-degree vertices', `${odd} <span class="muted">(always even)</span>`]);
        rows.push(['Connected pieces', comps.count]);
        rows.push(['Bipartite', bip.ok ? '<b class="good">yes</b>' : `<b class="bad">no</b>: odd cycle of length ${bip.cycle.length}`]);
        rows.push(['Shortest cycle', cyc ? `length ${cyc.length}` : 'none (a forest)']);
        rows.push(['Triangles', tri.length]);
        rows.push(['Tree?', isTree ? `yes: ${N} vertices, ${m} edges, ${leaves} leaves, largest degree ${D}` : comps.count === 1 && N ? `no (${m} edges, a tree would have ${N - 1})` : 'no']);
        rows.push(['Strokes needed', !m ? '–' : eu.ok ? `${eu.strokes} ${odd === 0 ? '(an Euler circuit)' : odd === 2 ? '(an Euler trail)' : `(${odd} odd vertices ÷ 2)`}` : eu.why]);
      }
      const ovs = p.ramsey ? [] : p.directed ? [['none', 'None'], ['ham', 'Chain']] : [['none', 'None'], ['bip', '2-colouring'], ['cycle', 'Shortest cycle'], ['tri', 'A triangle'], ['euler', 'Odd vertices']];
      panel.innerHTML = `
        ${ovs.length ? `<section class="cl-card"><div class="cl-h">Show</div><div class="seg" data-k="ov" role="radiogroup">${ovs.map(([v, l]) => `<button type="button" role="radio" aria-checked="${st.overlay === v}" class="${st.overlay === v ? 'on' : ''}" data-ov="${v}">${l}</button>`).join('')}</div></section>` : ''}
        <section class="cl-card"><div class="cl-h">Live measurements</div><dl class="cl-dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
          <div class="chips cl-gbtns">
            ${!p.ramsey && !p.directed && m && eu.ok ? `<button class="btn btn-sm" data-g="euler">${JB.icon('play')} Draw it in ${eu.strokes} stroke${eu.strokes > 1 ? 's' : ''}</button>` : ''}
            ${p.ham ? `<button class="btn btn-sm" data-g="hampath">Find a path through all</button><button class="btn btn-sm" data-g="hamcyc">Find a cycle through all</button>` : ''}
            ${p.ramsey ? `<button class="btn btn-sm" data-g="hint">${JB.icon('hint')} Pigeonhole at a vertex</button>${N === 5 ? '<button class="btn btn-sm" data-g="pent">Show a colouring</button>' : ''}` : ''}
          </div></section>
        ${p.ramsey ? `<section class="cl-card small"><p class="muted">Tap an edge to cycle uncoloured → red → blue. One-colour triangles light up as soon as they appear.</p></section>` : !p.directed ? `<section class="cl-card cl-how small"><p class="muted">Build mode: tap empty space for a vertex; drag from one vertex to another (or tap both) for an edge. Keyboard: Tab to the canvas, then <kbd>N</kbd> adds a vertex.</p></section>` : ''}
        ${whyBlock(p)}${probList(p.problems)}`;
      JB.typeset(panel);
    }
    panel.addEventListener('click', (e) => {
      const ov = e.target.closest('[data-ov]'); if (ov) { st.overlay = ov.dataset.ov; st.hamPath = null; draw(); return; }
      const b = e.target.closest('[data-g]'); if (!b) return;
      const I = info();
      if (b.dataset.g === 'euler') animateEuler(I.eu);
      if (b.dataset.g === 'hampath' || b.dataset.g === 'hamcyc') {
        const path = L.hamPath(I.N, I.E, b.dataset.g === 'hamcyc');
        if (path) { st.hamPath = path; st.overlay = 'none'; draw(); say((b.dataset.g === 'hamcyc' ? 'A cycle: ' : 'A path: ') + path.map((v) => st.V[v].label || v + 1).join(', '), 'good'); }
        else { st.hamPath = null; draw(); const ones = I.deg.map((d, v) => (d === 1 ? st.V[v].label || v + 1 : null)).filter((x) => x != null); say(b.dataset.g === 'hamcyc' ? `No cycle through all vertices exists (complete search).${ones.length ? ' Look at the vertices of degree 1: ' + ones.join(', ') + '.' : ''}` : 'No path through all vertices exists (complete search).', 'bad'); }
      }
      if (b.dataset.g === 'hint') {
        const v = Math.floor(Math.random() * I.N);
        const es = st.E.map((e, i) => [e, i]).filter(([e]) => e.a === v || e.b === v);
        const byCol = [1, 2].map((c) => es.filter(([e]) => e.col === c));
        const big = byCol[0].length >= byCol[1].length ? 0 : 1;
        st.hint = { v, edges: byCol[big].map(([, i]) => i) };
        draw();
        const k = byCol[big].length;
        say(k >= 3 ? `Vertex ${v + 1}: ${k} of its edges are ${big ? 'blue' : 'red'}. Look at the triangle on their other ends.` : `Vertex ${v + 1} has ${I.N - 1} edges; once they are all coloured, pigeonhole gives ${Math.ceil((I.N - 1) / 2)} of one colour.`);
      }
      if (b.dataset.g === 'pent') { save(); st.E.forEach((e) => { const d = Math.abs(e.a - e.b); e.col = d === 1 || d === 4 ? 1 : 2; }); draw(); say('Pentagon red, pentagram blue: no one-colour triangle.', 'good'); }
    });
    function animateEuler(eu) {
      stopAnim(); st.overlay = 'none'; st.hamPath = null;
      const seq = []; eu.trails.forEach((t, s) => t.forEach((x) => seq.push([x.e, s])));
      const a = { done: {}, stop: false }; st.anim = a;
      if (RM()) { seq.forEach(([e, s]) => (a.done[e] = s)); draw(); say(`${eu.trails.length} stroke${eu.trails.length > 1 ? 's' : ''}, shown in different colours.`, 'good'); return; }
      let i = 0;
      const step = () => { if (a.stop) return; if (i >= seq.length) { say(`Done: ${eu.trails.length} stroke${eu.trails.length > 1 ? 's' : ''}, each in its own colour. Every stroke starts and ends at odd vertices.`, 'good'); JB.fx.good(); return; } const [e, s] = seq[i++]; a.done[e] = s; draw(); later(step, 260); };
      say('Drawing…'); step();
    }

    /* interactions */
    let drag = null;
    const vAt = (pt) => { let best = -1, bd = 30; st.V.forEach((v, i) => { const d = Math.hypot(v.x - pt.x, v.y - pt.y); if (d < bd) { bd = d; best = i; } }); return best; };
    svg.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return; e.preventDefault();
      try { svg.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      const pt = svgPt(svg, e), v = vAt(pt), eg = e.target.closest('.cl-eg');
      drag = { v, pt, moved: false, e: v < 0 && eg ? +eg.dataset.e : -1 };
      if (st.mode === 'move' && v >= 0) save();
    });
    svg.addEventListener('pointermove', (e) => {
      if (!drag) return; const pt = svgPt(svg, e);
      if (Math.hypot(pt.x - drag.pt.x, pt.y - drag.pt.y) > 6) drag.moved = true;
      if (st.mode === 'move' && drag.v >= 0) { st.V[drag.v].x = JB.clamp(pt.x, 18, 482); st.V[drag.v].y = JB.clamp(pt.y, 18, 482); draw(); }
      else if (st.mode === 'build' && drag.v >= 0 && drag.moved) { const r = svg.querySelector('.cl-rubber'); const A = st.V[drag.v]; r.setAttribute('x1', A.x); r.setAttribute('y1', A.y); r.setAttribute('x2', pt.x); r.setAttribute('y2', pt.y); r.style.display = ''; }
    });
    svg.addEventListener('pointerup', (e) => {
      if (!drag) return; const d = drag; drag = null; const pt = svgPt(svg, e), v = vAt(pt);
      const r = svg.querySelector('.cl-rubber'); if (r) r.style.display = 'none';
      if (st.mode === 'move') { if (d.v < 0 || !d.moved) { if (d.v >= 0) st.hist.pop(); } return; }
      if (st.mode === 'build') {
        if (d.v >= 0 && d.moved && v >= 0 && v !== d.v) return addEdge(d.v, v);
        if (d.v >= 0 && !d.moved) { if (st.selV >= 0 && st.selV !== d.v) { const a = st.selV; st.selV = -1; return addEdge(a, d.v); } st.selV = st.selV === d.v ? -1 : d.v; return draw(); }
        if (d.v < 0 && !d.moved && d.e < 0) { if (n() >= 30) { say('Up to 30 vertices.'); return; } save(); st.V.push({ x: JB.clamp(pt.x, 18, 482), y: JB.clamp(pt.y, 18, 482) }); st.selV = -1; JB.fx.tap(); draw(); }
        return;
      }
      if (st.mode === 'delete') { if (d.v >= 0) delVertex(d.v); else if (d.e >= 0) { save(); st.E.splice(d.e, 1); draw(); } return; }
      if (st.mode === 'colour' && d.e >= 0 && !d.moved) { save(); st.E[d.e].col = (st.E[d.e].col + 1) % 3; JB.fx.tap(); draw(); afterColour(); return; }
      if (st.mode === 'orient' && d.e >= 0 && !d.moved) { save(); const x = st.E[d.e]; [x.a, x.b] = [x.b, x.a]; JB.fx.tap(); draw(); }
    });
    svg.addEventListener('pointercancel', () => { drag = null; });
    function addEdge(a, b) { if (edgeIdx(a, b) >= 0) { say('That edge is already there.'); draw(); return; } save(); st.E.push({ a, b, col: 0 }); JB.fx.tap(); draw(); }
    function delVertex(v) { save(); st.E = st.E.filter((e) => e.a !== v && e.b !== v).map((e) => ({ a: e.a > v ? e.a - 1 : e.a, b: e.b > v ? e.b - 1 : e.b, col: e.col })); st.V.splice(v, 1); st.selV = -1; draw(); }
    function afterColour() {
      const I = info(); const unc = I.E.filter((e) => !e.col).length;
      if (I.mono.length) say(`${I.mono.length} one-colour triangle${I.mono.length > 1 ? 's' : ''}.`, 'bad');
      else if (!unc) { say(I.N >= 6 ? 'All coloured…' : 'All edges coloured and no one-colour triangle. K₅ escapes.', 'good'); if (I.N < 6) JB.fx.good(); }
      else say(`${unc} edges left. No one-colour triangle yet.`);
    }
    svg.addEventListener('keydown', (e) => {
      if (st.mode === 'build' && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); e.stopPropagation(); if (n() < 30) { save(); const q = ring(12, 120 + 40 * Math.floor(n() / 12), 250, 250)[n() % 12]; st.V.push({ x: q.x, y: q.y }); draw(); say('Vertex ' + n() + ' added.'); } }
    });
    stage.querySelector('[data-k="gmode"]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.mode = b.dataset.v; st.selV = -1; drawModes(); draw(); });
    function drawModes() { stage.querySelectorAll('[data-k="gmode"] button').forEach((b) => { const on = b.dataset.v === st.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); svg.dataset.mode = st.mode; }
    stage.querySelector('.cl-actions').addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
      if (a === 'undo') { stopAnim(); const h = st.hist.pop(); if (h) { st.V = h.V; st.E = h.E; st.hamPath = null; st.hint = null; draw(); say(''); } else say('Nothing to undo.'); }
      if (a === 'rcol') { save(); st.E.forEach((x) => (x.col = 1 + Math.floor(Math.random() * 2))); draw(); afterColour(); }
      if (a === 'clearcol') { save(); st.E.forEach((x) => (x.col = 0)); draw(); say(''); }
      if (a === 'rtour') { save(); st.E.forEach((x) => { if (Math.random() < 0.5) [x.a, x.b] = [x.b, x.a]; }); draw(); }
      if (a === 'comp') { save(); st.E = L.complement(n(), st.E).map((x) => Object.assign({ col: 0 }, x)); draw(); const c = L.components(n(), st.E).count; say(`Complement taken: ${st.E.length} edges, ${c === 1 ? 'connected' : c + ' pieces'}.`); }
      if (a === 'clear') { save(); st.V = []; st.E = []; draw(); }
    });
    JB.key('u', () => stage.querySelector('[data-a="undo"]').click(), 'Undo');
    drawModes(); draw();
  }

  /* =================================================================
     WORKBENCH 4 · Games against the computer
     ================================================================= */
  const pow2 = (n) => { const m = []; for (let k = 1; k <= n; k *= 2) m.push(k); return m; };
  const GAMES = {
    nim: {
      params: { piles: [7, 9, 12] },
      starts: [{ label: '7, 9, 12 (Example 10.6)', piles: [7, 9, 12] }, { label: '4, 7, 9 (Problem 10.3)', piles: [4, 7, 9] }, { label: '1, 2, 3, 4, 5', piles: [1, 2, 3, 4, 5] }, { label: '3, 5, 6', piles: [3, 5, 6] }],
      init: (pr) => pr.piles.slice(),
      randomStart: () => Array.from({ length: 3 + Math.floor(Math.random() * 2) }, () => 1 + Math.floor(Math.random() * 11)),
      moves: (s) => { const m = []; s.forEach((h, i) => { for (let t = 0; t < h; t++) m.push({ i, to: t }); }); return m; },
      apply: (s, m) => { const q = s.slice(); q[m.i] = m.to; return q; },
      isP: (s) => L.nimSum(s) === 0,
      say: (s, m) => `took ${s[m.i] - m.to} from pile ${m.i + 1}`,
      startText: (s) => s.join(', '),
    },
    take: {
      init: (pr) => pr.n,
      moves: (s, pr) => pr.set.filter((k) => k <= s).map((k) => ({ k })),
      apply: (s, m) => s - m.k,
      isP: (s, pr) => L.subP(s, pr.set)[s],
      say: (s, m) => `took ${m.k}`,
      startText: (s) => s + ' stones',
    },
    race: {
      init: () => 0,
      moves: (s) => Array.from({ length: Math.min(10, 100 - s) }, (_, i) => ({ k: i + 1 })),
      apply: (s, m) => s + m.k,
      isP: (s) => (100 - s) % 11 === 0,
      say: (s, m) => `added ${m.k} (total ${s + m.k})`,
      startText: () => 'total 0',
    },
    king: {
      init: (pr) => pr.pos.slice(),
      moves: (s) => { const m = []; if (s[0]) m.push({ d: [-1, 0] }); if (s[1]) m.push({ d: [0, -1] }); if (s[0] && s[1]) m.push({ d: [-1, -1] }); return m; },
      apply: (s, m) => [s[0] + m.d[0], s[1] + m.d[1]],
      isP: (s) => s[0] % 2 === 0 && s[1] % 2 === 0,
      say: (s, m) => (m.d[0] && m.d[1] ? 'moved diagonally' : m.d[0] ? 'moved left' : 'moved down'),
      startText: (s) => `(${s[0]}, ${s[1]})`,
    },
    divisor: {
      init: (pr) => pr.n,
      moves: (s) => L.properDivisors(s).map((d) => ({ d })),
      apply: (s, m) => s - m.d,
      isP: (s) => s % 2 === 1,
      say: (s, m) => `subtracted ${m.d} (now ${s - m.d})`,
      startText: (s) => String(s),
    },
    dominoes: {
      init: () => 0,
      moves: (s, pr) => pr.dg.moves.filter((m) => !(s & m)).map((m) => ({ m })),
      apply: (s, m) => s | m.m,
      isP: (s, pr) => !pr.dg.win(s),
      say: () => 'placed a domino',
      startText: (s, pr) => `empty ${pr.R}×${pr.C} board`,
    },
  };

  function games(stage, panel, p) {
    const G = GAMES[p.game];
    const pr = { piles: [7, 9, 12], n: 21, k: 3, pos: [7, 7], R: 4, C: 4, startIdx: 0 };
    if (p.game === 'take') { pr.n = p.moves === 'pow2' ? 21 : p.moves === 'k' ? 21 : 19; }
    if (p.game === 'divisor') pr.n = 24;
    const setFor = () => (p.moves === 'k' ? Array.from({ length: pr.k }, (_, i) => i + 1) : p.moves === 'pow2' ? pow2(64) : p.moves || []);
    const gp = () => Object.assign({}, pr, { set: setFor(), dg: pr.dg });
    const st = { phase: 'setup', youFirst: true, predict: null, pos: null, start: null, turn: 'you', log: [], winner: null, sel: -1, last: null, cpuMoves: [], moveList: [] };
    function ensureDG() { if (p.game === 'dominoes' && (!pr.dg || pr.dg.R !== pr.R || pr.dg.C !== pr.C)) { pr.dg = L.dominoGame(pr.R, pr.C); pr.dg.R = pr.R; pr.dg.C = pr.C; } }
    function freshStart() { ensureDG(); st.pos = G.init(gp()); st.start = st.pos; st.log = []; st.winner = null; st.sel = -1; st.last = null; st.cpuMoves = []; st.moveList = []; }
    freshStart();

    stage.innerHTML = `<div class="cl-gamebox"></div><p class="cl-msg" role="status" aria-live="polite"></p>`;
    const box = stage.querySelector('.cl-gamebox'), msgEl = stage.querySelector('.cl-msg');
    const say = (t, cls) => { msgEl.textContent = t || ''; msgEl.className = 'cl-msg ' + (cls || ''); };
    const myTurn = () => st.phase === 'play' && st.turn === 'you';
    const theory = () => (G.isP(st.start, gp()) ? 'second' : 'first');

    function play(m) {
      if (st.phase !== 'play') return;
      const who = st.turn;
      const before = st.pos;
      st.pos = G.apply(st.pos, m, gp()); st.last = { m, who };
      if (p.game === 'dominoes') st.moveList.push({ m: m.m, who });
      if (who === 'cpu') st.cpuMoves.push(m);
      st.log.push((who === 'you' ? 'You ' : 'Computer ') + G.say(before, m, gp()));
      JB.fx.tap();
      if (!G.moves(st.pos, gp()).length) { st.phase = 'over'; st.winner = who; render(); finish(); return; }
      st.turn = who === 'you' ? 'cpu' : 'you'; st.sel = -1;
      render();
      if (st.turn === 'cpu') later(cpuMove, RM() ? 200 : 700);
    }
    function cpuMove() {
      if (st.phase !== 'play' || st.turn !== 'cpu') return;
      const ms = G.moves(st.pos, gp());
      const wins = ms.filter((m) => G.isP(G.apply(st.pos, m, gp()), gp()));
      let m;
      if (wins.length) {
        if (p.game === 'dominoes' && st.last && st.last.who === 'you') { const mir = mirrorMask(st.last.m.m); m = wins.find((x) => x.m === mir) || wins[0]; }
        else if (p.game === 'dominoes' && !st.last) { const c = wins.find((x) => mirrorMask(x.m) === x.m); m = c || wins[0]; }
        else m = pick(wins);
      } else m = p.game === 'take' || p.game === 'race' ? ms[0] : pick(ms);
      play(m);
    }
    function mirrorMask(mask) { const N = pr.R * pr.C; let out = 0; for (let i = 0; i < N; i++) if (mask & (1 << i)) out |= 1 << (N - 1 - i); return out; }
    function finish() {
      const youWon = st.winner === 'you';
      say(youWon ? 'You took the last move. You won.' : 'The computer made the last move.', youWon ? 'good' : '');
      if (youWon) JB.fx.good();
    }

    /* ----- drawing the position ----- */
    function posHtml(interactive) {
      const s = st.pos, can = interactive && myTurn();
      if (p.game === 'nim') {
        const mx = 12;
        return `<div class="cl-nim">${s.map((h, i) => `<div class="cl-nrow"><span class="cl-nlab">${h}</span><div class="cl-nstones" style="--mx:${mx}">${Array.from({ length: h }, (_, j) => `<button type="button" class="cl-stone" data-i="${i}" data-to="${j}" ${can ? '' : 'disabled'} aria-label="Pile ${i + 1}: take ${h - j}, leaving ${j}"></button>`).join('')}</div></div>`).join('')}</div>
          <p class="small muted">${can ? 'Tap a stone: it and every stone to its right are taken.' : ''}</p>`;
      }
      if (p.game === 'take') {
        const set = setFor().filter((k) => k <= Math.max(s, 1));
        return `<div class="cl-pile1" aria-label="${s} stones">${Array.from({ length: s }, (_, j) => `<i data-j="${j}"></i>`).join('')}</div><div class="cl-bigN">${s}<span> stones</span></div>
          <div class="cl-movebtns">${set.map((k) => `<button class="btn" data-k="${k}" ${can && k <= s ? '' : 'disabled'}>Take ${k}</button>`).join('')}</div>`;
      }
      if (p.game === 'race') {
        return `<div class="cl-race"><div class="cl-bigN">${s}<span> / 100</span></div><div class="cl-track"><i style="width:${s}%"></i>${st.phase === 'over' ? [1, 12, 23, 34, 45, 56, 67, 78, 89, 100].map((k) => `<b style="left:${k}%" title="${k}"></b>`).join('') : ''}</div></div>
          <div class="cl-movebtns ten">${Array.from({ length: 10 }, (_, i) => `<button class="btn" data-k="${i + 1}" ${can && s + i + 1 <= 100 ? '' : 'disabled'}>+${i + 1}</button>`).join('')}</div>`;
      }
      if (p.game === 'king') {
        const [x, y] = s; const ms = can ? G.moves(s).map((m) => [x + m.d[0], y + m.d[1]]) : [];
        const showP = st.phase === 'over';
        let h = '<div class="cl-kb" role="grid" aria-label="8 by 8 board">';
        for (let r = 7; r >= 0; r--) for (let c = 0; c < 8; c++) {
          const tgt = ms.find(([a, b]) => a === c && b === r);
          h += `<button type="button" class="cl-kc ${(r + c) % 2 ? 'dk' : ''} ${showP && c % 2 === 0 && r % 2 === 0 ? 'pp' : ''} ${tgt ? 'tgt' : ''} ${c === 0 && r === 0 ? 'goal' : ''}" ${tgt ? `data-to="${c},${r}"` : 'disabled'} aria-label="${tgt ? 'Move to ' : ''}(${c}, ${r})">${c === x && r === y ? '<span class="cl-king">♔</span>' : ''}</button>`;
        }
        return h + '</div><p class="small muted">Coordinates are distances to the goal corner (bottom left).</p>';
      }
      if (p.game === 'divisor') {
        return `<div class="cl-bigN">${s}</div><div class="cl-movebtns">${L.properDivisors(s).map((d) => `<button class="btn" data-d="${d}" ${can ? '' : 'disabled'}>− ${d}</button>`).join('')}</div>${s === 1 ? '<p class="muted small">1 has no divisor smaller than itself: no move.</p>' : ''}`;
      }
      if (p.game === 'dominoes') {
        const N = pr.R * pr.C, owner = new Array(N).fill(0);
        let h = `<div class="cl-db" style="--C:${pr.C}">`;
        st.moveList.forEach(({ m, who }) => { for (let i = 0; i < N; i++) if (m & (1 << i)) owner[i] = who === 'you' ? 1 : 2; });
        for (let i = 0; i < N; i++) h += `<button type="button" class="cl-dc o${owner[i]} ${st.sel === i ? 'sel' : ''}" data-c="${i}" ${can && !owner[i] ? '' : 'disabled'} aria-label="Cell ${Math.floor(i / pr.C) + 1}, ${(i % pr.C) + 1}"></button>`;
        return h + `</div><p class="small muted">${can ? 'Tap two neighbouring empty cells.' : ''} <span class="cl-key o1"></span> you <span class="cl-key o2"></span> computer</p>`;
      }
      return '';
    }

    function render() {
      const over = st.phase === 'over', setup = st.phase === 'setup';
      box.innerHTML = `<div class="cl-gstatus ${st.turn === 'cpu' && st.phase === 'play' ? 'think' : ''}">${setup ? 'Starting position' : over ? (st.winner === 'you' ? 'You won' : 'The computer won') : st.turn === 'you' ? 'Your move' : 'The computer is thinking…'}</div>
        <div class="cl-gpos">${posHtml(true)}</div>`;
      renderPanel();
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled || !myTurn()) return;
      if (p.game === 'nim' && b.dataset.to != null) play({ i: +b.dataset.i, to: +b.dataset.to });
      if ((p.game === 'take' || p.game === 'race') && b.dataset.k) play({ k: +b.dataset.k });
      if (p.game === 'king' && b.dataset.to) { const [c, r] = b.dataset.to.split(',').map(Number); play({ d: [c - st.pos[0], r - st.pos[1]] }); }
      if (p.game === 'divisor' && b.dataset.d) play({ d: +b.dataset.d });
      if (p.game === 'dominoes' && b.dataset.c != null) {
        const c = +b.dataset.c;
        if (st.sel < 0) { st.sel = c; render(); return; }
        if (st.sel === c) { st.sel = -1; render(); return; }
        const a = st.sel, d = Math.abs(a - c);
        const adj = (d === 1 && Math.floor(a / pr.C) === Math.floor(c / pr.C)) || d === pr.C;
        if (!adj) { st.sel = c; render(); return; }
        play({ m: (1 << a) | (1 << c) });
      }
    });
    box.addEventListener('pointerover', (e) => {
      if (p.game === 'nim') { const b = e.target.closest('.cl-stone'); box.querySelectorAll('.cl-stone.take').forEach((x) => x.classList.remove('take')); if (b && !b.disabled) box.querySelectorAll(`.cl-stone[data-i="${b.dataset.i}"]`).forEach((x) => { if (+x.dataset.to >= +b.dataset.to) x.classList.add('take'); }); }
      if (p.game === 'take') { const b = e.target.closest('[data-k]'); const st0 = box.querySelectorAll('.cl-pile1 i'); st0.forEach((x) => x.classList.remove('take')); if (b && !b.disabled) { const k = +b.dataset.k; for (let j = st0.length - k; j < st0.length; j++) if (st0[j]) st0[j].classList.add('take'); } }
    });
    function begin() {
      freshStart();
      st.phase = 'play'; st.turn = st.youFirst ? 'you' : 'cpu'; say('');
      render();
      if (st.turn === 'cpu') later(cpuMove, RM() ? 200 : 700);
    }
    function revealHtml() {
      const s0 = st.start, th = theory();
      const yourSide = st.youFirst ? 'first' : 'second';
      const predLine = st.predict ? `<p>You predicted the <b>${st.predict}</b> player. ${st.predict === th ? 'Correct.' : 'Not quite: '} With perfect play the <b>${th}</b> player wins from ${esc(G.startText(s0, gp()))}${th === yourSide ? '. You had the winning side' + (st.winner === 'you' ? ', and you used it.' : ': replay and keep the position on a P-position after each of your moves.') : '. You had the losing side, so the computer could always answer.'}</p>` : `<p>With perfect play the <b>${th}</b> player wins from ${esc(G.startText(s0, gp()))}.</p>`;
      let viz = '';
      if (p.game === 'nim') {
        const bits = Math.max(1, ...s0.map((x) => x.toString(2).length)); const ns = L.nimSum(s0);
        const row = (x, cls, lab) => `<tr class="${cls}"><th>${lab}</th>${x.toString(2).padStart(bits, '0').split('').map((b) => `<td class="b${b}">${b}</td>`).join('')}<td class="dec">${x}</td></tr>`;
        viz = `<table class="cl-bin">${s0.map((x, i) => row(x, '', 'Pile ' + (i + 1))).join('')}${row(ns, 'xor', 'Nim-sum')}</table><p class="small">${ns ? `The nim-sum is ${ns}, not 0: the first player wins. Find the leading 1 of the nim-sum, pick a pile with a 1 in that column, and replace it by pile XOR ${ns}.` : 'The nim-sum is 0: every move breaks it, and the second player restores it.'}</p>`;
      }
      if (p.game === 'take' || p.game === 'race') {
        const set = p.game === 'race' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : setFor();
        const N = p.game === 'race' ? 100 : Math.max(s0, 20); const Pt = L.subP(N, set);
        const cells = p.game === 'race' ? Array.from({ length: 101 }, (_, t) => ({ lab: t, P: Pt[100 - t] })) : Pt.map((x, i) => ({ lab: i, P: x }));
        viz = `<div class="cl-ptable ${p.game === 'race' ? 'race' : ''}">${cells.map((c) => `<span class="${c.P ? 'P' : ''} ${c.lab === (p.game === 'race' ? 0 : s0) ? 'start' : ''}" title="${c.lab}: ${c.P ? 'P (lost for the player to move)' : 'N'}">${c.lab}</span>`).join('')}</div>
          <p class="small"><span class="cl-key P"></span> ${p.game === 'race' ? 'totals to say (≡ 1 mod 11), so the opponent faces a P-position' : 'P-positions: whoever must move from here loses'}.</p>`;
      }
      if (p.game === 'king') { viz = '<p class="small">The board above now shows the P-cells (both distances even). The winner always moves back onto one.</p>'; }
      if (p.game === 'divisor') { viz = `<div class="cl-ptable">${Array.from({ length: 30 }, (_, i) => i + 1).map((x) => `<span class="${x % 2 ? 'P' : ''} ${x === s0 ? 'start' : ''}">${x}</span>`).join('')}</div><p class="small"><span class="cl-key P"></span> P-positions: the odd numbers.</p>`; }
      if (p.game === 'dominoes') { const mir = st.cpuMoves.filter((m, i) => i < st.cpuMoves.length).length; viz = `<p class="small">${pr.R % 2 === 0 && pr.C % 2 === 0 ? 'Both sides even: the second player answers every domino by its image under the half-turn.' : 'One side odd: the first player starts with the central domino, which is its own image, then copies.'} ${mir ? 'Look back at the board: the computer’s dominoes mirror yours through the centre whenever it had the winning side.' : ''}</p>`; }
      return `<section class="cl-card cl-reveal rise"><div class="cl-h">${JB.icon('hint')} The winning strategy</div>${predLine}${viz}<p>${esc(p.why)}</p><a class="cl-chlink" href="${chHref(p.ch)}">${JB.icon('read')} Chapter 10: ${esc((JB.chapter('ch10') || {}).title || 'Games')}</a></section>`;
    }

    function renderPanel() {
      const setup = st.phase === 'setup', over = st.phase === 'over';
      let params = '';
      if (p.game === 'nim') params = `<div class="chips">${GAMES.nim.starts.map((s, i) => `<button class="chip ${pr.startIdx === i ? 'on' : ''}" data-start="${i}">${esc(s.label)}</button>`).join('')}<button class="chip ${pr.startIdx === -1 ? 'on' : ''}" data-start="-1">${JB.icon('shuffle')} Random</button></div>`;
      if (p.game === 'take') params = `${p.moves === 'k' ? `<label class="cl-inl">k = <select data-p="k">${[2, 3, 4, 5, 6].map((k) => `<option ${k === pr.k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>` : ''}
        <label class="cl-range">Stones: <b>${pr.n}</b><input type="range" min="5" max="40" value="${pr.n}" data-p="n" aria-label="Number of stones"></label>`;
      if (p.game === 'divisor') params = `<label class="cl-range">Start: <b>${pr.n}</b><input type="range" min="2" max="60" value="${pr.n}" data-p="n" aria-label="Starting number"></label>`;
      if (p.game === 'king') params = `<div class="chips">${[[7, 7], [7, 6], [6, 6], [5, 2]].map(([x, y]) => `<button class="chip ${pr.pos[0] === x && pr.pos[1] === y ? 'on' : ''}" data-pos="${x},${y}">(${x}, ${y})${x === 7 && y === 7 ? ' corner' : ''}</button>`).join('')}</div>`;
      if (p.game === 'dominoes') params = `<div class="chips">${[[4, 4], [3, 4], [2, 5], [2, 4]].map(([R, C]) => `<button class="chip ${pr.R === R && pr.C === C ? 'on' : ''}" data-rc="${R},${C}">${R}×${C}</button>`).join('')}</div>`;
      panel.innerHTML = `
        ${setup ? `<section class="cl-card"><div class="cl-h">1 · Choose the start</div>${params || '<p class="small muted">The total starts at 0.</p>'}</section>
        <section class="cl-card"><div class="cl-h">2 · Who moves first?</div><div class="seg" role="radiogroup" data-k="first">${[['you', 'You'], ['cpu', 'The computer']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${(v === 'you') === st.youFirst}" class="${(v === 'you') === st.youFirst ? 'on' : ''}" data-first="${v}">${l}</button>`).join('')}</div></section>
        <section class="cl-card cl-predict"><div class="cl-h">3 · Predict</div><p class="cl-q">From this start, with perfect play, who wins?</p><div class="seg" role="radiogroup">${[['first', 'First player'], ['second', 'Second player']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${st.predict === v}" class="${st.predict === v ? 'on' : ''}" data-pred="${v}">${l}</button>`).join('')}</div></section>
        <button class="btn btn-primary btn-lg cl-go" data-go="1">${JB.icon('play')} Start the game</button>` : ''}
        ${st.phase === 'play' ? `<section class="cl-card"><div class="cl-h">Game</div><p class="small muted">You are the ${st.youFirst ? 'first' : 'second'} player. ${st.predict ? 'You predicted: ' + st.predict + ' player wins.' : ''}</p><button class="btn btn-sm btn-ghost" data-resign="1">Stop and show the strategy</button></section>` : ''}
        ${over ? revealHtml() + `<div class="row"><button class="btn btn-primary" data-again="1">${JB.icon('refresh')} Play again</button><button class="btn" data-setup="1">Change the start</button></div>` : ''}
        ${st.log.length ? `<section class="cl-card"><div class="cl-h">Moves</div><ol class="cl-log">${st.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ol></section>` : ''}
        ${probList(p.problems)}`;
      const log = panel.querySelector('.cl-log'); if (log) log.scrollTop = log.scrollHeight;
    }
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.start != null) { pr.startIdx = +b.dataset.start; pr.piles = pr.startIdx >= 0 ? GAMES.nim.starts[pr.startIdx].piles.slice() : GAMES.nim.randomStart(); freshStart(); render(); }
      if (b.dataset.pos) { pr.pos = b.dataset.pos.split(',').map(Number); freshStart(); render(); }
      if (b.dataset.rc) { [pr.R, pr.C] = b.dataset.rc.split(',').map(Number); freshStart(); render(); }
      if (b.dataset.first) { st.youFirst = b.dataset.first === 'you'; renderPanel(); }
      if (b.dataset.pred) { st.predict = b.dataset.pred; renderPanel(); }
      if (b.dataset.go) begin();
      if (b.dataset.again) begin();
      if (b.dataset.setup) { st.phase = 'setup'; freshStart(); say(''); render(); }
      if (b.dataset.resign) { st.phase = 'over'; st.winner = 'cpu'; render(); say('Stopped. Here is the theory.'); }
    });
    panel.addEventListener('input', (e) => { const t = e.target; if (t.dataset.p === 'n') { pr.n = +t.value; t.previousElementSibling.textContent = pr.n; freshStart(); box.querySelector('.cl-gpos').innerHTML = posHtml(true); } });
    panel.addEventListener('change', (e) => { const t = e.target; if (t.dataset.p === 'k') { pr.k = +t.value; freshStart(); render(); } if (t.dataset.p === 'n') renderPanel(); });
    render();
  }

  /* =================================================================
     registry
     ================================================================= */
  const ART = `<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g transform="translate(46 18)">${Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 21}" y="${Math.floor(i / 4) * 21}" width="21" height="21" fill="${(i + Math.floor(i / 4)) % 2 ? 'var(--topic-C)' : 'var(--surface)'}" opacity="${(i + Math.floor(i / 4)) % 2 ? .55 : 1}"/>`).join('')}
      <rect x="2" y="2" width="38" height="17" rx="4" fill="none" stroke="var(--ink)" stroke-width="2.2"/><rect x="44" y="23" width="17" height="38" rx="4" fill="none" stroke="var(--ink)" stroke-width="2.2"/><path d="M0 0h84v84H0z" fill="none" stroke="var(--line-2)"/></g>
    <g transform="translate(180 14)" stroke-width="2.4"><path d="M10 80L50 10L90 80Z" fill="none" stroke="var(--topic-C)"/><path d="M10 80L50 52M90 80L50 52M50 10L50 52" stroke="var(--ink-2)" stroke-dasharray="4 4" fill="none"/>
      ${[[10, 80], [50, 10], [90, 80], [50, 52]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="var(--surface)" stroke="var(--ink)"/>`).join('')}</g></svg>`;

  JB.labs.register({
    id: 'comb', title: 'Combinatorics lab', area: 'C',
    blurb: 'Tile boards and see why colourings forbid it, track invariants move by move, build graphs, and play the computer until you see the P-positions.',
    art: ART, chapters: ['ch07', 'ch08', 'ch09', 'ch10', 'ch11'],
    presets: P.map((p) => ({ id: p.id, title: p.title, ch: p.ch, problems: probIds(p.problems), blurb: p.notice })),
    render(el, { preset }) {
      teardown();
      const p = P.find((x) => x.id === preset);
      if (!p) { startScreen(el); return; }
      const { stage, panel } = framePage(el, p);
      if (p.wb === 'boards') boards(stage, panel, p);
      else if (p.wb === 'inv') invariants(stage, panel, p);
      else if (p.wb === 'graphs') graphs(stage, panel, p);
      else games(stage, panel, p);
    },
  });
})(typeof window !== 'undefined' ? window : null);
