// node --test subs/subs.test.js
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const S = require('./subs.js');

// ‹ › = RLE/PDF, ® = RLM, so the expectations are readable.
const show = (s) => s.replace(/\u202B/g, '‹').replace(/\u202C/g, '›').replace(/\u200F/g, '®');
const srt = (...lines) => '1\r\n00:00:01,000 --> 00:00:02,000\r\n' + lines.join('\r\n') + '\r\n';
const fixed = (l, o) => show(S.fix(srt(l), o)).split('\r\n')[2];
const cases = {
  'مرحبا!': '‹مرحبا!›',
  '- مرحبا.': '‹- مرحبا.›',
  '...ثم رحل': '‹...ثم رحل›',
  '{\\an8}<i>أحب Netflix كثيراً.</i> ': '{\\an8}<i>‹أحب Netflix كثيراً.›</i> ',
  'שלום!': '‹שלום!›',
  '\u202Bمرحبا!': '‹مرحبا!›', // half-finished marks from another tool
  '\u200Fمرحبا!\u200F': '‹مرحبا!›',
  'أحب \u2066C++\u2069 جداً': '‹أحب \u2066C++\u2069 جداً›',
  'Hello there!': 'Hello there!',
  'The word سلام means peace.': 'The word سلام means peace.',
  '\u202B12:30...\u202C': '‹12:30...›',
};
test('fix: one line', () => { for (const [a, b] of Object.entries(cases)) assert.equal(fixed(a), b); });
test('fix: rlm option, and switching back', () => {
  assert.equal(fixed('<i>مرحبا!</i>', { marks: 'rlm' }), '<i>®مرحبا!®</i>');
  const s = srt('مرحبا!', '- أهلاً.');
  assert.equal(S.fix(S.fix(s, { marks: 'rlm' })), S.fix(s));
  assert.equal(S.fix(S.fix(s)), S.fix(s));
});

const VTT = 'WEBVTT - عنوان!\nNOTE تجربة.\n\nSTYLE\n::cue(.أصفر) { color: red }\n\nNOTE\nملاحظة!\n\nمشهد!\n00:01.000 --> 00:00:02.500 line:0\n<v سارة>أهلاً <00:00:01.500>بك!&rlm;</v>\n';
test('vtt: only cue text is touched', () => {
  assert.equal(show(S.fix(VTT)), VTT.replace('أهلاً', '‹أهلاً').replace('!&rlm;', '!›'));
  assert.equal(S.shift(VTT, 3599000), VTT.replace('00:01.000 -->', '01:00:00.000 -->').replace('00:00:02.500', '01:00:01.500').replace('00:00:01.500', '01:00:00.500'));
});
const ASS = '[Script Info]\nTitle: تجربة!\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
  + 'Dialogue: 0,0:00:01.00,0:00:02.50,Default,سارة!,0,0,0,,{\\i1}نعم، أهلاً!{\\i0}\\NHello, you!\nComment: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,ملاحظة!\n'
  + 'Dialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,{\\p1}m 0 0 l 9 9{\\p0}تم.\n';
test('ass: only the Text field of Dialogue lines', () => {
  assert.equal(show(S.fix(ASS)), ASS.replace('نعم، أهلاً!', '‹نعم، أهلاً!›').replace('تم.', '‹تم.›'));
  assert.equal(S.shift(ASS, -1200), ASS.replace(/0:00:01.00/g, '0:00:00.00').replace(/0:00:02.50/g, '0:00:01.30').replace('0:00:03.00', '0:00:01.80').replace('0:00:04.00', '0:00:02.80'));
});
test('shift: srt, and never the dialogue', () => {
  const s = srt('الساعة 00:00:01,000 الآن');
  assert.equal(S.shift(s, 1500), s.replace('00:00:01,000 -->', '00:00:02,500 -->').replace('--> 00:00:02,000', '--> 00:00:03,500'));
  assert.equal(S.shift(s, 0), s);
  assert.throws(() => S.shift(s, NaN));
});

test('punctuation typed first: moved only when the whole file does it', () => {
  const hand = srt('.مرحبا', '!لا', '...ماذا', '<i>!?كيف</i>', '.نعم -', '- .طيب', 'بدون نقطة');
  assert.equal(show(S.fix(hand)), srt('‹مرحبا.›', '‹لا!›', '‹ماذا...›', '<i>‹كيف?!›</i>', '‹- نعم.›', '‹- طيب.›', '‹بدون نقطة›'));
  assert.deepEqual(S.report(hand), { format: 'srt', lines: 7, moved: 6 });
  assert.equal(S.fix(S.fix(hand)), S.fix(hand));
  for (const normal of [srt('...ثم', '...وبعدها', '...أخيراً', '...نعم'), srt('.خطأ', '!خطأ', '.خطأ', 'صح.')]) assert.equal(S.report(normal).moved, 0);
});

test('decode', () => {
  // "مرحبا يا صديقي." in windows-1256, "שלום לכולם." in windows-1255, "Ça va à Paris." in windows-1252
  const enc = (hex, ascii = '1\n00:00:01,000 --> 00:00:02,000\n') => new Uint8Array(Buffer.concat([Buffer.from(ascii), Buffer.from(hex, 'hex')]));
  const get = (b) => { const r = S.decode(b); return [r.encoding, r.text.split('\n').pop()]; };
  assert.deepEqual(get(enc('e3d1cdc8c720edc720d5cfeddeed2e')), ['windows-1256', 'مرحبا يا صديقي.']);
  assert.deepEqual(get(enc('f9ece5ed20ecebe5eced2e')), ['windows-1255', 'שלום לכולם.']);
  assert.deepEqual(get(enc('c76120766120e02050617269732e')), ['windows-1252', 'Ça va à Paris.']);
  const s = srt('مرحبا!');
  for (const [name, b] of [['utf-8', Buffer.from(s)], ['utf-8', S.toUtf8(s)], ['utf-16le', Buffer.from('\uFEFF' + s, 'utf16le')], ['utf-16le', Buffer.from(s, 'utf16le')], ['utf-16be', Buffer.from('\uFEFF' + s, 'utf16le').swap16()]]) {
    assert.deepEqual(S.decode(new Uint8Array(b)), { text: s, encoding: name });
  }
  assert.deepEqual([...S.toUtf8('\uFEFFa')], [0xEF, 0xBB, 0xBF, 0x61]);
});

test('preview cues', () => {
  assert.deepEqual(S.cues(srt('<i>مرحبا!</i>') + '\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n12\r\n'), [
    { start: '00:00:01,000', end: '00:00:02,000', lines: ['مرحبا!'] }, { start: '00:00:03,000', end: '00:00:04,000', lines: ['12'] }]);
  assert.deepEqual(S.cues(ASS, 1)[0].lines, ['نعم، أهلاً!', 'Hello, you!']);
});

test('command line', () => {
  const cli = require.resolve('./subs.js'), s = srt('مرحبا!');
  const out = execFileSync(process.execPath, [cli, '--shift', '1500'], { input: s, stdio: 'pipe' });
  assert.equal(out.toString(), '\uFEFF' + S.shift(S.fix(s), 1500));
  assert.equal(spawnSync(process.execPath, [cli, '--shift']).status, 2);
  assert.equal(spawnSync(process.execPath, [cli], { input: 'hello' }).status, 1);
});
