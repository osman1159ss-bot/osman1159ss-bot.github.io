/* Fixes mixed Arabic/Hebrew + English text. No dependencies; works in browsers (window.Bidi) and Node (require).
 *
 *   Bidi.isolate(markdown)   adds invisible direction marks so any app with bidi support shows it correctly
 *   Bidi.terminal(text)      joins the letters and reorders them for terminals with no bidi support
 *   Bidi.strip(text)         removes the invisible marks again
 */
(function (root) {
  'use strict';
  const LRM = '\u200E', RLM = '\u200F', LRI = '\u2066', RLI = '\u2067', FSI = '\u2068', PDI = '\u2069';
  const CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
  const RTL = /[\u05D0-\u05F4\u0620-\u064A\u066E-\u06D5\u06EE\u06EF\u06FA-\u07BF\u07C0-\u08C9\uFB1D-\uFDFF\uFE70-\uFEFC]/;
  const LTR = /(?![\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC])\p{L}/u;
  const ARABIC_PUNCT = /[،؛؟۔]/;
  const strip = (s) => s.replace(CONTROLS, '');

  /* ---------------------------------------------------------------- which way does a line read? */
  const count = (s, re) => (s.match(new RegExp(re.source, 'gu')) || []).length;
  // An Arabic sentence may well open with an English name ("React Native أفضل ..."), so the first letter alone is not enough.
  function direction(s) {
    const text = strip(s).replace(/(`+).*?\1/g, ' ').replace(/\bhttps?:\/\/\S+/g, ' ');
    const words = text.split(/\s+/), r = words.filter((w) => RTL.test(w)).length, l = words.filter((w) => LTR.test(w) && !RTL.test(w)).length;
    if (!r) return RTL.test(s) && !l ? 'rtl' : 'ltr';
    const first = [...text].find((c) => RTL.test(c) || LTR.test(c));
    return RTL.test(first) || ARABIC_PUNCT.test(text) || r / (r + l) >= 0.3 ? 'rtl' : 'ltr';
  }

  /* ---------------------------------------------------------------- isolate(): for chats, GitHub, editors */
  // BARE pieces stop working as soon as something touches them (autolinks, $math$, @mentions), so marks stay away from them.
  const BARE = /^(?:https?:\/\/[^\s<>\u0600-\u06FF]+|www\.[^\s<>\u0600-\u06FF]+|\$\$[^$]+\$\$|\$(?=\S)[^$]*[^\s$]\$(?!\d)|(?<![\w.])@[A-Za-z0-9][\w-]*(?:\/[\w-]+)?|(?<!\w)#\d+\b|<\/?[A-Za-z!][^>]*>|<https?:[^>]+>|\\.)/;
  const CODE = /^(?<!`)(`+)(?!`)[^]*?[^`]\1(?!`)/;
  const LINK = /^!?\[((?:\\.|[^\[\]\\])*)\](\((?:\\.|[^()\\]|\([^()]*\))*\)|\[[^\]]*\])/;
  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '«': '»', '“': '”' };

  function tokenize(s, base) {
    const out = [];
    let i = 0;
    const at = (re) => { // lookbehind needs the real context, so match on a sticky copy
      const m = new RegExp(re.source.replace(/^\^/, ''), 'uy'); m.lastIndex = i; return m.exec(s);
    };
    while (i < s.length) {
      let m;
      if ((m = at(/^\s+/))) out.push({ t: 'space', s: m[0] });
      else if ((m = at(CODE))) out.push({ t: 'ltr', s: m[0], atom: true });
      else if ((m = at(LINK))) {
        const dir = RTL.test(m[1]) ? 'rtl' : 'ltr';
        const bang = m[0][0] === '!';
        const mixed = RTL.test(m[1]) && LTR.test(m[1]) && !bang;
        out.push({ t: mixed ? 'bare' : dir, s: (bang ? '!' : '') + '[' + (mixed ? inline(m[1], base) : m[1]) + ']' + m[2], atom: true });
      } else if ((m = at(BARE))) out.push({ t: 'bare', s: m[0], atom: true });
      else if (ARABIC_PUNCT.test(s[i])) { m = [s[i]]; out.push({ t: 'stop', s: s[i] }); }
      else {
        // One word, cut where the script changes: "الـAPI" becomes "الـ" + "API".
        let j = i, kind = null;
        while (j < s.length && !/\s/.test(s[j]) && !ARABIC_PUNCT.test(s[j])) {
          const c = String.fromCodePoint(s.codePointAt(j));
          const k = RTL.test(c) ? 'rtl' : LTR.test(c) ? 'ltr' : null;
          if (j > i && (c === '`' || c === '$' || (c === '[' && /^!?\[[^\]]*\][(\[]/.test(s.slice(j))) || c === '<')) break;
          if (k && kind && k !== kind) break;
          kind = kind || k;
          j += c.length;
        }
        let w = s.slice(i, j);
        // Opening brackets and quotes belong to the word that follows them, not to the script before.
        const open = j < s.length && !/\s/.test(s[j]) && kind ? /[(\[{"'«“]+$/.exec(w) : null;
        if (open && open.index > 0) w = w.slice(0, open.index);
        m = [w];
        out.push({ t: kind || (/\d/.test(w) ? 'num' : 'sym'), s: w });
      }
      i += m[0].length;
    }
    return out;
  }

  // Move whatever belongs to the sentence (quotes, brackets, bold markers, final punctuation) outside the isolated run.
  function wrap(run, line, open) {
    let a = '', b = '', s = run, changed = true;
    const elsewhere = (mark) => line.split(mark).length > 2;
    while (changed && s) {
      changed = false;
      let m;
      if ((m = /^(\*+|_+|~~)/.exec(s)) && m[0].length < s.length && elsewhere(m[0])) { a += m[0]; s = s.slice(m[0].length); changed = true; }
      if ((m = /(\*+|_+|~~)$/.exec(s)) && m[0].length < s.length && elsewhere(m[0])) { b = m[0] + b; s = s.slice(0, -m[0].length); changed = true; }
      if ((m = /(?:[.,!?:;…]|\s)+$/.exec(s))) { b = m[0] + b; s = s.slice(0, m.index); changed = true; }
      const c = PAIRS[s[0]], e = s[s.length - 1];
      if (c && s.length > 1 && !/^\[[^\]]*\][(\[]/.test(s)) {
        let depth = 0, close = -1;
        for (let i = 0; i < s.length; i++) {
          if (i && s[i] === c) { if (--depth === 0 || c === s[0]) { close = i; break; } } else if (s[i] === s[0]) depth++;
        }
        if (close === -1) { a += s[0]; s = s.slice(1); changed = true; }
        else if (close === s.length - 1) { a += s[0]; b = e + b; s = s.slice(1, -1); changed = true; }
      }
      const o = Object.keys(PAIRS).find((k) => PAIRS[k] === e);
      if (!changed && o && s.length > 1 && !(o === e ? s.slice(0, -1).includes(o) : count(s, { source: '\\' + o }) >= count(s, { source: '\\' + e }))) { b = e + b; s = s.slice(0, -1); changed = true; }
    }
    return s ? a + open + s + PDI + b : a + b;
  }

  function inline(s, base) {
    const foreign = base === 'rtl' ? 'ltr' : 'rtl', open = base === 'rtl' ? LRI : RLI;
    const toks = tokenize(s, base);
    // "2024-12-25" after Arabic letters is displayed as 25-12-2024 unless it is isolated.
    const isDate = (t) => base === 'rtl' && t.t === 'num' && /\d[-+/:]\d|^[-+]\d/.test(t.s);
    let out = '';
    for (let i = 0; i < toks.length;) {
      if (toks[i].t !== foreign && !isDate(toks[i])) { out += toks[i++].s; continue; }
      let end = i;
      for (let j = i + 1; j < toks.length; j++) {
        const t = toks[j].t;
        if (t === foreign || (t === 'num' && foreign === 'ltr')) end = j;
        else if (t === 'sym' && !/\s/.test(toks[j - 1].s) && end === j - 1) end = j;
        else if (t !== 'space' && t !== 'sym' && t !== 'bare') break;
      }
      const run = toks.slice(i, end + 1).map((t) => t.s).join('');
      const glued = (t) => t && t.t === 'bare' && !/^</.test(t.s);
      out += glued(toks[i - 1]) || glued(toks[end + 1]) ? run : wrap(run, s, open);
      i = end + 1;
    }
    return out;
  }

  function fixText(s, forced) {
    if (!RTL.test(s)) return s;
    const base = forced || direction(s);
    let body = inline(s, base);
    const first = [...s].find((c) => RTL.test(c) || LTR.test(c));
    if ((base === 'rtl') !== RTL.test(first) && !/^\s*</.test(s)) {
      const mark = base === 'rtl' ? RLM : LRM;
      const [lead] = /^\s*(?:[*_~]+(?![*_~\s]))?/.exec(body);
      const rest = body.slice(lead.length);
      body = BARE.test(rest) ? mark + ' ' + body : lead + mark + rest;
    }
    return body;
  }

  const PREFIX = /^(?:\s*(?:>|[-*+]\s|\d{1,9}[.)]\s|#{1,6}\s|\[[ xX]\]\s))*\s*/;
  function isolate(text, opts) {
    const forced = opts && opts.dir && opts.dir !== 'auto' ? opts.dir : null;
    let fence = null;
    // Undo the space that fixText() puts between a mark and a leading link, so running this twice changes nothing.
    return strip(text.replace(/(^|[\s>|])[\u200E\u200F] (?=[*_~]*(?:https?:|www\.|[$@#\\<]))/g, '$1')).split('\n').map((line) => {
      const f = /^\s*(?:>\s*)*(?:[-*+]\s+|\d+[.)]\s+)?(`{3,}|~{3,})(.*)$/.exec(line);
      if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null; return line; }
      if (f && !(f[1][0] === '`' && f[2].includes('`'))) { fence = f[1]; return line; }
      if (!RTL.test(line) || /^\s*\[[^\]]+\]:\s/.test(line)) return line;
      const [prefix] = PREFIX.exec(line);
      const body = line.slice(prefix.length);
      if (/^\|/.test(body)) {
        return prefix + body.split(/((?<!\\)\|)/).map((c) => {
          const [, a, mid, b] = /^(\s*)([^]*?)(\s*)$/.exec(c);
          return a + fixText(mid, forced) + b;
        }).join('');
      }
      return prefix + fixText(body, forced);
    }).join('\n');
  }

  /* ---------------------------------------------------------------- Unicode Bidirectional Algorithm (UAX #9)
   * Everything except the deprecated explicit embeddings/overrides (LRE, RLE, LRO, RLO, PDF), which strip() removes first. */
  function bidiClass(c) {
    const p = c.codePointAt(0);
    if (p === 0x200E) return 'L';
    if (p === 0x200F) return 'R';
    if (p === 0x061C) return 'AL';
    if (p === 0x2066) return 'LRI';
    if (p === 0x2067) return 'RLI';
    if (p === 0x2068) return 'FSI';
    if (p === 0x2069) return 'PDI';
    if ((p >= 0x30 && p <= 0x39) || (p >= 0x6F0 && p <= 0x6F9) || p === 0xB2 || p === 0xB3 || p === 0xB9) return 'EN';
    if ((p >= 0x600 && p <= 0x605) || (p >= 0x660 && p <= 0x669) || p === 0x66B || p === 0x66C || p === 0x6DD || p === 0x890 || p === 0x891 || p === 0x8E2) return 'AN';
    if (c === '+' || c === '-' || p === 0x2212) return 'ES';
    if (p === 0x609 || p === 0x60A || p === 0x66A || /[#%°±‰‱]|(?!\u060B)\p{Sc}/u.test(c)) return 'ET';
    if (/[,./:\u00A0\u060C\u202F\u2044]/.test(c)) return 'CS';
    if (c === '\n' || c === '\r' || p === 0x2029 || p === 0x85) return 'B';
    if (c === '\t' || p === 0x0B || p === 0x1F) return 'S';
    if (/[\p{Mn}\p{Me}]/u.test(c)) return 'NSM';
    if (/\s/.test(c) && p !== 0xFEFF) return 'WS';
    if (/[\p{Cc}\p{Cf}]/u.test(c)) return 'BN';
    if ((p >= 0x590 && p <= 0x5FF) || (p >= 0x7C0 && p <= 0x85F) || (p >= 0xFB1D && p <= 0xFB4F && p !== 0xFB29)) return /[\p{L}\p{Nd}\p{Po}\p{Pd}]/u.test(c) && !/[\u07F6-\u07F9]/.test(c) ? 'R' : 'ON';
    if ((p >= 0x608 && p <= 0x7BF) || (p >= 0x860 && p <= 0x8FF) || (p >= 0xFB50 && p <= 0xFDFF) || (p >= 0xFE70 && p <= 0xFEFE)) return /[\u060E\u060F\u06DE\u06E9\uFD3E\uFD3F]/.test(c) || (p >= 0xFD40 && p <= 0xFD4F) || p === 0xFDCF || p >= 0xFDFD && p <= 0xFDFF ? 'ON' : 'AL';
    if (/[\p{L}\p{Mc}\p{Nd}\p{Nl}]/u.test(c)) return 'L';
    return 'ON';
  }
  const BRACKETS = { '(': ')', '[': ']', '{': '}', '⟨': '⟩', '⟦': '⟧', '⟪': '⟫', '「': '」', '『': '』', '【': '】' };
  const MIRROR = Object.assign({ '<': '>', '«': '»', '‹': '›', '≤': '≥' }, BRACKETS);
  for (const k of Object.keys(MIRROR)) MIRROR[MIRROR[k]] = k;

  function levels(chars, base) {
    const orig = chars.map(bidiClass), n = chars.length, level = new Array(n).fill(0);
    const isOpen = (t) => t === 'LRI' || t === 'RLI' || t === 'FSI';
    const matchPDI = new Map(), stack = [];
    orig.forEach((t, i) => { if (isOpen(t)) stack.push(i); else if (t === 'PDI' && stack.length) matchPDI.set(stack.pop(), i); });
    const auto = (from, to) => {
      for (let i = from; i < to; i++) {
        if (isOpen(orig[i])) { if (!matchPDI.has(i)) return 0; i = matchPDI.get(i); }
        else if (orig[i] === 'L') return 0;
        else if (orig[i] === 'R' || orig[i] === 'AL') return 1;
      }
      return 0;
    };
    const para = base === 'rtl' ? 1 : base === 'ltr' ? 0 : auto(0, n);

    (function resolve(from, to, lv) {
      const idx = [], inner = [];
      for (let i = from; i < to; i++) {
        level[i] = lv;
        if (orig[i] === 'BN') { if (i) level[i] = -1; continue; }
        idx.push(i);
        if (isOpen(orig[i])) {
          const e = matchPDI.has(i) ? matchPDI.get(i) : to;
          const rtl = orig[i] === 'RLI' || (orig[i] === 'FSI' && auto(i + 1, e) === 1);
          inner.push([i + 1, e, rtl ? (lv + 1) | 1 : (lv + 2) & ~1]);
          i = e - 1;
        }
      }
      const e = lv & 1 ? 'R' : 'L', len = idx.length;
      const src = idx.map((i) => (isOpen(orig[i]) || orig[i] === 'PDI' ? 'ON' : orig[i])), t = src.slice();
      const iso = idx.map((i) => isOpen(orig[i]) || orig[i] === 'PDI');
      // W1-W7
      for (let i = 0; i < len; i++) if (t[i] === 'NSM') t[i] = i ? t[i - 1] : e;
      for (let i = 0, s = e; i < len; i++) { if (/^(R|L|AL)$/.test(t[i])) s = t[i]; else if (t[i] === 'EN' && s === 'AL') t[i] = 'AN'; }
      for (let i = 0; i < len; i++) if (t[i] === 'AL') t[i] = 'R';
      for (let i = 1; i < len - 1; i++) {
        if (t[i] === 'ES' && t[i - 1] === 'EN' && t[i + 1] === 'EN') t[i] = 'EN';
        else if (t[i] === 'CS' && t[i - 1] === t[i + 1] && /^[EA]N$/.test(t[i - 1])) t[i] = t[i - 1];
      }
      for (let i = 0; i < len; i++) if (t[i] === 'ET') {
        let j = i; while (t[j] === 'ET') j++;
        if ((i && t[i - 1] === 'EN') || t[j] === 'EN') t.fill('EN', i, j);
        i = j - 1;
      }
      for (let i = 0; i < len; i++) if (/^(ES|ET|CS)$/.test(t[i])) t[i] = 'ON';
      for (let i = 0, s = e; i < len; i++) { if (t[i] === 'R' || t[i] === 'L') s = t[i]; else if (t[i] === 'EN' && s === 'L') t[i] = 'L'; }
      // N0: paired brackets
      const strong = (x) => (x === 'L' ? 'L' : x === 'R' || x === 'EN' || x === 'AN' ? 'R' : null);
      const pairs = [], open = [];
      for (let i = 0; i < len; i++) if (t[i] === 'ON' && !iso[i]) {
        const c = chars[idx[i]];
        if (BRACKETS[c]) { if (open.length === 63) break; open.push([BRACKETS[c], i]); }
        else for (let k = open.length - 1; k >= 0; k--) if (open[k][0] === c) { pairs.push([open[k][1], i]); open.length = k; break; }
      }
      pairs.sort((a, b) => a[0] - b[0]);
      for (const [a, b] of pairs) {
        let same = false, other = false, set = null;
        for (let i = a + 1; i < b; i++) { const s = strong(t[i]); if (s === e) same = true; else if (s) other = true; }
        if (same) set = e;
        else if (other) { let s = e; for (let i = a - 1; i >= 0; i--) if (strong(t[i])) { s = strong(t[i]); break; } set = s; }
        if (set) for (const p of [a, b]) { t[p] = set; for (let k = p + 1; k < len && src[k] === 'NSM'; k++) t[k] = set; }
      }
      // N1, N2, I1, I2
      for (let i = 0; i < len; i++) if (!strong(t[i])) {
        let j = i; while (j < len && !strong(t[j])) j++;
        const l = i ? strong(t[i - 1]) : e, r = j < len ? strong(t[j]) : e;
        t.fill(l === r ? l : e, i, j); i = j - 1;
      }
      idx.forEach((p, i) => { level[p] = lv + (lv & 1 ? (t[i] === 'R' ? 0 : 1) : t[i] === 'R' ? 1 : t[i] === 'L' ? 0 : 2); });
      inner.forEach((a) => resolve(...a));
    })(0, n, para);

    for (let i = 0; i < n; i++) if (level[i] === -1) level[i] = level[i - 1];
    trailing(orig, level, para);
    return { level, para, orig };
  }
  // L1: separators, and blanks before them or at the end of a line, go back to the paragraph level.
  function trailing(orig, level, para) {
    let reset = true;
    for (let i = orig.length - 1; i >= 0; i--) {
      if (orig[i] === 'S' || orig[i] === 'B') { level[i] = para; reset = true; }
      else if (/^(WS|LRI|RLI|FSI|PDI|BN)$/.test(orig[i])) { if (reset) level[i] = para; }
      else reset = false;
    }
  }

  /* ---------------------------------------------------------------- Arabic letter joining */
  // Presentation forms sit in Unicode as isolated, final, initial, medial, so the table can be read off NFKC.
  const FORMS = new Map(), LAM_ALEF = new Map();
  for (const [a, b] of [[0xFB50, 0xFBFF], [0xFE80, 0xFEF4]]) {
    for (let p = a; p <= b;) {
      const k = String.fromCharCode(p).normalize('NFKC');
      let q = p + 1; while (q <= b && String.fromCharCode(q).normalize('NFKC') === k) q++;
      if (k.length === 1 && k !== String.fromCharCode(p)) FORMS.set(k, [p, p + 1, p + 2, p + 3].slice(0, q - p));
      p = q;
    }
  }
  FORMS.set('\u0649', [0xFEEF, 0xFEF0, 0xFBE8, 0xFBE9]); // alef maksura: its four forms are split over two blocks
  for (let p = 0xFEF5; p <= 0xFEFB; p += 2) LAM_ALEF.set(String.fromCharCode(p).normalize('NFKC')[1], p);

  function shape(text) {
    const c = [...text], out = c.slice();
    const transparent = (x) => /[\p{Mn}\p{Me}]/u.test(x) || CONTROLS_ONE.test(x);
    const near = (i, d) => { do i += d; while (i >= 0 && i < c.length && transparent(c[i])); return i; };
    const causes = (x) => x === '\u0640' || x === '\u200D';
    const joinsNext = (x) => x !== undefined && (causes(x) || (FORMS.has(x) && FORMS.get(x).length === 4));
    const joinsPrev = (x) => x !== undefined && (causes(x) || (FORMS.has(x) && FORMS.get(x).length >= 2));
    for (let i = 0; i < c.length; i++) {
      const f = FORMS.get(c[i]);
      if (!f) continue;
      const nx = near(i, 1), prev = joinsPrev(c[i]) && joinsNext(c[near(i, -1)]);
      if (c[i] === '\u0644' && LAM_ALEF.has(c[nx])) {
        out[i] = String.fromCharCode(LAM_ALEF.get(c[nx]) + (prev ? 1 : 0));
        out[nx] = ''; i = nx; continue;
      }
      const next = joinsNext(c[i]) && joinsPrev(c[nx]);
      out[i] = String.fromCharCode(f[next ? (prev ? 3 : 2) : prev ? 1 : 0]);
    }
    return out.join('').replace(/[\u200C\u200D](?=[\u0600-\u06FF\uFB50-\uFEFC\s]|$)/g, '');
  }
  const CONTROLS_ONE = new RegExp(CONTROLS.source);

  /* ---------------------------------------------------------------- terminal(): visual order */
  const ANSI = /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001B]*(?:\u0007|\u001B\\))/g;
  const cellWidth = (g) => (/^(?:\p{Mn}|\p{Me}|\p{Cf})+$/u.test(g) ? 0 : /\p{Emoji_Presentation}|\uFE0F|[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60]/u.test(g) ? 2 : 1);

  function visualLine(line, opts) {
    if (!RTL.test(line)) return [line];
    const base = opts.dir && opts.dir !== 'auto' ? opts.dir : direction(line);
    const marked = inline(strip(line.replace(ANSI, '')), base);
    const chars = [...shape(marked)];
    const { level, para, orig } = levels(chars, base);
    // Clusters keep vowel marks and emoji sequences attached to their letter when the order is reversed.
    const cells = [];
    for (let i = 0; i < chars.length; i++) {
      const last = cells[cells.length - 1];
      if (last && (/[\p{Mn}\p{Me}\uFE0F\u200D]/u.test(chars[i]) || last.s.endsWith('\u200D'))) last.s += chars[i];
      else cells.push({ s: chars[i], l: level[i], t: orig[i] });
    }
    const visible = cells.filter((c) => !CONTROLS_ONE.test(c.s));
    const rows = [];
    let row = [], w = 0;
    for (const c of visible) {
      const cw = cellWidth(c.s);
      if (opts.width && w + cw > opts.width && c.t !== 'WS') {
        let cut = row.length;
        while (cut > 0 && row[cut - 1].t !== 'WS') cut--;
        const rest = cut > 0 ? row.splice(cut) : [];
        rows.push(row); row = rest; w = rest.reduce((a, x) => a + cellWidth(x.s), 0);
      }
      row.push(c); w += cw;
    }
    rows.push(row);
    return rows.map((r) => {
      if (opts.width) while (r.length && r[r.length - 1].t === 'WS') r.pop();
      const lv = r.map((c) => c.l);
      trailing(r.map((c) => c.t), lv, para);
      const seq = r.map((c, i) => ({ s: lv[i] & 1 && MIRROR[c.s] ? MIRROR[c.s] : c.s, l: lv[i] }));
      for (let k = Math.max(0, ...lv); k > 0; k--) {
        for (let i = 0; i < seq.length; i++) if (seq[i].l >= k) {
          let j = i; while (j < seq.length && seq[j].l >= k) j++;
          seq.splice(i, j - i, ...seq.slice(i, j).reverse()); i = j;
        }
      }
      const s = seq.map((c) => c.s).join('');
      const pad = opts.width && para === 1 ? opts.width - r.reduce((a, c) => a + cellWidth(c.s), 0) : 0;
      return ' '.repeat(Math.max(0, pad)) + s;
    });
  }
  const terminal = (text, opts) => text.split(/\r?\n/).map((l) => visualLine(l, opts || {}).join('\n')).join('\n');

  const api = { isolate, terminal, strip, direction, shape, levels, bidiClass };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Bidi = api;

  /* ---------------------------------------------------------------- command line: cat file | node bidi.js terminal --width 80 */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const fs = require('fs'), args = process.argv.slice(2), cmd = args.shift();
    const opts = {};
    let file = 0, ok = ['isolate', 'terminal', 'strip'].includes(cmd);
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--width') { opts.width = Number(args[++i]); ok = ok && opts.width > 0; }
      else if (args[i] === '--dir') { opts.dir = args[++i]; ok = ok && ['rtl', 'ltr', 'auto'].includes(opts.dir); }
      else if (args[i][0] === '-') ok = false;
      else file = args[i];
    }
    if (!ok) {
      process.stderr.write('usage: node bidi.js isolate|terminal|strip [--dir rtl|ltr|auto] [--width N] [file]\n');
      process.exitCode = 2;
    } else process.stdout.write(api[cmd](fs.readFileSync(file, 'utf8'), opts));
  }
})(typeof self !== 'undefined' ? self : this);
