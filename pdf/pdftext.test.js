// node --test pdf/pdftext.test.js
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const P = require('./pdftext.js');
const { terminal } = require('../rtl/bidi.js'); // verified logical -> shaped display order

const LIG = /[\uFEF5-\uFEFC]/g, letters = (s) => s.replace(/[\uFB50-\uFDF9\uFE80-\uFEFC]/g, (c) => c.normalize('NFKC'));
const plain = (s) => letters(s.replace(LIG, (c) => [...c.normalize('NFKC')].reverse().join(''))); // every character reversed
const TEXT = `أرسل الملف بصيغة PDF إلى قسم الموارد البشرية
استخدم لغة C++ (الإصدار 17) في هذا المشروع
موعد التسليم 2026-03-15 الساعة 10:30 مساء
نسبة النجاح 85% مقارنة مع العام الماضي، والحمد لله.
شكر وتقدير
زر الموقع https://example.com/docs للمزيد من المعلومات
الأولاد الثلاثة في الاختبار [اختياري]
برای نصب برنامه از Python استفاده کنید
یہ رپورٹ تین حصوں میں تقسیم کی گئی ہے
ذَهَبَ الوَلَدُ إلى المَدرَسَةِ`;

test('display order goes back to typing order, with shaped and with plain letters', () => {
  assert.equal(P.fix(terminal(TEXT)), TEXT);
  assert.equal(P.fix(plain(terminal(TEXT))), TEXT);
  for (const r of P.analyze(terminal(TEXT))) assert.equal(r.order, 'visual', r.input);
});
test('correct text never changes', () => {
  const extra = 'مثال\nطالب\nباب\n1. مقدمة\nأ ب ج د هـ و ز\nx² ﬁle ﷺ\nplain English (v2.0)\r\n\r\n  كلمة\t12 \n';
  for (const t of [TEXT, extra, ...TEXT.split('\n'), ...extra.split('\n')]) assert.equal(P.fix(t), t);
});
test('running it twice changes nothing more', () => {
  for (const t of [terminal(TEXT), plain(terminal(TEXT)), ...terminal(TEXT).split('\n')]) assert.equal(P.fix(P.fix(t)), P.fix(t));
});
test('pdfminer.six output of a PDF made by Chromium', () => {
  assert.equal(P.fix('.ﻦﻴﺋﺪﺘﺒﻤﻠﻟ (3.12 راﺪﺻﻹا) Python ﺔﻐﻟ ﻦﻋ بﺎﺘﻜﻟا اﺬﻫ'), 'هذا الكتاب عن لغة Python (الإصدار 3.12) للمبتدئين.');
  assert.equal(P.fix('env. ﻒﻠﻣ ﺢﺘﻓا ﻢﺛ ++C و React Native ﻢّﻠﻌﺗ'), 'تعلّم React Native و C++ ثم افتح ملف .env');
  assert.equal(P.fix('نﻵا 4567 123 50 966+ ﻰﻠﻋ ﻞﺼﺗا'), 'اتصل على +966 50 123 4567 الآن');
  assert.equal(P.fix('ِﺔَﺳَرﺪَﻤﻟا ﻰﻟإ ُﺪَﻟَﻮﻟا  َﺐَﻫَذ'), 'ذَهَبَ  الوَلَدُ إلى المَدرَسَةِ');
});
test('reported: reversed text whose letters were joined again in the wrong order', () => {
  assert.equal(P.fix('ﺓﻳﻼﺗﻼ ﺗﺎﺣﻠﻄﺼﻤﻼ ﻧﻢ ﻟﻜﺐ ﺩﻭﺻﻘﻤﻼ ﺣﻀﻮ'), 'وضح المقصود بكل من المصطلحات التالية');
  assert.equal(P.fix('ﺐﻴﺗﺮﺘﻟﺍ ﻰﻠﻋ (n-l-m-s) ﺔﻌﺑﺭﻻﺍ ﻢﻜﻟﺍ ﺩﺍﺪﻋﺍ ﻊﻴﻤﺟ ﺐﺘﻛﺍ'), 'اكتب جميع اعداد الكم الاربعة (n-l-m-s) على الترتيب');
});
test('lam-alef swapped by the extractor', () => {
  assert.equal(P.fix('رسالة إلى اإلدارة: ال تتأخروا في إرسال الملفات'), 'رسالة إلى الإدارة: لا تتأخروا في إرسال الملفات');
  assert.equal(P.fix('السالم عليكم، األوالد في رحالت مع خالد'), 'السلام عليكم، الأولاد في رحلات مع خالد');
  assert.equal(P.fix('قال سالم: السالم في الصالة'), 'قال سالم: السالم في الصالة'); // no proof, no change
});
test('letters with spaces between them', () => {
  assert.equal(P.fix('ا ل س ل ا م  ع ل ي ك م'), 'السلام عليكم');
  assert.equal(P.fix('م ك ي ل ع  م ا ل س ل ا'), 'السلام عليكم');
  const lost = 'ا ل س ل ا م ع ل ي ك م';
  assert.equal(P.fix(lost), lost);
  assert.deepEqual(P.analyze(lost)[0].notes, ['spaced']);
});
test('only Arabic presentation forms are normalised', () => {
  assert.equal(P.fix('ﻣﺮﺣﺒﺎ x² ﬁ ½ ﷺ ﷲ'), 'مرحبا x² ﬁ ½ ﷺ الله');
});
test('weak lines are left alone and reported, the document or the user settles them', () => {
  const weak = 'لاثم';
  assert.equal(P.analyze(weak)[0].order, 'unknown');
  assert.equal(P.fix(weak), weak);
  assert.equal(P.fix(weak, { order: 'visual' }), 'مثال');
  assert.equal(P.analyze(plain(terminal(TEXT)) + '\n' + weak).at(-1).by, 'document');
  assert.equal(P.fix(terminal(TEXT), { order: 'logical' }).split('\n')[4], 'ريدقتو ركش');
});
test('a line with strong evidence of its own goes against the document', () => {
  const odd = plain(terminal('هذه الجملة من كتاب آخر عن المدينة القديمة'));
  assert.equal(P.fix(TEXT + '\n' + odd), TEXT + '\nهذه الجملة من كتاب آخر عن المدينة القديمة');
});
test('backwards Arabic inside an English line', () => {
  assert.equal(P.fix('The university (دوعس ﻚﻠﻤﻟا ﺔﻌﻣﺎﺟ) is in Riyadh.'), 'The university (جامعة الملك سعود) is in Riyadh.');
});
test('command line', () => {
  const run = (args, input) => execFileSync(process.execPath, [require.resolve('./pdftext.js'), ...args], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
  assert.equal(run([], terminal(TEXT)), TEXT);
  assert.equal(run(['--order', 'visual'], 'لاثم\n'), 'مثال\n');
  assert.throws(() => run(['--order', 'up'], ''), (e) => e.status === 2);
});
