# 1. 기존 앱·오픈소스 조사 (2026-11-29)

## 결론 한 줄
요건을 **전부** 충족하는 앱은 없다. 다만 "웹뷰 래퍼" 계열이 보안·계정 안전·대화내역 요건을 가장 잘 맞추고, 빠진 기능(알림·카메라·텍스트 치환)을 우리가 덧붙이는 방향이 현실적이다.

## 접근 방식별 후보

| 방식 | 대표 | 플랫폼 | 장점 | 치명적 단점 |
|---|---|---|---|---|
| 공식 API (Meta Instagram Messaging API) | HatChat의 API 모드 | - | 합법·안정 | **프로페셔널(비즈니스·크리에이터) 계정 전용**, 앱 심사 필요, 대화당 최근 20개만, 새 대화·그룹 불가 → 개인 DM 용도로 사용 불가 |
| 공식 앱 패치 | [FeurStagram](https://github.com/jean-voila/FeurStagram) (GPLv3, 활발) | Android | 공식 앱 그대로라 DM·스토리·알림·카메라·스티커·읽음 표시 전부 동작 | 수정 APK → 약관 위반 소지(제작자도 "본인 책임" 명시), 재서명, 인스타 업데이트마다 패치 필요, iOS 불가 |
| 웹뷰 래퍼 (instagram.com/direct를 앱 안에서 띄움) | [instaDM](https://github.com/sahilkoditkar/instaDM), [suppprith/instagram](https://github.com/suppprith/instagram), [DMOnly](https://github.com/UmbraMortis343/DMOnly) | Android | 인스타 공식 웹과 똑같이 Meta에 직접 접속(중간 서버 없음), 대화내역·입력중(...)·읽음 표시 그대로, 계정 정지 위험 가장 낮음 | 알림 없음(웹뷰는 웹 푸시 못 받음), 카메라·음성 녹음·스티커가 웹 수준으로 제한, 인스타가 웹 구조를 바꾸면 숨김 규칙 수정 필요 |
| 비공식(역공학) 프로토콜 클라이언트 | instagrapi류, [mautrix-instagram](https://mau.fi/blog/2026-07-mautrix-release/) | 서버 | 자체 UI 자유롭게 구현 가능 | 계정 정지 위험 큼, 인스타가 2026-07 DM 프로토콜을 통째로 바꿔 기존 구현이 깨짐, 유지보수 지옥 |
| Matrix 브리지 (Beeper 등) | mautrix-instagram + Matrix 서버 | 서버+앱 | 여러 메신저 통합 | **메시지가 브리지 서버를 거침** → "다른 서버 경유 금지" 요건과 정면 충돌 |

## 후보별 메모
- **DMOnly**: 가장 기능이 많은 웹뷰 래퍼. DM 탭·스토리 탭·Messenger 탭, 5~60분 "피드 휴식". 알림은 별도 앱이 **공식 인스타 앱의 알림을 가로채 다시 보여주는** 방식이라 공식 앱을 지울 수 없다. 별 0개·개인 프로젝트.
- **suppprith/instagram**: iOS 앱 Konvo에서 영감. 숨김 규칙을 원격(GitHub)으로 갱신하는 구조가 좋다(인스타 웹 변경에 빠르게 대응). 실기기 검증 미완.
- **instaDM**: 권한이 인터넷 하나뿐인 최소 구현. 알림·녹음·통화 없음.
- **FeurStagram**: 기능은 사실상 완벽하지만 공식 앱 수정본. 피드만 숨기고 데이터는 그대로 받아온다.
- **HatChat**: 검색엔 나오지만 저장소가 404(삭제·비공개).
- 공통: 모두 Android 전용, 리뷰·사용자 수가 거의 없는 소규모 프로젝트. iOS용 오픈소스는 찾지 못했다.

## 함께 알아둘 사실
- **인스타 DM 종단간 암호화(E2EE)는 2026-05-08 종료**됐다. 즉 어떤 앱을 쓰든 메시지 내용은 Meta 서버가 볼 수 있다. 우리 앱이 할 수 있는 보안은 "Meta 외에 **추가로** 거치는 곳을 0으로 만드는 것"이다.
- 2026년 인스타는 AI 자동 정지가 많아 "서드파티 자동화"로 보이는 행동은 특히 위험하다.

## 출처
- https://github.com/jean-voila/FeurStagram
- https://github.com/sahilkoditkar/instaDM · https://github.com/suppprith/instagram · https://github.com/UmbraMortis343/DMOnly
- https://developers.facebook.com/documentation/business-messaging/instagram-messaging/overview
- https://mau.fi/blog/2026-07-mautrix-release/
- https://macrumors.com/2026/05/08/instagram-end-to-end-encryption/
