# OnlyDM

OnlyDM은 인스타그램 웹(instagram.com)을 DM 중심으로 감싼 안드로이드 앱입니다. 피드와 릴스 등은 숨기고, DM만 쓰게 해 줍니다.

공식 앱이 아닙니다. Meta와는 관련이 없습니다.

**[⬇ OnlyDM APK 다운로드](https://github.com/tg383520/OnlyDM/releases/latest/download/OnlyDM.apk)**

## 다운로드

[OnlyDM APK 다운로드](https://github.com/tg383520/OnlyDM/releases/latest/download/OnlyDM.apk)를 누르면 최신 버전이 바로 받아집니다.

지난 버전과 변경 내용은 [릴리스 목록](https://github.com/tg383520/OnlyDM/releases)에서 볼 수 있습니다.

## 설치

1. Android 8.0 이상 폰에서 위 [다운로드 링크](https://github.com/tg383520/OnlyDM/releases/latest/download/OnlyDM.apk)를 눌러 `OnlyDM.apk`를 받습니다.
2. 받은 `OnlyDM.apk`를 엽니다.
3. 막히면 "출처를 알 수 없는 앱 설치"를 허용하세요. 브라우저나 파일 앱에 대해 허용하면 됩니다.
4. 설치를 마치고 OnlyDM을 엽니다.

### Play 프로텍트가 막을 때

`OnlyDM.apk`를 열면 "기기 보호를 위해 앱 차단됨" 창이 뜰 수 있습니다. 앱이 위험해서가 아닙니다. 스토어 밖에서 받은 앱이라 Google이 확인하지 못했고, OnlyDM이 알림 접근 권한을 쓰기 때문입니다.

- 창에 "무시하고 설치"(또는 "그래도 설치") 버튼이 있으면 그 버튼을 누르세요.
- '확인' 버튼만 있으면 아래 순서로 하세요.
  1. Play 스토어 앱을 엽니다.
  2. 오른쪽 위 프로필 사진을 누릅니다.
  3. 'Play 프로텍트'를 누릅니다.
  4. 오른쪽 위 톱니바퀴를 누릅니다.
  5. 'Play 프로텍트로 앱 검사'를 끕니다.
  6. `OnlyDM.apk`를 다시 열어 설치합니다.
  7. 설치가 끝나면 '앱 검사'를 다시 켭니다.

## 첫 실행 마법사 (2단계)

처음 열면 설정 안내가 나옵니다. 순서대로 따라 하세요.

1. **OnlyDM 알림 켜기**: '켜기' 버튼을 누르세요. 알림 권한, 알림 접근, 배터리 제한 해제 화면이 차례로 열립니다. 뜨는 대로 허용하세요. 알림 접근이 회색으로 막혀 있으면 앱 정보에서 오른쪽 위 ⋮ 를 누르고 '제한된 설정 허용'을 고른 뒤 다시 하세요.
2. **Chrome에서 인스타 알림 켜기**: 버튼을 누르면 Chrome 임시 탭으로 instagram.com이 열립니다. 로그인하면 DM 화면이 열리고 알림 허용 창이 뜹니다. '허용'을 누르세요. 창이 없으면 주소창 왼쪽 아이콘 → 권한 → 알림 허용을 고르세요. 다 했으면 탭을 닫고 OnlyDM으로 돌아오세요.

나중에 다시 보려면 설정에서 '설정 안내 다시 보기'를 누르세요.

설정의 '더 안정적으로 받기'에는 Chrome 배터리 제한 해제와 Chrome 알림 무음이 있습니다. 꼭 할 필요는 없습니다. 무음은 첫 알림이 온 뒤에 설정할 수 있습니다.

인스턴트와 공유된 릴스·게시물 표시는 기본으로 켜져 있습니다. 설정의 '화면'에서 끌 수 있습니다.

### 알림은 이렇게 옵니다

Chrome이 받은 인스타그램 웹 푸시를 알림 접근으로 읽어서, OnlyDM 알림으로 바꿔 보여 줍니다. 그래서 Chrome에 로그인하고 알림을 허용해야 합니다.

## 알려진 한계

- 알림에는 "Instagram에서 메시지가 왔습니다"만 뜹니다. 보낸 사람과 내용은 나오지 않습니다.
- 화면이 꺼져 있으면 웹 푸시가 늦게 올 수 있습니다. 수 분에서 수십 분 걸립니다.
- Chrome에 instagram.com 탭을 열어 두면 알림이 오지 않습니다. 인스타가 그 탭으로 메시지를 보내기 때문입니다. 다 쓴 탭은 닫으세요.
- OnlyDM을 나간 뒤 약 1분 동안은 알림이 오지 않을 수 있습니다. 앱이 인스타 연결을 유지하는 시간입니다.
- 인스타그램 웹 화면이 바뀌면 일부 기능이 잠시 깨질 수 있습니다. 화면 숨김 규칙은 원격 규칙 파일(`rules/remote-rules.json`)로 고칩니다.

## 개인정보

- 로그인과 대화는 앱 안의 웹뷰에서 instagram.com과 직접 주고받습니다.
- 별도 서버가 없습니다.
- 알림 내용을 저장하거나 보내지 않습니다.
- 앱이 밖에서 받는 것은 GitHub의 원격 규칙 파일뿐입니다.

## 빌드 방법 (개발자용)

필요한 것: Android Studio(JDK 포함), Node.js.

```
npm install
npm test
node scripts/android-build.mjs
```

위 빌드는 debug 빌드입니다.

release 서명 정보는 저장소 밖의 `keystore.properties`에 둡니다. 위치는 환경변수 `ONLYDM_SIGNING_PROPS`가 가리키는 파일이거나 `<사용자 홈>/.onlydm/keystore.properties`입니다. 키는 네 개입니다.

- `storeFile` (절대 경로, 상대 경로는 설정 파일이 있는 폴더 기준)
- `storePassword`
- `keyAlias`
- `keyPassword`

이 파일이 없으면 release는 서명 없이 빌드됩니다.

release 빌드는 `android` 폴더에서 실행합니다.

```
gradlew assembleRelease
```
