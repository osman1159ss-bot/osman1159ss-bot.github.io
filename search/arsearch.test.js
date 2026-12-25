// node --test search/arsearch.test.js
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const A = require('./arsearch.js');
const cut = (text, q) => A.find(text, q).map(([a, b]) => text.slice(a, b));

test('normalize folds spellings of the same word', () => {
  const same = [['أَحْمَد', 'احمد'], ['ا\u0654حمد', 'احمد'], ['إسلام', 'اسلام'], ['آن', 'ان'], ['ٱلله', 'الله'], ['مدرسة', 'مدرسه'], ['على', 'علي'], ['کتابی', 'كتابي'],
    ['مؤمن', 'مومن'], ['بئر', 'بير'], ['محـــمد', 'محمد'], ['ﻣﺪﺭﺳﺔ', 'مدرسه'], ['ﻻ', 'لا'], ['١٢٣ ۴۵۶', '123 456'], ['\u2067سلام\u2069', 'سلام'], ['Café CAFE\u0301', 'cafe cafe'],
    ['قُلْ ۖ هُوَ', 'قل هو'], ['  أ \n ب ', 'ا ب'], ['خانهٔ', 'خانه'], ['خانۀ', 'خانه']];
  for (const [a, b] of same) { assert.equal(A.normalize(a), b); assert.equal(A.normalize(b), b); }
});
test('normalize leaves the rest alone', () => {
  for (const s of ['ماء', 'c++ & c# 50% ½ ™ x² ①', 'привет й', 'हिन्दी', '日本語', '📚👨‍👩'.replace('\u200d', ''), 'گچپژ', '']) assert.equal(A.normalize(s), s);
  assert.notEqual(A.normalize('ماء'), A.normalize('ما'));
});
test('find returns offsets in the original text', () => {
  assert.deepEqual(A.find('قال أَحْمَدُ', 'احمد'), [[4, 12]]);
  assert.deepEqual(cut('📚 مَدْرَسَةٌ، ومدرسه', 'مدرسة'), ['مَدْرَسَةٌ', 'مدرسه']);
  assert.deepEqual(cut('اللَّهُ ۖ وَمَا', 'الله وما'), ['اللَّهُ ۖ وَمَا']);
  assert.deepEqual(cut('ﺍﻟﺴﻼﻡ', 'السل'), ['ﺍﻟﺴﻼ']);
  assert.deepEqual(cut('ababab 📚📚', 'abab'), ['abab']);
  assert.deepEqual(cut('ababab 📚📚', '📚'), ['📚', '📚']);
  assert.deepEqual(A.find('نص', ' ـ '), []);
});
test('search ranks whole words, then starts, then the rest', () => {
  const got = (items, q) => A.search(items, q).map((r) => r.item + ' ' + r.score);
  assert.deepEqual(got(['مكتبات', 'المكتبة', 'مَكتب', 'والمكتب', 'xمكتب', 'بيت'], 'مكتب'), ['مَكتب 3', 'والمكتب 3', 'مكتبات 2', 'المكتبة 2', 'xمكتب 1']);
  assert.deepEqual(got(['للمدرسة', 'مدرسه', 'مدرستان', 'المدرسة'], 'المدرسة'), ['المدرسة 3', 'للمدرسة 2', 'مدرسه 2']);
  assert.deepEqual(got(['ورد', 'الرد', 'رد'], 'رد'), ['الرد 3', 'رد 3', 'ورد 1']);
  assert.deepEqual(got(['علم البحار', 'بحار بلا علم', 'علم'], 'علم بحار'), ['علم البحار 6', 'بحار بلا علم 6']);
  assert.deepEqual(got(['ب', 'ا'], '  '), ['ب 0', 'ا 0']);
  const rows = [{ t: 'كتابُ الكتاب' }, { t: null }];
  for (const key of ['t', (x) => x.t]) assert.deepEqual(A.search(rows, 'كتاب', { key }), [{ item: rows[0], score: 3, ranges: [[0, 5], [8, 12]] }]);
});
test('slug', () => {
  const cases = [['أفضل ١٠ كُتُب في علم الأحياء!', 'أفضل-10-كتب-في-علم-الأحياء', 'afdl-10-ktb-fy-alm-alahya'], ['  Café & القهوة  ', 'cafe-القهوة', 'cafe-alqhwa'],
    ['Straße', 'straße', 'strasse'], ['ء', 'ء', 'u621'], ['中文 title', '中文-title', 'u4e2du6587-title'], ['ﻣﺪﺭﺳﺔ', 'مدرسة', 'mdrsa'], ["it's", 'its', 'its'], ['📚 !', '', '']];
  for (const [t, ar, la] of cases) {
    assert.equal(A.slug(t), ar); assert.equal(A.slug(ar), ar);
    assert.equal(A.slug(t, { latin: true }), la); assert.equal(A.slug(la, { latin: true }), la);
  }
});
test('sqlExpression', (t) => {
  for (const c of ['a b', 'x;--', "a'", 'a.b.c', '1a', 'title\n', '', null]) assert.throws(() => A.sqlExpression(c, 'sqlite'));
  assert.throws(() => A.sqlExpression('title', 'mysql'));
  let sql;
  try { sql = require('node:sqlite'); } catch (e) { return t.skip('this Node has no built-in SQLite'); }
  const db = new sql.DatabaseSync(':memory:');
  db.exec('CREATE TABLE posts (title TEXT)');
  const add = db.prepare('INSERT INTO posts VALUES (?)');
  const chars = Array.from({ length: 256 }, (_, i) => String.fromCharCode(0x600 + i));
  const titles = ['أَحْمَد  شوقي ', 'مدرسة\n١٢', 'ABC \u200fdef', ...chars, chars.join(' '), chars.join('')];
  titles.forEach((x) => add.run(x));
  const e = A.sqlExpression('posts.title', 'sqlite');
  assert.deepEqual(db.prepare(`SELECT ${e} AS k FROM posts`).all().map((r) => r.k), titles.map(A.normalize));
  assert.equal(db.prepare(`SELECT title FROM posts WHERE instr(${e}, ?) > 0 LIMIT 1`).get(A.normalize('احمد')).title, titles[0]);
});
test('command line', () => {
  const run = (args, input) => { const r = spawnSync(process.execPath, [__dirname + '/arsearch.js', ...args], { input, encoding: 'utf8' }); return [r.status, r.stdout]; };
  assert.deepEqual(run(['احمد'], 'سطر\r\nقال أَحْمَدُ\r\n'), [0, '2:قال أَحْمَدُ\n']);
  assert.deepEqual(run(['زرافة'], 'سطر'), [1, '']);
  assert.deepEqual(run(['--slug', 'عنوان جديد']), [0, 'عنوان-جديد\n']);
  assert.deepEqual(run(['--slug', '--latin', 'عنوان']), [0, 'anwan\n']);
  for (const bad of [[], ['--slug'], ['-x'], ['ـ'], ['نص', '/no/such/file']]) assert.equal(run(bad, '')[0], 2);
});
