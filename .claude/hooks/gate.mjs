// Stop hook of the `implementer` subagent (runs as SubagentStop): the subagent may not finish while the
// project's check commands fail. Exit 2 sends the failure back to the subagent so it keeps fixing.
// AI-NOTE: after 3 failed stops in a row it lets the subagent stop, so a broken test cannot loop forever;
// the master then sees the failure in the subagent's report and in `.work/gate-fail.txt`.
import fs from 'node:fs';
import path from 'node:path';
import { readInput, projectDir, workDir, safe } from './common.mjs';

safe(async () => {
  const input = readInput();
  const root = projectDir(input);
  const kitJson = path.join(root, 'workflow', 'kit.json');
  if (!fs.existsSync(kitJson)) return;
  const gate = JSON.parse(fs.readFileSync(kitJson, 'utf8')).gate ?? [];
  if (!gate.length) return;
  const lib = await import(new URL(`file:///${path.join(root, 'workflow', 'kit', 'lib.mjs').replaceAll('\\', '/')}`));
  const counter = path.join(workDir(root), `gate-count-${input.session_id ?? 'x'}`);
  const r = await lib.runGate(root, gate, 900);
  if (r.ok) { fs.rmSync(counter, { force: true }); return; }
  const n = (fs.existsSync(counter) ? Number(fs.readFileSync(counter, 'utf8')) : 0) + 1;
  fs.writeFileSync(counter, String(n));
  fs.writeFileSync(path.join(workDir(root), 'gate-fail.txt'), r.output);
  if (n >= 3) {
    process.stderr.write(`gate still failing after ${n} tries; stopping so the master can decide.\n`);
    return;
  }
  process.stderr.write(`The check command failed. Fix the code before you finish (try ${n}/3).\nCommand: ${r.command}\n${r.output}\n`);
  process.exit(2);
});
