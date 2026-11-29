#!/usr/bin/env node
// Agent kit CLI. Run from anywhere inside the project:  node workflow/kit/kit.mjs <command>
// The last output line is always "KIT_RESULT {json}" so the master can read the outcome without parsing prose.
import fs from 'node:fs';
import { findRoot, readQuota, blockCandidate, unblockCandidate } from './lib.mjs';
import * as B from './backlog.mjs';
import { cycle, recordReview, commit, map, deepReview, loadConfig, budgetMode, describeBudget, EXIT } from './dispatch.mjs';

const HELP = `usage: node workflow/kit/kit.mjs <command>
  status                                   backlog summary + blocked candidates
  epic add "<title>" [--spec specs/E1.md]
  task add "<title>" [--epic E1] [--size quick|lite|full] [--accept "<criterion>"]...
  task set <T1> status=<todo|doing|review|done|blocked> [base=]   (base= restarts the diff at the next cycle)
  task show <T1>
  cycle <T1> [--authored-by claude-implementer] [--review]   work -> gate -> cross-vendor review -> rework, up to the round limit
                                           (who writes/reviews follows the Codex budget mode; --review forces an LLM review)
  review <T1> --from-file <answer.md> --by <candidate>   record a review done by a Claude subagent
  commit <T1> [-m "<message>"]             commit only this task's files; tags done/<epic> when the epic is finished
  issues                                   every review issue in the backlog, grouped by file (to spot repeats for kit-promote)
  map [--explain]                          rebuild wiki/OVERVIEW.md (facts from code; --explain lets a cheap model write the explanation)
  deep-review <E1|pending>                 Codex built-in reviewer over a whole epic, or over every task whose cross review was deferred
  block <candidate> <hours> | unblock <candidate>
exit codes: 0 ok/approved, 2 usage, 3 gate failed, 4 no candidate, 5 revise, 6 blocked, 7 escalate to master, 8 handoff to a Claude subagent`;

function opts(argv) {
  const o = { _: [], accept: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--accept') o.accept.push(argv[++i]);
    else if (a === '--review' || a === '--explain') o[a.slice(2)] = true;   // flags without a value
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
    else if (a === '-m') o.m = argv[++i];
    else o._.push(a);
  }
  return o;
}

function done(res) {
  const { code, ...rest } = res;
  console.log(`KIT_RESULT ${JSON.stringify({ code, ...rest })}`);
  process.exit(code);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const o = opts(rest);
  if (!cmd || cmd === 'help' || cmd === '--help') { console.log(HELP); process.exit(cmd ? 0 : EXIT.USAGE); }
  const root = findRoot();
  const b = () => B.load(root);

  switch (cmd) {
    case 'status': {
      console.log(B.summary(b()));
      const q = readQuota();
      const now = Date.now();
      for (const [id, s] of Object.entries(q)) if (Date.parse(s.blockedUntil) > now) console.log(`[kit] 차단: ${id} ~ ${s.blockedUntil} (${(s.reason ?? '').slice(0, 80)})`);
      const m = budgetMode(loadConfig(root));
      console.log(describeBudget(m));
      const pending = b().tasks.filter((t) => t.crossReview === 'pending').map((t) => t.id);
      if (pending.length) console.log(`[kit] 교차 검수 보류: ${pending.join(' ')}${m.mode === 'out' ? '' : ' → kit.mjs deep-review pending 으로 한 번에 처리 가능'}`);
      return done({ code: EXIT.OK, mode: m.mode, pending: pending.length });
    }
    case 'epic': {
      if (o._[0] !== 'add') break;
      const bl = b();
      const e = B.addEpic(bl, { title: o._[1], spec: o.spec ?? null });
      B.save(root, bl);
      return done({ code: EXIT.OK, epic: e.id });
    }
    case 'task': {
      const bl = b();
      if (o._[0] === 'add') {
        const t = B.addTask(bl, { title: o._[1], epic: o.epic ?? null, size: o.size ?? 'lite', accept: o.accept });
        B.save(root, bl);
        return done({ code: EXIT.OK, task: t.id });
      }
      if (o._[0] === 'set') {
        const t = B.getTask(bl, o._[1]);
        for (const kv of o._.slice(2)) {
          const [k, v] = kv.split('=');
          if (k === 'status') B.setStatus(t, v);
          else if (['title', 'size', 'epic'].includes(k)) t[k] = v;
          else if (k === 'base' && !v) t.base = null;   // restart the diff from the next cycle's HEAD
          else throw new Error(`cannot set ${k}`);
        }
        B.save(root, bl);
        return done({ code: EXIT.OK, task: t.id, status: t.status });
      }
      if (o._[0] === 'show') { console.log(JSON.stringify(B.getTask(bl, o._[1]), null, 2)); return done({ code: EXIT.OK }); }
      break;
    }
    case 'cycle':
      return done(await cycle(root, o._[0], { authoredBy: o['authored-by'] ?? null, forceReview: Boolean(o.review) }));
    case 'review':
      if (!o['from-file'] || !o.by) break;
      return done(recordReview(root, o._[0], fs.readFileSync(o['from-file'], 'utf8'), o.by));
    case 'commit':
      return done(commit(root, o._[0], o.m));
    case 'issues': {
      const groups = new Map();
      for (const t of b().tasks) for (const i of t.issues ?? []) {
        // "src/a.ts:12 | problem | fix" -> group by "src/a.ts"
        const file = (i.text.split('|')[0].trim().match(/^[\w./-]+\.\w+/) ?? ['(file?)'])[0];
        if (!groups.has(file)) groups.set(file, []);
        groups.get(file).push(`  ${t.id} ${i.id} [${i.severity}/${i.status}] ${i.text.replace(/\s+/g, ' ').slice(0, 140)}`);
      }
      for (const [file, lines] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
        console.log(`${file} (${lines.length})\n${lines.join('\n')}`);
      }
      return done({ code: EXIT.OK, files: groups.size });
    }
    case 'deep-review':
      return done(await deepReview(root, o._[0]));
    case 'map':
      return done(await map(root, { explain: rest.includes('--explain') }));
    case 'block':
      blockCandidate(o._[0], Number(o._[1] ?? 5), 'manual');
      return done({ code: EXIT.OK, blocked: o._[0] });
    case 'unblock':
      unblockCandidate(o._[0]);
      return done({ code: EXIT.OK, unblocked: o._[0] });
  }
  console.log(HELP);
  done({ code: EXIT.USAGE, message: `bad command: ${[cmd, ...rest].join(' ')}` });
}

main().catch((e) => done({ code: EXIT.USAGE, message: e.message }));
