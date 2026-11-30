# OnlyDM 구조도

> 사실 부분은 `node workflow/kit/kit.mjs map`이 코드에서 뽑고(손으로 고치지 않음), 설명 부분은 AI가 쓴다. 에픽이 끝날 때마다 처음부터 다시 만든다. 마지막 생성: 2026-11-30

<!-- map:facts:start (kit.mjs map generates this block; do not edit) -->
## 폴더 (깊이 2)
```
android/  (31 files)
  app/  (7 files)
  gradle/  (2 files)
docs/  (5 files)
inject/  (16 files)
scripts/  (1 files)
specs/  (4 files)
wiki/  (2 files)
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
  inject_camera["inject/camera"]
  inject_core["inject/core"]
  inject_guard["inject/guard"]
  inject_hide["inject/hide"]
  inject_settings["inject/settings"]
  inject_sharecard["inject/sharecard"]
  inject_url_policy["inject/url-policy"]
  scripts_android_build["scripts/android-build"]
```
(화살표 = import. 테스트 파일 제외, 파일 8개, 의존 0개)
<!-- map:facts:end -->

<!-- map:explain:start -->
## 이 앱과 바깥 세상
인스타그램의 DM(다이렉트 메시지)만 쓰는 안드로이드 앱이다. 앱 안의 전체 화면 웹뷰(앱 속에 든 작은 브라우저)에 인스타그램을 띄우되, 피드·릴스·탐색으로 가는 길은 모두 막고 DM 화면과 그에 필요한 화면만 열어 준다. 막힌 이동은 직전에 허용된 DM 화면으로 되돌린다.

- 사용자: 화면으로 로그인하고 메시지를 읽고 보낸다. 공유된 게시물·릴스는 DM 화면 위의 덮개(오버레이)로 열고 닫는다. 바깥 주소는 시스템 브라우저로 넘긴다. 사진·동영상은 입력줄의 카메라 버튼이나 기본 첨부 버튼으로 보내고, 받은 사진은 길게 눌러 저장한다.
- 기기 카메라·파일 선택기: 웹이 파일을 요청하면 안드로이드 파일 선택기가 뜨고, 촬영 요청이면 카메라가 바로 켜진다. 찍은 사진은 MediaStore의 Pictures/OnlyDM에 남는다.
- 인스타그램 서버: 인터넷으로 DM 페이지와 게시물 임베드 페이지를 받아 온다. 사진 저장 때는 인스타 이미지 주소(cdninstagram.com, fbcdn.net)에서 파일을 내려받는다. 이 프로젝트 자체의 서버는 없다.
- 기기 저장소: 로그인 쿠키를 저장해 앱을 껐다 켜도 로그인이 유지된다. 저장한 사진은 Download/OnlyDM에 들어간다. 로그에는 쿠키·URL·메시지 내용을 남기지 않는다.
- 주입 스크립트: 페이지를 그리기 전에 `inject/`의 일곱 파일을 `bundle-order.json` 순서대로 합쳐 웹페이지에 넣는다.

## 주요 모듈
| 모듈 | 하는 일 | 없으면 깨지는 것 |
|---|---|---|
| `android/app/src/main/java/app/onlydm/MainActivity.kt` | 앱의 본체. 전체 화면 웹뷰를 만들고, 허용 주소 목록을 정하고, 주입 스크립트를 걸고, 쿠키와 뒤로가기(덮개를 먼저 닫음)를 처리한다. 방문 기록이 바뀔 때 한 번 더 확인해 되돌린다. 웹의 파일 요청을 받아 파일 선택기나 카메라를 띄우고(촬영 요청이면 카메라 바로), 사진 길게 누르기 저장도 처리한다. | DM 화면이 안 뜨고, 차단이 안 걸려 피드·릴스로 새며, 로그인 유지도 멈춘다. 사진 첨부와 저장도 안 된다. |
| `android/app/src/main/java/app/onlydm/SaveUrl.kt` | 사진 저장 주소 검사. https이고 호스트가 cdninstagram.com 또는 fbcdn.net(하위 도메인 포함)인 주소만 통과시키고, 아이디·비밀번호가 든 주소는 거부한다. | 길게 누르기 저장이 아무 주소나 내려받게 된다. |
| `inject/url-policy.js` | 주소 하나를 보고 allow(열기)·block(막기)·external(바깥 브라우저) 중 하나를 정한다. 허용·차단 규칙이 이 파일 한 곳에만 있다. | 어떤 주소를 열지 판단할 기준이 없어 차단 전체가 무너진다. |
| `inject/guard.js` | 주소가 바뀌거나 링크를 누르면 url-policy로 판정한다. 막힌 이동은 직전 허용 주소로 되돌리고 "DM만 사용할 수 있어요" 안내를 1.5초 띄운다. 게시물 링크는 임베드 뷰어로 연다. | 피드·릴스로 가는 이동을 되돌리지 못하고 안내도 안 뜬다. |
| `inject/hide.js` | 화면 종류(DM 목록·대화방·프로필·임베드)를 가려내 DM 목록의 홈 버튼, 하단 탭, 프로필 게시물 격자, 릴스 넘기기를 숨기거나 잠근다. 임베드 뷰어(sandbox iframe)도 만든다. | 피드·릴스로 가는 버튼이 그대로 보이고, 게시물 창도 열리지 않는다. |
| `inject/camera.js` | 대화방 입력줄 왼쪽 끝에 카메라 버튼을 붙인다(입력창이 있을 때만). 누르면 페이지의 파일 입력을 열고, 글을 쓰는 중에는 앱이 만든 숨은 파일 입력을 쓴다. 고른 사진은 입력창에 paste 이벤트로 넘겨 첨부한다. 최상위 창에서만 동작한다. | 카메라 버튼이 사라져 찍어서 바로 보내는 길이 없어진다(기본 첨부 버튼은 남는다). |
| `inject/sharecard.js` | DM 대화방에서 공유된 릴스·게시물 카드를 CSS `:has` 규칙으로 접어 "릴스를 보냈습니다." 같은 한 줄 글로 바꾼다. 접힌 카드를 누르는 것은 capture 단계에서 막는다. `html[data-onlydm-share-preview]` 속성이 켜지면 접지 않고 원래 카드를 보여 준다. | 공유 카드가 그대로 떠서 화면이 깜빡이거나 밀리고, 카드를 눌러 릴스로 새어 들어갈 수 있다. |
| `inject/settings.js` | 받은편지함 화면 오른쪽 아래에 떠 있는 톱니 버튼. 누르면 대화상자가 열려 공유 카드 미리보기를 켜고 끈다. 선택은 localStorage의 `onlydm.sharePreview`에 저장된다. | 미리보기 모드를 사용자가 바꿀 방법이 없어진다. |
| `inject/core.js` | 주입 스크립트의 바탕. 두 번 들어가도 한 번만 초기화하고, 제목의 `(N)`에서 안 읽은 수를 읽는다. | 안 읽은 메시지 수를 알 수 없어, 알림 방식의 바탕이 빠진다. |
| `inject/bundle-order.json` | 합칠 일곱 파일의 순서(core, url-policy, guard, hide, camera, sharecard, settings)를 적는다. 앱(assets)과 `bundle.test.js`가 같은 파일을 읽는다. | 합칠 스크립트 목록이 없어 차단·숨김·카메라 버튼이 제대로 걸리지 않는다. |
| `inject/*.test.js` | jsdom(가짜 브라우저 환경)에서 판정 표, 되돌리기, 숨김, 번들 순서, 카메라 버튼, 공유 카드 접기, 설정 버튼을 검사한다. | `npm test`가 차단 규칙이 깨진 것을 잡지 못한다. |
| `package.json` | `npm test` 명령과 테스트 도구(jsdom)를 정의한다. | `npm test`가 실행되지 않아 게이트의 첫 검사가 실패한다. |
| `scripts/android-build.mjs` | Java와 Android SDK 위치를 찾고 `gradlew assembleDebug`로 디버그 APK를 만든다. | 게이트의 두 번째 검사(Android 빌드)가 돌지 않는다. |
| `workflow/` (kit) | AI 작업자에게 일을 나누고 작업 상태(`backlog.json`)를 관리하는 도구. 게이트 명령은 `workflow/kit.json`에 있다. | 작업 목록과 완료 검사 절차가 사라져 작업 관리가 안 된다. |
| `docs/PLAN.md`, `docs/ig-web-structure.md`, `specs/E3.md` | 프로젝트 계획, 인스타 웹 구조 관찰 기록(화면 요소를 잡는 근거), 현재 에픽(E3)의 요구사항. | 무엇을 막고 어떤 버튼을 숨길지, 사진을 어떻게 이어 줄지의 기준과 근거가 사라진다. |

참고: 구조도의 화살표는 코드 import만 보여 준다. 주입 스크립트 일곱 개는 MainActivity.kt가 코드로 가져오지 않고 파일로 읽어 넣으므로 화살표가 없다.

## 용어집
| 용어 | 뜻 |
|---|---|
| 웹뷰(WebView) | 앱 안에 들어 있는 작은 브라우저. 이 앱은 인스타그램 웹사이트를 여기에 띄운다. |
| 주입 스크립트(inject) | 웹페이지에 넣어 실행하는 자바스크립트 파일. `inject/` 폴더에 있고 `bundle-order.json` 순서로 합쳐진다. |
| Navigation API | 브라우저가 페이지 이동(주소 변경)을 알려 주는 기능(`window.navigation`). `navigate` 이벤트에서 이동을 취소할 수 있어 피드로 가는 이동을 막는 데 쓴다. |
| 임베드(embed) | 다른 곳에 끼워 넣도록 만든 축소판 페이지. 인스타의 `/p/<id>/embed/captioned/`는 게시물 하나를 작성자·설명과 함께 담는다. 이 앱은 게시물 링크를 이 주소로 바꿔 덮개 창에 연다. |
| 오버레이(덮개) | 화면 위에 덮어 씌우는 창(`position: fixed`). 공유 릴스는 주소가 바뀌지 않고 덮개로 뜨므로, 뒤로가기는 DM 목록으로 간다. |
| sandbox iframe | 웹페이지 안에 넣은 격리된 프레임(`<iframe sandbox>`). 팝업이나 위쪽 페이지 이동 같은 권한은 막고, 스크립트 실행과 같은 출처 접근만 허용한다. 임베드 뷰어가 이 방식을 쓴다. |
| capture 속성 | 파일 입력(`<input type=file>`)에 붙는 힌트. 파일 선택 대신 카메라를 바로 켜라는 뜻이다. camera.js가 카메라 버튼을 누를 때 붙이고, MainActivity가 이를 보고 카메라를 연다. |
| 공유 카드 | DM에서 친구가 보낸 릴스·게시물 미리보기 상자. 기본은 한 줄 글로 접히고, 미리보기 모드에서만 원래 모습으로 보인다. |
| 에픽 | 큰 기능 단위. 계획서(PLAN)의 E0~E8이 백로그에서는 E1~E9로 번호가 한 칸씩 밀려 있다. |
| 백로그 | 해야 할 작업과 상태를 적은 목록(`workflow/backlog.json`). 사람이 직접 고치지 않고 kit 도구로 바꾼다. |
| 게이트 | 작업이 끝났다고 인정하려면 통과해야 하는 검사 명령 모음(`npm test`와 Android 빌드). |
<!-- map:explain:end -->
