// Shared helpers for the agent kit (Node 20+, no dependencies).
// AI-NOTE: every external CLI is started with an argument array and no shell, so quotes, UTF-8 and the
// Windows 32K command-line limit stop mattering. Long prompts go into a file; the CLI only gets a short
// "read this file" instruction.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const KIT_DIR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

// ---------- files ----------
export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); }
  catch (e) { if (fallback !== undefined && e.code === 'ENOENT') return fallback; throw e; }
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);   // atomic replace: a crash never leaves half a JSON file
}

export function tail(text, lines = 40) {
  const all = String(text ?? '').replace(/\r\n/g, '\n').trimEnd().split('\n');
  return all.slice(-lines).join('\n');
}

// ---------- git ----------
export function git(root, args, { allowFail = false, input } = {}) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, input });
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args.join(' ')} failed: ${r.stderr || r.stdout}`);
  return (r.stdout ?? '').trimEnd();
}

export function findRoot(start = process.cwd()) {
  const r = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: start, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('not inside a git repository');
  return path.resolve(r.stdout.trim());
}

// Paths that never count as "the worker's change" and never block a clean-tree check.
export const KIT_NOISE = [/^\.work\//, /^workflow\/backlog\.json$/];

// Changed paths (tracked + untracked) relative to root, excluding kit noise.
export function changedPaths(root) {
  const out = git(root, ['status', '--porcelain=v1', '-uall', '-z']);
  const paths = [];
  const parts = out.split('\0').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    const code = entry.slice(0, 2);
    paths.push(entry.slice(3));
    if (code.startsWith('R') || code.startsWith('C')) i++;   // rename: next part is the old path
  }
  return paths.filter((p) => !KIT_NOISE.some((re) => re.test(p)));
}

// ---------- processes ----------
// Runs a program without a shell. Resolves (never rejects) with {code, stdout, stderr, timedOut, ms}.
export function run(cmd, args, { cwd, timeoutSec = 600, env, input, shell = false } = {}) {
  return new Promise((resolve) => {
    const started = Date.now();
    let child;
    try {
      child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], shell });
    } catch (e) {
      resolve({ code: -1, stdout: '', stderr: String(e), timedOut: false, ms: 0 });
      return;
    }
    let stdout = '', stderr = '', timedOut = false, done = false;
    child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
    // AI-NOTE: codex exec waits for stdin to close in background runs (seen 45 min hang). Always close it.
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
    const timer = setTimeout(() => { timedOut = true; killTree(child.pid); }, timeoutSec * 1000);
    const finish = (code, extra = '') => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr: stderr + extra, timedOut, ms: Date.now() - started });
    };
    child.on('error', (e) => finish(-1, String(e)));
    child.on('close', (code) => finish(code ?? -1));
  });
}

export function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else { try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch {} } }
}

// Runs each gate command line through the platform shell (gate commands are written by the user in kit.json).
// AI-NOTE: spawn('cmd.exe', ['/c', cmd]) escapes inner quotes as \" which cmd does not understand;
// shell:true passes the line verbatim, the way cmd expects it.
export async function runGate(root, commands, timeoutSec = 900) {
  for (const command of commands) {
    const r = await run(command, [], { cwd: root, timeoutSec, shell: true });
    const output = `${r.stdout}\n${r.stderr}`;
    if (r.code !== 0 || r.timedOut) {
      return { ok: false, command, output: tail(output, 60), timedOut: r.timedOut };
    }
  }
  return { ok: true, command: commands.join(' && '), output: '' };
}

// ---------- failure classification ----------
const QUOTA_RE = /(quota|usage limit|rate[ -]?limit|too many requests|\b429\b|resource[_ ]exhausted|weekly limit|limit (has been )?reached|exceeded your|out of credits)/i;
const AUTH_RE = /(not logged in|unauthenticated|unauthori[sz]ed|\b401\b|please (log ?in|sign in)|login required|auth(entication)? (failed|expired|required)|token (has )?expired)/i;
const SHORT_WAIT_RE = /(try again|retry) (in|after) (\d+) ?(s\b|sec|second)/i;

// AI-NOTE: QuotaChecker itself talks about "quota" all day, so a successful answer may contain the word.
// Only failed or empty runs are classified, and only stderr plus the end of stdout are searched.
export function classify(result, { changed = true } = {}) {
  if (result.timedOut) return 'timeout';
  const text = `${result.stderr}\n${String(result.stdout).slice(-2000)}`;
  const empty = !String(result.stdout).trim();
  if (result.code === 0 && !empty) return 'ok';
  if (result.code === 0 && empty && changed) return 'ok';   // some CLIs print nothing but did the edit
  // agy headless: one command outside the allow list ends the run with exit 0 and no output.
  if (/auto-denied|cannot prompt for/i.test(text)) return 'denied';
  if (AUTH_RE.test(text)) return 'auth';
  if (QUOTA_RE.test(text)) return SHORT_WAIT_RE.test(text) ? 'rate' : 'quota';
  // Server-side hiccups (seen: agy "backend returned an empty conversation id") deserve one more try.
  if (/failed to start conversation|empty conversation id|\b50[234]\b|ECONNRESET|ETIMEDOUT|socket hang up|internal server error/i.test(text)) return 'transient';
  if (empty && result.code === 0) return 'empty';
  return 'error';
}

// ---------- quota state (shared by every project: a quota belongs to the account, not the repo) ----------
export const STATE_DIR = process.env.AGENT_KIT_HOME || path.join(os.homedir(), '.agent-kit');
const QUOTA_FILE = () => path.join(STATE_DIR, 'quota.json');

export function readQuota() { return readJson(QUOTA_FILE(), {}); }

export function blockCandidate(id, hours, reason, until = null) {
  const q = readQuota();
  q[id] = { ...q[id], blockedUntil: new Date(until ?? Date.now() + hours * 3600e3).toISOString(), reason, at: new Date().toISOString() };
  writeJson(QUOTA_FILE(), q);
  return q[id];
}

// Unblocking also says "ignore budget logs written before now" (the user switched accounts or the window reset),
// so the next call re-measures instead of trusting the old account's 100%.
export function unblockCandidate(id) {
  const q = readQuota();
  q[id] = { budgetIgnoreBefore: Date.now() };
  writeJson(QUOTA_FILE(), q);
}

// ---------- Codex budget, read from the official CLI's own session logs ----------
// AI-NOTE: codex writes `"rate_limits":{"primary":{"used_percent":88.0,"window_minutes":43200,"resets_at":<unix s>},...}`
// into ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl on every turn (seen 2026-11-26, codex-cli 0.167, free plan:
// one 30-day window). Reading these local files needs no token and no network call.
function lastJsonObjectAfter(text, key) {
  const at = text.lastIndexOf(key);
  if (at < 0) return null;
  const start = text.indexOf('{', at + key.length);
  let depth = 0;
  for (let i = start; i >= 0 && i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) {
      try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

const codexHome = () => process.env.CODEX_HOME || path.join(os.homedir(), '.codex');

// AI-NOTE: `codex login` rewrites auth.json; normal use does not (seen 2026-11-26: auth.json 11-22, logs 11-26).
// Only the file time is read, never the content (it holds the tokens). A newer auth.json than the last log means
// "another account, not measured yet" — without this, an account switch kept the old account's 88%/out mode.
export function codexLoginAt({ home = codexHome() } = {}) {
  try { return fs.statSync(path.join(home, 'auth.json')).mtimeMs; } catch { return 0; }
}

// A quota block from before the last login belongs to the previous account.
export function releaseCodexAfterLogin({ loginAt = codexLoginAt() } = {}) {
  const q = readQuota();
  const at = Date.parse(q.codex?.at ?? '');
  if (q.codex?.blockedUntil && loginAt > at) { unblockCandidate('codex'); return true; }
  return false;
}

export function readCodexBudget({ home = codexHome(), ignoreBefore = 0, now = Date.now() } = {}) {
  const root = path.join(home, 'sessions');
  const sorted = (dir) => { try { return fs.readdirSync(dir).sort().reverse(); } catch { return []; } };
  for (const y of sorted(root)) for (const m of sorted(path.join(root, y))) for (const d of sorted(path.join(root, y, m))) {
    const dir = path.join(root, y, m, d);
    const files = sorted(dir).filter((f) => f.endsWith('.jsonl'))
      .map((f) => ({ f: path.join(dir, f), t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const { f, t } of files) {
      if (t < ignoreBefore) return null;   // only logs older than the last manual reset (account switch) are left
      const fd = fs.openSync(f, 'r');
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, 512 * 1024);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      fs.closeSync(fd);
      const rl = lastJsonObjectAfter(buf.toString('utf8'), '"rate_limits":');
      const p = rl?.primary;
      if (!p || typeof p.used_percent !== 'number') continue;
      const resetsAt = p.resets_at ? p.resets_at * 1000 : null;
      if (resetsAt && resetsAt <= now) return { usedPercent: 0, windowMinutes: p.window_minutes, resetsAt: null, plan: rl.plan_type, seenAt: t, stale: true };
      return { usedPercent: p.used_percent, windowMinutes: p.window_minutes ?? null, resetsAt, plan: rl.plan_type ?? null, seenAt: t };
    }
  }
  return null;
}

export function isBlocked(id, quota = readQuota(), now = Date.now()) {
  const b = quota[id];
  return Boolean(b && Date.parse(b.blockedUntil) > now);
}

// ---------- activity marks for the QuotaChecker status bar (same format as the old kit) ----------
export function startActivity({ service, role, model, project, task, stage }) {
  if (!service) return null;
  try {
    const dir = path.join(STATE_DIR, 'active');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${process.pid}-${role}.json`);
    fs.writeFileSync(file, JSON.stringify({ service, role, model, project, task, stage, pid: process.pid, startedAt: new Date().toISOString() }));
    return file;
  } catch { return null; }   // the status display is optional; never break real work over it
}

export function stopActivity(file) { if (file) fs.rmSync(file, { force: true }); }

// ---------- review output parsing ----------
// Strict: the FIRST non-empty line decides. Markdown bold/heading marks are tolerated.
export function parseVerdict(text) {
  const first = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
  const m = first.replace(/^[#>*\s`]+|[*`\s]+$/g, '').match(/^VERDICT:\s*\**\s*(APPROVE|REVISE|BLOCKED)\b/i);
  return m ? m[1].toUpperCase() : null;
}

// "- [B1] blocking | src/a.ts:12 | problem | fix"
export function parseIssues(text) {
  const issues = [];
  const re = /^\s*[-*]\s*\[([BN]\d+)\]\s*(blocking|note)\s*\|\s*(.+)$/gim;
  let m;
  while ((m = re.exec(String(text ?? '')))) {
    issues.push({ id: m[1].toUpperCase(), severity: m[2].toLowerCase(), text: m[3].trim() });
  }
  return issues;
}

// "RESOLVED: R1-B1, R1-B2"
export function parseResolved(text) {
  const line = String(text ?? '').split(/\r?\n/).find((l) => /^\s*\**RESOLVED\**\s*:/i.test(l));
  return line ? [...line.matchAll(/R\d+-[BN]\d+/gi)].map((x) => x[0].toUpperCase()) : [];
}
