---
name: kit-map
description: 프로젝트 1페이지 구조도(wiki/OVERVIEW.md)를 다시 만들어 보여 준다. "전체 구조 보여줘", "이 프로젝트 어떻게 생겼어?", 에픽이 끝났을 때 사용.
allowed-tools: Read, Bash(node workflow/kit/kit.mjs:*), Bash(git add wiki/OVERVIEW.md:*), Bash(git commit:*)
---
# 구조도 다시 만들기

1. `node workflow/kit/kit.mjs map --explain`을 Bash `run_in_background: true`로 실행하고 완료 알림을 기다린다(1~5분).
   - 사실 부분(폴더·진입점·import 그래프)은 스크립트가 코드에서 뽑는다. 설명 부분은 Codex 예산이 "여유"일 때만 Codex low가 쓰고, 아니면 code 8로 넘어온다. 어느 쪽이든 그 뒤 사실 부분을 다시 생성해 덮어쓴다.
   - code 8: `implementer` 서브에이전트에게 "`<promptFile>`을 읽고 설명 블록만 고쳐라"라고 시킨 뒤 `KIT_RESULT.then`(`kit.mjs map`)을 실행해 사실 부분을 다시 덮어쓴다.
   - code 4(후보 없음)면 사실 부분만 갱신된 것이다. 설명은 그대로 둔다.
2. `wiki/OVERVIEW.md`를 읽고 사용자에게 한국어로 5줄 이내 요약: 이 앱이 하는 일, 핵심 모듈 2~3개, 이번에 바뀐 점.
3. 학습 질문 하나를 붙인다(예: "`<모듈>`이 없으면 무엇이 깨질까요?"). 답은 사용자가 원할 때만.
4. 변경을 커밋한다: `git add wiki/OVERVIEW.md && git commit -m "[map] 구조도 갱신"`.
