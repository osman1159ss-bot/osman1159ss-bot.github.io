/* Fixes Arabic, Persian and Hebrew subtitle files (.srt, .vtt, .ass, .ssa). No dependencies; browsers (window.Subs) and Node (require).
 *
 *   Subs.decode(bytes)          { text, encoding }: UTF-8, UTF-16, windows-1256 (Arabic), windows-1255 (Hebrew) or windows-1252
 *   Subs.fix(text, { marks })   punctuation on the right side, also in players that lay every line out left to right
 *   Subs.shift(text, ms)        moves every timestamp, never below zero
 *   Subs.toUtf8(text)           bytes with a BOM, which is how players recognise UTF-8
 *   Subs.report(text)           { format, lines, moved }: what fix() finds in this file
 *   Subs.cues(text, n)          the first n cues as plain text, for a preview
 */
(function (root) {
  'use strict';
  const RTL = /[\u05D0-\u05F4\u0620-\u064A\u066E-\u06D5\u06EE\u06EF\u06FA-\u07BF\u07C0-\u08C9\uFB1D-\uFDFF\uFE70-\uFEFC]/;
  const LTR = /(?![\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC])\p{L}/u;
  const LRM = '\u200E', RLM = '\u200F', RLE = '\u202B', PDF = '\u202C';
  const OPEN = /[\u202A\u202B\u202D\u202E\u2066-\u2068]/, CLOSE = /[\u202C\u2069]/, MARKS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
  /* RLE...PDF is the default because it is the only one that also keeps a line with an English name in order: it makes the
   * whole line right-to-left. RLM at both ends only pulls the punctuation in, so "أحب React جداً!" still has its two Arabic
   * halves swapped. RLM is there for players that draw RLE and PDF as boxes; it is a plain mark, not a formatting code. */
  const STYLES = { rle: [RLE, PDF], rlm: [RLM, RLM] };

  /* ---------------------------------------------------------------- bytes to text */
  function decode(bytes) {
    const as = (enc, fatal) => new TextDecoder(enc, { fatal: !!fatal }).decode(bytes);
    const [a, b, c] = bytes;
    if (a === 0xEF && b === 0xBB && c === 0xBF) return { text: as('utf-8'), encoding: 'utf-8' };
    if (a === 0xFF && b === 0xFE) return { text: as('utf-16le'), encoding: 'utf-16le' };
    if (a === 0xFE && b === 0xFF) return { text: as('utf-16be'), encoding: 'utf-16be' };
    // UTF-16 with no BOM is also valid UTF-8, but the digits and line ends leave a zero in every second byte.
    const zeros = [0, 0];
    for (let i = 0; i < bytes.length; i++) if (!bytes[i]) zeros[i & 1]++;
    if (zeros[0] + zeros[1] > bytes.length / 20) { const enc = zeros[1] > zeros[0] ? 'utf-16le' : 'utf-16be'; return { text: as(enc), encoding: enc }; }
    try { return { text: as('utf-8', true), encoding: 'utf-8' }; } catch (e) { /* not clean UTF-8 */ }
    const loose = as('utf-8'), broken = loose.split('\uFFFD').length - 1;
    if (loose.replace(/[\0-\x7F\uFFFD]/g, '').length > broken) return { text: loose, encoding: 'utf-8' }; // a few damaged bytes, or cut short
    const arabic = as('windows-1256'), hebrew = as('windows-1255');
    if (mostly(arabic, /(?<![a-z])(?=\p{Script=Arabic})\p{L}[\p{Script=Arabic}\u0640\u064B-\u0652]+(?![a-z])/giu)) return { text: arabic, encoding: 'windows-1256' };
    // Russian bytes land on Hebrew letters too, but there the word-final forms turn up in the middle of words.
    const finals = (hebrew.match(/[ךםןףץ]/g) || []).length, inside = (hebrew.match(/[ךםןףץ](?=[א-ת])/g) || []).length;
    if (inside <= finals / 10 && mostly(hebrew, /(?<![a-z])[א-ת][א-ת\u05B0-\u05C7\u05F3\u05F4]+(?![a-z])/gi)) return { text: hebrew, encoding: 'windows-1255' };
    return { text: as('windows-1252'), encoding: 'windows-1252' };
  }
  // Accents in French or Spanish stand alone between a-z; Arabic and Hebrew letters come in whole words.
  function mostly(text, words) {
    let good = 0;
    const rest = text.replace(words, (w) => { good += w.length; return ' '; }).replace(/[\0-\x7F،؛؟«»\u00A0“”‘’„…–—°•×♪\u200C-\u200F]|(?<![A-Za-z])(?:[\u0621-\u064Aא-ת])(?![A-Za-z])/g, '');
    return good > 4 * rest.length;
  }
  const toUtf8 = (text) => new TextEncoder().encode('\uFEFF' + text.replace(/^\uFEFF/, ''));

  /* ---------------------------------------------------------------- reading the three formats */
  const TS = '-?(?:\\d+:)?\\d{1,2}:\\d{1,2}(?:[.,]\\d{1,3})?';
  const TIMING = new RegExp('^(\\s*)(' + TS + ')(\\s*-->\\s*)(' + TS + ')(?!\\d)(.*)$');
  function format(text) {
    if (/^\uFEFF?\s*WEBVTT(?:\s|$)/.test(text)) return 'vtt';
    if (/^\uFEFF?[ \t]*\[(?:Script Info|V4\+? Styles|Events)\]/im.test(text)) return 'ass';
    return text.split(/\r\n|\n|\r/).some((l) => TIMING.test(l)) ? 'srt' : null;
  }
  /* Calls time(timestamp) and line(textOfOneLine) and puts their results back in place. Everything else is copied as it is. */
  function walk(text, time, line) {
    const kind = format(text), parts = text.split(/(\r\n|\n|\r)/);
    let cue = false, section = '', fields = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
    if (!kind) return text;
    for (let i = 0; i < parts.length; i += 2) {
      const l = parts[i];
      if (kind === 'ass') {
        const head = /^\uFEFF?\s*\[([^\]]+)\]\s*$/.exec(l), row = /^(\s*(Format|Dialogue|Comment)\s*:\s*)(.*)$/i.exec(l);
        if (head) section = head[1].toLowerCase();
        if (section !== 'events' || !row) continue;
        const type = row[2].toLowerCase();
        if (type === 'format') { fields = row[3].split(',').map((f) => f.trim().toLowerCase()); continue; }
        const v = row[3].split(','), last = fields.length - 1;
        if (v.length <= last) continue;
        v.splice(last, v.length, v.slice(last).join(',')); // commas after the last field belong to the text
        for (const name of ['start', 'end']) { const k = fields.indexOf(name); if (k >= 0) v[k] = v[k].replace(new RegExp(TS), (t) => time(t, name)); }
        if (type === 'dialogue' && fields[last] === 'text') v[last] = line(v[last]);
        parts[i] = row[1] + v.join(',');
        continue;
      }
      const m = TIMING.exec(l);
      if (m) { cue = true; parts[i] = m[1] + time(m[2], 'start') + m[3] + time(m[4], 'end') + m[5]; }
      else if (kind === 'vtt' && l === '') cue = false; // what follows is a cue id, NOTE, STYLE or REGION
      else if (cue) parts[i] = line(kind === 'vtt' ? l.replace(new RegExp('<(' + TS + ')>', 'g'), (_, t) => '<' + time(t) + '>') : l);
    }
    return parts.join('');
  }

  /* ---------------------------------------------------------------- shift() */
  const toMs = (t) => {
    const [, sign, h, m, s, f] = /^(-?)(?:(\d+):)?(\d+):(\d+)(?:[.,](\d+))?$/.exec(t);
    return (sign ? -1 : 1) * (((+h || 0) * 60 + +m) * 60000 + s * 1000 + +(f || '').padEnd(3, '0'));
  };
  function shift(text, ms) {
    if (!Number.isFinite(ms)) throw new TypeError('shift: ms must be a number');
    if (!Math.round(ms)) return text;
    return walk(text, (t) => {
      const [, h, sep, frac] = /^-?(?:(\d+):)?\d+:\d+(?:([.,])(\d+))?$/.exec(t);
      const digits = frac ? frac.length : 0, unit = 10 ** (3 - digits); // .ass stores hundredths
      let n = Math.max(0, Math.round((toMs(t) + Math.round(ms)) / unit) * unit);
      const pad = (x, w) => String(x).padStart(w, '0'), hours = Math.floor(n / 3600000);
      n %= 3600000;
      return (h || hours ? pad(hours, h ? h.length : 2) + ':' : '') + pad(Math.floor(n / 60000), 2) + ':' + pad(Math.floor(n / 1000) % 60, 2)
        + (digits ? sep + pad(n % 1000, 3).slice(0, digits) : '');
    }, (l) => l);
  }

  /* ---------------------------------------------------------------- fix() */
  const TAG = '\uE000'; // stands for one tag while a line is being changed, so tags stay where they are
  const HIDDEN = {
    // The first alternative is a vector drawing: its coordinates are not text.
    ass: /\{[^{}]*\\p[1-9][^{}]*\}[^{]*|\{[^{}]*\}|\uE000/g,
    srt: /\{\\[^{}]*\}|<\/?[a-z][^<>]*>|\uE000/gi,
    vtt: /\{\\[^{}]*\}|<\/?[a-z][^<>]*>|<[\d:.]+>|\uE000/gi,
  };
  function eachLine(text, fn) {
    const kind = format(text);
    return walk(text, (t) => t, (raw) => {
      const tags = [];
      const s = raw.replace(HIDDEN[kind], (t) => { tags.push(t); return TAG; });
      return (kind === 'ass' ? s.split(/(\\[Nn])/) : [s]).map((l) => (l && RTL.test(l) && direction(l) === 'rtl' ? fn(l, kind) : l)).join('')
        .replace(/\uE000/g, () => tags.shift());
    });
  }
  // Same rule as rtl/bidi.js. An English sentence that quotes one Arabic word already reads correctly and must not be turned around.
  function direction(l) {
    const words = l.replace(MARKS, '').split(/[\s\uE000]+/), r = words.filter((w) => RTL.test(w)).length, e = words.filter((w) => LTR.test(w) && !RTL.test(w)).length;
    const first = [...l].find((c) => RTL.test(c) || LTR.test(c));
    return RTL.test(first) || /[،؛؟۔]/.test(l) || r / (r + e) >= 0.3 ? 'rtl' : 'ltr';
  }

  /* Removes direction marks at the two ends of a line. Marks in the middle stay: somebody may have put them around "C++" on purpose. */
  function peel(s) {
    for (;;) {
      const a = /^[\s\uE000]*/.exec(s)[0].length, z = s.length - /[\s\uE000]*$/.exec(s)[0].length - 1;
      if (a > z) return s;
      const pair = new Map(), stack = [], strong = [...s].filter((c) => RTL.test(c) || LTR.test(c));
      for (let i = a; i <= z; i++) if (OPEN.test(s[i])) stack.push(i); else if (CLOSE.test(s[i]) && stack.length) { const o = stack.pop(); pair.set(o, i).set(i, o); }
      const single = (c, letter) => c === RLM || c === '\u061C' || (c === LRM && RTL.test(letter));
      const loose = (i) => (OPEN.test(s[i]) || CLOSE.test(s[i])) && !pair.has(i);
      const drop = new Set();
      if (single(s[a], strong[0]) || loose(a)) drop.add(a);
      if (single(s[z], strong[strong.length - 1]) || loose(z)) drop.add(z);
      if (pair.get(a) === z) drop.add(a).add(z);
      if (!drop.size) return s;
      s = s.slice(0, a) + (drop.has(a) ? '' : s[a]) + s.slice(a + 1, z) + (drop.has(z) || z === a ? '' : s[z]) + s.slice(z + 1);
    }
  }

  // Punctuation typed at the start of the line, after an optional speaker dash. ".5" is a number.
  const LEAD = /^([\s\uE000]*(?:[-–—][\s\uE000]*)?)([.!?؟…]+[،,:]?|[،,:؛;])(?!\d)[ \t]*(?=[\s\uE000]*[^\s\uE000.!?؟…])/;
  const ENDED = /[.!?؟…]["'”»)\]\s\uE000]*$/;
  /* Hand-made fixes put the full stop first in the whole file. "..." at the start can also be a normal continuation, so it takes
   * at least three lines with a single mark in front, more of them than of "...", and four times as many as lines that end properly. */
  function typedBackwards(text) {
    let lines = 0, single = 0, dots = 0, ended = 0;
    eachLine(text, (l) => {
      const s = peel(l), m = LEAD.exec(s);
      lines++;
      if (ENDED.test(s)) { if (!m) ended++; } else if (m && /[.!?؟…]/.test(m[2])) { if (/^(?:\.{2,}|…)$/.test(m[2])) dots++; else single++; }
      return l;
    });
    return { lines, backwards: single >= 3 && single >= dots && single + dots >= 4 * ended && single + dots >= lines / 10 };
  }
  function toEnd(s) {
    const m = LEAD.exec(s);
    if (!m || ENDED.test(s)) return s;
    let front = m[1], body = s.slice(m[0].length);
    // In such files the speaker dash was typed at the end for the same reason: ".مرحبا -"
    const dash = /[ \t]*(?<![-–—])([-–—])([\s\uE000]*)$/.exec(body);
    if (dash && !/[-–—]/.test(front)) { front += dash[1] + ' '; body = body.slice(0, dash.index) + dash[2]; }
    // It was typed in the order it is seen, left to right, so "!?" turns around.
    return front + body.replace(/[\s\uE000]*$/, (end) => [...m[2]].reverse().join('') + end);
  }

  function run(text, opts) {
    const [open, close] = STYLES[(opts && opts.marks) || 'rle'];
    const { lines, backwards } = typedBackwards(text);
    let moved = 0;
    const out = eachLine(text, (l, kind) => {
      let s = peel(kind === 'vtt' ? l.replace(/&rlm;/g, RLM).replace(/&lrm;/g, LRM) : l);
      if (backwards) { const t = peel(toEnd(s)); if (t !== s) { moved++; s = t; } }
      const [, a, body, z] = /^([\s\uE000]*)([^]*?)([\s\uE000]*)$/.exec(s);
      return a + open + body + close + z;
    });
    return { text: out, format: format(text), lines, moved };
  }
  const fix = (text, opts) => run(text, opts).text;
  const report = (text) => { const { format: f, lines, moved } = run(text); return { format: f, lines, moved }; };

  function cues(text, n) {
    const out = [], kind = format(text);
    walk(text, (t, which) => {
      if (which === 'start') {
        const prev = out[out.length - 1];
        if (kind === 'srt' && prev && prev.lines.length > 1 && /^\s*\d+\s*$/.test(prev.lines[prev.lines.length - 1])) prev.lines.pop(); // the next cue's number
        out.push({ start: t, lines: [] });
      } else if (which) out[out.length - 1].end = t;
      return t;
    }, (l) => {
      let s = l.replace(HIDDEN[kind], '');
      if (kind === 'vtt') s = s.replace(/&(rlm|lrm|nbsp|lt|gt|amp);/g, (_, e) => ({ rlm: RLM, lrm: LRM, nbsp: '\u00A0', lt: '<', gt: '>', amp: '&' })[e]);
      out[out.length - 1].lines.push(...(kind === 'ass' ? s.replace(/\\h/g, '\u00A0').split(/\\[Nn]/) : [s]));
      return l;
    });
    return out.map((c) => ({ ...c, lines: c.lines.filter((l) => l.trim()) })).filter((c) => c.lines.length).slice(0, n);
  }

  const api = { decode, fix, shift, toUtf8, report, cues, format };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Subs = api;

  /* ---------------------------------------------------------------- command line: node subs.js movie.srt --shift 1500 > fixed.srt */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const args = process.argv.slice(2), opts = {};
    let file = null, ms = 0, ok = true;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--shift') { ms = args[++i] ? Number(args[i]) : NaN; ok = ok && Number.isFinite(ms); }
      else if (args[i] === '--marks') { opts.marks = args[++i]; ok = ok && opts.marks in STYLES; }
      else if (args[i][0] === '-' || file !== null) ok = false;
      else file = args[i];
    }
    if (!ok) {
      process.stderr.write('usage: node subs.js [--shift MS] [--marks rle|rlm] [file.srt|.vtt|.ass|.ssa]\n');
      process.exitCode = 2;
    } else {
      const { text, encoding } = decode(require('fs').readFileSync(file === null ? 0 : file)), r = run(text, opts);
      if (!r.format) { process.stderr.write('not an .srt, .vtt, .ass or .ssa file\n'); process.exitCode = 1; }
      else {
        process.stderr.write(`${r.format}, ${encoding}, ${r.lines} right-to-left lines` + (r.moved ? `, punctuation moved to the end of ${r.moved}` : '') + '\n');
        process.stdout.write(toUtf8(shift(r.text, ms)));
      }
    }
  }
})(typeof self !== 'undefined' ? self : this);
