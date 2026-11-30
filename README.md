# steam-price-rating-data

[스팀 가성비 정렬기](https://steam-price-rating.qunstino121.chatgpt.site)가 불러오는 데이터 저장소예요.

GitHub Actions가 매일 한국 시간 오전 6시에 `scripts/fetch-steam.cjs`를 실행해서 `data/games.json`을 갱신해요. 사이트는 이 파일을 직접 불러오기 때문에 따로 재배포하지 않아도 매일 최신 데이터가 보여요.

## 모으는 데이터

- 스팀 한국 스토어 인기 게임 약 5,000개의 원화 가격, 할인율, 유저 평가, 태그, 플랫폼
- 스팀 공식 언어 목록 기준 한국어 지원, 앞서 해보기 여부, 스팀덱 호환
- 유저 한글 패치: 스팀 큐레이터 4곳과 한패(hanpe.net)
- 역대 최저가와 다른 공식 상점 가격: IsThereAnyDeal (스팀, 에픽게임즈, EA 앱, 유비소프트, MS 스토어, GOG, 배틀넷)

## 설정

- `ITAD_API_KEY` (Settings → Secrets and variables → Actions): IsThereAnyDeal 공식 API 키예요. 없거나 실패하면 Augmented Steam 공개 API로 대신 받아요.
- 수동 실행: Actions 탭 → "Daily data refresh" → Run workflow
