# agy 보안 검사 프롬프트 (Claude 1차 검사 뒤 2차)

> 사용법: 깨끗한 작업 트리에서 agy를 OnlyDM 폴더로 열고 아래 "프롬프트" 블록을 그대로 붙여 넣는다.
> 끝나면 Claude Code로 돌아와 "agy 보안 검사 결과 검수해줘"라고 하면 두 결과를 합쳐 고칠 작업을 만든다.
> 이 검사는 읽기 전용이다. 코드를 고치지 않는다.

## 프롬프트

```
너는 OnlyDM 프로젝트의 보안 검사자다. 코드를 고치지 말고, 위협을 찾아 보고서만 써라.

## 프로젝트
- Android 앱(Kotlin, android/app/src/main/java/app/onlydm/)이 WebView로 instagram.com DM만 보여 준다. 사용자의 인스타 로그인 쿠키가 이 웹뷰에 있다.
- inject/*.js 는 인스타 페이지에 주입되는 스크립트다(순서 inject/bundle-order.json, 묶기 InjectBundle.kt).
- 앱↔페이지 다리: WebViewCompat.addWebMessageListener("onlydmNative"), 명령 해석은 BridgeCommand.kt.
- 알림: DmListenerService(알림 접근 권한)가 Chrome의 인스타 웹 푸시를 읽고 지운 뒤 우리 알림으로 다시 띄운다. 이름이 없으면 ChatLookup이 숨은 웹뷰로 받은편지함 미리보기를 맞춰 이름을 찾는다.
- 원격 규칙: RemoteRules.kt가 GitHub raw의 JSON(데이터만)을 받아 검사 후 다음 시작에 쓴다.
- 먼저 AGENTS.md, wiki/OVERVIEW.md, android/app/src/main/AndroidManifest.xml 을 읽어라.

## 반드시 지킬 것
1. 소스 파일을 고치지 마라. 쓸 수 있는 파일은 .work/agy-security-report.md 하나뿐이다.
2. git add/commit/push/reset/checkout/stash 를 실행하지 마라.
3. 인스타그램 서버나 다른 사람 계정에 요청을 보내 공격을 시험하지 마라. 코드 읽기와 로컬 테스트(npm test 등)만 한다.
4. 보고서에 실제 이름·메시지·ID·쿠키·이메일을 쓰지 마라. 예시는 가짜 값으로 쓴다.
5. 추측과 확인한 것을 나눠라. 각 지적에 근거 파일:줄을 붙이고, 재현 경로(누가, 무엇을 해서, 무엇을 얻는가)를 한 줄로 쓴다.

## 흐름마다 볼 것 (앱을 쓰는 순서)
1. 설치·시작: 매니페스트 권한·exported 컴포넌트, release/debug 차이(build.gradle.kts, proguard-rules.pro), 백업·기기 이전.
2. 로그인·세션: 쿠키 저장·공유, 제3자 쿠키, 숨은 웹뷰와 쿠키 공유, 로그·진단 파일에 새는 정보(NotifDiag는 debug 전용).
3. 페이지 이동: shouldOverrideUrlLoading, inject/url-policy.js·guard.js. 다른 출처가 메인 프레임에 뜰 수 있는 길(리다이렉트, POST, iframe, intent:, javascript:, data:, blob:), l.instagram.com 처리, 오프라인 화면의 재시도 주소, 백그라운드 분리 뒤 복원 주소.
4. 주입 스크립트: 페이지가 우리 함수(window.__onlydm)를 바꿔치기해 앱을 속일 수 있는지, innerHTML·CSS에 들어가는 값, 원격 규칙 값이 선택자·CSS·aria-label로 들어가는 경로.
5. 다리(bridge): 허용 출처·프레임, 명령마다 페이지가 악용하면 생기는 일(알림 끄기, 설정 화면 열기, viewing으로 알림 지우기).
6. 알림 받기: Chrome 알림 판별(채널·subText)을 다른 사이트나 앱이 흉내 낼 수 있는지, 메시지 본문·표시 이름으로 다른 대화방·보낸 사람을 사칭할 수 있는지(DmNotifParser 정규식), 프로필 사진 해시 이름 붙이기(DmNotifLogic.FaceNames), 알림 기록 합치기.
7. 알림 누르기: PendingIntent 설정, 다른 앱이 MainActivity에 extra를 넣어 열 때 생기는 일, JS로 넘어가는 문자열 처리(OpenChatJs).
8. 첨부·카메라·마이크·사진 저장: FileChooser(MediaStore 빈 항목, URI 권한), MicPermission, SaveUrl과 DownloadManager.
9. 설정 화면: 시스템 설정 열기 intent, 배터리 최적화 예외 요청.
10. 원격 규칙: 받는 주소·리다이렉트·크기·형식 검사, Kotlin과 JS 검사기의 차이, 저장소 계정이 털렸을 때 최악의 경우.
11. 의존성·빌드: androidx.webkit 버전, 서명 설정, 저장소에 비밀값이 없는지.

## 끝내기 전에
- npm test 를 실행해 통과하는지 확인하고 마지막 몇 줄을 보고서에 붙여라(코드를 안 고쳤으니 그대로 통과해야 한다).
- .work/agy-security-report.md 에 보고서를 써라:
  - 지적 목록: 등급(높음/중간/낮음/참고), 흐름 번호, 근거 파일:줄, 재현 경로, 고치는 방법 제안, 고쳤을 때 기능이 바뀌는지
  - 안전하다고 확인한 부분(무엇을 보고 그렇게 판단했는지)
  - 확인하지 못한 부분(실기기나 실제 알림이 있어야 하는 것)
- 위 목록을 모두 본 뒤에 마지막으로 docs/security-review.md(Claude 1차 결과)를 읽고, 같은 지적·새 지적·동의하지 않는 지적을 나눠 적어라. 먼저 읽지 마라(같은 결론으로 끌려가지 않게).
```
