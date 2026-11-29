// SessionStart: inject a five-line Korean backlog summary, so a new or compacted session knows where work stands
// without reading files.
import fs from 'node:fs';
import path from 'node:path';
import { readInput, projectDir, safe } from './common.mjs';

safe(async () => {
  const root = projectDir(readInput());
  const file = path.join(root, 'workflow', 'backlog.json');
  if (!fs.existsSync(file)) return;
  const B = await import(new URL(`file:///${path.join(root, 'workflow', 'kit', 'backlog.mjs').replaceAll('\\', '/')}`));
  const lib = await import(new URL(`file:///${path.join(root, 'workflow', 'kit', 'lib.mjs').replaceAll('\\', '/')}`));
  const lines = [B.summary(B.load(root))];
  const now = Date.now();
  for (const [id, s] of Object.entries(lib.readQuota())) {
    if (Date.parse(s.blockedUntil) > now) lines.push(`[kit] 한도 차단: ${id} (~${s.blockedUntil.slice(0, 16)})`);
  }
  process.stdout.write(lines.join('\n') + '\n');
});
