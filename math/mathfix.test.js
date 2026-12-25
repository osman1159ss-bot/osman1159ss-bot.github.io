// node --test math/mathfix.test.js
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const path = require('node:path');
const M = require('./mathfix.js');
const TARGETS = ['github', 'obsidian', 'latex'];

// [input, github, obsidian]; one value: neither changes it
const cases = [
  ['with \\( a \\neq 0 \\).', 'with $a \\neq 0$.'],
  ['\\[\nx = \\frac{a}{b}\n\\]', '```math\nx = \\frac{a}{b}\n```', '$$\nx = \\frac{a}{b}\n$$'],
  ['so \\[ E=mc^2 \\] holds', 'so\n```math\nE=mc^2\n```\nholds', 'so\n$$\nE=mc^2\n$$\nholds'],
  ['1. a\n   \\[\n   x \\\\ y\n   \\]\n2. b', '1. a\n   ```math\n   x \\\\ y\n   ```\n2. b', '1. a\n   $$\n   x \\\\ y\n   $$\n2. b'],
  ['> \\[\n> x=1\n> \\]', '> ```math\n> x=1\n> ```', '> $$\n> x=1\n> $$'],
  ['- \\[ x=1 \\]', '- ```math\n  x=1\n  ```', '- $$\n  x=1\n  $$'],
  ['\\begin{align}\na &= b \\\\\nc &= d\n\\end{align}', '```math\n\\begin{align}\na &= b \\\\\nc &= d\n\\end{align}\n```', '$$\n\\begin{align}\na &= b \\\\\nc &= d\n\\end{align}\n$$'],
  ['```math\nx^2\n```', '```math\nx^2\n```', '$$\nx^2\n$$'],
  // Characters Markdown acts on, and letters touching the dollar
  ['\\(\\{1,2\\}\\) \\(a*b\\) \\(x_1\\)', '$`\\{1,2\\}`$ $`a*b`$ $x_1$', '$\\{1,2\\}$ $a*b$ $x_1$'],
  ['الـ\\(x\\)، و\\(y\\)', 'الـ$`x`$، و$`y`$', 'الـ$x$، و$y$'],
  ['\\(a\\)\\(b\\)', '$`a`$ $b$', '$a$ $b$'],
  ['\\(\\text{if $x$}\\)', '$`\\text{if \\(x\\)}`$', '$\\text{if \\(x\\)}$'],
  ['| a |\n|---|\n| \\(|x|\\) |', '| a |\n|---|\n| $\\vert x\\vert$ |'],
  // Prices
  ['$5 and $10, costs $20, \\$3'],
  ['from $5/\\(x\\)', 'from <span>$</span>5/$x$', 'from \\$5/$x$'],
  ['costs $5 for `$x` and \\(x\\)', 'costs <span>$</span>5 for `$x` and $x$', 'costs $5 for `$x` and $x$'],
  // Lost backslashes
  ['[ \\frac{a}{b} ]', '```math\n\\frac{a}{b}\n```', '$$\n\\frac{a}{b}\n$$'],
  ['[\n\\sum_i i\n]', '```math\n\\sum_i i\n```', '$$\n\\sum_i i\n$$'],
  ['[ x ]\n\n( x^2 ) and [ \\frac12 ] here\n\n- [ ] todo\n\n[ C:\\text\\a ]'],
  // Not formulas, or not complete
  ['`\\(x\\)`\n\n    \\(x\\)\n\n```\n\\[ x=1 \\]\n```\n\\\\(x\\\\)'],
  ['open \\( x\n\nand \\[ y and \\(a{\\)'],
  ['cite \\[1\\], \\(optional\\), [a](https://e.org/b_\\(c\\))'],
  ['fine: $x_1$, $a_{ij}$ and\n\n$$x^2$$'],
];
test('github and obsidian', () => {
  for (const [a, g = a, o = g] of cases) { assert.equal(M.convert(a, 'github'), g); assert.equal(M.convert(a, 'obsidian'), o); }
});
test('back to \\( \\) and \\[ \\]', () => {
  assert.equal(M.convert('a $x$ b $`y`$ costs $5\n\n$$\nx^2\n$$\n\n```math\ny\n```', 'latex'), 'a \\(x\\) b \\(y\\) costs $5\n\n\\[\nx^2\n\\]\n\n\\[\ny\n\\]');
  for (const [a] of cases) if (!/\$|```math|^\[/.test(a)) assert.equal(M.convert(a, 'latex'), a);
});
test('converting twice changes nothing', () => {
  for (const [a] of cases) for (const t of TARGETS) for (const u of TARGETS) { const r = M.convert(M.convert(a, t), u); assert.equal(M.convert(r, u), r); }
});
test('report, parts and line endings', () => {
  const r = M.report('\\(x\\) [ y ]\n\n[ \\frac12 ]\n\n\\[z\\]', 'github');
  assert.deepEqual([r.inline, r.display, r.repaired], [1, 1, 1]);
  assert.deepEqual(M.parts('a \\(x\\)\n\n$$\ny\n= z\n$$'), [{ text: 'a ' }, { tex: 'x', display: false }, { text: '\n\n' }, { tex: 'y\n= z', display: true }]);
  assert.equal(M.convert('a\r\n\\[x\\]\r\n', 'obsidian'), 'a\r\n$$\r\nx\r\n$$\r\n');
  assert.throws(() => M.convert('x', 'word'));
});
test('KaTeX reads the converted formulas', () => {
  const katex = require('../vendor/katex/katex.min.js');
  for (const [a] of cases) for (const t of TARGETS) for (const p of M.parts(M.convert(a, t))) if (p.tex) katex.renderToString(p.tex, { displayMode: p.display, strict: false });
});
test('command line', () => {
  const file = path.join(__dirname, 'mathfix.js');
  assert.equal(execFileSync(process.execPath, [file, 'github'], { input: 'a \\(x\\)\n' }).toString(), 'a $x$\n');
  assert.equal(spawnSync(process.execPath, [file, 'word']).status, 2);
});
