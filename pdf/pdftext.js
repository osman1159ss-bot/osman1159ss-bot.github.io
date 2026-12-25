/* Repairs Arabic, Persian and Urdu text copied or extracted from a PDF. No dependencies; works in browsers (window.PdfText) and Node (require).
 *
 *   PdfText.fix(text, { order })      order: 'auto' (default) | 'visual' | 'logical' (what the input is). Returns the repaired text.
 *   PdfText.analyze(text, { order })  one entry per line: { line, input, output, changed, order, by, score, words, notes }
 *     order: 'visual' (was backwards) | 'logical' | 'unknown' (left alone) | 'none' (no Arabic)
 *     by:    'words' | 'forms' | 'document' | 'forced' | null, the evidence that settled it; words: up to three telling words, in the order they were written
 *     notes: 'forms' | 'lamalef' | 'joined' | 'spaced' (letters are apart and the word gaps are lost, so it was left alone)
 */
(function (root) {
  'use strict';
  const LETTER = '\\u0620-\\u063F\\u0641-\\u064A\\u066E\\u066F\\u0671-\\u06D3\\u06D5\\u06EE\\u06EF\\u06FA-\\u06FF\\u0750-\\u077F\\u08A0-\\u08C9';
  const isLetter = (c) => LETTER_RE.test(c), LETTER_RE = new RegExp('[' + LETTER + ']');
  const isMark = (c) => /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u08CA-\u08FF]/.test(c);
  const CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

  /* ---------------------------------------------------------------- presentation forms
   * PRES: form -> { s: normal letters, p: joins the letter before it, n: joins the letter after it }.
   * Only the Arabic blocks are touched, one character at a time, so ² and ﬁ stay. U+FDFA..FDFD are symbols people type on purpose. */
  const PRES = new Map();
  for (const [a, b] of [[0xFB50, 0xFDF9], [0xFE70, 0xFEFC]]) {
    for (let c = a; c <= b;) {
      const s = String.fromCharCode(c).normalize('NFKC');
      let q = c + 1; while (q <= b && String.fromCharCode(q).normalize('NFKC') === s) q++;
      if (s !== String.fromCharCode(c)) {
        const clean = s.replace(/[ \u0640]/g, '');
        const known = clean.length === 1 && isLetter(clean) && c !== 0xFBE8; // blocks list isolated, final, initial, medial
        const lam = c >= 0xFEF5;
        for (let i = c; i < q; i++) {
          const k = i - c;
          PRES.set(String.fromCharCode(i), known || lam ? { s: clean, p: k === 1 || k === 3, n: k > 1 } : { s: clean });
        }
      }
      c = q;
    }
  }
  const expand = (s) => s.replace(/[\uFB50-\uFDF9\uFE70-\uFEFC]/g, (c) => (PRES.has(c) ? PRES.get(c).s : c));

  /* ---------------------------------------------------------------- is a word written forwards or backwards?
   * EDGE: 10 * ln(share of words starting with the letter / share ending with it), counted over Arabic, Persian and Urdu word frequencies. */
  const EDGE = {};
  for (const m of 'ء-26 آ25 أ28 إ26 ا8 ب11 ة-47 ت-2 ث-4 ج11 ح8 خ17 د-5 ذ3 ر-11 ز-5 س6 ش6 ص8 ض-5 ط1 ع4 غ8 ف6 ق1 ك-1 ل-1 م4 ن-11 ه-14 و13 ى-30 ي-7 ٹ-4 پ20 چ15 ڈ3 ک15 گ11 ں-29 ھ-10 ہ-4 ی-24 ے-34'.split(' ')) EDGE[m[0]] = m.slice(1) / 10;
  const list = (s) => new Set(s.split(' '));
  const COMMON = list('من في کے به على در از میں که ہے أن اور إلى سے این کا کو تو عن را اس پر است ہیں هذا مع نے بعد التي رو بھی هو أو كان الذي هم کر برای نہیں کہ بود ذلك الله تا قبل ها بين ایران شده آن كانت جو تھا قد محمد حتى هي فقط سال إن كما مثل شد بن می خود عليه شما أي دو أيضا حيث بعض خلال أنه اليوم غير عام اگر پاکستان جس نہ گیا علي وقت إذا هر او فى آپ يوم هناك کار لیے ولا أكثر لي چه اللہ کسی ثم های تھے يمكن الناس نه ولكن پس أنت الى شيء لكن وفي قرار کوئی باید قال اپنے وجود فيه فيها منذ گا ہم العالم الذين عدد يكون آخر اون الان وقد أحد عندما الآن دست تک تھی کرنے بها شخص ساتھ داره کرده عمل جب رہے نظر بدون بشكل تمام أخرى تلك گے دارد ليس چرا زندگی کردن عبد والے عند كنت جدا پیش ہوئے سر دیگر حکومت واحد أنا بأن تكون کنم ہونے استفاده جائے ہوں مورد وهي بار اپنی ہوا کشور شهر موقع انجام باشه کرتے طرف مصر جميع حق چند بازی پی ملک مجلس بہت کچھ اول فإن خوب أنها دنیا هست خیلی جا نظام مختلف پھر گئے بما يتم نیست طرح خدا رہا بسبب داشته لن فکر کتاب دوست دی مدينة منها يجب گفت كه تهران کنید لیکن روی مرد راه چون خان مردم ولی گی صاحب عليكم إلا أولا مثلا فعلا قليلا قائلا كاملا طويلا ليلا فضلا طفلا رجلا قبلا نقلا عملا دليلا لولا يبدأ تبدأ نبدأ بدأ يقرأ يلجأ خطأ بالا کالا حالا نیا یورپ سیلاب');
  // Real words both ways round, or words whose edges mislead.
  const NEUTRAL = list('لا ال امل ان انه اهل اي ای اید بات بر بل بین حول خوش دارم درک دوش دوم ربع سفن عون له لو لوگ لک مان ماه مدرک مک نمو نمی هی وہ وی کی ہی ما لم يا یا هل هنا همه اما انا یکی یک ایک هذه وهو تحت باب');
  const flip = (a) => a.slice().reverse().join('');
  const clamp = (x, a) => Math.max(-a, Math.min(a, x));

  // cells: the word's letters as written, a ligature being one cell. Above zero: forwards.
  function wordScore(cells) {
    const w = expand(cells.join('')), r = expand(flip(cells));
    if (w.length < 2 || NEUTRAL.has(w) || NEUTRAL.has(r)) return 0;
    const known = COMMON.has(w) - COMMON.has(r);
    if (known) return known * 4;
    const art = (x) => /^[وفبك]?ال.{2}/.test(x);
    return clamp((EDGE[w[0]] || 0) - (EDGE[w[w.length - 1]] || 0), 4) + 3 * (art(w) - (art(r) || /.{2}لا[وفبك]?$/.test(w)));
  }

  // Letters joined to the wrong neighbour. Above zero: the shapes fit the order as written.
  function formScore(cells) {
    let v = 0;
    const f = cells.map((c) => { const x = PRES.get(c); return x && 'p' in x ? x : null; });
    for (let i = 1; i < f.length; i++) if (f[i - 1] && f[i]) v += (f[i - 1].n && f[i].p) - (f[i - 1].p && f[i].n);
    const a = f[0], z = f[f.length - 1];
    if (a) v += a.p ? -1 : a.n ? 1 : 0;
    if (z) v += z.n ? -1 : z.p ? 1 : 0;
    return v * 2;
  }

  const WORD = new RegExp('[' + LETTER + '\\uFB50-\\uFBB1\\uFBD3-\\uFD3D\\uFD50-\\uFDF9\\uFE80-\\uFEFC]+', 'g');
  function evidence(line) {
    const bare = [...line.replace(CONTROLS, '')].filter((c) => !isMark(c) && c !== '\u0640' && !(PRES.has(c) && [...PRES.get(c).s].every(isMark))).join('');
    let words = 0, forms = 0, n = 0;
    const seen = [];
    for (const w of bare.match(WORD) || []) {
      const cells = [...w], s = wordScore(cells);
      n++; words += s; forms += formScore(cells); seen.push([s, w]);
    }
    // A stop or an Arabic comma hangs on the end of a word, never on its front.
    const stops = (re) => (expand(bare).match(re) || []).length;
    words += clamp(1.5 * (stops(new RegExp('[' + LETTER + '][،؛؟.!:](?=\\s|$)', 'g')) - stops(new RegExp('(?:^|\\s)[،؛؟.!:](?=[' + LETTER + '])', 'g'))), 3);
    if (n === 1) { // two letters alone prove nothing, and "كاملا" or "أنغولا" end in لا without being backwards
      const w = expand(seen[0][1]);
      if (w.length < 3) words = clamp(words, 3); else if (/لا$/.test(w) && words < 0) words = Math.min(0, words + 2);
    }
    return { n, words, forms: clamp(forms, 9), own: words + clamp(forms, 9), seen };
  }

  /* ---------------------------------------------------------------- display order back to typing order */
  const PAIRS = { '(': ')', '[': ']', '{': '}', '<': '>', '«': '»', '‹': '›' }, MIRROR = Object.assign({}, PAIRS);
  for (const k of Object.keys(PAIRS)) MIRROR[PAIRS[k]] = k;
  const OPEN = '([{', CLOSE = ')]}';
  // Unmatched brackets in a piece of text, reading left to right.
  function loose(s) {
    const st = []; let bad = 0;
    for (const c of s) {
      if (OPEN.includes(c)) st.push(c);
      else if (CLOSE.includes(c)) { if (st.length && PAIRS[st[st.length - 1]] === c) st.pop(); else bad++; }
    }
    return bad + st.length;
  }
  // The quote mark that has no partner in the run: does it open or close?
  const quote = (s) => (s.split('"').length % 2 ? '' : /(^|[\s(])"(?=\S)/.test(s) ? 'open' : 'close');
  const UNIT = /^([KMGT]i?B|[kKMG]bps|[kM]?Hz|GHz|kg|km|cm|mm|ml|KM|KG|USD|SAR|AED|EUR|GBP|EGP|KWD|px|pt|%)(\s+)(\d[\d.,]*)$/;

  // "10-20" and phone numbers are displayed group by group from the right; a date reads the same either way.
  function dashes(s) {
    const g = s.split('-'), num = (x) => parseInt(x.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6F0), 10);
    if (g.length < 2 || g.some((x) => !/^[\d٠-٩۰-۹]+$/.test(x))) return s;
    const year = g.some((x) => x.length === 4) && g.every((x) => x.length <= 2 || x.length === 4) && g.filter((x) => x.length === 4).length === 1;
    const turn = g.length === 2 ? !year && num(g[0]) > num(g[1]) : !year && /^[0٠۰]/.test(g[g.length - 1]) && !/^[0٠۰]/.test(g[0]);
    return turn ? g.reverse().join('-') : s;
  }

  const kindOf = (s) => {
    const c = [...s].find((x) => !isMark(x)) || s;
    if (/[\d۰-۹]/.test(c)) return 'E';
    if (/[٠-٩]/.test(c)) return 'A';
    if (isLetter(c) || PRES.has(c) || /[؛؟۔\u0640\u0590-\u05FF\uFDFA-\uFDFD]/.test(c)) return 'R';
    if (/\p{L}/u.test(c)) return 'L';
    return /\s/.test(c) ? 'S' : 'P';
  };

  // markFirst: the mark was written before its letter, as happens when every character is reversed.
  function toCells(line, markFirst) {
    const out = [], chars = [...line], arabicMark = (c) => isMark(c) || (PRES.has(c) && [...PRES.get(c).s].every(isMark));
    let held = '';
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], last = out[out.length - 1];
      if (arabicMark(c)) {
        if (markFirst) held = c + held; else if (last) last.s += c; else held += c;
      } else if (last && (/[\p{Mn}\p{Me}\uFE0F\u200D]/u.test(c) || (last.s.endsWith('\u200D')))) last.s += c;
      else if (held && markFirst && !isLetter(c) && !PRES.has(c)) {
        // Extractors drop a space between a mark and its letter; anything else means the mark has lost its letter.
        if (c === ' ' && i + 1 < chars.length && (isLetter(chars[i + 1]) || PRES.has(chars[i + 1]))) continue;
        out.push({ s: held }, { s: c }); held = '';
      } else { out.push({ s: c + held }); held = ''; }
    }
    if (held) out.push({ s: held });
    for (const c of out) c.k = kindOf(c.s);
    return out;
  }
  const text = (cells) => cells.map((c) => c.s).join('');

  // End (exclusive) of the left-to-right run that starts at i. Software older than Unicode 6.3 throws one bracket of "React (v2)" to
  // the far side of the run, so a bracket without its partner is fine when the partner stands there.
  function runEnd(c, i) {
    const end = scan(c, i, true), b = [...text(c.slice(i, end))].filter((x) => (OPEN + CLOSE).includes(x)), run = b.join('');
    if (loose(run) !== 1) return loose(run) ? scan(c, i, false) : end;
    const odd = b.find((x, n) => loose(b.filter((_, m) => m !== n).join('')) === 0), other = OPEN.includes(odd) ? c[i - 1] : c[end];
    return other && other.s === odd ? end : scan(c, i, false);
  }
  function scan(c, i, brackets) {
    let last = i, latin = c[i].k === 'L';
    // "++C 10": the ++ was pushed to the far side of a C that ended its run, so the number is not part of it.
    const cut = latin && (/(?:\+\+|\(\))$/.test(text(c.slice(Math.max(0, i - 2), i))) || (i && c[i - 1].s === '#' && (!c[i + 1] || c[i + 1].k !== 'L')));
    for (let k = i + 1; k < c.length; k++) {
      const t = c[k].k;
      if (t === 'R') break;
      if (t !== 'L' && t !== 'E' && t !== 'A') continue;
      const gap = text(c.slice(last + 1, k));
      if (gap === '') { if (t === 'A' && latin) break; }
      else if (!latin && t !== 'L') { if (!/^[.,:/٫٬-]$/.test(gap)) break; }
      else if (t === 'A' || c[i].k === 'A' || (!brackets && loose(gap)) || /\s{3}|\t/.test(gap) || /\s،$|،\S/.test(gap)) break;
      else if (t === 'E' && (cut || /\s[.)(%٪-]$/.test(gap) || /^\d+\+/.test(text(c.slice(k, k + 5))))) break; // ".1", "%50" and "966+" were set right to left
      last = k; latin = latin || t === 'L';
    }
    return last + 1;
  }

  function rtl(c, mirror) {
    const segs = [];
    for (let i = 0; i < c.length;) {
      const t = c[i].k, prev = i ? c[i - 1].k : 'S';
      let start = i, end;
      if (t === 'P' && prev !== 'L' && prev !== 'E') {
        // -g, --save, @name, ~/dir and .env are written as units even though the symbol has no direction.
        let j = i; while (j < c.length && c[j].k === 'P') j++;
        const sym = text(c.slice(i, j)), after = text(c.slice(j, j + 40));
        const name = /^[\w./-]*/.exec(after)[0];
        if (j < c.length && c[j].k === 'L' && (prev === 'S' || OPEN.includes(c[i - 1].s)) && !/^\w+:\/\//.test(after)
          && (/^(?:--?|[@~\\]|~?\/)$/.test(sym) || (/^[$%]$/.test(sym) && /^[A-Za-z_]/.test(after)) || (sym === '#' && /^[A-Za-z]{2}/.test(after)) || (sym === '.' && /^(?:env|git\w*|bashrc|zshrc|profile|npmrc|htaccess|vscode)(?!\w)/.test(name)))) start = j;
      }
      if (c[start].k !== 'L' && c[start].k !== 'E' && c[start].k !== 'A') {
        const s = c[i].s; segs.push(mirror && MIRROR[s] ? MIRROR[s] : expandCell(s)); i++; continue;
      }
      end = runEnd(c, start);
      const at = (n) => text(c.slice(end, end + n));
      for (let more = true; more;) {
        more = false;
        const run = text(c.slice(i, end)), word = /[\w]*$/.exec(run)[0];
        if (/^(?:\(\)|\[\])/.test(at(2)) && word) { end += 2; more = true; }
        else if (CLOSE.includes(at(1)) && at(1) && loose(run) && !loose(run + at(1))) { end++; more = true; }
        else if ((at(2) === '++' && /[a-z]$/i.test(run)) || (at(1) === '#' && /(?:^|\W)[A-Z]$/.test(run))) { end += at(1) === '+' ? 2 : 1; }
        else if (/^[%٪]/.test(at(1)) && /[\d٠-٩۰-۹]$/.test(run)) end++;
        else if (at(1) === '/' && /:\/\//.test(run)) end++;
        else if (at(3) === '://') end += 3;
        else if (at(1) === '"' && quote(run) === 'open') end++;
      }
      let run = c[start].k === 'L' || c.slice(start, end).some((x) => x.k === 'L') ? text(c.slice(i, end)) : text(c.slice(i, start)) + dashes(text(c.slice(start, end)));
      if (quote(run) === 'close' && start === i && segs[segs.length - 1] === '"') { segs.pop(); run = '"' + run; }
      run = run.replace(UNIT, '$3$2$1');
      segs.push(run); i = end;
    }
    return segs.reverse().join('');
  }
  // A ligature with marks: plain lam-alef carries its vowel on the lam, except the tanween.
  function expandCell(s) {
    if (/^[\uFEFB\uFEFC]/.test(s) && s.length > 1 && !s.includes('\u064B')) return 'ل' + expand(s.slice(1)) + 'ا';
    return expand(s);
  }

  // Which side does the sentence start from? null: no way to tell.
  function base(line) {
    const words = line.split(/\s+/), ar = words.filter((w) => new RegExp(WORD.source).test(w)).length, en = words.filter((w) => /[A-Za-z]/.test(w)).length;
    const s = line.trim();
    if (en > ar && /^[A-Za-z].*[A-Za-z][.!?]?$/.test(s) && /\b(?:the|is|are|was|of|in|to|and|for|with|on)\b/i.test(s)) return 'ltr';
    if (!en || ar / (ar + en) >= 0.3) return 'rtl';
    if (/^[.!:،؟]/.test(s) && !/[.!:]$/.test(s)) return 'rtl';
    if (/[.!:?]$/.test(s) && !/^[.!:؟]/.test(s)) return 'ltr';
    return /^[^\p{L}]*[A-Za-z]/u.test(s) && !new RegExp(WORD.source + '[^\\p{L}]*$', 'u').test(s) ? 'ltr' : null;
  }

  // Does the mark come before its letter or after it in these backwards lines? Try both and count what no writer would type.
  const MARK_FAULTS = [
    [2, new RegExp('(?<![' + LETTER + '\\p{Mn}])\\p{Mn}', 'gu')], // a mark on nothing
    [2, new RegExp('(?<![' + LETTER + '\\p{Mn}])[' + LETTER + '][\\u064E-\\u0650]?[\\u064B-\\u064D\\u0651\\u0652]', 'gu')], // shadda, sukun or tanween on the first letter
    [2, new RegExp('[\\u064B-\\u064D](?=\\p{Mn}*[' + LETTER + '])(?!\\p{Mn}*[اى](?![' + LETTER + ']))', 'gu')], // tanween inside the word
    [2, /[^اويىیہهە\p{Mn}]\p{Mn}*\u0654|[^ا\p{Mn}]\p{Mn}*\u0653/gu], // a loose hamza or madda on a letter that never has one
    [1, /ا[\u064C-\u0652]/g],
  ];
  function markOrder(lines) {
    const faults = (first) => lines.reduce((a, l) => {
      const line = l.replace(CONTROLS, ''), s = toCells(line, first).map((c) => expandCell(c.s)).reverse().join('');
      return a + (first ? (line.match(/\p{Mn} +[^\s\p{Mn}]/gu) || []).length : 0) + MARK_FAULTS.reduce((b, [n, re]) => b + n * (s.match(re) || []).length, 0);
    }, 0);
    return faults(true) <= faults(false);
  }

  function toLogical(line, o) {
    let s = line.replace(CONTROLS, '');
    if (o.reshaped) s = expand(s);
    // A space between two letters drawn as joined came from the extractor, not the writer.
    else s = s.replace(/(\S)(\p{Mn}*) (?=\p{Mn}*(\S))/gu, (m, a, marks, b) => ((PRES.get(a) || {}).p && (PRES.get(b) || {}).n ? a + marks : m));
    const cells = toCells(s, o.markFirst), flat = text(cells);
    const mirror = !(loose(flat) && !loose(flat.replace(/[()[\]{}]/g, (c) => MIRROR[c])));
    if (o.base === 'rtl') return rtl(cells, mirror).trim();
    let out = '';
    for (let i = 0; i < cells.length;) {
      if (cells[i].k !== 'R' && !(cells[i].s === '،' && cells[i + 1] && cells[i + 1].k === 'R')) { out += cells[i++].s; continue; }
      let last = i;
      for (let k = i + 1; k < cells.length && cells[k].k !== 'L'; k++) if (cells[k].k === 'R' && !loose(text(cells.slice(i, k)))) last = k;
      out += rtl(cells.slice(i, last + 1), mirror); i = last + 1;
    }
    return out;
  }

  /* ---------------------------------------------------------------- lam-alef swapped inside the word: "األولاد" for "الأولاد"
   * Extractors that reverse the two letters of the ligature do it everywhere, and no word starts with "األ".
   * That proves the swap; ROOTS then settles the words where both spellings are possible ("السالم"). */
  const ROOTS = 'إلا ألا أولا سلام سلاح صلاة صلاحية صلاحيات إسلا اسلا خلال خلاف علاق علاج علامة علامات إعلا اعلان اعلام بلاد دولار هؤلاء ولاي إطلا اطلاع اطلاق انطلا ميلاد ألاف آلا حالات حالا أفلا افلا بدلا ملاحظ ملابس ملاعب ملائم ملائك إصلا اصلا أخلا إخلا اتصالا قليلا طويلا جميلا كاملا سهلا أصلا فضلا احتلا ثلاثي ثلاثاء ثلاثة ملايين مقالات استقلال استغلا استهلا استطلا انقلا اختلا احتفالا امتلا استيلا هلال قائلا أحلام احلام مجالا عائلات محاولا عملاء عملات أعلام أعلاه إغلا رحلات جلال بطولا حملات حفلات طفلا طلاق مسلسلا فيلا علاو ملامح تعديلا عضلات معدلا غلاف سجلات تلامي تلاعب علاء محلات زملاء زملائ مشكلا مجلات طلال إبلا تايلا تسجيلا حلال يلاحظ أولاد اولاد كلام لأن لابد لاعب لاجئ لازم زلاز بلاستي صلات لاہور پہلا'.split(' ');
  const SWAPPED = new Map(ROOTS.map((r) => [r.replace(/ل([اأإآ])/g, '$1ل'), r]));
  const PLAIN = new RegExp('(?<![' + LETTER + '])[' + LETTER + ']+(?![' + LETTER + '])', 'g');
  const PROOF = /^([وفبك]?)ا([أإآ])ل/, PROOF_BACK = /^[وفبك]?ا(?:[أإآ]ل|ال(?!ل))/; // "االيوم" is also a common typing slip, so it proves nothing in text typed forwards
  const TANWEEN = new RegExp('ا([\\u064B\\u0651])ل(?![' + LETTER + '])', 'g'); // "كاماًل"
  function lamAlef(w, sure) {
    w = w.replace(PROOF, '$1ال$2');
    if (!sure) return w;
    if (/^[وف]?ال$/.test(w)) return w.replace('ال', 'لا');
    w = w.replace(/^([وفبك]?)اال/, '$1الا').replace(/^([وف]?)لآل(?=[^اي])/, '$1للآ').replace(/^([وف]?)لإل(?![غقزهحىك])/, '$1للإ').replace(/^([وف]?)إل(?![ىيايهغقكزحخمبت])/, '$1لإ');
    const try1 = (pre, stem) => {
      for (let n = Math.min(stem.length, 8); n > 2; n--) { const r = SWAPPED.get(stem.slice(0, n)); if (r && !(pre && r === 'ثلاثة')) return pre + r + stem.slice(n); } // "الثالثة" is the third far more often than the three
      return null;
    };
    const art = /^([وف]?(?:[بك]?ال|لل)|[وفبكل])(.{2,})$/.exec(w), lil = /^([وف]?ل)([أإا])ل(.{2,})$/.exec(w);
    return try1('', w) || (lil && try1(lil[1] + 'ل', lil[2] + lil[3])) || (art && try1(art[1], art[2])) || w;
  }

  /* ---------------------------------------------------------------- "ا ل س ل ا م   ع ل ي ك م" */
  const ANY = '(?:[' + LETTER + '\\u0640\\uFB50-\\uFDF9\\uFE80-\\uFEFC]\\p{Mn}*)';
  const SINGLE = new RegExp('^' + ANY + '$', 'u'), HAS = new RegExp(ANY, 'u');
  function unspace(line) {
    const toks = line.split(/\s+/).filter((t) => HAS.test(t));
    if (toks.length < 5 || !toks.every((t) => SINGLE.test(t.replace(/[.,،؛؟!:]/g, '')))) return { line };
    const all = expand(toks.join('')).replace(/[أإآ]/g, 'ا'), rev = [...all].reverse().join('');
    if (['ابتثجحخدذرزسشصضطظعغفقكلمنهوي', 'ابجدهوزحطيكلمنسعفصقرشتثخذضظغ'].some((a) => a.includes(all) || a.includes(rev))) return { line }; // the alphabet itself
    const groups = line.trim().split(/\s{2,}/), size = (g) => g.split(' ').filter((t) => HAS.test(t)).length;
    if (groups.length < 2 || !groups.some((g) => size(g) > 2)) return { line, spaced: toks.length > 7 };
    return { line: groups.map((g) => g.replace(/ (?=\S)/g, (m, i) => (HAS.test(g[i - 1]) || HAS.test(g[i + 1]) ? '' : m))).join(' '), joined: true };
  }

  /* ---------------------------------------------------------------- the whole document */
  const FLIP = -3.5, SURE = 3;
  function analyze(input, opts) {
    const forced = opts && opts.order && opts.order !== 'auto' ? opts.order : null;
    const rows = input.split(/(\r\n|[\n\r\f\v\u2028\u2029])/).map((raw, i) => {
      if (i & 1) return { sep: raw };
      const u = unspace(raw);
      return Object.assign({ raw, ev: evidence(u.line) }, u);
    });
    const lines = rows.filter((r) => !('sep' in r)), strong = (r) => (Math.abs(r.ev.own) >= SURE ? clamp(r.ev.own, 8) : 0);
    const total = lines.reduce((a, r) => a + strong(r), 0);
    for (const r of lines) {
      const e = r.ev, prior = clamp((total - strong(r)) / 2, 5), score = e.own + prior;
      r.score = score; r.by = null; r.notes = [];
      if (!e.n) { r.order = 'none'; continue; }
      if (forced) { r.order = forced; r.by = 'forced'; continue; }
      r.order = score <= FLIP ? 'visual' : score >= SURE ? 'logical' : 'unknown';
      const sign = Math.sign(score);
      if (r.order !== 'unknown') r.by = Math.abs(e.own) < SURE || Math.sign(e.own) !== sign ? 'document' : e.forms * sign > e.words * sign ? 'forms' : 'words';
      r.words = e.seen.filter((x) => x[0] * sign > 2).sort((a, b) => (b[0] - a[0]) * sign).slice(0, 3).map((x) => expand(x[1]));
    }
    const visual = lines.filter((r) => r.order === 'visual'), markFirst = markOrder(visual.map((r) => r.line));
    const bases = visual.map((r) => base(r.line)), side = bases.filter((b) => b === 'ltr').length > bases.filter((b) => b === 'rtl').length ? 'ltr' : 'rtl';
    visual.forEach((r, i) => { r.out = toLogical(r.line, { base: bases[i] || side, markFirst, reshaped: r.ev.forms > 0 }); });
    for (const r of lines) {
      if (r.out === undefined) r.out = expand(r.line);
      if (expand(r.line) !== r.line) r.notes.push('forms');
      if (r.joined) r.notes.push('joined');
      if (r.spaced) r.notes.push('spaced');
    }
    // Per direction: did this extractor swap the two letters of every lam-alef?
    const count = (rs) => rs.reduce((a, r) => { for (const w of r.out.match(PLAIN) || []) { a[0] += (r.order === 'visual' ? PROOF_BACK : PROOF).test(w); a[1] += /ل[اأإآ]/.test(w) && !/^[وف]?ل[أإآ]ل/.test(w); } return a; }, [0, 0]);
    const swap = {};
    for (const v of [true, false]) { const [bad, good] = count(lines.filter((r) => (r.order === 'visual') === v)); swap[v] = v && !lines.some((r) => r.order === 'visual' && expand(r.line) !== r.line) ? bad >= good : bad > good; }
    return Object.assign(lines.map((r, i) => {
      const v = r.order === 'visual', [bad, good] = count([r]);
      const sure = bad > good || (!good && swap[v]);
      let output = r.out.replace(PLAIN, (w) => lamAlef(w, sure));
      if (sure) output = output.replace(TANWEEN, 'لا$1');
      if (output !== r.out) r.notes.push('lamalef');
      return { line: i + 1, input: r.raw, output, changed: output !== r.raw, order: r.order, by: r.by, score: Math.round(r.score * 10) / 10, words: r.words || [], notes: r.notes };
    }), { separators: rows.filter((r) => 'sep' in r).map((r) => r.sep) });
  }
  function fix(input, opts) {
    const a = analyze(input, opts);
    return a.map((r, i) => r.output + (a.separators[i] || '')).join('');
  }

  const api = { fix, analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PdfText = api;

  /* ---------------------------------------------------------------- command line: pdftotext book.pdf - | node pdftext.js */
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const fs = require('fs'), args = process.argv.slice(2), opts = {};
    let file = 0, ok = true, why = false;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '--order') { opts.order = args[++i]; ok = ok && ['auto', 'visual', 'logical'].includes(opts.order); }
      else if (args[i] === '--why') why = true;
      else if (args[i][0] === '-' || file) ok = false;
      else file = args[i];
    }
    if (!ok) {
      process.stderr.write('usage: node pdftext.js [--order auto|visual|logical] [--why] [file]\n');
      process.exitCode = 2;
    } else {
      const s = fs.readFileSync(file, 'utf8');
      process.stdout.write(fix(s, opts));
      if (why) for (const r of analyze(s, opts)) if (r.order !== 'none') process.stderr.write([r.line, r.order, r.by || 'weak', r.score, r.words.join(' '), r.notes.join(',')].join('\t') + '\n');
    }
  }
})(typeof self !== 'undefined' ? self : this);
