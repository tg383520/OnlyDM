// wiki/OVERVIEW.md: a one-page structure map that is REBUILT, not appended to.
// The facts block (folder tree, entry points, module import graph) is generated here, deterministically.
// The explanation block is written by a cheap model; afterwards the facts block is regenerated so the model
// can never leave wrong facts behind.
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './lib.mjs';

const SKIP = new Set(['node_modules', '.git', '.work', 'out', 'dist', 'build', '.next', '.venv', 'venv', '__pycache__', 'coverage', '.claude', 'media']);
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|py)$/;
export const FACTS = ['<!-- map:facts:start (kit.mjs map generates this block; do not edit) -->', '<!-- map:facts:end -->'];
export const EXPLAIN = ['<!-- map:explain:start -->', '<!-- map:explain:end -->'];

function tree(root, dir = root, depth = 0, maxDepth = 2) {
  const lines = [];
  let names;
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return lines; }
  const dirs = names.filter((d) => d.isDirectory() && !SKIP.has(d.name) && !d.name.startsWith('.')).sort((a, b) => a.name.localeCompare(b.name));
  const files = names.filter((d) => d.isFile() && !d.name.endsWith('.vsix') && !d.name.startsWith('.')).sort((a, b) => a.name.localeCompare(b.name));
  for (const d of dirs) {
    const sub = path.join(dir, d.name);
    const count = countFiles(sub);
    lines.push(`${'  '.repeat(depth)}${d.name}/  (${count} files)`);
    if (depth + 1 < maxDepth) lines.push(...tree(root, sub, depth + 1, maxDepth));
  }
  if (depth === 0) for (const f of files) lines.push(f.name);
  return lines;
}

function countFiles(dir) {
  let n = 0;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(d.name)) continue;
    n += d.isDirectory() ? countFiles(path.join(dir, d.name)) : 1;
  }
  return n;
}

function codeFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(d.name) || d.name.startsWith('.')) continue;
      const p = path.join(dir, d.name);
      if (d.isDirectory()) walk(p);
      else if (CODE.test(d.name)) out.push(path.relative(root, p).replaceAll('\\', '/'));
    }
  };
  walk(root);
  return out;
}

const noExt = (p) => p.replace(/\.(ts|tsx|js|jsx|mjs|cjs|py)$/, '').replace(/\/index$/, '');

// Local imports only (relative JS/TS paths, Python modules that exist in the repo). Tests are left out.
export function importGraph(root, files = codeFiles(root)) {
  const src = files.filter((f) => !/(^|\/)(test|tests|__tests__)\//.test(f) && !/\.test\.|_test\.py$|^test_/.test(path.basename(f)) && !f.startsWith('workflow/'));
  const known = new Map(src.map((f) => [noExt(f), f]));
  const pyByName = new Map(src.filter((f) => f.endsWith('.py')).map((f) => [noExt(f).replaceAll('/', '.'), f]));
  const edges = new Set();
  for (const f of src) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    const from = noExt(f);
    if (f.endsWith('.py')) {
      for (const m of text.matchAll(/^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/gm)) {
        const mod = m[1] ?? m[2];
        const hit = [...pyByName.keys()].find((k) => k === mod || k.endsWith(`.${mod}`));
        if (hit) edges.add(`${from}|${noExt(pyByName.get(hit))}`);
      }
    } else {
      for (const m of text.matchAll(/(?:from\s+|require\(\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const to = noExt(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])));
        if (known.has(to) && to !== from) edges.add(`${from}|${to}`);
      }
    }
  }
  return { nodes: [...known.keys()].sort(), edges: [...edges].sort().map((e) => e.split('|')) };
}

function mermaid({ nodes, edges }) {
  const id = (n) => n.replace(/[^\w]/g, '_');
  if (!nodes.length) return '(코드 파일 없음)';
  // Big graphs are folded to folder level so the page stays readable.
  if (edges.length > 60) {
    const dirOf = (n) => (n.includes('/') ? n.slice(0, n.lastIndexOf('/')) : '.');
    const folded = new Set(edges.map(([a, b]) => `${dirOf(a)}|${dirOf(b)}`).filter((e) => e.split('|')[0] !== e.split('|')[1]));
    return ['```mermaid', 'graph LR', ...[...folded].sort().map((e) => { const [a, b] = e.split('|'); return `  ${id(a)}["${a}/"] --> ${id(b)}["${b}/"]`; }), '```', `(파일 ${nodes.length}개, 의존 ${edges.length}개 → 폴더 단위로 접음)`].join('\n');
  }
  const lonely = nodes.filter((n) => !edges.some(([a, b]) => a === n || b === n));
  return ['```mermaid', 'graph LR',
    ...edges.map(([a, b]) => `  ${id(a)}["${a}"] --> ${id(b)}["${b}"]`),
    ...lonely.map((n) => `  ${id(n)}["${n}"]`),
    '```', `(화살표 = import. 테스트 파일 제외, 파일 ${nodes.length}개, 의존 ${edges.length}개)`].join('\n');
}

export function facts(root) {
  const pkg = readJson(path.join(root, 'package.json'), null);
  const kit = readJson(path.join(root, 'workflow', 'kit.json'), {});
  const entry = [];
  if (pkg?.main) entry.push(`- main: \`${pkg.main}\``);
  if (pkg?.bin) entry.push(`- bin: \`${JSON.stringify(pkg.bin)}\``);
  for (const [k, v] of Object.entries(pkg?.scripts ?? {})) entry.push(`- npm run ${k}: \`${v}\``);
  for (const f of ['main.py', 'app.py', 'manage.py', '__main__.py']) if (fs.existsSync(path.join(root, f))) entry.push(`- \`${f}\``);
  if (kit.gate?.length) entry.push(`- 게이트(검사): \`${kit.gate.join(' && ')}\``);
  return [
    FACTS[0],
    '## 폴더 (깊이 2)', '```', ...tree(root), '```', '',
    '## 진입점·명령', ...(entry.length ? entry : ['- (찾지 못함)']), '',
    '## 모듈 의존', mermaid(importGraph(root)),
    FACTS[1],
  ].join('\n');
}

const EXPLAIN_TEMPLATE = `${EXPLAIN[0]}
## 이 앱과 바깥 세상
(무엇을 하는 앱인지 2~3줄, 그리고 바깥의 무엇과 주고받는지: 사용자, 다른 프로그램, 파일, 네트워크)

## 주요 모듈
| 모듈 | 하는 일 | 없으면 깨지는 것 |
|---|---|---|

## 용어집
| 용어 | 뜻 |
|---|---|
${EXPLAIN[1]}`;

export function between(text, [a, b]) {
  const i = text.indexOf(a);
  const j = text.indexOf(b);
  return i >= 0 && j > i ? text.slice(i, j + b.length) : null;
}

// Writes OVERVIEW.md with fresh facts. An existing explanation block is kept (or the empty template is used).
export function writeOverview(root) {
  const file = path.join(root, 'wiki', 'OVERVIEW.md');
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const explain = between(old, EXPLAIN) ?? EXPLAIN_TEMPLATE;
  const page = [`# ${path.basename(root)} 구조도`, '',
    `> 사실 부분은 \`node workflow/kit/kit.mjs map\`이 코드에서 뽑고(손으로 고치지 않음), 설명 부분은 AI가 쓴다. 에픽이 끝날 때마다 처음부터 다시 만든다. 마지막 생성: ${new Date().toLocaleDateString('sv-SE')}`, '',
    facts(root), '', explain, ''].join('\n');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, page, 'utf8');
  return file;
}

export function explainPrompt() {
  return `Rewrite ONLY the part of wiki/OVERVIEW.md between "${EXPLAIN[0]}" and "${EXPLAIN[1]}". Keep both marker lines.
Write in Korean for a non-programmer who wants to understand how this project fits together. Keep identifiers and file names as they are.
Base everything on the real code: read the facts block above it (folder tree, entry points, import graph), AGENTS.md, and the source files it names.
Fill the three sections of the template:
- "이 앱과 바깥 세상": what the app does in 2-3 lines, and what outside things it talks to (user, other programs, files, network).
- "주요 모듈": one row per important module: what it does, and what would break without it.
- "용어집": 5-10 project terms a newcomer would not know.
Total length of the block: at most 45 lines. Do not touch any other file. Do not run git commands that change anything.`;
}
