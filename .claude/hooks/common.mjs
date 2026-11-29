// Shared bits for the kit's Claude Code hooks. Hooks get one JSON object on stdin.
// AI-NOTE: a hook must never crash the session. Every hook catches its own errors and exits 0.
import fs from 'node:fs';
import path from 'node:path';

export function readInput() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

export function projectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
}

export function workDir(root) {
  const d = path.join(root, '.work');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

// Splits a shell line into commands and drops git's global options, so `git -C path push` reads as `git push`.
// AI-NOTE: a subagent ran `git -C <repo> stash list` and slipped past a rule written for `git stash` (2026-11-26).
export function gitParts(command) {
  return String(command ?? '').split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean).map((p) =>
    p.replace(/^git((\s+(-C|-c)\s+("[^"]*"|'[^']*'|\S+))|(\s+--(git-dir|work-tree|namespace|exec-path)(=\S+|\s+\S+))|(\s+(--no-pager|-P|--paginate|-p|--bare|--no-replace-objects|--literal-pathspecs)))+(?=\s)/, 'git'));
}

export function emit(obj) { process.stdout.write(JSON.stringify(obj)); }

export function safe(fn) {
  Promise.resolve().then(fn).catch((e) => {
    try { process.stderr.write(`[kit hook] ${e?.message ?? e}\n`); } catch {}
    process.exit(0);
  });
}
