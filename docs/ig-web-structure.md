# 인스타 모바일 웹 구조 관찰 (2026-11-29, Android WebView Chrome 158, 한국어 UI)

WebView 원격 디버깅(debug 빌드)으로 구조만 관찰. 이름·메시지·실제 주소는 기록하지 않음. 인스타가 바꾸면 이 문서부터 갱신한다.

## 이동 방식
- Navigation API(`window.navigation`) 지원. `navigate` 이벤트가 cancelable·canIntercept.
- DM 목록 왼쪽 위 `돌아가기` 버튼: 인스타가 **화면을 먼저 피드로 그린 뒤** `history.pushState('/')`를 호출. 그래서 pushState만 막으면 피드가 이미 보인다. 옛 guard는 막은 뒤 `location.replace`(전체 새로고침)로 되돌려 토스트까지 사라졌다.
- 공유 **릴스**를 누르면 주소가 바뀌지 않는다(`/direct/t/<id>/` 그대로). 대화방 위 `position: fixed` 덮개로 뜨고 방문 기록도 안 생겨, 뒤로가기가 DM 목록으로 간다.
- 대화방 안 공유 게시물은 `a[href="/p/<id>/"]` 링크.

## 화면별 요소 (클래스명은 자동 생성이라 쓰지 않는다)
| 화면 | 요소 | 잡는 기준 |
|---|---|---|
| DM 목록 `/direct/inbox/` | 왼쪽 위 홈으로 가는 버튼 | `[role=button]`의 자식 `svg[aria-label="돌아가기"]`(대화방의 "목록으로" 버튼도 같은 라벨 → 목록 화면에서만 숨김) |
| 프로필 `/<user>/` | 하단 탭 | `a[href="/"]`, `a[href="/explore/"]`, `a[href="/reels/"]` (메시지·프로필 링크는 유지) |
| 프로필 | 게시물 격자 | `main a[href*="/p/"]`, `main a[href*="/reel/"]` — 주소 형태 `/<user>/p/<id>/` |
| 프로필 | "앱 사용" 배너 | 화면 아래쪽 `position: fixed` 상자 안의 `svg[aria-label="닫기"]` |
| 릴스 덮개 | 넘기기 | `overflow-y: scroll; scroll-snap-type: y mandatory`이고 `video`를 담은 div. 영상 3개 미리 쌓임 |
| 릴스 덮개 | 닫기 | 덮개 안 왼쪽 위 `svg[aria-label="닫기"]`의 `[role=button]` |

DM 목록: 안 읽은 메시지가 여러 개면 미리보기가 요약 문구로 바뀐다(2026-11-30 관찰). 그래서 알림 본문과 안 맞으면, 안 읽은(이름 굵기 600 이상) 대화가 하나일 때만 그 줄을 쓴다. 둘 이상이면 거의 동시에 온 메시지를 잘못 붙일 수 있어 추측하지 않는다.

## 대화방 입력줄 (2026-11-30)
- 입력줄 = `[role=textbox][contenteditable]`를 담은 column div의 부모(flex row). 그 부모가 둥근 상자(border-radius 22px).
- 빈 상태 오른쪽 버튼 묶음: `음성 클립`, 숨은 `input[type=file]`(accept `.png,.jpg,.jpeg`, multiple — **동영상 안 받음**), `사진 또는 동영상 추가`, `GIF 또는 스티커를 선택하세요`.
- 글자를 치면 묶음 전체가 `보내기` 버튼 하나로 바뀌고 `input[type=file]`이 사라진다. 묶음 안에 넣은 노드는 남아서 깨진다 → 주입 버튼은 입력줄 첫 자식에.
- 입력창에 `paste` 이벤트(DataTransfer에 이미지 파일)를 보내면 첨부 미리보기를 만든다(입력 중 첨부 경로).
- 갤러리 여러 장은 한 장씩 따로 보내진다(웹 동작).

## 임베드
- `/p/<id>/embed/`: 이미지만, 다음 콘텐츠 없음(페이지 높이 = 화면).
- `/p/<id>/embed/captioned/`: 작성자·설명 포함. 좋아요 수는 미확인. 안의 링크는 `target=_blank`로 원본 게시물·작성자 프로필.

## 라벨 언어
라벨은 UI 언어를 따른다(한국어: 돌아가기·닫기, 영어: Back·Close). 셀렉터는 두 언어를 모두 넣는다.

## 대화방 공유 카드 (2026-11-30, 구조만 관찰)
- 카드 하나는 `[role=article]` > `[role=none]` > `[role=button]`(앞에 0px 크기 숨은 `span` 읽기용 글자) > ... 구조.
- 카드 머리: 35px 프로필 `img` + 작성자 `a[role=link][href="/<user>/"]`.
- **릴스**: 200×355 세로 `img` + 그 옆 48px 상자 안 `svg[role=img][aria-label="클립"]`. 게시물 링크 없음(누르면 주소 변화 없이 덮개).
- **게시물**: `a[role=link][href="/p/<id>/"]` 안에 큰 `img`. '클립' 아이콘 없음. 머리의 14px svg는 인증 배지로 보임.
- 일반 사진 메시지도 `[role=article]`이지만 프로필 링크·`/p/`·클립 아이콘이 없다.
