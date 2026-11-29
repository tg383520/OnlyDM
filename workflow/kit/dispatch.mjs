// Worker/reviewer dispatch: capability ladder + fallback + timeout + quota detection + gate + review loop.
// The master only says "this task needs capability X"; this file picks the model, so a used-up quota
// moves work to the next candidate instead of stopping everything.
import fs from 'node:fs';
import path from 'node:path';
import {
  KIT_DIR, readJson, git, changedPaths, run, runGate, classify, tail,
  readQuota, blockCandidate, isBlocked, startActivity, stopActivity, readCodexBudget, codexLoginAt, releaseCodexAfterLogin,
  parseVerdict, parseIssues, parseResolved,
} from './lib.mjs';
import * as B from './backlog.mjs';
import { workPrompt, gateFeedback, issuesFeedback, reviewPrompt, SHORT_INSTRUCTION } from './prompts.mjs';

export const EXIT = { OK: 0, USAGE: 2, GATE: 3, NO_CANDIDATE: 4, REVISE: 5, BLOCKED: 6, ESCALATE: 7, HANDOFF: 8 };

// ---------- config ----------
export function loadConfig(root) {
  const pool = readJson(path.join(KIT_DIR, 'pool.json'));
  const project = readJson(path.join(root, 'workflow', 'kit.json'), {});
  const over = project.pool ?? {};
  return {
    gate: project.gate ?? [],
    budget: project.budget ?? 'auto',   // auto | surplus | normal | low | out (forces a Codex budget mode)
    // AI-NOTE: agy's built-in system prompt tells it to search with `rg -n` / `grep -rn` via run_command
    // (seen in its conversation DB, 2026-11-26), so read-only search commands must be allowed or the
    // first search ends the headless run.
    agyAllow: [...(pool.agyBaseAllow ?? []), ...(project.agyAllow ?? [])],
    // Merged per candidate, so a project can flip one field (e.g. {"agy-hydrogen": {"disabled": false}}).
    candidates: Object.fromEntries([...new Set([...Object.keys(pool.candidates), ...Object.keys(over.candidates ?? {})])]
      .map((id) => [id, { ...pool.candidates[id], ...over.candidates?.[id] }])),
    ladders: { ...pool.ladders, ...over.ladders },
    limits: { ...pool.limits, ...over.limits },
  };
}

// Picks the first usable step of a ladder. For reviews, a candidate from an author's company is used only
// when nothing else is left, and the review is then labelled low-trust for the master to re-check.
export function pickCandidate(config, ladder, { authorVendors = [], skip = new Set(), quota = readQuota(), now = Date.now() } = {}) {
  const steps = config.ladders[ladder];
  if (!steps) throw new Error(`unknown ladder ${ladder}`);
  const usable = steps.filter((s) => config.candidates[s.use] && !config.candidates[s.use].disabled
    && !skip.has(s.use) && !isBlocked(s.use, quota, now));
  const other = usable.find((s) => !authorVendors.includes(config.candidates[s.use].vendor));
  if (other) return { ...other, cand: config.candidates[other.use], lowTrust: false };
  const isReview = ladder.startsWith('review');
  if (usable[0]) return { ...usable[0], cand: config.candidates[usable[0].use], lowTrust: isReview };
  return null;
}

// ---------- Codex budget mode ----------
// Claude Pro refills every 5 hours; the free Codex plan has one window (30 days) and then stops until it resets.
// So Claude carries the base load and Codex is spent where a second company's eyes matter most, more freely
// only when the window would otherwise end with quota left over.
export const MODES = ['surplus', 'normal', 'low', 'out'];

export function budgetMode(config, { budget, quota, loginAt = codexLoginAt(), now = Date.now() } = {}) {
  if (MODES.includes(config.budget)) return { mode: config.budget, forced: true, budget: null };
  if (quota === undefined) { releaseCodexAfterLogin({ loginAt }); quota = readQuota(); }
  const ignoreBefore = Math.max(quota.codex?.budgetIgnoreBefore ?? 0, loginAt);
  const b = budget === undefined ? readCodexBudget({ ignoreBefore, now }) : budget;
  const L = config.limits;
  if (isBlocked('codex', quota, now) || config.candidates.codex?.disabled) return { mode: 'out', budget: b };
  if (!b) return { mode: 'normal', budget: null };
  if (b.usedPercent >= (L.codexOutPercent ?? 98)) return { mode: 'out', budget: b };
  if (b.usedPercent >= (L.codexLowPercent ?? 85)) return { mode: 'low', budget: b };
  if (b.resetsAt && b.windowMinutes) {
    const elapsed = 100 * (1 - (b.resetsAt - now) / (b.windowMinutes * 60e3));
    if (b.usedPercent + (L.codexSurplusMargin ?? 25) < elapsed) return { mode: 'surplus', budget: b };
  }
  return { mode: 'normal', budget: b };
}

// Which ladders a task uses. review null = the gate is the last check; defer = queue a cross-company review
// for later (kit.mjs deep-review pending), so running out of Codex never stops the work.
export function route(size = 'lite', mode = 'normal', { forceReview = false } = {}) {
  const codexWrites = mode === 'surplus';
  const r = { code: codexWrites ? 'code' : 'code-claude', codeHard: codexWrites ? 'code-hard' : 'code-claude', review: 'review', defer: false };
  if (size === 'quick') r.review = null;
  else if (size === 'lite' && (mode === 'low' || mode === 'out')) { r.review = null; r.defer = true; }
  else if (size === 'full' && mode === 'out') { r.review = 'review-claude'; r.defer = true; }
  if (forceReview && !r.review) { r.review = mode === 'out' ? 'review-claude' : 'review'; r.defer = mode === 'out'; }
  return r;
}

export function describeBudget(m) {
  const b = m.budget;
  const used = b ? `${Math.round(b.usedPercent)}% 사용` : '사용량 기록 없음';
  const reset = b?.resetsAt ? `, ${new Date(b.resetsAt).toLocaleDateString('ko-KR')} 초기화` : '';
  const label = { surplus: '여유(Codex가 작성)', normal: '보통(Claude 작성, Codex 검수)', low: '부족(Lite는 게이트만, 교차 검수는 보류)', out: '소진(Codex 안 씀, 교차 검수는 보류)' }[m.mode];
  return `[kit] Codex: ${used}${reset} → 모드 ${label}${m.forced ? ' (kit.json에서 고정)' : ''}`;
}

// ---------- invoking one CLI ----------
function agyExe() {
  const p = path.join(process.env.LOCALAPPDATA ?? '', 'agy', 'bin', 'agy.exe');
  return fs.existsSync(p) ? p : 'agy';
}

// Special characters are wrapped in [ ] instead of backslash-escaped: agy rejects backslashes in inline
// --settings JSON, and [ ] works the same in a settings file.
export function commandRule(command) {
  const body = command.trim().replace(/[.*+?()[\]{}|$^]/g, (c) => `[${c}]`);
  return `command(regex:^${body}( .*)?$)`;
}

// AI-NOTE: agy --settings REPLACES the permissions of ~/.gemini/antigravity-cli/settings.json instead of
// merging (seen 2026-11-26: a globally allowed `git status` was auto-denied, and one denied command ends the
// whole headless run). So the session file carries the global allow/deny lists plus the gate commands.
export function agySettings(config, globalFile = path.join(process.env.USERPROFILE ?? process.env.HOME ?? '', '.gemini', 'antigravity-cli', 'settings.json')) {
  const global = readJson(globalFile, {});
  const perms = global.permissions ?? {};
  return { permissions: {
    allow: [...new Set([...(perms.allow ?? []), ...config.gate.map(commandRule), ...config.agyAllow])],
    deny: perms.deny ?? [],
  } };
}

function buildInvocation(step, role, { root, promptFile, outFile, timeoutSec, config }) {
  const { cand } = step;
  const effort = step.effort ?? 'medium';
  const short = SHORT_INSTRUCTION(path.relative(root, promptFile).replaceAll('\\', '/'));
  if (cand.kind === 'agy') {
    const args = ['-p', short, '--model', cand.model.replace('{effort}', effort),
      '--mode', role === 'work' ? 'accept-edits' : 'plan', '--print-timeout', `${Math.max(60, timeoutSec - 30)}s`];
    if (role === 'work') {
      const file = path.join(path.dirname(promptFile), 'agy-settings.json');
      fs.writeFileSync(file, JSON.stringify(agySettings(config), null, 2), 'utf8');
      args.push('--settings', file);
    }
    return { cmd: agyExe(), args, output: (r) => r.stdout };
  }
  if (cand.kind === 'codex') {
    // AI-NOTE: the default "elevated" Windows sandbox fails to start commands on this PC -> unelevated.
    const args = ['exec', '-s', role === 'work' ? 'workspace-write' : 'read-only', '--skip-git-repo-check',
      '-c', 'windows.sandbox="unelevated"', '-c', `model_reasoning_effort="${effort}"`, '-C', root, '-o', outFile, short];
    return { cmd: 'codex', args, output: () => (fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '') };
  }
  if (cand.kind === 'command') {   // generic CLI, used by the kit's own tests
    const fill = (s) => s.replaceAll('{prompt}', short).replaceAll('{promptFile}', promptFile).replaceAll('{out}', outFile).replaceAll('{role}', role);
    return { cmd: fill(cand.command[0]), args: cand.command.slice(1).map(fill), output: (r) => r.stdout };
  }
  throw new Error(`candidate kind ${cand.kind} cannot be invoked`);
}

// Tries ladder steps until one gives an answer. Returns {status:'ok'|'handoff'|'none', step, text, attempts}.
async function invoke(root, ctx, ladder, role, promptText, log) {
  const config = ctx.config;
  const skip = new Set();
  const attempts = [];
  fs.mkdirSync(ctx.workDir, { recursive: true });
  const promptFile = path.join(ctx.workDir, `${role}-prompt.md`);
  fs.writeFileSync(promptFile, promptText, 'utf8');
  for (;;) {
    const step = pickCandidate(config, ladder, { authorVendors: role === 'review' ? ctx.authorVendors : [], skip });
    if (!step) return { status: 'none', attempts };
    if (step.cand.kind === 'handoff') return { status: 'handoff', step, promptFile, attempts };
    const timeoutSec = role === 'work' ? config.limits.workTimeoutSec : config.limits.reviewTimeoutSec;
    let triedAgain = false;
    for (;;) {
      const outFile = path.join(ctx.workDir, `${role}-${step.use}-${Date.now()}.out.txt`);
      const inv = buildInvocation(step, role, { root, promptFile, outFile, timeoutSec, config });
      log(`  -> ${role}: ${step.use}${step.effort ? ` (${step.effort})` : ''}${step.lowTrust ? ' [low-trust: same company as the author]' : ''}`);
      const activity = startActivity({ service: step.cand.service, role: role === 'work' ? 'worker' : 'reviewer', model: step.use, project: path.basename(root), task: ctx.task.id, stage: role });
      const r = await run(inv.cmd, inv.args, { cwd: root, timeoutSec });
      stopActivity(activity);
      ctx.task.calls = (ctx.task.calls ?? 0) + 1;
      const text = inv.output(r) ?? '';
      if (!fs.existsSync(outFile)) fs.writeFileSync(outFile, `${text}\n\n--- stderr ---\n${r.stderr}`, 'utf8');
      const kind = classify({ ...r, stdout: text }, { changed: role === 'work' && changedPaths(root).length > 0 });
      attempts.push({ use: step.use, result: kind, ms: r.ms });
      if (kind === 'ok') return { status: 'ok', step, text, attempts };
      log(`     ${step.use}: ${kind} (exit ${r.code}) ${tail(r.stderr || text, 3).replace(/\n/g, ' | ')}`);
      if (kind === 'quota' || kind === 'auth') {
        const hours = step.cand.blockHours?.[kind] ?? 5;
        // A used-up Codex window is blocked until its real reset time, not for a guessed number of hours.
        const until = kind === 'quota' && step.cand.kind === 'codex' ? readCodexBudget()?.resetsAt ?? null : null;
        const b = blockCandidate(step.use, hours, `${kind}: ${tail(r.stderr || text, 2)}`, until);
        log(`     ${step.use} blocked until ${b.blockedUntil} (after switching accounts: kit.mjs unblock ${step.use})`);
      } else if (kind === 'denied') {
        log('     a command outside the allow list was denied. If the worker needs it, add a rule to "agyAllow" in workflow/kit.json.');
      } else if ((kind === 'rate' || kind === 'empty' || kind === 'transient') && !triedAgain) {
        triedAgain = true;
        if (kind !== 'empty') await new Promise((res) => setTimeout(res, kind === 'rate' ? 60_000 : 15_000));
        continue;   // same candidate once more
      }
      if (role === 'work' && changedPaths(root).length > 0 && kind !== 'ok') {
        log(`     WARNING: ${step.use} failed but left changes in the working tree; the next candidate continues from them.`);
      }
      break;
    }
    skip.add(step.use);
  }
}

// ---------- diff for reviewers ----------
export function writeDiff(root, base, file) {
  // Kit updates committed in the middle of a task must not show up as the worker's change.
  let diff = git(root, ['diff', base, '--', '.', ':(exclude).work', ':(exclude)workflow/kit', ':(exclude).claude', ':(exclude)workflow/backlog.json'], { allowFail: true });
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter((p) => p && !/^(\.work|workflow\/kit|\.claude)\//.test(p));
  for (const p of untracked) {
    diff += '\n' + git(root, ['diff', '--no-index', '--', '/dev/null', p], { allowFail: true });
  }
  fs.writeFileSync(file, diff.trim() + '\n', 'utf8');
  return file;
}

// ---------- review bookkeeping ----------
// Applies one review answer to the task. Returns the effective verdict.
export function applyReview(task, text, { by, lowTrust = false, round }) {
  let verdict = parseVerdict(text);
  if (!verdict) return { verdict: null };
  const fresh = parseIssues(text).map((i) => ({ ...i, id: `R${round}-${i.id}`, status: 'open', round }));
  const resolved = new Set(parseResolved(text));
  const newBlocking = fresh.filter((i) => i.severity === 'blocking');
  task.issues ??= [];
  for (const old of task.issues) {
    if (old.status !== 'open') continue;
    // An APPROVE with no new blocking issue means the reviewer accepts the old ones as fixed.
    if (resolved.has(old.id) || (verdict === 'APPROVE' && newBlocking.length === 0)) old.status = 'resolved';
  }
  task.issues.push(...fresh);
  const openBlocking = task.issues.filter((i) => i.status === 'open' && i.severity === 'blocking');
  // AI-NOTE: a reviewer that says APPROVE but lists a new blocking issue contradicts itself -> REVISE.
  if (verdict === 'APPROVE' && openBlocking.length) verdict = 'REVISE';
  task.reviews.push({ round, by, verdict, blocking: newBlocking.length, notes: fresh.length - newBlocking.length, lowTrust, at: new Date().toISOString() });
  return { verdict, openBlocking };
}

// ---------- the loop ----------
export async function cycle(root, taskId, { log = console.log, authoredBy = null, forceReview = false } = {}) {
  const config = loadConfig(root);
  const b = B.load(root);
  const task = B.getTask(b, taskId);
  const epic = b.epics.find((e) => e.id === task.epic);
  const workDir = path.join(root, '.work', task.id);
  const budget = budgetMode(config);
  const plan = route(task.size, budget.mode, { forceReview });
  log(describeBudget(budget));
  const ctx = { config, task, workDir, authorVendors: task.authorVendors ?? [], plan };
  const save = () => { task.authorVendors = ctx.authorVendors; B.save(root, b); };
  const result = (code, extra) => { save(); return { code, task: task.id, ...extra }; };

  if (!task.base) {
    const dirty = changedPaths(root);
    if (dirty.length) return result(EXIT.USAGE, { message: `working tree is not clean (${dirty.slice(0, 5).join(', ')}). Commit or stash first so the diff only shows this task.` });
    task.base = git(root, ['rev-parse', 'HEAD']);
  }
  B.setStatus(task, 'doing');
  save();

  let skipWork = Boolean(authoredBy);
  if (authoredBy) {
    ctx.authorVendors = [...new Set([...ctx.authorVendors, config.candidates[authoredBy]?.vendor ?? 'anthropic'])];
    task.author = task.author && task.author !== authoredBy ? `${task.author}+${authoredBy}` : authoredBy;
  }

  for (;;) {
    const revisions = task.reviews.filter((r) => r.verdict === 'REVISE').length;
    if (revisions >= config.limits.maxReviewRounds) {
      B.setStatus(task, 'blocked');
      return result(EXIT.ESCALATE, { message: `${revisions} review rounds without approval. The master decides (see open issues in backlog.json).` });
    }
    const open = (task.issues ?? []).filter((i) => i.status === 'open' && i.severity === 'blocking');
    let feedback = open.length ? issuesFeedback(open) : '';
    const ladder = revisions >= config.limits.escalateAfterRevisions ? plan.codeHard : plan.code;

    // work + gate, with gate retries that do not count as review rounds
    for (let g = 0; ; g++) {
      if (!skipWork) {
        log(`[${task.id}] work (${ladder})${feedback ? ' with feedback' : ''}`);
        const w = await invoke(root, ctx, ladder, 'work', workPrompt({ task, epic, gate: config.gate, feedback }), log);
        if (w.status === 'none') return result(EXIT.NO_CANDIDATE, { message: 'no coding candidate is available (quota/auth/errors).', attempts: w.attempts });
        if (w.status === 'handoff') return result(EXIT.HANDOFF, { agent: w.step.cand.agent, promptFile: w.promptFile, then: `node workflow/kit/kit.mjs cycle ${task.id} --authored-by ${w.step.use}${forceReview ? ' --review' : ''}` });
        ctx.authorVendors = [...new Set([...ctx.authorVendors, w.step.cand.vendor])];
        task.author = w.step.use;
        save();
        const blockedLine = w.text.split(/\r?\n/).find((l) => /^\s*BLOCKED:/.test(l));
        if (blockedLine && changedPaths(root).length === 0) { B.setStatus(task, 'blocked'); return result(EXIT.BLOCKED, { message: blockedLine.trim() }); }
      }
      skipWork = false;
      if (!changedPaths(root).length) {
        B.setStatus(task, 'blocked');
        return result(EXIT.BLOCKED, { message: 'the worker finished but changed nothing.' });
      }
      if (!config.gate.length) break;
      log(`[${task.id}] gate: ${config.gate.join(' && ')}`);
      const gr = await runGate(root, config.gate, config.limits.gateTimeoutSec);
      if (gr.ok) { log('  gate passed'); break; }
      log(`  gate FAILED: ${gr.command}`);
      fs.mkdirSync(workDir, { recursive: true });
      fs.writeFileSync(path.join(workDir, 'gate-fail.txt'), gr.output, 'utf8');
      if (g >= config.limits.gateRetries) { B.setStatus(task, 'blocked'); return result(EXIT.GATE, { message: `gate still fails after ${g + 1} tries`, output: tail(gr.output, 15) }); }
      feedback = gateFeedback(gr);
    }

    if (!plan.review) {
      // Quick tasks, or Lite tasks while Codex is low: the passed gate is the last check.
      if (plan.defer) task.crossReview = 'pending';
      return result(EXIT.OK, { verdict: 'GATE_ONLY', mode: budget.mode, crossReview: task.crossReview ?? null, next: `node workflow/kit/kit.mjs commit ${task.id}` });
    }
    const rv = await reviewStep(root, ctx, b, epic, log);
    if (rv.code === EXIT.OK && (plan.defer || rv.extra.lowTrust)) { task.crossReview = 'pending'; rv.extra.crossReview = 'pending'; }
    if (rv.code !== EXIT.REVISE) return result(rv.code, rv.extra);
  }
}

async function reviewStep(root, ctx, b, epic, log) {
  const { task, config } = ctx;
  const ladder = ctx.plan?.review ?? 'review';
  B.setStatus(task, 'review');
  const round = task.reviews.length + 1;
  const diffFile = writeDiff(root, task.base, path.join(ctx.workDir, 'diff.patch'));
  const open = (task.issues ?? []).filter((i) => i.status === 'open' && i.severity === 'blocking');
  const prompt = reviewPrompt({ task, epic, base: task.base, diffFile: path.relative(root, diffFile).replaceAll('\\', '/'), gate: config.gate, openIssues: open, round });
  log(`[${task.id}] review round ${round}`);
  for (let tries = 0; tries < 3; tries++) {
    const r = await invoke(root, ctx, ladder, 'review', prompt, log);
    if (r.status === 'none') return { code: EXIT.NO_CANDIDATE, extra: { message: 'no reviewer is available.', attempts: r.attempts } };
    if (r.status === 'handoff') {
      return { code: EXIT.HANDOFF, extra: { agent: r.step.cand.agent, promptFile: r.promptFile, then: `node workflow/kit/kit.mjs review ${task.id} --from-file <saved answer> --by ${r.step.use}` } };
    }
    const out = applyReview(task, r.text, { by: r.step.use, lowTrust: r.step.lowTrust, round });
    if (!out.verdict) { log(`  ${r.step.use}: no VERDICT on the first line, trying again`); continue; }
    return finishReview(task, out, r.step);
  }
  return { code: EXIT.BLOCKED, extra: { message: 'reviewers kept answering without a VERDICT line.' } };
}

function finishReview(task, out, step) {
  const lowTrust = Boolean(step?.lowTrust);
  if (out.verdict === 'APPROVE') return { code: EXIT.OK, extra: { verdict: 'APPROVE', by: step?.use, lowTrust, next: `node workflow/kit/kit.mjs commit ${task.id}` } };
  if (out.verdict === 'BLOCKED') { B.setStatus(task, 'blocked'); return { code: EXIT.BLOCKED, extra: { verdict: 'BLOCKED', by: step?.use } }; }
  return { code: EXIT.REVISE, extra: { verdict: 'REVISE', open: out.openBlocking.map((i) => i.id) } };
}

// Rebuilds wiki/OVERVIEW.md. With explain, a cheap model rewrites the explanation block, then the facts block
// is generated again so the model cannot leave wrong facts behind.
export async function map(root, { explain = false, log = console.log } = {}) {
  const M = await import('./map.mjs');
  const file = M.writeOverview(root);
  if (!explain) return { code: EXIT.OK, file };
  const config = loadConfig(root);
  const ctx = { config, task: { id: 'map', calls: 0 }, workDir: path.join(root, '.work', 'map'), authorVendors: [] };
  // Only a surplus Codex window pays for prose; otherwise a Claude subagent writes it and `kit.mjs map` re-checks facts.
  const ladder = budgetMode(config).mode === 'surplus' ? 'doc' : 'doc-claude';
  const r = await invoke(root, ctx, ladder, 'work', M.explainPrompt(), log);
  if (r.status === 'handoff') return { code: EXIT.HANDOFF, file, agent: r.step.cand.agent, promptFile: r.promptFile, then: 'node workflow/kit/kit.mjs map' };
  const text = fs.readFileSync(file, 'utf8');
  const kept = M.between(text, M.EXPLAIN);
  M.writeOverview(root);
  if (r.status !== 'ok') return { code: EXIT.NO_CANDIDATE, file, message: 'facts updated; no model was available to write the explanation.' };
  if (!kept) return { code: EXIT.BLOCKED, file, message: 'the model broke the explanation markers; the template was restored.' };
  return { code: EXIT.OK, file, by: r.step.use };
}

// Epic-end second look with Codex's built-in reviewer from the official codex-plugin-cc (used as a library, not
// installed as a Claude plugin, so nothing sits in Claude's context). It cannot take acceptance criteria, so it
// never replaces the per-task review; findings become new Quick tasks.
// AI-NOTE: 2026-11-26 trial on Windows: 48 s, found a stale-tooltip bug the per-task reviews had approved.
export function findCompanion() {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? '';
  const roots = [path.join(home, '.claude', 'plugins', 'marketplaces'), path.join(home, '.claude', 'plugins', 'cache')];
  for (const r of roots) {
    if (!fs.existsSync(r)) continue;
    for (const m of fs.readdirSync(r)) {
      for (const sub of [path.join(r, m, 'plugins', 'codex'), path.join(r, m, 'codex')]) {
        const p = path.join(sub, 'scripts', 'codex-companion.mjs');
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return null;
}

// The oldest base among tasks = the commit with the most commits after it.
function oldestBase(root, tasks) {
  let best = null; let most = -1;
  for (const t of tasks) {
    const n = Number(git(root, ['rev-list', '--count', `${t.base}..HEAD`], { allowFail: true }) || -1);
    if (n > most) { most = n; best = t.base; }
  }
  return best;
}

// `epicId` is an epic (E1) or "pending": every finished task whose cross-company review was deferred while
// Codex was low or used up, reviewed together in ONE Codex call.
export async function deepReview(root, epicId, { log = console.log } = {}) {
  const b = B.load(root);
  const pending = epicId === 'pending';
  const tasks = pending ? b.tasks.filter((t) => t.crossReview === 'pending' && t.status === 'done' && t.base)
    : b.tasks.filter((t) => t.epic === epicId && t.base);
  if (!tasks.length) return { code: pending ? EXIT.OK : EXIT.USAGE, message: pending ? 'no deferred cross review' : `no started task in epic ${epicId}` };
  const base = pending ? oldestBase(root, tasks) : tasks[0].base;
  const companion = findCompanion();
  if (!companion) return { code: EXIT.NO_CANDIDATE, message: 'codex-plugin-cc not found. Run: claude plugin marketplace add openai/codex-plugin-cc (no install needed)' };
  releaseCodexAfterLogin();
  if (isBlocked('codex')) return { code: EXIT.NO_CANDIDATE, message: 'codex is blocked by quota (kit.mjs status)' };
  log(`[${epicId}] deep review against ${base.slice(0, 7)} (codex built-in reviewer${pending ? `, deferred: ${tasks.map((t) => t.id).join(' ')}` : ''})`);
  const r = await run(process.execPath, [companion, 'review', '--base', base, '--scope', 'branch', '--wait'], { cwd: root, timeoutSec: 1200 });
  const text = `${r.stdout}`.replace(/^.*DEP0190.*\n|^.*trace-deprecation.*\n/gm, '');
  const report = text.slice(text.indexOf('# Codex Review') >= 0 ? text.indexOf('# Codex Review') : 0);
  const out = path.join(root, '.work', `deep-review-${epicId}.md`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, report, 'utf8');
  const kind = classify({ ...r, stdout: report }, { changed: false });
  if (kind === 'quota' || kind === 'auth') blockCandidate('codex', loadConfig(root).candidates.codex?.blockHours?.[kind] ?? 5, `${kind}: deep review`);
  if (kind !== 'ok') return { code: EXIT.NO_CANDIDATE, message: `deep review failed (${kind})`, file: out };
  const findings = (report.match(/^- \[P\d\]/gm) ?? []).length;
  if (pending) {
    for (const t of tasks) t.crossReview = 'done';
    B.save(root, b);
  }
  console.log(report.trim());
  return { code: EXIT.OK, file: out, findings, ...(pending ? { tasks: tasks.map((t) => t.id) } : {}) };
}

// Records a review that the master obtained elsewhere (the Claude diff-reviewer subagent).
export function recordReview(root, taskId, text, by) {
  const b = B.load(root);
  const task = B.getTask(b, taskId);
  const config = loadConfig(root);
  const lowTrust = (task.authorVendors ?? []).includes(config.candidates[by]?.vendor);
  const out = applyReview(task, text, { by, lowTrust, round: task.reviews.length + 1 });
  if (!out.verdict) return { code: EXIT.USAGE, message: 'the first line is not a VERDICT line' };
  const r = finishReview(task, out, { use: by, lowTrust });
  if (r.code === EXIT.OK && lowTrust) { task.crossReview = 'pending'; r.extra.crossReview = 'pending'; }
  B.save(root, b);
  return { code: r.code, task: taskId, ...r.extra };
}

// Commits exactly the task's files (never git add -A), marks the task done, tags a finished epic.
export function commit(root, taskId, message) {
  const b = B.load(root);
  const task = B.getTask(b, taskId);
  const files = changedPaths(root);
  if (!files.length) return { code: EXIT.USAGE, message: 'nothing to commit' };
  const secret = files.filter((f) => /(^|\/)(\.env(\.[\w.-]+)?|[\w.-]*\.(pem|key|p12|pfx)|id_(rsa|ed25519)|credentials(\.json)?)$/i.test(f));
  if (secret.length) return { code: EXIT.BLOCKED, message: `refusing to commit secret-looking files: ${secret.join(', ')}. Add them to .gitignore or remove them.` };
  B.setStatus(task, 'done');
  B.save(root, b);
  git(root, ['add', '--', ...files, 'workflow/backlog.json']);
  const last = task.reviews.at(-1);
  const body = [`${message || `[${task.id}] ${task.title}`}`, '',
    `kit: author=${task.author ?? '?'} reviewer=${last?.by ?? 'none'}${last?.lowTrust ? ' (low-trust)' : ''} calls=${task.calls} reviews=${task.reviews.length}`].join('\n');
  git(root, ['commit', '-q', '-F', '-'], { input: body + '\n' });
  task.commit = git(root, ['rev-parse', '--short', 'HEAD']);
  let tag = null;
  if (task.epic && B.epicDone(b, task.epic)) {
    tag = `done/${task.epic}`;
    git(root, ['tag', '-f', tag]);
    b.epics.find((e) => e.id === task.epic).status = 'done';
  }
  B.save(root, b);   // the commit hash lands in backlog.json; it rides along with the next commit
  return { code: EXIT.OK, task: taskId, commit: task.commit, files, tag };
}
