// PreToolUse(Bash) inside the `implementer` subagent only (registered in its frontmatter): workers never
// change git state. The master commits through kit.mjs.
// AI-NOTE: `disallowedTools: Bash(git add:*)` in agent frontmatter removed the WHOLE Bash tool (seen
// 2026-11-26: the implementer had no shell and could not run tests), so the rule lives in this hook instead.
import { readInput, emit, safe, gitParts } from './common.mjs';

export function workerDecision(command) {
  for (const part of gitParts(command)) {
    if (/^git\s+(add|commit|push|reset|checkout|stash|rebase|merge|tag|restore|clean|rm|mv)\b/.test(part)) {
      return '작업자는 git 상태를 바꾸지 않습니다(커밋은 마스터가 kit.mjs로 합니다). 파일만 수정하세요.';
    }
  }
  return null;
}

if (process.argv[1]?.endsWith('worker-guard.mjs')) {
  safe(() => {
    const reason = workerDecision(readInput().tool_input?.command);
    if (reason) emit({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
  });
}
