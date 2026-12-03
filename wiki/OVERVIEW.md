# OnlyDM 구조도

> 사실 부분은 `node workflow/kit/kit.mjs map`이 코드에서 뽑고(손으로 고치지 않음), 설명 부분은 AI가 쓴다. 에픽이 끝날 때마다 처음부터 다시 만든다. 마지막 생성: 2026-12-04

<!-- map:facts:start (kit.mjs map generates this block; do not edit) -->
## 폴더 (깊이 2)
```
android/  (82 files)
  app/  (58 files)
  gradle/  (2 files)
docs/  (8 files)
inject/  (23 files)
rules/  (1 files)
scripts/  (2 files)
specs/  (13 files)
wiki/  (3 files)
workflow/  (9 files)
  kit/  (7 files)
AGENTS.md
CLAUDE.md
DESIGN.md
GEMINI.md
package-lock.json
package.json
```

## 진입점·명령
- npm run test: `node --test "inject/**/*.test.js"`
- 게이트(검사): `npm test && node scripts/android-build.mjs`

## 모듈 의존
```mermaid
graph LR
  inject_camera["inject/camera"] --> inject_core["inject/core"]
  inject_hide["inject/hide"] --> inject_core["inject/core"]
  inject_settings["inject/settings"] --> inject_core["inject/core"]
  inject_sharecard["inject/sharecard"] --> inject_core["inject/core"]
  inject_guard["inject/guard"]
  inject_keyboard["inject/keyboard"]
  inject_openchat["inject/openchat"]
  inject_remote_rules["inject/remote-rules"]
  inject_url_policy["inject/url-policy"]
  scripts_android_build["scripts/android-build"]
  scripts_render_icons["scripts/render-icons"]
```
(화살표 = import. 테스트 파일 제외, 파일 12개, 의존 4개)
<!-- map:facts:end -->

<!-- map:explain:start -->
## 이 앱과 바깥 세상
인스타그램의 DM(다이렉트 메시지)만 쓰는 안드로이드 앱이다. 전체 화면 웹뷰(앱 속 작은 브라우저)에 인스타그램을 띄우되 피드·릴스·탐색으로 가는 길은 막고, 막힌 이동은 직전 DM 화면으로 되돌린다. 새 메시지가 오면 앱이 직접 알림을 만들어 보여 준다. 보안 점검 기록은 `docs/security-review.md`에 있다.

- 사용자: 로그인하고 메시지를 읽고 보낸다. 공유 게시물·릴스는 덮개(오버레이)로 열고, 사진은 카메라 버튼이나 첨부 버튼으로 보내며, 받은 사진은 길게 눌러 저장한다. 설정(톱니)은 전체 화면 페이지로 열리고, 거기서 공유 카드 미리보기와 알림을 켜고 끈다(어두운 모드 지원).
- 안드로이드 시스템: 파일 선택기·카메라(촬영본은 Pictures/OnlyDM), 알림 접근 권한을 받은 `DmListenerService`가 다른 앱(Chrome)의 알림을 읽고 지운다. 저장한 사진은 Download/OnlyDM에 들어간다. 로그인 쿠키는 기기에 남아 로그인이 유지되지만(웹뷰 제3자 쿠키와 `content://` 접근은 꺼 두고, `data_extraction_rules.xml`로 백업·기기 이전에서 앱 데이터를 뺀다), 로그에는 쿠키·URL·메시지 내용을 남기지 않는다.
- 인스타그램 서버: DM 페이지·임베드 페이지·이미지(cdninstagram.com, fbcdn.net)를 인터넷으로 받는다. 이 프로젝트 자체의 서버는 없고, 깃허브의 `rules/remote-rules.json`(공개 전에는 404)만 가끔 내려받는다.
- 주입 스크립트: `inject/`의 열 파일을 `bundle-order.json` 순서로 합쳐 페이지에 넣는다. 설정 화면은 `onlydmNative` 다리로 앱과 말한다.
## 주요 모듈
| 모듈 | 하는 일 | 없으면 깨지는 것 |
|---|---|---|
| `MainActivity.kt` | 앱 본체. 웹뷰, 허용 주소 목록, 주입, 쿠키, 사진 저장, 설정 다리 처리, 앱을 다시 열면 알림 지우기, 렌더러 죽음 복구, 접속 오류 시 오프라인 화면(`OfflineView.kt`), 적응형 아이콘·시작 화면, 마이크 권한. 아래 분리된 파일을 불러 쓴다. | DM 화면, 차단, 로그인 유지, 사진 저장이 모두 멈춘다. |
| `FileChooser.kt`, `NotifySettings.kt` | 파일 선택기·카메라 촬영본 저장(Pictures/OnlyDM)과, 설정 화면이 묻는 알림 상태·시스템 설정 열기. 둘 다 `MainActivity`에서 떼어낸 것이다. | 사진 첨부·촬영과 설정의 알림 항목이 안 된다. |
| `ChatNavigator.kt`, `BackPlan.kt` | 뒤로가기와 알림을 눌러 해당 대화 열기. `BackPlan`은 판단만 하는 순수 로직(앞 기록이 인스타면 웹뷰 뒤로, 아니면 DM 목록, 목록이면 앱을 뒤로 보냄). `OpenToken.kt`는 설치마다 다른 무작위 토큰을 우리 알림의 PendingIntent에 넣고, `ChatNavigator`는 토큰 없는 onlydm.chat/preview 요청을 무시한다(값은 200자로 자르고 이상한 extras는 버림). | 뒤로가기가 앱을 닫거나 막힌 화면에 갇히고, 알림 눌러도 대화가 안 열린다. |
| `DmListenerService.kt`, `DmNotifParser.kt` | 알림 리스너. 파서가 Chrome의 instagram.com 웹 푸시 알림을 Ignore(무시)·Drop(지우기만)·Message(메시지)로 가르고(보낸 사람 칸에 ": "가 있으면 본문 위장으로 보고 거부),  Chrome 인스타 알림을 먼저 취소하고, 대화별 태그로 OnlyDM 대화형(MessagingStyle) 알림을 다시 올린다. 둥근 프로필 사진을 쓰고, face 이름은 `ChatLookup`으로 다시 확인해 다르면 그 메시지 하나만 옮긴다(`DmNotifLogic.faceRecheck`, `KeyedHistory.removeOne/insert`). | 알림이 Chrome 것으로 남거나 아예 안 뜬다. |
| `DmNotifLogic.kt` | 순수 계산. 알림 키·태그·사진 자르기 수학, 요약 문구("새 메시지 N개"). 이름 없는 1:1 알림은 보낸 사람 프로필 사진의 픽셀 해시(face 키)로 같은 사람끼리 묶고, 해시→이름은 메모리에만 두며 앱 재시작 후엔 떠 있는 알림에서 복원한다. | 대화별 알림 묶기와 둥근 사진이 틀어진다. |
| `BackgroundDetach.kt`, `NotifDiag.kt`, `NotifDiagFormat.kt` | 화면이 가려진 지 60초 뒤 메인 웹뷰를 about:blank로 비우고 돌아오면 원래 주소(허용 주소만, 아니면 DM 목록)로 복원해(`retryFailed`도 `restoreUrl`의 정규화한 출처 검사를 거친다), 인스타가 웹 푸시를 보내게 한다. 디버그 빌드만 알림의 모양과 짧은 끝 해시를 `filesDir/notif-diag.log`에 남긴다(이름·본문 없음). | 앱이 열린 채 가려져 있으면 푸시가 안 오고, 알림 문제를 추적할 근거가 없다. |
| `ChatLookup.kt`, `LookupPlan.kt` | 알림에 보낸 사람 이름이 없을 때 받은편지함 미리보기 글을 맞춰 1:1 상대 이름을 찾고 알림을 조용히 고친다. 열려 있는 웹뷰나 크기를 준 숨은 웹뷰를 고르는 계획, http 인스타 주소를 https로 올리는 `LookupPlan.httpsUpgrade`(`url-policy`의 `toHttps`도 같음)와, 렌더러 복구 여부·오프라인 화면 표시 판단은 `LookupPlan`이 맡는다. | 알림에 상대 이름이 안 나온다. |
| `InjectBundle.kt`, `OpenChatJs.kt`, `BridgeCommand.kt` | 주입 스크립트 합치기를 화면·숨은 웹뷰가 함께 쓰게 하고, 웹에 보낼 안전한 JS 호출 문자열을 만들며, 웹이 보낸 명령을 해석한다. | 숨은 웹뷰에 스크립트가 안 들어가고, 특수문자 이름에서 JS가 깨지며, 설정 명령이 안 닿는다. |
| `SaveUrl.kt`, `CssColor.kt`, `MicPermission.kt` | 저장 주소 검사(cdninstagram.com·fbcdn.net의 https만 통과), CSS 색 해석, 마이크 요청은 instagram 출처의 녹음 단독 요청만 허용(권한 없으면 물어봄). | 아무 주소나 내려받거나 아무 페이지가 마이크를 쓰고, 음성 메시지가 막힌다. |
| `RemoteRules.kt`, `inject/remote-rules.js`, `rules/` | 원격 규칙은 데이터(선택자·문구)뿐, 코드는 안 받는다. 앱이 64KB 이하 https 응답만 검사해 저장하고 다음 시작에 쓰며, JS가 허용 키·길이를 다시 검사해 틀리면 내장 규칙을 쓴다. `storyTray` 키도 여기 포함된다. | 인스타 화면이 바뀔 때 앱 업데이트 없이 고칠 길이 사라진다(내장 규칙은 남음). |
| `inject/url-policy.js`, `guard.js` | 주소를 allow·block·external로 판정하고, 막힌 이동은 되돌리며 안내를 띄운다. 게시물 링크는 임베드로 연다. | 피드·릴스 차단 전체가 무너진다. |
| `inject/hide.js`, `sharecard.js` | 홈 버튼·하단 탭·릴스 넘기기를 숨기고, 공유 카드를 한 줄 글로 접는다. | 피드·릴스로 가는 버튼과 깜빡이는 카드가 남는다. |
| `inject/camera.js`, `keyboard.js` | 입력줄 카메라 버튼. keyboard는 새 메시지 화면에서 키보드가 올라올 때 인스타가 입력창을 자동으로 벗어나게(blur) 해 키보드가 닫히는 것을 막는다. | 촬영 전송 길이 없어지고 새 메시지 입력 중 키보드가 닫힌다. |
| `inject/core.js` | 중복 초기화 방지, 제목 `(N)`에서 안 읽은 수 읽기, 여러 모듈이 같이 쓰는 도우미를 `ns.util`로 내놓는다(`onNav`, `isSafe`, `svgLabelSel`, `addStyle`). 안전 모드: 받은편지함 목록을 10초 안에 못 찾으면 숨김만 끄고 톱니에 주황 점을 띄우며(이동 차단은 유지), 목록이 다시 보이면 스스로 빠져나온다. | 인스타 화면이 바뀌어 숨김이 오작동해도 앱이 쓸모없어지고, 다른 주입 모듈이 도우미를 못 얻는다. |
| `inject/openchat.js` | `openChatByName`, `findChatByPreview`, `openChatByPreview`. 이름이나 미리보기로 대화방을 열고, 안 맞으면 안 읽은 줄이 하나일 때 그 줄로 대신한다. | 알림 누르기와 보낸 사람 찾기가 안 된다. |
| `inject/settings.js` | 톱니를 인스타 받은편지함 머리의 `/direct/new/` 링크 옆에 끼워 넣고(못 찾으면 화면에 띄움), 전체 화면 설정 페이지를 `DESIGN.md` 색·간격 값과 어두운 모드로 그린다: 미리보기 토글, 알림 토글과 설정 체크리스트(알림 접근·권한, OnlyDM·Chrome 배터리 제한 없음 확인, `onlydmNative` 다리). 톱니 아이콘 크기는 `setAttribute`로 정한다. | 사용자가 알림·미리보기를 바꿀 방법이 없다. |
| `inject/bundle-order.json`, `inject/*.test.js` | 합칠 순서 목록과 jsdom(가짜 브라우저) 검사. `encoding.test.js`는 소스에 깨진 글자(U+FFFD)가 없는지 지킨다. 앱과 `bundle.test.js`가 같은 목록을 읽는다. | 합침이 틀어지고 규칙이 깨져도 못 잡는다. |
| `package.json`, `scripts/android-build.mjs`, `android/app/src/test` | `npm test`, 그리고 Kotlin 단위 테스트(JUnit)를 돌린 뒤 디버그 APK를 빌드한다. 릴리스 빌드는 R8(코드 줄이기)과 리소스 축소를 켜서 안 쓰는 코드·리소스를 뺀다. | 게이트의 두 검사가 안 돌고, 릴리스 앱이 커진다. |
| `workflow/`, `docs/`, `specs/` | 작업 관리 도구(`backlog.json`, `kit.json`), 계획·인스타 웹 구조 기록, 에픽 요구사항. | 작업 관리와 판단 근거가 사라진다. |

## 용어집
| 용어 | 뜻 |
|---|---|
| 안전 모드 | 인스타 화면이 바뀌어 숨김 규칙이 안 맞을 때 숨김만 끄고 차단은 유지하는 상태. |
| 웹뷰(WebView) | 앱 안에 들어 있는 작은 브라우저. 인스타그램을 여기에 띄운다. 눈에 안 보이는 숨은 웹뷰도 조회용으로 쓴다. |
| 주입 스크립트(inject) | 웹페이지에 넣어 실행하는 자바스크립트. 앱 쪽 `InjectBundle.kt`가 순서대로 합쳐 넣는다. |
| face 키 | 이름 없는 알림을 프로필 사진 해시로 묶는 키("face:해시"). |
| 웹 푸시 알림 | 웹사이트가 Chrome을 통해 보내는 알림. 이 앱은 이를 가로채 자기 알림으로 바꾼다. |
| NotificationListenerService | 다른 앱의 알림을 읽고 지울 수 있는 안드로이드 기능. 사용자가 알림 접근을 허용해야 한다. |
| MessagingStyle | 보낸 사람·대화 형태로 보이는 알림 모양. 대화(채팅방)마다 태그를 달아 따로 쌓는다. |
| 브리지(`onlydmNative`) | 웹페이지의 JS가 앱의 코드를 부르는 통로. `BridgeCommand`가 받은 명령을 해석한다. |
| 임베드(embed) / sandbox iframe | 게시물 하나를 담은 축소판 페이지와, 권한을 줄여 격리한 프레임. 임베드 뷰어가 쓴다. |
| 에픽·백로그·게이트 | 큰 기능 단위, 작업 목록(`backlog.json`), 통과해야 끝으로 인정되는 검사(`npm test`+Kotlin 테스트+Android 빌드). |
<!-- map:explain:end -->
