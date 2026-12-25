/* Arabic search and slugs. No dependencies; works in browsers (window.ArSearch) and Node (require).
 *
 *   ArSearch.normalize('أَحْمَد')            'احمد', a key for comparing, not for showing
 *   ArSearch.find(text, query)             [[start, end], ...] in the original text, for highlighting
 *   ArSearch.search(items, query, {key})   [{item, score, ranges}, ...], best first; key is a property name or a function
 *   ArSearch.slug(title, {latin: true})    readable URL part
 *   ArSearch.sqlExpression('title', 'postgres' | 'sqlite')   the same folding inside a query
 *
 * A standalone ء is kept: dropping it would make ماء equal ما. Searching شي still finds شيء, as the start of the word.
 */
(function (root) {
  'use strict';
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const ch = String.fromCharCode;

  /* ---------------------------------------------------------------- what each character becomes in the key */
  const FOLDS = 'أا إا آا ٱا ىي یي کك ؤو ئي ةه \u06C0ه \u06D5ه \u06C2\u06C1 \u06D3\u06D2'.split(' ').concat(range(0, 9).flatMap((d) => [ch(0x660 + d) + d, ch(0x6F0 + d) + d]));
  const FROM = FOLDS.map((p) => p[0]).join(''), TO = FOLDS.map((p) => p[1]).join('');
  const MARKS = [[0x610, 0x61A], [0x64B, 0x65F], [0x670, 0x670], [0x6D6, 0x6DC], [0x6DF, 0x6E8], [0x6EA, 0x6ED], [0x897, 0x89F], [0x8CA, 0x8FF], [0xFE00, 0xFE0F]].flatMap((r) => range(...r));
  const INVISIBLE = [0xAD, 0x61C, 0x640, ...range(0x200B, 0x200F), ...range(0x202A, 0x202E), ...range(0x2060, 0x206F), 0xFEFF];
  // ۝ ۞ ۩ stand between words, so they part words the way a space does.
  const SPACES = [9, 10, 11, 12, 13, 32, 0xA0, 0x1680, ...range(0x2000, 0x200A), 0x2028, 0x2029, 0x202F, 0x205F, 0x3000, 0x6DD, 0x6DE, 0x6E9];

  // string = replacement, null = a mark that belongs to the letter before it, undefined = see scan()
  const TABLE = new Array(0x10000);
  for (const c of range(0x600, 0x6FF)) TABLE[c] = ch(c);
  for (const c of MARKS) TABLE[c] = null;
  for (const c of INVISIBLE) TABLE[c] = '';
  for (const c of SPACES) TABLE[c] = ' ';
  [...FROM].forEach((c, i) => (TABLE[c.charCodeAt(0)] = TO[i]));
  for (const c of [...range(0xFB50, 0xFDFF), ...range(0xFE70, 0xFEFC)]) {
    const s = ch(c).normalize('NFKC');
    if (s === ch(c)) continue;
    // A mark on its own is encoded as space or tatweel + mark. The space is only a carrier.
    TABLE[c] = /^[ \u0640]\p{M}/u.test(s) ? null : [...s].map((x) => TABLE[x.charCodeAt(0)]).join('');
  }

  // Marks listed in TABLE are left to it.
  const CLUSTER = /\P{M}(?:(?![\u0600-\u06FF\u0897-\u089F\u08CA-\u08FF\uFE00-\uFE0F])\p{M})*|(?:(?![\u0600-\u06FF\u0897-\u089F\u08CA-\u08FF\uFE00-\uFE0F])\p{M})+/uy;
  const LOOSE = /^(?:[\u0300-\u036F]|(?=\p{M})[\u{10EC0}-\u{10EFF}])+$/u;
  const bare = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');

  /* Builds the key. With `map`, at[k] is the piece of source text behind key unit k, and from/to are the pieces' offsets. */
  function scan(text, map) {
    let key = '', space = false;
    const at = [], from = [], to = [];
    const add = (s, i, j) => {
      if (map) { from.push(i); to.push(j); }
      for (let k = 0; k < s.length; k++) {
        if (s[k] === ' ') { space = true; continue; }
        if (space && key) { key += ' '; if (map) at.push(from.length - 1); }
        space = false; key += s[k];
        if (map) at.push(from.length - 1);
      }
    };
    for (let i = 0; i < text.length;) {
      const c = text.charCodeAt(i), t = TABLE[c];
      if (t === null) { i++; if (map && !space && to.length) to[to.length - 1] = i; }
      else if (t === ' ') { i++; space = true; }
      else if (t !== undefined) { if (t) add(t, i, i + 1); i++; }
      else if (c < 0x80 && !(text.charCodeAt(i + 1) > 0x2FF)) { add(text[i].toLowerCase(), i, i + 1); i++; }
      else {
        CLUSTER.lastIndex = i;
        const s = CLUSTER.exec(text)[0], j = i + s.length;
        if (LOOSE.test(s)) { if (map && !space && to.length) to[to.length - 1] = j; }
        else add((/^\p{Script=Latin}/u.test(s.normalize('NFD')) ? bare(s) : s.normalize('NFC')).toLowerCase(), i, j);
        i = j;
      }
    }
    return { key, at, from, to };
  }
  const normalize = (text) => scan(String(text)).key;

  /* ---------------------------------------------------------------- find() */
  /* Matches do not overlap; the leftmost wins. A match that starts or ends inside a one-character ligature (ﻻ) covers all of it. */
  function find(text, query) {
    const q = normalize(query), out = [];
    if (!q) return out;
    const m = scan(String(text), true);
    for (let p = m.key.indexOf(q), last = 0; p !== -1;) {
      const r = span(m, p, q.length), ok = r[0] >= last;
      if (ok) { out.push(r); last = r[1]; }
      p = m.key.indexOf(q, p + (ok ? q.length : 1));
    }
    return out;
  }
  const span = (m, p, len) => [m.from[m.at[p]], m.to[m.at[p + len - 1]]];

  /* ---------------------------------------------------------------- search() */
  const WORD = /[\p{L}\p{M}\p{N}]/u;
  const THE = /^(?:[وف]?[بك]?ال|[وف]?لل)$/, SINGLE = /^[وف]?[بكل]?$/, LEADING_THE = /^(?:[وف]?[بك]?ال|[وف]?لل)(?=.{3})/;

  // 3 = whole word, 2 = start of a word, 1 = inside. "و" in front of a two-letter word is more often a different word (ورد, رد).
  function rank(key, p, len) {
    let s = p;
    while (s && WORD.test(key[s - 1])) s--;
    const pre = key.slice(s, p);
    if (pre && !THE.test(pre) && !(len > 2 && SINGLE.test(pre))) return 1;
    return p + len < key.length && WORD.test(key[p + len]) ? 2 : 3;
  }
  function hits(key, word) {
    const list = [];
    let best = 0;
    for (let p = key.indexOf(word); p !== -1; p = key.indexOf(word, p + 1)) { best = Math.max(best, rank(key, p, word.length)); list.push([p, word.length]); }
    // المدرسة also finds مدرسة and للمدرسة, but only as a whole word, or الوان would find every وان.
    const stem = word.replace(LEADING_THE, '');
    if (stem !== word) for (let p = key.indexOf(stem); p !== -1; p = key.indexOf(stem, p + 1)) {
      if (rank(key, p, stem.length) === 3) { best = Math.max(best, 2); list.push([p, stem.length]); }
    }
    return { best, list };
  }
  /* Items that contain every word of the query. An empty query returns every item with score 0. */
  function search(items, query, opts) {
    const k = opts && opts.key, read = typeof k === 'function' ? k : k === undefined ? (x) => x : (x) => x[k];
    const words = [...new Set(normalize(query).split(/[\s،؛؟«»"“”,;:!?()[\]]+/).filter(Boolean))];
    const out = [];
    for (const item of items) {
      const raw = read(item), text = raw === undefined || raw === null ? '' : String(raw);
      const key = words.length ? normalize(text) : '', found = [];
      if (!words.every((w) => { const h = hits(key, w); found.push(h); return h.best; })) continue;
      const m = found.length ? scan(text, true) : null, ranges = [];
      for (const [a, b] of found.flatMap((h) => h.list).map(([p, len]) => span(m, p, len)).sort((x, y) => x[0] - y[0])) {
        const last = ranges[ranges.length - 1];
        if (last && a < last[1]) last[1] = Math.max(last[1], b); else ranges.push([a, b]);
      }
      out.push({ item, score: found.reduce((s, h) => s + h.best, 0), ranges });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /* ---------------------------------------------------------------- slug() */
  // One fixed spelling per letter and no short vowels, so مدرسة gives mdrsa. Letters outside this list and outside a-z become u + their hex code.
  const LATIN = {};
  ('ا a,أ a,إ i,آ a,ٱ a,ء ,ؤ w,ئ y,ب b,ت t,ث th,ج j,ح h,خ kh,د d,ذ dh,ر r,ز z,س s,ش sh,ص s,ض d,ط t,ظ z,ع a,غ gh,ف f,ق q,ك k,ک k,ل l,م m,ن n,ه h,ة a,\u06C0 h,و w,ي y,ی y,ى a,'
    + 'پ p,چ ch,ژ zh,گ g,ß ss,æ ae,œ oe,ø o,đ d,ð d,ł l,þ th,ı i').split(',').forEach((x) => { const [a, b] = x.split(' '); LATIN[a] = b; });
  const hex = (c) => 'u' + c.codePointAt(0).toString(16);

  function slug(text, opts) {
    const at = (c) => TABLE[c.charCodeAt(0)];
    const s = String(text).replace(/[\uFB50-\uFDFF\uFE70-\uFEFC]/g, (c) => (at(c) === null ? '' : c.normalize('NFKC'))).normalize('NFC')
      .replace(/[\u00AD-\uFEFF]/g, (c) => (at(c) === undefined || /[^0-9 ]/.test(at(c) || '') ? c : at(c) || ''))
      .replace(/['’]/g, '').replace(/\p{Script=Latin}\p{M}*/gu, bare).toLowerCase();
    const words = s.match(/[\p{L}\p{N}][\p{L}\p{N}\p{Mn}\p{Mc}]*/gu) || [];
    if (!(opts && opts.latin)) return words.join('-');
    const ascii = (w) => [...w].map((c) => (/[a-z0-9]/.test(c) ? c : c in LATIN ? LATIN[c] : hex(c))).join('');
    return words.map(ascii).filter(Boolean).join('-') || words.map((w) => [...w].map(hex).join('')).join('-');
  }

  /* ---------------------------------------------------------------- sqlExpression() */
  /* Equals normalize() for Arabic and Persian letters, marks, digits, spaces and a-z. Joined-letter forms (ﻻ) and accented Latin are left as they are. */
  function sqlExpression(column, dialect) {
    if (typeof column !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?$/.test(column)) throw new Error('column must be a plain name such as title or posts.title');
    const spaces = SPACES.filter((c) => c !== 32), drop = [...MARKS, ...INVISIBLE];
    if (dialect === 'postgres') {
      const esc = (list) => list.map((c) => '\\u' + c.toString(16).padStart(4, '0')).join('');
      return `btrim(regexp_replace(translate(lower(${column}), E'${FROM}${esc(spaces)}${esc(drop)}', '${TO}${' '.repeat(spaces.length)}'), ' +', ' ', 'g'))`;
    }
    if (dialect !== 'sqlite') throw new Error('dialect must be postgres or sqlite');
    const pairs = [...[...FROM].map((c, i) => [`'${c}'`, `'${TO[i]}'`]), ...spaces.map((c) => [`char(${c})`, "' '"]), ...drop.map((c) => [`char(${c})`, "''"]),
      ["' '", "' '||char(1)"], ["char(1)||' '", "''"], ['char(1)', "''"]];
    // Before 3.46 SQLite's parser gives up at about 30 nested calls, so the calls are chained in steps of 20.
    const steps = [];
    for (let i = 0; i < pairs.length; i += 20) {
      const n = steps.length, part = pairs.slice(i, i + 20);
      steps.push(`ar${n}(v) AS (SELECT ${'replace('.repeat(part.length)}${n ? 'v' : `lower(${column})`}${part.map(([a, b]) => `,${a},${b})`).join('')}${n ? ` FROM ar${n - 1}` : ''})`);
    }
    return `(WITH ${steps.join(', ')} SELECT trim(v) FROM ar${steps.length - 1})`;
  }

  const api = { normalize, find, search, slug, sqlExpression };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ArSearch = api;

  /* ---------------------------------------------------------------- command line: node arsearch.js "احمد" file.txt */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const args = process.argv.slice(2), latin = args.includes('--latin'), isSlug = args[0] === '--slug';
    const rest = args.filter((a) => a !== '--slug' && a !== '--latin');
    const ok = isSlug ? rest.length === 1 : !latin && (rest.length === 1 || rest.length === 2) && rest[0][0] !== '-' && normalize(rest[0]);
    if (!ok) {
      process.stderr.write('usage: node arsearch.js "words" [file]\n       node arsearch.js --slug "title" [--latin]\n');
      process.exitCode = 2;
    } else if (isSlug) process.stdout.write(slug(rest[0], { latin }) + '\n');
    else {
      let text;
      try { text = require('fs').readFileSync(rest[1] === undefined ? 0 : rest[1], 'utf8'); }
      catch (e) { process.stderr.write(e.message + '\n'); process.exitCode = 2; return; }
      const lines = text.split(/\r?\n/).flatMap((l, i) => (find(l, rest[0]).length ? [`${i + 1}:${l}\n`] : []));
      process.stdout.on('error', (e) => { if (e.code !== 'EPIPE') throw e; }); // "| head" closes the pipe early
      process.stdout.write(lines.join(''));
      if (!lines.length) process.exitCode = 1;
    }
  }
})(typeof self !== 'undefined' ? self : this);
