// PreToolUse(Bash): rules that used to live only in prose.
// - git add -A / . / --all / -u  -> ask   (it can sweep the user's own uncommitted files into a commit)
// - git push                      -> ask   (push is always the user's decision)
// - git commit --no-verify        -> ask
// - adding secret-looking files   -> deny
import { readInput, emit, safe, gitParts } from './common.mjs';

const SECRET = /(^|[\s/\\])(\.env(\.[\w.-]+)?|[\w.-]*\.(pem|key|p12|pfx)|id_(rsa|ed25519)|credentials(\.json)?|settings\.local\.json)(\s|$)/i;

export function decide(command) {
  // chained commands are split and git global options dropped, so "cd x && git -C y push" is still seen
  for (const part of gitParts(command)) {
    if (!/^git\b/.test(part) && !/\bgit\s+(add|push|commit)\b/.test(part)) continue;
    if (/\bgit\s+add\b/.test(part)) {
      if (SECRET.test(part.replace(/!\S+/g, ''))) return ['deny', '비밀 정보로 보이는 파일(.env·키·credentials)은 커밋하지 않습니다.'];
      if (/\bgit\s+add\s+(.*\s)?(-A|--all|-u|--update|\.|\*)(\s|$)/.test(part)) {
        return ['ask', 'git add -A/. 는 사용자의 커밋 안 된 파일까지 담을 수 있습니다. 파일을 지정하거나 kit.mjs commit을 쓰세요.'];
      }
    }
    if (/\bgit\s+push\b/.test(part)) return ['ask', 'push는 사용자가 결정합니다.'];
    if (/\bgit\s+commit\b.*--no-verify/.test(part)) return ['ask', '--no-verify는 검사 훅을 건너뜁니다.'];
  }
  return null;
}

if (process.argv[1]?.endsWith('git-guard.mjs')) {
  safe(() => {
    const input = readInput();
    const d = decide(input.tool_input?.command);
    if (!d) return;
    emit({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: d[0], permissionDecisionReason: d[1] } });
  });
}
