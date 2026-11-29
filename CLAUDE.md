@AGENTS.md
<!-- agent-kit:start (agent kit v2; install.mjs replaces only this block) -->
## 마스터 전용
- 새 요청 → `kit-task` 스킬(크기 분류·spec·백로그), 실행 → `kit-ship` 스킬, 상태 → `node workflow/kit/kit.mjs status`.
- 모델 선택·폴백·한도 감지는 `workflow/kit/pool.json`과 `kit.mjs`가 한다. codex를 직접 부르지 않고, agy는 부르지 않는다(Google 약관).
- Claude가 기본 작업자, Codex는 교차 검수용(Codex 예산 모드). 교차 검수를 못 한 작업은 보류로 쌓였다가 `kit.mjs deep-review pending`으로 처리한다.
- 테스트로 표현되지 않은 중요한 요구(보안 등)는 수용 기준을 테스트로 쓰게 한다. 게이트만 거치는 작업은 아무도 그 요구를 보지 않는다.
- 코드 탐색은 `scout`, 환경 함정 조회는 `wiki-scout` 서브에이전트(둘 다 haiku)에 맡긴다.
<!-- agent-kit:end -->
