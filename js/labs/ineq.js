/* =====================================================================
   Forty out of Forty · Inequality lab (area A)
   Also defines JB.expr: a small, safe expression parser/compiler shared with the
   number theory lab. No eval, no Function: user text becomes an AST, then closures.
   ===================================================================== */
(function () {
  'use strict';
  const JB = window.JB;
  if (!JB) return;

  /* =================================================================
     1. JB.expr — tokenizer, recursive-descent parser, closure compiler, TeX
     ================================================================= */
  const MAXS = 9007199254740991;
  const isInt = Number.isInteger;
  function gcd2(a, b) { a = Math.abs(a); b = Math.abs(b); if (!isInt(a) || !isInt(b)) return NaN; while (b) { const t = a % b; a = b; b = t; } return a; }
  function lcm2(a, b) { if (!a || !b) return 0; const g = gcd2(a, b); return Math.abs(a / g * b); }
  function modf(a, b) { if (!b) return NaN; const r = a % b; return r !== 0 && (r < 0) !== (b < 0) ? r + b : r; }
  let OVER = false;
  const big = (r) => { if (r > MAXS || r < -MAXS) OVER = true; return r; };
  function ipow(a, b) {
    if (isInt(a) && isInt(b) && b >= 0 && b <= 4096) {
      if (a === 0) return b === 0 ? 1 : 0;
      if (a === 1) return 1;
      if (a === -1) return b % 2 ? -1 : 1;
      let r = 1, x = a, e = b;
      while (e > 0) { if (e & 1) r *= x; e >>= 1; if (e) x *= x; if (!isFinite(r) || !isFinite(x)) { OVER = true; return Math.pow(a, b); } }
      return big(r);
    }
    return Math.pow(a, b);
  }
  function factf(n) { if (!isInt(n) || n < 0 || n > 170) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return big(r); }
  function rootf(x, n) { if (!isInt(n) || n < 1) return Math.pow(x, 1 / n); if (x < 0) return n % 2 ? -Math.pow(-x, 1 / n) : NaN; const r = Math.pow(x, 1 / n), k = Math.round(r); return ipow(k, n) === x ? k : r; }
  function mulmod(a, b, m) { return Number((BigInt(a) * BigInt(b)) % BigInt(m)); }
  function powmod(a, e, m) { let r = 1n, x = BigInt(a) % BigInt(m), M = BigInt(m), k = BigInt(e); if (x < 0n) x += M; while (k > 0n) { if (k & 1n) r = (r * x) % M; x = (x * x) % M; k >>= 1n; } return r; }
  function isPrime(n) {
    if (!isInt(n) || n < 2) return false;
    if (n < 4) return true;
    if (n % 2 === 0 || n % 3 === 0) return false;
    if (n < 25e6) { for (let i = 5; i * i <= n; i += 6) if (n % i === 0 || n % (i + 2) === 0) return false; return true; }
    if (n > MAXS) return false;
    // deterministic Miller-Rabin for n < 3.3e24
    let d = BigInt(n - 1), s = 0; const N = BigInt(n);
    while ((d & 1n) === 0n) { d >>= 1n; s++; }
    for (const a of [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]) {
      let x = powmod(a, d, n);
      if (x === 1n || x === N - 1n) continue;
      let ok = false;
      for (let r = 1; r < s; r++) { x = (x * x) % N; if (x === N - 1n) { ok = true; break; } }
      if (!ok) return false;
    }
    return true;
  }
  function factor(n) {
    n = Math.abs(n); const out = [];
    if (!isInt(n) || n < 2 || n > 1e13) return out;
    for (const p of [2, 3]) { if (n % p === 0) { let e = 0; while (n % p === 0) { n /= p; e++; } out.push([p, e]); } }
    for (let p = 5; p * p <= n; p += 6) for (const q of [p, p + 2]) if (n % q === 0) { let e = 0; while (n % q === 0) { n /= q; e++; } out.push([q, e]); }
    if (n > 1) out.push([n, 1]);
    return out;
  }
  function isSq(n) { if (!isInt(n) || n < 0 || n > MAXS) return false; const r = Math.round(Math.sqrt(n)); return r * r === n || (r - 1) * (r - 1) === n || (r + 1) * (r + 1) === n; }
  function isCube(n) { if (!isInt(n) || Math.abs(n) > MAXS) return false; const r = Math.round(Math.cbrt(n)); return r * r * r === n; }
  function isPow(n, b) { if (!isInt(n) || !isInt(b) || n < 1 || b < 2) return b === 1 ? n === 1 : false; while (n % b === 0) n /= b; return n === 1; }
  function valf(n, p) { if (!isInt(n) || !isInt(p) || p < 2 || n === 0) return NaN; n = Math.abs(n); let e = 0; while (n % p === 0) { n /= p; e++; } return e; }
  function phiF(n) { if (!isInt(n) || n < 1) return NaN; let r = n; for (const [p] of factor(n)) r = r / p * (p - 1); return r; }
  function tauF(n) { if (!isInt(n) || n < 1) return NaN; return factor(n).reduce((t, [, e]) => t * (e + 1), 1); }
  function sigmaF(n) { if (!isInt(n) || n < 1) return NaN; return factor(n).reduce((t, [p, e]) => t * (ipow(p, e + 1) - 1) / (p - 1), 1); }
  /* equality: exact for integers, relative tolerance otherwise */
  function eqv(a, b) { if (isInt(a) && isInt(b)) return a === b; if (!isFinite(a) || !isFinite(b)) return a === b; return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)); }

  const FUNCS = {
    sqrt: [1, Math.sqrt], cbrt: [1, Math.cbrt], abs: [1, Math.abs], floor: [1, Math.floor], ceil: [1, Math.ceil], round: [1, Math.round],
    min: [-1, Math.min], max: [-1, Math.max], mod: [2, modf], root: [2, rootf], gcd: [-1, (...a) => a.reduce(gcd2)], lcm: [-1, (...a) => a.reduce(lcm2)],
    fact: [1, factf], isprime: [1, (n) => isPrime(n)], issq: [1, isSq], iscube: [1, isCube], ispow: [2, isPow], val: [2, valf], phi: [1, phiF], tau: [1, tauF], sigma: [1, sigmaF],
  };
  const CONSTS = { pi: Math.PI };
  const KEYWORDS = new Set(['and', 'or', 'mod']);

  function tokenize(src) {
    const s = String(src).replace(/[−–]/g, '-').replace(/[·×⋅]/g, '*').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/≠/g, '!=')
      .replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^').replace(/÷/g, '/').replace(/∣/g, '|').replace(/√/g, 'sqrt');
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const rest = s.slice(i);
      let m;
      if ((m = /^(\d+(\.\d*)?|\.\d+)/.exec(rest))) { out.push({ k: 'num', v: parseFloat(m[0]), p: i }); i += m[0].length; continue; }
      if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) { const w = m[0]; out.push(w === 'and' || w === 'or' ? { k: 'op', v: w === 'and' ? '&&' : '||', p: i } : { k: 'name', v: w, p: i }); i += w.length; continue; }
      const two = rest.slice(0, 2);
      if (['>=', '<=', '!=', '==', '&&', '||', '=<', '=>'].includes(two)) { out.push({ k: 'op', v: two === '=<' ? '<=' : two === '=>' ? '>=' : two, p: i }); i += 2; continue; }
      if ('+-*/^(),|!=<>%'.includes(c)) { out.push({ k: 'op', v: c, p: i }); i++; continue; }
      throw new Error('I cannot read “' + c + '” (position ' + (i + 1) + ').');
    }
    out.push({ k: 'end', p: s.length });
    return out;
  }

  /* vars: array of allowed variable names, or null for "any single letters" (auto) */
  function parse(src, vars) {
    const toks = tokenize(src);
    let pos = 0;
    const auto = !vars;
    const names = auto ? [] : vars.slice();
    const peek = () => toks[pos];
    const isOp = (v) => toks[pos].k === 'op' && toks[pos].v === v;
    const eat = (v) => { if (isOp(v)) { pos++; return true; } return false; };
    const fail = (msg) => { throw new Error(msg); };
    function varNode(n) {
      let i = names.indexOf(n);
      if (i < 0) { if (auto && /^[A-Za-z]$/.test(n)) { names.push(n); i = names.length - 1; } else return null; }
      return { t: 'var', i, n };
    }
    function resolveName(n, callNext) {
      if (n in CONSTS && !names.includes(n)) return { t: 'num', v: CONSTS[n], c: n };
      const direct = varNode(n);
      if (direct) return direct;
      if (n.length > 1 && /^[A-Za-z]+$/.test(n) && !callNext) {
        const parts = n.split('').map((ch) => (auto ? varNode(ch) : names.includes(ch) ? varNode(ch) : null));
        if (parts.every(Boolean)) return parts.reduce((a, b) => ({ t: 'bin', op: '*', a, b, imp: true }));
      }
      if (callNext) fail('Unknown function “' + n + '”. For a product write ' + n.split('').join('*') + '*(…).');
      fail('Unknown name “' + n + '”' + (vars ? ' (variables: ' + vars.join(', ') + ')' : '') + '.');
    }
    function primaryStarts(tk) { return tk.k === 'num' || (tk.k === 'name' && !KEYWORDS.has(tk.v)) || (tk.k === 'op' && tk.v === '('); }
    function parsePrimary() {
      const tk = peek();
      if (tk.k === 'num') { pos++; return { t: 'num', v: tk.v }; }
      if (tk.k === 'op' && tk.v === '(') { pos++; const e = parseOr(); if (!eat(')')) fail('A bracket “)” is missing.'); return { t: 'par', a: e }; }
      if (tk.k === 'name') {
        pos++;
        const callNext = isOp('(');
        if (FUNCS[tk.v] && callNext) {
          pos++;
          const args = [];
          if (!isOp(')')) { do { args.push(parseOr()); } while (eat(',')); }
          if (!eat(')')) fail('A bracket “)” is missing after ' + tk.v + '(…).');
          const ar = FUNCS[tk.v][0];
          if (ar > 0 && args.length !== ar) fail(tk.v + ' needs ' + ar + ' argument' + (ar > 1 ? 's' : '') + '.');
          if (!args.length) fail(tk.v + ' needs an argument.');
          return { t: 'call', f: tk.v, args };
        }
        if (FUNCS[tk.v] && !names.includes(tk.v)) fail(tk.v + ' needs brackets: ' + tk.v + '(…).');
        return resolveName(tk.v, callNext && !(tk.v.length === 1));
      }
      if (tk.k === 'end') fail('The expression ends too early.');
      fail('Unexpected “' + tk.v + '” at position ' + (tk.p + 1) + '.');
    }
    function parsePostfix() { let a = parsePrimary(); while (isOp('!') && !(toks[pos + 1] && toks[pos + 1].k === 'op' && toks[pos + 1].v === '=' && false)) { pos++; a = { t: 'fact', a }; } return a; }
    function parsePow() { const b = parsePostfix(); if (eat('^')) { const e = parseUnary(); return { t: 'bin', op: '^', a: b, b: e }; } return b; }
    function parseUnary() { if (eat('-')) return { t: 'neg', a: parseUnary() }; if (eat('+')) return parseUnary(); return parsePow(); }
    function parseMul() {
      let a = parseUnary();
      for (;;) {
        const tk = peek();
        if (tk.k === 'op' && (tk.v === '*' || tk.v === '/' || tk.v === '%')) { pos++; a = { t: 'bin', op: tk.v, a, b: parseUnary() }; }
        else if (tk.k === 'name' && tk.v === 'mod' && !(toks[pos + 1].k === 'op' && toks[pos + 1].v === '(')) { pos++; a = { t: 'bin', op: '%', a, b: parseUnary() }; }
        else if (primaryStarts(tk)) { a = { t: 'bin', op: '*', a, b: parseUnary(), imp: true }; }
        else break;
      }
      return a;
    }
    function parseAdd() { let a = parseMul(); for (;;) { if (eat('+')) a = { t: 'bin', op: '+', a, b: parseMul() }; else if (eat('-')) a = { t: 'bin', op: '-', a, b: parseMul() }; else break; } return a; }
    function parseDvd() { let a = parseAdd(); while (eat('|')) a = { t: 'dvd', a, b: parseAdd() }; return a; }
    const CMP = ['<=', '>=', '!=', '==', '=', '<', '>'];
    function parseCmp() {
      const first = parseDvd();
      const parts = [];
      let left = first;
      for (;;) {
        const tk = peek();
        if (tk.k === 'op' && CMP.includes(tk.v)) { pos++; const right = parseDvd(); parts.push({ t: 'cmp', op: tk.v === '==' ? '=' : tk.v, a: left, b: right }); left = right; }
        else break;
      }
      if (!parts.length) return first;
      return parts.length === 1 ? parts[0] : { t: 'and', args: parts };
    }
    function parseAnd() { const a = [parseCmp()]; while (eat('&&')) a.push(parseCmp()); return a.length > 1 ? { t: 'and', args: a } : a[0]; }
    function parseOr() { const a = [parseAnd()]; while (eat('||')) a.push(parseAnd()); return a.length > 1 ? { t: 'or', args: a } : a[0]; }
    if (!String(src).trim()) fail('Type an expression first.');
    const items = [parseOr()];
    while (eat(',')) items.push(parseOr());
    if (peek().k !== 'end') fail('Unexpected “' + peek().v + '” at position ' + (peek().p + 1) + '.');
    return { ast: items.length > 1 ? { t: 'and', args: items } : items[0], vars: names };
  }

  const BOOL = new Set(['cmp', 'and', 'or', 'dvd']);
  function compileAst(n) {
    switch (n.t) {
      case 'num': { const v = n.v; return () => v; }
      case 'var': { const i = n.i; return (x) => x[i]; }
      case 'par': return compileAst(n.a);
      case 'neg': { const a = compileAst(n.a); return (x) => -a(x); }
      case 'fact': { const a = compileAst(n.a); return (x) => factf(a(x)); }
      case 'bin': {
        const a = compileAst(n.a), b = compileAst(n.b);
        switch (n.op) {
          case '+': return (x) => big(a(x) + b(x));
          case '-': return (x) => big(a(x) - b(x));
          case '*': return (x) => big(a(x) * b(x));
          case '/': return (x) => a(x) / b(x);
          case '%': return (x) => modf(a(x), b(x));
          case '^': return (x) => ipow(a(x), b(x));
        }
        break;
      }
      case 'call': {
        const f = FUNCS[n.f][1], args = n.args.map(compileAst);
        if (args.length === 1) { const a0 = args[0]; return (x) => f(a0(x)); }
        if (args.length === 2) { const a0 = args[0], a1 = args[1]; return (x) => f(a0(x), a1(x)); }
        return (x) => f(...args.map((g) => g(x)));
      }
      case 'dvd': { const a = compileAst(n.a), b = compileAst(n.b); return (x) => { const d = a(x), v = b(x); return isInt(d) && isInt(v) && (d === 0 ? v === 0 : v % d === 0); }; }
      case 'cmp': {
        const a = compileAst(n.a), b = compileAst(n.b);
        switch (n.op) {
          case '=': return (x) => eqv(a(x), b(x));
          case '!=': return (x) => !eqv(a(x), b(x));
          case '<': return (x) => a(x) < b(x);
          case '>': return (x) => a(x) > b(x);
          case '<=': return (x) => a(x) <= b(x);
          case '>=': return (x) => a(x) >= b(x);
        }
        break;
      }
      case 'and': { const fs = n.args.map(compileAst); return (x) => { for (const f of fs) if (!f(x)) return false; return true; }; }
      case 'or': { const fs = n.args.map(compileAst); return (x) => { for (const f of fs) if (f(x)) return true; return false; }; }
    }
    throw new Error('Cannot compile this expression.');
  }

  /* TeX rendering of an AST (for "I read this as …") */
  const PREC = { or: 1, and: 2, cmp: 3, dvd: 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6, neg: 7, '^': 8, fact: 9 };
  const prec = (n) => (n.t === 'bin' ? PREC[n.op] : n.t === 'num' || n.t === 'var' || n.t === 'call' || n.t === 'par' ? 10 : PREC[n.t] || 10);
  const CMPTEX = { '=': '=', '!=': '\\ne', '<': '<', '>': '>', '<=': '\\le', '>=': '\\ge' };
  function numTex(v) { if (v === Math.PI) return '\\pi'; const s = String(+v.toPrecision(10)); return s.includes('e') ? s.replace(/e\+?(-?\d+)/, '\\cdot10^{$1}') : s; }
  function toTeX(n) {
    if (typeof n === 'string') n = parse(n, null).ast;
    const wrap = (c, p) => (prec(c) < p ? '\\left(' + toTeX(c) + '\\right)' : toTeX(c));
    switch (n.t) {
      case 'num': return numTex(n.v);
      case 'var': return n.n.length > 1 ? '\\mathit{' + n.n + '}' : n.n;
      case 'par': return n.a.t === 'bin' && n.a.op === '/' ? toTeX(n.a) : '\\left(' + toTeX(n.a) + '\\right)';
      case 'neg': return '-' + wrap(n.a, 7);
      case 'fact': return wrap(n.a, 10) + '!';
      case 'bin': {
        const a = n.op === '/' ? n.a : n.a, b = n.b;
        if (n.op === '/') return '\\frac{' + toTeX(a.t === 'par' ? a.a : a) + '}{' + toTeX(b.t === 'par' ? b.a : b) + '}';
        if (n.op === '^') return (prec(a) < 10 || a.t === 'call' || a.t === 'fact' ? '\\left(' + toTeX(a.t === 'par' ? a.a : a) + '\\right)' : toTeX(a)) + '^{' + toTeX(b.t === 'par' ? b.a : b) + '}';
        if (n.op === '*') { const L = wrap(a, 6), R = b.t === 'neg' ? '\\left(' + toTeX(b) + '\\right)' : wrap(b, 6); const dot = (b.t === 'num' || (b.t === 'bin' && b.op === '^' && b.a.t === 'num')) || (a.t === 'num' && b.t === 'num'); return L + (dot ? '\\cdot ' : n.imp ? '' : '\\,') + R; }
        if (n.op === '%') return wrap(a, 6) + '\\bmod ' + wrap(b, 6.5);
        return wrap(a, 5) + n.op + wrap(b, n.op === '-' ? 5.5 : 5);
      }
      case 'call': {
        const A = n.args.map(toTeX);
        if (n.f === 'sqrt') return '\\sqrt{' + A[0] + '}';
        if (n.f === 'cbrt') return '\\sqrt[3]{' + A[0] + '}';
        if (n.f === 'root') return '\\sqrt[' + A[1] + ']{' + A[0] + '}';
        if (n.f === 'abs') return '\\left|' + A[0] + '\\right|';
        if (n.f === 'floor') return '\\left\\lfloor ' + A[0] + '\\right\\rfloor';
        if (n.f === 'ceil') return '\\left\\lceil ' + A[0] + '\\right\\rceil';
        if (n.f === 'fact') return wrap(n.args[0], 10) + '!';
        if (n.f === 'mod') return wrap(n.args[0], 6) + '\\bmod ' + wrap(n.args[1], 6.5);
        if (n.f === 'val') return 'v_{' + A[1] + '}\\left(' + A[0] + '\\right)';
        if (n.f === 'issq') return A[0] + '\\text{ is a square}';
        if (n.f === 'iscube') return A[0] + '\\text{ is a cube}';
        if (n.f === 'isprime') return A[0] + '\\text{ is prime}';
        if (n.f === 'ispow') return A[0] + '\\text{ is a power of }' + A[1];
        if (n.f === 'phi') return '\\varphi\\left(' + A[0] + '\\right)';
        if (n.f === 'sigma') return '\\sigma\\left(' + A[0] + '\\right)';
        if (n.f === 'tau') return '\\tau\\left(' + A[0] + '\\right)';
        return '\\operatorname{' + n.f + '}\\left(' + A.join(',') + '\\right)';
      }
      case 'dvd': return wrap(n.a, 5) + '\\mid ' + wrap(n.b, 5);
      case 'cmp': return toTeX(n.a) + CMPTEX[n.op] + toTeX(n.b);
      case 'and': return n.args.map(toTeX).join(',\\quad ');
      case 'or': return n.args.map((c) => wrap(c, 2)).join('\\ \\text{or}\\ ');
    }
    return '';
  }
  function walk(n, fn) { fn(n); if (n.a) walk(n.a, fn); if (n.b) walk(n.b, fn); if (n.args) n.args.forEach((c) => walk(c, fn)); }

  JB.expr = {
    parse,
    toTeX,
    walk,
    compileAst,
    /* compile(src, vars) → fn(valuesArray | {name: value}); fn.vars, fn.ast, fn.isBool */
    compile(src, vars) {
      const r = typeof src === 'object' && src.ast ? src : parse(src, vars || null);
      const g = compileAst(r.ast);
      const names = r.vars;
      const fn = (x) => g(Array.isArray(x) ? x : names.map((n) => x[n]));
      fn.raw = g; fn.vars = names; fn.ast = r.ast; fn.isBool = BOOL.has(r.ast.t) || (r.ast.t === 'call' && /^is/.test(r.ast.f));
      return fn;
    },
    /* variables used, in the canonical order of `allowed` */
    usedVars(src, allowed) { const r = parse(src, allowed); const used = new Set(); walk(r.ast, (n) => { if (n.t === 'var') used.add(n.n); }); return allowed.filter((v) => used.has(v)); },
    funcs: Object.keys(FUNCS),
    /* set when an integer result left the exactly representable range (|n| > 2^53) */
    overflow: { reset() { OVER = false; }, get: () => OVER },
    util: { gcd: gcd2, lcm: lcm2, mod: modf, ipow, fact: factf, isPrime, factor, isSq, isCube, isPow, val: valf, phi: phiF, tau: tauF, sigma: sigmaF, eqv, powmod, mulmod },
  };

  /* =================================================================
     2. small shared helpers (colours, canvas, numbers)
     ================================================================= */
  let probe = null;
  function rgb(token) {
    if (!probe || !probe.isConnected) { probe = document.createElement('span'); probe.style.display = 'none'; document.body.appendChild(probe); }
    probe.style.color = ''; probe.style.color = 'var(' + token + ')';
    const m = (getComputedStyle(probe).color.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
    return [m[0], m[1], m[2]];
  }
  function palette() {
    const P = {};
    for (const k of ['ink', 'ink-2', 'muted', 'faint', 'line', 'line-2', 'accent', 'accent-soft', 'warm', 'warm-soft', 'good', 'bad', 'bad-soft', 'surface', 'surface-2', 'sunk', 'bg']) P[k] = rgb('--' + k);
    P.css = (k, a) => { const c = P[k]; return a == null ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
    return P;
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  function setupCanvas(cv, w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function fmt(x, d = 4) {
    if (x == null || Number.isNaN(x)) return '—';
    if (!isFinite(x)) return x > 0 ? '∞' : '−∞';
    if (Math.abs(x) < 1e-12) x = 0;
    const a = Math.abs(x);
    let s;
    if (a !== 0 && (a < 1e-3 || a >= 1e6)) { const e = Math.floor(Math.log10(a)); s = (x / Math.pow(10, e)).toFixed(2) + '·10' + String(e).split('').map((c) => SUP[c]).join(''); }
    else s = String(+x.toFixed(d));
    return s.replace(/^-/, '−');
  }
  const tex = (t, display) => `<span class="${display ? 'md' : 'mi'}">${JB.esc(t)}</span>`;
  JB.labkit = JB.labkit || { rgb, palette, setupCanvas, fmt, mix };

  /* lifecycle: everything a lab instance starts is stopped on the next route */
  function lifecycle() {
    const fns = [];
    const off = JB.on('beforeroute', () => { fns.forEach((f) => { try { f(); } catch (e) {} }); fns.length = 0; off(); });
    return { add: (f) => fns.push(f) };
  }

  /* =================================================================
     3. presets: real inequalities from the book
     ================================================================= */
  const S = Math.sqrt, R2 = Math.SQRT2;
  const prm = (n, min, max, init, log) => ({ n, min, max, init, log: !!log });
  /* condition builders: params → full variable list, or {bad: reason} */
  const homog = (L, H, ia, ib, log) => ({ params: [prm('a', L, H, ia, log), prm('b', L, H, ib, log)], map: (p) => [p[0], p[1], 1], forced: '\\text{homogeneous: scale so that }c=1' });
  const sumFix = (s, ia, ib, names = ['a', 'b', 'c']) => ({
    params: [prm(names[0], s * 0.004, s * 0.992, ia), prm(names[1], s * 0.004, s * 0.992, ib)],
    map: (p) => { const c = s - p[0] - p[1]; return c > 0 ? [p[0], p[1], c] : { bad: `${names[2]} = ${fmt(s)} − ${names[0]} − ${names[1]} would be ${fmt(c)}, not positive` }; },
    forced: `${names[2]}=${s === 1 ? '' : s}${s === 1 ? '1' : ''}-${names[0]}-${names[1]}`,
  });
  const prodFix = (k, L, H, ia, ib) => ({ params: [prm('a', L, H, ia, true), prm('b', L, H, ib, true)], map: (p) => [p[0], p[1], k / (p[0] * p[1])], forced: `c=\\frac{${k}}{ab}` });
  const sphereFix = (r2, L, H, ia, ib, r2tex) => ({
    params: [prm('a', L, H, ia), prm('b', L, H, ib)],
    map: (p) => { const t = r2 - p[0] * p[0] - p[1] * p[1]; return t > 0 ? [p[0], p[1], S(t)] : { bad: `a² + b² = ${fmt(p[0] * p[0] + p[1] * p[1])} leaves no room for c > 0` }; },
    forced: `c=\\sqrt{${r2tex}-a^2-b^2}`,
  });
  const cyc3 = (f) => ([a, b, c]) => f(a, b, c) + f(b, c, a) + f(c, a, b);

  const PRESETS = [
    Object.assign({
      id: 'j2026', title: 'JBMO 2026, Problem 1', problems: ['paper-2026-p1', 'ex:j2026'], vars: ['a', 'b', 'c'],
      st: '\\frac{a^4}{a^2+2b+2c}+\\frac{b^4}{b^2+2c+2a}+\\frac{c^4}{c^2+2a+2b}\\ \\ge\\ \\frac35', cond: 'a,b,c>0,\\quad a^2+b^2+c^2\\ge3',
      params: [prm('a', 0.05, 3, 1.4), prm('b', 0.05, 3, 0.8), prm('c', 0.05, 3, 1)],
      map: (p) => { const q = p[0] * p[0] + p[1] * p[1] + p[2] * p[2]; return q >= 3 - 1e-12 ? p.slice() : { bad: `a² + b² + c² = ${fmt(q)} < 3: the condition fails` }; },
      forced: '', L: cyc3((a, b, c) => a ** 4 / (a * a + 2 * b + 2 * c)), R: () => 0.6, dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c=1',
      why: 'Engel form: the sum is at least <span class="mi">\\frac{Q^2}{Q+4S}</span> with <span class="mi">Q=a^2+b^2+c^2</span>, <span class="mi">S=a+b+c</span>. Then <span class="mi">S\\le\\sqrt{3Q}</span> and <span class="mi">Q\\ge3</span> finish. Every step is tight at <span class="mi">a=b=c=1</span>, on the boundary of the condition.',
    }),
    Object.assign({
      id: 'j2002', title: 'JBMO 2002, Problem 4', problems: ['paper-2002-p4', 'ex:j2002'], vars: ['a', 'b', 'c'],
      st: '\\frac1{b(a+b)}+\\frac1{c(b+c)}+\\frac1{a(c+a)}\\ \\ge\\ \\frac{27}{2(a+b+c)^2}', cond: 'a,b,c>0',
      L: ([a, b, c]) => 1 / (b * (a + b)) + 1 / (c * (b + c)) + 1 / (a * (c + a)), R: ([a, b, c]) => 27 / (2 * (a + b + c) ** 2), dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c',
      why: 'AM-GM on the three fractions, then AM-GM again on <span class="mi">abc</span> and on <span class="mi">(a+b)(b+c)(c+a)</span>. All three steps are equalities when <span class="mi">a=b=c</span>.',
    }, homog(0.05, 4, 1.6, 0.7, true)),
    Object.assign({
      id: 'nesbitt', title: 'Nesbitt’s inequality', problems: ['ex:nesbitt'], vars: ['a', 'b', 'c'],
      st: '\\frac{a}{b+c}+\\frac{b}{c+a}+\\frac{c}{a+b}\\ \\ge\\ \\frac32', cond: 'a,b,c>0',
      L: cyc3((a, b, c) => a / (b + c)), R: () => 1.5, dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c',
      why: 'Homogeneous of degree 0, so normalise <span class="mi">a+b+c=3</span>. Each term is <span class="mi">f(a)=\\frac{a}{3-a}</span>, convex on <span class="mi">(0,3)</span>, and Jensen gives <span class="mi">3f(1)=\\frac32</span>. Try it in the function explorer.',
    }, homog(0.05, 6, 2.2, 0.5, true)),
    Object.assign({
      id: 'j2025', title: 'JBMO 2025, Problem 1', problems: ['paper-2025-p1', 'ex:j2025'], vars: ['a', 'b', 'c'],
      st: '\\sum_{\\text{cyc}}\\frac{(a^2+bc)^2}{b+c}\\ \\ge\\ \\frac{2abc\\,(a+b+c)^2}{ab+bc+ca}', cond: 'a,b,c>0',
      L: cyc3((a, b, c) => (a * a + b * c) ** 2 / (b + c)), R: ([a, b, c]) => (2 * a * b * c * (a + b + c) ** 2) / (a * b + b * c + c * a), dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c',
      why: 'Engel form on the left gives <span class="mi">\\frac{(s^2-q)^2}{2s}</span>; on the right bound <span class="mi">abc\\le\\frac{q^2}{3s}</span> (with <span class="mi">s=a+b+c</span>, <span class="mi">q=ab+bc+ca</span>). What is left depends only on <span class="mi">s^2/q\\ge3</span>.',
    }, homog(0.05, 4, 1.8, 0.6, true)),
    Object.assign({
      id: 'j2014', title: 'JBMO 2014, Problem 3', problems: ['paper-2014-p3', 'ex:j2014'], vars: ['a', 'b', 'c'],
      st: '\\Bigl(a+\\frac1b\\Bigr)^2+\\Bigl(b+\\frac1c\\Bigr)^2+\\Bigl(c+\\frac1a\\Bigr)^2\\ \\ge\\ 3(a+b+c+1)', cond: 'a,b,c>0,\\quad abc=1',
      L: ([a, b, c]) => (a + 1 / b) ** 2 + (b + 1 / c) ** 2 + (c + 1 / a) ** 2, R: ([a, b, c]) => 3 * (a + b + c + 1), dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c=1',
      why: 'QM-AM turns the left side into at least <span class="mi">\\frac{(s+t)^2}{3}</span>, with <span class="mi">s=a+b+c</span> and <span class="mi">t=\\frac1a+\\frac1b+\\frac1c\\ge3</span>. Then <span class="mi">\\frac{(s+3)^2}{3}\\ge3(s+1)</span> is <span class="mi">s(s-3)\\ge0</span>, true since <span class="mi">s\\ge3</span>.',
    }, prodFix(1, 0.12, 8, 2, 0.7)),
    Object.assign({
      id: 'j2012', title: 'JBMO 2012, Problem 1', problems: ['paper-2012-p1', 'ex:j2012'], vars: ['a', 'b', 'c'],
      st: '\\sum_{\\text{sym}}\\frac ab+6\\ \\ge\\ 2\\sqrt2\\left(\\sqrt{\\tfrac{1-a}{a}}+\\sqrt{\\tfrac{1-b}{b}}+\\sqrt{\\tfrac{1-c}{c}}\\right)', cond: 'a,b,c>0,\\quad a+b+c=1',
      L: ([a, b, c]) => a / b + b / a + b / c + c / b + c / a + a / c + 6, R: ([a, b, c]) => 2 * R2 * (S((1 - a) / a) + S((1 - b) / b) + S((1 - c) / c)), dir: '>=', eq: [[1 / 3, 1 / 3, 1 / 3]], eqText: 'a=b=c=\\tfrac13',
      why: 'Because <span class="mi">1-a=b+c</span>, the left side is <span class="mi">\\sum(u^2+2)</span> with <span class="mi">u=\\sqrt{\\frac{1-a}{a}}</span>, and <span class="mi">u^2+2\\ge2\\sqrt2\\,u</span> is just <span class="mi">(u-\\sqrt2)^2\\ge0</span>.',
    }, sumFix(1, 0.5, 0.2)),
    {
      id: 'j2003', title: 'JBMO 2003, Problem 4', problems: ['paper-2003-p4', 'ex:j2003'], vars: ['x', 'y', 'z'],
      st: '\\frac{1+x^2}{1+y+z^2}+\\frac{1+y^2}{1+z+x^2}+\\frac{1+z^2}{1+x+y^2}\\ \\ge\\ 2', cond: 'x,y,z>-1',
      params: [prm('x', -0.98, 4, 2), prm('y', -0.98, 4, -0.4), prm('z', -0.98, 4, 1)], map: (p) => p.slice(), forced: '',
      L: cyc3((x, y, z) => (1 + x * x) / (1 + y + z * z)), R: () => 2, dir: '>=', eq: [[1, 1, 1]], eqText: 'x=y=z=1',
      why: 'Negative values forbid AM-GM on the fractions. Instead bound the linear term: <span class="mi">y\\le\\frac{1+y^2}{2}</span> (tight at <span class="mi">y=1</span>), then use the Engel form on <span class="mi">\\frac{A}{B+2C}+\\dots</span> with <span class="mi">A=1+x^2</span> and so on.',
    },
    {
      id: 'j2004', title: 'JBMO 2004, Problem 1', problems: ['paper-2004-p1', 'ex:j2004'], vars: ['x', 'y'],
      st: '\\frac{x+y}{x^2-xy+y^2}\\ \\le\\ \\frac{2\\sqrt2}{\\sqrt{x^2+y^2}}', cond: 'x,y\\in\\mathbb R,\\ \\text{not both }0',
      params: [prm('x', -3, 3, 1.5), prm('y', -3, 3, 0.4)], map: (p) => (Math.abs(p[0]) < 1e-9 && Math.abs(p[1]) < 1e-9 ? { bad: 'x and y cannot both be 0' } : p.slice()), forced: '',
      L: ([x, y]) => (x + y) / (x * x - x * y + y * y), R: ([x, y]) => (2 * R2) / S(x * x + y * y), dir: '<=',
      eqFn: ([x, y]) => { const t = (x + y) / 2; return t > 0 ? [t, t] : [0.01, 0.01]; }, eq: [[1, 1]], eqText: 'x=y>0\\ \\text{(a whole ray)}',
      why: 'Use <span class="mi">x^2-xy+y^2\\ge\\frac{x^2+y^2}{2}</span> and <span class="mi">x+y\\le\\sqrt{2(x^2+y^2)}</span>. Both are tight exactly when <span class="mi">x=y</span>, so equality holds along the whole ray <span class="mi">x=y>0</span>: watch the valley in the map.',
    },
    {
      id: 'j2023', title: 'JBMO 2023, Problem 2', problems: ['paper-2023-p2', 'ex:j2023'], vars: ['x', 'y', 'z'],
      st: '\\frac{2x^2-x+y+z}{x+y^2+z^2}+\\frac{2y^2+x-y+z}{x^2+y+z^2}+\\frac{2z^2+x+y-z}{x^2+y^2+z}\\ \\ge\\ 3', cond: 'x,y,z\\ge0,\\ \\text{not all }0',
      params: [prm('x', 0, 2, 1.3), prm('y', 0, 2, 0.4), prm('z', 0, 2, 0.3)], map: (p) => (p[0] + p[1] + p[2] < 1e-9 ? { bad: 'x, y, z cannot all be 0' } : p.slice()), forced: '',
      L: ([x, y, z]) => (2 * x * x - x + y + z) / (x + y * y + z * z) + (2 * y * y + x - y + z) / (x * x + y + z * z) + (2 * z * z + x + y - z) / (x * x + y * y + z), R: () => 3, dir: '>=',
      eqFn: (v) => {
        const c = [];
        const m = (v[0] + v[1] + v[2]) / 3; c.push([m, m, m]);
        for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; let t = JB.clamp((v[i] + v[j] + 1 - v[k]) / 3, 0, 1); const e = []; e[i] = t; e[j] = t; e[k] = 1 - t; c.push(e); }
        return c.reduce((b, e) => (dist(e, v) < dist(b, v) ? e : b));
      },
      eq: [[1, 1, 1], [0.5, 0.5, 0.5]], eqText: '(t,t,t)\\text{ and permutations of }(t,t,1-t)',
      why: 'Add 2 to each fraction: every numerator becomes <span class="mi">2Q+S</span> (<span class="mi">Q=x^2+y^2+z^2</span>, <span class="mi">S=x+y+z</span>), and the denominators add up to <span class="mi">2Q+S</span>, so HM-AM finishes. Equality needs equal denominators: a whole family of equality cases, visible as several zeros in the map.',
    },
    {
      id: 'j2016', title: 'JBMO 2016, Problem 2', problems: ['paper-2016-p2', 'ex:j2016'], vars: ['a', 'b', 'c'],
      st: '\\sum_{\\text{cyc}}\\frac8{(a+b)^2+4abc}+a^2+b^2+c^2\\ \\ge\\ \\sum_{\\text{cyc}}\\frac8{a+3}', cond: 'a,b,c>0',
      params: [prm('a', 0.05, 3, 1.8), prm('b', 0.05, 3, 0.5), prm('c', 0.05, 3, 1)], map: (p) => p.slice(), forced: '',
      L: ([a, b, c]) => 8 / ((a + b) ** 2 + 4 * a * b * c) + 8 / ((b + c) ** 2 + 4 * a * b * c) + 8 / ((c + a) ** 2 + 4 * a * b * c) + a * a + b * b + c * c, R: ([a, b, c]) => 8 / (a + 3) + 8 / (b + 3) + 8 / (c + 3), dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c=1',
      why: 'One inequality per pair: <span class="mi">(a+b)^2+4abc\\le(a+b)^2(1+c)</span>, then AM-GM with <span class="mi">\\frac{a^2+b^2}{2}\\ge\\frac{(a+b)^2}{4}</span>, and finally <span class="mi">2\\sqrt{\\frac{2}{1+c}}\\ge\\frac{8}{c+3}</span>.',
    },
    {
      id: 'j2013', title: 'JBMO 2013, Problem 3', problems: ['paper-2013-p3', 'pr:ineq9'], vars: ['a', 'b'],
      st: '\\Bigl(a+2b+\\frac2{a+1}\\Bigr)\\Bigl(b+2a+\\frac2{b+1}\\Bigr)\\ \\ge\\ 16', cond: 'a,b>0,\\quad ab\\ge1',
      params: [prm('a', 0.1, 5, 2.5, true), prm('b', 0.1, 5, 0.6, true)], map: (p) => (p[0] * p[1] >= 1 - 1e-12 ? p.slice() : { bad: `ab = ${fmt(p[0] * p[1])} < 1: the condition fails` }), forced: '',
      L: ([a, b]) => (a + 2 * b + 2 / (a + 1)) * (b + 2 * a + 2 / (b + 1)), R: () => 16, dir: '>=', eq: [[1, 1]], eqText: 'a=b=1',
      why: 'AM-GM gives <span class="mi">a+\\frac2{a+1}\\ge\\frac{a+3}{2}</span>, so it suffices that <span class="mi">(a+4b+3)(4a+b+3)\\ge64</span>; expand and use <span class="mi">ab\\ge1</span> three times.',
    },
    Object.assign({
      id: 'j2024', title: 'JBMO 2024, Problem 1', problems: ['paper-2024-p1', 'pr:ineq8'], vars: ['a', 'b', 'c'],
      st: '\\frac1{\\sqrt{b^2+c^2}}+\\frac1{\\sqrt{c^2+a^2}}+\\frac1{\\sqrt{a^2+b^2}}\\ \\le\\ \\frac{\\sqrt2}{(a+b)(b+c)(c+a)}', cond: 'a,b,c>0,\\quad a^2+b^2+c^2=\\tfrac14',
      L: ([a, b, c]) => 1 / S(b * b + c * c) + 1 / S(c * c + a * a) + 1 / S(a * a + b * b), R: ([a, b, c]) => R2 / ((a + b) * (b + c) * (c + a)), dir: '<=', eq: [[0.5 / S(3), 0.5 / S(3), 0.5 / S(3)]], eqText: 'a=b=c=\\tfrac1{2\\sqrt3}',
      why: 'QM-AM gives <span class="mi">\\frac1{\\sqrt{b^2+c^2}}\\le\\frac{\\sqrt2}{b+c}</span>; over a common denominator the numerator is <span class="mi">(a^2+b^2+c^2)+3(ab+bc+ca)\\le4(a^2+b^2+c^2)=1</span>.',
    }, sphereFix(0.25, 0.005, 0.495, 0.38, 0.15, '\\tfrac14')),
    {
      id: 'sl23a2', title: 'JBMO Shortlist 2023, A2', problems: ['ex:sl23a2'], vars: ['x', 'y', 'z'],
      st: '\\frac{2}{xyz}+9xyz\\ \\ge\\ 7(x+y+z)', cond: 'x,y,z>0,\\quad xy+yz+zx=1',
      params: [prm('x', 0.02, 3, 1.2, true), prm('y', 0.02, 3, 0.3, true)], forced: 'z=\\frac{1-xy}{x+y}',
      map: (p) => { const z = (1 - p[0] * p[1]) / (p[0] + p[1]); return z > 0 ? [p[0], p[1], z] : { bad: `xy = ${fmt(p[0] * p[1])} ≥ 1 leaves no room for z > 0` }; },
      L: ([x, y, z]) => 2 / (x * y * z) + 9 * x * y * z, R: ([x, y, z]) => 7 * (x + y + z), dir: '>=', eq: [[1 / S(3), 1 / S(3), 1 / S(3)]], eqText: 'x=y=z=\\tfrac1{\\sqrt3}',
      why: 'Substitute <span class="mi">u=xy,\\ v=yz,\\ w=zx</span>: then <span class="mi">u+v+w=1</span> and the claim is Schur’s inequality for <span class="mi">u,v,w</span> plus <span class="mi">(u+v+w)^2\\ge3(uv+vw+wu)</span>.',
    },
    Object.assign({
      id: 'j2015', title: 'JBMO 2015, Problem 2', problems: ['paper-2015-p2', 'ex:sl15a4'], vars: ['a', 'b', 'c'],
      st: 'A=\\frac{2-a^3}{a}+\\frac{2-b^3}{b}+\\frac{2-c^3}{c}\\ \\ge\\ 3\\ \\ (\\text{find the minimum})', cond: 'a,b,c>0,\\quad a+b+c=3',
      L: ([a, b, c]) => (2 - a ** 3) / a + (2 - b ** 3) / b + (2 - c ** 3) / c, R: () => 3, dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c=1\\ (\\text{minimum }3)',
      why: 'Tangent line trick: <span class="mi">f(t)=\\frac2t-t^2</span> and <span class="mi">f(t)-(5-4t)=\\frac{(t-1)^2(2-t)}{t}</span>, which is non-negative only for <span class="mi">t\\le2</span>; a variable above 2 needs a separate case. Open the tangent line explorer to see where it fails.',
    }, sumFix(3, 1.9, 0.6)),
    Object.assign({
      id: 'ineq1', title: 'Tangent line warm-up', problems: ['pr:ineq1'], vars: ['a', 'b', 'c'],
      st: '\\frac{a^2+3}{a+1}+\\frac{b^2+3}{b+1}+\\frac{c^2+3}{c+1}\\ \\ge\\ 6', cond: 'a,b,c>0,\\quad a+b+c=3',
      L: cyc3((a) => (a * a + 3) / (a + 1)), R: () => 6, dir: '>=', eq: [[1, 1, 1]], eqText: 'a=b=c=1',
      why: 'Write <span class="mi">\\frac{a^2+3}{a+1}=a-1+\\frac4{a+1}</span>; with <span class="mi">a+b+c=3</span> the sum is <span class="mi">4\\sum\\frac1{a+1}\\ge4\\cdot\\frac96=6</span> by HM-AM.',
    }, sumFix(3, 2.1, 0.3)),
    Object.assign({
      id: 'ineq5', title: 'JBMO Shortlist 2016, A1', problems: ['pr:ineq5'], vars: ['a', 'b', 'c'],
      st: '\\frac{ab+4}{a+2}+\\frac{bc+4}{b+2}+\\frac{ca+4}{c+2}\\ \\ge\\ 6', cond: 'a,b,c>0,\\quad abc=8',
      L: ([a, b, c]) => (a * b + 4) / (a + 2) + (b * c + 4) / (b + 2) + (c * a + 4) / (c + 2), R: () => 6, dir: '>=', eq: [[2, 2, 2]], eqText: 'a=b=c=2',
      why: 'Using <span class="mi">ab=\\frac8c</span>, the terms become <span class="mi">\\frac{4(c+2)}{c(a+2)}</span> and its cyclic shifts; their product is <span class="mi">\\frac{64}{abc}=8</span>, so AM-GM gives at least <span class="mi">3\\sqrt[3]8=6</span>.',
    }, prodFix(8, 0.25, 16, 5, 0.8)),
    {
      id: 'sl15a3', title: 'JBMO Shortlist 2015, A3', problems: ['pr:ineq14'], vars: ['a', 'b', 'c'],
      st: '\\frac ab+\\sqrt{\\frac bc}+\\sqrt[3]{\\frac ca}\\ >\\ 2', cond: 'a,b,c>0', strict: true,
      params: [prm('a', 0.01, 4, 1.5, true), prm('b', 0.01, 4, 2, true)], map: (p) => [p[0], p[1], 1], forced: '\\text{homogeneous: scale so that }c=1',
      L: ([a, b, c]) => a / b + S(b / c) + Math.cbrt(c / a), R: () => 2, dir: '>=',
      eq: [(() => { const s = Math.pow(108, -1 / 6), b = 4 * s * s; return [s * b, b, 1]; })()], noEq: true, eqText: '\\text{none: the true minimum is }\\tfrac{6}{\\sqrt[6]{108}}\\approx2.749',
      why: 'With <span class="mi">u=\\frac ab,\\ v=\\sqrt{\\frac bc},\\ w=\\sqrt[3]{\\frac ca}</span> we have <span class="mi">uv^2w^3=1</span>; AM-GM on <span class="mi">u+\\frac v2+\\frac v2+\\frac w3+\\frac w3+\\frac w3</span> gives at least <span class="mi">\\frac6{\\sqrt[6]{108}}>2</span>. The bound 2 is not sharp: the search finds a minimum near 2.749, never 2.',
    },
    {
      id: 'sl11a3', title: 'JBMO Shortlist 2011, A3', problems: ['pr:sla-11a3'], vars: ['a', 'b'],
      st: '\\sqrt{\\frac{a^2+ab+b^2}{3}}+\\sqrt{ab}\\ \\le\\ a+b', cond: 'a,b>0',
      params: [prm('a', 0.02, 8, 3, true)], map: (p) => [p[0], 1], forced: '\\text{homogeneous: scale so that }b=1',
      L: ([a, b]) => S((a * a + a * b + b * b) / 3) + S(a * b), R: ([a, b]) => a + b, dir: '<=', eq: [[1, 1]], eqText: 'a=b',
      why: 'Put <span class="mi">p=a+b</span>, <span class="mi">q=\\sqrt{ab}\\le\\frac p2</span>. Then <span class="mi">a^2+ab+b^2=p^2-q^2</span>, and after squaring the claim becomes <span class="mi">p+q\\le3(p-q)</span>, that is <span class="mi">p\\ge2q</span>. One free variable: the map is a graph.',
    },
  ];
  function dist(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); }

  /* =================================================================
     4. the workspace: sliders, readouts, gap map, break it
     ================================================================= */
  const toU = (p, v) => (p.log ? (Math.log(v) - Math.log(p.min)) / (Math.log(p.max) - Math.log(p.min)) : (v - p.min) / (p.max - p.min));
  const fromU = (p, u) => { u = JB.clamp(u, 0, 1); return p.log ? Math.exp(Math.log(p.min) + u * (Math.log(p.max) - Math.log(p.min))) : p.min + u * (p.max - p.min); };

  /* Nelder–Mead in the unit cube */
  function nelderMead(f, x0, step, iters, onIter) {
    const n = x0.length, clampV = (v) => v.map((t) => JB.clamp(t, 0, 1));
    let simplex = [clampV(x0)];
    for (let i = 0; i < n; i++) { const v = x0.slice(); v[i] += v[i] + step > 1 ? -step : step; simplex.push(clampV(v)); }
    let vals = simplex.map(f);
    for (let it = 0; it < iters; it++) {
      const idx = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
      simplex = idx.map((i) => simplex[i]); vals = idx.map((i) => vals[i]);
      if (onIter) onIter(simplex[0], vals[0]);
      const spread = Math.abs(vals[n] - vals[0]), size = dist(simplex[0], simplex[n]);
      if (size < 1e-9 || (spread < 1e-14 && size < 1e-6)) break;
      const c = new Array(n).fill(0);
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) c[k] += simplex[i][k] / n;
      const pt = (t) => clampV(c.map((ck, k) => ck + t * (simplex[n][k] - ck)));
      const xr = pt(-1), fr = f(xr);
      if (fr < vals[0]) { const xe = pt(-2), fe = f(xe); if (fe < fr) { simplex[n] = xe; vals[n] = fe; } else { simplex[n] = xr; vals[n] = fr; } }
      else if (fr < vals[n - 1]) { simplex[n] = xr; vals[n] = fr; }
      else {
        const xc = fr < vals[n] ? pt(-0.5) : pt(0.5), fc = f(xc);
        if (fc < Math.min(fr, vals[n])) { simplex[n] = xc; vals[n] = fc; }
        else { for (let i = 1; i <= n; i++) { simplex[i] = clampV(simplex[i].map((t, k) => simplex[0][k] + 0.5 * (t - simplex[0][k]))); vals[i] = f(simplex[i]); } }
      }
    }
    let b = 0; for (let i = 1; i <= n; i++) if (vals[i] < vals[b]) b = i;
    return { x: simplex[b], v: vals[b] };
  }
  /* random search + several Nelder–Mead runs; returns samples and the path of the winning run */
  function breakSearch(f, dim, seed) {
    const rnd = JB.seeded(seed || 12345);
    const samples = [];
    const N = dim === 1 ? 160 : 520;
    for (let i = 0; i < N; i++) { const u = []; for (let k = 0; k < dim; k++) { const r = rnd(); u.push(i % 7 === 0 ? (r < 0.5 ? r * 0.06 : 1 - (r - 0.5) * 0.06) : r); } samples.push({ u, v: f(u) }); }
    const good = samples.filter((s) => isFinite(s.v)).sort((a, b) => a.v - b.v);
    const starts = [];
    for (const s of good) { if (starts.every((t) => dist(t.u, s.u) > 0.08)) starts.push(s); if (starts.length >= 6) break; }
    let best = null;
    for (const s of starts) {
      const path = [s.u.slice()];
      let r = nelderMead(f, s.u, 0.06, 400, (x) => { const last = path[path.length - 1]; if (dist(last, x) > 1e-4) path.push(x.slice()); });
      r = nelderMead(f, r.x, 0.004, 300, (x) => { const last = path[path.length - 1]; if (dist(last, x) > 1e-4) path.push(x.slice()); });
      path.push(r.x.slice());
      if (!best || r.v < best.v) best = { u: r.x, v: r.v, path, start: s };
    }
    return { samples, best: best || { u: samples[0].u, v: samples[0].v, path: [] } };
  }

  /* the 2-D gap map (or a 1-D graph when there is a single free parameter) */
  function GapMap(host, o) {
    host.innerHTML = '<canvas class="ia-cv" tabindex="0" role="application"></canvas>';
    const cv = host.querySelector('canvas');
    cv.setAttribute('aria-label', o.label || 'Gap map. Arrow keys move the point.');
    const off = document.createElement('canvas');
    const me = { pt: [0.5, 0.5], showMin: false, eqU: [], search: null, anim: 1, grid: null, min: null, scale: 1 };
    let W = 300, H = 300, ctx = null, pal = null;
    const pad = { l: 44, r: 12, t: 12, b: 34 };
    const oneD = !!o.oneD;
    const pw = () => W - pad.l - pad.r, ph = () => H - pad.t - pad.b;
    const X = (u) => pad.l + u * pw(), Y = (v) => pad.t + (1 - v) * ph();
    me.resize = () => {
      const w = Math.floor(host.clientWidth) || 300;
      W = Math.max(240, Math.min(w, 620)); H = oneD ? Math.round(W * 0.6) : Math.min(W, 560);
      ctx = setupCanvas(cv, W, H); pal = palette(); me.compute();
    };
    me.recolour = () => { pal = palette(); me.compute(); };
    me.compute = () => {
      if (!ctx) return;
      if (oneD) {
        const n = Math.round(pw()), vals = new Float64Array(n + 1);
        let mn = Infinity, mi = -1;
        for (let i = 0; i <= n; i++) { const g = o.evalUV(i / n, 0); vals[i] = g; if (isFinite(g) && g < mn) { mn = g; mi = i; } }
        const fin = Array.from(vals).filter(isFinite).sort((a, b) => a - b);
        let hi = fin.length ? fin[Math.floor(fin.length * 0.9)] : 1, lo = Math.min(0, fin[0] || 0);
        if (hi <= lo) hi = lo + 1;
        me.grid = { vals, n, lo, hi: hi + (hi - lo) * 0.1 };
        me.min = mi >= 0 ? [mi / n, 0, mn] : null;
      } else {
        const nx = Math.min(150, Math.round(pw() / 3)), ny = Math.min(150, Math.round(ph() / 3));
        const vals = new Float64Array(nx * ny);
        let mn = Infinity, mpos = null;
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const u = (i + 0.5) / nx, v = 1 - (j + 0.5) / ny;
          const g = o.evalUV(u, v); vals[j * nx + i] = g;
          if (isFinite(g) && g < mn) { mn = g; mpos = [u, v, g]; }
        }
        const pos = Array.from(vals).filter((g) => isFinite(g) && g > 0).sort((a, b) => a - b);
        me.scale = pos.length ? Math.max(pos[Math.floor(pos.length * 0.5)], 1e-9) : 1;
        me.grid = { vals, nx, ny };
        me.min = mpos;
        off.width = nx; off.height = ny;
        const octx = off.getContext('2d'), img = octx.createImageData(nx, ny), d = img.data;
        const cW = pal.warm, cA = pal.accent, cS = pal['surface-2'], cB = pal.bad, cI = pal.sunk, cK = pal.ink;
        const band = (g) => (isFinite(g) ? (g < 0 ? -1 : Math.floor((g / (g + me.scale)) * 9)) : -2);
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const g = vals[j * nx + i];
          let c;
          if (!isFinite(g)) c = ((i + j) % 6 < 2) ? mix(cI, cK, 0.08) : cI;
          else if (g < 0) { const t = Math.min(1, -g / me.scale); c = mix(pal['bad-soft'], cB, 0.45 + 0.55 * t); }
          else { const t = g / (g + me.scale); c = t < 0.4 ? mix(cW, cA, t / 0.4) : mix(cA, cS, Math.min(1, (t - 0.4) / 0.6) ** 0.8); }
          const b0 = band(g);
          if (b0 >= 0 && ((i + 1 < nx && band(vals[j * nx + i + 1]) !== b0) || (j + 1 < ny && band(vals[(j + 1) * nx + i]) !== b0))) c = mix(c, cK, 0.18);
          const k = (j * nx + i) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
        }
        octx.putImageData(img, 0, 0);
      }
      me.draw();
    };
    function star(x, y, r, fill, stroke) {
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); }
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = stroke; ctx.stroke();
    }
    me.draw = () => {
      if (!ctx || !me.grid) return;
      ctx.clearRect(0, 0, W, H);
      ctx.font = '600 12px ' + getComputedStyle(document.body).fontFamily;
      const P0 = o.px, P1 = o.py;
      if (oneD) {
        const { vals, n, lo, hi } = me.grid, Yg = (g) => pad.t + (1 - (g - lo) / (hi - lo)) * ph();
        ctx.fillStyle = pal.css('surface-2'); ctx.fillRect(pad.l, pad.t, pw(), ph());
        if (lo < 0) { ctx.fillStyle = pal.css('bad-soft'); ctx.fillRect(pad.l, Yg(0), pw(), Yg(lo) - Yg(0)); }
        ctx.strokeStyle = pal.css('line-2'); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pad.l, Yg(0)); ctx.lineTo(W - pad.r, Yg(0)); ctx.stroke();
        ctx.fillStyle = pal.css('muted'); ctx.textAlign = 'right'; ctx.fillText('gap 0', pad.l - 4, Yg(0) + 4);
        ctx.strokeStyle = pal.css('accent'); ctx.lineWidth = 2.2; ctx.beginPath();
        let on = false;
        for (let i = 0; i <= n; i++) { const g = vals[i]; if (!isFinite(g)) { on = false; continue; } const y = Math.max(pad.t - 2, Math.min(H - pad.b + 2, Yg(g))); if (on) ctx.lineTo(X(i / n), y); else ctx.moveTo(X(i / n), y); on = true; }
        ctx.stroke();
        if (me.showMin && me.min) star(X(me.min[0]), Yg(me.min[2]), 9, pal.css('warm'), pal.css('surface'));
        if (me.showEq) me.eqU.forEach((e) => { ctx.strokeStyle = pal.css('good'); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(X(e[0]), pad.t); ctx.lineTo(X(e[0]), H - pad.b); ctx.stroke(); ctx.setLineDash([]); });
        const gx = o.evalUV(me.pt[0], 0);
        ctx.strokeStyle = pal.css('ink', 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(me.pt[0]), pad.t); ctx.lineTo(X(me.pt[0]), H - pad.b); ctx.stroke();
        if (isFinite(gx)) { ctx.beginPath(); ctx.arc(X(me.pt[0]), Math.max(pad.t, Math.min(H - pad.b, Yg(gx))), 7, 0, 7); ctx.fillStyle = pal.css('surface'); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = pal.css('ink'); ctx.stroke(); }
        if (me.search) {
          const s = me.search, k = Math.floor(me.anim * s.path.length);
          for (let i = 0; i < Math.min(k, s.path.length); i++) { const u = s.path[i][0], g = o.evalUV(u, 0); if (isFinite(g)) { ctx.beginPath(); ctx.arc(X(u), Math.max(pad.t, Math.min(H - pad.b, Yg(g))), 3, 0, 7); ctx.fillStyle = pal.css('warm', 0.7); ctx.fill(); } }
        }
      } else {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, pad.l, pad.t, pw(), ph());
        ctx.strokeStyle = pal.css('line-2'); ctx.lineWidth = 1; ctx.strokeRect(pad.l + 0.5, pad.t + 0.5, pw() - 1, ph() - 1);
        if (me.search) {
          const s = me.search, a = me.anim;
          const nS = Math.floor(Math.min(1, a * 2.2) * s.samples.length);
          ctx.fillStyle = pal.css('ink', 0.32);
          for (let i = 0; i < nS; i++) { const u = s.samples[i].u; ctx.fillRect(X(u[0]) - 1.2, Y(u[1]) - 1.2, 2.4, 2.4); }
          const pa = Math.max(0, (a - 0.35) / 0.65), np = Math.floor(pa * s.path.length);
          if (np > 1) {
            ctx.strokeStyle = pal.css('ink'); ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
            for (let i = 0; i < np; i++) { const u = s.path[i]; if (i) ctx.lineTo(X(u[0]), Y(u[1])); else ctx.moveTo(X(u[0]), Y(u[1])); }
            ctx.stroke();
            const h = s.path[np - 1]; ctx.beginPath(); ctx.arc(X(h[0]), Y(h[1]), 5, 0, 7); ctx.fillStyle = pal.css('ink'); ctx.fill();
          }
          if (a >= 1 && s.best) star(X(s.best.u[0]), Y(s.best.u[1]), 10, pal.css(s.best.v < 0 ? 'bad' : 'warm'), pal.css('ink'));
        }
        if (me.showMin && me.min) { ctx.setLineDash([3, 3]); ctx.strokeStyle = pal.css('ink'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X(me.min[0]), Y(me.min[1]), 11, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
        if (me.showEq) me.eqU.forEach((e) => { if (e[0] >= -0.01 && e[0] <= 1.01 && e[1] >= -0.01 && e[1] <= 1.01) { const x = X(e[0]), y = Y(e[1]); ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 8, y); ctx.closePath(); ctx.fillStyle = pal.css('good'); ctx.fill(); ctx.strokeStyle = pal.css('surface'); ctx.lineWidth = 1.5; ctx.stroke(); } });
        const x = X(me.pt[0]), y = Y(me.pt[1]);
        ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fillStyle = pal.css('surface'); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = pal.css('ink'); ctx.stroke();
        if (document.activeElement === cv) { ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = pal.css('accent'); ctx.stroke(); }
      }
      // axes
      ctx.fillStyle = pal.css('muted'); ctx.textAlign = 'center';
      const tick = (p, u) => fmt(fromU(p, u), 2);
      [0, 0.5, 1].forEach((u) => ctx.fillText(tick(P0, u), X(u), H - pad.b + 16));
      ctx.fillStyle = pal.css('ink'); ctx.font = 'italic 600 15px ' + getComputedStyle(document.body).fontFamily;
      ctx.fillText(P0.n, pad.l + pw() / 2 + 34, H - 4);
      if (!oneD) {
        ctx.font = '600 12px ' + getComputedStyle(document.body).fontFamily; ctx.fillStyle = pal.css('muted'); ctx.textAlign = 'right';
        [0, 0.5, 1].forEach((v) => ctx.fillText(tick(P1, v), pad.l - 5, Y(v) + 4));
        ctx.fillStyle = pal.css('ink'); ctx.font = 'italic 600 15px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'left';
        ctx.fillText(P1.n, 6, pad.t + ph() / 2 - 22);
      }
    };
    /* pointer + keyboard */
    let drag = false;
    const pick = (e) => { const r = cv.getBoundingClientRect(); const u = JB.clamp((e.clientX - r.left - pad.l) / pw(), 0, 1), v = JB.clamp(1 - (e.clientY - r.top - pad.t) / ph(), 0, 1); me.pt = [u, oneD ? 0 : v]; o.onPick(me.pt); };
    cv.addEventListener('pointerdown', (e) => { drag = true; try { cv.setPointerCapture(e.pointerId); } catch (er) {} pick(e); e.preventDefault(); });
    cv.addEventListener('pointermove', (e) => { if (drag) pick(e); });
    const up = () => { drag = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('keydown', (e) => {
      const st = e.shiftKey ? 0.1 : 0.02; let [u, v] = me.pt;
      if (e.key === 'ArrowLeft') u -= st; else if (e.key === 'ArrowRight') u += st; else if (e.key === 'ArrowUp' && !oneD) v += st; else if (e.key === 'ArrowDown' && !oneD) v -= st; else return;
      e.preventDefault(); me.pt = [JB.clamp(u, 0, 1), JB.clamp(v, 0, 1)]; o.onPick(me.pt);
    });
    cv.addEventListener('focus', () => me.draw()); cv.addEventListener('blur', () => me.draw());
    me.canvas = cv;
    return me;
  }

  function mountWorkspace(box, def, life, opts = {}) {
    const P = def.params, dim = P.length, vars = def.vars;
    const cur = P.map((p) => p.init);
    const st = { revealed: false, predicted: null, search: null };
    const gapOf = (v) => { if (!v || v.bad) return NaN; const L = def.L(v), R = def.R(v); if (!isFinite(L) || !isFinite(R)) return NaN; return def.dir === '<=' ? R - L : L - R; };
    const evalP = (p) => gapOf(def.map(p));
    const pUnit = (p) => p.map((v, i) => toU(P[i], v));
    const uParam = (u) => u.map((t, i) => fromU(P[i], t));
    const eqVars = () => (def.eqFn ? [def.eqFn(def.map(cur).bad ? cur : def.map(cur))] : def.eq || []);
    const forcedNames = vars.filter((v) => !P.some((p) => p.n === v));
    const srcBits = (def.problems || []).map((id) => JB.light(id)).filter(Boolean);
    const first = srcBits[0];

    box.innerHTML = `
      <div class="ia-ws">
        <section class="card ia-st">
          <div class="ia-st-h">${first ? JB.areaBadge('A') : ''}<span class="ia-src">${JB.esc(def.srcText || (first ? first.src : def.title))}</span>${srcBits.map((l) => JB.flagBadges(l.flags)).join('')}</div>
          <div class="ia-st-m">${tex(def.st, true)}</div>
          <div class="ia-cond">${tex(def.cond)}${def.condNote ? ` <span class="muted small">${JB.esc(def.condNote)}</span>` : ''}</div>
          ${srcBits.length ? `<div class="ia-links">${srcBits.map((l) => `<a class="chip" href="${JB.probHref(l.id)}">${JB.esc(JB.KIND_LABEL[l.kind] || 'Problem')}: ${JB.esc(l.title)}</a>`).join('')}<button class="chip ia-book" type="button">Book statement</button></div><div class="ia-bookst prose" hidden></div>` : ''}
        </section>
        <section class="card ia-ctl" aria-live="off">
          <h3 class="ia-h">Move the variables</h3>
          <div class="ia-sliders">${P.map((p, i) => `
            <label class="ia-sl"><span class="ia-sl-n">${tex(p.n)}</span>
              <input type="range" data-i="${i}" min="${p.log ? Math.log(p.min) : p.min}" max="${p.log ? Math.log(p.max) : p.max}" step="${p.log ? 0.002 : (p.max - p.min) / 1000}" value="${p.log ? Math.log(p.init) : p.init}" aria-label="${p.n}">
              <output class="ia-num"></output></label>`).join('')}</div>
          ${forcedNames.length ? `<div class="ia-forced"><span class="ia-forced-t">${tex(def.forced || '')}</span><span class="ia-forced-v"></span></div>` : ''}
          <div class="ia-bad" hidden></div>
          <div class="ia-read">
            <div class="ia-row"><span class="ia-lab">LHS</span><div class="ia-track"><i class="ia-fill ia-fl"></i></div><b class="ia-num ia-lv"></b></div>
            <div class="ia-row"><span class="ia-lab">RHS</span><div class="ia-track"><i class="ia-fill ia-fr"></i></div><b class="ia-num ia-rv"></b></div>
            <div class="ia-gap"><span>LHS − RHS</span><b class="ia-num ia-gv"></b><span class="ia-verdict"></span></div>
          </div>
        </section>
        <section class="card ia-mapc">
          <div class="row-between"><h3 class="ia-h">The gap ${dim === 1 ? 'as a graph' : 'over a slice'}</h3><span class="muted xs ia-slice"></span></div>
          <p class="muted small ia-maphelp">${dim === 1 ? `Height = how far the inequality is from failing (${def.dir === '<=' ? 'RHS − LHS' : 'LHS − RHS'}). Drag along the graph.` : `Colour = how far the inequality is from failing at each point (${def.dir === '<=' ? 'RHS − LHS' : 'LHS − RHS'}). Drag the point; it moves the sliders.`}</p>
          <div class="ia-map"></div>
          ${dim === 1 ? '' : `<div class="ia-legend" aria-hidden="true"><span class="ia-lg ia-lg-0"></span>gap near 0<span class="ia-lg ia-lg-1"></span>large gap<span class="ia-lg ia-lg-b"></span>fails<span class="ia-lg ia-lg-x"></span>outside the condition</div>`}
          <div class="ia-predict">
            <div class="ia-q"><b>Predict.</b> ${def.noEq ? 'Is there a point where the two sides are equal? Drag to where you think the gap is smallest, then check.' : 'Where is the equality case? Drag the point (or the sliders) to your guess, then check.'}</div>
            <div class="row"><button class="btn btn-sm btn-primary ia-check" type="button">${JB.icon('target')} Check my guess</button><button class="btn btn-sm btn-ghost ia-reveal" type="button">Reveal</button></div>
            <div class="ia-pres" role="status"></div>
          </div>
        </section>
        <section class="card ia-brk">
          <h3 class="ia-h">Try to break it</h3>
          <p class="muted small">The computer searches for a point where the inequality fails: ${dim > 1 ? '500 random points, then a downhill search (Nelder–Mead) from the best ones.' : 'random points, then a downhill search.'} First, your call:</p>
          ${JB.ui.seg('ia-pred', [{ value: 'holds', label: 'It holds' }, { value: 'fails', label: 'It can fail' }], '')}
          <div class="row" style="margin-top:var(--s3)"><button class="btn btn-primary ia-run" type="button" disabled>${JB.icon('play')} Search</button><span class="muted xs">or press <kbd>b</kbd></span></div>
          <div class="ia-res" role="status"></div>
        </section>
        ${def.why ? `<details class="card ia-why"><summary><b>Why it is true</b> <span class="muted small">(after you have tried)</span></summary><div class="prose ia-why-b">${def.why}</div></details>` : ''}
      </div>`;

    const $ = (s) => box.querySelector(s);
    const sliders = Array.from(box.querySelectorAll('.ia-sl input'));
    const outs = Array.from(box.querySelectorAll('.ia-sl output'));
    const map = GapMap($('.ia-map'), {
      px: P[0], py: P[1] || P[0], oneD: dim === 1,
      label: 'Gap map over ' + P[0].n + (dim > 1 ? ' and ' + P[1].n : '') + '. Arrow keys move the point.',
      evalUV: (u, v) => { const p = cur.slice(); p[0] = fromU(P[0], u); if (dim > 1) p[1] = fromU(P[1], v); return evalP(p); },
      onPick: (pt) => { cur[0] = fromU(P[0], pt[0]); if (dim > 1) cur[1] = fromU(P[1], pt[1]); syncSliders(); update(false); },
    });
    if (dim > 2) $('.ia-slice').innerHTML = 'slice at ' + P.slice(2).map((p, i) => `${JB.esc(p.n)} = <span class="ia-sv" data-k="${i + 2}"></span>`).join(', ');

    function syncSliders() { sliders.forEach((s, i) => { s.value = P[i].log ? Math.log(cur[i]) : cur[i]; }); }
    let heatDirty = true, raf = 0;
    function schedule(heat) { if (heat) heatDirty = true; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (heatDirty) { heatDirty = false; map.compute(); } else map.draw(); }); }
    life.add(() => cancelAnimationFrame(raf));

    function update(heat) {
      outs.forEach((o, i) => { o.textContent = fmt(cur[i], 3); });
      box.querySelectorAll('.ia-sv').forEach((s) => { s.textContent = fmt(cur[+s.dataset.k], 3); });
      const v = def.map(cur);
      const bad = $('.ia-bad');
      const fv = $('.ia-forced-v');
      if (v.bad) {
        bad.hidden = false; bad.textContent = v.bad + '.';
        if (fv) fv.textContent = '';
        ['.ia-lv', '.ia-rv', '.ia-gv'].forEach((s) => { $(s).textContent = '—'; });
        $('.ia-fl').style.transform = $('.ia-fr').style.transform = 'scaleX(0)';
        $('.ia-verdict').textContent = ''; $('.ia-ctl').classList.remove('is-eq', 'is-fail');
      } else {
        bad.hidden = true;
        if (fv) fv.innerHTML = forcedNames.map((n) => `<span class="ia-fv"><i>${JB.esc(n)}</i> = ${fmt(v[vars.indexOf(n)], 4)}</span>`).join(' ');
        const L = def.L(v), R = def.R(v), g = gapOf(v);
        $('.ia-lv').textContent = fmt(L, 5); $('.ia-rv').textContent = fmt(R, 5); $('.ia-gv').textContent = fmt(L - R, 5);
        const m = Math.max(Math.abs(L), Math.abs(R), 1e-12) * 1.08;
        $('.ia-fl').style.transform = `scaleX(${isFinite(L) ? Math.min(1, Math.abs(L) / m) : 1})`;
        $('.ia-fr').style.transform = `scaleX(${isFinite(R) ? Math.min(1, Math.abs(R) / m) : 1})`;
        const rel = Math.abs(g) / Math.max(1, Math.abs(L), Math.abs(R));
        const near = isFinite(g) && rel < 2e-3 && !def.noEq;
        const ctl = $('.ia-ctl');
        ctl.classList.toggle('is-eq', near); ctl.classList.toggle('is-fail', g < -1e-9);
        $('.ia-verdict').textContent = !isFinite(g) ? '' : g < -1e-9 ? 'fails here' : near ? 'equality (almost): both sides ≈ ' + fmt(L, 4) : def.dir === '<=' ? 'LHS ≤ RHS here' : 'LHS ≥ RHS here';
        if (near && !st.nearOnce) { st.nearOnce = true; JB.fx.tap(); }
        if (!near) st.nearOnce = false;
      }
      map.pt = dim === 1 ? [toU(P[0], cur[0]), 0] : [toU(P[0], cur[0]), toU(P[1], cur[1])];
      schedule(heat);
    }
    sliders.forEach((s) => s.addEventListener('input', () => {
      const i = +s.dataset.i; cur[i] = P[i].log ? Math.exp(+s.value) : +s.value;
      update(i >= 2);
    }));

    /* equality: predict, check, reveal */
    function eqUnits() { return eqVars().map((e) => pUnit(e.slice(0, dim).map((x, i) => (P[i].n === vars[i] ? x : x)))); }
    function reveal() {
      st.revealed = true; map.showEq = true; map.showMin = true;
      map.eqU = eqUnits().map((u) => (dim === 1 ? [u[0], 0] : u));
      map.draw();
    }
    $('.ia-reveal').addEventListener('click', () => {
      reveal();
      $('.ia-pres').innerHTML = (def.noEq ? 'There is no equality case: ' : 'Equality: ') + tex(def.eqText) + (dim > 2 ? ' <span class="muted small">(the diamond shows it when the slice passes through it; set ' + JB.esc(P.slice(2).map((p) => p.n).join(', ')) + ' to match)</span>' : '') + '. The dashed ring marks the smallest gap on this ' + (dim === 1 ? 'graph' : 'slice') + '.';
      JB.typeset($('.ia-pres'), { eager: true });
    });
    $('.ia-check').addEventListener('click', () => {
      const v = def.map(cur);
      if (v.bad) { $('.ia-pres').textContent = 'Your point is outside the condition. Move it into the allowed region first.'; return; }
      if (def.custom) {
        reveal();
        const m = map.min;
        $('.ia-pres').innerHTML = m ? `Your point has gap ${fmt(gapOf(v), 4)}. On this ${dim === 1 ? 'graph' : 'slice'} the smallest gap is ${fmt(m[2], 4)} (dashed ring)${m[2] < 0 ? ': it fails there' : ''}. Whether that is an equality case is for you to decide.` : 'Nothing to compare on this slice.';
        return;
      }
      const es = def.eqFn ? [def.eqFn(v)] : def.eq;
      const d = Math.min(...es.map((e) => dist(e, v) / Math.max(1, Math.sqrt(e.reduce((s, t) => s + t * t, 0)) / 2)));
      reveal();
      const g = gapOf(v);
      let msg;
      if (def.noEq) msg = `Your point has gap ${fmt(g, 4)}. The gap never reaches 0 here: ${tex(def.eqText)}.`;
      else if (d < 0.06) msg = `<b>Spot on.</b> You are at the equality case ${tex(def.eqText)}; the gap is ${fmt(g, 4)}.`;
      else if (d < 0.25) msg = `<b>Close.</b> The equality case is ${tex(def.eqText)}; your gap is ${fmt(g, 4)}.`;
      else msg = `Not quite: equality holds at ${tex(def.eqText)} (the green diamond). Your gap is ${fmt(g, 4)}.`;
      $('.ia-pres').innerHTML = msg; JB.typeset($('.ia-pres'), { eager: true });
      saveLab({ eqGuess: d < 0.25 });
    });

    /* break it */
    let pred = '';
    JB.ui.bindSeg(box, 'ia-pred', (v) => { pred = v; $('.ia-run').disabled = false; });
    let animRaf = 0;
    life.add(() => cancelAnimationFrame(animRaf));
    function runSearch() {
      if (!pred) { $('.ia-res').innerHTML = '<span class="muted">Make your prediction first: does it hold or can it fail?</span>'; return; }
      const f = (u) => { const g = evalP(uParam(u)); return isFinite(g) ? g : 1e12; };
      const res = breakSearch(f, dim, JB.hashStr(def.id + Date.now()));
      const best = res.best, bp = uParam(best.u), bv = def.map(bp);
      // slice the 3rd+ params to the found point so the path lies on the map
      if (dim > 2) { for (let i = 2; i < dim; i++) cur[i] = bp[i]; syncSliders(); }
      map.search = { samples: res.samples.map((s) => ({ u: s.u })), path: res.best.path, best: { u: best.u, v: best.v } };
      map.anim = 0;
      update(true);
      const finish = () => {
        cur.splice(0, dim, ...bp); syncSliders(); update(false);
        const fails = best.v < -1e-9 * Math.max(1, Math.abs(def.R(bv)));
        const where = bv.bad ? '' : vars.map((n, i) => `${n} = ${fmt(bv[i], 4)}`).join(', ');
        let html = `<div class="ia-res-h ${fails ? 'bad' : 'good'}">${fails ? 'Counterexample found' : 'No counterexample'}</div>`;
        html += `<p>Smallest gap found: <b class="ia-num">${fmt(Math.abs(best.v) < 1e-10 ? 0 : best.v, 4)}</b> at <span class="ia-num">${JB.esc(where)}</span>.</p>`;
        if (!fails && def.custom) html += `<p>Near miss: the closest the two sides came is ${fmt(best.v, 4)}. ${Math.abs(best.v) < 1e-6 ? 'That is (numerically) an equality case: write it down and test your proof on it.' : 'The gap stays away from 0: the bound may not be sharp.'}</p>`;
        else if (!fails) {
          if (def.noEq) html += `<p>The gap does not go to 0: the infimum of the left side is larger than the bound. ${tex(def.eqText)}.</p>`;
          else {
            const e = def.eqFn ? def.eqFn(bv) : def.eq.reduce((b, x) => (dist(x, bv) < dist(b, bv) ? x : b));
            html += dist(e, bv) < 0.05 * Math.max(1, Math.hypot(...e)) ? `<p>The search slid into the equality case ${tex(def.eqText)}, as a true inequality should.</p>` : `<p>The search ended near the edge of the region; the equality case is ${tex(def.eqText)}.</p>`;
          }
        } else if (def.custom) html += def.cleanCounter ? def.cleanCounter(bp) : '';
        html += `<p class="ia-predres">${pred === 'holds' ? (fails ? 'You predicted it holds; the computer found a point where it fails.' : 'You predicted it holds, and the search agrees. (A search is evidence, not a proof.)') : fails ? 'You predicted it can fail, and it does.' : 'You predicted it can fail, but ' + res.samples.length + ' random points and a downhill search found no failure. For a book inequality, that is the proof’s job to explain.'}</p>`;
        if (dim > 2) html += `<p class="muted xs">The path is drawn on the slice through the final point (${P.slice(2).map((p, i) => p.n + ' = ' + fmt(bp[i + 2], 3)).join(', ')}).</p>`;
        $('.ia-res').innerHTML = html; JB.typeset($('.ia-res'), { eager: true });
        const why = $('.ia-why'); if (why && !fails) why.open = true;
        saveLab({ searched: true, predRight: (pred === 'fails') === fails });
        if ((pred === 'fails') === fails) JB.fx.good();
      };
      if (JB.reducedMotion()) { map.anim = 1; map.draw(); finish(); return; }
      $('.ia-res').innerHTML = '<span class="muted">Searching…</span>';
      const t0 = performance.now(), T = 2200;
      const step = (t) => {
        if (!box.isConnected) return;
        map.anim = Math.min(1, (t - t0) / T); map.draw();
        if (map.anim < 1) animRaf = requestAnimationFrame(step); else finish();
      };
      animRaf = requestAnimationFrame(step);
    }
    $('.ia-run').addEventListener('click', runSearch);
    function saveLab(patch) { JB.store.update('labs', {}, (s) => { s.ineq = s.ineq || {}; const r = (s.ineq[def.id] = Object.assign(s.ineq[def.id] || {}, patch, { t: Date.now() })); return s; }); }

    const bookBtn = $('.ia-book');
    if (bookBtn) bookBtn.addEventListener('click', async () => {
      const el = $('.ia-bookst');
      if (!el.hidden) { el.hidden = true; return; }
      el.hidden = false; el.innerHTML = '<span class="muted small">Loading…</span>';
      try { const p = await JB.problem(srcBits[0].id); el.innerHTML = `<div class="src">${JB.esc(srcBits[0].src || '')}</div>${p.st || ''}`; JB.typeset(el, { eager: true }); }
      catch (e) { el.textContent = 'The statement could not be loaded.'; }
    });

    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { const w = $('.ia-map').clientWidth; if (w && w !== ro.w) { ro.w = w; map.resize(); } }) : null;
    if (ro) { ro.observe($('.ia-map')); life.add(() => ro.disconnect()); }
    const rec = () => { if (box.isConnected) map.recolour(); };
    life.add(JB.on('profile', rec));
    const mq = matchMedia('(prefers-color-scheme: dark)'); const mqf = () => rec();
    if (mq.addEventListener) { mq.addEventListener('change', mqf); life.add(() => mq.removeEventListener('change', mqf)); }
    map.resize();
    update(false);
    JB.typeset(box, { eager: true });
    return { run: runSearch, reveal: () => $('.ia-reveal').click() };
  }

  /* =================================================================
     5. custom inequality
     ================================================================= */
  const CUSTOM_VARS = ['a', 'b', 'c', 'd', 'x', 'y', 'z'];
  const CUSTOM_EXAMPLES = [
    { ineq: 'a^2+b^2+c^2 >= ab+bc+ca', cond: '', note: 'true' },
    { ineq: 'x/(y+z) + y/(z+x) + z/(x+y) >= 2', cond: '', note: 'false?' },
    { ineq: 'a+b+c >= 3', cond: 'a^2+b^2+c^2 = 3', note: 'false?' },
    { ineq: 'a^3+b^3+c^3 >= a^2 b + b^2 c + c^2 a', cond: '', note: '?' },
    { ineq: 'a/b + b/c + c/a >= a+b+c', cond: 'abc = 1', note: '?' },
    { ineq: 'x + 1/x >= 2', cond: '', note: 'one variable' },
  ];
  function buildCustom(ineqSrc, condSrc, domain, M) {
    const u1 = JB.expr.usedVars(ineqSrc, CUSTOM_VARS), u2 = condSrc && condSrc.trim() ? JB.expr.usedVars(condSrc, CUSTOM_VARS) : [];
    const used = CUSTOM_VARS.filter((v) => u1.includes(v) || u2.includes(v));
    if (!used.length) throw new Error('Use at least one of the variables a, b, c, d, x, y, z.');
    if (used.length > 4) throw new Error('At most four variables, please.');
    const top = JB.expr.parse(ineqSrc, used).ast;
    if (top.t !== 'cmp' || !['<', '>', '<=', '>='].includes(top.op)) throw new Error('Write one inequality with ≥, ≤, > or <, for example a^2+b^2 >= 2ab.');
    const Lf = JB.expr.compileAst(top.a), Rf = JB.expr.compileAst(top.b);
    const dir = top.op === '<' || top.op === '<=' ? '<=' : '>=';
    const strict = top.op === '<' || top.op === '>';
    const lo = domain === 'real' ? -M : domain === 'nonneg' ? 0 : Math.min(0.01, M / 400), hi = M;
    const inDom = (t) => (domain === 'pos' ? t > 0 : domain === 'nonneg' ? t >= 0 : true) && t <= M + 1e-9 && t >= lo - 1e-9;
    let solveVar = null, condF = null, condG = null, condTex = '';
    if (condSrc && condSrc.trim()) {
      const c = JB.expr.parse(condSrc, used).ast;
      condTex = JB.expr.toTeX(c);
      if (c.t === 'cmp' && c.op === '=') {
        const inCond = new Set(); JB.expr.walk(c, (n) => { if (n.t === 'var') inCond.add(n.n); });
        solveVar = used.slice().reverse().find((v) => inCond.has(v));
        if (!solveVar) throw new Error('The condition does not involve any variable.');
        const a = JB.expr.compileAst(c.a), b = JB.expr.compileAst(c.b); condG = (x) => a(x) - b(x);
      } else condF = JB.expr.compileAst(c);
    }
    const params = used.filter((v) => v !== solveVar).map((n, i) => prm(n, lo, hi, JB.clamp([1.6, 0.7, 1.1, 0.9][i] * (domain === 'real' ? 1 : 1), lo, hi), domain === 'pos' && hi / lo > 50));
    if (!params.length) throw new Error('After solving the condition no free variable is left.');
    const si = solveVar ? used.indexOf(solveVar) : -1;
    const mapF = (p) => {
      const v = []; let k = 0;
      for (let i = 0; i < used.length; i++) v.push(i === si ? 0 : p[k++]);
      if (si >= 0) {
        const g = (t) => { v[si] = t; return condG(v); };
        const n = 80, a0 = domain === 'pos' ? Math.min(1e-4, hi / 1e4) : lo;
        let root = null, pt = a0, pg = g(a0);
        for (let i = 1; i <= n && root == null; i++) {
          const t = domain === 'pos' ? a0 * Math.pow(hi / a0, i / n) : a0 + ((hi - a0) * i) / n, gv = g(t);
          if (pg === 0) root = pt;
          else if (isFinite(pg) && isFinite(gv) && (pg < 0) !== (gv < 0)) { let x0 = pt, x1 = t, g0 = pg; for (let j = 0; j < 60; j++) { const m = (x0 + x1) / 2, gm = g(m); if ((gm < 0) === (g0 < 0)) { x0 = m; g0 = gm; } else x1 = m; } root = (x0 + x1) / 2; }
          pt = t; pg = gv;
        }
        if (root == null || !inDom(root)) return { bad: `no admissible ${solveVar} satisfies the condition here` };
        v[si] = root;
      }
      if (condF && !condF(v)) return { bad: 'the condition fails here' };
      for (const t of v) if (!inDom(t)) return { bad: 'outside the domain' };
      return v;
    };
    const def = {
      id: 'custom', custom: true, title: 'Your inequality', vars: used, params, dir, strict,
      st: JB.expr.toTeX(top), cond: (domain === 'real' ? used.join(',') + '\\in\\mathbb R' : used.join(',') + (domain === 'pos' ? '>0' : '\\ge0')) + (condTex ? ',\\quad ' + condTex : ''),
      condNote: `(searched in ${domain === 'real' ? '[−' + M + ', ' + M + ']' : domain === 'pos' ? '(0, ' + M + ']' : '[0, ' + M + ']'})`,
      forced: solveVar ? `${solveVar}\\text{ is solved from the condition}` : '', map: mapF,
      L: (v) => Lf(v), R: (v) => Rf(v), eq: [], noEq: false, eqText: '\\text{unknown: that is for you to find}',
      srcText: 'Your own inequality',
    };
    def.eqFn = null;
    def.eq = [];
    def.cleanCounter = (bp) => {
      const g = (v) => (v.bad ? NaN : def.dir === '<=' ? def.R(v) - def.L(v) : def.L(v) - def.R(v));
      for (const dgt of [0, 1, 2]) {
        const f = Math.pow(10, dgt);
        const p = bp.map((t) => { const r = Math.round(t * f) / f; return domain === 'pos' && r <= 0 ? 1 / f : r; });
        const v = def.map(p);
        if (!v.bad && g(v) < -1e-9) return `<p>A clean counterexample you can check by hand: <b class="ia-num">${used.map((n, i) => n + ' = ' + fmt(v[i], 4)).join(', ')}</b> gives LHS = ${fmt(def.L(v), 5)} and RHS = ${fmt(def.R(v), 5)}.</p>`;
      }
      return '<p class="muted small">No counterexample with round numbers nearby; the failure is delicate.</p>';
    };
    if (strict) def.condNote += ' strict: equality also counts as failing';
    return def;
  }

  /* =================================================================
     6. function explorer: Jensen chord, tangent line trick, AM-GM
     ================================================================= */
  const FX = [
    { id: 'inv', tex: '\\frac1x', f: (x) => 1 / x, lo: 0.15, hi: 3, t0: 1 },
    { id: 'sq', tex: 'x^2', f: (x) => x * x, lo: -2, hi: 2, t0: 1 },
    { id: 'sqrt', tex: '\\sqrt x', f: (x) => Math.sqrt(x), lo: 0, hi: 4, t0: 1 },
    { id: 'cube', tex: 'x^3', f: (x) => x * x * x, lo: -1.6, hi: 1.6, t0: 1 },
    { id: 'bump', tex: '\\frac{x}{1+x^2}', f: (x) => x / (1 + x * x), lo: -3, hi: 3, t0: 1 },
    { id: 'lor', tex: '\\frac1{1+x^2}', f: (x) => 1 / (1 + x * x), lo: -3, hi: 3, t0: 1 },
    { id: 'nes', tex: '\\frac{x}{3-x}', f: (x) => x / (3 - x), lo: 0, hi: 2.7, t0: 1, from: 'Nesbitt' },
    { id: 'j2015', tex: '\\frac2x-x^2', f: (x) => 2 / x - x * x, lo: 0.3, hi: 3, t0: 1, from: 'JBMO 2015 P2' },
    { id: 'ineq1', tex: '\\frac{x^2+3}{x+1}', f: (x) => (x * x + 3) / (x + 1), lo: 0, hi: 3, t0: 1, from: 'Practice 1.1' },
  ];
  const WHEN = {
    jensen: 'Look for a sum of the same function of each variable with the sum of the variables fixed (normalise a homogeneous inequality first). Jensen works when f″ ≥ 0 on the whole interval the variables can occupy; if f changes from convex to concave there, use the tangent line trick.',
    tangent: 'Look for f(a)+f(b)+f(c) with a+b+c fixed and an f that is not convex everywhere. Prove f(t) ≥ f(1)+f′(1)(t−1) for every admissible t: the difference always has the factor (t−1)². Where the line rises above f, split into cases.',
    amgm: 'a+b ≥ 2√(ab), with equality only when a = b. Use it to pass from a sum to a product (or back) when the other one is fixed, and split terms so that the equality case of the problem is respected.',
  };
  function mountExplorer(box, life, mode0) {
    let mode = mode0 || 'jensen', fx = FX[0], custom = null;
    const s = { x1: 0.4, x2: 2.2, t0: 1, a: 3, b: 1, amPic: 'semi' };
    box.innerHTML = `
      <div class="fx">
        <div class="row-between">${JB.ui.seg('fx-mode', [{ value: 'jensen', label: 'Jensen chord' }, { value: 'tangent', label: 'Tangent line' }, { value: 'amgm', label: 'AM-GM picture' }], mode)}</div>
        <p class="fx-when"></p>
        <div class="fx-grid">
          <div class="card fx-plot">
            <div class="fx-fns"></div>
            <div class="fx-cv"><canvas tabindex="0" aria-label="Graph. Drag the handles; arrow keys move the nearest one."></canvas></div>
            <div class="fx-ctrl"></div>
          </div>
          <div class="card fx-side">
            <div class="fx-read" role="status"></div>
            <div class="fx-pred"></div>
          </div>
        </div>
      </div>`;
    const $ = (q) => box.querySelector(q);
    const cv = $('.fx-cv canvas');
    let W = 320, H = 260, ctx, pal = palette();
    const pad = { l: 36, r: 12, t: 12, b: 28 };
    const F = () => custom || fx;
    let yr = [0, 1];
    const X = (x) => pad.l + ((x - F().lo) / (F().hi - F().lo)) * (W - pad.l - pad.r);
    const Xinv = (px) => F().lo + ((px - pad.l) / (W - pad.l - pad.r)) * (F().hi - F().lo);
    const Y = (y) => pad.t + (1 - (y - yr[0]) / (yr[1] - yr[0])) * (H - pad.t - pad.b);
    const d2 = (f, x) => { const h = 1e-3 * Math.max(1, Math.abs(x)); return (f(x + h) - 2 * f(x) + f(x - h)) / (h * h); };
    const d1 = (f, x) => { const h = 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
    const safeX = (x) => JB.clamp(x, F().lo + (F().hi - F().lo) * 0.002, F().hi - (F().hi - F().lo) * 0.002);
    function yRange() {
      const f = F().f, ys = [];
      for (let i = 0; i <= 200; i++) { const y = f(F().lo + ((F().hi - F().lo) * i) / 200); if (isFinite(y)) ys.push(y); }
      ys.sort((a, b) => a - b);
      let lo = ys[Math.floor(ys.length * 0.02)], hi = ys[Math.floor(ys.length * 0.98)];
      if (!(hi > lo)) { lo = (lo || 0) - 1; hi = lo + 2; }
      const m = (hi - lo) * 0.12; yr = [lo - m, hi + m];
    }
    function convexity() {
      const f = F().f, n = 120, out = [];
      for (let i = 0; i < n; i++) { const x = F().lo + ((F().hi - F().lo) * (i + 0.5)) / n; const c = d2(f, x); out.push(Math.abs(c) < 1e-6 ? 0 : c > 0 ? 1 : -1); }
      return out;
    }
    function shape() { const c = convexity().filter((t) => t !== 0); if (c.every((t) => t > 0)) return 'convex'; if (c.every((t) => t < 0)) return 'concave'; return 'changes'; }
    function resize() {
      const w = Math.floor($('.fx-cv').clientWidth) || 320;
      W = Math.max(260, Math.min(w, 640)); H = Math.round(W * (mode === 'amgm' ? 0.72 : 0.66));
      ctx = setupCanvas(cv, W, H); pal = palette(); draw();
    }
    function curve() {
      const f = F().f; ctx.strokeStyle = pal.css('accent'); ctx.lineWidth = 2.4; ctx.beginPath();
      let on = false; const n = W - pad.l - pad.r;
      for (let i = 0; i <= n; i++) { const x = F().lo + ((F().hi - F().lo) * i) / n, y = f(x); if (!isFinite(y) || y < yr[0] - 50 * (yr[1] - yr[0]) || y > yr[1] + 50 * (yr[1] - yr[0])) { on = false; continue; } const py = JB.clamp(Y(y), -1000, H + 1000); if (on) ctx.lineTo(X(x), py); else ctx.moveTo(X(x), py); on = true; }
      ctx.stroke();
    }
    function axes() {
      ctx.clearRect(0, 0, W, H);
      ctx.font = '600 12px ' + getComputedStyle(document.body).fontFamily;
      ctx.strokeStyle = pal.css('line-2'); ctx.lineWidth = 1;
      if (yr[0] < 0 && yr[1] > 0) { ctx.beginPath(); ctx.moveTo(pad.l, Y(0)); ctx.lineTo(W - pad.r, Y(0)); ctx.stroke(); }
      if (F().lo < 0 && F().hi > 0) { ctx.beginPath(); ctx.moveTo(X(0), pad.t); ctx.lineTo(X(0), H - pad.b); ctx.stroke(); }
      ctx.fillStyle = pal.css('muted'); ctx.textAlign = 'center';
      const ticks = 5;
      for (let i = 0; i <= ticks; i++) { const x = F().lo + ((F().hi - F().lo) * i) / ticks; ctx.fillText(fmt(x, 2), X(x), H - 8); }
      ctx.textAlign = 'right'; [yr[0] + (yr[1] - yr[0]) * 0.1, (yr[0] + yr[1]) / 2, yr[1] - (yr[1] - yr[0]) * 0.1].forEach((y) => ctx.fillText(fmt(y, 2), pad.l - 4, Y(y) + 4));
      // convexity strip
      const c = convexity(), n = c.length, w = (W - pad.l - pad.r) / n;
      for (let i = 0; i < n;) { let j = i; while (j < n && c[j] === c[i]) j++; ctx.fillStyle = c[i] > 0 ? pal.css('good', 0.8) : c[i] < 0 ? pal.css('warm', 0.8) : pal.css('line'); ctx.fillRect(pad.l + i * w, H - pad.b + 1, (j - i) * w, 4); i = j; }
    }
    function dot(x, y, r, col, ring) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = col; ctx.fill(); if (ring) { ctx.lineWidth = 2.5; ctx.strokeStyle = ring; ctx.stroke(); } }
    function draw() {
      if (!ctx) return;
      if (mode === 'amgm') return drawAmgm();
      yRange(); axes();
      const f = F().f;
      ctx.save(); ctx.beginPath(); ctx.rect(pad.l, pad.t - 2, W - pad.l - pad.r, H - pad.t - pad.b + 4); ctx.clip();
      if (mode === 'tangent') {
        const t = safeX(s.t0), ft = f(t), k = d1(f, t), l = (x) => ft + k * (x - t);
        const n = Math.round(W - pad.l - pad.r), cls = [];
        for (let i = 0; i < n; i++) { const x = F().lo + ((F().hi - F().lo) * (i + 0.5)) / n, d = f(x) - l(x); cls.push(!isFinite(d) ? 0 : d >= -1e-9 * Math.max(1, Math.abs(f(x))) ? 1 : 2); }
        for (let i = 0; i < n;) { let j = i; while (j < n && cls[j] === cls[i]) j++; if (cls[i]) { ctx.fillStyle = cls[i] === 1 ? pal.css('good', 0.1) : pal.css('bad', 0.16); ctx.fillRect(pad.l + i, pad.t, j - i, H - pad.t - pad.b); } i = j; }
        ctx.strokeStyle = pal.css('warm'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(F().lo), Y(l(F().lo))); ctx.lineTo(X(F().hi), Y(l(F().hi))); ctx.stroke();
        curve();
        dot(X(t), Y(ft), 8, pal.css('surface'), pal.css('ink'));
      } else {
        curve();
        const x1 = safeX(s.x1), x2 = safeX(s.x2), y1 = f(x1), y2 = f(x2), m = (x1 + x2) / 2, fm = f(m), cm = (y1 + y2) / 2;
        ctx.strokeStyle = pal.css('ink'); ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = pal.css(cm >= fm - 1e-12 ? 'good' : 'bad'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(m), Y(cm)); ctx.lineTo(X(m), Y(fm)); ctx.stroke();
        dot(X(m), Y(cm), 4.5, pal.css('ink')); dot(X(m), Y(fm), 4.5, pal.css('accent'));
        dot(X(x1), Y(y1), 9, pal.css('surface'), pal.css('ink')); dot(X(x2), Y(y2), 9, pal.css('surface'), pal.css('ink'));
      }
      ctx.restore();
      read();
    }
    function drawAmgm() {
      ctx.clearRect(0, 0, W, H);
      const a = s.a, b = s.b, am = (a + b) / 2, gm = Math.sqrt(a * b);
      ctx.font = '600 13px ' + getComputedStyle(document.body).fontFamily;
      if (s.amPic === 'semi') {
        const L = W - 40, k = L / (a + b), x0 = 20, base = H - 34, cx = x0 + am * k, r = am * k;
        const sc = Math.min(1, (base - 16) / r), kk = k * sc, rr = am * kk, ox = (W - (a + b) * kk) / 2, ccx = ox + am * kk, px = ox + a * kk;
        ctx.fillStyle = pal.css('accent', 0.08); ctx.beginPath(); ctx.arc(ccx, base, rr, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = pal.css('line-2'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ccx, base, rr, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = pal.css('ink'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox, base); ctx.lineTo(ox + (a + b) * kk, base); ctx.stroke();
        // AM radius to the top
        ctx.strokeStyle = pal.css('accent'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ccx, base); ctx.lineTo(ccx, base - rr); ctx.stroke();
        // GM half-chord
        ctx.strokeStyle = pal.css('warm'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(px, base); ctx.lineTo(px, base - gm * kk); ctx.stroke();
        ctx.strokeStyle = pal.css('ink', 0.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, base); ctx.lineTo(px, base - gm * kk); ctx.lineTo(ox + (a + b) * kk, base); ctx.stroke();
        dot(px, base - gm * kk, 4, pal.css('warm')); dot(ccx, base - rr, 4, pal.css('accent'));
        ctx.fillStyle = pal.css('ink'); ctx.textAlign = 'center';
        ctx.fillText('a', ox + (a * kk) / 2, base + 18); ctx.fillText('b', px + (b * kk) / 2, base + 18);
        ctx.fillStyle = pal.css('accent'); ctx.textAlign = 'left'; ctx.fillText('AM', ccx + 6, base - rr / 2);
        ctx.fillStyle = pal.css('warm'); ctx.textAlign = 'right'; ctx.fillText('GM', px - 6, base - (gm * kk) / 2);
      } else {
        const side = a + b, k = (Math.min(W, H) - 40) / side, ox = (W - side * k) / 2, oy = (H - side * k) / 2;
        const R = (x, y, w, h, i) => { ctx.fillStyle = pal.css('accent', 0.16 + 0.06 * (i % 2)); ctx.fillRect(ox + x * k, oy + y * k, w * k, h * k); ctx.strokeStyle = pal.css('accent'); ctx.lineWidth = 1.5; ctx.strokeRect(ox + x * k, oy + y * k, w * k, h * k); };
        R(0, 0, a, b, 0); R(a, 0, b, a, 1); R(b, a, a, b, 2); R(0, b, b, a, 3);
        const d = Math.abs(a - b), m0 = Math.min(a, b);
        if (d > 1e-6) { ctx.fillStyle = pal.css('warm', 0.55); ctx.fillRect(ox + m0 * k, oy + m0 * k, d * k, d * k); }
        ctx.strokeStyle = pal.css('ink'); ctx.lineWidth = 2; ctx.strokeRect(ox, oy, side * k, side * k);
        ctx.fillStyle = pal.css('ink'); ctx.textAlign = 'center'; ctx.fillText('ab', ox + (a * k) / 2, oy + (b * k) / 2 + 4); ctx.fillText('a + b', ox + (side * k) / 2, oy - 6 > 10 ? oy - 6 : oy + side * k + 16);
      }
      read();
    }
    function read() {
      const el = $('.fx-read');
      if (mode === 'amgm') {
        const am = (s.a + s.b) / 2, gm = Math.sqrt(s.a * s.b);
        el.innerHTML = `<div class="fx-kv"><span>AM ${tex('\\tfrac{a+b}2')}</span><b class="ia-num" style="color:var(--accent)">${fmt(am, 4)}</b></div><div class="fx-kv"><span>GM ${tex('\\sqrt{ab}')}</span><b class="ia-num" style="color:var(--warm)">${fmt(gm, 4)}</b></div><div class="fx-kv"><span>AM − GM</span><b class="ia-num">${fmt(am - gm, 4)}</b></div>
          <p class="small muted">${s.amPic === 'semi' ? 'The radius of the semicircle is the AM; the half-chord at the split point is the GM (right angle in a semicircle). A half-chord is never longer than the radius.' : 'Four a × b rectangles fit inside the (a + b)-square with a hole of side |a − b|: (a + b)² = 4ab + (a − b)² ≥ 4ab.'}</p>`;
      } else if (mode === 'tangent') {
        const f = F().f, t = safeX(s.t0), ft = f(t), k = d1(f, t), c0 = ft - k * t;
        const n = 400; let bad = [];
        for (let i = 0; i <= n; i++) { const x = F().lo + ((F().hi - F().lo) * i) / n, d = f(x) - (ft + k * (x - t)); if (isFinite(d) && d < -1e-7 * Math.max(1, Math.abs(f(x)))) bad.push(x); }
        const ok = !bad.length;
        el.innerHTML = `<div class="fx-kv"><span>tangent at ${tex('t_0=' + fmt(t, 3).replace('−', '-'))}</span></div><div class="ia-st-m">${tex('\\ell(x)=' + fmt(k, 4).replace('−', '-') + 'x' + (c0 >= 0 ? '+' : '') + fmt(c0, 4).replace('−', '-'))}</div>
          <p class="small">${ok ? `<b style="color:var(--good)">f ≥ ℓ on the whole interval.</b> Summing f(a) ≥ ℓ(a) over the variables proves the inequality when their sum is fixed.` : `<b style="color:var(--bad)">The line rises above f</b> for x in about [${fmt(bad[0], 2)}, ${fmt(bad[bad.length - 1], 2)}] (red). There the tangent line trick needs a separate case.`}</p>`;
      } else {
        const f = F().f, x1 = safeX(s.x1), x2 = safeX(s.x2), m = (x1 + x2) / 2, fm = f(m), cm = (f(x1) + f(x2)) / 2;
        const sh = shape();
        el.innerHTML = `<div class="fx-kv"><span>${tex('\\tfrac{f(x_1)+f(x_2)}2')}</span><b class="ia-num">${fmt(cm, 4)}</b></div><div class="fx-kv"><span>${tex('f\\bigl(\\tfrac{x_1+x_2}2\\bigr)')}</span><b class="ia-num">${fmt(fm, 4)}</b></div>
          <p class="small">${cm >= fm - 1e-12 ? '<b style="color:var(--good)">Chord above the graph</b> between these two points.' : '<b style="color:var(--bad)">Chord below the graph</b> between these two points.'} The strip under the axis shows where <span class="mi">f''>0</span> (green, convex) and <span class="mi">f''<0</span> (amber, concave).</p>
          ${sh === 'changes' ? '<p class="small muted">f changes from convex to concave on this interval, so Jensen alone will not do: try the tangent line.</p>' : ''}`;
      }
      JB.typeset(el, { eager: true });
    }
    function fnChips() {
      $('.fx-fns').innerHTML = mode === 'amgm' ? JB.ui.seg('fx-pic', [{ value: 'semi', label: 'Semicircle' }, { value: 'rect', label: 'Four rectangles' }], s.amPic) :
        `<div class="chips fx-chips">${FX.map((g) => `<button class="chip ${!custom && g === fx ? 'on' : ''}" data-fx="${g.id}" type="button" title="${JB.esc(g.from || '')}">${tex('f(x)=' + g.tex)}</button>`).join('')}<button class="chip ${custom ? 'on' : ''}" data-fx="custom" type="button">your own</button></div>
         <div class="fx-own" ${custom ? '' : 'hidden'}><div class="row fx-own-r"><input type="text" class="fx-in" value="${custom ? JB.esc(custom.src) : 'x^4 - 4x^2'}" aria-label="Your function of x" spellcheck="false" autocomplete="off"><input type="number" class="fx-lo" value="${custom ? custom.lo : -2}" aria-label="from" step="any"><input type="number" class="fx-hi" value="${custom ? custom.hi : 2}" aria-label="to" step="any"><button class="btn btn-sm fx-go" type="button">Plot</button></div><div class="fx-err small"></div></div>`;
      if (mode === 'amgm') JB.ui.bindSeg($('.fx-fns'), 'fx-pic', (v) => { s.amPic = v; draw(); });
      JB.typeset($('.fx-fns'), { eager: true });
    }
    function ctrls() {
      const el = $('.fx-ctrl');
      const rng = (k, lo, hi, v, lab) => `<label class="ia-sl"><span class="ia-sl-n">${tex(lab)}</span><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${(hi - lo) / 500}" value="${v}"><output class="ia-num">${fmt(v, 3)}</output></label>`;
      if (mode === 'amgm') el.innerHTML = rng('a', 0.1, 6, s.a, 'a') + rng('b', 0.1, 6, s.b, 'b');
      else if (mode === 'tangent') el.innerHTML = rng('t0', F().lo, F().hi, safeX(s.t0), 't_0');
      else el.innerHTML = rng('x1', F().lo, F().hi, safeX(s.x1), 'x_1') + rng('x2', F().lo, F().hi, safeX(s.x2), 'x_2');
      el.querySelectorAll('input').forEach((i) => i.addEventListener('input', () => { s[i.dataset.k] = +i.value; i.nextElementSibling.textContent = fmt(+i.value, 3); draw(); }));
      JB.typeset(el, { eager: true });
    }
    function syncCtrls() { $('.fx-ctrl').querySelectorAll('input').forEach((i) => { i.value = s[i.dataset.k]; i.nextElementSibling.textContent = fmt(s[i.dataset.k], 3); }); }
    function predict() {
      const el = $('.fx-pred');
      let q, opts, correct, explain;
      if (mode === 'jensen') {
        const sh = shape();
        q = `Before dragging: on the interval shown, is ${tex('f(x)=' + (custom ? custom.tex : fx.tex))} convex, concave, or does it change?`;
        opts = ['Convex', 'Concave', 'It changes']; correct = sh === 'convex' ? 0 : sh === 'concave' ? 1 : 2;
        explain = sh === 'changes' ? 'The sign of f″ changes inside the interval (look at the strip): Jensen does not apply directly.' : `f″ has one sign on the whole interval, so every chord lies ${sh === 'convex' ? 'above' : 'below'} the graph.`;
      } else if (mode === 'tangent') {
        const f = F().f, t = safeX(s.t0), k = d1(f, t);
        let ok = true; for (let i = 0; i <= 300; i++) { const x = F().lo + ((F().hi - F().lo) * i) / 300, d = f(x) - (f(t) + k * (x - t)); if (isFinite(d) && d < -1e-7 * Math.max(1, Math.abs(f(x)))) { ok = false; break; } }
        q = `Does the tangent at ${tex('t_0=' + fmt(t, 2).replace('−', '-'))} stay below ${tex('f(x)=' + (custom ? custom.tex : fx.tex))} on the whole interval?`;
        opts = ['Yes, everywhere', 'No, it crosses somewhere']; correct = ok ? 0 : 1;
        explain = ok ? 'f − ℓ ≥ 0 everywhere shown: the trick works as it is.' : 'Somewhere the line goes above the curve (red band). That is exactly where JBMO 2015 P2 needs its second case.';
      } else { q = 'When is the GM equal to the AM?'; opts = ['When a = b', 'When a = 2b', 'Never']; correct = 0; explain = 'The half-chord reaches the radius only at the centre: a = b. In the square picture the hole disappears.'; }
      el.innerHTML = `<div class="ia-q"><b>Predict.</b> ${q}</div><div class="chips fx-opts">${opts.map((o, i) => `<button class="chip" data-i="${i}" type="button">${JB.esc(o)}</button>`).join('')}</div><div class="fx-pres small" role="status"></div>`;
      el.querySelectorAll('.fx-opts .chip').forEach((b) => b.addEventListener('click', () => {
        const ok = +b.dataset.i === correct;
        el.querySelectorAll('.fx-opts .chip').forEach((c) => c.classList.toggle('on', c === b));
        el.querySelector('.fx-pres').innerHTML = (ok ? '<b style="color:var(--good)">Yes.</b> ' : `<b style="color:var(--bad)">Not this time:</b> ${JB.esc(opts[correct])}. `) + explain;
        JB.typeset(el, { eager: true }); if (ok) JB.fx.good();
      }));
      JB.typeset(el, { eager: true });
    }
    function setMode(m) { mode = m; $('.fx-when').textContent = WHEN[m]; fnChips(); ctrls(); predict(); resize(); }
    JB.ui.bindSeg(box, 'fx-mode', setMode);
    $('.fx-fns').addEventListener('click', (e) => {
      const b = e.target.closest('[data-fx]'); if (!b) return;
      if (b.dataset.fx === 'custom') { $('.fx-own').hidden = false; box.querySelectorAll('[data-fx]').forEach((c) => c.classList.toggle('on', c === b)); $('.fx-in').focus(); return; }
      custom = null; fx = FX.find((g) => g.id === b.dataset.fx); s.t0 = fx.t0; s.x1 = fx.lo + (fx.hi - fx.lo) * 0.15; s.x2 = fx.lo + (fx.hi - fx.lo) * 0.8;
      fnChips(); ctrls(); predict(); draw();
    });
    function plotOwn() {
      const err = $('.fx-err');
      try {
        const src = $('.fx-in').value, lo = +$('.fx-lo').value, hi = +$('.fx-hi').value;
        if (!(hi > lo)) throw new Error('The interval needs “from” < “to”.');
        const fn = JB.expr.compile(src, ['x']);
        if (fn.isBool) throw new Error('Type a function of x, not an equation.');
        custom = { src, lo, hi, f: (x) => fn.raw([x]), tex: JB.expr.toTeX(fn.ast), t0: (lo + hi) / 2 };
        s.t0 = JB.clamp(1, lo, hi); s.x1 = lo + (hi - lo) * 0.2; s.x2 = lo + (hi - lo) * 0.8;
        err.textContent = ''; ctrls(); predict(); draw();
      } catch (e) { err.textContent = e.message; }
    }
    $('.fx-fns').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.fx-own input')) { e.preventDefault(); plotOwn(); } });
    $('.fx-fns').addEventListener('click', (e) => { if (e.target.closest('.fx-go')) plotOwn(); });
    /* dragging on the canvas */
    let drag = null;
    const handleAt = (px) => (mode === 'tangent' ? 't0' : mode === 'jensen' ? (Math.abs(px - X(safeX(s.x1))) < Math.abs(px - X(safeX(s.x2))) ? 'x1' : 'x2') : null);
    cv.addEventListener('pointerdown', (e) => {
      if (mode === 'amgm') { const r = cv.getBoundingClientRect(); const t = JB.clamp((e.clientX - r.left) / r.width, 0.03, 0.97); const tot = s.a + s.b; s.a = Math.max(0.1, tot * t); s.b = Math.max(0.1, tot - s.a); syncCtrls(); draw(); drag = 'am'; try { cv.setPointerCapture(e.pointerId); } catch (er) {} return; }
      const r = cv.getBoundingClientRect(); drag = handleAt(e.clientX - r.left); try { cv.setPointerCapture(e.pointerId); } catch (er) {} move(e);
    });
    const move = (e) => {
      if (!drag) return; const r = cv.getBoundingClientRect();
      if (drag === 'am') { const t = JB.clamp((e.clientX - r.left) / r.width, 0.03, 0.97); const tot = s.a + s.b; s.a = Math.max(0.1, tot * t); s.b = Math.max(0.1, tot - s.a); }
      else s[drag] = safeX(Xinv(e.clientX - r.left));
      syncCtrls(); draw();
    };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', () => { drag = null; if (mode === 'tangent') predict(); });
    cv.addEventListener('pointercancel', () => { drag = null; });
    cv.addEventListener('keydown', (e) => {
      if (mode === 'amgm') return;
      const k = mode === 'tangent' ? 't0' : 'x2', step = (F().hi - F().lo) / (e.shiftKey ? 10 : 50);
      if (e.key === 'ArrowLeft') s[k] = safeX(s[k] - step); else if (e.key === 'ArrowRight') s[k] = safeX(s[k] + step); else return;
      e.preventDefault(); syncCtrls(); draw();
    });
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { const w = $('.fx-cv').clientWidth; if (w && w !== ro.w) { ro.w = w; resize(); } }) : null;
    if (ro) { ro.observe($('.fx-cv')); life.add(() => ro.disconnect()); }
    life.add(JB.on('profile', () => { if (box.isConnected) { pal = palette(); draw(); } }));
    if (mode === 'tangent') { fx = FX.find((g) => g.id === 'j2015'); s.t0 = 1; }
    setMode(mode);
  }

  /* =================================================================
     7. the lab shell
     ================================================================= */
  const FX_PRESETS = [
    { id: 'fx-jensen', title: 'Jensen chords', ch: 'ch01', mode: 'jensen', blurb: 'Drag two points on a curve and watch the chord.' },
    { id: 'fx-tangent', title: 'Tangent line trick', ch: 'ch01', mode: 'tangent', problems: ['ex:sl15a4'], blurb: 'Where does the tangent stay below f?' },
    { id: 'fx-amgm', title: 'AM-GM, two pictures', ch: 'ch01', mode: 'amgm', blurb: 'The semicircle and the four rectangles.' },
  ];
  function render(root, { preset }) {
    const life = lifecycle();
    const saved = (JB.store.get('labs', {}) || {}).ineq || {};
    let tab = 'book', cur = PRESETS[0];
    const fxp = FX_PRESETS.find((p) => p.id === preset);
    if (fxp) tab = 'fx';
    else if (preset === 'custom') tab = 'own';
    else if (preset) cur = PRESETS.find((p) => p.id === preset) || cur;
    else if (saved.last) cur = PRESETS.find((p) => p.id === saved.last) || cur;
    root.innerHTML = `
      <div class="alg-lab ia">
        <header class="alg-head">
          <div class="eyebrow">Inequality lab · Chapter 1</div>
          <h1>Inequality lab</h1>
          <p class="muted">Before you prove an inequality, play with it: find where it is tight, where it is loose, and try to break it.</p>
        </header>
        <div class="alg-tabs">${JB.ui.seg('ia-tab', [{ value: 'book', label: 'Book inequalities' }, { value: 'own', label: 'Your own' }, { value: 'fx', label: 'Function explorer' }], tab)}</div>
        <div class="ia-pick" ${tab === 'book' ? '' : 'hidden'}>
          <div class="alg-chips" role="list">${PRESETS.map((p) => `<button class="chip ${p === cur ? 'on' : ''}" data-p="${p.id}" type="button" role="listitem">${JB.esc(p.title.replace('JBMO Shortlist', 'SL'))}${saved[p.id] && saved[p.id].searched ? ' <span class="alg-done" aria-label="tried">·</span>' : ''}</button>`).join('')}</div>
        </div>
        <div class="ia-body"></div>
      </div>`;
    const body = root.querySelector('.ia-body');
    let wsApi = null;
    let wsLife = null;
    const sub = () => { if (wsLife) wsLife.stop(); const fns = []; wsLife = { add: (f) => fns.push(f), stop: () => { fns.forEach((f) => { try { f(); } catch (e) {} }); fns.length = 0; } }; life.add(() => wsLife.stop()); return wsLife; };
    const setHash = (id) => { try { history.replaceState(null, '', '#lab-ineq' + (id ? '~' + id : '')); } catch (e) {} };
    function showBook(p) {
      cur = p; root.querySelectorAll('[data-p]').forEach((c) => c.classList.toggle('on', c.dataset.p === p.id));
      wsApi = mountWorkspace(body, p, sub());
      JB.store.update('labs', {}, (s) => { s.ineq = s.ineq || {}; s.ineq.last = p.id; return s; });
      setHash(p.id);
    }
    function showOwn() {
      const L = sub();
      body.innerHTML = `
        <section class="card ia-own">
          <h3 class="ia-h">Type an inequality</h3>
          <p class="muted small">Variables ${tex('a,b,c,d,x,y,z')}. Write ${'<code>^</code>'} for powers, ${'<code>sqrt( )</code>'}, ${'<code>abs( )</code>'}, ${'<code>min( )</code>'}; ${'<code>2ab</code>'} means ${tex('2ab')}. The condition is optional (one equation, or inequalities).</p>
          <div class="field"><label for="ia-in">Inequality</label><input id="ia-in" type="text" spellcheck="false" autocomplete="off" value="${JB.esc(CUSTOM_EXAMPLES[1].ineq)}"></div>
          <div class="field"><label for="ia-cd">Condition (optional)</label><input id="ia-cd" type="text" spellcheck="false" autocomplete="off" placeholder="e.g. a+b+c = 3  or  abc = 1" value=""></div>
          <div class="row ia-own-dom"><span class="label">Domain</span>${JB.ui.seg('ia-dom', [{ value: 'pos', label: 'positive' }, { value: 'nonneg', label: '≥ 0' }, { value: 'real', label: 'all reals' }], 'pos')}<label class="row ia-own-m"><span class="label">up to</span><input type="number" id="ia-m" value="5" min="0.5" max="1000" step="any" aria-label="search range"></label></div>
          <div class="ia-own-read muted small"></div>
          <div class="row"><button class="btn btn-primary ia-own-go" type="button">Load it</button></div>
          <div class="chips ia-ex">${CUSTOM_EXAMPLES.map((e, i) => `<button class="chip" data-ex="${i}" type="button">${tex(JB.expr.toTeX(e.ineq))}${e.cond ? ', ' + tex(JB.expr.toTeX(e.cond)) : ''}</button>`).join('')}</div>
          <div class="ia-err" role="alert"></div>
        </section>
        <div class="ia-own-ws"></div>`;
      let dom = 'pos';
      JB.ui.bindSeg(body, 'ia-dom', (v) => { dom = v; });
      const inp = body.querySelector('#ia-in'), cd = body.querySelector('#ia-cd'), err = body.querySelector('.ia-err'), rd = body.querySelector('.ia-own-read');
      const preview = () => {
        try { const t = JB.expr.toTeX(JB.expr.parse(inp.value, CUSTOM_VARS).ast); rd.innerHTML = 'I read: ' + tex(t) + (cd.value.trim() ? ', ' + tex(JB.expr.toTeX(JB.expr.parse(cd.value, CUSTOM_VARS).ast)) : ''); err.textContent = ''; JB.typeset(rd, { eager: true }); }
        catch (e) { rd.textContent = ''; err.textContent = e.message; }
      };
      inp.addEventListener('input', preview); cd.addEventListener('input', preview);
      const go = () => {
        try {
          const def = buildCustom(inp.value, cd.value, dom, Math.max(0.5, +body.querySelector('#ia-m').value || 5));
          err.textContent = '';
          const wsl = { add: (f) => L.add(f) };
          wsApi = mountWorkspace(body.querySelector('.ia-own-ws'), def, wsl);
          body.querySelector('.ia-own-ws').scrollIntoView({ behavior: JB.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        } catch (e) { err.textContent = e.message; }
      };
      body.querySelector('.ia-own-go').addEventListener('click', go);
      [inp, cd].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }));
      body.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => { const ex = CUSTOM_EXAMPLES[+b.dataset.ex]; inp.value = ex.ineq; cd.value = ex.cond; preview(); go(); }));
      preview();
      JB.typeset(body, { eager: true });
      setHash('custom');
    }
    function showFx(mode) { wsApi = null; mountExplorer(body, sub(), mode); setHash(FX_PRESETS.find((p) => p.mode === mode).id); }
    JB.ui.bindSeg(root, 'ia-tab', (v) => {
      tab = v; root.querySelector('.ia-pick').hidden = v !== 'book';
      if (v === 'book') showBook(cur); else if (v === 'own') showOwn(); else showFx('jensen');
    });
    root.querySelector('.alg-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (b) showBook(PRESETS.find((p) => p.id === b.dataset.p)); });
    if (tab === 'fx') showFx(fxp.mode); else if (tab === 'own') showOwn(); else showBook(cur);
    JB.key('b', () => { if (wsApi) wsApi.run(); }, 'Inequality lab: search for a counterexample');
    JB.key('r', () => { if (wsApi) wsApi.reveal(); }, 'Inequality lab: reveal the equality case');
  }

  const ART = `<svg viewBox="0 0 200 90" width="100%" height="90" fill="none" stroke-linecap="round">
    <defs><linearGradient id="iaG" x1="0" x2="1"><stop offset="0" stop-color="var(--warm)" stop-opacity=".9"/><stop offset=".5" stop-color="var(--accent)" stop-opacity=".55"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".08"/></linearGradient></defs>
    <rect x="0" y="0" width="200" height="90" rx="10" fill="url(#iaG)" opacity=".25"/>
    <path d="M14 18 C 50 92, 90 92, 186 26" stroke="var(--accent)" stroke-width="3"/>
    <path d="M30 50 L 160 48" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="5 4"/>
    <path d="M14 72 L 186 60" stroke="var(--warm)" stroke-width="2"/>
    <circle cx="30" cy="50" r="5" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/><circle cx="160" cy="48" r="5" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>
    <circle cx="74" cy="67" r="4" fill="var(--warm)"/></svg>`;

  JB.labs && JB.labs.register({
    id: 'ineq', title: 'Inequality lab', area: 'A',
    blurb: 'Slide the variables of real JBMO inequalities, see the gap as a map, find the equality case, and let the computer try to break them. Plus Jensen chords, the tangent line trick and AM-GM pictures.',
    art: ART, chapters: ['ch01', 'ch02'],
    presets: PRESETS.map((p) => ({ id: p.id, title: p.title, ch: 'ch01', problems: p.problems, blurb: 'Equality: ' + p.eqText.replace(/\\[a-z]+|[{}]/g, ' ').replace(/\s+/g, ' ').trim() }))
      .concat(FX_PRESETS.map((p) => ({ id: p.id, title: p.title, ch: p.ch, problems: p.problems || [], blurb: p.blurb })))
      .concat([{ id: 'custom', title: 'Your own inequality', ch: 'ch01', problems: [], blurb: 'Type any inequality and try to break it.' }]),
    render,
  });
  /* exported for tests */
  JB.labs && (JB.labs._ineq = { PRESETS, buildCustom, breakSearch, nelderMead });
})();
