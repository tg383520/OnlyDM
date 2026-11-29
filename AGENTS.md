<!-- agent-kit:start (agent kit v2; install.mjs replaces only this block) -->
## Rules for every agent
- Task state lives in `workflow/backlog.json`. Do not edit it by hand; `node workflow/kit/kit.mjs` does.
- Before you finish, run the check command(s) in `workflow/kit.json` ("gate") and make them pass. Show the command and its last lines.
- Stay inside the task you were given. Do not create new .md files unless the task asks for one.
- Only the master commits. Workers and reviewers never run git add, commit, push, reset, checkout or stash.
- Scratch output goes to `.work/` (ignored by git).
<!-- agent-kit:end -->
