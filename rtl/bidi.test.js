// node --test rtl/bidi.test.js
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const B = require('./bidi.js');

// ⟦ ⟧ = LRI/PDI, ⟪ = RLI, ® = RLM, so the expectations are readable.
const show = (s) => s.replace(/\u2066/g, '⟦').replace(/\u2067/g, '⟪').replace(/\u2069/g, '⟧').replace(/\u200F/g, '®');
const cases = {
  'شغّل npm install --save-dev typescript الآن': 'شغّل ⟦npm install --save-dev typescript⟧ الآن',
  'React Native أفضل من Flutter': '®⟦React Native⟧ أفضل من ⟦Flutter⟧',
  'لغة C++ سريعة، و C# أيضاً.': 'لغة ⟦C++⟧ سريعة، و ⟦C#⟧ أيضاً.',
  'التاريخ 2024-12-25 مهم': 'التاريخ ⟦2024-12-25⟧ مهم',
  '**React** مكتبة و **C++** لغة': '**®⟦React⟧** مكتبة و **⟦C++⟧** لغة',
  'استدعِ foo() ثم (bar)': 'استدعِ ⟦foo()⟧ ثم (⟦bar⟧)',
  '«React» مكتبة، و npm” أداة': '®«⟦React⟧» مكتبة، و ⟦npm⟧” أداة',
  'الـAPI والـ`code`': 'الـ⟦API⟧ والـ⟦`code`⟧',
  '- React أفضل': '- ®⟦React⟧ أفضل',
  '| React أفضل | نعم |': '| ®⟦React⟧ أفضل | نعم |',
  'The word سلام means peace': 'The word ⟪سلام⟧ means peace',
  // Marks touching these would break the link, the formula or the mention.
  'رابط https://example.com/a?b=1 مفيد': 'رابط https://example.com/a?b=1 مفيد',
  'https://example.com رابط': '® https://example.com رابط',
  'قيمة $x^2+1$ موجبة': 'قيمة $x^2+1$ موجبة',
  'شكراً @octocat على #12': 'شكراً @octocat على #12',
  'plain English stays as it is': 'plain English stays as it is',
};
test('isolate', () => { for (const [a, b] of Object.entries(cases)) assert.equal(show(B.isolate(a)), b); });
test('isolate twice changes nothing', () => { for (const a of Object.keys(cases)) assert.equal(B.isolate(B.isolate(a)), B.isolate(a)); });
test('code blocks are never touched', () => {
  const s = '```js\n// تعليق React\nlet x = 1;\n```';
  assert.equal(B.isolate(s), s);
});
test('terminal: letters joined, order reversed, English and dates intact', () => {
  assert.equal(B.terminal('سلام'), '\uFEE1\uFEFC\uFEB3'); // meem isolated, lam-alef final, seen initial
  const out = B.terminal('يكتب C++ في 2024-12-25 (npm i) الآن');
  for (const part of ['C++', '2024-12-25', '(npm i)']) assert.ok(out.includes(part), part);
  assert.ok(out.indexOf('(npm i)') < out.indexOf('C++'));
  assert.equal(B.terminal('no arabic here'), 'no arabic here');
});
test('terminal: wraps before reordering', () => {
  const rows = B.terminal('هذا نص طويل عن React Native يلف على أكثر من سطر', { width: 20 }).split('\n');
  assert.equal(rows.length, 3);
  for (const r of rows) assert.ok([...r].length <= 20);
  assert.ok(rows[0].includes('React'));
});
test('command line', () => {
  const run = (...a) => execFileSync(process.execPath, [require.resolve('./bidi.js'), ...a], { input: 'لغة C++ سريعة\n', encoding: 'utf8' });
  assert.equal(show(run('isolate')), 'لغة ⟦C++⟧ سريعة\n');
  assert.ok(run('terminal').includes('C++'));
});
