---
name: kit-ship
description: 백로그 작업을 순서대로 구현→테스트 게이트→다른 회사 검수→커밋까지 진행한다. kit-task로 작업을 만든 뒤 사용자가 진행을 승인했을 때, 또는 "T3 진행해" 같은 요청에 사용.
allowed-tools: Read, Grep, Glob, Agent, Bash(node workflow/kit/kit.mjs:*), Bash(git diff:*), Bash(git log:*), Bash(git status:*)
---
# 작업 진행

현재 백로그: !`node workflow/kit/kit.mjs status`

작업 하나씩 순서대로 한다. 한 번에 여러 작업을 돌리지 않는다.

## 0. 누가 쓰고 누가 보나 (Codex 예산 모드, `kit.mjs`가 자동으로 고름)
Claude Pro는 5시간마다 차고 무료 Codex는 30일 창 하나뿐이라, Claude가 기본 작업자이고 Codex는 교차 검수에 아껴 쓴다.
`cycle` 첫 줄 `[kit] Codex: …% 사용 → 모드 …`가 지금 모드다.

| 크기 | 여유 | 보통 | 부족(85%+) | 소진(98%+·차단) |
|---|---|---|---|---|
| Quick | Codex 작성, 게이트만 | Claude 작성, 게이트만 | 같음 | 같음 |
| Lite | Codex 작성 → Claude 검수 | Claude 작성 → Codex 검수 | Claude 작성, 게이트만 + 교차 검수 보류 | 같음 |
| Full | Codex 작성 → Claude 검수 | Claude 작성 → Codex 검수 | 같음 | Claude 작성 → Claude 검수(저신뢰) + 보류 |

- 그래서 `kit-task`의 크기 분류가 곧 비용이다. 애매하면 작은 쪽(Quick/Lite)으로 나눈다.
- 꼭 LLM 검수를 받고 싶은 Quick은 `cycle <T#> --review`.
- 보류된 교차 검수는 Codex가 돌아오면(계정 전환 후 `kit.mjs unblock codex`, 또는 초기화 후) `kit.mjs deep-review pending` 한 번으로 몰아서 본다.

## 1. 루프 실행
`node workflow/kit/kit.mjs cycle <T#>` 를 **Bash `run_in_background: true`** 로 실행하고 완료 알림을 기다린다(작업자·검수자가 10~30분 걸릴 수 있음, 폴링 금지).
마지막 줄 `KIT_RESULT {...}`의 `code`로 다음을 정한다. 작업자·검수자 원문은 `.work/<T#>/`에 있다(필요할 때만 연다).

| code | 뜻 | 마스터가 할 일 |
|---|---|---|
| 0 | 검수 승인, 또는 `verdict: "GATE_ONLY"`(게이트만 통과) | `kit.mjs commit <T#>`. `lowTrust`가 true여도 diff를 직접 읽지 않는다(Claude 토큰 절약). 보고에 "교차 검수 보류"만 적는다 |
| 3 | 게이트(테스트) 재시도 후에도 실패 | `.work/<T#>/gate-fail.txt`를 읽고 원인 판단: spec 문제면 사용자와 정리, 아니면 cycle 재실행 |
| 4 | 쓸 수 있는 후보 없음(한도·인증) | `kit.mjs status`로 차단 목록을 보여 주고 사용자에게 선택지: 기다리기 / 다른 Codex 계정으로 로그인 후 `kit.mjs unblock codex` / `workflow/kit.json`에 `"budget": "out"`(Claude만으로 진행) |
| 6 | BLOCKED | `message`를 한국어로 설명하고 사용자와 정한다 |
| 7 | 검수 라운드 상한 | `kit.mjs task show <T#>`의 열린 issues와 diff를 직접 보고 판정. 지적이 틀렸으면 아래 3번처럼 마스터가 승인을 기록, 맞으면 spec을 고치거나 작업을 나눈다 |
| 8 | Claude에게 넘김 | 아래 2번 |

## 2. 핸드오프 (code 8)
- `agent: "implementer"` → implementer 서브에이전트에게 "`<promptFile>`을 읽고 그대로 수행"이라고 시킨다. 끝나면 `KIT_RESULT.then` 명령(`kit.mjs cycle <T#> --authored-by claude-implementer`)을 실행한다.
- `agent: "diff-reviewer"` → diff-reviewer 서브에이전트에게 같은 방식으로 시키고, 답 전체를 `.work/<T#>/review-claude.md`에 저장한 뒤 `kit.mjs review <T#> --from-file .work/<T#>/review-claude.md --by claude-reviewer`. code 0이면 commit, 5면 cycle 재실행.
- Claude가 쓴 코드는 Claude가 검수하지 않는다(kit.mjs가 막는다).

## 3. 마스터 판정 기록 (code 7에서 지적이 틀렸을 때만)
근거를 담아 `VERDICT: APPROVE` 첫 줄 + `RESOLVED: <ID들>` 형식으로 `.work/<T#>/review-master.md`를 쓰고 `kit.mjs review <T#> --from-file ... --by claude-reviewer`.

## 4. 작업마다 사용자 보고 (한국어 3~5줄)
무엇이 바뀌었나 / 누가 쓰고 누가 검수했나(`kit.mjs task show`의 author·reviews) / 호출 수 / 남은 note.
반려(REVISE)가 있었으면 `kit.mjs issues`로 예전 지적과 같은 종류인지 보고, 두 번째면 `kit-promote`를 한 줄 제안한다.

## 5. 에픽이 끝나면 (commit 결과에 `tag: done/E#`)
- 모드가 여유·보통이면 `node workflow/kit/kit.mjs deep-review E#`(Bash 백그라운드, 1~3분)로 에픽 전체 diff를 Codex 내장 검수기가 한 번 더 본다. 부족·소진이면 건너뛰고, 보류 목록이 있으면 Codex가 돌아왔을 때 `deep-review pending`으로 처리한다. 지적(`[P1]`·`[P2]`)이 타당하면 Quick 작업으로 만들어 이어서 처리한다. code 4(플러그인 없음·Codex 차단)면 건너뛴다.
- `kit-map` 스킬로 구조도(`wiki/OVERVIEW.md`)를 다시 만든다.
- **학습 슬롯** 3줄: 이번에 새로 나온 개념 1~2개와 왜 그렇게 했는지. 원하면 "이 모듈이 없으면 무엇이 깨질까?" 질문 하나.
- `.work/`의 해당 작업 폴더는 지워도 된다(남는 기록: 커밋, backlog.json).
