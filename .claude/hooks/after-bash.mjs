// PostToolUse(Bash): when `kit.mjs commit` tags a finished epic (done/<epic>), remind the master once per
// session to offer /wiki-save. Replaces a CLAUDE.md rule the model had to remember.
import fs from 'node:fs';
import path from 'node:path';
import { readInput, projectDir, workDir, emit, safe } from './common.mjs';

safe(() => {
  const input = readInput();
  const out = JSON.stringify(input.tool_response ?? '');
  const m = out.match(/"tag\\?"\s*:\s*\\?"(done\/[\w.-]+)/);
  if (!m) return;
  const marker = path.join(workDir(projectDir(input)), `.wiki-save-offered-${input.session_id ?? 'x'}`);
  if (fs.existsSync(marker)) return;
  fs.writeFileSync(marker, m[1]);
  emit({ hookSpecificOutput: { hookEventName: 'PostToolUse',
    additionalContext: `에픽이 끝났습니다(${m[1]} 태그). 다른 프로젝트에도 쓸 교훈(해결한 에러·함정·설계 이유)이 있었다면 사용자에게 "/wiki-save로 LLMWiki에 남길까요?"라고 한 줄만 제안하세요. 이 세션에서는 다시 제안하지 않습니다.` } });
});
