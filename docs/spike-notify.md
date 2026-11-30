# 알림 감지 실험 결과 (2026-11-29, 데스크톱 Chrome, 한국어 UI)

## 방법
로그인된 `instagram.com/direct/inbox/` 탭에 `<title>`·favicon 변화를 기록하는 MutationObserver를 걸고, 다른 계정이 DM 1개를 보냄. 탭은 건드리지 않음. 메시지 내용은 읽지 않음.

## 관찰
| 시점 | 신호 |
|---|---|
| 시작 | 제목 `Instagram • 메시지` |
| 약 76초 뒤(메시지 도착) | 제목 `(1) Instagram • 메시지` — 새로고침 없이 실시간으로 바뀜 |
| 같은 시점 | 내비게이션 링크 `aria-label="Direct 메시지 - 새로운 알림 링크 1개"` |
| favicon | 변화 없음 |

## 결론
- **"열어 둔 탭" 방식 가능 → PLAN E6 확정.** 1차 신호는 제목 앞 `(N)`, 2차(교차 확인)는 Direct 링크의 aria-label 숫자.
- `readUnreadFromTitle`: `^\((\d+)\)\s` 이면 N, 없으면 0. aria-label은 언어마다 문구가 달라 숫자만 뽑는다.

## 아직 모르는 것 (E6에서 확인)
- N이 "메시지 수"인지 "안 읽은 대화 수"인지(같은 사람이 2개 보내도 1일 가능성).
- Android WebView(모바일 웹 화면)에서도 같은 제목 형식인지.
- 앱이 백그라운드·화면 꺼짐일 때 웹뷰 연결이 얼마나 살아 있는지(포그라운드 서비스 필요).

## 2차 실험: 폰 Chrome 웹 푸시 (2026-11-30, Galaxy, 한국어)
- 폰 Chrome에서 instagram.com 로그인 → 사이트 알림 권한 허용 → 새로고침하면 인스타 웹이 **스스로 FCM 푸시를 등록**한다(`pushManager.getSubscription()` → `fcm.googleapis.com`). 모바일 인스타 웹은 알림 켜기 안내를 띄우지 않으므로 권한은 사용자가 직접 줘야 한다(이번엔 원격 디버깅으로 권한 창을 띄움, 일반 사용자는 Chrome 사이트 설정 경로 — E5 설정 점검 ④에서 확인).
- 화면 꺼짐 상태에서 DM → Chrome 알림이 **공식 앱 알림과 거의 동시에** 도착.
- 알림 구조(글자 내용은 기록 안 함): 패키지 `com.android.chrome`, 채널 `web:https://www.instagram.com;<숫자>`, 제목 `Instagram`, subText `www.instagram.com`, largeIcon 있음, 액션 '수신 거부', 묶음 `Web:www.instagram.com`.
- 메시지 하나에 2개: `읽지 않은 알림이 있습니다` + `{이름}님이 {채팅이름}에: {내용}`(사용자 확인).
- **결론: E6 알림은 Chrome 웹 푸시를 NotificationListenerService로 넘겨받는 방식으로 확정.** 상시 실행·포그라운드 서비스 불필요. 공식 앱 불필요.
