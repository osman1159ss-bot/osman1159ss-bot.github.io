// node --test csv/encoding.test.js
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const E = require('./encoding.js');

// The garbled strings come from Python's codecs. Invisible characters are written as escapes.
const broken = {
  'UTF-8 read as windows-1252': ['Ø§Ù„Ø³Ù„Ø§Ù… Ø¹Ù„ÙŠÙƒÙ…', 'السلام عليكم'],
  'UTF-8 read as latin1': ['\u00d8\u00a7\u00d9\u0084\u00d9\u0082\u00d9\u0084\u00d9\u0085', 'القلم'],
  'ف kept as an invisible 81': ['ÙŠÙˆØ³Ù\u0081', 'يوسف'],
  'UTF-8 read as windows-1256': ['ظ…ط±ط­ط¨ط§ ظٹظˆط³ظپ', 'مرحبا يوسف'],
  'windows-1256 read as windows-1252': ['ÇáÓáÇã Úáíßã¡ ßíÝ ÍÇáß¿', 'السلام عليكم، كيف حالك؟'],
  'UTF-8 garbled twice': ['Ã˜Â§Ã™â€žÃ˜Â³Ã™â€žÃ˜Â§Ã™â€¦', 'السلام'],
  'windows-1256 garbled, then UTF-8 garbled': ['Ã‡Ã¡Ã“Ã¡Ã‡Ã£', 'السلام'],
  'accents and symbols': ['cafÃ© â‚¬5 â€“ TÃ¼rkÃ§e', 'café €5 – Türkçe'],
};
test('repair', () => { for (const [name, [bad, good]] of Object.entries(broken)) assert.equal(E.repair(bad), good, name); });
test('erased letters are marked and counted, never guessed', () => {
  for (const bad of ['ÙŠÙˆØ³Ù\uFFFD Ø­Ø³Ù†', 'ÙŠÙˆØ³Ù? Ø­Ø³Ù†', 'ÙŠÙˆØ³Ù Ø­Ø³Ù†']) {
    const r = E.inspect(bad);
    assert.equal(r.text, 'يوس\uFFFD حسن'); assert.equal(r.lost, 1);
  }
});

const healthy = ['السلام عليكم، كيف حالك؟', 'café', 'Größe, Übergröße', 'Çeşme’de öğle', 'Øystein Ås', 'Þú ættir að fá', 'Ø 12 mm', 'Ø±0.1', 'Ø²', '10 Å²', 'OÙ…', '“Cos’è…”', '“touché”…–',
  'IRMÃ…', 'Ä–Ö–Ü', '[a-zåäöÅÄÖ]', 'æøå ÆØÅ', 'àâäéèêëîïôöùûüÿç', '¿Qué? ¡Ñandú!', 'عکس، باغ، آگ', 'نوع‌های محتوا', 'آپ کا گھر', 'أ،ب،ج،ط،ظ،ع،غ', '«ط» «ظ» «ع»', 'Привет', 'Ἑλλάς', 'שלום', '你好，世界', '👩‍💻 ok', '100 % – « fin »', '"a","b"\r\n\t;'];
test('healthy text is never touched, alone, in one file, or next to garbage', () => {
  for (const s of healthy) assert.equal(E.repair(s), s);
  assert.equal(E.repair(healthy.join('\n')), healthy.join('\n'));
  for (const [bad, good] of Object.values(broken)) assert.equal(E.repair([bad, ...healthy].join('\n')), [good, ...healthy].join('\n'));
});
test('repairing twice changes nothing', () => { for (const [bad] of Object.values(broken)) assert.equal(E.repair(E.repair(bad)), E.repair(bad)); });

const TEXT = 'الاسم,المدينة\r\nسارة العتيبي,الرياض\r\nخالد,جدة\r\n';
function encode(text, enc) {
  const d = new TextDecoder(enc), map = new Map(Array.from({ length: 256 }, (_, b) => [d.decode(Uint8Array.of(b)), b]));
  return Uint8Array.from([...text].map((c) => map.get(c)));
}
test('detect', () => {
  const le = Buffer.from(TEXT, 'utf16le'), be = Buffer.from(le).swap16();
  const files = [[Buffer.from(TEXT), 'utf-8'], [Buffer.from('\uFEFF' + TEXT), 'utf-8'], [Buffer.from('plain'), 'utf-8'], [Buffer.alloc(0), 'utf-8'],
    [le, 'utf-16le'], [Buffer.concat([Buffer.from([0xFF, 0xFE]), le]), 'utf-16le'], [be, 'utf-16be'],
    [encode(TEXT, 'windows-1256'), 'windows-1256'], [encode(TEXT, 'iso-8859-6'), 'iso-8859-6'],
    [encode('Größe;Übergröße;öäü\nMüller;Ångström', 'windows-1252'), 'windows-1252'], [encode('Привет мир, это русский текст', 'windows-1251'), 'windows-1252']];
  for (const [bytes, enc] of files) {
    const d = E.detect(bytes);
    assert.equal(d.encoding, enc); assert.ok(d.confidence > 0 && d.confidence <= 1);
    if (enc !== 'windows-1252' && bytes.length > 20) assert.equal(E.decode(bytes, enc), TEXT);
  }
});
test('forExcel: one BOM, everything else as it was', () => {
  const s = 'a;"b\nc"\r\nسلام\r';
  for (const t of [s, '\uFEFF' + s, '\uFEFF\uFEFF' + s]) assert.deepEqual(Buffer.from(E.forExcel(t)), Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(s)]));
});
test('command line', () => {
  const run = (input, ...a) => spawnSync(process.execPath, [require.resolve('./encoding.js'), ...a], { input });
  const r = run(encode(TEXT, 'windows-1256'));
  assert.equal(r.status, 0); assert.deepEqual(r.stdout, Buffer.from('\uFEFF' + TEXT)); assert.match(r.stderr.toString(), /windows-1256/);
  assert.deepEqual(run(r.stdout).stdout, r.stdout);
  assert.equal(run('', '--nope').status, 2);
  const x = run(Buffer.from([0x50, 0x4B, 3, 4]));
  assert.equal(x.status, 1); assert.equal(x.stdout.length, 0);
});
