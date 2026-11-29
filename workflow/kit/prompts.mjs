// Prompt texts for external workers and reviewers. English on purpose: AI-only text, fewer encoding issues.
// The master explains results to the user in Korean.

function criteria(task) {
  return task.acceptance?.length ? task.acceptance.map((a) => `- ${a}`).join('\n') : '- (none given: follow the spec)';
}

function taskBlock(task, epic) {
  return [
    '## Task',
    `${task.id}: ${task.title}`,
    `Size: ${task.size}. Spec: ${epic?.spec ?? '(none: the acceptance criteria below are the spec)'}`,
    'Acceptance criteria:',
    criteria(task),
  ].join('\n');
}

export function workPrompt({ task, epic, gate, feedback }) {
  return `You are the coding worker for task ${task.id} in this repository.
Read AGENTS.md (project facts and rules) before you start.

${taskBlock(task, epic)}
${feedback ? `\n## Fix this round\n${feedback}\n` : ''}
## Rules
- Change only what this task needs; spec requirements outside the acceptance criteria above belong to other tasks. Do not create new .md files unless the task asks for one.
- Before you finish, run the check command(s) yourself and fix the code until they pass: ${gate.join(' && ') || '(no check command configured)'}
- Never run git add, git commit, git push, git reset, git checkout or git stash.
- If the task cannot be done or the spec contradicts itself, stop and write one line starting with "BLOCKED:" and the reason.
- End with a short report: CHANGED (files), TESTS (command and result), NOTES (what the reviewer should know).
`;
}

export function gateFeedback(gateResult) {
  return `The check command failed after your change. Fix the code (change a test only if it is wrong for this task's spec).
Command: ${gateResult.command}${gateResult.timedOut ? ' (timed out)' : ''}
Last lines:
\`\`\`
${gateResult.output}
\`\`\``;
}

export function issuesFeedback(openIssues) {
  return `A reviewer found these blocking problems. Fix every one of them:\n${openIssues.map((i) => `- ${i.id}: ${i.text}`).join('\n')}`;
}

export function reviewPrompt({ task, epic, base, diffFile, gate, openIssues, round }) {
  const rereview = openIssues.length > 0;
  return `You are reviewing a change that another AI made for task ${task.id}. Do not modify any files.
Read AGENTS.md for project facts.

${taskBlock(task, epic)}

## The change (review round ${round})
Base commit: ${base}. Full diff including new files: ${diffFile}. You may also run \`git diff ${base}\` and open any file.
Automatic checks already PASSED: ${gate.join(' && ') || '(none configured)'}. Do not judge whether tests run; judge whether the change is correct and meets the acceptance criteria.
Judge only THIS task's acceptance criteria. The spec may list requirements that belong to other tasks of the epic; a missing one of those is never blocking (mention it as a note at most).
${rereview ? `
## Previously reported blocking issues
${openIssues.map((i) => `- ${i.id}: ${i.text}`).join('\n')}
For each one, check whether the current code resolves it and list the resolved IDs on the RESOLVED line.
Report only NEW blocking problems as new issues. Do not repeat old issues and do not add notes.
` : `
## How to review
First think of 7-10 candidate problems (logic, edge values, missing acceptance criteria, error handling, callers that break).
Then keep only the ones that are real after you check the code.
`}
## Severity
blocking = a bug, an acceptance criterion not met, a regression, data loss, a security hole, or a broken build.
note = everything else. Style, naming, wording, comments and language choice are never blocking.

## Output format (the first line must be the verdict, nothing before it)
VERDICT: APPROVE | REVISE | BLOCKED
ISSUES:
- [B1] blocking | path:line | problem | suggested fix
- [N1] note | path:line | problem
RESOLVED: ${rereview ? openIssues.map((i) => i.id).join(', ') + ' (only the ones that are fixed)' : '(leave empty in round 1)'}
Use APPROVE when no blocking issue is open. Use BLOCKED only when you cannot review at all, and say why.
`;
}

export const SHORT_INSTRUCTION = (file) =>
  `Read the file ${file} and do exactly what it says. Work in the current repository.`;
