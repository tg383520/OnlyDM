'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const roots = [
  path.join(root, 'inject'),
  path.join(root, 'android', 'app', 'src', 'main'),
  path.join(root, 'android', 'app', 'src', 'test'),
];
const exts = new Set(['.js', '.kt', '.xml', '.kts']);
const skip = new Set(['node_modules', 'build']);
const needle = Buffer.from([0xef, 0xbf, 0xbd]);

function walk(dir, out) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!skip.has(e.name)) walk(path.join(dir, e.name), out);
    } else if (exts.has(path.extname(e.name))) {
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

test('source files contain no U+FFFD replacement characters', () => {
  const bad = [];
  for (const r of roots) {
    for (const f of walk(r, [])) {
      if (fs.readFileSync(f).includes(needle)) bad.push(path.relative(root, f));
    }
  }
  assert.deepStrictEqual(bad, [], 'U+FFFD found in:\n' + bad.join('\n'));
});
