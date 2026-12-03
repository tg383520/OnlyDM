# agy 리팩터링 프롬프트 (E12 Claude 리팩터링 뒤 2차)

> 사용법: E12(T62~T66)가 커밋된 깨끗한 작업 트리에서 agy를 OnlyDM 폴더로 열고 아래 "프롬프트" 블록을 그대로 붙여 넣는다.
> 끝나면 Claude Code로 돌아와 "agy 리팩터링 검수해줘"라고 하면 게이트·검수·커밋을 한다.

## 프롬프트

```
너는 OnlyDM 프로젝트의 2차 리팩터링 작업자다. 1차 리팩터링(E12)은 이미 끝났다.
목표: 기능과 외형은 한 픽셀도 바꾸지 않고, 앱을 더 빠르고 가볍고 읽기 쉽게 만든다.

## 프로젝트
- Android 앱(Kotlin, android/app/src/main/java/app/onlydm/)이 WebView로 instagram.com DM만 보여 준다.
- inject/*.js 는 웹페이지에 주입되는 스크립트다. 순서는 inject/bundle-order.json, 묶는 곳은 InjectBundle.kt.
- 알림: DmListenerService가 Chrome의 인스타 웹 푸시 알림을 읽어 우리 알림으로 다시 띄운다.
- 먼저 AGENTS.md, wiki/OVERVIEW.md, specs/E12.md 를 읽어라.

## 반드시 지킬 것
1. 동작·외형 불변. 문구, 색, 배치, 알림 양식, 설정 항목을 바꾸지 마라.
2. 테스트(inject/*.test.js, android/app/src/test/)의 기대값을 바꾸거나 테스트를 지우지 마라. 이름·위치 이동만 허용.
3. git add/commit/push/reset/checkout/stash 를 실행하지 마라. 커밋은 마스터가 한다.
4. workflow/backlog.json, workflow/kit/ 는 건드리지 마라.
5. 새 라이브러리·빌드 도구를 추가하지 마라.
6. 디버그 기록(NotifDiag 등)에 이름·메시지 내용·ID를 남기지 마라. 구조만 기록한다.
7. 확실하지 않은 변경(동작이 바뀔 수 있는 것)은 하지 말고 보고서의 "제안"에만 적어라.
8. 깜빡임 방지 구조를 되돌리지 마라(E12 T67·T68, inject/settings.js).
   - 화면 배치는 주소(data-onlydm-page)가 아니라 실제 화면 요소에 붙인 표시(data-onlydm-hdr-on 등)를 기준으로 켜고 끈다. 인스타는 주소를 먼저 바꾸고 화면은 나중에 바꾸기 때문이다.
   - 표시를 붙이고 치우는 일은 MutationObserver 콜백 안에서 바로 한다(다음 화면을 그리기 전에 실행됨). 이것을 setTimeout·디바운스로 옮기면 인스타 원래 배치가 잠깐 보인다.
   - 새로 화면을 바꾸는 코드도 같은 원칙을 따른다: 가능하면 CSS로 첫 화면부터, 아니면 콜백 안에서 즉시. "이미 적용됨" 확인은 가볍게 유지한다.

## 볼 것 (1차에서 놓친 것 위주)
- 한 함수가 여러 일을 하는 곳, 깊은 if 중첩, 같은 일을 하는 코드가 두 곳 이상인 곳.
- 페이지가 바뀔 때마다·DOM이 바뀔 때마다 도는 코드(MutationObserver, setInterval, querySelectorAll)의 비용.
- 메인 스레드에서 하는 파일·비트맵·JSON 작업, 매번 다시 만드는 객체(정규식, Paint, JSONObject 등).
- 안 쓰는 함수·변수·리소스·권한(grep으로 정말 안 쓰는지 확인 후 삭제).
- Kotlin: 관용적 표현(scope 함수, when, data class), 널 처리 단순화. JS: 오래된 패턴 정리(var→const/let 등). 단, 실행 대상 WebView(Chrome 기반, 최신)에서 동작해야 한다.
- release 빌드의 proguard 규칙이 너무 넓거나 좁지 않은지(android/app/proguard-rules.pro). release는 지금 debug 키로 서명된다(의도된 임시 설정, 바꾸지 마라).
- 1차 검수에서 남은 메모: inject/openchat.js 미리보기 매칭에서 `weight(titleSpan)`(getComputedStyle)가 미리보기가 맞지 않는 행에도 실행된다. 필요할 때만 계산하도록 바꿀 수 있는지 봐라.

## 끝내기 전에
- 다음 두 명령을 실행해 모두 통과시켜라. 명령과 마지막 몇 줄을 보고서에 붙여라.
  npm test
  node scripts/android-build.mjs
- .work/agy-refactor-report.md 에 보고서를 써라:
  - 바꾼 것: 파일별 한두 줄(왜 빨라지거나 가벼워지는지)
  - 줄 수 변화: 바꾼 파일의 전/후 줄 수
  - 하지 않은 제안: 동작이 바뀔 위험이 있어 남긴 것
  - 실기기에서 확인할 화면·동작 목록
```
