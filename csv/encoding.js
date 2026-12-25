/* Finds out how a text file is encoded, undoes Arabic garbage like "Ø§Ù„Ø³Ù„Ø§Ù…", and saves CSV that Excel opens correctly.
 * No dependencies; works in browsers (window.Encoding) and Node (require).
 *
 *   Encoding.detect(bytes)       { encoding, confidence }
 *   Encoding.decode(bytes, enc)  text
 *   Encoding.repair(text)        text with the garbage undone; anything already right is left alone
 *   Encoding.inspect(text)       { text, fixed, lost, kinds }: the same, plus what was done
 *   Encoding.forExcel(text)      UTF-8 bytes with exactly one BOM
 */
(function (root) {
  'use strict';
  const LOST = '\uFFFD';
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const table = (enc) => { const d = new TextDecoder(enc); return range(0, 255).map((b) => (b < 128 ? String.fromCharCode(b) : d.decode(Uint8Array.of(b)))); };
  const CP1252 = table('windows-1252'), CP1256 = table('windows-1256'), ISO6 = table('iso-8859-6');
  const reverse = (t) => new Map(t.map((c, b) => [c, b]).slice(128));
  // Bytes 80-9F come out as symbols in windows-1252 and as invisible control characters in latin1. Files in the wild have both.
  const FROM1252 = new Map([...range(0x80, 0x9F).map((b) => [String.fromCharCode(b), b]), ...reverse(CP1252)]), FROM1256 = reverse(CP1256);

  /* ---------------------------------------------------------------- does this read like Arabic? */
  // The 520 commonest letter pairs of Arabic, Persian and Urdu: first letter, then the letters that often follow it. They cover 95% of the pairs in Arabic and Persian text, 89% in Urdu.
  const PAIRS = new Set('النريمتسدبزوئعءهفقحشكجصخطضةثہگپذ منايروعلتسدحهةكجشقبثمصخزطؤف لاميىتكأعولهسحبقندفةجشرإذصخطغثآزےہ رايودةبكهتسفمجنقضحشىہئگعزأےخ فيراتقةسعلوهضكىن يناةردكمںلوسهتقعشبفزيجحخضہثگطصءئ وارلندميقسبجعتزفهںكشحضأصطہئگ بايهرعولدنتةحقھسكشمطبأخز علادنمريبةتوضهقش نايدهتوسمےفظكگشجةبہقنعصطحزر ستايلرموبےنكعهطةفج دايروهمةنلستدعفخثگقك هامذوريندلست كايرنوهلےمتسثہبةشھز أنوميسحخكعربلصجفشقت تايورمهحعقنبلخفكصشجھسدىتطےغأ قاديورتلبةطعصهم جاموديلنرهبزتسعة حاديتمرقلسكوبةصف ذايهلك إلنذسي زيامنورده خوالرتيصدطب شرايتدهكمونخعب ئيےلم ہےيوام گرياوهف صلاوريدحفبةن ضايروعل طرالويبةنقفع پراينسو غيار آنخم ثلاريم ھيا ظرامهي چيهنا'.split(' ').flatMap((g) => [...g.slice(1)].map((c) => g[0] + c)));
  const MARK = /[\u0640\u064B-\u0652\u200C]/g;
  function wordScore(w) {
    const s = w.replace(MARK, '').replace(/ک/g, 'ك');
    let n = /^[\u064B-\u0652]/.test(w) ? -3 : /^ال../.test(s) ? 4 : 0;
    for (let i = 1; i < s.length; i++) n += PAIRS.has(s[i - 1] + s[i]) ? 1 : -2;
    return n;
  }

  /* ---------------------------------------------------------------- one byte per letter: windows-1256 shown as windows-1252, "ÇáÓáÇã" */
  function single(to) {
    const map = new Map();
    for (const [c, b] of FROM1252) if (/^[\u0621-\u06D2\u200C]$/.test(to[b])) map.set(c, to[b]);
    const cls = [...map.keys()].join('');
    return { map, run: new RegExp('[' + cls + LOST + ']+', 'g') };
  }
  const S1256 = single(CP1256), S6 = single(ISO6);
  const isLetter = (c) => c !== undefined && /\p{L}/u.test(c), isUpper = (c) => c !== undefined && /\p{Lu}/u.test(c);
  // Only words made entirely of such letters count: "café", "Größe" and "Øystein" have plain Latin letters next to theirs.
  function words({ map, run }, s) {
    return [...s.matchAll(run)].filter((m) => m[0] !== LOST).map((m) => {
      const end = m.index + m[0].length, before = isLetter(s[m.index - 1]), after = isLetter(s[end]);
      return { at: m.index, end, raw: m[0], out: m[0].replace(/[^]/g, (c) => map.get(c) || c), before, after, next: s[end] };
    });
  }
  // A small letter followed by a capital ("ãÍãÏ") is everywhere in this garbage and next to never in real words.
  const MIXED = /[\u00DF-\u00FF][\u00C0-\u00DE]/;
  function evidence(list) {
    const whole = new Map(), glued = new Set();
    for (const w of list) if (w.before || w.after) glued.add(w.raw); else if (w.out.length > 1) whole.set(w.out, w.raw);
    let n = -1 - 2 * glued.size;
    for (const out of whole.keys()) n += wordScore(out);
    return n + ([...whole.values()].some((raw) => MIXED.test(raw)) ? 2 : 0);
  }
  const ENOUGH = 3;

  function fixSingle(cells) {
    const found = cells.map((s) => (/[\u0080-\uFFFF]/.test(s) ? words(S1256, s) : []));
    const strong = found.map((l) => l.length > 0 && evidence(l) >= ENOUGH);
    if (!strong.includes(true) && evidence(found.flat()) < ENOUGH) return cells;
    return cells.map((s, i) => {
      let out = '', at = 0;
      for (const w of found[i]) {
        const glued = w.before || w.after;
        const ok = strong[i]
          ? !glued || w.out.length > 1 || (!w.before && /[\u00DF-\u00FF]/.test(w.raw) && /[A-Z]/.test(w.next)) // "æAPI" is وAPI, "École" is a word
          // Vowel marks are ruled out because "åäö" and "æøå" would pass as هنِ and وّه.
          : !glued && (w.raw === 'ã' || (w.out.length > 2 && MIXED.test(w.raw)) || (w.out.length > 1 && !/[\u064B-\u0652]/.test(w.out) && wordScore(w.out) > 0));
        out += s.slice(at, w.at) + (ok ? w.out : w.raw); at = w.end;
      }
      out += s.slice(at);
      // The Arabic comma, question mark and semicolon show up as ¡ ¿ º. Spanish puts the first two before a word, never after it. ý and þ are invisible direction marks.
      return strong[i] ? out.replace(/[¡¿](?!\p{L})|(?<=[\u0621-\u06D2])[¡¿º]|(?<!\p{L})[ýþ](?!\p{L})/gu, (c) => CP1256[FROM1252.get(c)]) : out;
    });
  }

  /* ---------------------------------------------------------------- UTF-8 shown one byte at a time: "Ø§Ù„Ø³Ù„Ø§Ù…" or "ط§ظ„ط³ظ„ط§ظ…" */
  const ARABIC = /^[\u060C\u061B\u061F\u06D4\u0621-\u063A\u0640-\u065F\u0660-\u06D3\u06F0-\u06F9]$/;
  // Marks that real text puts right after a letter: Ä“ É» Ø² Å… They prove nothing.
  const NATURAL = /^[“”‘’–—…•«»·\u00A0®™°²³¹©ª،؛؟]*$/;
  function multi(from, leads) {
    const cls = (a, b) => '[' + [...from].filter(([, v]) => v >= a && v <= b && (v < 0xC0 || leads(v))).map(([c]) => c).join('') + ']';
    const C = cls(0x80, 0xBF), A = cls(0xD8, 0xDB), wide = from === FROM1252;
    const seq = cls(0xC2, 0xDF) + C + '|' + cls(0xE1, 0xEF) + C + '{2}|' + cls(0xF0, 0xF4) + C + '{3}';
    // ف is D9 81, and 81 does not exist in windows-1252: many programs replace it with U+FFFD or "?", or drop it.
    const gone = wide ? A + '[' + LOST + '?]?|' + cls(0xE2, 0xE2) + '€' + LOST : A + LOST;
    return { from, wide, run: new RegExp('(?:' + seq + '|' + gone + ')+', 'g'), one: new RegExp(seq + '|' + gone, 'g') };
  }
  // Leads left out belong to rare letters whose garbage looks like real words.
  const M1252 = multi(FROM1252, (v) => v <= 0xC6 || v === 0xCB || (v >= 0xCE && v <= 0xD1) || v >= 0xD7);
  // As windows-1256 the lead bytes are ordinary Arabic letters, so only those that Arabic text needs, garbled once or twice, are accepted.
  const M1256 = multi(FROM1256, (v) => (v >= 0xD8 && v <= 0xDB) || (v >= 0xC2 && v <= 0xC6) || v === 0xCB || v === 0xE2 || v === 0xEF || v === 0xF0);
  // Second byte of E2: the blocks with quotes, currency, arrows, maths and dingbats. The others would catch “hâlâ”….
  const SYMBOLS = new Set([0x80, 0x82, 0x84, 0x86, 0x87, 0x88, 0x89, ...range(0x98, 0x9E)]);
  const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

  function runs(m, s) {
    return [...s.matchAll(m.run)].map(({ 0: raw, index }) => {
      const parts = raw.match(m.one).map((p) => {
        const b = [...p].map((c) => m.from.get(c));
        if (b.length === 1 || b.includes(undefined)) return { p, lost: true, out: LOST };
        try { return { p, b, out: strict.decode(Uint8Array.from(b)) }; } catch (e) { return { p, bad: true, out: p }; }
      });
      const good = parts.filter((x) => x.b), arabic = good.filter((x) => ARABIC.test(x.out)), tails = good.map((x) => x.p.slice(1));
      const prev = s[index - 1], next = s[index + raw.length];
      const inWord = !m.wide && (/[\u0621-\u06D2]/.test(prev || '') || /[\u0621-\u06D2]/.test(next || ''));
      // â€œ, â„¢, âœ“, emoji and the BOM are safe on their own. è…” is not: it is how “Cos’è…” ends.
      // The three symbols of “ also exist in windows-1256, so there they need company.
      const symbol = (m.wide || [...raw].some((c) => !FROM1252.has(c))) && good.some(({ b }) => b[0] === 0xF0 || (b[0] === 0xE2 && SYMBOLS.has(b[1])) || (b[0] === 0xEF && (b[1] === 0xBB ? b[2] === 0xBF : b[1] === 0xB8 && b[2] === 0x8F)));
      // آپ and آگ are words, and also valid UTF-8 pairs, so letters after letters prove nothing in windows-1256.
      const proof = good.length > 1 && !inWord && ((tails.some((t) => !NATURAL.test(t)) && (m.wide || tails.some((t) => !/^\p{Script=Arabic}$/u.test(t)))) || (m.wide && arabic.length > 1 && new Set(tails).size > 1));
      return { at: index, end: index + raw.length, raw, parts, good, prev, next, inWord, strong: symbol || proof || parts.some((x) => x.lost && x.p[0] === 'â'), lone: good.length > 0 && arabic.length === good.length };
    }).filter((r) => r.good.length || r.strong);
  }
  // A run too short to prove anything itself. cell: something in the same cell was proven garbage; doc: something in the file was.
  function weak(m, r, cell, doc) {
    if (r.inWord) return false;
    const { prev, next, good, parts } = r, before = isLetter(prev), after = isLetter(next), whole = parts.every((x) => x.b);
    if (good.length !== 1 || parts.length !== 1) return whole ? cell || (r.lone && doc && !before && !after) : r.lone && (cell || (doc && !before && !after && parts.every((x) => x.b || x.p.length > 1)));
    const [lead, low] = good[0].b, tail = r.raw[1];
    if (r.lone) {
      if (!m.wide && (/[،؛؟«»“‘’–—•]/.test(tail) || (tail === '”' && prev === '“'))) return false;
      return cell ? !isUpper(prev) : doc && !before && !after && !/^Ø[±²³]$/.test(r.raw);
    }
    if (!m.wide) return (lead === 0xC2 && cell && /[«»·°©®\u00A0]/.test(tail)) || (doc && lead <= 0xC3 && /[A-Za-z]/.test((prev || '') + (next || '')));
    if (lead === 0xC2) return low >= 0xA0 && (doc || (/[«»·\u00A0]/.test(tail) ? /\d/.test(prev || '') : !isUpper(prev)));
    if (lead < 0xC3 || lead > 0xC5) return false;
    if (!before && !after) return cell || (doc && !NATURAL.test(tail));
    // "cafÃ©", "cÅ“ur" and "CANÃ“N" are garbage. "Ä–Ö", "10 Å²" and "MANHÃ…" are not.
    const quiet = /[“”‘’–—…•«»·™²³]/.test(tail);
    if (isUpper(prev)) return isUpper(next) ? low < 0xA0 : /\p{Ll}/u.test(next || '') && !quiet;
    if (after) return !quiet || /\p{Ll}/u.test(next);
    return tail === '\u00A0' ? lead === 0xC3 : !quiet;
  }
  function fixMulti(m, cells, before) {
    const found = cells.map((s) => (/[\u0080-\uFFFF]/.test(s) ? runs(m, s) : []));
    const strong = found.map((l, i) => l.some((r) => r.strong) || before[i]), doc = strong.includes(true);
    return cells.map((s, i) => {
      let out = '', at = 0;
      for (const r of found[i]) {
        out += s.slice(at, r.at) + (r.strong || weak(m, r, strong[i], doc) ? r.parts.map((x) => x.out).join('') : r.raw); at = r.end;
      }
      return out + s.slice(at);
    });
  }

  /* ---------------------------------------------------------------- repair */
  const STEPS = [['windows-1256 as windows-1252', fixSingle], ['UTF-8 as windows-1256', (c, t) => fixMulti(M1256, c, t)], ['UTF-8 as windows-1252', (c, t) => fixMulti(M1252, c, t)]];
  function inspect(text) {
    // Cells are judged one by one, so a good cell next to a broken one stays as it is.
    const parts = text.split(/([\t\r\n,;|"]+)/), first = parts.filter((_, i) => !(i & 1));
    let cells = first;
    const kinds = [], touched = cells.map(() => false);
    if (/[\u0080-\uFFFF]/.test(text)) {
      for (let round = 0, changed = true; changed && round < 8; round++) { // text garbled twice needs two rounds
        changed = false;
        for (const [name, step] of STEPS) {
          const next = step(cells, touched);
          next.forEach((c, i) => { if (c !== cells[i]) changed = touched[i] = true; });
          if (next.some((c, i) => c !== cells[i])) kinds.push(name);
          cells = next;
        }
      }
    }
    const out = parts.map((p, i) => (i & 1 ? p : cells[i >> 1])).join('');
    return { text: out, fixed: cells.filter((c, i) => c !== first[i]).length, lost: out.split(LOST).length - 1, kinds };
  }
  const repair = (text) => inspect(text).text;

  /* ---------------------------------------------------------------- bytes */
  function utf16(bytes) {
    const n = Math.min(bytes.length & ~1, 1 << 16);
    if (n < 4) return null;
    const high = [0, 0];
    let ctl = 0;
    for (let i = 0; i < n; i++) {
      // The high byte is 00 for Latin letters, digits and commas, and 06 for Arabic.
      if (bytes[i] === 0 || bytes[i] === 6) { high[i & 1]++; ctl++; }
    }
    const [even, odd] = high.map((h) => h / (n / 2));
    if (ctl < n / 4) return null;
    return odd > 0.7 && even < 0.4 ? 'utf-16le' : even > 0.7 && odd < 0.4 ? 'utf-16be' : null;
  }
  // Share of the non-ASCII bytes that sit in valid UTF-8 sequences, for files where a few bytes were cut or damaged.
  function utf8Share(bytes) {
    const text = new TextDecoder('utf-8').decode(bytes);
    let good = 0, bad = 0;
    for (const c of text) if (c === LOST) bad++; else if (c > '\u007F') good++;
    return good / (good + bad);
  }
  function detect(bytes) {
    const is = (encoding, confidence) => ({ encoding, confidence });
    if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) return is('utf-8', 1);
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return is('utf-16le', 1);
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return is('utf-16be', 1);
    const wide = utf16(bytes);
    if (wide) return is(wide, 0.95);
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); return is('utf-8', 1); } catch (e) { /* not UTF-8 */ }
    if (utf8Share(bytes) > 0.9) return is('utf-8', 0.8);
    const text = decode(bytes.subarray(0, 1 << 20), 'windows-1252');
    const holes = [...text].filter((c) => ISO6[FROM1252.get(c)] === LOST).length;
    const a = evidence(words(S1256, text)), b = evidence(words(S6, text)) - 2 * holes;
    const best = Math.max(a, b);
    if (best < ENOUGH) return is('windows-1252', best < 0 ? 0.6 : 0.4);
    return is(a >= b ? 'windows-1256' : 'iso-8859-6', Math.min(0.99, 0.6 + Math.abs(a - Math.max(b, 0)) / 50));
  }
  const decode = (bytes, enc) => new TextDecoder(enc).decode(bytes);
  function forExcel(text) {
    return new TextEncoder().encode('\uFEFF' + text.replace(/^\uFEFF+/, ''));
  }
  // .xlsx and .xls files are not text, whatever their name says.
  const isWorkbook = (b) => (b[0] === 0x50 && b[1] === 0x4B && b[2] === 3 && b[3] === 4) || (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0);

  const api = { detect, decode, repair, inspect, forExcel, isWorkbook };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Encoding = api;

  /* ---------------------------------------------------------------- command line: node encoding.js file.csv > fixed.csv */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const args = process.argv.slice(2), say = (s) => process.stderr.write(s + '\n');
    if (args.length > 1 || (args[0] && args[0][0] === '-') || (!args.length && process.stdin.isTTY)) {
      say('usage: node encoding.js [file.csv] > fixed.csv'); process.exitCode = 2;
    } else {
      let bytes;
      try { bytes = require('fs').readFileSync(args.length ? args[0] : 0); } catch (e) { say(e.message); process.exitCode = 1; return; }
      if (isWorkbook(bytes)) { say('This is an Excel workbook, not a CSV or text file.'); process.exitCode = 1; return; }
      const { encoding, confidence } = detect(bytes), r = inspect(decode(bytes, encoding));
      say('encoding: ' + encoding + (confidence < 1 ? ' (' + Math.round(confidence * 100) + '% sure)' : ''));
      say(r.fixed ? 'repaired ' + r.fixed + ' cell(s): ' + [...new Set(r.kinds)].join(', ') : 'no garbled text found');
      if (r.lost) say(r.lost + ' letter(s) were already lost before this file was saved and are marked \uFFFD');
      process.stdout.write(forExcel(r.text));
    }
  }
})(typeof self !== 'undefined' ? self : this);
