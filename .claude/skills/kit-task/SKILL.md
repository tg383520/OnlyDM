---
name: kit-task
description: 새 기능·수정 요청을 Quick/Lite/Full로 분류하고, 필요하면 질문으로 요구를 좁혀 짧은 spec을 쓴 뒤 workflow/backlog.json에 에픽·작업을 만든다. 사용자가 이 프로젝트에 새 작업을 요청할 때 사용.
allowed-tools: Read, Write, Edit, Glob, Grep, AskUserQuestion, Bash(node workflow/kit/kit.mjs:*), Bash(git status:*), Bash(git add specs/*:*), Bash(git add workflow/backlog.json:*), Bash(git commit:*)
---
# 작업 만들기

현재 백로그: !`node workflow/kit/kit.mjs status`

## 1. 크기 분류 (사용자에게 한 줄로 알리고 다르면 고치게 한다)
| 크기 | 기준 | spec |
|---|---|---|
| Quick | 버그·문구·설정·작은 리팩터. 파일 1~3개, 완료 기준을 1~2줄로 말할 수 있음 | 없음. 작업의 `--accept`가 spec |
| Lite | 작은 기능 1개 | `specs/E<n>.md` 카드 20줄 이하 |
| Full | 큰 기능 또는 여러 기능 묶음 | `specs/E<n>.md` 40줄 이하 + 작업 N개 |

## 2. 요구 좁히기 (Lite·Full)
- AskUserQuestion으로 한 번에 1~3개씩 묻는다. 코드를 읽어 알 수 있는 것은 묻지 않는다.
- 사용자가 고를 수 있게 선택지를 주고, 추천안을 첫 번째에 둔다.
- "범위 밖"을 꼭 한 번 확인한다(무엇을 안 만들지).

## 3. spec 카드 (한국어, 요구 ID와 식별자는 영어 그대로)
```
# E<n> <제목>
## 목표      (1~2줄, 왜 필요한가)
## 범위      R1, R2 … (검증 가능한 문장)
## 범위 밖   X1, X2 …
## 주의      (호환성·성능·보안, 없으면 생략)
```

## 4. 백로그에 넣기
```
node workflow/kit/kit.mjs epic add "<제목>" --spec specs/E<n>.md      # Quick 단독이면 생략 가능
node workflow/kit/kit.mjs task add "<작업 제목>" --epic E<n> --size lite --accept "<R1을 확인하는 문장>" --accept "..."
```
- 작업 하나 = 한 번에 검수할 수 있는 크기(대략 파일 5개·diff 300줄 이하). 크면 나눈다.
- 작업은 실행 순서대로 만든다. 뒤 작업이 앞 작업에 기대도 된다.
- `--accept`는 테스트나 diff로 확인할 수 있는 문장으로 쓴다.

## 5. 커밋하고 넘기기
`kit.mjs cycle`은 깨끗한 작업 트리에서만 시작하므로 spec과 백로그를 먼저 커밋한다.
```
git add specs/E<n>.md workflow/backlog.json && git commit -m "[E<n>] spec과 작업 <k>개"
```
그다음 만든 작업 목록을 3~5줄로 보여 주고 "`kit-ship`으로 진행할까요?"라고 묻는다.
