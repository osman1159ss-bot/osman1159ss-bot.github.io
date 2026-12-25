/* Rewrites LaTeX delimiters in Markdown for the place it will be pasted into. No dependencies; browsers (window.MathFix) and Node (require).
 *
 *   MathFix.convert(markdown, 'github' | 'obsidian' | 'latex')   returns the text
 *   MathFix.report(markdown, target)                             returns { text, inline, display, repaired, dollars }
 *   MathFix.parts(markdown)                                      returns [{ text } or { tex, display }], for a preview
 */
(function (root) {
  'use strict';
  const TARGETS = ['github', 'obsidian', 'latex'];
  const ENV = /^\\begin\{((?:equation|align|alignat|flalign|gather|multline|eqnarray|aligned|alignedat|gathered|split|cases|dcases|rcases|array|(?:small|[pbBvV])?matrix)\*?)\}/;
  // Commands that make a line "clearly LaTeX" once the backslashes around [ ] are gone. A Windows path or \n is not enough.
  const COMMAND = /\\(?:d?frac|tfrac|sqrt|sum|prod|i{1,3}nt|oint|lim|infty|partial|nabla|cdots?|ldots|dots|times|div|pm|mp|leq?|geq?|neq?|approx|equiv|sim|propto|to|(?:long)?(?:left|right)arrow|Rightarrow|Leftrightarrow|implies|iff|in|notin|subset(?:eq)?|cup|cap|forall|exists|text|math(?:bb|bf|cal|rm|sf|it)|operatorname|begin|left|right|big[lr]?|Big[lr]?|hat|bar|vec|dot|ddot|tilde|overline|underline|overbrace|underbrace|binom|boxed|quad|qquad|log|ln|exp|sin|cos|tan|max|min|det|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|lambda|mu|nu|xi|pi|rho|sigma|tau|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Phi|Psi|Omega|ell|hbar|tag|mid|vert|Vert|lVert|langle|rangle)(?![A-Za-z])/;

  /* ---------------------------------------------------------------- is it math? */
  const noText = (s) => s.replace(/\\(?:text(?:bf|it|rm)?|mbox|operatorname\*?|math(?:rm|bf|it|sf|tt))\s*\{[^{}]*\}/g, '\\t ');
  const hasSignal = (s) => /\\[A-Za-z{|,;!]|[\^=]|(?:^|[^A-Za-z])\p{L}_|[})\]]_|[\p{L}\p{N})}]\s*[+<>]\s*[\p{L}\p{N}(\\]/u.test(s);
  // \(optional\) or \[citation needed\] is ordinary Markdown escaping, not a formula.
  const isProse = (s) => !hasSignal(s) && /[\p{Ll}]{4,}|\p{Lo}{3,}|[\p{Ll}\p{Lo}]{2,}\s+[\p{Ll}\p{Lo}]{2,}/u.test(noText(s));
  function isMoney(tex, before, after) {
    const t = noText(tex);
    if (/^\d[\d.,]*\s*[-–—\/,:;|+]+$/.test(tex)) return true; // $5/$x
    if (/^\d[\d.,]*\w{0,2}[\s\/,.;:)-]+[^\\^=]*?(?:[\p{Ll}]{3,}|\p{Lo}{2,})/u.test(t)) return true; // $5 a month or 10$
    if (/\d/.test(before) && /^[-–—]?\d[\d.,]*$/.test(tex)) return true; // 5$-10$
    if (/[A-Za-z]/.test(after) && /[:\/.,\-_]$/.test(tex)) return true; // $HOME/$USER
    return /^[^(\[\\]*[)\]]/.test(tex);
  }

  /* ---------------------------------------------------------------- finding the end of a formula */
  // Position of the closing \) or \] at brace depth 0. A pair inside \text{...} is skipped; anything unbalanced gives -1.
  function closeSlash(s, i, open, close) {
    let depth = 0, nested = false;
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') {
        const d = s[++i];
        if (d === close) { if (!depth) return i - 1; if (!nested) return -1; nested = false; }
        else if (d === open) { if (!depth || nested) return -1; nested = true; }
      } else if (c === '{') depth++;
      else if (c === '}' && --depth < 0) return -1;
    }
    return -1;
  }
  function closeDollar(s, i, mark) {
    for (let depth = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') { if (!depth && /[()\[\]]/.test(s[i + 1] || '')) return -1; i++; }
      else if (c === '{') depth++;
      else if (c === '}') { if (--depth < 0) return -1; }
      else if (c === '$' && !depth) return s.startsWith(mark, i) ? i : -1;
    }
    return -1;
  }
  const SPAN = '<span>$</span>';
  // Will the block still read as one formula once it is written for the target? If not (unbalanced braces, stray dollars) it stays as it is.
  const fits = (t, target) => (target === 'parts' ? true : target === 'github' ? !t.includes('```') : target === 'latex' ? closeSlash(t + '\\]', 0, '[', ']') === t.length
    : closeDollar(t.trimEnd() + '\n$$', 0, '$$') === t.trimEnd().length + 1);
  const HTML = /<(?:span>\$<\/span>|!--[^]*?-->|\/?[A-Za-z][\w-]*(?:\s+[^<>]*)?\/?>|(?:https?|mailto):[^<>\s]*>)/y;
  const DEST = /\]\((?:<[^<>\n]*>|(?:\\.|[^\s()\\]|\((?:\\.|[^\s()\\])*\))*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/y;
  const URL_ = /https?:\/\/[^\s<>"$|\u0600-\u06FF]+/y;
  const sticky = (re, s, i) => { re.lastIndex = i; const m = re.exec(s); return m ? m[0].length : 0; };
  function codeSpan(s, i) {
    const run = /`+/y; run.lastIndex = i;
    const n = run.exec(s)[0].length, all = /`+/g; all.lastIndex = i + n;
    for (let m; (m = all.exec(s));) if (m[0].length === n) return [m.index + n, true];
    return [i + n, false];
  }

  /* Formulas in a piece of paragraph text, left to right. `cells`: a table row whose bars all separate cells. */
  function scan(s, cells) {
    const found = [];
    const add = (a, b, form, tex, display) => { found.push({ a, b, form, tex: tex.trim(), display }); return b; };
    const usable = (t) => t.trim() && !t.includes('`') && !/\n[ \t]*\n/.test(t) && !(t.includes('\n') && /(?:^|[^\\])%/.test(t));
    let i = 0;
    while (i < s.length) {
      const c = s[i], d = s[i + 1];
      if (c === '\\') {
        if (d === '(' || d === '[') {
          const e = closeSlash(s, i + 2, d, d === '(' ? ')' : ']'), t = e < 0 ? '' : s.slice(i + 2, e);
          if (usable(t) && (d === '(' ? !isProse(t) : isDisplay(t, s.slice(e + 2), s.slice(0, i)))) { i = add(i, e + 2, d, t, d === '['); continue; }
        }
        i += 2;
      } else if (c === '`') i = codeSpan(s, i)[0];
      else if (c === '<') i += sticky(HTML, s, i) || 1;
      else if (c === ']') i += sticky(DEST, s, i) || 1;
      else if (c === 'h') i += sticky(URL_, s, i) || 1;
      else if (c === '$') {
        const n = /\$+/y; n.lastIndex = i;
        const run = n.exec(s)[0].length;
        if (run === 1 && d === '`') {
          const e = s.indexOf('`', i + 2), t = s.slice(i + 2, e);
          if (e > 0 && s[e + 1] === '$' && t.trim() && !/\n[ \t]*\n/.test(t)) { i = add(i, e + 2, '`', t, false); continue; }
        } else if (run <= 2) {
          const mark = run === 1 ? '$' : '$$', e = closeDollar(s, i + run, mark), t = e < 0 ? '' : s.slice(i + run, e), after = s[e + run] || '';
          let ok = usable(t) && after !== '$' && !isProse(t) && !(cells && /(?:^|[^\\])\|/.test(t));
          if (run === 1) ok = ok && /^\S/.test(t) && /\S$/.test(t) && !/\d/.test(after) && !isMoney(t, s[i - 1] || '', after);
          else ok = ok && !/^\s+\p{L}{2,}\s+$/u.test(t);
          if (ok) { i = add(i, e + run, mark, t, run === 2); continue; }
        }
        i += run;
      } else i++;
    }
    return found;
  }
  // \[1\], \[x\] and \[a\](link) are also how other tools escape plain brackets.
  function isDisplay(t, after, before) {
    if (isProse(t) || !t.trim() || /^\s*\d+\s*$/.test(t) || after[0] === '(') return false;
    return hasSignal(t) || (!/^[ \t]*\S/.test(after) && !/\S[ \t]*$/.test(before));
  }

  /* What a Markdown math renderer pairs up: the next dollar closes, a space inside or a digit after rules it out (`no`; some parsers
     refuse any letter there).  Some also do not count a line break as a space, so a price at the end of a line is treated as at risk. */
  function rendered(s, no) {
    const out = [];
    for (let i = 0; i < s.length;) {
      if (s[i] === '\\') { i += 2; continue; }
      if (s[i] === '`') { i = codeSpan(s, i)[0]; continue; }
      if (s.startsWith(SPAN, i)) { i += SPAN.length; continue; }
      if (s[i] !== '$') { i++; continue; }
      const mark = s.startsWith('$$', i) ? '$$' : s[i + 1] === '`' && /^[^`]+`\$/.test(s.slice(i + 2)) ? '`$' : '$';
      const from = i + (mark === '$' ? 1 : 2);
      let e = from;
      while (e < s.length && !s.startsWith(mark, e)) e += s[e] === '\\' && mark !== '`$' ? 2 : 1;
      if (e < s.length && e > from && (mark !== '$' || (!/[ \t]/.test(s[from]) && !/[ \t]/.test(s[e - 1]) && !no.test(s[e + 1] || '')))) {
        out.push([i, e]); i = e + mark.length;
      } else i = from;
    }
    return out;
  }

  /* ---------------------------------------------------------------- writing formulas */
  // What Markdown itself would act on. An underscore can only open emphasis when no letter or digit comes before it.
  const EATEN = /[*~]|<[A-Za-z\/!?]|&#?\w+;|\[\^|\][(\[:]|(?:^|\W)@\w|#\d|\\[!-\/:-@\[-`{-~]|:\w+:|(?:^|[^\p{L}\p{N}])_/u;
  const EATEN_BLOCK = (s) => EATEN.test(s) || /\n[ \t]*(?:[-+=\n]|\d+[.)])/.test(s);
  const TOUCHY = /[\p{L}\p{M}\p{N}`\\$_]|[^\x00-\x7F]/u;
  const FENCES = { github: ['```math', '```'], obsidian: ['$$', '$$'], latex: ['\\[', '\\]'] };
  // A bare | ends a table cell even inside a formula.
  const bars = (t) => t.replace(/\\begin\{(?:array|tabular)\}\s*\{[^{}]*\}|\\[^]|\|/g, (m) => (m === '|' ? '\\vert ' : m[1] === 'b' && m.length > 2 ? m.replace(/\|/g, '\\|') : m));
  function innerDollars(t) { // \text{if $x$} would end the formula early; \(x\) means the same there
    const r = t.replace(/\\[^]|\$([^$]+)\$/g, (m, x) => (x === undefined ? m : '\\(' + x + '\\)'));
    return /\$/.test(r.replace(/\\[^]/g, '')) ? null : r;
  }
  function inlineMath(f, s, target, row, stray) {
    const raw = s.slice(f.a, f.b), pipes = row && /\|/.test(f.tex);
    if (target === 'parts') return (f.display ? '\uE000' : '\uE002') + f.tex.replace(/\n/g, '\uE003') + '\uE001';
    if (target === 'latex') return f.form === '(' || f.form === '[' ? raw : f.display ? '\\[' + f.tex + '\\]' : '\\(' + f.tex + '\\)';
    if (f.form === '`' && target === 'github') return pipes ? '$`' + bars(f.tex) + '`$' : raw;
    if (f.form === '$$' && (target === 'obsidian' || !EATEN.test(f.tex))) return pipes ? '$$' + bars(f.tex) + '$$' : raw;
    let tex = innerDollars(f.tex);
    if (tex === null || closeDollar(tex + ' $', 0, '$') !== tex.length + 1) return raw;
    if (f.display) tex = '\\displaystyle ' + tex;
    if (row) tex = bars(tex).trim();
    if (/(?:^|[^\\])(?:\\\\)*\\$/.test(tex)) tex += ' {}'; // "a\ " lost its last space: a trailing backslash would escape the dollar
    if (f.form !== '$') tex = tex.replace(/[ \t]*\n[ \t]*/g, ' ');
    if (target === 'github' && !stray && (EATEN.test(tex) || TOUCHY.test(s[f.a - 1] || '') || TOUCHY.test(s[f.b] || ''))) return '$`' + tex + '`$';
    return '$' + tex + '$' + (/\d/.test(s[f.b] || '') ? ' ' : '');
  }

  /* Converts one paragraph, heading or table row. Returns pieces: { text, rows } (rows: source line of each output line) or { display, row }. */
  function convertText(s, target, kind, stats, cells) {
    const found = scan(s, cells), flat = kind !== 'para';
    if (!found.length) return null;
    // A lone backtick in the text would pair up with the ones in $`...`$.
    const stray = /(?:^|[^`])`(?!`)/.test(found.reduceRight((t, f) => t.slice(0, f.a) + ' ' + t.slice(f.b), s).replace(/\\[^]/g, '').replace(/(?<!`)(`+)(?!`)[^]*?[^`]\1(?!`)/g, ''));
    const pieces = [];
    let cur, row = 0, last = 0, changed = false;
    const start = () => pieces.push((cur = { text: '', rows: [row], src: [], wrote: [] }));
    const put = (t, from) => { // from: source offset of literal text, or -1 for a formula
      if (from < 0) cur.wrote.push([cur.text.length, cur.text.length + t.length]); else cur.src.push([cur.text.length, cur.text.length + t.length, from]);
      cur.text += t;
    };
    const rowsOf = (t) => (t.match(/\n/g) || []).length;
    const literal = (a, b) => {
      let t = s.slice(a, b);
      if (cur.after) {
        const cut = t.match(/^[ \t]*\n?/)[0]; a += cut.length; t = t.slice(cut.length);
        if (cut.includes('\n')) cur.rows = [++row]; else cur.rest = true;
        if (cur.rest && /^(?:[-+*>]|#{1,6})(?:\s|$)/.test(t)) { cur.text = '\\'; }
        cur.after = false;
      }
      put(t, a);
      for (let k = rowsOf(t); k > 0; k--) cur.rows.push(++row);
    };
    start();
    for (const f of found) {
      literal(last, f.a);
      const raw = s.slice(f.a, f.b);
      last = f.b;
      const split = f.display && !flat && target !== 'latex' && target !== 'parts' && fits(f.tex, target) && (f.form === '[' || (target === 'github'
        && (EATEN.test(f.tex) || !/(?:^|\n)[ \t]*$/.test(s.slice(0, f.a)) || !/^[ \t]*[.,;:]?[ \t]*(?:\n|$)/.test(s.slice(f.b)))));
      if (split) {
        cur.text = cur.text.replace(/[ \t]+$/, '');
        pieces.push({ display: f.tex, row }); row += rowsOf(raw);
        start(); cur.after = true; changed = true; stats.display++;
        continue;
      }
      let t = inlineMath(f, s, target, kind === 'row', stray);
      if (t !== raw) {
        changed = true; stats[f.display ? 'display' : 'inline']++;
        cur.fresh = true;
        if (/\$$/.test(cur.text) && t[0] === '$' && cur.wrote.length && cur.wrote[cur.wrote.length - 1][1] === cur.text.length) t = ' ' + t;
      } else if (t[0] === '$' && cur.wrote.length && cur.wrote[cur.wrote.length - 1][1] === cur.text.length && /\$$/.test(cur.text)) { cur.text += ' '; }
      const pad = t[0] === ' ' ? 1 : 0;
      cur.text += t.slice(0, pad); put(t.slice(pad), -1);
      const here = rowsOf(raw), kept = rowsOf(t);
      for (let k = 0; k < here; k++) { row++; if (kept) cur.rows.push(row); }
    }
    literal(last, s.length);
    if (!changed) return null;
    if (target === 'github' || target === 'obsidian') for (const p of pieces) if (p.fresh) keepDollars(p, s, target, stats);
    return pieces;
  }

  /* A price must not become the start or end of a formula because of the dollars just added. */
  function keepDollars(p, before, target, stats) {
    const escape = target === 'github' ? SPAN : '\\$';
    const source = (i) => { const r = p.src.find((x) => i >= x[0] && i < x[1]); return r ? r[2] + i - r[0] : -1; };
    const fix = (i) => {
      const by = escape.length - 1, move = (x) => (x > i ? x + by : x);
      p.text = p.text.slice(0, i) + escape + p.text.slice(i + 1); stats.dollars++;
      p.src = p.src.flatMap((r) => (i >= r[0] && i < r[1] ? [[r[0], i, r[2]], [i + 1 + by, r[1] + by, r[2] + i + 1 - r[0]]] : [[move(r[0]), move(r[1]), r[2]]]));
      p.wrote = p.wrote.map((r) => r.map(move));
    };
    if (target === 'github') { // GitHub's docs ask for this for any other dollar sign on the same line as a formula
      for (let i = 0; i < p.text.length; i++) {
        if (p.text[i] === '\\') { i++; continue; }
        if (p.text[i] === '`') { i = codeSpan(p.text, i)[0] - 1; continue; }
        const w = p.wrote.find((x) => i >= x[0] && i < x[1]);
        if (w) { i = w[1] - 1; continue; }
        const skip = (p.text[i] === '<' && sticky(HTML, p.text, i)) || (p.text[i] === ']' && sticky(DEST, p.text, i)) || (p.text[i] === 'h' && sticky(URL_, p.text, i));
        if (skip) { i += skip - 1; continue; }
        if (p.text[i] !== '$') continue;
        const a = p.text.lastIndexOf('\n', i) + 1, b = (p.text.indexOf('\n', i) + 1 || p.text.length + 1) - 1;
        if (p.wrote.some((x) => x[0] < b && x[1] > a)) { fix(i); i += escape.length - 1; }
      }
    }
    for (const no of [/\d/, /\w/]) {
      const old = new Set(rendered(before, no).map(String)), code = (i) => { // never write inside `code`
        for (let k = 0; k <= i; k++) {
          if (p.text[k] === '\\') k++;
          else if (p.text[k] === '`') { const e = codeSpan(p.text, k); if (e[1] && e[0] > i) return true; k = e[0] - 1; }
          else { const w = p.wrote.find((x) => k >= x[0] && k < x[1]); if (w) k = w[1] - 1; }
        }
        return false;
      };
      const bad = () => rendered(p.text, no).flatMap(([a, e]) => {
        const sa = source(a), se = source(e);
        if (p.wrote.some((x) => x[0] === a) || (sa >= 0 && se >= 0 && old.has(sa + ',' + se))) return [];
        return [[a, sa], [e, se]].filter((x) => x[1] >= 0 && !code(x[0])).slice(0, 1).map((x) => x[0]);
      })[0];
      for (let i; (i = bad()) !== undefined;) fix(i);
    }
  }

  /* ---------------------------------------------------------------- the lines of the document */
  const width = (ws) => { let n = 0; for (const c of ws) n = c === '\t' ? n + 4 - (n % 4) : n + 1; return n; };
  const QUOTE = /^(?:[ \t]*>[ ]?)*/;
  const depthOf = (l) => (l.match(QUOTE)[0].match(/>/g) || []).length;
  const unquote = (l, depth) => { for (; depth > 0; depth--) l = l.replace(/^[ \t]*>[ ]?/, ''); return l; };
  const DELIMITER = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
  const columns = (l) => l.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1').replace(/\\\|/g, '').split('|').length;
  const FENCE = /^(`{3,}(?=[^`]*$)|~{3,})[ \t]*(.*)$/;
  const MARKER = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;
  const HR = /^(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
  const RAW = /^<(?:(pre|script|style|textarea)\b|!--)/i;

  function report(markdown, target) {
    if (!TARGETS.includes(target)) throw new Error('target must be one of: ' + TARGETS.join(', '));
    const r = pass(String(markdown), target);
    // In odd input, text split off by a new block can itself turn out to be a formula. Settle that now, so running the tool again changes nothing.
    for (let n = 0, again; n < 4 && (again = pass(r.text, target)).text !== r.text; n++) for (const k in again) r[k] = k === 'text' ? again.text : r[k] + again[k];
    return r;
  }
  function pass(src, target) {
    const crlf = src.includes('\n') && !/(?:^|[^\r])\n/.test(src);
    const lines = (crlf ? src.replace(/\r\n/g, '\n') : src).split('\n'), out = [];
    const stats = { inline: 0, display: 0, repaired: 0, dollars: 0 };
    let i = 0, stack = [], depth = 0, para = false, clip = false;

    if (/^---\s*$/.test(lines[0])) {
      const e = lines.findIndex((l, k) => k && /^(?:---|\.\.\.)\s*$/.test(l));
      if (e > 0 && /^[\w-]+:/.test(lines[1])) while (i <= e) out.push(lines[i++]);
    }

    const tidy = (tex) => {
      const ls = tex.split('\n').map((l) => l.trimEnd()).filter(Boolean), pad = Math.min(...ls.slice(ls.length > 1 && /^\S/.test(ls[0]) ? 1 : 0).map((l) => l.match(/^[ \t]*/)[0].length));
      return ls.map((l, k) => (/^\S/.test(l) && !k ? l : l.slice(pad)));
    };
    const block = (first, cont, tex) => (target === 'parts' ? out.push(first + '\uE000' + tidy(tex).join('\uE003') + '\uE001') : out.push(first + FENCES[target][0], ...tidy(tex).map((l) => cont + l), cont + FENCES[target][1]));

    while (i < lines.length) {
      const line = lines[i], quote = line.match(QUOTE)[0], q = depthOf(line);
      let body = line.slice(quote.length), ws = body.match(/^[ \t]*/)[0], ind = width(ws);
      body = body.slice(ws.length);
      if (q !== depth && !(para && q < depth)) { stack = []; depth = q; para = false; }
      if (!body.trim()) { out.push(line); i++; para = clip = false; continue; }
      if (!para || MARKER.test(body)) while (stack.length && stack[stack.length - 1] > ind) stack.pop();
      let base = stack[stack.length - 1] || 0;
      if (ind - base >= 4 && clip) { ws = ' '.repeat(base); ind = base; } // was paragraph text; right after a new block it would turn into code
      clip = false;
      if (!para && ind - base >= 4) { out.push(line); i++; continue; }
      let first = quote + ws, cont = quote + (ind - base >= 4 ? ' '.repeat(base) : ws), code = false;
      for (let m; !HR.test(body) && (m = body.match(MARKER));) {
        const gap = width(m[0].match(/[ \t]*$/)[0]), w = m[0].trimEnd().length;
        code = gap >= 5;
        ind += w + (code || !gap ? 1 : gap); stack.push(ind); para = false;
        first += m[0]; cont += ' '.repeat(w + (code ? 1 : gap)); body = body.slice(m[0].length);
        if (code) break;
      }
      if (code || !body.trim()) { out.push(line); i++; continue; }
      const innerQuote = body.match(QUOTE)[0];
      if (innerQuote) { first += innerQuote; cont += innerQuote; body = body.slice(innerQuote.length); }
      base = stack[stack.length - 1] || 0;

      const qd = q + (innerQuote.match(/>/g) || []).length;
      const text = (k) => unquote(lines[k], qd);
      const copy = (to) => { while (i < to) out.push(lines[i++]); para = false; };

      const fence = body.match(FENCE);
      if (fence) {
        const shut = new RegExp('^[ \\t]*' + fence[1][0] + '{' + fence[1].length + ',}[ \\t]*$');
        let e = i + 1;
        while (e < lines.length && depthOf(lines[e]) >= qd && !shut.test(text(e))) e++;
        const closed = e < lines.length && depthOf(lines[e]) >= qd;
        const inside = lines.slice(i + 1, e).map((l) => unquote(l, qd)).join('\n');
        if (closed && target !== 'github' && fence[2].trim() === 'math' && inside.trim() && fits(inside, target)) {
          block(first, cont, inside); stats.display++; i = e + 1; para = false;
        } else copy(closed ? e + 1 : e);
        continue;
      }
      const html = body.match(RAW);
      if (html) {
        const end = html[1] ? new RegExp('</' + html[1] + '>', 'i') : /-->/;
        let e = i; while (e < lines.length && !end.test(lines[e])) e++;
        copy(Math.min(e + 1, lines.length)); continue;
      }

      /* Display math that starts its own line. */
      const rest = () => { // the text from here to the next code fence, at most 200 lines
        const ls = [body];
        for (let k = i + 1; k < lines.length && k < i + 200 && !(qd && depthOf(lines[k]) < qd) && !FENCE.test(text(k).trim()); k++) ls.push(text(k));
        return ls.join('\n');
      };
      const take = (s, end, tex) => { // s.slice(0, end) becomes a block; what follows on that line is read again as text
        block(first, cont, tex); stats.display++;
        i += (s.slice(0, end).match(/\n/g) || []).length;
        const tail = s.slice(end).split('\n')[0].trim();
        para = false;
        if (tail) lines[i] = cont + (/^(?:[-+*>]|#{1,6})(?:\s|$)/.test(tail) ? '\\' : '') + tail; else i++;
        clip = true;
      };
      if (/^\\\[/.test(body)) {
        const s = rest(), e = closeSlash(s, 2, '[', ']'), t = s.slice(2, e);
        if (e > 0 && fits(t, target) && isDisplay(t, s.slice(e + 2).split('\n')[0], '')) {
          if (target === 'latex') copy(i + s.slice(0, e).split('\n').length); else take(s, e + 2, t);
          continue;
        }
      } else if (/^\$\$(?!\$)/.test(body)) {
        const s = rest(), e = closeDollar(s, 2, '$$'), t = s.slice(2, e);
        if (e > 0 && t.trim() && s[e + 2] !== '$' && !isProse(t) && fits(t, target) && /^[ \t]*(?:\n|$)/.test(s.slice(e + 2))) {
          if (target === 'latex' || target === 'parts' || (target === 'github' && EATEN_BLOCK(t))) take(s, e + 2, t);
          else copy(i + s.slice(0, e).split('\n').length);
          continue;
        }
      } else if (ENV.test(body)) {
        const s = rest(), name = body.match(ENV)[1], re = new RegExp('\\\\(begin|end)\\{' + name.replace('*', '\\*') + '\\}', 'g');
        let level = 0, e = 0;
        for (let m; (m = re.exec(s));) if (!(level += m[1] === 'begin' ? 1 : -1)) { e = re.lastIndex; break; }
        if (e && fits(s.slice(0, e), target) && /^[ \t]*(?:\n|$)/.test(s.slice(e))) {
          if (target === 'latex') copy(i + s.slice(0, e).split('\n').length); else take(s, e, s.slice(0, e));
          continue;
        }
      } else if (body[0] === '[') { // "[ ... ]" whose backslashes were lost in copying
        const s = rest(), m = s.match(/^\[(?:[ \t]*\n((?:[ \t]*[^\s\]][^\n]*\n)+?)[ \t]*|[ \t]+(\S[^\n]*?)[ \t]+)\][ \t]*(?:\n|$)/), t = m && (m[1] || m[2]);
        if (t && COMMAND.test(t) && !/["`$]|\b[A-Za-z]:\\|\\[()\[\]]/.test(t) && fits(t, target)) { take(s, m[0].trimEnd().length, t); stats.display--; stats.repaired++; continue; }
      }

      /* Headings and table rows stay on one line. */
      const single = (k, pre, s, kind, cells) => {
        const p = convertText(s, target, kind, stats, cells);
        out.push(p ? pre + p[0].text : lines[k]);
      };
      if (/^#{1,6}(?:\s|$)/.test(body)) { single(i, first, body, 'head'); i++; para = false; continue; }
      if (body.includes('|') && i + 1 < lines.length && text(i + 1).includes('|') && DELIMITER.test(text(i + 1))) {
        const cols = columns(text(i + 1));
        single(i, first, body, 'row', columns(body) === cols); out.push(lines[i + 1]);
        for (i += 2; i < lines.length && text(i).trim() && depthOf(lines[i]) >= qd && text(i).includes('|'); i++) {
          const t = text(i); single(i, lines[i].slice(0, lines[i].length - t.length), t, 'row', columns(t) === cols);
        }
        para = false; continue;
      }

      /* A paragraph: up to a blank line or the start of another block, unless a \( or \[ is still open there. */
      const pre = [first], safe = [cont], chunk = [body];
      let k = i + 1;
      for (; k < lines.length; k++) {
        const t = text(k), b = t.trimStart(), w = width(t.slice(0, t.length - b.length));
        if (!b || depthOf(lines[k]) !== qd) break;
        const open = /\\[(\[](?:(?!\\[()\[\]])[^])*$/.test(chunk.join('\n').replace(/\\\\/g, '  '));
        if (FENCE.test(b) || (!open && (MARKER.test(b) || RAW.test(b) || /^(?:#{1,6}(?:\s|$)|\\\[|\$\$|\\begin\{|\[[ \t]|\[$)/.test(b)
          || (b.includes('|') && DELIMITER.test(text(k + 1 < lines.length ? k + 1 : k)))))) break;
        const p = lines[k].slice(0, lines[k].length - b.length);
        pre.push(p); safe.push(w - base >= 4 ? lines[k].slice(0, lines[k].length - t.length) + ' '.repeat(base) : p); chunk.push(b);
      }
      const pieces = convertText(chunk.join('\n'), target, 'para', stats);
      if (!pieces) while (i < k) out.push(lines[i++]);
      else {
        let lead = false;
        pieces.forEach((p, n) => {
          if (p.display) { block(lead ? first : safe[p.row], p.row ? safe[p.row] : cont, p.display); lead = false; return; }
          if (!p.text && n < pieces.length) { lead = !n; return; }
          let ls = p.text.split('\n');
          if (ls[ls.length - 1] === '' && n < pieces.length - 1) ls = ls.slice(0, -1);
          ls.forEach((l, j) => out.push((n && !j ? (p.rows[0] ? safe[p.rows[0]] : cont) : pre[p.rows[j]]) + l));
        });
      }
      i = k; para = !(pieces && !pieces[pieces.length - 1].text); clip = !para;
    }
    let result = out.join('\n');
    if (crlf) result = result.replace(/\n/g, '\r\n');
    return { text: result, ...stats };
  }
  function parts(markdown) {
    return pass(String(markdown).replace(/[\uE000-\uE003]/g, '').replace(/\r\n/g, '\n'), 'parts').text.split(/([\uE000\uE002][^\uE001]*\uE001)/).filter(Boolean)
      .map((s) => (/^[\uE000\uE002]/.test(s) ? { tex: s.slice(1, -1).replace(/\uE003/g, '\n'), display: s[0] === '\uE000' } : { text: s }));
  }
  const api = { convert: (markdown, target) => report(markdown, target).text, report, parts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MathFix = api;

  /* ---------------------------------------------------------------- command line: node mathfix.js github answer.md > fixed.md */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const [target, file, ...more] = process.argv.slice(2);
    if (!TARGETS.includes(target) || more.length || /^-./.test(file || '')) {
      process.stderr.write('usage: node mathfix.js github|obsidian|latex [file]\n');
      process.exitCode = 2;
    } else {
      const r = report(require('fs').readFileSync(file && file !== '-' ? file : 0, 'utf8'), target);
      process.stdout.write(r.text);
      if (r.repaired) process.stderr.write(r.repaired + ' display formula(s) had lost their backslashes and were repaired; check them\n');
    }
  }
})(typeof self !== 'undefined' ? self : this);
