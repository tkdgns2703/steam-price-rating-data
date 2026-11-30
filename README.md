# steam-price-rating-data

[스팀 가성비 정렬기](https://steam-price-rating.qunstino121.chatgpt.site)의 데이터와 소스를 모아 둔 저장소예요.

GitHub Actions가 매일 한국 시간 오전 6시에 `scripts/fetch-steam.cjs`를 실행해서 `data/games.json`을 갱신해요. 사이트는 이 파일을 직접 불러오기 때문에 따로 재배포하지 않아도 매일 최신 데이터가 보여요.

## 폴더 구성

| 경로 | 내용 |
| --- | --- |
| `data/games.json` | 매일 갱신되는 게임 데이터 (사이트가 불러가는 파일) |
| `scripts/` | 데이터 수집 스크립트. `fetch-steam.cjs`가 전체를 실행하고 `enrich-steam.cjs`, `extras-steam.cjs`를 차례로 불러요 |
| `site/` | 사이트 화면 코드 (`index.html`, `app.js`, `styles.css`). 실제 서비스는 Sites에 배포돼 있고, 여기는 소스 보관용이에요 |
| `.github/workflows/refresh.yml` | 매일 자동 수집 설정 |

## 모으는 데이터

- 스팀 한국 스토어 인기 게임 약 5,000개의 원화 가격, 할인율, 유저 평가, 태그, 플랫폼, 콘텐츠 설명자
- 스팀 공식 언어 목록 기준 한국어 지원(음성 포함 여부), 앞서 해보기 여부, 스팀덱 호환
- 유저 한글 패치: 스팀 큐레이터 4곳(한글 지원 게임, 퀘이사플레이, 한글로게임, 한글 패치 있는게임들)과 한패(hanpe.net)
- 역대 최저가와 지금 가격: IsThereAnyDeal 공식 API. 공식 상점 7곳(스팀, 에픽게임즈, EA 앱, 유비소프트, MS 스토어, GOG, 배틀넷)만 비교해요
- 다른 공식 상점의 상품 페이지 주소 (제휴 추적 주소 제거)

## 사이트 기능

- 왼쪽 필터 패널 + 오른쪽 카드/리스트 보기, 스크롤하면 자동으로 더 불러오기
- 3단계 정렬, 가성비 점수 비중 조절, 빠른 정렬 6가지
- 필터: 가격 범위, 최소 긍정 비율, 플랫폼, 스팀덱, 한국어(공식/유저 패치), 역대 최저가, 출시 상태, 할인, 리뷰 수, 출시 연도, 태그(검색·여러 개 선택)
- 검색: 한글 별칭(사이버펑크, 배그 등), 약어(GTA, BG3), 숫자 표기 통일(5 = V), 띄어쓰기 무시, 오타 허용, 초성

## 설정

- `ITAD_API_KEY` (Settings → Secrets and variables → Actions): IsThereAnyDeal 공식 API 키예요. 없거나 실패하면 Augmented Steam 공개 API로 대신 받아요.
- 수동 실행: Actions 탭 → "Daily data refresh" → Run workflow
- 스팀이 막혀 게임이 3,000개 미만으로 모이면 전날 데이터를 그대로 유지해요.
