# OnlyDM 구조도

> 사실 부분은 `node workflow/kit/kit.mjs map`이 코드에서 뽑고(손으로 고치지 않음), 설명 부분은 AI가 쓴다. 에픽이 끝날 때마다 처음부터 다시 만든다. 마지막 생성: 2026-11-29

<!-- map:facts:start (kit.mjs map generates this block; do not edit) -->
## 폴더 (깊이 2)
```
android/  (27 files)
  app/  (3 files)
  gradle/  (2 files)
docs/  (4 files)
inject/  (2 files)
scripts/  (1 files)
specs/  (1 files)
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
  inject_core["inject/core"]
  scripts_android_build["scripts/android-build"]
```
(화살표 = import. 테스트 파일 제외, 파일 2개, 의존 0개)
<!-- map:facts:end -->

<!-- map:explain:start -->
## 이 앱과 바깥 세상
인스타그램의 DM(다이렉트 메시지)만 쓰는 안드로이드 앱이다. 앱 안의 전체 화면 웹뷰(앱 속에 든 작은 브라우저)에 인스타그램 DM 페이지(`https://www.instagram.com/direct/inbox/`)를 띄우고, 그 위에 필요한 기능을 덧붙이는 구조다. 지금은 뼈대 단계라 화면을 띄우고 로그인을 유지하는 부분까지만 있다.

- 사용자: 화면으로 로그인하고 메시지를 읽고 보낸다. 뒤로가기는 웹 기록을 먼저 따라간다.
- 인스타그램 서버: 인터넷으로 DM 페이지를 받아 온다. 이 프로젝트 자체의 서버는 없다.
- 기기 저장소: 로그인 쿠키를 저장해 앱을 껐다 켜도 로그인이 유지된다. 로그에는 쿠키·URL·메시지 내용을 남기지 않는다.
- 주입 스크립트: 페이지가 열리면 `inject/core.js`를 앱 안의 파일(assets)에서 읽어 웹페이지에 넣는다.

## 주요 모듈
| 모듈 | 하는 일 | 없으면 깨지는 것 |
|---|---|---|
| `android/app/src/main/java/app/onlydm/MainActivity.kt` | 앱의 본체. 전체 화면 웹뷰를 만들고, 쿠키와 뒤로가기를 처리하고, 페이지가 열리면 core.js를 주입한다. | 앱을 켜도 DM 화면이 안 뜨고, 로그인 유지와 주입이 전부 멈춘다. |
| `android/app/src/main/AndroidManifest.xml` | 앱 이름, 실행 시작점(런처 아이콘), 인터넷 권한을 선언한다. | 인터넷이 막혀 DM 페이지를 못 받아 오고, 아이콘으로 앱을 못 연다. |
| `android/` 의 Gradle 설정 파일 (`build.gradle.kts`, `gradlew` 등) | 소스를 설치 파일(APK)로 묶는 빌드 설정. | APK를 만들 수 없어 Android 빌드 검사가 실패한다. |
| `inject/core.js` | 웹페이지에 넣는 주입 스크립트. 두 번 들어가도 한 번만 초기화하고, 제목의 `(N)`에서 안 읽은 수를 읽는다. | 안 읽은 메시지 수를 알 수 없어, 알림 방식의 바탕이 빠진다. |
| `inject/core.test.js` | core.js를 jsdom(가짜 브라우저 환경)에서 돌려 보는 테스트. | 주입 스크립트가 깨져도 `npm test`가 이를 잡지 못한다. |
| `package.json` | `npm test` 명령과 테스트 도구(jsdom)를 정의한다. | `npm test`가 실행되지 않아 게이트의 첫 검사가 실패한다. |
| `scripts/android-build.mjs` | Java와 Android SDK 위치를 찾고 `gradlew assembleDebug`로 디버그 APK를 만든다. | 게이트의 두 번째 검사(Android 빌드)가 돌지 않는다. |
| `workflow/` (kit) | AI 작업자에게 일을 나누고 작업 상태(`backlog.json`)를 관리하는 도구. 게이트 명령은 `workflow/kit.json`에 있다. | 작업 목록과 완료 검사 절차가 사라져 작업 관리가 안 된다. |
| `docs/PLAN.md`, `specs/E1.md` | 프로젝트 계획(에픽 순서)과 현재 에픽의 요구사항. | 무엇을 만들지 기준이 사라진다. |

참고: 위 구조도에 화살표가 없는 것은 MainActivity.kt가 core.js를 코드로 가져오지 않고 파일로 읽어 넣기 때문이다.

## 용어집
| 용어 | 뜻 |
|---|---|
| 웹뷰(WebView) | 앱 안에 들어 있는 작은 브라우저. 이 앱은 인스타그램 웹사이트를 여기에 띄운다. |
| 주입 스크립트(inject) | 웹페이지가 열린 뒤 그 페이지 안에 넣어 실행하는 자바스크립트 파일. `inject/` 폴더에 있다. |
| assets | 앱 설치 파일 안에 함께 담긴 파일 모음. 앱은 여기서 core.js를 읽어 웹페이지에 넣는다. |
| 게이트 | 작업이 끝났다고 인정하려면 통과해야 하는 검사 명령 모음(`npm test`와 Android 빌드). |
| 백로그 | 해야 할 작업과 상태를 적은 목록(`workflow/backlog.json`). 사람이 직접 고치지 않고 kit 도구로 바꾼다. |
| 에픽 | 큰 기능 단위. 계획서(PLAN)의 E0~E8이 백로그에서는 E1~E9로 번호가 한 칸씩 밀려 있다. |
| 열어 둔 탭 방식 | 인스타 DM 탭을 계속 열어 두고 제목의 안 읽은 수 변화를 보고 알림을 띄우는 방식. 계획 단계이며 실험으로 확인 중이다. |
| Doze | 안드로이드가 오래 안 쓴 기기를 깊은 절전 상태로 두는 기능. 이때는 알림이 늦으므로 15~30분 간격 확인으로 보완한다. |
| APK | 안드로이드 앱 설치 파일. `assembleDebug`는 테스트용 디버그 APK를 만든다. |
<!-- map:explain:end -->
